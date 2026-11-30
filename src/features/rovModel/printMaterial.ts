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
  TRANSLUCENT_EDGE_TRANSMISSION,
  TRANSLUCENT_IOR,
  TRANSLUCENT_SATURATION,
  TRANSLUCENT_THICKNESS,
  TRANSLUCENT_TINT,
} from './constants';
import {
  AO_BODY,
  FRAGMENT_BODY,
  FRAGMENT_HEADER,
  TRANSMISSION_BODY,
  VERTEX_BODY,
  VERTEX_HEADER,
} from './printShader';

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
  | 'mfStrength'
  | 'mfBlur'
  | 'mfEdgeTransmission'
  | 'mfSaturation',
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
  mfBlur: { value: TRANSLUCENCY.pla.blur },
  mfEdgeTransmission: { value: TRANSLUCENT_EDGE_TRANSMISSION },
  mfSaturation: { value: TRANSLUCENT_SATURATION },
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
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${AO_BODY}`)
      .replace('#include <transmission_fragment>', TRANSMISSION_BODY);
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
  material.userData.mfUniforms.mfBlur.value = translucency.blur;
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
