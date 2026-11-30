import * as THREE from 'three';

import {
  isTranslucent,
  type ModelAppearance,
  type ModelPartAppearance,
} from '@/stores/modelAppearance';

import {
  LINE_WIDTH,
  MATERIAL_FINISHES,
  PART_MATERIALS,
  PRINT_BEAD,
  PRINT_GROOVE,
  PRINT_INFILL,
  PRINT_LOD_ATTENUATION,
  PRINT_MAX_LOD,
  PRINT_MIN_PERIOD_PX,
  PRINT_VARIATION,
  SHEEN_ROUGHNESS,
  TRANSLUCENCY,
  TRANSLUCENT_ATTENUATION_DISTANCE,
  TRANSLUCENT_IOR,
  TRANSLUCENT_THICKNESS,
  TRANSLUCENT_TINT,
} from './constants';

/*
 * Each printed mesh's local +Y is its build direction, so layers are measured
 * along normalize(modelMatrix[1]) in world space; meshopt quantization scales
 * raw positions per mesh.
 */

const VERTEX_HEADER = `
varying vec3 vMfWorld;
varying vec3 vMfAxisW;
varying vec3 vMfXW;
varying vec3 vMfZW;
`;

const VERTEX_BODY = `
vMfWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
vMfAxisW = normalize(modelMatrix[1].xyz);
vMfXW = normalize(modelMatrix[0].xyz);
vMfZW = normalize(modelMatrix[2].xyz);
`;

/**
 * Shades the stair-stepped stack a slicer produces: rounded perimeter beads on
 * walls, flat treads with a rounded riser on shallow slopes, and ±45° infill on
 * top faces. Layers thinner than mfMinPeriodPx pixels step up by powers of two
 * (crossfaded and progressively softer) so they stay legible without aliasing.
 */
const FRAGMENT_HEADER = `
uniform float mfLayerHeight;
uniform float mfLineWidth;
uniform float mfMinPeriodPx;
uniform float mfMaxLod;
uniform float mfLodAtten;
uniform float mfBead;
uniform float mfInfill;
uniform float mfGroove;
uniform float mfVariation;
uniform float mfStrength;
varying vec3 vMfWorld;
varying vec3 vMfAxisW;
varying vec3 vMfXW;
varying vec3 vMfZW;

float mfHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }

vec4 mfWall(float s, float c, vec3 aS, vec3 h, float scale) {
  float t = fract(s / scale);
  float f = clamp(1.0 - c * c, 0.0, 1.0);
  vec3 n = aS;
  if (t < f) {
    float u = clamp(t / f * 2.0 - 1.0, -1.0, 1.0);
    float th = asin(u) * mfBead;
    n = h * cos(th) + aS * sin(th);
  }
  float g = min(t, 1.0 - t);
  float ao = mix(1.0 - mfGroove, 1.0, smoothstep(0.0, 0.12 * f + 0.02, g));
  ao *= 1.0 + mfVariation * (mfHash(floor(s / scale) + scale * 7.0) - 0.5);
  return vec4(n, ao);
}

float mfFade(float lod, float k, float b) {
  return pow(mfLodAtten, k + b) * (1.0 - smoothstep(mfMaxLod, mfMaxLod + 1.0, lod));
}

vec4 mfLayers(float s, float c, vec3 aS, vec3 h, vec3 nGeo, float fw) {
  float lod = max(0.0, log2(fw * mfMinPeriodPx));
  float k = floor(min(lod, mfMaxLod));
  float b = k < mfMaxLod ? clamp(lod - k, 0.0, 1.0) : 0.0;
  vec4 r = mix(mfWall(s, c, aS, h, exp2(k)), mfWall(s, c, aS, h, exp2(k + 1.0)), b);
  float fade = mfFade(lod, k, b);
  return vec4(mix(nGeo, r.xyz, fade), mix(1.0 - mfGroove * 0.25, r.w, fade));
}

vec3 mfInfillNormal(vec3 n, vec3 dW, vec3 dV) {
  float q = dot(vMfWorld, dW) / mfLineWidth;
  float lod = max(0.0, log2(max(fwidth(q), 1e-6) * mfMinPeriodPx));
  float k = floor(min(lod, mfMaxLod));
  float b = k < mfMaxLod ? clamp(lod - k, 0.0, 1.0) : 0.0;
  float u0 = fract(q / exp2(k)) * 2.0 - 1.0;
  float u1 = fract(q / exp2(k + 1.0)) * 2.0 - 1.0;
  float th = mix(asin(u0), asin(u1), b) * mfInfill * mfFade(lod, k, b);
  return normalize(n * cos(th) + dV * sin(th));
}
`;

