import { useTranslation } from "react-i18next";
import { useEffect, useCallback } from "react";

const RTL_LANGS = ["ar"];

export const SUPPORTED_LOCALES = [
  { locale: "en-GB", lang: "en", label: "English (UK / Int'l)", flag: "🇬🇧" },
  { locale: "fr-FR", lang: "fr", label: "Français (France)", flag: "🇫🇷" },
  { locale: "fr-CH", lang: "fr", label: "Français (Suisse)", flag: "🇨🇭" },
  { locale: "de-CH", lang: "de", label: "Deutsch (Schweiz)", flag: "🇨🇭" },
  { locale: "es-ES", lang: "es", label: "Español (España)", flag: "🇪🇸" },
  { locale: "ar-MA", lang: "ar", label: "العربية (المغرب)", flag: "🇲🇦" },
] as const;

const DETECT_FLAG = "whatsdash-detected";

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export function getLangForLocale(localeOrLang: string): string {
  const exact = SUPPORTED_LOCALES.find((l) => l.locale === localeOrLang);
  if (exact) return exact.lang;
  const base = localeOrLang.split("-")[0];
  return SUPPORTED_LOCALES.find((l) => l.lang === base)?.lang ?? "en";
}

export function getLocaleForLang(lang: string): string {
  return SUPPORTED_LOCALES.find((l) => l.lang === lang)?.locale ?? "fr-FR";
}

const NATIVE_LANG_TO_LOCALE: Record<string, string> = { de: "de-CH" };

function detectBrowserLocale(): string | null {
  if (typeof navigator === "undefined") return null;
  const nav = navigator.language;
  const exact = SUPPORTED_LOCALES.find((l) => l.locale === nav);
  if (exact) return exact.locale;
  const base = nav.split("-")[0];
  if (NATIVE_LANG_TO_LOCALE[base]) return NATIVE_LANG_TO_LOCALE[base];
  return SUPPORTED_LOCALES.find((l) => l.lang === base)?.locale ?? null;
}

function getStoredLocale(): string | null {
  try {
    return localStorage.getItem("whatsdash-locale");
  } catch {
    return null;
  }
}

export function useLanguage() {
  const { i18n } = useTranslation();

  useEffect(() => {
    const isRtl = RTL_LANGS.includes(i18n.language);
    document.documentElement.setAttribute("dir", isRtl ? "rtl" : "ltr");
    document.documentElement.setAttribute("lang", i18n.language);
  }, [i18n.language]);

  const changeLanguage = useCallback(
    (localeOrLang: string) => {
      const lang = getLangForLocale(localeOrLang);
      const locale = localeOrLang.includes("-") ? localeOrLang : getLocaleForLang(localeOrLang);
      i18n.changeLanguage(lang);
      try {
        localStorage.setItem("whatsdash-lang", lang);
        localStorage.setItem("whatsdash-locale", locale);
      } catch {}
    },
    [i18n],
  );

  useEffect(() => {
    try {
      if (localStorage.getItem(DETECT_FLAG)) return;
      localStorage.setItem(DETECT_FLAG, "1");
      if (!getStoredLocale()) {
        const detected = detectBrowserLocale();
        if (detected) changeLanguage(detected);
      }
    } catch {}
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const storedLocale = getStoredLocale();
  const currentLocale =
    storedLocale && SUPPORTED_LOCALES.find((l) => l.locale === storedLocale)
      ? storedLocale
      : getLocaleForLang(i18n.language);

  return {
    language: i18n.language,
    currentLocale,
    changeLanguage,
    isRtl: RTL_LANGS.includes(i18n.language),
    locales: SUPPORTED_LOCALES,
  };
}
