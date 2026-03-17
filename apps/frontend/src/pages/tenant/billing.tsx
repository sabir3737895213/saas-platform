import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { CreditCard, Zap, BarChart3, Info, AlertTriangle, Ban, CheckCircle, Package, Loader2, Plug } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "react-i18next";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Tenant } from "@shared/schema";
import { TOKEN_PACKS, type PackKey } from "@/lib/tokenPacks";
import { INTEGRATION_MONTHLY_EUR, type IntegrationStatusResponse } from "@/lib/integrationBilling";

interface UsageSummary {
  plan: string;
  tokensUsed: number;
  planLimit: number;
  tokenTopupTotal: number;
  remainingTokens: number;
  estimatedCost: number;
  currency: string;
  sellTokenPricePer1M: number;
  note: string;
}

export default function Billing() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [loadingPack, setLoadingPack] = useState<PackKey | null>(null);

  const { data: tenant, isLoading } = useQuery<Tenant>({ queryKey: ["/api/tenant"] });
  const { data: usage, isLoading: usageLoading } = useQuery<UsageSummary>({
    queryKey: ["/api/tenant/billing/usage-summary"],
  });
  const { data: integrationStatus, isLoading: intLoading } = useQuery<IntegrationStatusResponse>({
    queryKey: ["/api/tenant/integrations/status"],
  });
  const usagePct = usage ? Math.min(100, Math.round((usage.tokensUsed / usage.planLimit) * 100)) : 0;

  // Handle Stripe return
  useEffect(() => {
    const topup = searchParams.get("topup");
    if (topup === "success") {
      toast({
        title: t("billing.paymentSuccess"),
        description: t("billing.paymentSuccessDesc"),
      });
      // Poll for updated balance and clean URL
      const interval = setInterval(() => {
        queryClient.invalidateQueries({ queryKey: ["/api/tenant"] });
        queryClient.invalidateQueries({ queryKey: ["/api/tenant/billing/usage-summary"] });
      }, 3000);
      setTimeout(() => clearInterval(interval), 30_000);
      navigate("/billing", { replace: true });
    } else if (topup === "cancelled") {
      toast({
        title: t("billing.paymentCancelled"),
        description: t("billing.paymentCancelledDesc"),
        variant: "destructive",
      });
      navigate("/billing", { replace: true });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleTopUp = async (packKey: PackKey) => {
    setLoadingPack(packKey);
    try {
      const res = await apiRequest("POST", "/api/tenant/billing/create-topup-session", { packKey });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "STRIPE_NOT_CONFIGURED") {
          toast({
            title: t("billing.paymentUnavailable"),
            description: t("billing.paymentUnavailableDesc"),
            variant: "destructive",
          });
        } else {
          toast({ title: t("common.error"), description: data.error ?? "Could not start checkout.", variant: "destructive" });
        }
        return;
      }
      if (data.url) window.location.href = data.url;
    } catch {
      toast({ title: t("billing.networkError"), description: t("billing.tryAgain"), variant: "destructive" });
    } finally {
      setLoadingPack(null);
    }
  };

  const activeIntegrationCount = integrationStatus?.activeCount ?? 0;
  const monthlyIntegrationCost = integrationStatus?.monthlyEur ?? 0;

  return (
    <div className="p-6 space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t("billing.title")}</h1>
        <p className="text-muted-foreground text-sm mt-1">{t("billing.subtitle")}</p>
      </div>

      {/* AI Token Usage Summary */}
      <Card className="rounded-xl border-border/60" data-testid="card-usage-summary">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-primary" /> {t("billing.tokenUsageTitle")}
          </CardTitle>
          <CardDescription className="text-xs">{t("billing.tokenUsageDesc")}</CardDescription>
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
                    {usage.tokenTopupTotal > 0 && (
                      <span className="text-primary ms-1 text-xs">(+{usage.tokenTopupTotal.toLocaleString()} top-up)</span>
                    )}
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
                  <p className="text-xs text-muted-foreground">{t("billing.remainingTokens")}</p>
                  <p className="text-lg font-semibold mt-0.5" data-testid="text-tokens-remaining">
                    {usage.remainingTokens.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg bg-muted/30 border border-border/40 p-3">
                  <p className="text-xs text-muted-foreground">{t("billing.estimatedCost")}</p>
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
            <p className="text-sm text-muted-foreground">{t("billing.unavailable")}</p>
          )}
        </CardContent>
      </Card>

      {/* Account status */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-primary" /> {t("billing.accountStatus")}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between flex-wrap gap-4">
          {isLoading ? <Skeleton className="h-10 w-48" /> : (
            <div className="flex items-center gap-3">
              <div>
                <p className="text-2xl font-bold">{tenant?.plan ?? "PRO"}</p>
                <p className="text-xs text-muted-foreground">
                  {tenant?.status === "SUSPENDED"
                    ? t("billing.statusSuspended")
                    : tenant?.paymentVerified
                    ? t("billing.statusActive")
                    : t("billing.statusUnverified")}
                </p>
              </div>
              {tenant?.status === "SUSPENDED" ? (
                <Badge className="bg-destructive/15 text-destructive border-destructive/20">
                  <Ban className="w-3 h-3 me-1" />{t("billing.suspended")}
                </Badge>
              ) : tenant?.paymentVerified ? (
                <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/20">
                  <CheckCircle className="w-3 h-3 me-1" />{t("billing.active")}
                </Badge>
              ) : (
                <Badge className="bg-yellow-500/15 text-yellow-500 border-yellow-500/20">
                  <AlertTriangle className="w-3 h-3 me-1" />{t("billing.unverified")}
                </Badge>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Integration Billing */}
      <Card className="rounded-xl border-border/60" data-testid="card-integration-billing">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Plug className="w-4 h-4 text-primary" /> {t("billing.integrationBilling")}
          </CardTitle>
          <CardDescription className="text-xs">{t("billing.integrationBillingDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {intLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-lg bg-muted/30 border border-border/40 p-3">
                  <p className="text-xs text-muted-foreground">{t("billing.activeIntegrations")}</p>
                  <p className="text-lg font-semibold mt-0.5" data-testid="text-active-integrations">
                    {activeIntegrationCount}
                  </p>
                </div>
                <div className="rounded-lg bg-muted/30 border border-border/40 p-3">
                  <p className="text-xs text-muted-foreground">{t("billing.monthlyTotal")}</p>
                  <p className="text-lg font-semibold mt-0.5" data-testid="text-integration-monthly-cost">
                    €{monthlyIntegrationCost.toFixed(2)}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                <span>
                  Each connected integration is billed at €{INTEGRATION_MONTHLY_EUR}/month separately from AI token usage.
                  {activeIntegrationCount === 0 && ` ${t("billing.noIntegrationsActive")}`}
                </span>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Token Top-Up Packs */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            {t("billing.topupPacks")}
          </h2>
          <Badge className="text-[10px] bg-muted text-muted-foreground border-border/60">
            1€ = 1,000 tokens
          </Badge>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {TOKEN_PACKS.map((pack) => (
            <Card
              key={pack.key}
              className="rounded-xl border border-border/60 bg-muted/20"
              data-testid={`card-pack-${pack.price}`}
            >
              <CardContent className="p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                    {pack.label}
                  </span>
                  <Package className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-2xl font-bold leading-none">{pack.price}€</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {pack.tokens >= 1_000 ? `${(pack.tokens / 1_000).toFixed(0)}K tokens` : `${pack.tokens} tokens`}
                  </p>
                </div>
                <Button
                  size="sm"
                  className="w-full mt-1 text-xs gap-1.5"
                  disabled={loadingPack !== null}
                  onClick={() => handleTopUp(pack.key)}
                  data-testid={`button-topup-${pack.key}`}
                >
                  {loadingPack === pack.key ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Zap className="w-3 h-3" />
                  )}
                  {loadingPack === pack.key ? t("billing.redirecting") : `Top Up ${pack.price}€`}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
        <p className="text-xs text-muted-foreground mt-3 flex items-start gap-1.5">
          <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
          {t("billing.stripeNote")}
        </p>
      </div>

      {/* Invoice history */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">{t("billing.invoiceHistory")}</CardTitle>
          <CardDescription className="text-xs">{t("billing.invoiceHistoryDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="px-5 py-8 text-center" data-testid="invoice-empty-state">
          <p className="text-sm text-muted-foreground">{t("billing.noInvoices")}</p>
          <p className="text-xs text-muted-foreground mt-1">{t("billing.invoicesNote")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
