import { useTranslation } from "react-i18next";
import { useEffect, useCallback } from "react";

const RTL_LANGS = ["ar"];

export function useLanguage() {
  const { i18n } = useTranslation();

  useEffect(() => {
    const isRtl = RTL_LANGS.includes(i18n.language);
    document.documentElement.setAttribute("dir", isRtl ? "rtl" : "ltr");
    document.documentElement.setAttribute("lang", i18n.language);
  }, [i18n.language]);

  const changeLanguage = useCallback((lang: string) => {
    i18n.changeLanguage(lang);
    localStorage.setItem("whatsdash-lang", lang);
  }, [i18n]);

  return {
    language: i18n.language,
    changeLanguage,
    isRtl: RTL_LANGS.includes(i18n.language),
    languages: [
      { code: "en", label: "English", flag: "🇬🇧" },
      { code: "ar", label: "العربية", flag: "🇸🇦" },
      { code: "fr", label: "Français", flag: "🇫🇷" },
      { code: "es", label: "Español", flag: "🇪🇸" },
    ],
  };
}
