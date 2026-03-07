import { Navigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth";
import { useLanguage, SUPPORTED_LOCALES } from "@/hooks/useLanguage";
import {
  Zap,
  MessageSquare,
  FileText,
  Mail,
  Layers,
  Download,
  BarChart3,
  ChevronRight,
  ChevronLeft,
  Globe,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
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
      className="min-h-screen bg-[#020617] text-slate-50 selection:bg-teal-500/30 overflow-x-hidden"
    >
      {/* Background glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-1/2 -translate-x-1/2 w-full h-[500px] bg-teal-500/8 blur-[120px] rounded-full -z-10"
      />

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
                {t("landing.hero.cta_primary")}
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="relative pt-32 pb-20 px-4">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-12 items-center">
          {/* Text column */}
          <div className="text-center lg:text-start">
            <Badge
              variant="outline"
              className="mb-5 border-teal-500/30 text-teal-400 bg-teal-500/5 px-3 py-1"
              data-testid="badge-hero"
            >
              {t("landing.hero.badge")}
            </Badge>

            <h1
              className="text-4xl md:text-6xl font-extrabold tracking-tight mb-6 bg-gradient-to-b from-white to-slate-400 bg-clip-text text-transparent leading-tight"
              data-testid="text-hero-title"
            >
              {t("landing.hero.title")}
            </h1>

            <p
              className="text-lg text-slate-400 mb-10 max-w-xl leading-relaxed"
              data-testid="text-hero-subtitle"
            >
              {t("landing.hero.subtitle")}
            </p>

            <div className="flex flex-col sm:flex-row items-center lg:items-start justify-center lg:justify-start gap-4">
              <Link to="/login">
                <Button
                  size="lg"
                  className="bg-teal-600 hover:bg-teal-500 text-white px-8 h-12 rounded-xl text-lg gap-2 group"
                  data-testid="button-hero-cta-primary"
                >
                  {t("landing.hero.cta_primary")}
                  <Arrow
                    size={20}
                    className="group-hover:translate-x-1 group-hover:-translate-x-1 transition-transform"
                  />
                </Button>
              </Link>

              <Link to="/admin/login">
                <Button
                  size="lg"
                  variant="outline"
                  className="border-slate-700 bg-slate-900/50 backdrop-blur-sm px-8 h-12 rounded-xl text-lg text-slate-300 hover:text-white hover:border-teal-600"
                  data-testid="button-hero-cta-secondary"
                >
                  {t("landing.hero.cta_secondary")}
                </Button>
              </Link>
            </div>
          </div>

          {/* Glassmorphic UI mock */}
          <div className="relative group" data-testid="div-hero-mock">
            {/* Pulsing glow ring behind the card */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-teal-500/20 blur-3xl rounded-full opacity-50 group-hover:opacity-80 transition-opacity animate-pulse"
            />
            <Card className="relative border-white/10 bg-slate-900/50 backdrop-blur-2xl rounded-2xl p-6 shadow-2xl overflow-hidden">
              {/* Traffic-light dots */}
              <div className="flex gap-2 mb-6">
                <div className="w-3 h-3 rounded-full bg-red-500/40" />
                <div className="w-3 h-3 rounded-full bg-yellow-500/40" />
                <div className="w-3 h-3 rounded-full bg-green-500/40" />
              </div>
              {/* Skeleton content */}
              <div className="space-y-4">
                <div className="h-4 w-1/3 bg-teal-500/20 rounded animate-pulse" />
                <div className="h-36 w-full bg-slate-800/40 rounded-lg border border-white/5 flex items-center justify-center">
                  <FileText className="text-teal-500/30" size={48} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="h-12 bg-slate-800/40 rounded border border-white/5" />
                  <div className="h-12 bg-slate-800/40 rounded border border-white/5" />
                </div>
                <div className="h-4 w-2/3 bg-slate-800/40 rounded" />
                <div className="h-4 w-1/2 bg-slate-800/40 rounded" />
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* ── Modules Grid ─────────────────────────────────────────────────── */}
      <section id="features" className="py-24 max-w-7xl mx-auto px-4">
        <div className="text-center mb-16">
          <h2 className="text-3xl font-bold mb-4" data-testid="text-modules-title">
            {t("landing.modules.title")}
          </h2>
          <p className="text-slate-400" data-testid="text-modules-subtitle">
            {t("landing.modules.subtitle")}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <ModuleCard
            icon={<MessageSquare className="text-teal-400" />}
            title={t("landing.modules.whatsapp.title")}
            desc={t("landing.modules.whatsapp.desc")}
            testId="card-module-whatsapp"
          />
          <ModuleCard
            icon={<Zap className="text-teal-400" />}
            title={t("landing.modules.devis.title")}
            desc={t("landing.modules.devis.desc")}
            testId="card-module-devis"
          />
          <ModuleCard
            icon={<Download className="text-teal-400" />}
            title={t("landing.modules.hub.title")}
            desc={t("landing.modules.hub.desc")}
            testId="card-module-hub"
          />
          <ModuleCard
            icon={<Layers className="text-teal-400" />}
            title={t("landing.modules.agents.title")}
            desc={t("landing.modules.agents.desc")}
            badge={t("common.coming_soon")}
            testId="card-module-agents"
          />
          <ModuleCard
            icon={<Mail className="text-teal-400" />}
            title={t("landing.modules.email.title")}
            desc={t("landing.modules.email.desc")}
            testId="card-module-email"
          />
          <ModuleCard
            icon={<BarChart3 className="text-teal-400" />}
            title={t("landing.modules.ledger.title")}
            desc={t("landing.modules.ledger.desc")}
            testId="card-module-ledger"
          />
        </div>
      </section>

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <footer className="border-t border-white/5 py-6 text-center text-xs text-slate-600">
        © {new Date().getFullYear()} WhatsDash. {t("landing.footer_rights")}
      </footer>
    </div>
  );
}

function ModuleCard({
  icon,
  title,
  desc,
  badge,
  testId,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  badge?: string;
  testId: string;
}) {
  return (
    <Card
      className="group relative p-8 bg-white/5 border-white/5 backdrop-blur-sm hover:border-teal-500/30 transition-all duration-300 rounded-2xl overflow-hidden"
      data-testid={testId}
    >
      <div className="relative z-10">
        <div className="w-12 h-12 rounded-xl bg-teal-500/10 flex items-center justify-center mb-6 border border-teal-500/20 group-hover:scale-110 transition-transform">
          {icon}
        </div>
        {badge && (
          <Badge className="absolute top-8 end-8 bg-teal-600/20 text-teal-400 border-none text-xs">
            {badge}
          </Badge>
        )}
        <h3 className="text-xl font-bold mb-2 text-white">{title}</h3>
        <p className="text-slate-400 leading-relaxed text-sm">{desc}</p>
      </div>
    </Card>
  );
}
