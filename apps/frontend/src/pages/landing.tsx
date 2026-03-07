import { Navigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth";
import { useLanguage, SUPPORTED_LOCALES } from "@/hooks/useLanguage";
import { Zap, FileText, Mail, ArrowRight, ArrowLeft, MessageSquare, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function Landing() {
  const { t } = useTranslation();
  const { isRtl, currentLocale, changeLanguage } = useLanguage();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated());
  const user = useAuthStore((s) => s.user);

  if (isAuthenticated) {
    if (user && user.paymentVerified === false) return <Navigate to="/checkout" replace />;
    return <Navigate to="/orders" replace />;
  }

  const features = [
    {
      icon: <MessageSquare className="w-6 h-6 text-teal-400" />,
      label: t("landing.feature_whatsapp"),
    },
    {
      icon: <FileText className="w-6 h-6 text-teal-400" />,
      label: t("landing.feature_devis"),
    },
    {
      icon: <Mail className="w-6 h-6 text-teal-400" />,
      label: t("landing.feature_email"),
    },
  ];

  const currentLocaleData = SUPPORTED_LOCALES.find((l) => l.locale === currentLocale);
  const CTA_ARROW = isRtl ? (
    <ArrowLeft className="w-4 h-4" />
  ) : (
    <ArrowRight className="w-4 h-4" />
  );

  return (
    <div
      data-testid="page-landing"
      dir={isRtl ? "rtl" : "ltr"}
      className="min-h-screen bg-slate-950 text-slate-100 flex flex-col"
    >
      {/* Nav */}
      <nav className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <Zap className="w-6 h-6 text-teal-400" />
          <span className="text-lg font-bold tracking-tight" data-testid="text-brand-name">
            WhatsDash
          </span>
        </div>

        <div className="flex items-center gap-3">
          {/* Language Switcher */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="text-slate-400 hover:text-white gap-1.5"
                data-testid="button-lang-switcher"
              >
                <Globe className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {currentLocaleData?.flag} {currentLocaleData?.label}
                </span>
                <span className="sm:hidden">{currentLocaleData?.flag}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align={isRtl ? "start" : "end"}
              className="bg-slate-900 border-slate-700"
            >
              {SUPPORTED_LOCALES.map((loc) => (
                <DropdownMenuItem
                  key={loc.locale}
                  onSelect={() => changeLanguage(loc.locale)}
                  className={`cursor-pointer text-slate-300 hover:text-white focus:bg-slate-800 focus:text-white ${
                    loc.locale === currentLocale ? "text-teal-400 font-medium" : ""
                  }`}
                  data-testid={`option-lang-${loc.locale}`}
                >
                  <span className="me-2">{loc.flag}</span>
                  {loc.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Link to="/login">
            <Button
              variant="ghost"
              size="sm"
              className="text-slate-300 hover:text-white"
              data-testid="button-nav-login"
            >
              {t("landing.cta_login")}
            </Button>
          </Link>

          <Link to="/admin/login">
            <Button
              size="sm"
              variant="outline"
              className="border-slate-700 text-slate-300 hover:text-white hover:border-teal-500"
              data-testid="button-nav-admin"
            >
              {t("landing.cta_admin")}
            </Button>
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-20 text-center">
        <div className="max-w-2xl space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-teal-950/60 border border-teal-800 px-4 py-1.5 text-sm text-teal-300">
            <Zap className="w-3.5 h-3.5 shrink-0" />
            {t("landing.badge_tagline")}
          </div>

          <h1
            className="text-4xl sm:text-5xl font-extrabold leading-tight text-white"
            data-testid="text-hero-title"
          >
            {t("landing.hero_title")}
          </h1>

          <p
            className="text-lg text-slate-400 leading-relaxed"
            data-testid="text-hero-subtitle"
          >
            {t("landing.hero_subtitle")}
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link to="/login">
              <Button
                size="lg"
                className="bg-teal-600 hover:bg-teal-500 text-white gap-2 min-w-[160px]"
                data-testid="button-hero-login"
              >
                {t("landing.cta_login")}
                {CTA_ARROW}
              </Button>
            </Link>
          </div>
        </div>

        {/* Features */}
        <div className="mt-20 grid grid-cols-1 sm:grid-cols-3 gap-6 max-w-3xl w-full">
          {features.map((f, i) => (
            <div
              key={i}
              className="flex flex-col items-center gap-3 p-6 rounded-xl border border-slate-800 bg-slate-900/50"
              data-testid={`card-feature-${i}`}
            >
              {f.icon}
              <p className="text-sm font-medium text-slate-300 text-center">{f.label}</p>
            </div>
          ))}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 py-4 text-center text-xs text-slate-600">
        © {new Date().getFullYear()} WhatsDash. {t("landing.footer_rights")}
      </footer>
    </div>
  );
}
