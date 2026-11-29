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

export type ModelPartAppearance = { color: string; material: PrintMaterial };

export type ModelAppearance = { parts: Record<ModelPart, ModelPartAppearance> };

export type FilamentColor = { name: string; hex: string };

/** Bambu Lab PLA Basic colours, so a chosen colour can be bought; other materials use the same swatches. */
export const FILAMENT_COLORS: readonly FilamentColor[] = [
  { name: 'Jade White', hex: '#FFFFFF' },
  { name: 'Beige', hex: '#F7E6DE' },
  { name: 'Light Gray', hex: '#D1D3D5' },
  { name: 'Silver', hex: '#A6A9AA' },
  { name: 'Gray', hex: '#8E9089' },
  { name: 'Dark Gray', hex: '#545454' },
  { name: 'Black', hex: '#000000' },
  { name: 'Yellow', hex: '#F4EE2A' },
  { name: 'Sunflower Yellow', hex: '#FEC600' },
  { name: 'Gold', hex: '#E4BD68' },
  { name: 'Pumpkin Orange', hex: '#FF8E16' },
  { name: 'Orange', hex: '#FF6A13' },
  { name: 'Red', hex: '#C12E1F' },
  { name: 'Maroon Red', hex: '#9D2235' },
  { name: 'Pink', hex: '#F55A74' },
  { name: 'Magenta', hex: '#EC008C' },
  { name: 'Purple', hex: '#5E43B7' },
  { name: 'Indigo Purple', hex: '#482960' },
  { name: 'Blue', hex: '#0A2989' },
  { name: 'Cobalt Blue', hex: '#0056B8' },
  { name: 'Cyan', hex: '#0086D6' },
  { name: 'Turquoise', hex: '#00B1B7' },
  { name: 'Blue Gray', hex: '#5B6579' },
  { name: 'Bright Green', hex: '#BECF00' },
  { name: 'Bambu Green', hex: '#00AE42' },
  { name: 'Mistletoe Green', hex: '#3F8E43' },
  { name: 'Bronze', hex: '#847D48' },
  { name: 'Brown', hex: '#9D432C' },
  { name: 'Cocoa Brown', hex: '#6F5034' },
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
  color: z.string().regex(/^#[\dA-Fa-f]{6}$/),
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
