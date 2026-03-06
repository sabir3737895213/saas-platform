import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { Globe, LogOut, User, ChevronDown, Bell, Zap, Building2, CreditCard, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLanguage } from "@/hooks/useLanguage";
import { useAuthStore } from "@/store/auth";
import { useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { adminApiClient } from "@/services/api-client";
import type { Tenant } from "@shared/schema";

const PLAN_LIMITS: Record<string, number> = { FREE: 100, PRO: 10_000, BUSINESS: 100_000 };
const LOW_TOKEN_THRESHOLD = 500;

interface AppHeaderProps {
  adminMode?: boolean;
}

export function AppHeader({ adminMode = false }: AppHeaderProps) {
  const { t } = useTranslation();
  const { language, changeLanguage, languages } = useLanguage();
  const navigate = useNavigate();
  const store = useAuthStore();

  const { data: tenant } = useQuery<Tenant>({
    queryKey: ["/api/tenant"],
    enabled: !adminMode && store.isAuthenticated(),
  });

  const { data: adminMe } = useQuery<{ id: string; email: string; role: string }>({
    queryKey: ["/api/admin/me"],
    queryFn: () => adminApiClient.get("/api/admin/me").then((r) => r.json()),
    enabled: adminMode && store.isAdmin(),
  });

  // Sync server-persisted locale to i18n on first tenant load
  useEffect(() => {
    if (adminMode || !tenant) return;
    const serverLang = (tenant.preferredLanguage ?? tenant.preferredLocale?.split("-")[0]) as string | undefined | null;
    if (!serverLang) return;
    const localLang = localStorage.getItem("whatsdash-lang");
    if (localLang !== serverLang) {
      changeLanguage(serverLang);
    }
  }, [tenant?.preferredLocale, tenant?.preferredLanguage]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleChangeLanguage = (lang: string) => {
    changeLanguage(lang);
    if (!adminMode && tenant) {
      apiRequest("PATCH", "/api/tenant/settings/locale", { locale: lang })
        .then(() => queryClient.invalidateQueries({ queryKey: ["/api/tenant"] }))
        .catch(() => {});
    }
  };

  const displayName = adminMode ? "Admin" : (tenant?.name ?? store.user?.name ?? "User");
  const initials = displayName.charAt(0).toUpperCase();
  const email = adminMode ? (adminMe?.email ?? "") : (tenant?.email ?? "");
  const plan = tenant?.plan ?? "FREE";
  const tokensUsed = tenant?.tokensUsed ?? 0;
  const planLimit = PLAN_LIMITS[plan] ?? PLAN_LIMITS.FREE;
  const tokensRemaining = planLimit - tokensUsed;
  const isLowTokens = !adminMode && tokensRemaining < LOW_TOKEN_THRESHOLD;
  const currentLang = languages.find((l) => l.code === language) ?? languages[0];

  const handleLogout = () => {
    if (adminMode) {
      store.logoutAdmin();
    } else {
      store.logout();
    }
    queryClient.clear();
    navigate(adminMode ? "/admin/login" : "/login", { replace: true });
  };

  return (
    <div className="flex items-center gap-1.5 ms-auto">

      {/* Low-token warning — tenant mode, critically low balance */}
      {isLowTokens && (
        <div
          className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-destructive/10 border border-destructive/30 cursor-default animate-pulse"
          data-testid="banner-low-tokens"
          title="AI credits critically low"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-destructive flex-shrink-0" />
          <span className="text-xs font-medium text-destructive">
            Credits low ({tokensRemaining.toLocaleString()} left)
          </span>
        </div>
      )}

      {/* AI Tokens badge — tenant mode only */}
      {!adminMode && !isLowTokens && (
        <div
          className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20 cursor-default"
          data-testid="badge-ai-tokens"
          title="AI tokens consumed"
        >
          <Zap className="w-3.5 h-3.5 text-primary" />
          <span className="text-xs font-medium text-primary">
            {tokensUsed >= 1_000_000
              ? `${(tokensUsed / 1_000_000).toFixed(1)}M`
              : tokensUsed >= 1_000
              ? `${(tokensUsed / 1_000).toFixed(1)}k`
              : tokensUsed} tokens
          </span>
        </div>
      )}

      {/* Upgrade button — tenant mode only, not BUSINESS */}
      {!adminMode && plan !== "BUSINESS" && (
        <Button
          size="sm"
          className="hidden sm:flex gap-1.5 h-8 bg-primary hover:bg-primary/90 text-white text-xs font-semibold px-3 shadow-lg shadow-primary/30 transition-all duration-200"
          onClick={() => navigate("/billing")}
          data-testid="button-upgrade"
        >
          <Zap className="w-3.5 h-3.5" />
          Upgrade
        </Button>
      )}

      {/* Notification Bell */}
      <Button
        variant="ghost"
        size="icon"
        className="relative w-8 h-8 text-muted-foreground hover:text-foreground"
        data-testid="button-notifications"
      >
        <Bell className="w-4 h-4" />
        <span className="absolute top-1 end-1 w-2 h-2 rounded-full bg-primary" />
      </Button>

      {/* Language Switcher */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 h-8 px-2 text-muted-foreground hover:text-foreground transition-colors duration-200"
            data-testid="button-language-switcher"
          >
            <Globe className="w-4 h-4" />
            <span className="text-sm hidden lg:inline">{currentLang.flag} {currentLang.label}</span>
            <ChevronDown className="w-3 h-3 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">Language</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {languages.map((lang) => (
            <DropdownMenuItem
              key={lang.code}
              onClick={() => handleChangeLanguage(lang.code)}
              className={`gap-2 cursor-pointer ${language === lang.code ? "font-semibold text-primary" : ""}`}
              data-testid={`lang-option-${lang.code}`}
            >
              <span className="text-base leading-none">{lang.flag}</span>
              <span>{lang.label}</span>
              {language === lang.code && (
                <span className="ms-auto w-1.5 h-1.5 rounded-full bg-primary" />
              )}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* User / Org Dropdown */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="gap-2 h-8 px-2 transition-colors duration-200"
            data-testid="button-user-menu"
          >
            <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0 border border-primary/30">
              <span className="text-xs font-bold text-primary">{initials}</span>
            </div>
            <span className="text-sm font-medium hidden sm:inline max-w-[120px] truncate">{displayName}</span>
            <ChevronDown className="w-3 h-3 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel className="font-normal pb-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                <span className="text-sm font-bold text-primary">{initials}</span>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{displayName}</p>
                {email && <p className="text-xs text-muted-foreground truncate mt-0.5">{email}</p>}
              </div>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {!adminMode && (
            <>
              <DropdownMenuItem
                onClick={() => navigate("/settings")}
                className="gap-2 cursor-pointer"
                data-testid="menu-item-profile"
              >
                <Building2 className="w-4 h-4" />
                Organization
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => navigate("/billing")}
                className="gap-2 cursor-pointer"
                data-testid="menu-item-billing"
              >
                <CreditCard className="w-4 h-4" />
                Billing
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => navigate("/settings")}
                className="gap-2 cursor-pointer"
                data-testid="menu-item-settings"
              >
                <User className="w-4 h-4" />
                {t("nav.settings")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem
            onClick={handleLogout}
            className="gap-2 cursor-pointer text-destructive focus:text-destructive"
            data-testid="button-logout"
          >
            <LogOut className="w-4 h-4" />
            {t("auth.logout")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
