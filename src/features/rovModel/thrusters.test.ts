import { Group, Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { findRotors, rpmsByThruster, THRUSTER_ROTORS } from './thrusters';

/* oxlint-disable no-magic-numbers -- pin setups and RPM fixtures */
describe('propeller rotors by thruster identifier', () => {
  it('reads RPM telemetry through the pin setup', () => {
    const pinRpms = [100, 200, 300, 400, 500, 600, 700, 800];
    expect(rpmsByThruster([0, 1, 2, 3, 4, 5, 6, 7], pinRpms)).toEqual(pinRpms);
    expect(rpmsByThruster([7, 6, 5, 4, 3, 2, 1, 0], pinRpms)).toEqual([
      800, 700, 600, 500, 400, 300, 200, 100,
    ]);
    expect(rpmsByThruster([1, 1, 2, 3, 4, 5, 6, 7], pinRpms)[0]).toBe(0);
  });

  it('maps every identifier to a different rotor', () => {
    expect(new Set(THRUSTER_ROTORS).size).toBe(THRUSTER_ROTORS.length);
  });

  it('finds rotors by name and leaves missing ones empty', () => {
    const model = new Group();
    const rotor = new Object3D();
    rotor.name = 'thruster_front_left_vertical_rotor';
    model.add(rotor);
    const rotors = findRotors(model);
    expect(rotors[2]).toBe(rotor);
    expect(rotors.filter(Boolean)).toHaveLength(1);
  });
});
