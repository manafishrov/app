import type { ModelPart, PrintMaterial } from '@/stores/modelAppearance';

export const MODEL_URL = '/manafish.glb';

/** Radius the model's bounding sphere is scaled to; fits every attitude in view. */
export const MODEL_RADIUS = 1.45;

/**
 * Opacity of clear parts (acrylic tube, potting, lenses) seen face on, rising
 * to the edge opacity where their surface turns away from the camera.
 */
export const CLEAR_PART_OPACITY = 0.2;
export const CLEAR_PART_EDGE_OPACITY = 0.7;
export const CLEAR_PART_ROUGHNESS = 0.05;

/** Recolourable part group of each material name in the model file. */
export const PART_MATERIALS: ReadonlyMap<string, ModelPart> = new Map([
  ['pla_primary', 'body'],
  ['pla_secondary', 'accents'],
  ['pla_duct', 'thrusterHolders'],
  ['resin_propeller', 'propellers'],
]);

export type MaterialFinish = {
  roughness: number;
  specularIntensity: number;
  sheen: number;
  /** 0 draws a smooth surface, 1 full-strength layer lines. */
  layerLines: number;
  layerHeight: number;
};

/* oxlint-disable no-magic-numbers -- physical finishes of each print material */
export const MATERIAL_FINISHES: Record<PrintMaterial, MaterialFinish> = {
  pla: {
    roughness: 0.48,
    specularIntensity: 0.45,
    sheen: 0.25,
    layerLines: 1,
    layerHeight: 0.0002,
  },
  petg: { roughness: 0.2, specularIntensity: 0.75, sheen: 0, layerLines: 0.8, layerHeight: 0.0002 },
  abs: { roughness: 0.58, specularIntensity: 0.4, sheen: 0.15, layerLines: 1, layerHeight: 0.0002 },
  // 0.05 mm resin layers are invisible on a real print.
  resin: { roughness: 0.32, specularIntensity: 0.6, sheen: 0, layerLines: 0, layerHeight: 5e-5 },
};
/**
 * Clear filament prints frosted: milky white and softly lit from inside, with
 * what is behind showing only as faint, washed-out shadows. Blur sets how far
 * light spreads inside the part, separately from the surface roughness. FDM
 * layers and infill make it milkier than resin.
 */
export type Translucency = {
  transmission: number;
  /** Surface roughness of the print. */
  roughness: number;
  /** Roughness of the light passing through, which blurs what is behind. */
  blur: number;
  glow: number;
};

export const TRANSLUCENCY: Record<PrintMaterial, Translucency> = {
  pla: { transmission: 0.66, roughness: 0.35, blur: 0.48, glow: 0.12 },
  petg: { transmission: 0.75, roughness: 0.18, blur: 0.4, glow: 0.1 },
  abs: { transmission: 0.56, roughness: 0.45, blur: 0.55, glow: 0.12 },
  resin: { transmission: 0.88, roughness: 0.12, blur: 0.2, glow: 0.06 },
};
/* oxlint-enable no-magic-numbers */

/** Wall thickness and tint depth of translucent parts, in fitted model units. */
export const TRANSLUCENT_THICKNESS = 0.05;
export const TRANSLUCENT_ATTENUATION_DISTANCE = 0.8;
export const TRANSLUCENT_IOR = 1.55;
/**
 * Light crossing a translucent part at a glancing angle travels through more
 * plastic and scatters more, so its edges look milkier: this share of the
 * transmission is left at grazing angles.
 */
export const TRANSLUCENT_EDGE_TRANSMISSION = 0.5;
/** Scattering mixes colours, so what shows through keeps this much saturation. */
export const TRANSLUCENT_SATURATION = 0.3;
/** Base colour of clear filament: a faint milky white. */
export const TRANSLUCENT_TINT = '#F2F4F5';

export const SHEEN_ROUGHNESS = 0.6;
export const LINE_WIDTH = 0.0004;
/** Smallest on-screen layer spacing before lines step up to coarser stand-ins. */
export const PRINT_MIN_PERIOD_PX = 3;
export const PRINT_MAX_LOD = 6;
export const PRINT_LOD_ATTENUATION = 0.7;
export const PRINT_BEAD = 0.45;
export const PRINT_INFILL = 0.15;
export const PRINT_GROOVE = 0.14;
export const PRINT_VARIATION = 0.03;
