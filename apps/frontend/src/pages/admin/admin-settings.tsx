import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Settings, DollarSign, Cpu, Save, RefreshCw,
  Shield, Mail, CreditCard, Loader2, CheckCircle2, XCircle, Zap, FlaskConical,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { adminApiClient } from "@/services/api-client";

interface AdminSettings {
  id: number;
  defaultModel: string;
  updatedAt: string;
  providerTokenCostPer1M: string | null;
  markupPct: string | null;
  sellTokenPricePer1M: string | null;
  currency: string | null;
  resendFromEmail: string | null;
  openrouterSiteUrl: string | null;
}

interface ProviderStatus {
  openrouter: { configured: boolean; hint: string | null; model: string; siteUrl: string | null };
  resend: { configured: boolean; apiKeyConfigured: boolean; hint: string | null; fromEmail: string | null };
  stripe: {
    secretKey: { configured: boolean; hint: string | null };
    webhookSecret: { configured: boolean; hint: string | null };
  };
}

function StatusBadge({ configured, future }: { configured?: boolean; future?: boolean }) {
  if (future) return <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-muted-foreground border-border/50">FUTURE</Badge>;
  if (configured) return <Badge className="text-[10px] px-1.5 py-0 bg-green-500/15 text-green-400 border border-green-500/25 hover:bg-green-500/15">ACTIVE</Badge>;
  return <Badge variant="destructive" className="text-[10px] px-1.5 py-0">MISSING</Badge>;
}

