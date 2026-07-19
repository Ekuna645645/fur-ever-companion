import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import { DICTIONARIES } from "./dictionaries";
import { DEFAULT_LANG, LANG_COOKIE, normalizeLang, type Lang } from "./types";

/** Look up a key for a language, falling back to English, then the key itself. */
export function translate(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  const raw = DICTIONARIES[lang]?.[key] ?? DICTIONARIES[DEFAULT_LANG][key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
}

type TFn = (key: string, vars?: Record<string, string | number>) => string;

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: TFn };

const LanguageContext = createContext<Ctx | null>(null);

export function LanguageProvider({ initial, children }: { initial: Lang; children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(normalizeLang(initial));

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    // Not httpOnly, so the client can persist it and SSR can read it next request.
    if (typeof document !== "undefined") {
      document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
      document.documentElement.lang = l;
    }
  }, []);

  const t = useCallback<TFn>((key, vars) => translate(lang, key, vars), [lang]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

/** Returns { t, lang, setLang }. Safe outside the provider (falls back to EN). */
export function useT(): Ctx {
  const ctx = useContext(LanguageContext);
  if (ctx) return ctx;
  return {
    lang: DEFAULT_LANG,
    setLang: () => {},
    t: (key, vars) => translate(DEFAULT_LANG, key, vars),
  };
}
