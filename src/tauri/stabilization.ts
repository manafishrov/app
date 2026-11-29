import {
  rovStatusStore,
  setAutoStabilizationOptimistic,
  setDepthHoldOptimistic,
} from '@/stores/rovStatus';
import { invokeAction } from '@/tauri/capabilities';

export const toggleAutoStabilization = (): Promise<void> => {
  const newValue = !rovStatusStore.autoStabilization;
  setAutoStabilizationOptimistic(newValue);
  return invokeAction('rov.autoStabilization.set', 'press', newValue).catch(
    (error: unknown): never => {
      setAutoStabilizationOptimistic(!newValue);
      throw error;
    },
  );
};

export const setDepthHold = (enabled: boolean): Promise<void> => {
  const previous = rovStatusStore.depthHold;
  setDepthHoldOptimistic(enabled);
  return invokeAction('rov.depthHold.set', 'press', enabled).catch((error: unknown): never => {
    setDepthHoldOptimistic(previous);
    throw error;
  });
};

export const toggleDepthHold = (): Promise<void> => setDepthHold(!rovStatusStore.depthHold);
