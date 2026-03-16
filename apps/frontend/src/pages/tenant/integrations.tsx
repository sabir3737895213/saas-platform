import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Plug, Info, CheckCircle2, AlertTriangle, Clock, RefreshCw,
  Activity, ChevronRight, Zap,
} from "lucide-react";
import { SiShopify, SiStripe, SiSlack, SiHubspot, SiGooglesheets, SiZapier } from "react-icons/si";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import {
  INTEGRATION_MONTHLY_EUR,
  type IntegrationStatusResponse,
  type IntegrationStatus,
  type IntegrationLog,
} from "@/lib/integrationBilling";

// ── Provider meta (display only — no real connection logic yet) ────────────────
const PROVIDER_META: Record<string, {
  Icon: React.ComponentType<{ className?: string }>;
  color: string;
  desc: string;
  category: string;
}> = {
  "Shopify":       { Icon: SiShopify,     color: "text-emerald-500", desc: "Sync your store products, orders, and customers automatically.", category: "E-commerce" },
  "Stripe":        { Icon: SiStripe,      color: "text-violet-400",  desc: "Accept and reconcile payments directly through WhatsApp chat.", category: "Payments" },
  "Slack":         { Icon: SiSlack,       color: "text-pink-400",    desc: "Receive real-time alerts and notifications in your Slack channels.", category: "Notifications" },
  "HubSpot":       { Icon: SiHubspot,     color: "text-orange-400",  desc: "Two-way sync for contacts, deals, and pipelines with HubSpot CRM.", category: "CRM" },
  "Google Sheets": { Icon: SiGooglesheets,color: "text-green-400",   desc: "Auto-export leads, customers, and analytics to Google Sheets.", category: "Productivity" },
  "Zapier":        { Icon: SiZapier,      color: "text-orange-500",  desc: "Connect 5,000+ apps and automate cross-platform workflows.", category: "Automation" },
};