const FRAGMENT_BODY = `
float mfAO = 1.0;
{
  vec3 aW = normalize(vMfAxisW);
  vec3 aV = normalize((viewMatrix * vec4(aW, 0.0)).xyz);
  vec3 nGeo = normalize(normal);
  float cn = dot(nGeo, aV);
  float sgn = cn >= 0.0 ? 1.0 : -1.0;
  vec3 aS = aV * sgn;
  vec3 h = nGeo - cn * aV;
  float hl = length(h);
  h = hl > 1e-4 ? h / hl : vec3(0.0);

  float s0 = dot(vMfWorld, aW) / mfLayerHeight;
  vec4 r = mfLayers(s0 * sgn, abs(cn), aS, h, nGeo, max(fwidth(s0), 1e-6));
  vec3 n = normalize(r.xyz);

  float tread = smoothstep(0.85, 0.98, dot(n, aS));
  if (tread > 0.0) {
    float parity = mod(floor(s0 + 0.37), 2.0);
    vec3 dW = normalize(vMfXW + (parity < 0.5 ? 1.0 : -1.0) * vMfZW);
    vec3 dV = normalize((viewMatrix * vec4(dW, 0.0)).xyz);
    n = normalize(mix(n, mfInfillNormal(n, dW, dV), tread));
  }

  // Keep perturbed normals facing the viewer to avoid dark speckles.
  vec3 viewDir = normalize(-vViewPosition);
  float vd = dot(n, viewDir);
  if (vd < 0.05) n = normalize(n + viewDir * (0.05 - vd));

  normal = normalize(mix(nGeo, n, mfStrength));
  mfAO = mix(1.0, r.w, mfStrength);
}
`;

const AO_BODY = `
reflectedLight.indirectDiffuse *= mfAO;
reflectedLight.directDiffuse *= mix(1.0, mfAO, 0.6);
reflectedLight.indirectSpecular *= mix(1.0, mfAO, 0.7);
`;

type PrintUniforms = Record<
  | 'mfLayerHeight'
  | 'mfLineWidth'
  | 'mfMinPeriodPx'
  | 'mfMaxLod'
  | 'mfLodAtten'
  | 'mfBead'
  | 'mfInfill'
  | 'mfGroove'
  | 'mfVariation'
  | 'mfStrength',
  THREE.IUniform<number>
>;

type PrintMaterial = THREE.MeshPhysicalMaterial & { userData: { mfUniforms: PrintUniforms } };

const createUniforms = (): PrintUniforms => ({
  mfLayerHeight: { value: MATERIAL_FINISHES.pla.layerHeight },
  mfLineWidth: { value: LINE_WIDTH },
  mfMinPeriodPx: { value: PRINT_MIN_PERIOD_PX },
  mfMaxLod: { value: PRINT_MAX_LOD },
  mfLodAtten: { value: PRINT_LOD_ATTENUATION },
  mfBead: { value: PRINT_BEAD },
  mfInfill: { value: PRINT_INFILL },
  mfGroove: { value: PRINT_GROOVE },
  mfVariation: { value: PRINT_VARIATION },
  mfStrength: { value: 1 },
});

