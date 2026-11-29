import { z } from 'zod';

export const capabilityValueSchema = z.json();
export type CapabilityValue = z.infer<typeof capabilityValueSchema>;
export const actionModeSchema = z.enum(['once', 'hold', 'toggle']);
export type ActionMode = z.infer<typeof actionModeSchema>;
export type ActionPhase = 'press' | 'release' | 'stop';

export const readingDescriptorSchema = z.object({
  id: z.string(),
  name: z.string(),
  valueType: z.enum(['boolean', 'number', 'string', 'numberArray', 'json']),
  unit: z.string().nullish(),
  widget: z.string().nullish(),
  staleAfterMs: z.number().positive().nullish(),
  customActionId: z.string().nullable(),
});
export type ReadingDescriptor = z.infer<typeof readingDescriptorSchema>;

export const actionDescriptorSchema = z.object({
  id: z.string(),
  name: z.string(),
  inputType: z.enum(['none', 'boolean', 'number', 'numberArray', 'string']),
  modes: z.array(actionModeSchema),
  mode: actionModeSchema,
  intervalMs: z.number().nonnegative(),
  customActionId: z.string().nullable(),
  /** An icon the script suggests for this action; absent on firmware that predates it. */
  icon: z.string().nullish(),
});
export type ActionDescriptor = z.infer<typeof actionDescriptorSchema>;

export const customActionDescriptorSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  enabled: z.boolean(),
  status: z.enum(['stopped', 'running', 'error']),
  error: z.string().nullish(),
});
export type CustomActionDescriptor = z.infer<typeof customActionDescriptorSchema>;

export const readingSampleSchema = z.object({
  id: z.string(),
  value: capabilityValueSchema,
  sequence: z.number().int().nonnegative(),
  timestamp: z.number(),
  ageMs: z.number().nonnegative().optional(),
});
export type ReadingSample = z.infer<typeof readingSampleSchema>;
export const capabilitySamplesSchema = z.object({
  version: z.literal(1),
  samples: z.array(readingSampleSchema),
});
export const capabilityCatalogSchema = z.object({
  version: z.literal(1),
  readings: z.array(readingDescriptorSchema),
  actions: z.array(actionDescriptorSchema),
  customActions: z.array(customActionDescriptorSchema),
  samples: z.array(readingSampleSchema).optional(),
});
export type CapabilityCatalog = z.infer<typeof capabilityCatalogSchema>;