function timeAgo(iso: string | null): string {
  if (!iso) return "Never";
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "Just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ── Activity Log Dialog ───────────────────────────────────────────────────────
function ActivityLogDialog({
  integration,
  open,
  onClose,
}: {
  integration: IntegrationStatus;
  open: boolean;
  onClose: () => void;
}) {
  const { data: logs = [], isLoading } = useQuery<IntegrationLog[]>({
    queryKey: ["/api/tenant/integrations", integration.name, "logs"],
    queryFn: async () => {
      const res = await fetch(`/api/tenant/integrations/${encodeURIComponent(integration.name)}/logs`, { credentials: "include" });
      return res.json();
    },
    enabled: open,
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-muted-foreground" />
            {integration.name} — Activity Log
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-2 max-h-80 overflow-y-auto">
          {isLoading ? (
            <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
              <Activity className="w-8 h-8 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">No activity logged yet.</p>
              <p className="text-xs text-muted-foreground/60">Activity will appear here once the integration is active.</p>
            </div>
          ) : (
            logs.map((log) => (
              <div key={log.id} className={`flex items-start gap-3 p-3 rounded-lg border text-xs ${
                log.status === "error" ? "border-red-500/20 bg-red-500/5" : "border-border/50 bg-muted/20"
              }`} data-testid={`log-entry-${log.id}`}>
                <div className={`w-2 h-2 rounded-full mt-1 shrink-0 ${log.status === "error" ? "bg-red-500" : "bg-green-500"}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="font-medium capitalize">{log.eventType}</span>
                    <Badge variant="outline" className="text-[10px] h-4 px-1">{log.status}</Badge>
                    {log.durationMs != null && <span className="text-muted-foreground">{log.durationMs}ms</span>}
                  </div>
                  {log.message && <p className="text-muted-foreground truncate">{log.message}</p>}
                </div>
                <span className="text-muted-foreground/60 shrink-0">{timeAgo(log.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Integration Card ───────────────────────────────────────────────────────────
function IntegrationCard({ status, onViewLogs }: { status: IntegrationStatus; onViewLogs: () => void }) {
  const { toast } = useToast();
  const meta = PROVIDER_META[status.name];
  if (!meta) return null;
  const { Icon, color, desc, category } = meta;

  const testMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/tenant/integrations/${encodeURIComponent(status.name)}/test`);
      return res.json();
    },
    onSuccess: () => toast({ title: "Test logged", description: `A test event was recorded for ${status.name}.` }),
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const hasError = status.errorCount > 0 && !!status.lastError;

  return (
    <Card
      className={`rounded-xl border-border/60 transition-colors ${
        status.connected
          ? "border-emerald-500/30 bg-emerald-500/[0.03]"
          : hasError
          ? "border-red-500/20 bg-red-500/[0.02]"
          : "hover:border-primary/20"
      }`}
      data-testid={`integration-${status.name.toLowerCase().replace(/\s+/g, "-")}`}
    >
      <CardContent className="p-5 space-y-3">
        {/* Header row */}
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center flex-shrink-0 border border-border/40">
            <Icon className={`w-5 h-5 ${color}`} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="font-semibold text-sm">{status.name}</p>
              <span className="text-[10px] text-muted-foreground/60 bg-muted px-1.5 py-0.5 rounded-sm">{category}</span>
            </div>
            <div className="mt-0.5">
              {status.connected ? (
                <Badge className="text-[10px] bg-emerald-500/15 text-emerald-600 border-emerald-500/25 flex items-center gap-1 w-fit">
                  <CheckCircle2 className="w-2.5 h-2.5" /> Connected · €{INTEGRATION_MONTHLY_EUR}/mo
                </Badge>
              ) : hasError ? (
                <Badge className="text-[10px] bg-red-500/10 text-red-500 border-red-500/20 flex items-center gap-1 w-fit">
                  <AlertTriangle className="w-2.5 h-2.5" /> Error
                </Badge>
              ) : status.available ? (
                <Badge className="text-[10px] bg-primary/10 text-primary border-primary/20 flex items-center gap-1 w-fit">
                  <Zap className="w-2.5 h-2.5" /> Available
                </Badge>
              ) : (
                <Badge className="text-[10px] bg-muted text-muted-foreground border-border">
                  Coming soon
                </Badge>
              )}
            </div>
          </div>
        </div>

        {/* Description */}
        <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>

        {/* Status details */}
        {status.connected && (
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            {status.connectedAt && (
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Connected {timeAgo(status.connectedAt)}
              </span>
            )}
            {status.lastSyncAt && (
              <span className="flex items-center gap-1">
                <RefreshCw className="w-3 h-3" /> Synced {timeAgo(status.lastSyncAt)}
              </span>
            )}
          </div>
        )}
        {hasError && (
          <div className="flex items-start gap-1.5 p-2 rounded-md bg-red-500/5 border border-red-500/15 text-xs text-red-600">
            <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
            <span className="truncate">{status.lastError}</span>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center gap-2 pt-0.5">
          {status.connected ? (
            <Button
              variant="outline"
              size="sm"
              className="flex-1 text-xs text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/10"
              disabled
              data-testid={`button-connected-${status.name.toLowerCase().replace(/\s+/g, "-")}`}
            >
              Connected
            </Button>
          ) : status.available ? (
            <Button
              variant="default"
              size="sm"
              className="flex-1 text-xs"
              onClick={() => toast({ title: "Coming soon", description: `${status.name} connection flow will be available in the next update.` })}
              data-testid={`button-connect-${status.name.toLowerCase().replace(/\s+/g, "-")}`}
            >
              Connect
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="flex-1 text-xs text-muted-foreground"
              onClick={() => toast({ title: "We'll notify you", description: `You'll be alerted when ${status.name} is ready to connect.` })}
              data-testid={`button-notify-${status.name.toLowerCase().replace(/\s+/g, "-")}`}
            >
              Notify Me
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="px-2 h-8 text-xs text-muted-foreground"
            onClick={onViewLogs}
            title="View activity log"
            data-testid={`button-logs-${status.name.toLowerCase().replace(/\s+/g, "-")}`}
          >
            <Activity className="w-3.5 h-3.5" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function Integrations() {
  const [logTarget, setLogTarget] = useState<IntegrationStatus | null>(null);

  const { data: statusData, isLoading } = useQuery<IntegrationStatusResponse>({
    queryKey: ["/api/tenant/integrations/status"],
  });

  const integrations = statusData?.integrations ?? [];
  const connected    = integrations.filter((i) => i.connected);
  const available    = integrations.filter((i) => !i.connected && i.available);
  const comingSoon   = integrations.filter((i) => !i.connected && !i.available);

  return (
    <div className="p-6 space-y-8">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Integrations</h1>
        <p className="text-muted-foreground text-sm mt-1">Connect your favourite tools to WhatsDash</p>
        <div className="flex items-center gap-1.5 mt-2 text-xs text-muted-foreground">
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span>
            Each active integration is billed at{" "}
            <span className="font-semibold text-foreground">€{INTEGRATION_MONTHLY_EUR}/month</span>.
            {statusData && statusData.activeCount > 0 && (
              <span className="ml-1.5 font-semibold text-foreground">
                {statusData.activeCount} active · €{statusData.monthlyEur.toFixed(2)}/month total
              </span>
            )}
          </span>
        </div>
      </div>

      {/* ── Summary bar ────────────────────────────────────────────────────── */}
      {isLoading ? (
        <div className="grid grid-cols-3 gap-3">
          {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Connected", value: connected.length, icon: CheckCircle2, color: "text-emerald-500" },
            { label: "Available soon", value: available.length, icon: Zap, color: "text-primary" },
            { label: "Coming soon", value: comingSoon.length, icon: Clock, color: "text-muted-foreground" },
          ].map(({ label, value, icon: Icon, color }) => (
            <Card key={label} className="rounded-xl border-border/60">
              <CardContent className="p-4 flex items-center gap-3">
                <Icon className={`w-5 h-5 ${color} shrink-0`} />
                <div>
                  <p className="text-xl font-bold leading-tight">{value}</p>
                  <p className="text-xs text-muted-foreground">{label}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* ── Connected ──────────────────────────────────────────────────────── */}
      {connected.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <h2 className="text-sm font-semibold">Connected</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {connected.map((s) => (
              <IntegrationCard key={s.name} status={s} onViewLogs={() => setLogTarget(s)} />
            ))}
          </div>
        </section>
      )}

      {/* ── Available ──────────────────────────────────────────────────────── */}
      {available.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-primary" />
            <h2 className="text-sm font-semibold">Available</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {available.map((s) => (
              <IntegrationCard key={s.name} status={s} onViewLogs={() => setLogTarget(s)} />
            ))}
          </div>
        </section>
      )}

      {/* ── Coming Soon ────────────────────────────────────────────────────── */}
      {(isLoading || comingSoon.length > 0) && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold text-muted-foreground">Coming Soon</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {isLoading
              ? [...Array(6)].map((_, i) => <Skeleton key={i} className="h-48 rounded-xl" />)
              : comingSoon.map((s) => (
                  <IntegrationCard key={s.name} status={s} onViewLogs={() => setLogTarget(s)} />
                ))}
          </div>
        </section>
      )}

      {/* ── Custom API card ────────────────────────────────────────────────── */}
      <Card className="rounded-xl border-primary/30 bg-primary/5">
        <CardContent className="p-5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center shrink-0">
            <Plug className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1">
            <p className="font-semibold text-sm">Need a custom integration?</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Our REST API lets you connect any service. Webhook support and API docs are coming soon.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 border-primary/30 text-primary hover:bg-primary/10"
            onClick={() => {}}
            data-testid="button-api-docs"
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
        </CardContent>
      </Card>

      {/* ── Activity Log Dialog ────────────────────────────────────────────── */}
      {logTarget && (
        <ActivityLogDialog
          integration={logTarget}
          open={!!logTarget}
          onClose={() => setLogTarget(null)}
        />
      )}
    </div>
  );
}
