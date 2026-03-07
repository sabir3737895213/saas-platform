import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup,
  SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  LayoutDashboard, Smartphone, Megaphone, Bot,
  CreditCard, Settings, Zap, ShieldCheck, FlaskConical,
  Mail, HardHat, Hammer, Search, Download,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { useQuery } from "@tanstack/react-query";
import { type Tenant } from "@shared/schema";
import { useAuthStore } from "@/store/auth";

const PLAN_LIMITS: Record<string, number> = { FREE: 100_000, PRO: 10_000_000, BUSINESS: 100_000_000 };

const NAV_GROUPS = [
  {
    labelKey: "sidebar.coreGroup",
    items: [
      { key: "dashboard",     url: "/",             icon: LayoutDashboard, labelKey: "nav.dashboard",    exact: true },
      { key: "whatsapp",      url: "/whatsapp",      icon: Smartphone,      labelKey: "nav.whatsapp",      dot: true },
    ],
  },
  {
    labelKey: "sidebar.automationGroup",
    items: [
      { key: "devis-builder",        url: "/devis-builder",    icon: Hammer,       labelKey: "nav.devisBuilder",       badge: "New" },
      { key: "devis",                url: "/devis",            icon: HardHat,      labelKey: "nav.estimates" },
      { key: "estimate-downloads",   url: "/devis/downloads",  icon: Download,     labelKey: "nav.estimate_downloads" },
      { key: "ai-test",              url: "/ai-test",          icon: FlaskConical, labelKey: "nav.aiTest" },
      { key: "ai-agent",             url: "/ai-agent",         icon: Bot,          labelKey: "nav.aiAgent" },
    ],
  },
  {
    labelKey: "sidebar.growthGroup",
    items: [
      { key: "email",         url: "/email",          icon: Mail,            labelKey: "nav.email",         badge: "Beta" },
      { key: "campaigns",     url: "/campaigns",      icon: Megaphone,       labelKey: "nav.campaigns" },
    ],
  },
  {
    labelKey: "sidebar.settingsGroup",
    items: [
      { key: "billing",       url: "/billing",        icon: CreditCard,      labelKey: "nav.billing" },
      { key: "settings",      url: "/settings",       icon: Settings,        labelKey: "nav.settings" },
    ],
  },
] as const;

type NavItem = {
  key: string;
  url: string;
  icon: React.ElementType;
  labelKey: string;
  exact?: boolean;
  dot?: boolean;
  badge?: string;
};

