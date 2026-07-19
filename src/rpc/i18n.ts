import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";

import { normalizeLang, LANG_COOKIE, type Lang } from "@/lib/i18n/types";

/**
 * The active language for this request, read from the cookie server-side so SSR
 * renders in the right language and hydration matches. Defaults to English.
 */
export const fetchLang = createServerFn({ method: "GET" }).handler(async (): Promise<Lang> => {
  return normalizeLang(getCookie(LANG_COOKIE));
});
