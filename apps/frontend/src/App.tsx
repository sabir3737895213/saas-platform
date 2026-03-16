import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/layout/sidebar";
import { AdminSidebar } from "@/components/layout/admin-sidebar";
import { AppHeader } from "@/components/layout/header";
import { ActivationWall } from "@/components/activation-wall";
import { SupportWidget } from "@/components/support-widget";
import { CreditWarningBanner } from "@/components/credit-warning-banner";
import { useAuthStore } from "@/store/auth";
import { useLanguage } from "@/hooks/useLanguage";

import Login from "@/pages/auth/login";
import Checkout from "@/pages/auth/checkout";
import CheckoutSuccess from "@/pages/auth/checkout-success";
import Dashboard from "@/pages/tenant/dashboard";
import Conversations from "@/pages/tenant/conversations";
import Customers from "@/pages/tenant/customers";
import CustomerDetail from "@/pages/tenant/customer-detail";
import Catalog from "@/pages/tenant/catalog";
import Campaigns from "@/pages/tenant/campaigns";
import AiAgent from "@/pages/tenant/ai-agent";
import AiTest from "@/pages/tenant/ai-test";
import WhatsAppConnect from "@/pages/tenant/whatsapp-connect";
import Onboarding from "@/pages/tenant/onboarding";
import Orders from "@/pages/tenant/orders";
import FlowBuilder from "@/pages/tenant/flow-builder";
import Integrations from "@/pages/tenant/integrations";
import Media from "@/pages/tenant/media";
import Billing from "@/pages/tenant/billing";
import Settings from "@/pages/tenant/settings";
import AdminLogin from "@/pages/admin/login";
import AdminDashboard from "@/pages/admin/admin-dashboard";
import TenantsList from "@/pages/admin/tenants-list";
import GlobalCampaigns from "@/pages/admin/global-campaigns";
import AuditLogs from "@/pages/admin/audit-logs";
import AdminSettingsPage from "@/pages/admin/admin-settings";
import AiUsagePage from "@/pages/admin/ai-usage";
import AdminAiAgent from "@/pages/admin/admin-ai-agent";
import CreditsPage from "@/pages/admin/credits";
import BillingMonitor from "@/pages/admin/billing-monitor";
import EmailMarketing from "@/pages/tenant/email-marketing";
import DevisAI from "@/pages/tenant/devis";
import DevisBuilder from "@/pages/tenant/devis-builder";
import DevisSettingsPage from "@/pages/tenant/devis-settings";
import DevisDownloads from "@/pages/tenant/devis-downloads";
import EstimateCalc from "@/pages/tenant/estimate-calc";
import QuotesList from "@/pages/tenant/quotes";
import QuoteDetail from "@/pages/tenant/quote-detail";
import QuotePublic from "@/pages/public/quote-public";
import CompanyProfile from "@/pages/tenant/company-profile";
import Landing from "@/pages/landing";
import NotFound from "@/pages/not-found";

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated());
  const user = useAuthStore((s) => s.user);
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user && user.paymentVerified === false) return <Navigate to="/checkout" replace />;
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
          <header className="flex items-center gap-3 px-4 py-2 border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-10 flex-shrink-0 h-14">
            <SidebarTrigger data-testid="button-sidebar-toggle" className="text-muted-foreground hover:text-foreground" />
            <AppHeader />
          </header>
          <ActivationWall />
          <CreditWarningBanner />
          <main className="flex-1 min-h-0 tenant-scroll">
            <Routes>
              <Route path="/"             element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard"    element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
              <Route path="/orders"       element={<ProtectedRoute><Orders /></ProtectedRoute>} />
              <Route path="/conversations" element={<ProtectedRoute><Conversations /></ProtectedRoute>} />
              <Route path="/customers"    element={<ProtectedRoute><Customers /></ProtectedRoute>} />
              <Route path="/customers/:id" element={<ProtectedRoute><CustomerDetail /></ProtectedRoute>} />
              <Route path="/products"     element={<ProtectedRoute><Catalog /></ProtectedRoute>} />
              <Route path="/campaigns"    element={<ProtectedRoute><Campaigns /></ProtectedRoute>} />
              <Route path="/ai-agent"     element={<ProtectedRoute><AiAgent /></ProtectedRoute>} />
              <Route path="/ai-test"      element={<ProtectedRoute><AiTest /></ProtectedRoute>} />
              <Route path="/flow-builder" element={<ProtectedRoute><FlowBuilder /></ProtectedRoute>} />
              <Route path="/whatsapp"     element={<ProtectedRoute><WhatsAppConnect /></ProtectedRoute>} />
              <Route path="/integrations" element={<ProtectedRoute><Integrations /></ProtectedRoute>} />
              <Route path="/media"        element={<ProtectedRoute><Media /></ProtectedRoute>} />
              <Route path="/billing"      element={<ProtectedRoute><Billing /></ProtectedRoute>} />
              <Route path="/settings"     element={<ProtectedRoute><Settings /></ProtectedRoute>} />
              <Route path="/email"        element={<ProtectedRoute><EmailMarketing /></ProtectedRoute>} />
              <Route path="/devis"           element={<ProtectedRoute><DevisAI /></ProtectedRoute>} />
              <Route path="/devis/downloads" element={<ProtectedRoute><DevisDownloads /></ProtectedRoute>} />
              <Route path="/devis-builder"   element={<ProtectedRoute><DevisBuilder /></ProtectedRoute>} />
              <Route path="/devis-settings"  element={<ProtectedRoute><DevisSettingsPage /></ProtectedRoute>} />
              <Route path="/estimate-calc"   element={<ProtectedRoute><EstimateCalc /></ProtectedRoute>} />
              <Route path="/quotes"          element={<ProtectedRoute><QuotesList /></ProtectedRoute>} />
              <Route path="/quotes/:id"      element={<ProtectedRoute><QuoteDetail /></ProtectedRoute>} />
              <Route path="/company-profile" element={<ProtectedRoute><CompanyProfile /></ProtectedRoute>} />
              <Route path="*"             element={<NotFound />} />
            </Routes>
          </main>
        </div>
      </div>
      <SupportWidget />
    </SidebarProvider>
  );
}