export default function AdminSettingsPage() {
  const { toast } = useToast();

  const { data: settings, isLoading } = useQuery<AdminSettings>({
    queryKey: ["/api/admin/settings"],
    queryFn: () => adminApiClient.get("/api/admin/settings").then((r) => r.json()),
  });

  const { data: providerStatus, isLoading: statusLoading } = useQuery<ProviderStatus>({
    queryKey: ["/api/admin/provider-status"],
    queryFn: () => adminApiClient.get("/api/admin/provider-status").then((r) => r.json()),
    staleTime: 30_000,
  });

  const [form, setForm] = useState<Partial<AdminSettings>>({});

  const [orBudget, setOrBudget] = useState<{ available?: boolean; balance?: string; label?: string; error?: string } | null>(null);
  const [orLoading, setOrLoading] = useState(false);
  const [resendResult, setResendResult] = useState<{ ok?: boolean; to?: string; error?: string } | null>(null);
  const [resendLoading, setResendLoading] = useState(false);

  const checkOrBudget = async () => {
    setOrLoading(true);
    setOrBudget(null);
    try {
      const r = await adminApiClient.get("/api/admin/openrouter-budget").then((r) => r.json());
      setOrBudget({
        available: r.available,
        balance: r.data?.usage?.credit_balance != null ? `$${Number(r.data.usage.credit_balance).toFixed(4)}` : undefined,
        label: r.data?.label ?? undefined,
        error: r.reason,
      });
    } catch (e: any) {
      setOrBudget({ available: false, error: e.message });
    } finally {
      setOrLoading(false);
    }
  };

  const testResend = async () => {
    setResendLoading(true);
    setResendResult(null);
    try {
      const r = await adminApiClient.post("/api/admin/test-resend", {}).then((r) => r.json());
      setResendResult({ ok: r.ok, to: r.to, error: r.error });
      if (r.ok) {
        toast({ title: "Test email sent", description: `Delivered to ${r.to}` });
      } else {
        toast({ title: "Send failed", description: r.error ?? "Unknown error", variant: "destructive" });
      }
    } catch (e: any) {
      setResendResult({ ok: false, error: e.message });
      toast({ title: "Send failed", description: e.message, variant: "destructive" });
    } finally {
      setResendLoading(false);
    }
  };

  const current = { ...settings, ...form };
  const providerCost = parseFloat(current.providerTokenCostPer1M ?? "0.5");
  const markup = parseFloat(current.markupPct ?? "50");
  const derived = providerCost > 0 ? (providerCost * (1 + markup / 100)).toFixed(4) : "—";

  const mutation = useMutation({
    mutationFn: (data: Partial<AdminSettings>) =>
      adminApiClient.patch("/api/admin/settings", data).then((r) => r.json()),
    onSuccess: (data) => {
      queryClient.setQueryData(["/api/admin/settings"], data);
      queryClient.invalidateQueries({ queryKey: ["/api/admin/provider-status"] });
      setForm({});
      toast({ title: "Settings saved", description: "Platform configuration updated." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const handleSave = () => {
    const payload: Partial<AdminSettings> = {};
    if (form.defaultModel !== undefined) payload.defaultModel = form.defaultModel;
    if (form.openrouterSiteUrl !== undefined) payload.openrouterSiteUrl = form.openrouterSiteUrl;
    if (form.providerTokenCostPer1M !== undefined) payload.providerTokenCostPer1M = form.providerTokenCostPer1M;
    if (form.markupPct !== undefined) payload.markupPct = form.markupPct;
    if (form.currency !== undefined) payload.currency = form.currency;
    if (form.resendFromEmail !== undefined) payload.resendFromEmail = form.resendFromEmail;
    mutation.mutate(payload);
  };

  const isDirty = Object.keys(form).length > 0;

  return (
    <div className="p-6 space-y-6 max-w-2xl overflow-auto h-full">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Platform Settings</h1>
        <p className="text-muted-foreground text-sm mt-1">Configure AI provider costs, reselling margins, and non-secret provider config</p>
      </div>

      {/* AI Model Configuration */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Cpu className="w-4 h-4 text-primary" /> AI Model Configuration
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading ? <Skeleton className="h-9 w-full" /> : (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="defaultModel" className="text-xs">Default Model</Label>
                <Input
                  id="defaultModel"
                  data-testid="input-default-model"
                  value={form.defaultModel ?? settings?.defaultModel ?? ""}
                  onChange={(e) => setForm((p) => ({ ...p, defaultModel: e.target.value }))}
                  placeholder="openai/gpt-4o-mini"
                  className="h-9 text-sm font-mono"
                />
                <p className="text-[11px] text-muted-foreground">
                  OpenRouter model identifier applied to every tenant AI call. Changes take effect on the next request.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="openrouterSiteUrl" className="text-xs">Site URL <span className="text-muted-foreground">(HTTP-Referer sent to OpenRouter)</span></Label>
                <Input
                  id="openrouterSiteUrl"
                  data-testid="input-openrouter-site-url"
                  value={form.openrouterSiteUrl ?? settings?.openrouterSiteUrl ?? ""}
                  onChange={(e) => setForm((p) => ({ ...p, openrouterSiteUrl: e.target.value }))}
                  placeholder="https://yourdomain.com"
                  className="h-9 text-sm font-mono"
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Email Configuration */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Mail className="w-4 h-4 text-primary" /> Email Configuration
          </CardTitle>
          <CardDescription className="text-xs">
            Non-secret sender address stored in DB. If set, this overrides the <code className="font-mono text-[10px]">RESEND_FROM_EMAIL</code> env value shown in Provider Status.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? <Skeleton className="h-9 w-full" /> : (
            <div className="space-y-1.5">
              <Label htmlFor="resendFromEmail" className="text-xs">From Email Address</Label>
              <Input
                id="resendFromEmail"
                data-testid="input-resend-from-email"
                type="email"
                value={form.resendFromEmail ?? settings?.resendFromEmail ?? ""}
                onChange={(e) => setForm((p) => ({ ...p, resendFromEmail: e.target.value }))}
                placeholder="noreply@yourdomain.com"
                className="h-9 text-sm"
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Token Pricing */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-primary" /> Token Pricing & Reselling
          </CardTitle>
          <CardDescription className="text-xs">
            Set what you pay the AI provider and your target margin. Sell price is computed automatically.
            These are internal reference values — they are not auto-fetched from OpenRouter.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="providerCost" className="text-xs">Provider Cost (per 1M tokens)</Label>
                  <Input
                    id="providerCost"
                    data-testid="input-provider-cost"
                    type="number"
                    step="0.01"
                    value={form.providerTokenCostPer1M ?? settings?.providerTokenCostPer1M ?? "0.5"}
                    onChange={(e) => setForm((p) => ({ ...p, providerTokenCostPer1M: e.target.value }))}
                    className="h-9 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="markupPct" className="text-xs">Markup %</Label>
                  <Input
                    id="markupPct"
                    data-testid="input-markup-pct"
                    type="number"
                    step="1"
                    min="0"
                    value={form.markupPct ?? settings?.markupPct ?? "50"}
                    onChange={(e) => setForm((p) => ({ ...p, markupPct: e.target.value }))}
                    className="h-9 text-sm"
                  />
                </div>
              </div>

              <div className="rounded-lg bg-primary/5 border border-primary/20 p-3.5 flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Derived Sell Price (per 1M tokens)</p>
                  <p className="text-xl font-bold mt-0.5" data-testid="text-sell-price">{derived}</p>
                </div>
                <Badge className="bg-primary/15 text-primary border-primary/20 text-xs">{markup}% margin</Badge>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="currency" className="text-xs">Billing Currency</Label>
                <Input
                  id="currency"
                  data-testid="input-currency"
                  value={form.currency ?? settings?.currency ?? "EUR"}
                  onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value.toUpperCase().slice(0, 3) }))}
                  maxLength={3}
                  className="h-9 text-sm w-24 font-mono uppercase"
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Save row */}
      <div className="flex items-center gap-3">
        <Button
          onClick={handleSave}
          disabled={!isDirty || mutation.isPending}
          className="gap-2 bg-primary hover:bg-primary/90"
          data-testid="button-save-settings"
        >
          {mutation.isPending ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Settings
        </Button>
        {isDirty && (
          <Button variant="ghost" onClick={() => setForm({})} className="text-muted-foreground" data-testid="button-discard-settings">
            Discard
          </Button>
        )}
        {settings?.updatedAt && (
          <p className="text-xs text-muted-foreground ms-auto">
            Last saved: {new Date(settings.updatedAt).toLocaleString()}
          </p>
        )}
      </div>

      {/* Provider Status */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Shield className="w-4 h-4 text-primary" /> Provider Status
          </CardTitle>
          <CardDescription className="text-xs">
            API keys are set via environment secrets only and are never exposed here. Hints show the first 6 and last 4 characters only.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {statusLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <div className="divide-y divide-border/40">

              {/* OpenRouter */}
              <div className="py-3 flex items-start gap-3">
                <Cpu className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium">OpenRouter</span>
                    <StatusBadge configured={providerStatus?.openrouter.configured} />
                    {providerStatus?.openrouter.hint && (
                      <code className="text-[11px] text-muted-foreground font-mono">{providerStatus.openrouter.hint}</code>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Model: <span className="font-mono">{providerStatus?.openrouter.model ?? "—"}</span>
                    {providerStatus?.openrouter.siteUrl && (
                      <> · Referer: <span className="font-mono">{providerStatus.openrouter.siteUrl}</span></>
                    )}
                  </p>
                  {orBudget && (
                    <p className="text-[11px] mt-1">
                      {orBudget.available ? (
                        <span className="text-green-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          {orBudget.label && <>{orBudget.label} · </>}
                          {orBudget.balance ? `Balance: ${orBudget.balance}` : "Key valid"}
                        </span>
                      ) : (
                        <span className="text-destructive flex items-center gap-1">
                          <XCircle className="w-3 h-3" /> {orBudget.error ?? "Failed to reach OpenRouter"}
                        </span>
                      )}
                    </p>
                  )}
                </div>
                {providerStatus?.openrouter.configured && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={checkOrBudget}
                    disabled={orLoading}
                    className="text-xs h-7 shrink-0"
                    data-testid="button-check-or-balance"
                  >
                    {orLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <FlaskConical className="w-3 h-3" />}
                    {orLoading ? "" : "Check"}
                  </Button>
                )}
              </div>

              {/* Resend */}
              <div className="py-3 flex items-start gap-3">
                <Mail className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium">Resend</span>
                    <StatusBadge configured={providerStatus?.resend.configured} />
                    {providerStatus?.resend.hint && (
                      <code className="text-[11px] text-muted-foreground font-mono">{providerStatus.resend.hint}</code>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    From: <span className="font-mono">{providerStatus?.resend.fromEmail ?? "—"}</span>
                    {!providerStatus?.resend.configured && providerStatus?.resend.apiKeyConfigured && (
                      <span className="text-amber-400 ml-1">· RESEND_FROM_EMAIL missing</span>
                    )}
                  </p>
                  {resendResult && (
                    <p className="text-[11px] mt-1">
                      {resendResult.ok ? (
                        <span className="text-green-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Sent to {resendResult.to}
                        </span>
                      ) : (
                        <span className="text-destructive flex items-center gap-1">
                          <XCircle className="w-3 h-3" /> {resendResult.error ?? "Send failed"}
                        </span>
                      )}
                    </p>
                  )}
                </div>
                {providerStatus?.resend.apiKeyConfigured && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={testResend}
                    disabled={resendLoading}
                    className="text-xs h-7 shrink-0"
                    data-testid="button-test-resend"
                  >
                    {resendLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <FlaskConical className="w-3 h-3" />}
                    {resendLoading ? "" : "Test"}
                  </Button>
                )}
              </div>

              {/* Stripe Secret Key */}
              <div className="py-3 flex items-start gap-3">
                <CreditCard className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium">Stripe — Secret Key</span>
                    <StatusBadge configured={providerStatus?.stripe.secretKey.configured} />
                    {providerStatus?.stripe.secretKey.hint && (
                      <code className="text-[11px] text-muted-foreground font-mono">{providerStatus.stripe.secretKey.hint}</code>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Required for Stripe checkout and subscription management</p>
                </div>
              </div>

              {/* Stripe Webhook Secret */}
              <div className="py-3 flex items-start gap-3">
                <CreditCard className="w-4 h-4 mt-0.5 text-muted-foreground/40 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium">Stripe — Webhook Secret</span>
                    <StatusBadge configured={providerStatus?.stripe.webhookSecret.configured} />
                    {providerStatus?.stripe.webhookSecret.hint && (
                      <code className="text-[11px] text-muted-foreground font-mono">{providerStatus.stripe.webhookSecret.hint}</code>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Required to verify Stripe webhook event signatures</p>
                </div>
              </div>

              {/* Future providers */}
              {[
                { name: "OpenAI", note: "Direct OpenAI API — use via OpenRouter for now" },
                { name: "Anthropic", note: "Claude models — available via OpenRouter" },
                { name: "Gemini", note: "Google Gemini — available via OpenRouter" },
                { name: "Twilio", note: "SMS / WhatsApp Business API" },
              ].map((p) => (
                <div key={p.name} className="py-3 flex items-start gap-3 opacity-50">
                  <Zap className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{p.name}</span>
                      <StatusBadge future />
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{p.note}</p>
                  </div>
                </div>
              ))}

            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
