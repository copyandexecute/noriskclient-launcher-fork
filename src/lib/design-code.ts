export interface LauncherDesign {
  accent: string;
  borderRadius: number;
  effect: string;
  font: string | null;
}

const PREFIX = "NRC-DESIGN-1";
const KEEP_FONT = "-";
const ACCENT = /^[0-9a-f]{6}$/;
const RADIUS = /^\d{1,2}$/;

export function encodeDesign({ accent, borderRadius, effect, font }: LauncherDesign): string {
  return [PREFIX, accent.replace("#", "").toUpperCase(), Math.round(borderRadius), effect, font ?? KEEP_FONT].join(":");
}

export function decodeDesign(code: string, effects: string[], fonts: string[]): LauncherDesign | null {
  const [prefix, accent, radius, effect, font, ...rest] = code.trim().toLowerCase().split(":");
  if (prefix !== PREFIX.toLowerCase() || rest.length > 0) return null;
  if (!ACCENT.test(accent ?? "") || !RADIUS.test(radius ?? "") || !effects.includes(effect)) return null;
  if (font !== KEEP_FONT && !fonts.includes(font)) return null;
  return {
    accent: `#${accent}`,
    borderRadius: Number(radius),
    effect,
    font: font === KEEP_FONT ? null : font,
  };
}
