import { Navigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth";
import { useLanguage, SUPPORTED_LOCALES } from "@/hooks/useLanguage";
import heroImage from "@assets/Screenshot_2026-03-07_045010_1772856361177.png";
import {
  Zap,
  MessageSquare,
  FileText,
  BarChart3,
  ChevronRight,
  ChevronLeft,
  Globe,
} from "lucide-react";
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

  const currentLocaleData = SUPPORTED_LOCALES.find((l) => l.locale === currentLocale);
  const Arrow = isRtl ? ChevronLeft : ChevronRight;

  return (
    <div
      data-testid="page-landing"
      dir={isRtl ? "rtl" : "ltr"}
      className="min-h-screen bg-[#020617] text-slate-50 selection:bg-teal-500/30"
    >
      {/* ── Fixed Navbar ─────────────────────────────────────────────────── */}
      <nav className="fixed top-0 w-full z-50 border-b border-white/5 bg-[#020617]/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          {/* Brand */}
          <div className="flex items-center gap-2 font-bold text-xl tracking-tighter shrink-0">
            <div className="bg-teal-500 p-1.5 rounded-lg">
              <Zap size={18} className="text-[#020617] fill-current" />
            </div>
            WhatsDash
          </div>

          {/* Anchor links */}
          <div className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-400">
            <a
              href="#features"
              className="hover:text-teal-400 transition-colors"
              data-testid="link-nav-features"
            >
              {t("landing.nav.features")}
            </a>
            <a
              href="#how"
              className="hover:text-teal-400 transition-colors"
              data-testid="link-nav-how"
            >
              {t("landing.nav.how_it_works")}
            </a>
          </div>

          {/* Right cluster */}
          <div className="flex items-center gap-2">
            {/* Language switcher */}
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
                className="hidden sm:flex text-slate-300 hover:text-white"
                data-testid="button-nav-login"
              >
                {t("landing.nav.login")}
              </Button>
            </Link>

            <Link to="/login">
              <Button
                size="sm"
                className="bg-teal-600 hover:bg-teal-500 text-white font-semibold"
                data-testid="button-nav-cta"
              >
                {t("landing.cta_primary")}
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="relative pt-32 pb-24 overflow-hidden">
        {/* Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[600px] bg-teal-500/10 blur-[140px] rounded-full"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4">
          <div className="flex flex-col md:flex-row items-center gap-12">
            {/* Text column */}
            <div className="flex-1 text-center md:text-start">
              <h1
                className="text-4xl md:text-6xl font-extrabold tracking-tight mb-6 bg-gradient-to-b from-white to-slate-400 bg-clip-text text-transparent leading-tight"
                data-testid="text-hero-title"
              >
                {t("landing.hero_title")}
              </h1>

              <p
                className="text-lg text-slate-400 max-w-xl mb-10 leading-relaxed"
                data-testid="text-hero-subtitle"
              >
                {t("landing.hero_subtitle")}
              </p>

              <div className="flex flex-col sm:flex-row items-center md:items-start justify-center md:justify-start gap-4">
                <Link to="/login">
                  <Button
                    size="lg"
                    className="bg-teal-600 hover:bg-teal-500 text-white px-8 py-6 rounded-full text-lg shadow-lg shadow-teal-900/30 gap-2"
                    data-testid="button-hero-cta-primary"
                  >
                    {t("landing.cta_primary")}
                    <Arrow size={20} />
                  </Button>
                </Link>

                <Link to="/admin/login">
                  <Button
                    size="lg"
                    variant="outline"
                    className="border-slate-700 bg-slate-900/50 backdrop-blur-sm px-8 py-6 rounded-full text-lg text-slate-300 hover:text-white hover:border-teal-600"
                    data-testid="button-hero-cta-secondary"
                  >
                    {t("landing.cta_secondary")}
                  </Button>
                </Link>
              </div>
            </div>

            {/* Hero image */}
            <div className="flex-1 flex justify-center md:justify-end">
              <div className="relative w-full max-w-lg">
                {/* Ring glow behind image — pulsing to draw attention */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-3xl bg-teal-500/15 blur-2xl scale-110 animate-pulse"
                />
                <img
                  src={heroImage}
                  alt="WhatsApp AI automation"
                  className="relative rounded-3xl shadow-2xl shadow-teal-900/30 w-full object-cover border border-white/5"
                  data-testid="img-hero"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Feature Grid ─────────────────────────────────────────────────── */}
      <section id="features" className="py-24 max-w-7xl mx-auto px-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <FeatureCard
            icon={<MessageSquare className="text-teal-400" />}
            title={t("landing.features.whatsapp_title")}
            desc={t("landing.features.whatsapp_desc")}
            testId="card-feature-whatsapp"
          />
          <FeatureCard
            icon={<FileText className="text-teal-400" />}
            title={t("landing.features.devis_title")}
            desc={t("landing.features.devis_desc")}
            testId="card-feature-devis"
          />
          <FeatureCard
            icon={<BarChart3 className="text-teal-400" />}
            title={t("landing.features.billing_title")}
            desc={t("landing.features.billing_desc")}
            testId="card-feature-billing"
          />
        </div>
      </section>

      {/* ── How It Works ─────────────────────────────────────────────────── */}
      <section id="how" className="py-24 max-w-3xl mx-auto px-4 text-center">
        <div className="flex flex-col sm:flex-row items-start justify-center gap-8">
          {[
            t("landing.steps.step_1"),
            t("landing.steps.step_2"),
            t("landing.steps.step_3"),
          ].map((label, i) => (
            <div
              key={i}
              className="flex flex-col items-center gap-3 flex-1"
              data-testid={`step-${i + 1}`}
            >
              <div className="w-10 h-10 rounded-full border border-teal-500/40 bg-teal-500/10 flex items-center justify-center text-teal-400 font-bold text-sm">
                {i + 1}
              </div>
              <p className="text-sm font-medium text-slate-300">{label}</p>
              {i < 2 && (
                <Arrow
                  size={16}
                  className="text-slate-700 rotate-90 sm:rotate-0 hidden sm:block"
                  aria-hidden
                />
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <footer className="border-t border-white/5 py-6 text-center text-xs text-slate-600">
        © {new Date().getFullYear()} WhatsDash. {t("landing.footer_rights")}
      </footer>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  desc,
  testId,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  testId: string;
}) {
  return (
    <div
      className="p-8 rounded-3xl border border-white/5 bg-white/5 backdrop-blur-sm hover:border-teal-500/30 transition-all group"
      data-testid={testId}
    >
      <div className="w-12 h-12 rounded-2xl bg-teal-500/10 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
        {icon}
      </div>
      <h3 className="text-xl font-bold mb-3">{title}</h3>
      <p className="text-slate-400 leading-relaxed text-sm">{desc}</p>
    </div>
  );
}
