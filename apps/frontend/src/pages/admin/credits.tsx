import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApiClient } from "@/services/api-client";
import { useToast } from "@/hooks/use-toast";
import { Coins, RefreshCw, Zap, Search, ExternalLink, AlertCircle, Settings2 } from "lucide-react";
import type { Tenant } from "@shared/schema";
import { PLAN_LIMITS } from "@shared/schema";

const TOPUP_PRESETS = [1_000, 5_000, 10_000, 50_000];

interface OpenRouterBudget {
  available: boolean;
  reason?: string;
  data?: {
    label: string;
    limit: number | null;
    limit_remaining: number | null;
    usage: number;
    usage_daily: number;
    usage_weekly: number;
    usage_monthly: number;
  };
}

function fmt$(n: number) {
  return `$${n.toFixed(4)}`;
}

interface BillableAction {
  key: string;
  label: string;
  description: string;
  defaultCost: string;
  tokenCost: number | null;
  updatedAt: string | null;
}

function BillableActionsSection() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [editCosts, setEditCosts] = useState<Record<string, string>>({});

  const { data: actions, isLoading } = useQuery<BillableAction[]>({
    queryKey: ["/api/admin/billable-actions"],
    queryFn: async () => {
      const r = await adminApiClient.get("/api/admin/billable-actions");
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async ({ key, tokenCost }: { key: string; tokenCost: number | null }) => {
      const r = await adminApiClient.patch(`/api/admin/billable-actions/${key}`, { tokenCost });
      return r.json();
    },
    onSuccess: (_data, { key }) => {
      qc.invalidateQueries({ queryKey: ["/api/admin/billable-actions"] });
      setEditCosts((prev) => { const next = { ...prev }; delete next[key]; return next; });
      toast({ title: "Billing rule updated" });
    },
    onError: (e: any) => toast({ title: "Update failed", description: e.message, variant: "destructive" }),
  });

  function handleSave(key: string) {
    const val = editCosts[key];
    const cost = val === "" || val === undefined ? null : parseInt(val, 10);
    if (val !== "" && val !== undefined && (isNaN(cost!) || cost! < 0)) {
      toast({ title: "Invalid value", description: "Enter a non-negative integer or leave blank to reset to default.", variant: "destructive" });
      return;
    }
    saveMutation.mutate({ key, tokenCost: cost });
  }

  function handleReset(key: string) {
    saveMutation.mutate({ key, tokenCost: null });
    setEditCosts((prev) => { const next = { ...prev }; delete next[key]; return next; });
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Settings2 className="w-4 h-4 text-muted-foreground" />
          Token Billing Rules
        </CardTitle>
        <CardDescription className="text-xs mt-0.5">
          Control how many tokens tenants are charged per billable action. Changes take effect immediately.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-md border border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30 px-3 py-2.5 text-xs space-y-1.5">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-amber-500 mt-0.5 shrink-0" />
            <span className="text-foreground">
              <strong>default: actual</strong> — tenant is billed for the exact OpenRouter tokens consumed.{" "}
              <strong>fixed: N</strong> — tenant is billed that fixed amount regardless of real provider cost.
            </span>
          </div>
          <div className="flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-amber-500 mt-0.5 shrink-0" />
            <span className="text-amber-700 dark:text-amber-400">
              <strong>Cost absorption risk:</strong> if a fixed override is lower than the actual provider cost, the platform pays the difference. Only set a fixed value if you have priced this deliberately.
            </span>
          </div>
        </div>
        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : (
          <div className="divide-y">
            {(actions ?? []).map((action) => {
              const isEditing = action.key in editCosts;
              const displayVal = isEditing
                ? editCosts[action.key]
                : (action.tokenCost !== null ? String(action.tokenCost) : "");
              const hasOverride = action.tokenCost !== null;
              return (
                <div key={action.key} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium" data-testid={`text-billing-label-${action.key}`}>{action.label}</span>
                      {hasOverride ? (
                        <Badge variant="secondary" className="text-[10px]">fixed: {action.tokenCost} tokens</Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px]">default: {action.defaultCost}</Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{action.description}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Input
                      type="number"
                      min={0}
                      placeholder={action.defaultCost === "actual" ? "actual" : action.defaultCost}
                      value={displayVal}
                      onChange={(e) => setEditCosts((prev) => ({ ...prev, [action.key]: e.target.value }))}
                      className="h-7 text-sm w-24 text-center"
                      data-testid={`input-billing-rule-${action.key}`}
                    />
                    <Button
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => handleSave(action.key)}
                      disabled={saveMutation.isPending || !isEditing}
                      data-testid={`button-billing-save-${action.key}`}
                    >
                      Save
                    </Button>
                    {hasOverride && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs text-muted-foreground"
                        onClick={() => handleReset(action.key)}
                        disabled={saveMutation.isPending}
                        data-testid={`button-billing-reset-${action.key}`}
                      >
                        Reset
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TokenBar({ used, limit }: { used: number; limit: number }) {
  const pct = Math.min(100, (used / limit) * 100);
  const color = pct >= 90 ? "bg-destructive" : pct >= 70 ? "bg-amber-500" : "bg-teal-500";
  return (
    <div className="w-full h-1.5 rounded-full bg-muted mt-1">
      <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export default function CreditsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [topupTenantId, setTopupTenantId] = useState<string | null>(null);
  const [customAmount, setCustomAmount] = useState("");

  const { data: budget, isLoading: budgetLoading, refetch: refetchBudget, isFetching: budgetFetching } = useQuery<OpenRouterBudget>({
    queryKey: ["/api/admin/openrouter-budget"],
    queryFn: () => adminApiClient.get("/api/admin/openrouter-budget").then(r => r.json()),
    staleTime: 60_000,
  });

  const { data: tenants, isLoading: tenantsLoading } = useQuery<Tenant[]>({
    queryKey: ["/api/admin/tenants"],
    queryFn: () => adminApiClient.get("/api/admin/tenants").then(r => r.json()),
  });

  const topupMutation = useMutation({
    mutationFn: async ({ id, amount }: { id: string; amount: number }) => {
      const res = await adminApiClient.post(`/api/admin/tenants/${id}/topup`, { amount });
      return res.json();
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["/api/admin/tenants"] });
      qc.invalidateQueries({ queryKey: ["/api/admin/stats"] });
      setTopupTenantId(null);
      setCustomAmount("");
      toast({
        title: "Token allowance restored",
        description: `+${data.deltaTokens?.toLocaleString()} tokens credited — total top-up pool: ${data.tokenTopupTotal?.toLocaleString()}`,
      });
    },
    onError: (e: any) => toast({ title: "Top-up failed", description: e.message, variant: "destructive" }),
  });

  function doTopup(tenantId: string, amount: number) {
    if (amount <= 0 || isNaN(amount)) return;
    topupMutation.mutate({ id: tenantId, amount });
  }

  const q = search.trim().toLowerCase();
  const filtered = (tenants ?? []).filter(
    t => !q || t.name.toLowerCase().includes(q) || t.email.toLowerCase().includes(q)
  );

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-credits-title">Credits & Usage</h1>
        <p className="text-muted-foreground text-sm mt-1">OpenRouter API costs and tenant token management</p>
      </div>

      {/* OpenRouter Budget Block */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                OpenRouter API Usage
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Real costs from your OpenRouter API key — read-only
              </CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => refetchBudget()}
              disabled={budgetFetching}
              data-testid="button-refresh-budget"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${budgetFetching ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {budgetLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
            </div>
          ) : !budget?.available ? (
            <div className="flex items-center gap-2 p-3 rounded-md bg-muted text-sm text-muted-foreground">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{budget?.reason ?? "OpenRouter budget unavailable"}</span>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="rounded-md border p-3">
                  <p className="text-[11px] text-muted-foreground">All-time spend</p>
                  <p className="text-xl font-bold tabular-nums mt-0.5 text-foreground" data-testid="text-or-usage-total">
                    {fmt$(budget.data!.usage)}
                  </p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-[11px] text-muted-foreground">Today</p>
                  <p className="text-xl font-bold tabular-nums mt-0.5" data-testid="text-or-usage-daily">
                    {fmt$(budget.data!.usage_daily)}
                  </p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-[11px] text-muted-foreground">This week</p>
                  <p className="text-xl font-bold tabular-nums mt-0.5" data-testid="text-or-usage-weekly">
                    {fmt$(budget.data!.usage_weekly)}
                  </p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-[11px] text-muted-foreground">This month</p>
                  <p className="text-xl font-bold tabular-nums mt-0.5" data-testid="text-or-usage-monthly">
                    {fmt$(budget.data!.usage_monthly)}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2 p-3 rounded-md bg-muted/50 text-xs text-muted-foreground">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  {budget.data!.limit !== null
                    ? `Credit cap: $${budget.data!.limit} — remaining: $${budget.data!.limit_remaining ?? "?"}`
                    : "No credit cap configured on this API key — usage is pay-as-you-go. Set a limit in the OpenRouter dashboard if needed."}
                  {" "}Cost per token varies by model (input vs output pricing).
                </span>
              </div>
              <a
                href="https://openrouter.ai/settings/credits"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
                data-testid="link-or-dashboard"
              >
                <ExternalLink className="w-3 h-3" />
                Manage credits on OpenRouter
              </a>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tenant Token Management */}
      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
          Tenant Token Allowances
        </h2>
        <div className="relative mb-3">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <Input
            data-testid="input-credits-search"
            placeholder="Search tenants by name or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Coins className="w-4 h-4 text-teal-400" />
              Token Control
            </CardTitle>
            <CardDescription className="text-xs">
              "Top-up" restores token headroom by reducing the consumed count. The tenant's plan limit stays unchanged.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {tenantsLoading ? (
              <div className="p-4 space-y-3">
                {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}
              </div>
            ) : filtered.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">No tenants found.</p>
            ) : (
              <div className="divide-y divide-border">
                {filtered.map((t) => {
                  const limit = PLAN_LIMITS[t.plan ?? "PRO"] ?? PLAN_LIMITS.PRO;
                  const used = t.tokensUsed ?? 0;
                  const remaining = Math.max(0, limit - used);
                  const isExpanded = topupTenantId === t.id;

                  return (
                    <div key={t.id} className="p-4" data-testid={`row-credits-${t.id}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-medium text-sm truncate">{t.name}</p>
                            <Badge variant={t.plan === "BUSINESS" ? "default" : "secondary"} className="text-[10px]">
                              {t.plan ?? "PRO"}
                            </Badge>
                            {(t.status as string) === "SUSPENDED" && (
                              <Badge variant="destructive" className="text-[10px]">Suspended</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground truncate">{t.email}</p>
                          <div className="mt-2 space-y-0.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-muted-foreground">
                                {used.toLocaleString()} used / {limit.toLocaleString()} limit
                              </span>
                              <span className={remaining === 0 ? "text-destructive font-semibold" : "text-teal-500 font-semibold"}>
                                {remaining.toLocaleString()} left
                              </span>
                            </div>
                            <TokenBar used={used} limit={limit} />
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant={isExpanded ? "secondary" : "outline"}
                          onClick={() => setTopupTenantId(isExpanded ? null : t.id)}
                          data-testid={`button-topup-open-${t.id}`}
                        >
                          <Coins className="w-3.5 h-3.5 mr-1.5" />
                          Top-up
                        </Button>
                      </div>

                      {isExpanded && (
                        <div className="mt-4 pt-4 border-t border-border space-y-3">
                          <p className="text-xs font-medium text-muted-foreground">Restore token allowance for <span className="text-foreground">{t.name}</span>:</p>
                          <div className="flex flex-wrap gap-2">
                            {TOPUP_PRESETS.map((amt) => (
                              <Button
                                key={amt}
                                size="sm"
                                variant="outline"
                                onClick={() => doTopup(t.id, amt)}
                                disabled={topupMutation.isPending}
                                data-testid={`button-topup-preset-${amt}-${t.id}`}
                              >
                                +{amt.toLocaleString()}
                              </Button>
                            ))}
                          </div>
                          <div className="flex gap-2">
                            <Input
                              type="number"
                              min={1}
                              max={10_000_000}
                              placeholder="Custom amount…"
                              value={customAmount}
                              onChange={(e) => setCustomAmount(e.target.value)}
                              className="h-8 text-sm w-44"
                              data-testid={`input-topup-custom-${t.id}`}
                            />
                            <Button
                              size="sm"
                              onClick={() => doTopup(t.id, parseInt(customAmount, 10))}
                              disabled={topupMutation.isPending || !customAmount}
                              data-testid={`button-topup-custom-${t.id}`}
                            >
                              {topupMutation.isPending ? "…" : "Apply"}
                            </Button>
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            Top-up reduces the "tokens used" counter, restoring headroom within the existing plan limit. Logged in audit trail.
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <BillableActionsSection />
    </div>
  );
}
