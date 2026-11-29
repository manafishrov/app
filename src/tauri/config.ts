import { unwrap } from 'solid-js/store';

import { setConfigStore, configStore, type Config } from '@/stores/config';
import { invokeCommand } from '@/tauri/core';

// Both public entry points must use the same write queue and rollback state.
export { setConfig } from '@/stores/config';

export const getConfig = (): Promise<void> =>
  invokeCommand<Config>('get_config').then((config) => {
    setConfigStore(config);
  });

export const stageConfig = (newConfigOptions: Partial<Config>): Promise<void> => {
  const currentConfig = structuredClone(unwrap(configStore));
  const newConfig = { ...currentConfig, ...newConfigOptions };
  return invokeCommand('stage_config', { payload: newConfig });
};
