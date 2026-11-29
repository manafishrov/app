export const CAMERA_FOV = 50;
export const CAMERA_ASPECT = 1;
export const CAMERA_NEAR = 0.1;
export const CAMERA_FAR = 100;
export const CAMERA_Z = 3.5;

export const TONE_MAPPING_EXPOSURE = 0.8;
export const ENVIRONMENT_BLUR = 0.04;
export const ENVIRONMENT_INTENSITY = 0.55;
/** Raking key light: printed layer lines only show when light skims across them. */
export const KEY_LIGHT_COLOR = 16_777_215;
export const KEY_LIGHT_INTENSITY = 2.4;
export const KEY_LIGHT_X = -1;
export const KEY_LIGHT_Y = 0.55;
export const KEY_LIGHT_Z = 0.15;
export const RIM_LIGHT_COLOR = 14_674_175;
export const RIM_LIGHT_INTENSITY = 0.6;
export const RIM_LIGHT_X = 0.8;
export const RIM_LIGHT_Y = 0.3;
export const RIM_LIGHT_Z = -0.9;

/**
 * Propellers turn at RPM / RPM_PER_VISUAL_REVOLUTION revolutions per second,
 * capped so a frame never turns a blade far enough to alias backwards.
 */
export const RPM_PER_VISUAL_REVOLUTION = 1200;
export const MAX_VISUAL_REVOLUTIONS_PER_SECOND = 5;
export const MILLISECONDS_PER_SECOND = 1000;

export const DEGREES_IN_CIRCLE = 360;
export const DEGREES_HALF_CIRCLE = 180;
export const DEGREES_ONE_AND_HALF_CIRCLE = 540;

export const SVG_VIEWBOX_OFFSET_RATIO = 0.05;
export const SVG_VIEWBOX_SIZE_RATIO = 1.1;
export const SVG_TEXT_X_DELTA_YAW_RATIO = 0.1;
export const SVG_TEXT_X_PITCH_RATIO = 0.1;
export const SVG_TEXT_X_ROLL_RATIO = 0.4;
export const SVG_TEXT_Y_DELTA_YAW_RATIO = 0.1;
export const SVG_TEXT_Y_OFFSET_RATIO = 0.05;
export const SVG_TEXT_FONT_SIZE_RATIO = 0.06;
