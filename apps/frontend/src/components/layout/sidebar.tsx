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
  Mail, HardHat, Hammer, Search, Download, Building, Tag,
  ShoppingCart, Plug, AppWindow,
  MessageSquare, Users, Package, GitBranch, FileText, SlidersHorizontal,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { useQuery } from "@tanstack/react-query";
import { type Tenant } from "@shared/schema";
import { useAuthStore } from "@/store/auth";

import { PLAN_LIMITS } from "@/lib/planLimits";

const NAV_GROUPS = [
  {
    labelKey: "sidebar.coreGroup",
    items: [
      { key: "dashboard",      url: "/dashboard",      icon: LayoutDashboard, labelKey: "nav.dashboard",     exact: true },
      { key: "whatsapp",       url: "/whatsapp",       icon: Smartphone,      labelKey: "nav.whatsapp",      dot: true },
      { key: "conversations",  url: "/conversations",  icon: MessageSquare,   labelKey: "nav.conversations", label: "Conversations" },
      { key: "customers",      url: "/customers",      icon: Users,           labelKey: "nav.customers",     label: "Customers" },
    ],
  },
  {
    labelKey: "sidebar.automationGroup",
    items: [
      { key: "devis-builder",        url: "/devis-builder",    icon: Hammer,       labelKey: "nav.devisBuilder",       badge: "New" },
      { key: "devis",                url: "/devis",            icon: HardHat,      labelKey: "nav.estimates" },
      { key: "estimate-downloads",   url: "/devis/downloads",  icon: Download,     labelKey: "nav.estimate_downloads" },
      { key: "ai-agent",             url: "/ai-agent",         icon: Bot,          labelKey: "nav.aiAgent" },
      { key: "flow-builder",         url: "/flow-builder",     icon: GitBranch,    labelKey: "nav.flowBuilder",        label: "Flow Builder" },
    ],
  },
  {
    labelKey: "sidebar.growthGroup",
    items: [
      { key: "quotes",        url: "/quotes",         icon: FileText,        labelKey: "nav.quotes",        label: "Price Quotes" },
      { key: "email",         url: "/email",          icon: Mail,            labelKey: "nav.email",         badge: "Beta" },
      { key: "campaigns",     url: "/campaigns",      icon: Megaphone,       labelKey: "nav.campaigns" },
      { key: "products",      url: "/products",       icon: Package,         labelKey: "nav.products",      label: "Products" },
      { key: "orders",        url: "/orders",         icon: ShoppingCart,    labelKey: "nav.orders",        label: "Orders" },
      { key: "apps",          url: "/apps",           icon: AppWindow,       labelKey: "nav.apps",          label: "Apps" },
    ],
  },
  {
    labelKey: "sidebar.settingsGroup",
    items: [
      { key: "billing",          url: "/billing",           icon: CreditCard,        labelKey: "nav.billing" },
      { key: "settings",         url: "/settings",          icon: Settings,          labelKey: "nav.settings" },
      { key: "company-profile",  url: "/company-profile",   icon: Building,          labelKey: "nav.companyProfile" },
      { key: "company-pricing",  url: "/company-pricing",   icon: Tag,               labelKey: "nav.companyPricing",  label: "Pricing Plans" },
      { key: "devis-settings",   url: "/devis-settings",    icon: SlidersHorizontal, labelKey: "nav.devisSettings",   label: "Devis Config" },
      { key: "integrations",     url: "/integrations",      icon: Plug,              labelKey: "nav.integrations",    label: "Integrations" },
    ],
  },
] as const;

