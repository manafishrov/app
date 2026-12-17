import type { DirectionVector } from '@/stores/directionVector';

import { invokeCommand } from '@/tauri/core';

const SEQUENCES_PER_MILLISECOND = 1000;
let directionSequence = Date.now() * SEQUENCES_PER_MILLISECOND;

const nextDirectionSequence = (): number => {
  directionSequence = Math.max(directionSequence + 1, Date.now() * SEQUENCES_PER_MILLISECOND);
  return directionSequence;
};

export const deactivateDirectionVector = (): Promise<void> =>
  invokeCommand(
    'deactivate_direction_vector',
    { sequence: nextDirectionSequence() },
    { warnOnly: true },
  );

export const sendDirectionVector = (
  command: DirectionVector,
  freshSinceMs: number,
): Promise<void> =>
  invokeCommand(
    'send_direction_vector',
    { payload: command, freshSinceMs, sequence: nextDirectionSequence() },
    { warnOnly: true },
  );
