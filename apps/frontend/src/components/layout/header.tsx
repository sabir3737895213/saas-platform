import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { LogOut, User, ChevronDown, Bell, Zap, Building2, CreditCard, AlertTriangle, Check } from "lucide-react";
import { LocaleFlag } from "@/components/locale-flag";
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
import { PLAN_LIMITS } from "@/lib/planLimits";
import { RechargeModal } from "@/components/recharge-modal";

interface AppHeaderProps {
  adminMode?: boolean;
}

export function AppHeader({ adminMode = false }: AppHeaderProps) {
  const { t } = useTranslation();
  const { language, currentLocale, changeLanguage, locales } = useLanguage();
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

  useEffect(() => {
    if (adminMode || !tenant) return;
    const serverLocale = tenant.preferredLocale ?? null;
    const serverLang = (tenant.preferredLanguage ?? serverLocale?.split("-")[0]) as string | undefined | null;
    if (!serverLang) return;
    const localLang = localStorage.getItem("whatsdash-lang");
    if (localLang !== serverLang) {
      changeLanguage(serverLocale ?? serverLang);
    }
  }, [tenant?.preferredLocale, tenant?.preferredLanguage]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleChangeLocale = (locale: string) => {
    changeLanguage(locale);
    if (!adminMode && tenant) {
      apiRequest("PATCH", "/api/tenant/settings/locale", { locale })
        .then(() => queryClient.invalidateQueries({ queryKey: ["/api/tenant"] }))
        .catch(() => {});
    }
  };

  const displayName = adminMode ? "Admin" : (tenant?.name ?? store.user?.name ?? "User");
  const initials = displayName.charAt(0).toUpperCase();
  const email = adminMode ? (adminMe?.email ?? "") : (tenant?.email ?? "");
  const plan = tenant?.plan ?? "PRO";
  const tokensUsed = tenant?.tokensUsed ?? 0;
  const planLimit = (PLAN_LIMITS[plan] ?? PLAN_LIMITS.PRO) + ((tenant as any)?.tokenTopupTotal ?? 0);
  const tokensRemaining = planLimit - tokensUsed;
  const lowTokenThreshold = Math.max(1, Math.floor(planLimit * 0.1));
  const isLowTokens = !adminMode && tokensRemaining < lowTokenThreshold;
  const [showRecharge, setShowRecharge] = useState(false);

  const currentLocaleInfo = locales.find((l) => l.locale === currentLocale) ?? locales[0];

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

      {/* Low-token warning */}
      {isLowTokens && (
        <div
          className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-destructive/10 border border-destructive/30 cursor-pointer animate-pulse hover:bg-destructive/20 transition-colors"
          data-testid="banner-low-tokens"
          title="AI credits critically low — click to top up"
          onClick={() => setShowRecharge(true)}
        >
          <AlertTriangle className="w-3.5 h-3.5 text-destructive flex-shrink-0" />
          <span className="text-xs font-medium text-destructive">
            Credits low ({tokensRemaining.toLocaleString()} left)
          </span>
        </div>
      )}

      {/* AI Tokens badge */}
      {!adminMode && !isLowTokens && (
        <div
          className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20 cursor-pointer hover:bg-primary/20 transition-colors"
          data-testid="badge-ai-tokens"
          title="AI token balance remaining — click to top up"
          onClick={() => setShowRecharge(true)}
        >
          <Zap className="w-3.5 h-3.5 text-primary" />
          <span className="text-xs font-medium text-primary">
            {tokensRemaining >= 1_000_000
              ? `${(tokensRemaining / 1_000_000).toFixed(1)}M`
              : tokensRemaining >= 1_000
              ? `${(tokensRemaining / 1_000).toFixed(1)}k`
              : tokensRemaining} remaining
          </span>
        </div>
      )}

      {/* Upgrade button */}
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

      {/* Globe / Locale Switcher */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 h-8 px-2 text-muted-foreground hover:text-foreground transition-colors duration-200"
            data-testid="button-language-switcher"
          >
            <LocaleFlag locale={currentLocale} label={currentLocaleInfo.label} />
            <span className="text-sm hidden lg:inline">{currentLocaleInfo.label}</span>
            <ChevronDown className="w-3 h-3 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">
            {t("lang.market")}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {locales.map((loc) => (
            <DropdownMenuItem
              key={loc.locale}
              onClick={() => handleChangeLocale(loc.locale)}
              className="gap-2 cursor-pointer"
              data-testid={`lang-option-${loc.locale}`}
            >
              <LocaleFlag locale={loc.locale} label={loc.label} />
              <span className="flex-1 text-sm">{loc.label}</span>
              {currentLocale === loc.locale && (
                <Check className="w-3.5 h-3.5 text-primary ms-auto flex-shrink-0" />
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

      {!adminMode && (
        <RechargeModal
          open={showRecharge}
          onClose={() => setShowRecharge(false)}
          tokensRemaining={tokensRemaining}
          plan={plan}
          isLow={isLowTokens}
        />
      )}
    </div>
  );
}