function AdminLayout() {
  const isAdmin = useAuthStore((s) => s.isAdmin());
  if (!isAdmin) return <Navigate to="/admin/login" replace />;
  return (
    <SidebarProvider style={{ "--sidebar-width": "16rem", "--sidebar-width-icon": "3.5rem" } as React.CSSProperties}>
      <div className="flex h-screen w-full overflow-hidden">
        <AdminSidebar />
        <div className="flex flex-col flex-1 min-w-0">
          <header className="flex items-center gap-3 px-4 py-2 border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-10 flex-shrink-0 h-14">
            <SidebarTrigger data-testid="button-admin-sidebar-toggle" className="text-muted-foreground hover:text-foreground" />
            <AppHeader adminMode />
          </header>
          <main className="flex-1 overflow-auto">
            <Outlet />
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
            <Route path="/"           element={<Landing />} />
            <Route path="/login"      element={<Login />} />
            <Route path="/checkout"         element={<Checkout />} />
            <Route path="/checkout/success" element={<CheckoutSuccess />} />
            <Route path="/onboarding"       element={<ProtectedRoute><Onboarding /></ProtectedRoute>} />
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route path="/admin" element={<AdminLayout />}>
              <Route index             element={<AdminRoute><AdminDashboard /></AdminRoute>} />
              <Route path="tenants"    element={<AdminRoute><TenantsList /></AdminRoute>} />
              <Route path="campaigns"  element={<AdminRoute><GlobalCampaigns /></AdminRoute>} />
              <Route path="audit-logs" element={<AdminRoute><AuditLogs /></AdminRoute>} />
              <Route path="ai-agent"   element={<AdminRoute><AdminAiAgent /></AdminRoute>} />
              <Route path="ai-usage"        element={<AdminRoute><AiUsagePage /></AdminRoute>} />
              <Route path="credits"         element={<AdminRoute><CreditsPage /></AdminRoute>} />
              <Route path="billing-monitor" element={<AdminRoute><BillingMonitor /></AdminRoute>} />
              <Route path="settings"        element={<AdminRoute><AdminSettingsPage /></AdminRoute>} />
              <Route path="*"          element={<NotFound />} />
            </Route>
            <Route path="/q/:publicId" element={<QuotePublic />} />
            <Route path="/*"          element={<TenantLayout />} />
          </Routes>
          <Toaster />
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}
