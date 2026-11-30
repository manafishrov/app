import * as THREE from 'three';

/*
 * Each printed mesh's local +Y is its build direction, so layers are measured
 * along normalize(modelMatrix[1]) in world space; meshopt quantization scales
 * raw positions per mesh.
 */

export const VERTEX_HEADER = `
varying vec3 vMfWorld;
varying vec3 vMfAxisW;
varying vec3 vMfXW;
varying vec3 vMfZW;
`;

export const VERTEX_BODY = `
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
export const FRAGMENT_HEADER = `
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
uniform float mfBlur;
uniform float mfEdgeTransmission;
uniform float mfSaturation;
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

export const FRAGMENT_BODY = `
float mfAO = 1.0;
vec3 mfSmoothNormal = normalize(normal);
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

export const AO_BODY = `
reflectedLight.indirectDiffuse *= mfAO;
reflectedLight.directDiffuse *= mix(1.0, mfAO, 0.6);
reflectedLight.indirectSpecular *= mix(1.0, mfAO, 0.7);
`;

/** Takes out the half-transparent white Three clears the transmission pass to. */
const TRANSMITTED_COVER = `
float mfCover = saturate(transmitted.a * 2.0 - 1.0);
transmitted.rgb = max(transmitted.rgb - (1.0 - mfCover), 0.0);
transmitted.a = mfCover;
material.transmissionAlpha = mix(`;

const WASHED_OUT = `
transmitted.rgb = mix(vec3(dot(transmitted.rgb, vec3(0.2126, 0.7152, 0.0722))), transmitted.rgb, mfSaturation);
totalDiffuse = mix( totalDiffuse, transmitted.rgb`;

/**
 * Three's transmission, changed for cloudy plastic: light passing through blurs
 * by its own roughness so the surface can stay glossy, glancing views (more
 * plastic in the way) let less through, and what shows through is washed out.
 * Empty space behind a part shows the page instead of the white Three clears
 * the transmission pass to on a transparent canvas, which made it look opaque.
 */
const TRANSMISSION_EDITS: readonly (readonly [search: string, replacement: string])[] = [
  [
    'material.transmission = transmission;',
    'material.transmission = transmission * mix(mfEdgeTransmission, 1.0, 1.0 - pow(1.0 - abs(dot(mfSmoothNormal, normalize(vViewPosition))), 2.0));',
  ],
  ['n, v, material.roughness,', 'n, v, mfBlur,'],
  ['material.transmissionAlpha = mix(', TRANSMITTED_COVER],
  ['totalDiffuse = mix( totalDiffuse, transmitted.rgb', WASHED_OUT],
];

const editTransmission = (): string => {
  let chunk = THREE.ShaderChunk.transmission_fragment;
  for (const [search, replacement] of TRANSMISSION_EDITS) {
    if (!chunk.includes(search)) {
      throw new Error(`Three's transmission shader no longer contains ${search}`);
    }
    chunk = chunk.replace(search, replacement);
  }
  return chunk;
};

export const TRANSMISSION_BODY = editTransmission();
