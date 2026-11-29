import type * as THREE from 'three';

import { thrusterRpmFor } from '@/features/overlay/thrusterRpm';

/**
 * Model node that spins for each thruster identifier. The thruster chart
 * numbers them 1 to 8 from front to back, left before right: the front
 * horizontals, the front verticals, the rear verticals, then the rear
 * horizontals. Identifiers are the chart number minus one.
 */
export const THRUSTER_ROTORS = [
  'thruster_front_left_horizontal_rotor',
  'thruster_front_right_horizontal_rotor',
  'thruster_front_left_vertical_rotor',
  'thruster_front_right_vertical_rotor',
  'thruster_rear_left_vertical_rotor',
  'thruster_rear_right_vertical_rotor',
  'thruster_rear_left_horizontal_rotor',
  'thruster_rear_right_horizontal_rotor',
] as const;

/** RPM of each thruster identifier; telemetry arrives in output pin order. */
export const rpmsByThruster = (
  identifiers: readonly number[],
  pinRpms: readonly number[],
): number[] => THRUSTER_ROTORS.map((_, thruster) => thrusterRpmFor(thruster, identifiers, pinRpms));

/** The rotor node of each thruster identifier, where the model has it. */
export const findRotors = (model: THREE.Object3D): (THREE.Object3D | undefined)[] =>
  THRUSTER_ROTORS.map((name) => model.getObjectByName(name));
