import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { CreditCard, Zap, CheckCircle, ArrowRight, BarChart3, Info, AlertTriangle, Ban } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { Tenant } from "@shared/schema";

interface UsageSummary {
  plan: string;
  tokensUsed: number;
  planLimit: number;
  remainingTokens: number;
  estimatedCost: number;
  currency: string;
  sellTokenPricePer1M: number;
  note: string;
}

const PLANS = [
  {
    name: "PRO",
    price: "$29",
    period: "/month",
    color: "border-primary/40 bg-primary/5",
    badge: "bg-primary/20 text-primary border-primary/30",
    features: ["10,000 messages/month", "AI-powered replies", "Campaign builder", "WhatsApp profiles", "Email support"],
  },
  {
    name: "BUSINESS",
    price: "$99",
    period: "/month",
    color: "border-violet-500/40 bg-violet-500/5",
    badge: "bg-violet-500/20 text-violet-400 border-violet-500/30",
    popular: true,
    features: ["100,000 messages/month", "Unlimited AI tokens", "Flow builder access", "API integrations", "Priority support", "Custom AI guidelines"],
  },
];

export default function Billing() {
  const navigate = useNavigate();
  const { data: tenant, isLoading } = useQuery<Tenant>({ queryKey: ["/api/tenant"] });
  const { data: usage, isLoading: usageLoading } = useQuery<UsageSummary>({
    queryKey: ["/api/tenant/billing/usage-summary"],
  });
  const currentPlan = tenant?.plan ?? "PRO";
  const usagePct = usage ? Math.min(100, Math.round((usage.tokensUsed / usage.planLimit) * 100)) : 0;

  return (
    <div className="p-6 space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Billing & Usage</h1>
        <p className="text-muted-foreground text-sm mt-1">Manage your subscription and monitor AI token consumption</p>
      </div>

      {/* AI Token Usage Summary */}
      <Card className="rounded-xl border-border/60" data-testid="card-usage-summary">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-primary" /> AI Token Usage
          </CardTitle>
          <CardDescription className="text-xs">Current billing period consumption</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {usageLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-2 w-full" />
            </div>
          ) : usage ? (
            <>
              <div className="flex items-end justify-between">
                <div>
                  <span className="text-2xl font-bold" data-testid="text-tokens-used">
                    {usage.tokensUsed.toLocaleString()}
                  </span>
                  <span className="text-muted-foreground text-sm ms-1.5">
                    / {usage.planLimit.toLocaleString()} tokens
                  </span>
                </div>
                <Badge
                  className={`text-xs ${usagePct >= 90 ? "bg-destructive/15 text-destructive border-destructive/20" : "bg-primary/15 text-primary border-primary/20"}`}
                  data-testid="badge-usage-pct"
                >
                  {usagePct}% used
                </Badge>
              </div>
              <Progress value={usagePct} className="h-2" data-testid="progress-tokens" />
              <div className="grid grid-cols-2 gap-4 pt-1">
                <div className="rounded-lg bg-muted/30 border border-border/40 p-3">
                  <p className="text-xs text-muted-foreground">Remaining Tokens</p>
                  <p className="text-lg font-semibold mt-0.5" data-testid="text-tokens-remaining">
                    {usage.remainingTokens.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg bg-muted/30 border border-border/40 p-3">
                  <p className="text-xs text-muted-foreground">Estimated Cost</p>
                  <p className="text-lg font-semibold mt-0.5" data-testid="text-estimated-cost">
                    {usage.estimatedCost.toFixed(4)} {usage.currency}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-1.5 text-xs text-muted-foreground pt-1">
                <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                <span>{usage.note}</span>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Usage data unavailable.</p>
          )}
        </CardContent>
      </Card>

      {/* Current plan */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-primary" /> Current Subscription
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between flex-wrap gap-4">
          {isLoading ? <Skeleton className="h-10 w-48" /> : (
            <div className="flex items-center gap-3">
              <div>
                <p className="text-2xl font-bold">{currentPlan}</p>
                <p className="text-xs text-muted-foreground">
                  {tenant?.status === "SUSPENDED"
                    ? "Account suspended · contact support"
                    : tenant?.paymentVerified
                    ? "Active subscription · renews monthly"
                    : "Payment not verified · complete setup to unlock"}
                </p>
              </div>
              {tenant?.status === "SUSPENDED" ? (
                <Badge className="bg-destructive/15 text-destructive border-destructive/20">
                  <Ban className="w-3 h-3 me-1" />
                  Suspended
                </Badge>
              ) : tenant?.paymentVerified ? (
                <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/20">
                  <CheckCircle className="w-3 h-3 me-1" />
                  Active
                </Badge>
              ) : (
                <Badge className="bg-yellow-500/15 text-yellow-500 border-yellow-500/20">
                  <AlertTriangle className="w-3 h-3 me-1" />
                  Unverified
                </Badge>
              )}
            </div>
          )}
          <Button variant="outline" size="sm" className="border-border/60" onClick={() => navigate("/checkout")}>
            Manage Payment
          </Button>
        </CardContent>
      </Card>

      {/* Plan comparison */}
      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">Available Plans</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {PLANS.map(plan => (
            <Card key={plan.name} className={`rounded-xl relative ${plan.color} ${plan.popular ? "border-2" : "border"}`} data-testid={`plan-card-${plan.name.toLowerCase()}`}>
              {plan.popular && (
                <div className="absolute -top-3 start-1/2 -translate-x-1/2">
                  <Badge className="bg-violet-500 text-white border-0 px-3">Most Popular</Badge>
                </div>
              )}
              <CardContent className="p-5 space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <Badge className={`text-xs ${plan.badge}`}>{plan.name}</Badge>
                    <div className="flex items-end gap-1 mt-2">
                      <span className="text-3xl font-bold">{plan.price}</span>
                      <span className="text-muted-foreground text-sm mb-1">{plan.period}</span>
                    </div>
                  </div>
                  <Zap className="w-5 h-5 text-primary mt-1" />
                </div>
                <ul className="space-y-2">
                  {plan.features.map(f => (
                    <li key={f} className="flex items-center gap-2 text-xs text-muted-foreground">
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button
                  className={`w-full gap-2 ${currentPlan === plan.name
                    ? "bg-muted text-muted-foreground cursor-default"
                    : plan.popular
                    ? "bg-violet-600 hover:bg-violet-500 text-white"
                    : "bg-primary hover:bg-primary/90 text-white"
                  }`}
                  disabled={currentPlan === plan.name}
                  onClick={() => currentPlan !== plan.name && navigate(`/checkout?plan=${plan.name}`)}
                  data-testid={`button-select-${plan.name.toLowerCase()}`}
                >
                  {currentPlan === plan.name ? "Current Plan" : "Upgrade"}
                  {currentPlan !== plan.name && <ArrowRight className="w-4 h-4" />}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Invoice history */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Invoice History</CardTitle>
          <CardDescription className="text-xs">Your recent billing activity</CardDescription>
        </CardHeader>
        <CardContent className="px-5 py-8 text-center" data-testid="invoice-empty-state">
          <p className="text-sm text-muted-foreground">No invoices yet.</p>
          <p className="text-xs text-muted-foreground mt-1">Invoices will appear here once payments are processed.</p>
        </CardContent>
      </Card>
    </div>
  );
}