export function AppSidebar() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const { data: tenant } = useQuery<Tenant>({ queryKey: ["/api/tenant"] });
  const [search, setSearch] = useState("");

  const plan = tenant?.plan ?? "PRO";
  const tokenLimit = PLAN_LIMITS[plan] ?? 10_000_000;
  const tokensUsedNum = tenant?.tokensUsed ?? 0;

  const tokenLimitBI = BigInt(tokenLimit);
  const tokensUsedBI = BigInt(tokensUsedNum);
  const remainingBI = tokenLimitBI > tokensUsedBI ? tokenLimitBI - tokensUsedBI : 0n;
  const tokenPct = tokenLimit > 0 ? Math.min(Number((tokensUsedBI * 100n) / tokenLimitBI), 100) : 0;

  const formatTokens = (n: bigint) => {
    const num = Number(n);
    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
    if (num >= 1_000) return `${(num / 1_000).toFixed(0)}k`;
    return num.toLocaleString();
  };

  const query = search.trim().toLowerCase();
  const filteredGroups = query
    ? NAV_GROUPS.map((g) => ({
        ...g,
        items: (g.items as readonly NavItem[]).filter((item) =>
          t(item.labelKey).toLowerCase().includes(query),
        ),
      })).filter((g) => g.items.length > 0)
    : NAV_GROUPS;

  return (
    <Sidebar>
      {/* Brand */}
      <SidebarHeader className="px-4 py-4 border-b border-sidebar-border">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0 shadow-lg">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="font-bold text-sm leading-none tracking-tight">WhatsDash</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">AI WhatsApp Platform</p>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute start-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("sidebar.searchPlaceholder")}
            className="h-7 ps-8 text-xs bg-sidebar-accent border-sidebar-border focus-visible:ring-1 focus-visible:ring-primary/40"
            data-testid="input-sidebar-search"
          />
        </div>
      </SidebarHeader>

      {/* Nav */}
      <SidebarContent className="py-2 gap-0">
        {filteredGroups.map((group) => (
          <SidebarGroup key={group.labelKey} className="py-1">
            <SidebarGroupLabel className="px-3 py-1 text-[10px] font-semibold tracking-widest text-muted-foreground/60 uppercase">
              {t(group.labelKey)}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {(group.items as readonly NavItem[]).map((item) => {
                  const isActive = item.exact ? pathname === item.url : pathname.startsWith(item.url);
                  const label = t(item.labelKey);
                  return (
                    <SidebarMenuItem key={item.key}>
                      <SidebarMenuButton
                        asChild
                        data-active={isActive}
                        className={`mx-1 rounded-lg transition-all duration-200 ${
                          isActive
                            ? "bg-primary text-primary-foreground font-semibold shadow-sm shadow-primary/30"
                            : "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent"
                        }`}
                      >
                        <Link to={item.url} data-testid={`nav-${item.key}`}>
                          <item.icon className={`w-4 h-4 flex-shrink-0 ${isActive ? "text-primary-foreground" : ""}`} />
                          <span className="truncate flex-1">{label}</span>
                          {item.badge && (
                            <Badge
                              variant="secondary"
                              className={`text-[9px] px-1 h-4 ms-auto flex-shrink-0 font-semibold ${
                                item.badge === "New"
                                  ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/20"
                                  : "bg-amber-500/15 text-amber-400 border-amber-500/20"
                              }`}
                            >
                              {item.badge}
                            </Badge>
                          )}
                          {item.dot && !item.badge && (
                            <span className="ms-auto w-2 h-2 rounded-full flex-shrink-0 bg-emerald-400/60" />
                          )}
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}

        {/* Admin Panel link */}
        {isAdmin && (
          <SidebarGroup className="py-1">
            <SidebarGroupLabel className="px-3 py-1 text-[10px] font-semibold tracking-widest text-muted-foreground/60 uppercase">
              {t("sidebar.systemGroup")}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    data-active={pathname.startsWith("/admin")}
                    className={`mx-1 rounded-lg transition-all duration-200 ${
                      pathname.startsWith("/admin")
                        ? "bg-destructive/15 text-destructive font-medium"
                        : "text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    }`}
                  >
                    <Link to="/admin" data-testid="nav-admin-panel">
                      <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                      <span className="truncate">Admin Panel</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      {/* Footer: tenant + AI token credits */}
      <SidebarFooter className="p-3 border-t border-sidebar-border">
        <div className="px-3 py-3 rounded-xl bg-sidebar-accent/60 border border-sidebar-border">
          <div className="flex items-center gap-2.5 mb-3">
            <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
              <span className="text-sm font-bold text-primary">{tenant?.name?.charAt(0) ?? "A"}</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold truncate">{tenant?.name ?? "—"}</p>
              <Badge
                variant="secondary"
                className="text-[10px] px-1.5 h-4 mt-0.5 bg-primary/20 text-primary border-0 hover:bg-primary/20"
              >
                {plan}
              </Badge>
            </div>
          </div>
          <div className="space-y-1.5" data-testid="sidebar-credits">
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span className="flex items-center gap-1">
                <Zap className="w-3 h-3 text-primary" />
                {t("sidebar.credits")}
              </span>
              <span className="tabular-nums font-medium">
                {formatTokens(remainingBI)} / {formatTokens(tokenLimitBI)}
              </span>
            </div>
            <Progress
              value={tokenPct}
              className={`h-1.5 bg-sidebar-border ${tokenPct > 80 ? "[&>div]:bg-destructive" : "[&>div]:bg-primary"}`}
            />
            <p className="text-[10px] text-muted-foreground">
              {formatTokens(remainingBI)} {t("sidebar.remaining")}
            </p>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
