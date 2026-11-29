export const CAMERA_FOV = 50;
export const CAMERA_ASPECT = 1;
export const CAMERA_NEAR = 0.1;
export const CAMERA_FAR = 100;
export const CAMERA_DISTANCE = 3.5;
/** Look down at the vehicle from behind so its top and sides read at a glance. */
export const CAMERA_ELEVATION_DEGREES = 20;
/** Radius the model's bounding sphere is scaled to; fits every attitude in view. */
export const MODEL_RADIUS = 1.45;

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

export const PLA_ROUGHNESS = 0.48;
export const PLA_SPECULAR_INTENSITY = 0.45;
export const PLA_SHEEN = 0.25;
export const PLA_SHEEN_ROUGHNESS = 0.6;
export const RESIN_ROUGHNESS = 0.32;
export const RESIN_SPECULAR_INTENSITY = 0.6;
/** Smallest on-screen layer spacing before lines step up to coarser stand-ins. */
export const PRINT_MIN_PERIOD_PX = 3;
export const PRINT_MAX_LOD = 6;
export const PRINT_LOD_ATTENUATION = 0.7;
export const PRINT_BEAD = 0.45;
export const PRINT_INFILL = 0.15;
export const PRINT_GROOVE = 0.14;
export const PRINT_VARIATION = 0.03;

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
