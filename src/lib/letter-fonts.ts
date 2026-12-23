export interface LetterFont {
  letters: string;
  family: string;
}

export interface LetterFontFace {
  source: string;
  unicodeRange: string;
}

export const LETTER_FONT_FAMILY = "NRC Letter Fonts";

const bothCases = (letter: string) =>
  [letter.toLowerCase(), letter.toUpperCase()].filter((variant) => [...variant].length === 1);

export function letterFontFaces(letterFonts: LetterFont[]): LetterFontFace[] {
  const familyByCodePoint = new Map<number, string>();
  for (const { letters, family } of letterFonts) {
    if (!family.trim()) continue;
    for (const letter of letters.replace(/\s/g, "")) {
      for (const variant of bothCases(letter)) familyByCodePoint.set(variant.codePointAt(0)!, family.trim());
    }
  }

  const codePointsByFamily = new Map<string, number[]>();
  for (const [codePoint, family] of familyByCodePoint) {
    codePointsByFamily.set(family, [...(codePointsByFamily.get(family) ?? []), codePoint]);
  }

  return [...codePointsByFamily].map(([family, codePoints]) => ({
    source: `local(${JSON.stringify(family)}), local(${JSON.stringify(`${family} Regular`)})`,
    unicodeRange: codePoints.map((codePoint) => `U+${codePoint.toString(16).toUpperCase()}`).join(", "),
  }));
}
