export type Lang = "en" | "ka" | "ru";

export const LANGS: { code: Lang; label: string; flag: string }[] = [
  { code: "en", label: "English", flag: "🇬🇧" },
  { code: "ka", label: "ქართული", flag: "🇬🇪" },
  { code: "ru", label: "Русский", flag: "🇷🇺" },
];

export const DEFAULT_LANG: Lang = "en";
export const LANG_COOKIE = "mf_lang";

export function isLang(v: unknown): v is Lang {
  return v === "en" || v === "ka" || v === "ru";
}

export function normalizeLang(v: unknown): Lang {
  return isLang(v) ? v : DEFAULT_LANG;
}
