import { expect, it } from 'vitest';

import { usesBuiltinFreshness } from './builtinFreshness';
import { capabilityCatalogSchema } from './capabilityTypes';
import catalog from './fixtures/capabilityCatalog.json';

it('confirms every firmware builtin in the catalog fixture without imposing custom cadence', () => {
  const { readings } = capabilityCatalogSchema.parse(catalog);
  const builtins = readings.filter((reading) => reading.id.startsWith('rov.'));
  expect(builtins.length).toBeGreaterThan(0);
  for (const reading of builtins) {
    expect(usesBuiltinFreshness(reading), reading.id).toBe(true);
    expect(usesBuiltinFreshness({ ...reading, customActionId: 'probe' })).toBe(false);
    expect(usesBuiltinFreshness({ ...reading, staleAfterMs: 0 })).toBe(false);
  }
});
