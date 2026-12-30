export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return match
    ? { r: Number.parseInt(match[1], 16), g: Number.parseInt(match[2], 16), b: Number.parseInt(match[3], 16) }
    : { r: 34, g: 34, b: 34 };
}

export function withAlpha(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const DARK_INK = "#0b0c10";
const LIGHT_INK = "#ffffff";
const MIN_LIGHT_INK_CONTRAST = 3;

export function readableInk(backgroundHex: string): string {
  const { r, g, b } = hexToRgb(backgroundHex);
  const [red, green, blue] = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return 1.05 / (luminance + 0.05) >= MIN_LIGHT_INK_CONTRAST ? LIGHT_INK : DARK_INK;
}
