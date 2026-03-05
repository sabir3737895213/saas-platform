import { Switch, Route, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/layout/sidebar";
import { AdminSidebar } from "@/components/layout/admin-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { ActivationWall } from "@/components/activation-wall";
import { isAuthenticated, isAdmin } from "@/lib/auth";

// ── Auth pages ────────────────────────────────────────────────────────────────
import Login from "@/pages/auth/login";
import Checkout from "@/pages/auth/checkout";

// ── Tenant pages ──────────────────────────────────────────────────────────────
import Dashboard from "@/pages/tenant/dashboard";
import Conversations from "@/pages/tenant/conversations";
import Customers from "@/pages/tenant/customers";
import Catalog from "@/pages/tenant/catalog";
import Campaigns from "@/pages/tenant/campaigns";
import ProfileEdit from "@/pages/tenant/profile-edit";
import WhatsAppConnect from "@/pages/tenant/whatsapp-connect";

// ── Admin pages ───────────────────────────────────────────────────────────────
import AdminLogin from "@/pages/admin/login";
import AdminDashboard from "@/pages/admin/admin-dashboard";
import TenantsList from "@/pages/admin/tenants-list";
import GlobalCampaigns from "@/pages/admin/global-campaigns";

import NotFound from "@/pages/not-found";

// ── Guards ────────────────────────────────────────────────────────────────────

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  if (!isAuthenticated()) return <Redirect to="/login" />;
  return <Component />;
}

function AdminRoute({ component: Component }: { component: React.ComponentType }) {
  if (!isAdmin()) return <Redirect to="/admin/login" />;
  return <Component />;
}

// ── Tenant layout ─────────────────────────────────────────────────────────────

function TenantLayout() {
  const style = {
    "--sidebar-width": "17rem",
    "--sidebar-width-icon": "3.5rem",
  };
  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full overflow-hidden">
        <AppSidebar />
        <div className="flex flex-col flex-1 min-w-0">
          <header className="flex items-center justify-between px-4 py-2 border-b bg-background/80 backdrop-blur-sm sticky top-0 z-10 flex-shrink-0">
            <SidebarTrigger data-testid="button-sidebar-toggle" />
            <ThemeToggle />
          </header>
          <ActivationWall />
          <main className="flex-1 overflow-hidden">
            <Switch>
              <Route path="/"             component={() => <ProtectedRoute component={Dashboard} />} />
              <Route path="/conversations" component={() => <ProtectedRoute component={Conversations} />} />
              <Route path="/customers"    component={() => <ProtectedRoute component={Customers} />} />
              <Route path="/products"     component={() => <ProtectedRoute component={Catalog} />} />
              <Route path="/campaigns"    component={() => <ProtectedRoute component={Campaigns} />} />
              <Route path="/profile"      component={() => <ProtectedRoute component={ProfileEdit} />} />
              <Route path="/whatsapp"     component={() => <ProtectedRoute component={WhatsAppConnect} />} />
              <Route component={NotFound} />
            </Switch>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

// ── Admin layout ──────────────────────────────────────────────────────────────

function AdminLayout() {
  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3.5rem",
  };
  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full overflow-hidden">
        <AdminSidebar />
        <div className="flex flex-col flex-1 min-w-0">
          <header className="flex items-center justify-between px-4 py-2 border-b bg-background/80 backdrop-blur-sm sticky top-0 z-10 flex-shrink-0">
            <SidebarTrigger data-testid="button-admin-sidebar-toggle" />
            <ThemeToggle />
          </header>
          <main className="flex-1 overflow-hidden">
            <Switch>
              <Route path="/admin"           component={() => <AdminRoute component={AdminDashboard} />} />
              <Route path="/admin/tenants"   component={() => <AdminRoute component={TenantsList} />} />
              <Route path="/admin/campaigns" component={() => <AdminRoute component={GlobalCampaigns} />} />
              <Route component={NotFound} />
            </Switch>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

// ── Root router ───────────────────────────────────────────────────────────────

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Switch>
          <Route path="/login"       component={Login} />
          <Route path="/checkout"    component={() => <ProtectedRoute component={Checkout} />} />
          <Route path="/admin/login" component={AdminLogin} />
          <Route path="/admin"       component={AdminLayout} />
          <Route path="/admin/:rest*" component={AdminLayout} />
          <Route                     component={TenantLayout} />
        </Switch>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
