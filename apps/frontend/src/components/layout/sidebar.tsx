import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup,
  SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  LayoutDashboard, ShoppingCart, Smartphone, GitBranch,
  Megaphone, Bot, Package, Users, Plug, Image, AppWindow,
  CreditCard, Settings, Zap, ShieldCheck, FlaskConical, Mail, HardHat, Hammer,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useQuery } from "@tanstack/react-query";
import { type Tenant, type WhatsAppSession } from "@shared/schema";
import { useAuthStore } from "@/store/auth";

const PLAN_LIMITS: Record<string, number> = { FREE: 100, PRO: 10000, BUSINESS: 100000 };

const NAV_GROUPS = [
  {
    label: "Main",
    items: [
      { key: "dashboard",  url: "/",         icon: LayoutDashboard, exact: true },
      { key: "orders",     url: "/orders",    icon: ShoppingCart },
      { key: "whatsapp",   url: "/whatsapp",  icon: Smartphone, dot: true },
    ],
  },
  {
    label: "Automation",
    items: [
      { key: "flow-builder", url: "/flow-builder", icon: GitBranch },
      { key: "campaigns",    url: "/campaigns",     icon: Megaphone },
      { key: "email",          url: "/email",          icon: Mail },
      { key: "devis-builder",  url: "/devis-builder",  icon: Hammer },
      { key: "devis",          url: "/devis",          icon: HardHat },
      { key: "ai-agent",       url: "/ai-agent",       icon: Bot },
      { key: "ai-test",      url: "/ai-test",       icon: FlaskConical },
    ],
  },
  {
    label: "Data",
    items: [
      { key: "products",  url: "/products",  icon: Package },
      { key: "customers", url: "/customers", icon: Users },
    ],
  },
  {
    label: "Platform",
    items: [
      { key: "integrations", url: "/integrations", icon: Plug },
      { key: "media",        url: "/media",         icon: Image },
      { key: "apps",         url: "/apps",          icon: AppWindow },
    ],
  },
  {
    label: "Account",
    items: [
      { key: "billing",  url: "/billing",  icon: CreditCard },
      { key: "settings", url: "/settings", icon: Settings },
    ],
  },
];

const NAV_LABELS: Record<string, string> = {
  dashboard:    "nav.dashboard",
  orders:       "nav.orders",
  whatsapp:     "nav.whatsapp",
  "flow-builder": "nav.flowBuilder",
  campaigns:    "nav.campaigns",
  "ai-agent":   "nav.aiAgent",
  "ai-test":    "AI Test",
  email:           "Email Marketing",
  "devis-builder": "Devis Builder",
  devis:           "Estimates",
  products:     "nav.products",
  customers:    "nav.customers",
  integrations: "nav.integrations",
  media:        "nav.media",
  apps:         "nav.apps",
  billing:      "nav.billing",
  settings:     "nav.settings",
};

export function AppSidebar() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const { data: tenant } = useQuery<Tenant>({ queryKey: ["/api/tenant"] });
  const { data: session } = useQuery<WhatsAppSession | null>({ queryKey: ["/api/tenant/session"] });

  const plan = tenant?.plan ?? "PRO";
  const msgLimit = PLAN_LIMITS[plan] ?? 10000;
  const msgUsed = tenant?.messagesUsed ?? 0;
  const msgPct = Math.min((msgUsed / msgLimit) * 100, 100);
  const isWaConnected = (session as any)?.connected;

  return (
    <Sidebar>
      {/* Brand */}
      <SidebarHeader className="px-4 py-4 border-b border-sidebar-border">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0 shadow-lg">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="font-bold text-sm leading-none tracking-tight">WhatsDash</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">AI WhatsApp Platform</p>
          </div>
        </div>
      </SidebarHeader>

      {/* Nav */}
      <SidebarContent className="py-2 gap-0">
        {NAV_GROUPS.map((group) => (
          <SidebarGroup key={group.label} className="py-1">
            <SidebarGroupLabel className="px-3 py-1 text-[10px] font-semibold tracking-widest text-muted-foreground/60 uppercase">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const isActive = item.exact ? pathname === item.url : pathname.startsWith(item.url);
                  const label = NAV_LABELS[item.key] ? t(NAV_LABELS[item.key]) : item.key;
                  return (
                    <SidebarMenuItem key={item.key}>
                      <SidebarMenuButton
                        asChild
                        data-active={isActive}
                        className={`mx-1 rounded-lg transition-all duration-200 ${
                          isActive
                            ? "bg-primary/15 text-primary font-medium"
                            : "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent"
                        }`}
                      >
                        <Link to={item.url} data-testid={`nav-${item.key}`}>
                          <item.icon className={`w-4 h-4 flex-shrink-0 ${isActive ? "text-primary" : ""}`} />
                          <span className="truncate">{label}</span>
                          {item.dot && item.key === "whatsapp" && (
                            <span className={`ms-auto w-2 h-2 rounded-full flex-shrink-0 ${
                              isWaConnected ? "bg-emerald-400" : "bg-slate-600"
                            }`} />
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

        {/* Admin Panel link — only visible when an active admin session exists */}
        {isAdmin && (
          <SidebarGroup className="py-1">
            <SidebarGroupLabel className="px-3 py-1 text-[10px] font-semibold tracking-widest text-muted-foreground/60 uppercase">
              System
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

      {/* Footer: tenant + usage */}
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
          <div className="space-y-1.5">
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>Messages used</span>
              <span>{msgUsed.toLocaleString()} / {msgLimit.toLocaleString()}</span>
            </div>
            <Progress value={msgPct} className="h-1.5 bg-sidebar-border [&>div]:bg-primary" />
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
