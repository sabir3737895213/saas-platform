import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup,
  SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem,
} from "@/components/ui/sidebar";
import { LayoutDashboard, Users, Megaphone, ShieldCheck, ScrollText, Settings, Activity, Bot, Coins, BarChart3 } from "lucide-react";

export function AdminSidebar() {
  const { t } = useTranslation();
  const { pathname } = useLocation();

  const adminNav = [
    { key: "overview",        url: "/admin",              icon: LayoutDashboard, label: t("nav.overview") },
    { key: "tenants",         url: "/admin/tenants",      icon: Users,           label: t("nav.tenants") },
    { key: "globalCampaigns", url: "/admin/campaigns",    icon: Megaphone,       label: t("nav.globalCampaigns") },
    { key: "aiAgent",         url: "/admin/ai-agent",     icon: Bot,             label: "AI Agent" },
    { key: "credits",         url: "/admin/credits",        icon: Coins,      label: "Credits & Usage" },
    { key: "billingMonitor",  url: "/admin/billing-monitor", icon: BarChart3,  label: "Billing Monitor" },
    { key: "aiUsage",         url: "/admin/ai-usage",       icon: Activity,    label: "AI Usage" },
    { key: "auditLogs",       url: "/admin/audit-logs",   icon: ScrollText,      label: "Audit Logs" },
    { key: "settings",        url: "/admin/settings",     icon: Settings,        label: "Platform Settings" },
  ];

  return (
    <Sidebar>
      <SidebarHeader className="p-4 border-b border-sidebar-border">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-md bg-destructive flex items-center justify-center flex-shrink-0">
            <ShieldCheck className="w-4 h-4 text-destructive-foreground" />
          </div>
          <div>
            <p className="font-bold text-sm leading-none">WhatsDash</p>
            <p className="text-xs text-muted-foreground mt-0.5">{t("admin.title")}</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent className="py-2">
        <SidebarGroup>
          <SidebarGroupLabel className="px-4 text-xs">Administration</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {adminNav.map((item) => {
                const isActive = item.url === "/admin"
                  ? pathname === "/admin"
                  : pathname.startsWith(item.url);
                return (
                  <SidebarMenuItem key={item.key}>
                    <SidebarMenuButton asChild data-active={isActive}>
                      <Link to={item.url} data-testid={`admin-nav-${item.key}`}>
                        <item.icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-3 border-t border-sidebar-border">
        <div className="px-2 py-2 rounded-md bg-sidebar-accent">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-destructive/20 flex items-center justify-center flex-shrink-0">
              <ShieldCheck className="w-4 h-4 text-destructive" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold">Administrator</p>
              <p className="text-[10px] text-muted-foreground">Full access</p>
            </div>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
