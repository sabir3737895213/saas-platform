import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { BarChart3, AlertTriangle, Plug, Zap, Users } from "lucide-react";
import { adminApiClient } from "@/services/api-client";

type Window = "24h" | "7d" | "1m" | "1y";

interface TenantRow {
  tenantId: string;
  name: string;
  email: string;
  plan: string;
  tokensUsed: number;
  tokenTopupTotal: number;
  planLimit: number;
  remaining: number;
  integrationCount: number;
  isLowBalance: boolean;
}

interface PurposeRow {
  purpose: string;
  callCount: number;
  totalTokens: number;
}

interface BillingOverview {
  tenants: TenantRow[];
  purposeBreakdown: PurposeRow[];
  totals: {
    tokensInWindow: number;
    lowBalanceCount: number;
    activeIntegrationCount: number;
    integrationMonthlyEur: number;
  };
}

const WINDOW_LABELS: { key: Window; label: string }[] = [
  { key: "24h", label: "24 hours" },
  { key: "7d",  label: "7 days"  },
  { key: "1m",  label: "1 month" },
  { key: "1y",  label: "1 year"  },
];

const PLAN_COLOR: Record<string, string> = {
  FREE:     "bg-muted text-muted-foreground",
  PRO:      "bg-blue-500/15 text-blue-500",
  BUSINESS: "bg-violet-500/15 text-violet-500",
};

export default function BillingMonitor() {
  const [window, setWindow] = useState<Window>("7d");

  const { data, isLoading } = useQuery<BillingOverview>({
    queryKey: ["/api/admin/billing-overview", window],
    queryFn: () =>
      adminApiClient.get(`/api/admin/billing-overview?window=${window}`).then((r) => r.json()),
    refetchInterval: 60_000,
  });

  const totals = data?.totals;

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <BarChart3 className="w-6 h-6 text-primary" />
          <div>
            <h1 className="text-2xl font-bold" data-testid="text-billing-monitor-title">Billing Monitor</h1>
            <p className="text-muted-foreground text-sm mt-0.5">Token usage, balances, and integration revenue</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {WINDOW_LABELS.map(({ key, label }) => (
            <Button
              key={key}
              variant={window === key ? "default" : "outline"}
              size="sm"
              className="text-xs"
              onClick={() => setWindow(key)}
              data-testid={`button-window-${key}`}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 flex items-start gap-3">
            <Zap className="w-5 h-5 text-primary mt-0.5 shrink-0" />
            <div>
              <p className="text-xs text-muted-foreground">Tokens in window</p>
              {isLoading ? <Skeleton className="h-7 w-20 mt-1" /> : (
                <p className="text-2xl font-bold tabular-nums mt-0.5" data-testid="text-tokens-in-window">
                  {(totals?.tokensInWindow ?? 0).toLocaleString()}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className={!isLoading && (totals?.lowBalanceCount ?? 0) > 0 ? "border-red-500/40" : ""}>
          <CardContent className="p-4 flex items-start gap-3">
            <AlertTriangle className={`w-5 h-5 mt-0.5 shrink-0 ${!isLoading && (totals?.lowBalanceCount ?? 0) > 0 ? "text-red-500" : "text-muted-foreground"}`} />
            <div>
              <p className="text-xs text-muted-foreground">Critical balance tenants</p>
              {isLoading ? <Skeleton className="h-7 w-12 mt-1" /> : (
                <p className={`text-2xl font-bold tabular-nums mt-0.5 ${(totals?.lowBalanceCount ?? 0) > 0 ? "text-red-500" : ""}`} data-testid="text-low-balance-count">
                  {totals?.lowBalanceCount ?? 0}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-start gap-3">
            <Plug className="w-5 h-5 text-emerald-500 mt-0.5 shrink-0" />
            <div>
              <p className="text-xs text-muted-foreground">Active integrations</p>
              {isLoading ? <Skeleton className="h-7 w-12 mt-1" /> : (
                <p className="text-2xl font-bold tabular-nums mt-0.5" data-testid="text-active-integrations-count">
                  {totals?.activeIntegrationCount ?? 0}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-start gap-3">
            <Users className="w-5 h-5 text-violet-500 mt-0.5 shrink-0" />
            <div>
              <p className="text-xs text-muted-foreground">Integration MRR</p>
              {isLoading ? <Skeleton className="h-7 w-16 mt-1" /> : (
                <p className="text-2xl font-bold tabular-nums mt-0.5" data-testid="text-integration-mrr">
                  €{(totals?.integrationMonthlyEur ?? 0).toFixed(2)}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Per-tenant table */}
        <Card className="xl:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Per-tenant usage</CardTitle>
            <CardDescription>Sorted by total tokens consumed — all-time cumulative</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-4 space-y-2">
                {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
              </div>
            ) : !data?.tenants.length ? (
              <p className="p-6 text-center text-sm text-muted-foreground">No tenants yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="text-left px-4 py-2 font-medium">Tenant</th>
                      <th className="text-left px-4 py-2 font-medium">Plan</th>
                      <th className="text-right px-4 py-2 font-medium">Used</th>
                      <th className="text-right px-4 py-2 font-medium">Remaining</th>
                      <th className="text-right px-4 py-2 font-medium">Integr.</th>
                      <th className="text-right px-4 py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.tenants.map((t) => (
                      <tr
                        key={t.tenantId}
                        className={`hover:bg-muted/30 transition-colors ${t.isLowBalance ? "bg-red-500/5" : ""}`}
                        data-testid={`row-tenant-billing-${t.tenantId}`}
                      >
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-xs truncate max-w-[140px]">{t.name || "—"}</p>
                          <p className="text-[10px] text-muted-foreground truncate max-w-[140px]">{t.email}</p>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${PLAN_COLOR[t.plan] ?? PLAN_COLOR.FREE}`}>
                            {t.plan}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-xs font-semibold">
                          {t.tokensUsed.toLocaleString()}
                        </td>
                        <td className={`px-4 py-2.5 text-right tabular-nums text-xs font-semibold ${t.isLowBalance ? "text-red-500" : "text-emerald-500"}`}>
                          {t.remaining.toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs tabular-nums">
                          {t.integrationCount > 0 ? (
                            <span className="text-emerald-500 font-semibold">{t.integrationCount}</span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {t.isLowBalance ? (
                            <Badge variant="destructive" className="text-[10px] px-1.5 py-0" data-testid={`badge-low-balance-${t.tenantId}`}>
                              Low
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-emerald-500 border-emerald-500/30">
                              OK
                            </Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Purpose breakdown */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Usage by action</CardTitle>
            <CardDescription>Tokens per purpose in window</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-4 space-y-2">
                {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-8 w-full" />)}
              </div>
            ) : !data?.purposeBreakdown.length ? (
              <p className="p-6 text-center text-sm text-muted-foreground">No AI activity in this window.</p>
            ) : (
              <div className="divide-y divide-border">
                {data.purposeBreakdown.map((p) => {
                  const maxTok = data.purposeBreakdown[0]?.totalTokens ?? 1;
                  const pct    = Math.round((p.totalTokens / maxTok) * 100);
                  return (
                    <div key={p.purpose} className="px-4 py-3" data-testid={`row-purpose-${p.purpose}`}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-medium capitalize">{p.purpose.replace(/_/g, " ")}</span>
                        <span className="text-xs tabular-nums text-muted-foreground">{p.totalTokens.toLocaleString()} tok</span>
                      </div>
                      <div className="w-full bg-muted/50 rounded-full h-1.5">
                        <div
                          className="bg-primary rounded-full h-1.5 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{p.callCount} calls</p>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
