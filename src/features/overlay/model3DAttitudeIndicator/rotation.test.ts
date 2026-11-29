import { Group, Vector3 } from 'three';
/* oxlint-disable no-magic-numbers -- known roll angles and projected points */
import { describe, expect, it, vi } from 'vitest';

import { findRotors } from '@/features/rovModel/thrusters';

import { setupScene, spinRotors, updateModelRotation, visualRevolutionsPerSecond } from './Parts';

vi.mock('@/lib/log', () => ({ logError: vi.fn() }));

const projectedRightEdge = (roll: number): Vector3 => {
  const model = new Group();
  const { camera } = setupScene();
  updateModelRotation(model, {
    size: 128,
    pitch: 0,
    roll,
    yaw: 0,
    desiredYaw: 0,
    autoStabilization: false,
  });
  model.updateMatrixWorld();
  camera.updateMatrixWorld();
  return new Vector3(1, 0, 0).applyMatrix4(model.matrixWorld).project(camera);
};

describe('3D attitude roll direction', () => {
  it('shows positive roll with the right edge down, matching the scientific vehicle marker', () => {
    // NDC y increases upwards; SVG screen y increases downwards.
    expect(projectedRightEdge(30).y).toBeLessThan(0);
  });
  it('shows negative roll with the right edge up', () => {
    expect(projectedRightEdge(-30).y).toBeGreaterThan(0);
  });
  it('keeps a level vehicle horizontal', () => {
    expect(projectedRightEdge(0).y).toBeCloseTo(0);
  });
});

describe('propeller spin', () => {
  it('turns with RPM and stays below aliasing speed', () => {
    expect(visualRevolutionsPerSecond(0)).toBe(0);
    expect(visualRevolutionsPerSecond(2400)).toBeCloseTo(visualRevolutionsPerSecond(1200) * 2);
    expect(visualRevolutionsPerSecond(-2400)).toBe(visualRevolutionsPerSecond(2400));
    expect(visualRevolutionsPerSecond(100_000)).toBe(visualRevolutionsPerSecond(1_000_000));
  });

  it('turns only the rotors whose thrusters are running', () => {
    const running = new Group();
    const still = new Group();
    const [missing] = findRotors(new Group());
    spinRotors([running, missing, still], [1200, 3000, 0], 0.1);
    expect(running.rotation.y).not.toBeCloseTo(0);
    expect(still.rotation.y).toBe(0);
  });
});
