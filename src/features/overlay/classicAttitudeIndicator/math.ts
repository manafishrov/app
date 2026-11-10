import { CONST } from './constants';

export const getCenter = (size: number): number => size / CONST.HALF;
export const getRadius = (size: number): number => getCenter(size) - size * CONST.RAD_OFF;
export const getArcRadius = (size: number): number => getRadius(size) - size * CONST.RAD_OFF;
export const getPitchScale = (size: number): number => size / CONST.P_SCALE;
export const getTextSize = (size: number, ratio: number): string => `${size * ratio}px`;

const LABEL_CHARACTER_WIDTH = 0.65;
const LABEL_HALF_HEIGHT = 0.75;
export const MIN_LABEL_LINE_WIDTH = 0.1;

/** Reserve the whole label inside the circle after pitch translation.
 * Rotation preserves that clearance because the face is circular. */
export const getLabeledPitchLineWidth = (size: number, pitch: number, degree: number): number => {
  const fontSize = size * CONST.T_NORM;
  const labelWidth = String(degree).length * fontSize * LABEL_CHARACTER_WIDTH;
  const outerY = Math.abs((pitch - degree) * getPitchScale(size)) + fontSize * LABEL_HALF_HEIGHT;
  const radius = getRadius(size) - size * CONST.W_NORM;
  const halfChord = Math.sqrt(Math.max(0, radius * radius - outerY * outerY));
  const width = CONST.HALF * (halfChord - labelWidth - size * CONST.T_OFF_X);
  // A rung too close to the rim keeps its line, without a partially clipped label.
  return width >= size * MIN_LABEL_LINE_WIDTH ? Math.min(width, size * CONST.L_LONG) : 0;
};

export const getDeltaYaw = (desiredYaw: number, yaw: number): number =>
  ((desiredYaw - yaw + CONST.YAW_OFF) % CONST.YAW_MOD) - CONST.YAW_SUB;

export const getPitchLines = (): number[] => {
  const lines: number[] = [];
  for (let index: number = CONST.P_MIN; index <= CONST.P_MAX; index += CONST.P_STEP) {
    if (index !== 0) {
      lines.push(index);
    }
  }
  return lines;
};
