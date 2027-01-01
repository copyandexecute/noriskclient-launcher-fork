import { isOwnModule } from "./pack-preview-order.ts";

const SHARED_ICON = "/nrc-mod.png";
const MODS_WITH_OWN_ICON = new Set([
  "nrcabstraction",
  "nrcanimations",
  "nrccompat",
  "nrccosmetics",
  "nrcfriends",
  "nrcmcreal",
  "nrcminigames",
  "nrcmodbrowser",
  "nrcowolib",
  "nrcvoicechat",
]);

const JAR_FALLBACK_LANGUAGE = "en_us";
const JAR_LANGUAGES: Record<string, string> = {
  en: JAR_FALLBACK_LANGUAGE,
  de: "de_de",
  pl: "pl_pl",
  fr: "fr_fr",
  it: "it_it",
  tr: "tr_tr",
  pt: "pt_br",
  es: "es_es",
  ru: "ru_ru",
  hi: "hi_in",
};
export const JAR_LANGUAGE_CODES = Object.values(JAR_LANGUAGES);

export interface NoriskModJarInfo {
  icon: string | null;
  description: string | null;
  translations: Record<string, string>;
}

export interface NoriskModDetails {
  icon: string;
  description: string | null;
}

function modIdOf(packModId: string): string {
  return packModId.toLowerCase().replace(/-/g, "");
}

export function defaultDescriptionKey(packModId: string): string {
  return `profiles.v3.noriskMods.${modIdOf(packModId)}`;
}

export function defaultNoriskModIcon(packModId: string): string | null {
  if (!isOwnModule(packModId)) return null;
  const modId = modIdOf(packModId);
  return MODS_WITH_OWN_ICON.has(modId) ? `/icons/norisk-mods/${modId}.png` : SHARED_ICON;
}

export function noriskModDetails(
  packModId: string,
  jar: NoriskModJarInfo | null,
  language: string,
  defaultDescription: string,
): NoriskModDetails | null {
  const defaultIcon = defaultNoriskModIcon(packModId);
  if (!defaultIcon) return null;
  const isOldJarOfKnownMod = !!defaultDescription && !!jar && Object.keys(jar.translations).length === 0;
  const source = isOldJarOfKnownMod ? null : jar;
  const description =
    source?.translations[JAR_LANGUAGES[language]] ||
    source?.translations[JAR_FALLBACK_LANGUAGE] ||
    source?.description ||
    defaultDescription ||
    null;
  return { icon: source?.icon ?? defaultIcon, description };
}
