import { Switch, Route, useLocation, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { PaymentBanner } from "@/components/payment-banner";
import { isAuthenticated } from "@/lib/auth";
import NotFound from "@/pages/not-found";
import Dashboard from "@/pages/dashboard";
import Conversations from "@/pages/conversations";
import Customers from "@/pages/customers";
import Products from "@/pages/products";
import Campaigns from "@/pages/campaigns";
import Profile from "@/pages/profile";
import WhatsApp from "@/pages/whatsapp";
import Login from "@/pages/login";

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  if (!isAuthenticated()) {
    return <Redirect to="/login" />;
  }
  return <Component />;
}

function AppLayout() {
  const style = {
    "--sidebar-width": "17rem",
    "--sidebar-width-icon": "3.5rem",
  };
  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full overflow-hidden">
        <AppSidebar />
        <div className="flex flex-col flex-1 min-w-0">
          <header className="sticky top-0 z-10 flex-shrink-0">
            <div className="flex items-center justify-between px-4 py-2 border-b bg-background/80 backdrop-blur-sm">
              <SidebarTrigger data-testid="button-sidebar-toggle" />
              <ThemeToggle />
            </div>
            <PaymentBanner />
          </header>
          <main className="flex-1 overflow-hidden">
            <Switch>
              <Route path="/" component={() => <ProtectedRoute component={Dashboard} />} />
              <Route path="/conversations" component={() => <ProtectedRoute component={Conversations} />} />
              <Route path="/customers" component={() => <ProtectedRoute component={Customers} />} />
              <Route path="/products" component={() => <ProtectedRoute component={Products} />} />
              <Route path="/campaigns" component={() => <ProtectedRoute component={Campaigns} />} />
              <Route path="/profile" component={() => <ProtectedRoute component={Profile} />} />
              <Route path="/whatsapp" component={() => <ProtectedRoute component={WhatsApp} />} />
              <Route component={NotFound} />
            </Switch>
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
        <Switch>
          <Route path="/login" component={Login} />
          <Route component={AppLayout} />
        </Switch>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
