import { Navigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth";
import { useLanguage, SUPPORTED_LOCALES } from "@/hooks/useLanguage";
import heroImage from "@assets/premium-cinematic-3d-render-on-a-dark-minimal-back_1772858844478.png";
import {
  Zap,
  MessageSquare,
  Bot,
  FileText,
  Download,
  FlaskConical,
  Cpu,
  Mail,
  LayoutDashboard,
  ChevronRight,
  ChevronLeft,
  Globe,
  CheckCircle2,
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

  const bullets = [
    t("landing.hero.bullet_1"),
    t("landing.hero.bullet_2"),
    t("landing.hero.bullet_3"),
  ];

  return (
    <div
      data-testid="page-landing"
      dir={isRtl ? "rtl" : "ltr"}
      className="min-h-screen bg-[#020617] text-slate-50 selection:bg-teal-500/30 overflow-x-hidden"
    >
      {/* Background glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-1/2 -translate-x-1/2 w-full h-[600px] bg-teal-500/8 blur-[140px] rounded-full -z-10"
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

            <Link to="/admin/login">
              <Button
                size="sm"
                variant="outline"
                className="border-slate-700 text-slate-300 hover:text-white hover:border-teal-500"
                data-testid="button-nav-admin"
              >
                {t("landing.nav.admin")}
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="relative pt-32 pb-20 px-4">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-12 items-center">
          {/* Text column */}
          <div className="text-center lg:text-start order-2 lg:order-1">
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
              className="text-lg text-slate-400 mb-6 max-w-xl leading-relaxed"
              data-testid="text-hero-subtitle"
            >
              {t("landing.hero.subtitle")}
            </p>

            {/* Bullets */}
            <ul className="space-y-2 mb-10 text-start" data-testid="list-hero-bullets">
              {bullets.map((b, i) => (
                <li key={i} className="flex items-start gap-2 text-slate-300 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" />
                  {b}
                </li>
              ))}
            </ul>

            <div className="flex flex-col sm:flex-row items-center lg:items-start justify-center lg:justify-start gap-4">
              <Link to="/login">
                <Button
                  size="lg"
                  className="bg-teal-600 hover:bg-teal-500 text-white px-8 h-12 rounded-xl text-lg gap-2 group"
                  data-testid="button-hero-cta-primary"
                >
                  {t("landing.hero.cta_primary")}
                  <Arrow size={20} className="group-hover:translate-x-0.5 transition-transform" />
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

          {/* Hero image column */}
          <div className="relative group order-1 lg:order-2" data-testid="div-hero-image">
            {/* Pulsing glow ring */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-3xl bg-teal-500/15 blur-3xl scale-105 animate-pulse"
            />
            <img
              src={heroImage}
              alt="WhatsDash AI platform"
              className="relative rounded-3xl w-full object-cover shadow-2xl shadow-teal-900/40 border border-white/5"
              data-testid="img-hero"
            />
          </div>
        </div>
      </section>

      {/* ── Services Grid ────────────────────────────────────────────────── */}
      <section id="features" className="py-24 max-w-7xl mx-auto px-4">
        <div className="text-center mb-16">
          <h2
            className="text-3xl font-bold mb-4"
            data-testid="text-services-title"
          >
            {t("landing.services.title")}
          </h2>
          <p className="text-slate-400" data-testid="text-services-subtitle">
            {t("landing.services.subtitle")}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <ServiceCard
            icon={<MessageSquare className="text-teal-400" />}
            title={t("landing.services.whatsapp.title")}
            desc={t("landing.services.whatsapp.desc")}
            testId="card-service-whatsapp"
          />
          <ServiceCard
            icon={<Bot className="text-teal-400" />}
            title={t("landing.services.automation.title")}
            desc={t("landing.services.automation.desc")}
            testId="card-service-automation"
          />
          <ServiceCard
            icon={<FileText className="text-teal-400" />}
            title={t("landing.services.devis_builder.title")}
            desc={t("landing.services.devis_builder.desc")}
            badge={t("common.new")}
            badgeVariant="new"
            testId="card-service-devis-builder"
          />
          <ServiceCard
            icon={<Download className="text-teal-400" />}
            title={t("landing.services.devis_downloads.title")}
            desc={t("landing.services.devis_downloads.desc")}
            testId="card-service-devis-downloads"
          />
          <ServiceCard
            icon={<FlaskConical className="text-teal-400" />}
            title={t("landing.services.ai_test.title")}
            desc={t("landing.services.ai_test.desc")}
            testId="card-service-ai-test"
          />
          <ServiceCard
            icon={<Cpu className="text-teal-400" />}
            title={t("landing.services.agents_ai.title")}
            desc={t("landing.services.agents_ai.desc")}
            testId="card-service-agents-ai"
          />
          <ServiceCard
            icon={<Mail className="text-teal-400" />}
            title={t("landing.services.email_marketing.title")}
            desc={t("landing.services.email_marketing.desc")}
            badge={t("common.beta")}
            badgeVariant="beta"
            testId="card-service-email-marketing"
          />
          <ServiceCard
            icon={<LayoutDashboard className="text-teal-400" />}
            title={t("landing.services.dashboard_billing.title")}
            desc={t("landing.services.dashboard_billing.desc")}
            testId="card-service-dashboard-billing"
          />
        </div>
      </section>

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <footer className="border-t border-white/5 py-6 text-center text-xs text-slate-600">
        © {new Date().getFullYear()} WhatsDash. {t("landing.footer.rights")}
      </footer>
    </div>
  );
}

function ServiceCard({
  icon,
  title,
  desc,
  badge,
  badgeVariant,
  testId,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  badge?: string;
  badgeVariant?: "new" | "beta";
  testId: string;
}) {
  return (
    <Card
      className="group relative p-6 bg-white/5 border-white/5 backdrop-blur-sm hover:border-teal-500/30 transition-all duration-300 rounded-2xl overflow-hidden"
      data-testid={testId}
    >
      <div className="relative z-10">
        <div className="w-10 h-10 rounded-xl bg-teal-500/10 flex items-center justify-center mb-4 border border-teal-500/20 group-hover:scale-110 transition-transform">
          {icon}
        </div>
        {badge && (
          <Badge
            className={`absolute top-6 end-6 border-none text-xs ${
              badgeVariant === "beta"
                ? "bg-purple-600/20 text-purple-400"
                : "bg-teal-600/20 text-teal-400"
            }`}
          >
            {badge}
          </Badge>
        )}
        <h3 className="text-base font-bold mb-2 text-white">{title}</h3>
        <p className="text-slate-400 leading-relaxed text-xs">{desc}</p>
      </div>
    </Card>
  );
}
