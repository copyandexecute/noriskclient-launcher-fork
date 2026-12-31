const SKIES: Record<string, [glow: string, depth: string]> = {
  meadow: ["#4f86a8", "#152433"],
  island: ["#2f8c98", "#0f2833"],
  cave: ["#65557d", "#1a1626"],
};
const ANY_SKY: [string, string] = ["#586a92", "#171b29"];

export function skyOf(theme: string): string {
  const [glow, depth] = SKIES[theme] ?? ANY_SKY;
  return `radial-gradient(ellipse 75% 70% at 50% 42%, ${glow}, ${depth})`;
}

export const themeKey = (theme: string): string | null => (theme in SKIES ? `hideout.browser.theme.${theme}` : null);
