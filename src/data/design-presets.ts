import { ACCENT_COLORS, DEFAULT_BORDER_RADIUS, type AccentColor } from "../store/useThemeStore";
import { BACKGROUND_EFFECTS } from "../store/background-effect-store";

export interface DesignPreset {
  id: string;
  accent: AccentColor;
  borderRadius: number;
  effect: BACKGROUND_EFFECTS;
}

export const DESIGN_PRESETS: DesignPreset[] = [
  { id: "standard", accent: ACCENT_COLORS.blue, borderRadius: DEFAULT_BORDER_RADIUS, effect: BACKGROUND_EFFECTS.RETRO_GRID },
  { id: "soft", accent: ACCENT_COLORS.pink, borderRadius: 16, effect: BACKGROUND_EFFECTS.NEBULA_WAVES },
  { id: "neon", accent: ACCENT_COLORS.purple, borderRadius: 8, effect: BACKGROUND_EFFECTS.NEBULA_GRID },
  { id: "hacker", accent: ACCENT_COLORS.green, borderRadius: 0, effect: BACKGROUND_EFFECTS.MATRIX_RAIN },
  { id: "sunset", accent: ACCENT_COLORS.orange, borderRadius: 12, effect: BACKGROUND_EFFECTS.RETRO_GRID },
  { id: "minimal", accent: ACCENT_COLORS.slate, borderRadius: 12, effect: BACKGROUND_EFFECTS.PLAIN_BACKGROUND },
];
