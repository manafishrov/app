import { z } from 'zod';

/** Printed part groups of the ROV model that the user can recolour. */
export const ModelPart = {
  body: 'body',
  accents: 'accents',
  thrusterHolders: 'thrusterHolders',
  propellers: 'propellers',
} as const;

export type ModelPart = (typeof ModelPart)[keyof typeof ModelPart];

export const MODEL_PARTS: readonly ModelPart[] = Object.values(ModelPart);

export const PrintMaterial = {
  pla: 'pla',
  petg: 'petg',
  abs: 'abs',
  resin: 'resin',
} as const;

export type PrintMaterial = (typeof PrintMaterial)[keyof typeof PrintMaterial];

export const PRINT_MATERIALS: readonly PrintMaterial[] = Object.values(PrintMaterial);

/** A filament colour: `#RRGGBB`, or TRANSLUCENT_COLOR for clear filament. */
export type ModelPartAppearance = { color: string; material: PrintMaterial };

export type ModelAppearance = { parts: Record<ModelPart, ModelPartAppearance> };

export type FilamentColor = { name: string; value: string };

/** Clear filament, which prints cloudy rather than see-through. */
export const TRANSLUCENT_COLOR = 'translucent';

export const isTranslucent = (color: string): boolean => color === TRANSLUCENT_COLOR;

/**
 * Bambu Lab PLA Basic colours, so a chosen colour can be bought, and the one
 * translucent filament. Other materials use the same swatches.
 */
export const FILAMENT_COLORS: readonly FilamentColor[] = [
  { name: 'Jade White', value: '#FFFFFF' },
  { name: 'Beige', value: '#F7E6DE' },
  { name: 'Light Gray', value: '#D1D3D5' },
  { name: 'Silver', value: '#A6A9AA' },
  { name: 'Gray', value: '#8E9089' },
  { name: 'Dark Gray', value: '#545454' },
  { name: 'Black', value: '#000000' },
  { name: 'Yellow', value: '#F4EE2A' },
  { name: 'Sunflower Yellow', value: '#FEC600' },
  { name: 'Gold', value: '#E4BD68' },
  { name: 'Pumpkin Orange', value: '#FF8E16' },
  { name: 'Orange', value: '#FF6A13' },
  { name: 'Red', value: '#C12E1F' },
  { name: 'Maroon Red', value: '#9D2235' },
  { name: 'Pink', value: '#F55A74' },
  { name: 'Magenta', value: '#EC008C' },
  { name: 'Purple', value: '#5E43B7' },
  { name: 'Indigo Purple', value: '#482960' },
  { name: 'Blue', value: '#0A2989' },
  { name: 'Cobalt Blue', value: '#0056B8' },
  { name: 'Cyan', value: '#0086D6' },
  { name: 'Turquoise', value: '#00B1B7' },
  { name: 'Blue Gray', value: '#5B6579' },
  { name: 'Bright Green', value: '#BECF00' },
  { name: 'Bambu Green', value: '#00AE42' },
  { name: 'Mistletoe Green', value: '#3F8E43' },
  { name: 'Bronze', value: '#847D48' },
  { name: 'Brown', value: '#9D432C' },
  { name: 'Cocoa Brown', value: '#6F5034' },
  { name: 'Translucent', value: TRANSLUCENT_COLOR },
];

export const createDefaultModelAppearance = (): ModelAppearance => ({
  parts: {
    body: { color: '#FFFFFF', material: PrintMaterial.pla },
    accents: { color: '#8E9089', material: PrintMaterial.pla },
    thrusterHolders: { color: '#8E9089', material: PrintMaterial.pla },
    propellers: { color: '#0056B8', material: PrintMaterial.resin },
  },
});

const partSchema = z.object({
  color: z.union([z.string().regex(/^#[\dA-Fa-f]{6}$/), z.literal(TRANSLUCENT_COLOR)]),
  material: z.enum(PRINT_MATERIALS),
});

/**
 * The appearance saved on the ROV, part by part, with defaults for anything
 * missing or unreadable. The ROV stores it verbatim, so it is not trusted.
 */
export const resolveModelAppearance = (stored: unknown): ModelAppearance => {
  const defaults = createDefaultModelAppearance();
  const parts = z.object({ parts: z.record(z.string(), z.unknown()) }).safeParse(stored);
  if (!parts.success) {
    return defaults;
  }
  for (const part of MODEL_PARTS) {
    const parsed = partSchema.safeParse(parts.data.parts[part]);
    if (parsed.success) {
      defaults.parts[part] = parsed.data;
    }
  }
  return defaults;
};

export const setModelPartAppearance = (
  appearance: ModelAppearance,
  part: ModelPart,
  change: Partial<ModelPartAppearance>,
): ModelAppearance => ({
  parts: { ...appearance.parts, [part]: { ...appearance.parts[part], ...change } },
});
