import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/layout/sidebar";
import { AdminSidebar } from "@/components/layout/admin-sidebar";
import { AppHeader } from "@/components/layout/header";
import { ActivationWall } from "@/components/activation-wall";
import { useAuthStore } from "@/store/auth";
import { useLanguage } from "@/hooks/useLanguage";

import Login from "@/pages/auth/login";
import Checkout from "@/pages/auth/checkout";
import Dashboard from "@/pages/tenant/dashboard";
import Conversations from "@/pages/tenant/conversations";
import Customers from "@/pages/tenant/customers";
import Catalog from "@/pages/tenant/catalog";
import Campaigns from "@/pages/tenant/campaigns";
import ProfileEdit from "@/pages/tenant/profile-edit";
import WhatsAppConnect from "@/pages/tenant/whatsapp-connect";
import Onboarding from "@/pages/tenant/onboarding";
import AdminLogin from "@/pages/admin/login";
import AdminDashboard from "@/pages/admin/admin-dashboard";
import TenantsList from "@/pages/admin/tenants-list";
import GlobalCampaigns from "@/pages/admin/global-campaigns";
import NotFound from "@/pages/not-found";

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated());
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const isAdmin = useAuthStore((s) => s.isAdmin());
  if (!isAdmin) return <Navigate to="/admin/login" replace />;
  return <>{children}</>;
}

function LanguageInit() {
  useLanguage();
  return null;
}

function TenantLayout() {
  return (
    <SidebarProvider style={{ "--sidebar-width": "17rem", "--sidebar-width-icon": "3.5rem" } as React.CSSProperties}>
      <div className="flex h-screen w-full overflow-hidden">
        <AppSidebar />
        <div className="flex flex-col flex-1 min-w-0">
          <header className="flex items-center justify-between px-4 py-2 border-b bg-background/80 backdrop-blur-sm sticky top-0 z-10 flex-shrink-0">
            <SidebarTrigger data-testid="button-sidebar-toggle" />
            <AppHeader />
          </header>
          <ActivationWall />
          <main className="flex-1 overflow-hidden">
            <Routes>
              <Route path="/"              element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
              <Route path="/conversations" element={<ProtectedRoute><Conversations /></ProtectedRoute>} />
              <Route path="/customers"     element={<ProtectedRoute><Customers /></ProtectedRoute>} />
              <Route path="/products"      element={<ProtectedRoute><Catalog /></ProtectedRoute>} />
              <Route path="/campaigns"     element={<ProtectedRoute><Campaigns /></ProtectedRoute>} />
              <Route path="/profile"       element={<ProtectedRoute><ProfileEdit /></ProtectedRoute>} />
              <Route path="/whatsapp"      element={<ProtectedRoute><WhatsAppConnect /></ProtectedRoute>} />
              <Route path="*"              element={<NotFound />} />
            </Routes>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

function AdminLayout() {
  return (
    <SidebarProvider style={{ "--sidebar-width": "16rem", "--sidebar-width-icon": "3.5rem" } as React.CSSProperties}>
      <div className="flex h-screen w-full overflow-hidden">
        <AdminSidebar />
        <div className="flex flex-col flex-1 min-w-0">
          <header className="flex items-center justify-between px-4 py-2 border-b bg-background/80 backdrop-blur-sm sticky top-0 z-10 flex-shrink-0">
            <SidebarTrigger data-testid="button-admin-sidebar-toggle" />
            <AppHeader adminMode />
          </header>
          <main className="flex-1 overflow-auto">
            <Routes>
              <Route index             element={<AdminRoute><AdminDashboard /></AdminRoute>} />
              <Route path="tenants"   element={<AdminRoute><TenantsList /></AdminRoute>} />
              <Route path="campaigns" element={<AdminRoute><GlobalCampaigns /></AdminRoute>} />
              <Route path="*"         element={<NotFound />} />
            </Routes>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <BrowserRouter>
          <LanguageInit />
          <Routes>
            <Route path="/login"      element={<Login />} />
            <Route path="/checkout"   element={<Checkout />} />
            <Route path="/onboarding" element={<ProtectedRoute><Onboarding /></ProtectedRoute>} />
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route path="/admin/*"    element={<AdminLayout />} />
            <Route path="/*"          element={<TenantLayout />} />
          </Routes>
          <Toaster />
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}
