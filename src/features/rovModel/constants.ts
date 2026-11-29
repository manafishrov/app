import type { ModelPart, PrintMaterial } from '@/stores/modelAppearance';

export const MODEL_URL = '/manafish.glb';

/** Radius the model's bounding sphere is scaled to; fits every attitude in view. */
export const MODEL_RADIUS = 1.45;

/** Opacity of clear parts (acrylic tube, potting, lenses), drawn see-through. */
export const CLEAR_PART_OPACITY = 0.12;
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
/* oxlint-enable no-magic-numbers */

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
