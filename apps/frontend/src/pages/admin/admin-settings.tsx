import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Settings, DollarSign, Cpu, Save, RefreshCw,
  Shield, Mail, CreditCard, Loader2, CheckCircle2, XCircle, Zap, FlaskConical, Trash2, Eye, EyeOff, Globe,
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
  tenantAiGlobalPrompt: string | null;
}

interface ProviderStatus {
  openrouter: { configured: boolean; hint: string | null; source: string; model: string; siteUrl: string | null };
  resend: { configured: boolean; apiKeyConfigured: boolean; hint: string | null; source: string; fromEmail: string | null };
  stripe: {
    secretKey: { configured: boolean; hint: string | null; source: string };
    webhookSecret: { configured: boolean; hint: string | null; source: string };
  };
}

interface StripeSecretsStatus {
  secretKey: { configured: boolean; hint: string | null; source: string };
  webhookSecret: { configured: boolean; hint: string | null; source: string };
}

interface OrSecretsStatus {
  apiKey: { configured: boolean; hint: string | null; source: string };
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

  const { data: orSecrets, isLoading: orSecretsLoading } = useQuery<OrSecretsStatus>({
    queryKey: ["/api/admin/openrouter-secrets"],
    queryFn: () => adminApiClient.get("/api/admin/openrouter-secrets").then((r) => r.json()),
    staleTime: 30_000,
  });

  const [orForm, setOrForm] = useState<{ apiKey?: string }>({});
  const [showOrKey, setShowOrKey] = useState(false);

