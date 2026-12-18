// The languages of the website: the app's twelve. English is the default and has the addresses without a prefix
// (/learn); the others have their own (/de/learn). Each language's name is in that language, as in the app. `locale` is
// for the preview of a shared link (Open Graph).

export const LANGUAGES = [
  { code: "en", name: "English", locale: "en_US" },
  { code: "de", name: "Deutsch", locale: "de_DE" },
  { code: "es", name: "Español", locale: "es_ES" },
  { code: "fr", name: "Français", locale: "fr_FR" },
  { code: "it", name: "Italiano", locale: "it_IT" },
  { code: "nl", name: "Nederlands", locale: "nl_NL" },
  { code: "pl", name: "Polski", locale: "pl_PL" },
  { code: "pt-BR", name: "Português (Brasil)", locale: "pt_BR" },
  { code: "tr", name: "Türkçe", locale: "tr_TR" },
  { code: "uk", name: "Українська", locale: "uk_UA" },
  { code: "ja", name: "日本語", locale: "ja_JP" },
  { code: "ko", name: "한국어", locale: "ko_KR" },
] as const;

export type Lang = (typeof LANGUAGES)[number]["code"];

export const DEFAULT_LANG: Lang = "en";

/** In addresses: lower case, as most sites do (/pt-br/learn). */
export const segmentOf = (lang: Lang) => lang.toLowerCase();

export const langOfSegment = (segment: string): Lang | undefined => LANGUAGES.find((l) => segmentOf(l.code) === segment)?.code;

export const nameOf = (lang: Lang) => LANGUAGES.find((l) => l.code === lang)!.name;

export const localeOf = (lang: Lang) => LANGUAGES.find((l) => l.code === lang)!.locale;

/** The address of a page in a language: `/learn` in English, `/de/learn` in German. */
export function pathIn(lang: Lang, path: string) {
  if (lang === DEFAULT_LANG) return path;
  return `/${segmentOf(lang)}${path === "/" ? "" : path}`;
}

/** The language of an address, and the address without its language. */
export function splitPath(path: string): { lang: Lang; path: string } {
  const [, first, ...rest] = path.split("/");
  const lang = langOfSegment(first ?? "");
  if (!lang || lang === DEFAULT_LANG) return { lang: DEFAULT_LANG, path };
  return { lang, path: `/${rest.join("/")}` };
}

/** Where the choice is kept (as long as the theme's): `firstPaint.ts` takes a visitor to it before anything is drawn. */
export const LANG_COOKIE = "pl-language";
