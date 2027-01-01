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

const DEFAULT_NAMES: Record<string, string> = {
  nrcabstraction: "NRC Core Library",
  nrcanimations: "NRC Animations",
  nrcclient: "NoRisk Client",
  nrccompat: "NRC Compat",
  nrccosmetics: "NRC Cosmetics",
  nrcfriends: "NRC Friends",
  nrcmcreal: "NRC McReal",
  nrcmini: "NRC Mini",
  nrcminigames: "NRC Minigames",
  nrcmixinbootstrap: "NRC Mixin Bootstrap",
  nrcmodbrowser: "NRC Mod Browser",
  nrcowolib: "NRC UI Library",
  nrcstandalone: "NRC Standalone",
  nrcvoicechat: "NRC VoiceChat",
};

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
  name: string | null;
  icon: string | null;
  description: string | null;
  translations: Record<string, string>;
}

export interface NoriskModDetails {
  name: string;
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
  const name = source?.name || DEFAULT_NAMES[modIdOf(packModId)] || packModId;
  return { name, icon: source?.icon ?? defaultIcon, description };
}