  const saveOrMutation = useMutation({
    mutationFn: (data: { apiKey: string }) =>
      adminApiClient.post("/api/admin/openrouter-secrets", data).then((r) => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/openrouter-secrets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/provider-status"] });
      setOrForm({});
      toast({ title: "OpenRouter key saved", description: "API key encrypted and stored in the database." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const removeOrMutation = useMutation({
    mutationFn: () => adminApiClient.delete("/api/admin/openrouter-secrets").then((r) => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/openrouter-secrets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/provider-status"] });
      toast({ title: "OpenRouter key removed", description: "API key deleted from the database." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const handleOrSave = () => {
    if (!orForm.apiKey?.trim()) return;
    saveOrMutation.mutate({ apiKey: orForm.apiKey.trim() });
  };

  const isOrDirty = !!orForm.apiKey?.trim();

  const { data: resendSecrets, isLoading: resendSecretsLoading } = useQuery<{ apiKey: { configured: boolean; hint: string | null; source: string } }>({
    queryKey: ["/api/admin/resend-secrets"],
    queryFn: () => adminApiClient.get("/api/admin/resend-secrets").then((r) => r.json()),
    staleTime: 30_000,
  });

  const [resendKeyForm, setResendKeyForm] = useState<{ apiKey?: string }>({});
  const [showResendKey, setShowResendKey] = useState(false);

  const saveResendMutation = useMutation({
    mutationFn: (data: { apiKey: string }) =>
      adminApiClient.post("/api/admin/resend-secrets", data).then((r) => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/resend-secrets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/provider-status"] });
      setResendKeyForm({});
      toast({ title: "Resend key saved", description: "API key encrypted and stored in the database." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const removeResendMutation = useMutation({
    mutationFn: () => adminApiClient.delete("/api/admin/resend-secrets").then((r) => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/resend-secrets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/provider-status"] });
      toast({ title: "Resend key removed", description: "API key deleted from the database." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const handleResendKeySave = () => {
    if (!resendKeyForm.apiKey?.trim()) return;
    saveResendMutation.mutate({ apiKey: resendKeyForm.apiKey.trim() });
  };

  const isResendKeyDirty = !!resendKeyForm.apiKey?.trim();

  const { data: stripeSecrets, isLoading: stripeLoading } = useQuery<StripeSecretsStatus>({
    queryKey: ["/api/admin/stripe-secrets"],
    queryFn: () => adminApiClient.get("/api/admin/stripe-secrets").then((r) => r.json()),
    staleTime: 30_000,
  });

  const [stripeForm, setStripeForm] = useState<{ secretKey?: string; webhookSecret?: string }>({});
  const [showSecretKey, setShowSecretKey] = useState(false);
  const [showWebhookSecret, setShowWebhookSecret] = useState(false);

  const saveStripeMutation = useMutation({
    mutationFn: (data: { secretKey?: string; webhookSecret?: string }) =>
      adminApiClient.post("/api/admin/stripe-secrets", data).then((r) => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/stripe-secrets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/provider-status"] });
      setStripeForm({});
      toast({ title: "Stripe secrets saved", description: "Keys encrypted and stored in the database." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const removeStripeMutation = useMutation({
    mutationFn: (key: string) =>
      adminApiClient.delete(`/api/admin/stripe-secrets/${key}`).then((r) => r.json()),
    onSuccess: (_data, key) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/stripe-secrets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/provider-status"] });
      toast({ title: "Stripe secret removed", description: `${key} has been deleted from the database.` });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const handleStripeSave = () => {
    const payload: { secretKey?: string; webhookSecret?: string } = {};
    if (stripeForm.secretKey?.trim()) payload.secretKey = stripeForm.secretKey.trim();
    if (stripeForm.webhookSecret?.trim()) payload.webhookSecret = stripeForm.webhookSecret.trim();
    if (!payload.secretKey && !payload.webhookSecret) return;
    saveStripeMutation.mutate(payload);
  };

  const isStripeDirty = !!(stripeForm.secretKey?.trim() || stripeForm.webhookSecret?.trim());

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
    if (form.tenantAiGlobalPrompt !== undefined) payload.tenantAiGlobalPrompt = form.tenantAiGlobalPrompt;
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

      {/* Global Tenant AI Prompt */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Globe className="w-4 h-4 text-primary" /> Global Tenant AI Prompt
          </CardTitle>
          <CardDescription className="text-xs">
            Prepended to every tenant AI agent system prompt across the entire SaaS. Leave blank to disable. Max 4000 characters.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? <Skeleton className="h-24 w-full" /> : (
            <div className="space-y-1.5">
              <Textarea
                id="tenantAiGlobalPrompt"
                data-testid="textarea-tenant-ai-global-prompt"
                value={form.tenantAiGlobalPrompt ?? settings?.tenantAiGlobalPrompt ?? ""}
                onChange={(e) => setForm((p) => ({ ...p, tenantAiGlobalPrompt: e.target.value }))}
                placeholder="e.g. You are part of the WhatsDash AI network. Always be polite and professional."
                className="text-sm font-mono min-h-[100px] resize-y"
                maxLength={4000}
              />
              <p className="text-[11px] text-muted-foreground">
                This prompt is injected before each tenant's own business profile. Tenants cannot see or override it.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* OpenRouter API Key */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Cpu className="w-4 h-4 text-primary" /> OpenRouter API Key
          </CardTitle>
          <CardDescription className="text-xs">
            AES-256-GCM encrypted before storage. DB key takes priority over the <code className="font-mono text-[10px]">OPENROUTER_API_KEY</code> env var.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {orSecretsLoading ? (
            <Skeleton className="h-9 w-full" />
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="or-api-key" className="text-xs flex items-center gap-2">
                    API Key
                    {orSecrets?.apiKey.configured ? (
                      <Badge className="text-[10px] px-1.5 py-0 bg-green-500/15 text-green-400 border border-green-500/25 hover:bg-green-500/15">ACTIVE</Badge>
                    ) : (
                      <Badge variant="destructive" className="text-[10px] px-1.5 py-0">MISSING</Badge>
                    )}
                    {orSecrets?.apiKey.hint && (
                      <code className="text-[11px] text-muted-foreground font-mono">{orSecrets.apiKey.hint}</code>
                    )}
                    {orSecrets?.apiKey.source === "db" && (
                      <span className="text-[10px] text-muted-foreground">(DB)</span>
                    )}
                    {orSecrets?.apiKey.source === "env" && (
                      <span className="text-[10px] text-muted-foreground">(env)</span>
                    )}
                  </Label>
                  {orSecrets?.apiKey.source === "db" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-destructive hover:text-destructive hover:bg-destructive/10 text-xs"
                      disabled={removeOrMutation.isPending}
                      onClick={() => removeOrMutation.mutate()}
                      data-testid="button-remove-or-key"
                    >
                      <Trash2 className="w-3 h-3 mr-1" /> Remove
                    </Button>
                  )}
                </div>
                <div className="relative">
                  <Input
                    id="or-api-key"
                    data-testid="input-or-api-key"
                    type={showOrKey ? "text" : "password"}
                    value={orForm.apiKey ?? ""}
                    onChange={(e) => setOrForm({ apiKey: e.target.value })}
                    placeholder={orSecrets?.apiKey.configured ? "Enter new value to update…" : "sk-or-…"}
                    className="h-9 text-sm font-mono pr-9"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowOrKey((v) => !v)}
                  >
                    {showOrKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={handleOrSave}
                  disabled={!isOrDirty || saveOrMutation.isPending}
                  className="gap-1.5 h-8 text-xs"
                  data-testid="button-save-or-key"
                >
                  {saveOrMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                  {saveOrMutation.isPending ? "Saving…" : "Save Key"}
                </Button>
                {isOrDirty && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs text-muted-foreground"
                    onClick={() => setOrForm({})}
                  >
                    Discard
                  </Button>
                )}
                {orSecrets?.apiKey.configured && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={checkOrBudget}
                    disabled={orLoading}
                    className="text-xs h-8 ml-auto shrink-0"
                    data-testid="button-check-or-balance-card"
                  >
                    {orLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <FlaskConical className="w-3 h-3 mr-1" />}
                    {orLoading ? "Checking…" : "Check Balance"}
                  </Button>
                )}
              </div>

              {orBudget && (
                <p className="text-[11px]">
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
            </>
          )}
        </CardContent>
      </Card>

      {/* Resend API Key */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Mail className="w-4 h-4 text-primary" /> Resend API Key
          </CardTitle>
          <CardDescription className="text-xs">
            AES-256-GCM encrypted before storage. DB key takes priority over the <code className="font-mono text-[10px]">RESEND_API_KEY</code> env var.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {resendSecretsLoading ? (
            <Skeleton className="h-9 w-full" />
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="resend-api-key" className="text-xs flex items-center gap-2">
                    API Key
                    {resendSecrets?.apiKey.configured ? (
                      <Badge className="text-[10px] px-1.5 py-0 bg-green-500/15 text-green-400 border border-green-500/25 hover:bg-green-500/15">ACTIVE</Badge>
                    ) : (
                      <Badge variant="destructive" className="text-[10px] px-1.5 py-0">MISSING</Badge>
                    )}
                    {resendSecrets?.apiKey.hint && (
                      <code className="text-[11px] text-muted-foreground font-mono">{resendSecrets.apiKey.hint}</code>
                    )}
                    {resendSecrets?.apiKey.source === "db" && (
                      <span className="text-[10px] text-muted-foreground">(DB)</span>
                    )}
                    {resendSecrets?.apiKey.source === "env" && (
                      <span className="text-[10px] text-muted-foreground">(env)</span>
                    )}
                  </Label>
                  {resendSecrets?.apiKey.source === "db" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-destructive hover:text-destructive hover:bg-destructive/10 text-xs"
                      disabled={removeResendMutation.isPending}
                      onClick={() => removeResendMutation.mutate()}
                      data-testid="button-remove-resend-key"
                    >
                      <Trash2 className="w-3 h-3 mr-1" /> Remove
                    </Button>
                  )}
                </div>
                <div className="relative">
                  <Input
                    id="resend-api-key"
                    data-testid="input-resend-api-key"
                    type={showResendKey ? "text" : "password"}
                    value={resendKeyForm.apiKey ?? ""}
                    onChange={(e) => setResendKeyForm({ apiKey: e.target.value })}
                    placeholder={resendSecrets?.apiKey.configured ? "Enter new value to update…" : "re_…"}
                    className="h-9 text-sm font-mono pr-9"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowResendKey((v) => !v)}
                  >
                    {showResendKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={handleResendKeySave}
                  disabled={!isResendKeyDirty || saveResendMutation.isPending}
                  className="gap-1.5 h-8 text-xs"
                  data-testid="button-save-resend-key"
                >
                  {saveResendMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                  {saveResendMutation.isPending ? "Saving…" : "Save Key"}
                </Button>
                {isResendKeyDirty && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs text-muted-foreground"
                    onClick={() => setResendKeyForm({})}
                  >
                    Discard
                  </Button>
                )}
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

      {/* Stripe Payment */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-primary" /> Stripe Payment
          </CardTitle>
          <CardDescription className="text-xs">
            Secrets are AES-256-GCM encrypted before being stored in the database. Only masked previews are shown here.
            DB-stored keys take priority over environment variables.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {stripeLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : (
            <>
              {/* Secret Key row */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="stripe-secret-key" className="text-xs flex items-center gap-2">
                    Secret Key
                    {stripeSecrets?.secretKey.configured ? (
                      <Badge className="text-[10px] px-1.5 py-0 bg-green-500/15 text-green-400 border border-green-500/25 hover:bg-green-500/15">ACTIVE</Badge>
                    ) : (
                      <Badge variant="destructive" className="text-[10px] px-1.5 py-0">MISSING</Badge>
                    )}
                    {stripeSecrets?.secretKey.hint && (
                      <code className="text-[11px] text-muted-foreground font-mono">{stripeSecrets.secretKey.hint}</code>
                    )}
                    {stripeSecrets?.secretKey.source === "db" && (
                      <span className="text-[10px] text-muted-foreground">(DB)</span>
                    )}
                    {stripeSecrets?.secretKey.source === "env" && (
                      <span className="text-[10px] text-muted-foreground">(env)</span>
                    )}
                  </Label>
                  {stripeSecrets?.secretKey.source === "db" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-destructive hover:text-destructive hover:bg-destructive/10 text-xs"
                      disabled={removeStripeMutation.isPending}
                      onClick={() => removeStripeMutation.mutate("secretKey")}
                      data-testid="button-remove-stripe-secret-key"
                    >
                      <Trash2 className="w-3 h-3 mr-1" /> Remove
                    </Button>
                  )}
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Input
                      id="stripe-secret-key"
                      data-testid="input-stripe-secret-key"
                      type={showSecretKey ? "text" : "password"}
                      value={stripeForm.secretKey ?? ""}
                      onChange={(e) => setStripeForm((p) => ({ ...p, secretKey: e.target.value }))}
                      placeholder={stripeSecrets?.secretKey.configured ? "Enter new value to update…" : "sk_live_…"}
                      className="h-9 text-sm font-mono pr-9"
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      onClick={() => setShowSecretKey((v) => !v)}
                    >
                      {showSecretKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Webhook Secret row */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="stripe-webhook-secret" className="text-xs flex items-center gap-2">
                    Webhook Secret
                    {stripeSecrets?.webhookSecret.configured ? (
                      <Badge className="text-[10px] px-1.5 py-0 bg-green-500/15 text-green-400 border border-green-500/25 hover:bg-green-500/15">ACTIVE</Badge>
                    ) : (
                      <Badge variant="destructive" className="text-[10px] px-1.5 py-0">MISSING</Badge>
                    )}
                    {stripeSecrets?.webhookSecret.hint && (
                      <code className="text-[11px] text-muted-foreground font-mono">{stripeSecrets.webhookSecret.hint}</code>
                    )}
                    {stripeSecrets?.webhookSecret.source === "db" && (
                      <span className="text-[10px] text-muted-foreground">(DB)</span>
                    )}
                    {stripeSecrets?.webhookSecret.source === "env" && (
                      <span className="text-[10px] text-muted-foreground">(env)</span>
                    )}
                  </Label>
                  {stripeSecrets?.webhookSecret.source === "db" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-destructive hover:text-destructive hover:bg-destructive/10 text-xs"
                      disabled={removeStripeMutation.isPending}
                      onClick={() => removeStripeMutation.mutate("webhookSecret")}
                      data-testid="button-remove-stripe-webhook-secret"
                    >
                      <Trash2 className="w-3 h-3 mr-1" /> Remove
                    </Button>
                  )}
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Input
                      id="stripe-webhook-secret"
                      data-testid="input-stripe-webhook-secret"
                      type={showWebhookSecret ? "text" : "password"}
                      value={stripeForm.webhookSecret ?? ""}
                      onChange={(e) => setStripeForm((p) => ({ ...p, webhookSecret: e.target.value }))}
                      placeholder={stripeSecrets?.webhookSecret.configured ? "Enter new value to update…" : "whsec_…"}
                      className="h-9 text-sm font-mono pr-9"
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      onClick={() => setShowWebhookSecret((v) => !v)}
                    >
                      {showWebhookSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Button
                  size="sm"
                  onClick={handleStripeSave}
                  disabled={!isStripeDirty || saveStripeMutation.isPending}
                  className="gap-1.5 h-8 text-xs"
                  data-testid="button-save-stripe-secrets"
                >
                  {saveStripeMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                  {saveStripeMutation.isPending ? "Saving…" : "Save Stripe Keys"}
                </Button>
                {isStripeDirty && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs text-muted-foreground"
                    onClick={() => setStripeForm({})}
                  >
                    Discard
                  </Button>
                )}
              </div>
            </>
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
            Consolidated view of all provider keys. DB-managed keys (Stripe, OpenRouter, Resend) are editable in their cards above. Hints show first 6 and last 4 characters.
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
                    {providerStatus?.openrouter.source === "db" && (
                      <span className="text-[10px] text-muted-foreground">(DB)</span>
                    )}
                    {providerStatus?.openrouter.source === "env" && (
                      <span className="text-[10px] text-muted-foreground">(env)</span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Model: <span className="font-mono">{providerStatus?.openrouter.model ?? "—"}</span>
                    {providerStatus?.openrouter.siteUrl && (
                      <> · Referer: <span className="font-mono">{providerStatus.openrouter.siteUrl}</span></>
                    )}
                  </p>
                </div>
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
                    {providerStatus?.resend.source === "db" && (
                      <span className="text-[10px] text-muted-foreground">(DB)</span>
                    )}
                    {providerStatus?.resend.source === "env" && (
                      <span className="text-[10px] text-muted-foreground">(env)</span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    From: <span className="font-mono">{providerStatus?.resend.fromEmail ?? "—"}</span>
                    {!providerStatus?.resend.configured && providerStatus?.resend.apiKeyConfigured && (
                      <span className="text-amber-400 ml-1">· From email missing</span>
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