type NavItem = {
  key: string;
  url: string;
  icon: React.ElementType;
  labelKey: string;
  label?: string;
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
  const tokenLimit = PLAN_LIMITS[plan] ?? 100;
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
          ((item as NavItem).label ?? t(item.labelKey)).toLowerCase().includes(query),
        ),
      })).filter((g) => g.items.length > 0)
    : NAV_GROUPS;

  return (
    <Sidebar className="bg-slate-950/80 border-r border-white/8 backdrop-blur-xl">
      {/* Brand */}
      <SidebarHeader className="px-4 py-4 border-b border-white/8">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-8 h-8 rounded-lg bg-teal-500 flex items-center justify-center flex-shrink-0 shadow-lg shadow-teal-500/30">
            <Zap className="w-4 h-4 text-slate-950" />
          </div>
          <div>
            <p className="font-bold text-sm leading-none tracking-tight text-white">WhatsDash</p>
            <p className="text-[10px] text-slate-500 mt-0.5">AI WhatsApp Platform</p>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute start-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500 pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("sidebar.searchPlaceholder")}
            className="h-7 ps-8 text-xs bg-white/5 border-white/8 focus-visible:ring-1 focus-visible:ring-teal-500/40 text-slate-300 placeholder:text-slate-600"
            data-testid="input-sidebar-search"
          />
        </div>
      </SidebarHeader>

      {/* Nav */}
      <SidebarContent className="py-2 gap-0">
        {filteredGroups.map((group, idx) => (
          <SidebarGroup
            key={group.labelKey}
            className={`py-1 ${idx > 0 ? "border-t border-white/8 mt-1 pt-2" : ""}`}
          >
            <SidebarGroupLabel className="px-3 py-1 text-[10px] font-bold tracking-[0.18em] text-slate-500 uppercase">
              {t(group.labelKey)}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {(group.items as readonly NavItem[]).map((item) => {
                  const isActive = item.exact ? pathname === item.url : pathname.startsWith(item.url);
                  const label = (item as NavItem).label ?? t(item.labelKey);
                  return (
                    <SidebarMenuItem key={item.key}>
                      <SidebarMenuButton
                        asChild
                        data-active={isActive}
                        className={`mx-1 rounded-lg transition-all duration-200 ${
                          isActive
                            ? "bg-teal-500 text-slate-950 font-semibold shadow-md shadow-teal-500/20"
                            : "text-slate-400 hover:text-slate-200 hover:bg-white/5"
                        }`}
                      >
                        <Link to={item.url} data-testid={`nav-${item.key}`}>
                          <item.icon
                            className={`w-4 h-4 flex-shrink-0 ${isActive ? "text-slate-950" : "text-slate-500"}`}
                          />
                          <span className="truncate flex-1">{label}</span>
                          {item.badge && (
                            <Badge
                              variant="secondary"
                              className={`text-[9px] px-1 h-4 ms-auto flex-shrink-0 font-semibold border-0 ${
                                isActive
                                  ? "bg-slate-950/20 text-slate-900"
                                  : item.badge === "New"
                                  ? "bg-emerald-500/15 text-emerald-400"
                                  : "bg-amber-500/15 text-amber-400"
                              }`}
                            >
                              {item.badge}
                            </Badge>
                          )}
                          {item.dot && !item.badge && (
                            <span
                              className={`ms-auto w-2 h-2 rounded-full flex-shrink-0 ${
                                isActive ? "bg-slate-950/30" : "bg-emerald-400/60"
                              }`}
                            />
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
          <SidebarGroup className="py-1 border-t border-white/8 mt-1 pt-2">
            <SidebarGroupLabel className="px-3 py-1 text-[10px] font-bold tracking-[0.18em] text-slate-500 uppercase">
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
                        : "text-slate-400 hover:text-destructive hover:bg-destructive/10"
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
      <SidebarFooter className="p-3 border-t border-white/8">
        <div className="px-3 py-3 rounded-xl bg-white/4 border border-white/8">
          <div className="flex items-center gap-2.5 mb-3">
            <div className="w-8 h-8 rounded-full bg-teal-500/20 border border-teal-500/25 flex items-center justify-center flex-shrink-0">
              <span className="text-sm font-bold text-teal-400">{tenant?.name?.charAt(0) ?? "A"}</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold truncate text-slate-200">{tenant?.name ?? "—"}</p>
              <Badge
                variant="secondary"
                className="text-[10px] px-1.5 h-4 mt-0.5 bg-teal-500/15 text-teal-400 border-0 hover:bg-teal-500/15"
              >
                {plan}
              </Badge>
            </div>
          </div>
          <div className="space-y-1.5" data-testid="sidebar-credits">
            <div className="flex justify-between text-[10px] text-slate-500">
              <span className="flex items-center gap-1">
                <Zap className="w-3 h-3 text-teal-400" />
                {t("sidebar.credits")}
              </span>
              <span className="tabular-nums font-medium text-slate-400">
                {formatTokens(remainingBI)} / {formatTokens(tokenLimitBI)}
              </span>
            </div>
            <Progress
              value={tokenPct}
              className={`h-1 bg-white/8 ${tokenPct > 80 ? "[&>div]:bg-destructive" : "[&>div]:bg-teal-500"}`}
            />
            <p className="text-[10px] text-slate-500">
              {formatTokens(remainingBI)} {t("sidebar.remaining")}
            </p>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
