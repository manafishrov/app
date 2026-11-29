/* oxlint-disable no-magic-numbers, unicorn/numeric-separators-style -- sRGB, OKLab and WCAG constants */

export type Rgb = { red: number; green: number; blue: number };
export type Oklch = { lightness: number; chroma: number; hue: number };

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const SHORT_HEX_COLOR = /^#[0-9a-f]{3}$/i;
const [undef] = [] as undefined[];

/** Six-digit lowercase hex, or undefined when the text is not a hex colour. */
export const normaliseHex = (value: string): string | undefined => {
  const text = value.trim().toLowerCase();
  if (HEX_COLOR.test(text)) {
    return text;
  }
  if (SHORT_HEX_COLOR.test(text)) {
    return `#${text.slice(1).replaceAll(/[0-9a-f]/g, (digit) => digit + digit)}`;
  }
  return undef;
};

export const isHexColor = (value: unknown): value is string =>
  typeof value === 'string' && HEX_COLOR.test(value);

export const hexToRgb = (hex: string): Rgb => ({
  red: Number.parseInt(hex.slice(1, 3), 16),
  green: Number.parseInt(hex.slice(3, 5), 16),
  blue: Number.parseInt(hex.slice(5, 7), 16),
});

const clampChannel = (channel: number): number => Math.min(255, Math.max(0, channel));

const channelToHex = (channel: number): string =>
  Math.round(clampChannel(channel)).toString(16).padStart(2, '0');

export const rgbToHex = (color: Rgb): string =>
  `#${channelToHex(color.red)}${channelToHex(color.green)}${channelToHex(color.blue)}`;

const toLinear = (channel: number): number => {
  const unit = channel / 255;
  return unit <= 0.040_45 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
};

const fromLinear = (linear: number): number =>
  255 * (linear <= 0.003_130_8 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055);

export const rgbToOklch = (color: Rgb): Oklch => {
  const red = toLinear(color.red);
  const green = toLinear(color.green);
  const blue = toLinear(color.blue);
  const long = Math.cbrt(0.412_221_470_8 * red + 0.536_332_536_3 * green + 0.051_445_992_9 * blue);
  const medium = Math.cbrt(
    0.211_903_498_2 * red + 0.680_699_545_1 * green + 0.107_396_956_6 * blue,
  );
  const short = Math.cbrt(0.088_302_461_9 * red + 0.281_718_837_6 * green + 0.629_978_700_5 * blue);
  const greenRed = 1.977_998_495_1 * long - 2.428_592_205 * medium + 0.450_593_709_9 * short;
  const blueYellow = 0.025_904_037_1 * long + 0.782_771_766_2 * medium - 0.808_675_766 * short;
  return {
    lightness: 0.210_454_255_3 * long + 0.793_617_785 * medium - 0.004_072_046_8 * short,
    chroma: Math.hypot(greenRed, blueYellow),
    hue: ((Math.atan2(blueYellow, greenRed) * 180) / Math.PI + 360) % 360,
  };
};

/** Linear sRGB channels, which leave 0..1 when the colour is outside the sRGB gamut. */
const oklchToLinear = (color: Oklch): [number, number, number] => {
  const angle = (color.hue * Math.PI) / 180;
  const greenRed = color.chroma * Math.cos(angle);
  const blueYellow = color.chroma * Math.sin(angle);
  const long = (color.lightness + 0.396_337_777_4 * greenRed + 0.215_803_757_3 * blueYellow) ** 3;
  const medium = (color.lightness - 0.105_561_345_8 * greenRed - 0.063_854_172_8 * blueYellow) ** 3;
  const short = (color.lightness - 0.089_484_177_5 * greenRed - 1.291_485_548 * blueYellow) ** 3;
  return [
    4.076_741_662_1 * long - 3.307_711_591_3 * medium + 0.230_969_929_2 * short,
    -1.268_438_004_6 * long + 2.609_757_401_1 * medium - 0.341_319_396_5 * short,
    -0.004_196_086_3 * long - 0.703_418_614_7 * medium + 1.707_614_701 * short,
  ];
};

const GAMUT_TOLERANCE = 0.0005;
const GAMUT_STEPS = 24;

const inGamut = (channels: readonly number[]): boolean =>
  channels.every((channel) => channel >= -GAMUT_TOLERANCE && channel <= 1 + GAMUT_TOLERANCE);

/** Lowers chroma until the colour fits sRGB, keeping its lightness and hue. */
const fitToGamut = (color: Oklch): Oklch => {
  if (inGamut(oklchToLinear(color))) {
    return color;
  }
  let low = 0;
  let high = color.chroma;
  for (let step = 0; step < GAMUT_STEPS; step += 1) {
    const chroma = (low + high) / 2;
    if (inGamut(oklchToLinear({ ...color, chroma }))) {
      low = chroma;
    } else {
      high = chroma;
    }
  }
  return { ...color, chroma: low };
};

export const oklchToRgb = (color: Oklch): Rgb => {
  const lightness = Math.min(1, Math.max(0, color.lightness));
  const [red, green, blue] = oklchToLinear(fitToGamut({ ...color, lightness }));
  return {
    red: Math.round(clampChannel(fromLinear(red))),
    green: Math.round(clampChannel(fromLinear(green))),
    blue: Math.round(clampChannel(fromLinear(blue))),
  };
};

export const oklchToHex = (color: Oklch): string => rgbToHex(oklchToRgb(color));
export const hexToOklch = (hex: string): Oklch => rgbToOklch(hexToRgb(hex));

export const relativeLuminance = (color: Rgb): number =>
  0.2126 * toLinear(color.red) + 0.7152 * toLinear(color.green) + 0.0722 * toLinear(color.blue);

/** WCAG contrast ratio between two hex colours, from 1 to 21. */
export const contrastRatio = (first: string, second: string): number => {
  const lighter = Math.max(relativeLuminance(hexToRgb(first)), relativeLuminance(hexToRgb(second)));
  const darker = Math.min(relativeLuminance(hexToRgb(first)), relativeLuminance(hexToRgb(second)));
  return (lighter + 0.05) / (darker + 0.05);
};

/** At this luminance black and white text contrast equally. */
const DARK_SURFACE_LUMINANCE = 0.179;
export const isDarkColor = (hex: string): boolean =>
  relativeLuminance(hexToRgb(hex)) < DARK_SURFACE_LUMINANCE;

const CONTRAST_STEPS = 40;
const LIGHTNESS_STEP = 0.02;

/**
 * Moves a colour's lightness away from the surface until it reaches the wanted
 * contrast, keeping its hue. Stops at black or white if the contrast cannot be met.
 */
export const readableOn = (color: Oklch, surface: string, minContrast: number): string => {
  const direction = isDarkColor(surface) ? 1 : -1;
  let candidate = color;
  for (let step = 0; step < CONTRAST_STEPS; step += 1) {
    if (contrastRatio(oklchToHex(candidate), surface) >= minContrast) {
      break;
    }
    candidate = {
      lightness: candidate.lightness + direction * LIGHTNESS_STEP,
      chroma: color.chroma,
      hue: color.hue,
    };
  }
  return oklchToHex(candidate);
};

/** Near-black or near-white text, whichever reads better on the surface. */
export const foregroundOn = (surface: string): string => {
  const { hue } = hexToOklch(surface);
  return isDarkColor(surface)
    ? oklchToHex({ lightness: 0.96, chroma: 0.008, hue })
    : oklchToHex({ lightness: 0.2, chroma: 0.012, hue });
};
