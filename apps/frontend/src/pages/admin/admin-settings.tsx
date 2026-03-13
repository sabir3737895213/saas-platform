import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Settings, DollarSign, Cpu, Save, RefreshCw } from "lucide-react";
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
}

export default function AdminSettingsPage() {
  const { toast } = useToast();

  const { data: settings, isLoading } = useQuery<AdminSettings>({
    queryKey: ["/api/admin/settings"],
    queryFn: () => adminApiClient.get("/api/admin/settings").then((r) => r.json()),
  });

  const [form, setForm] = useState<Partial<AdminSettings>>({});

  const current = { ...settings, ...form };
  const providerCost = parseFloat(current.providerTokenCostPer1M ?? "0.5");
  const markup = parseFloat(current.markupPct ?? "50");
  const derived = providerCost > 0 ? (providerCost * (1 + markup / 100)).toFixed(4) : "—";

  const mutation = useMutation({
    mutationFn: (data: Partial<AdminSettings>) =>
      adminApiClient.patch("/api/admin/settings", data).then((r) => r.json()),
    onSuccess: (data) => {
      queryClient.setQueryData(["/api/admin/settings"], data);
      setForm({});
      toast({ title: "Settings saved", description: "Platform pricing configuration updated." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const handleSave = () => {
    const payload: Partial<AdminSettings> = {};
    if (form.defaultModel !== undefined) payload.defaultModel = form.defaultModel;
    if (form.providerTokenCostPer1M !== undefined) payload.providerTokenCostPer1M = form.providerTokenCostPer1M;
    if (form.markupPct !== undefined) payload.markupPct = form.markupPct;
    if (form.currency !== undefined) payload.currency = form.currency;
    mutation.mutate(payload);
  };

  const isDirty = Object.keys(form).length > 0;

  return (
    <div className="p-6 space-y-6 max-w-2xl overflow-auto h-full">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Platform Settings</h1>
        <p className="text-muted-foreground text-sm mt-1">Configure AI provider costs and reselling margins</p>
      </div>

      {/* AI Model */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Cpu className="w-4 h-4 text-primary" /> AI Model Configuration
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading ? <Skeleton className="h-9 w-full" /> : (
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
                OpenRouter model identifier applied to every tenant AI call: WhatsApp replies, AI Agent, Devis generation, and Support Chat. Changes take effect immediately on the next request.
              </p>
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
            These are internal reference values — they are not auto-fetched from OpenRouter. The derived sell price is shown to tenants as an estimated usage cost in their dashboard; it does not constitute an invoice.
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
                  <p className="text-xl font-bold mt-0.5" data-testid="text-sell-price">
                    {derived}
                  </p>
                </div>
                <Badge className="bg-primary/15 text-primary border-primary/20 text-xs">
                  {markup}% margin
                </Badge>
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

      <div className="flex items-center gap-3">
        <Button
          onClick={handleSave}
          disabled={!isDirty || mutation.isPending}
          className="gap-2 bg-primary hover:bg-primary/90"
          data-testid="button-save-settings"
        >
          {mutation.isPending ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          Save Settings
        </Button>
        {isDirty && (
          <Button
            variant="ghost"
            onClick={() => setForm({})}
            className="text-muted-foreground"
            data-testid="button-discard-settings"
          >
            Discard
          </Button>
        )}
        {settings?.updatedAt && (
          <p className="text-xs text-muted-foreground ms-auto">
            Last saved: {new Date(settings.updatedAt).toLocaleString()}
          </p>
        )}
      </div>
    </div>
  );
}
