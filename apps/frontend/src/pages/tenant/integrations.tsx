import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import {
  Plug, Info, CheckCircle2, AlertTriangle, Clock, RefreshCw,
  Activity, ChevronRight, Zap, Calendar, Mail, ExternalLink,
  Settings2, Unplug, ShieldCheck, CalendarDays, Loader2,
} from "lucide-react";
import { SiShopify, SiStripe, SiSlack, SiHubspot, SiGooglesheets, SiZapier, SiGooglecalendar } from "react-icons/si";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import {
  INTEGRATION_MONTHLY_EUR,
  type IntegrationStatusResponse,
  type IntegrationStatus,
  type IntegrationLog,
} from "@/lib/integrationBilling";

// ── Types ─────────────────────────────────────────────────────────────────────
interface GCalStatus {
  connected: boolean;
  configured: boolean;
  account_email: string | null;
  selected_calendar_id: string | null;
  selected_calendar_name: string | null;
  sync_direction: string;
  token_expiry_at: string | null;
  connectedAt: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  errorCount: number;
  upcoming_events_count: number | null;
  next_event_summary: string | null;
  next_event_at: string | null;
}

interface GCalCalendar { id: string; summary: string; primary: boolean }

// ── Provider metadata ─────────────────────────────────────────────────────────
const PROVIDER_META: Record<string, {
  Icon: React.ComponentType<{ className?: string }>;
  color: string;
  desc: string;
  category: string;
}> = {
  "Google Calendar": { Icon: SiGooglecalendar, color: "text-blue-400",   desc: "Sync events, check availability, and let AI act on your calendar.",     category: "Productivity" },
  "Shopify":         { Icon: SiShopify,         color: "text-emerald-500", desc: "Sync your store products, orders, and customers automatically.",          category: "E-commerce"   },
  "Stripe":          { Icon: SiStripe,          color: "text-violet-400",  desc: "Accept and reconcile payments directly through WhatsApp chat.",            category: "Payments"     },
  "Slack":           { Icon: SiSlack,           color: "text-pink-400",    desc: "Receive real-time alerts and notifications in your Slack channels.",       category: "Notifications"},
  "HubSpot":         { Icon: SiHubspot,         color: "text-orange-400",  desc: "Two-way sync for contacts, deals, and pipelines with HubSpot CRM.",       category: "CRM"          },
  "Google Sheets":   { Icon: SiGooglesheets,    color: "text-green-400",   desc: "Auto-export leads, customers, and analytics to Google Sheets.",           category: "Productivity" },
  "Zapier":          { Icon: SiZapier,          color: "text-orange-500",  desc: "Connect 5,000+ apps and automate cross-platform workflows.",              category: "Automation"   },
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

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

// ── Google Calendar Dashboard Dialog ─────────────────────────────────────────
function GoogleCalendarDashboard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: status, isLoading: statusLoading } = useQuery<GCalStatus>({
    queryKey: ["/api/tenant/integrations/google-calendar/status"],
    queryFn: async () => {
      const r = await fetch("/api/tenant/integrations/google-calendar/status", { credentials: "include" });
      return r.json();
    },
    enabled: open,
    refetchInterval: open ? 15000 : false,
  });

  const { data: calendars = [], isLoading: calLoading } = useQuery<GCalCalendar[]>({
    queryKey: ["/api/tenant/integrations/google-calendar/calendars"],
    queryFn: async () => {
      const r = await fetch("/api/tenant/integrations/google-calendar/calendars", { credentials: "include" });
      return r.json();
    },
    enabled: open && (status?.connected ?? false),
  });

  const { data: logs = [], isLoading: logsLoading } = useQuery<IntegrationLog[]>({
    queryKey: ["/api/tenant/integrations", "Google Calendar", "logs"],
    queryFn: async () => {
      const r = await fetch(`/api/tenant/integrations/${encodeURIComponent("Google Calendar")}/logs`, { credentials: "include" });
      return r.json();
    },
    enabled: open,
  });

  const checkMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/google-calendar/check");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Connection verified", description: "Google Calendar is reachable and tokens are valid." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/google-calendar/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Google Calendar", "logs"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
    },
    onError: (e: any) => toast({ title: "Check failed", description: e.message, variant: "destructive" }),
  });

  const calendarMutation = useMutation({
    mutationFn: async ({ id, summary }: { id: string; summary: string }) => {
      const r = await apiRequest("PATCH", "/api/tenant/integrations/google-calendar/settings", {
        selected_calendar_id: id,
        selected_calendar_name: summary,
      });
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Calendar saved" });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/google-calendar/status"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/google-calendar/disconnect");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Disconnected", description: "Google Calendar has been disconnected." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/google-calendar/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Google Calendar", "logs"] });
      onClose();
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const connectUrl = "/api/tenant/integrations/google-calendar/oauth/start";

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SiGooglecalendar className="w-5 h-5 text-blue-400" />
            Google Calendar
          </DialogTitle>
        </DialogHeader>

        {statusLoading ? (
          <div className="space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : !status?.configured ? (
          // ── Not configured on server ────────────────────────────────────
          <div className="space-y-4 py-2">
            <div className="flex items-start gap-3 p-4 rounded-lg bg-amber-500/10 border border-amber-500/20 text-sm">
              <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
              <div>
                <p className="font-medium text-amber-600 mb-1">Server-side credentials not configured</p>
                <p className="text-muted-foreground text-xs leading-relaxed">
                  To enable Google Calendar, your administrator must set{" "}
                  <code className="bg-muted px-1 py-0.5 rounded text-[11px]">GOOGLE_CLIENT_ID</code> and{" "}
                  <code className="bg-muted px-1 py-0.5 rounded text-[11px]">GOOGLE_CLIENT_SECRET</code>{" "}
                  environment secrets, then register the OAuth callback URL in Google Cloud Console.
                </p>
              </div>
            </div>
            <div className="rounded-lg bg-muted/30 border border-border/50 p-3 text-xs space-y-1.5">
              <p className="font-semibold text-foreground mb-2">Setup checklist</p>
              {[
                "Create a project in Google Cloud Console",
                "Enable the Google Calendar API",
                "Create OAuth 2.0 credentials (Web application)",
                `Set authorized redirect URI: your-domain/api/tenant/integrations/google-calendar/oauth/callback`,
                "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET as Replit secrets",
              ].map((step, i) => (
                <div key={i} className="flex items-start gap-2 text-muted-foreground">
                  <span className="font-mono text-[10px] bg-muted px-1.5 py-0.5 rounded shrink-0 mt-0.5">{i + 1}</span>
                  <span>{step}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          // ── Configured — show tabs ──────────────────────────────────────
          <Tabs defaultValue="status">
            <TabsList className="grid grid-cols-3 w-full">
              <TabsTrigger value="status">Status</TabsTrigger>
              <TabsTrigger value="settings" disabled={!status.connected}>Settings</TabsTrigger>
              <TabsTrigger value="logs">Activity</TabsTrigger>
            </TabsList>

            {/* ── Status tab ─────────────────────────────────────────────── */}
            <TabsContent value="status" className="space-y-4 pt-2">
              {/* Connection banner */}
              {status.connected ? (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-emerald-700">Connected</p>
                    {status.account_email && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                        <Mail className="w-3 h-3" /> {status.account_email}
                      </p>
                    )}
                  </div>
                  <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                    €{INTEGRATION_MONTHLY_EUR}/mo
                  </Badge>
                </div>
              ) : (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/40 border border-border/50">
                  <Unplug className="w-5 h-5 text-muted-foreground shrink-0" />
                  <p className="text-sm text-muted-foreground">Not connected — click Connect to link your Google account.</p>
                </div>
              )}

              {/* Last error */}
              {status.lastError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/5 border border-red-500/15 text-xs text-red-600">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium mb-0.5">Last error</p>
                    <p className="text-red-500/80">{status.lastError}</p>
                  </div>
                </div>
              )}

              {/* Stats grid */}
              {status.connected && (
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: "Connected",    value: timeAgo(status.connectedAt),  icon: CheckCircle2 },
                    { label: "Last verified",value: timeAgo(status.lastSyncAt),   icon: ShieldCheck  },
                    { label: "Calendar",     value: status.selected_calendar_name ?? "primary", icon: Calendar },
                    { label: "Upcoming",     value: status.upcoming_events_count != null ? `${status.upcoming_events_count} events` : "—", icon: CalendarDays },
                  ].map(({ label, value, icon: Icon }) => (
                    <div key={label} className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs">
                      <Icon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      <div>
                        <p className="text-muted-foreground">{label}</p>
                        <p className="font-medium truncate max-w-[120px]">{value}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Next event */}
              {status.connected && status.next_event_summary && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-blue-500/5 border border-blue-500/15 text-xs">
                  <CalendarDays className="w-3.5 h-3.5 text-blue-500 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium text-blue-600">Next event</p>
                    <p className="text-muted-foreground">{status.next_event_summary}</p>
                    {status.next_event_at && (
                      <p className="text-muted-foreground/70 mt-0.5">{fmtDate(status.next_event_at)}</p>
                    )}
                  </div>
                </div>
              )}

              <Separator />

              {/* Actions */}
              <div className="flex flex-wrap gap-2">
                {status.connected ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 text-xs"
                      onClick={() => checkMutation.mutate()}
                      disabled={checkMutation.isPending}
                      data-testid="button-gcal-check"
                    >
                      {checkMutation.isPending
                        ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />Checking…</>
                        : <><ShieldCheck className="w-3.5 h-3.5 mr-1.5" />Verify Connection</>}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs text-red-500 hover:bg-red-500/10 hover:text-red-600"
                      onClick={() => disconnectMutation.mutate()}
                      disabled={disconnectMutation.isPending}
                      data-testid="button-gcal-disconnect"
                    >
                      {disconnectMutation.isPending
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <><Unplug className="w-3.5 h-3.5 mr-1" />Disconnect</>}
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    className="flex-1 text-xs"
                    asChild
                    data-testid="button-gcal-connect"
                  >
                    <a href={connectUrl}>
                      <SiGooglecalendar className="w-3.5 h-3.5 mr-1.5" />
                      Connect with Google
                    </a>
                  </Button>
                )}
              </div>
            </TabsContent>

            {/* ── Settings tab ───────────────────────────────────────────── */}
            <TabsContent value="settings" className="space-y-4 pt-2">
              <div className="space-y-3">
                <div>
                  <p className="text-sm font-medium mb-1">Selected Calendar</p>
                  <p className="text-xs text-muted-foreground mb-2">
                    Choose which calendar WhatsDash reads events from.
                  </p>
                  {calLoading ? (
                    <Skeleton className="h-9 w-full" />
                  ) : (
                    <Select
                      value={status?.selected_calendar_id ?? ""}
                      onValueChange={(id) => {
                        const cal = calendars.find((c) => c.id === id);
                        calendarMutation.mutate({ id, summary: cal?.summary ?? id });
                      }}
                    >
                      <SelectTrigger data-testid="select-gcal-calendar">
                        <SelectValue placeholder="Choose a calendar…" />
                      </SelectTrigger>
                      <SelectContent>
                        {calendars.map((c) => (
                          <SelectItem key={c.id} value={c.id} data-testid={`option-gcal-${c.id}`}>
                            {c.summary}{c.primary ? " (primary)" : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs text-muted-foreground">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                  Sync direction: <span className="font-medium text-foreground ml-1">Read-only</span>
                  <span className="ml-auto">WhatsDash never writes to your calendar</span>
                </div>
              </div>
            </TabsContent>

            {/* ── Activity log tab ────────────────────────────────────────── */}
            <TabsContent value="logs" className="pt-2">
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {logsLoading ? (
                  <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
                ) : logs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
                    <Activity className="w-8 h-8 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">No activity yet</p>
                    <p className="text-xs text-muted-foreground/60">Events will appear here after connecting.</p>
                  </div>
                ) : (
                  logs.map((log) => (
                    <div
                      key={log.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs ${
                        log.status === "error"
                          ? "border-red-500/20 bg-red-500/5"
                          : "border-border/40 bg-muted/20"
                      }`}
                      data-testid={`gcal-log-${log.id}`}
                    >
                      <div className={`w-2 h-2 rounded-full mt-1 shrink-0 ${
                        log.status === "error" ? "bg-red-500" : "bg-emerald-500"
                      }`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                          <span className="font-medium capitalize">{log.eventType.replace(/_/g, " ")}</span>
                          <Badge variant="outline" className="text-[9px] h-4 px-1">{log.status}</Badge>
                          {log.durationMs != null && (
                            <span className="text-muted-foreground">{log.durationMs}ms</span>
                          )}
                        </div>
                        {log.message && <p className="text-muted-foreground truncate">{log.message}</p>}
                      </div>
                      <span className="text-muted-foreground/60 shrink-0">{timeAgo(log.createdAt)}</span>
                    </div>
                  ))
                )}
              </div>
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Generic Activity Log Dialog ───────────────────────────────────────────────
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
        <div className="space-y-1.5 max-h-80 overflow-y-auto">
          {isLoading ? (
            <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
              <Activity className="w-8 h-8 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">No activity logged yet.</p>
            </div>
          ) : (
            logs.map((log) => (
              <div key={log.id} className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs ${
                log.status === "error" ? "border-red-500/20 bg-red-500/5" : "border-border/50 bg-muted/20"
              }`} data-testid={`log-entry-${log.id}`}>
                <div className={`w-2 h-2 rounded-full mt-1 shrink-0 ${log.status === "error" ? "bg-red-500" : "bg-green-500"}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="font-medium capitalize">{log.eventType.replace(/_/g, " ")}</span>
                    <Badge variant="outline" className="text-[9px] h-4 px-1">{log.status}</Badge>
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

// ── Integration Card ──────────────────────────────────────────────────────────
function IntegrationCard({
  status,
  onViewLogs,
  onConfigure,
}: {
  status: IntegrationStatus;
  onViewLogs: () => void;
  onConfigure?: () => void;
}) {
  const { toast } = useToast();
  const meta = PROVIDER_META[status.name];
  if (!meta) return null;
  const { Icon, color, desc, category } = meta;
  const hasError = status.errorCount > 0 && !!status.lastError;
  const isGcal = status.name === "Google Calendar";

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
        {/* Header */}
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

        <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>

        {/* Status details */}
        {status.connected && (
          <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
            {status.connectedAt && (
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> {timeAgo(status.connectedAt)}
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
            isGcal && onConfigure ? (
              <Button
                variant="outline"
                size="sm"
                className="flex-1 text-xs border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/10"
                onClick={onConfigure}
                data-testid="button-gcal-configure"
              >
                <Settings2 className="w-3.5 h-3.5 mr-1.5" />Configure
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="flex-1 text-xs text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/10"
                disabled
                data-testid={`button-connected-${status.name.toLowerCase().replace(/\s+/g, "-")}`}
              >
                Connected
              </Button>
            )
          ) : isGcal && onConfigure ? (
            <Button
              variant="default"
              size="sm"
              className="flex-1 text-xs"
              onClick={onConfigure}
              data-testid="button-gcal-open"
            >
              <SiGooglecalendar className="w-3.5 h-3.5 mr-1.5" />Connect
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
              onClick={() => toast({ title: "We'll notify you", description: `You'll be alerted when ${status.name} is ready.` })}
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
  const [logTarget, setLogTarget]     = useState<IntegrationStatus | null>(null);
  const [gcalOpen, setGcalOpen]       = useState(false);
  const [location, setLocation]       = useLocation();
  const { toast } = useToast();

  // Handle OAuth redirect result in query params
  useEffect(() => {
    const url = new URL(window.location.href);
    const gcal = url.searchParams.get("gcal");
    const msg  = url.searchParams.get("msg");
    if (gcal === "connected") {
      toast({ title: "Google Calendar connected!", description: "Your calendar is now linked to WhatsDash." });
      setGcalOpen(true);
    } else if (gcal === "error") {
      toast({ title: "Google Calendar error", description: msg ?? "Connection failed.", variant: "destructive" });
    } else if (gcal === "misconfigured") {
      setGcalOpen(true);
    }
    if (gcal) {
      url.searchParams.delete("gcal");
      url.searchParams.delete("msg");
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  const { data: statusData, isLoading } = useQuery<IntegrationStatusResponse>({
    queryKey: ["/api/tenant/integrations/status"],
  });

  const integrations = statusData?.integrations ?? [];
  const connected    = integrations.filter((i) => i.connected);
  const available    = integrations.filter((i) => !i.connected && i.available);
  const comingSoon   = integrations.filter((i) => !i.connected && !i.available);

  return (
    <div className="p-6 space-y-8">
      {/* Header */}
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

      {/* Summary bar */}
      {isLoading ? (
        <div className="grid grid-cols-3 gap-3">
          {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Connected",    value: connected.length,  icon: CheckCircle2, color: "text-emerald-500" },
            { label: "Available",    value: available.length,  icon: Zap,          color: "text-primary"     },
            { label: "Coming soon",  value: comingSoon.length, icon: Clock,        color: "text-muted-foreground" },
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

      {/* Connected */}
      {connected.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <h2 className="text-sm font-semibold">Connected</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {connected.map((s) => (
              <IntegrationCard
                key={s.name}
                status={s}
                onViewLogs={() => setLogTarget(s)}
                onConfigure={s.name === "Google Calendar" ? () => setGcalOpen(true) : undefined}
              />
            ))}
          </div>
        </section>
      )}

      {/* Available */}
      {available.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-primary" />
            <h2 className="text-sm font-semibold">Available</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {available.map((s) => (
              <IntegrationCard
                key={s.name}
                status={s}
                onViewLogs={() => setLogTarget(s)}
                onConfigure={s.name === "Google Calendar" ? () => setGcalOpen(true) : undefined}
              />
            ))}
          </div>
        </section>
      )}

      {/* Coming soon */}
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
                  <IntegrationCard
                    key={s.name}
                    status={s}
                    onViewLogs={() => setLogTarget(s)}
                  />
                ))}
          </div>
        </section>
      )}

      {/* Custom API card */}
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
            data-testid="button-api-docs"
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
        </CardContent>
      </Card>

      {/* Google Calendar Dashboard */}
      <GoogleCalendarDashboard open={gcalOpen} onClose={() => setGcalOpen(false)} />

      {/* Generic Activity Log */}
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