const injectPrintSurface = (
  material: THREE.MeshPhysicalMaterial,
  uniforms: PrintUniforms,
): void => {
  material.onBeforeCompile = (shader): void => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEADER}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEADER}`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>\n${FRAGMENT_BODY}`,
      )
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${AO_BODY}`);
  };
  material.customProgramCacheKey = (): string => 'manafish-print';
};

/** Clear filament is cloudy: blurred light gets through and it glows faintly. */
const applyTranslucency = (material: PrintMaterial, part: ModelPartAppearance): void => {
  const translucent = isTranslucent(part.color);
  const translucency = TRANSLUCENCY[part.material];
  material.transmission = translucent ? translucency.transmission : 0;
  material.roughness = translucent
    ? translucency.roughness
    : MATERIAL_FINISHES[part.material].roughness;
  material.emissiveIntensity = translucent ? translucency.glow : 0;
};

/** Colour and finish one printed material; changes apply without recompiling. */
const applyPartAppearance = (material: PrintMaterial, part: ModelPartAppearance): void => {
  const finish = MATERIAL_FINISHES[part.material];
  const color = isTranslucent(part.color) ? TRANSLUCENT_TINT : part.color;
  material.color.set(color);
  material.attenuationColor.set(color);
  material.emissive.set(color);
  applyTranslucency(material, part);
  material.specularIntensity = finish.specularIntensity;
  material.sheen = finish.sheen;
  material.userData.mfUniforms.mfLayerHeight.value = finish.layerHeight;
  material.userData.mfUniforms.mfStrength.value = finish.layerLines;
};

const createPrintMaterial = (source: THREE.Material): PrintMaterial => {
  const uniforms = createUniforms();
  const material = new THREE.MeshPhysicalMaterial({
    name: source.name,
    metalness: 0,
    ior: TRANSLUCENT_IOR,
    thickness: TRANSLUCENT_THICKNESS,
    attenuationDistance: TRANSLUCENT_ATTENUATION_DISTANCE,
    sheenRoughness: SHEEN_ROUGHNESS,
    sheenColor: new THREE.Color(1, 1, 1),
  });
  injectPrintSurface(material, uniforms);
  return Object.assign(material, { userData: { ...source.userData, mfUniforms: uniforms } });
};

const isMesh = (object: THREE.Object3D): object is THREE.Mesh => object instanceof THREE.Mesh;

const isPrintMaterial = (material: THREE.Material): material is PrintMaterial =>
  material instanceof THREE.MeshPhysicalMaterial && 'mfUniforms' in material.userData;

const forEachMaterial = (root: THREE.Object3D, visit: (material: THREE.Material) => void): void => {
  root.traverse((object) => {
    if (isMesh(object)) {
      for (const material of [object.material].flat()) {
        visit(material);
      }
    }
  });
};

/** Swap every recolourable part's material for one with a printed surface. */
export const applyPrintMaterials = (root: THREE.Object3D): void => {
  const swapped = new Map<THREE.Material, THREE.Material>();
  const swap = (material: THREE.Material): THREE.Material => {
    if (!PART_MATERIALS.has(material.name)) {
      return material;
    }
    const existing = swapped.get(material) ?? createPrintMaterial(material);
    swapped.set(material, existing);
    return existing;
  };
  root.traverse((object) => {
    if (isMesh(object)) {
      object.material = Array.isArray(object.material)
        ? object.material.map(swap)
        : swap(object.material);
    }
  });
  for (const original of swapped.keys()) {
    original.dispose();
  }
};

/** Colour and finish each part group as the ROV's appearance says. */
export const applyModelAppearance = (root: THREE.Object3D, appearance: ModelAppearance): void => {
  forEachMaterial(root, (material) => {
    const part = PART_MATERIALS.get(material.name);
    if (part && isPrintMaterial(material)) {
      applyPartAppearance(material, appearance.parts[part]);
    }
  });
};
