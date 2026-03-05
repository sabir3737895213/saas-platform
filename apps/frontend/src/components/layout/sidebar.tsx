import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup,
  SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  LayoutDashboard, MessageSquare, Users, Package, Megaphone,
  User, Smartphone, Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useQuery } from "@tanstack/react-query";
import { type Tenant, type WhatsAppSession } from "@shared/schema";

const PLAN_LIMITS: Record<string, number> = { FREE: 100, PRO: 10000, BUSINESS: 100000 };

export function AppSidebar() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { data: tenant } = useQuery<Tenant>({ queryKey: ["/api/tenant"] });
  const { data: session } = useQuery<WhatsAppSession | null>({ queryKey: ["/api/tenant/session"] });

  const navItems = [
    { key: "dashboard",     url: "/",              icon: LayoutDashboard, label: t("nav.dashboard") },
    { key: "conversations", url: "/conversations", icon: MessageSquare,   label: t("nav.conversations") },
    { key: "customers",     url: "/customers",     icon: Users,           label: t("nav.customers") },
    { key: "products",      url: "/products",      icon: Package,         label: t("nav.products") },
    { key: "campaigns",     url: "/campaigns",     icon: Megaphone,       label: t("nav.campaigns") },
    { key: "profile",       url: "/profile",       icon: User,            label: t("nav.profile") },
    { key: "whatsapp",      url: "/whatsapp",      icon: Smartphone,      label: t("nav.whatsapp") },
  ];

  const plan = tenant?.plan ?? "PRO";
  const msgLimit = PLAN_LIMITS[plan] ?? 10000;
  const msgUsed = tenant?.messagesUsed ?? 0;
  const msgPct = Math.min((msgUsed / msgLimit) * 100, 100);

  return (
    <Sidebar>
      <SidebarHeader className="p-4 border-b border-sidebar-border">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-md bg-primary flex items-center justify-center flex-shrink-0">
            <Zap className="w-4 h-4 text-primary-foreground" />
          </div>
          <div>
            <p className="font-bold text-sm leading-none">WhatsDash</p>
            <p className="text-xs text-muted-foreground mt-0.5">AI WhatsApp Platform</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent className="py-2">
        <SidebarGroup>
          <SidebarGroupLabel className="px-4 text-xs">Menu</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => {
                const isActive = item.url === "/" ? pathname === "/" : pathname.startsWith(item.url);
                return (
                  <SidebarMenuItem key={item.key}>
                    <SidebarMenuButton asChild data-active={isActive}>
                      <Link to={item.url} data-testid={`nav-${item.key}`}>
                        <item.icon className="w-4 h-4" />
                        <span>{item.label}</span>
                        {item.key === "whatsapp" && (session as any)?.connected && (
                          <span className="ms-auto w-2 h-2 rounded-full bg-green-500 flex-shrink-0" />
                        )}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-3 border-t border-sidebar-border space-y-2">
        <div className="px-2 py-2.5 rounded-md bg-sidebar-accent">
          <div className="flex items-center gap-2.5 mb-2">
            <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
              <span className="text-sm font-bold text-primary">{tenant?.name?.charAt(0) ?? "A"}</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold truncate">{tenant?.name ?? "…"}</p>
              <Badge variant="secondary" className="text-[10px] px-1.5 h-4 mt-0.5">{plan}</Badge>
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>Messages</span>
              <span>{msgUsed.toLocaleString()} / {msgLimit.toLocaleString()}</span>
            </div>
            <Progress value={msgPct} className="h-1" />
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
