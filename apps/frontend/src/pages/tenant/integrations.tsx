import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import {
  Plug, Info, CheckCircle2, AlertTriangle, Clock, RefreshCw,
  Activity, ChevronRight, Zap, Calendar, Mail, ExternalLink,
  Settings2, Unplug, ShieldCheck, CalendarDays, Loader2, Copy, RotateCcw,
} from "lucide-react";
import { SiShopify, SiStripe, SiSlack, SiHubspot, SiGooglesheets, SiZapier, SiGooglecalendar, SiWoocommerce, SiInfomaniak, SiWordpress } from "react-icons/si";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "react-i18next";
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

interface GSheetsStatus {
  connected: boolean;
  configured: boolean;
  account_email: string | null;
  selected_spreadsheet_id: string | null;
  selected_spreadsheet_name: string | null;
  selected_sheet_name: string | null;
  usage_mode: "read" | "export" | "import";
  connectedAt: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  errorCount: number;
}

interface GSpreadsheet { id: string; name: string; modifiedTime: string | null }
interface GSheet { sheetId: number; title: string; index: number }

interface SlackStatus {
  connected: boolean;
  configured: boolean;
  team_id: string | null;
  team_name: string | null;
  bot_user_id: string | null;
  selected_channel_id: string | null;
  selected_channel_name: string | null;
  notification_mode: "alerts" | "all" | "off";
  connectedAt: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  errorCount: number;
}

interface SlackChannel { id: string; name: string; isPrivate: boolean; memberCount: number }

interface WordPressStatus {
  connected:         boolean;
  configured:        boolean;
  site_url:          string | null;
  username:          string | null;
  site_name:         string | null;
  site_description:  string | null;
  wp_version:        string | null;
  user_id:           number | null;
  user_display_name: string | null;
  user_email:        string | null;
  user_roles:        string[];
  content_mode:      "read_only" | "post_sync";
  connectedAt:       string | null;
  lastSyncAt:        string | null;
  lastError:         string | null;
  errorCount:        number;
}

interface HubSpotStatus {
  connected:      boolean;
  configured:     boolean;
  portal_id:      number | null;
  portal_domain:  string | null;
  user_email:     string | null;
  user_id:        string | null;
  scopes:         string[];
  time_zone:      string | null;
  currency:       string | null;
  data_hosting:   string | null;
  sync_mode:      "read_only" | "read_write";
  token_expiring: boolean;
  connectedAt:    string | null;
  lastSyncAt:     string | null;
  lastError:      string | null;
  errorCount:     number;
}

interface InfomaniakStatus {
  connected: boolean;
  configured: boolean;
  account_id: number | null;
  account_name: string | null;
  account_email: string | null;
  login: string | null;
  language: string | null;
  scope: "profile" | "mail" | "full";
  connectedAt: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  errorCount: number;
}

interface ZapierStatus {
  connected: boolean;
  configured: boolean;
  webhook_url: string | null;
  mode: "receive" | "send" | "both";
  outbound_url: string | null;
  last_payload_at: string | null;
  zap_count: number;
  connectedAt: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  errorCount: number;
}

interface WooCommerceStatus {
  connected: boolean;
  configured: boolean;
  site_url: string | null;
  site_name: string | null;
  wc_version: string | null;
  wp_version: string | null;
  currency: string | null;
  currency_symbol: string | null;
  country: string | null;
  sync_scope: "products" | "orders" | "full";
  connectedAt: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  errorCount: number;
}

interface ShopifyStatus {
  connected: boolean;
  configured: boolean;
  shop_domain: string | null;
  shop_name: string | null;
  shop_email: string | null;
  plan_name: string | null;
  currency: string | null;
  country_code: string | null;
  timezone: string | null;
  sync_mode: "read" | "orders" | "full";
  connectedAt: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  errorCount: number;
}

interface StripeStatus {
  connected: boolean;
  configured: boolean;
  stripe_user_id: string | null;
  business_name: string | null;
  account_email: string | null;
  charges_enabled: boolean | null;
  payouts_enabled: boolean | null;
  default_currency: string | null;
  country: string | null;
  livemode: boolean | null;
  payment_mode: "live" | "test";
  connectedAt: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  errorCount: number;
}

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
  "WooCommerce":     { Icon: SiWoocommerce,     color: "text-purple-500",  desc: "Connect your WooCommerce store — products, orders, and customers.",       category: "E-commerce"   },
  "HubSpot":         { Icon: SiHubspot,         color: "text-orange-400",  desc: "Two-way sync for contacts, deals, and pipelines with HubSpot CRM.",       category: "CRM"          },
  "Google Sheets":   { Icon: SiGooglesheets,    color: "text-green-400",   desc: "Auto-export leads, customers, and analytics to Google Sheets.",           category: "Productivity" },
  "Zapier":          { Icon: SiZapier,          color: "text-orange-500",  desc: "Connect 5,000+ apps and automate cross-platform workflows.",              category: "Automation"   },
  "Infomaniak":      { Icon: SiInfomaniak,      color: "text-green-500",   desc: "Connect your Infomaniak account for email, calendar, and cloud services.", category: "Cloud"        },
  "WordPress":       { Icon: SiWordpress,       color: "text-blue-500",    desc: "Connect your WordPress site for content, pages, and blog management.",        category: "CMS"          },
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
  const { t } = useTranslation();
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
      const d = await r.json();
      return Array.isArray(d) ? d : [];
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
          // ── Platform credentials not set — clean tenant-facing message ──
          <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center">
              <SiGooglecalendar className="w-6 h-6 text-muted-foreground/50" />
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-sm">Google Calendar is not available yet</p>
              <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">
                This integration is not enabled on your plan or platform. Contact support if you need access.
              </p>
            </div>
          </div>
        ) : (
          // ── Configured — show tabs ──────────────────────────────────────
          <Tabs defaultValue="status">
            <TabsList className="grid grid-cols-3 w-full">
              <TabsTrigger value="status">{t("integrations.tabStatus")}</TabsTrigger>
              <TabsTrigger value="settings" disabled={!status.connected}>{t("integrations.tabSettings")}</TabsTrigger>
              <TabsTrigger value="logs">{t("integrations.tabActivity")}</TabsTrigger>
            </TabsList>

            {/* ── Status tab ─────────────────────────────────────────────── */}
            <TabsContent value="status" className="space-y-4 pt-2">
              {/* Connection banner */}
              {status.connected ? (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-emerald-700">{t("integrations.sectionConnected")}</p>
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
                    <p className="font-medium mb-0.5">{t("integrations.lastError")}</p>
                    <p className="text-red-500/80">{status.lastError}</p>
                  </div>
                </div>
              )}

              {/* Stats grid */}
              {status.connected && (
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: "Connected",    value: timeAgo(status.connectedAt),  icon: CheckCircle2 },
                    { label: t("integrations.statLastVerified"),value: timeAgo(status.lastSyncAt),   icon: ShieldCheck  },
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
                        ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />{t("integrations.checking")}</>
                        : <><ShieldCheck className="w-3.5 h-3.5 mr-1.5" />{t("integrations.verifyConnection")}</>}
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
                        : <><Unplug className="w-3.5 h-3.5 mr-1" />{t("integrations.disconnect")}</>}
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
                    <p className="text-sm text-muted-foreground">{t("integrations.noActivityYet")}</p>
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

// ── Google Sheets Dashboard Dialog ───────────────────────────────────────────
function GoogleSheetsDashboard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [selectedSheetId, setSelectedSheetId] = useState<string>("");

  const { data: status, isLoading: statusLoading } = useQuery<GSheetsStatus>({
    queryKey: ["/api/tenant/integrations/google-sheets/status"],
    queryFn: async () => {
      const r = await fetch("/api/tenant/integrations/google-sheets/status", { credentials: "include" });
      return r.json();
    },
    enabled: open,
    refetchInterval: open ? 15000 : false,
  });

  const { data: spreadsheets = [], isLoading: ssLoading } = useQuery<GSpreadsheet[]>({
    queryKey: ["/api/tenant/integrations/google-sheets/spreadsheets"],
    queryFn: async () => {
      const r = await fetch("/api/tenant/integrations/google-sheets/spreadsheets", { credentials: "include" });
      return r.json();
    },
    enabled: open && (status?.connected ?? false),
  });

  const currentSpreadsheetId = status?.selected_spreadsheet_id ?? selectedSheetId;

  const { data: sheets = [], isLoading: sheetTabsLoading } = useQuery<GSheet[]>({
    queryKey: ["/api/tenant/integrations/google-sheets/sheets", currentSpreadsheetId],
    queryFn: async () => {
      const r = await fetch(
        `/api/tenant/integrations/google-sheets/sheets/${encodeURIComponent(currentSpreadsheetId)}`,
        { credentials: "include" },
      );
      return r.json();
    },
    enabled: open && !!currentSpreadsheetId && (status?.connected ?? false),
  });

  const { data: logs = [], isLoading: logsLoading } = useQuery<IntegrationLog[]>({
    queryKey: ["/api/tenant/integrations", "Google Sheets", "logs"],
    queryFn: async () => {
      const r = await fetch(`/api/tenant/integrations/${encodeURIComponent("Google Sheets")}/logs`, { credentials: "include" });
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    },
    enabled: open,
  });

  const checkMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/google-sheets/check");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Connection verified", description: "Google Sheets is reachable and tokens are valid." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/google-sheets/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Google Sheets", "logs"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
    },
    onError: (e: any) => toast({ title: "Check failed", description: e.message, variant: "destructive" }),
  });

  const settingsMutation = useMutation({
    mutationFn: async (body: {
      selected_spreadsheet_id: string;
      selected_spreadsheet_name?: string;
      selected_sheet_name?: string;
      usage_mode?: string;
    }) => {
      const r = await apiRequest("PATCH", "/api/tenant/integrations/google-sheets/settings", body);
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Settings saved" });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/google-sheets/status"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/google-sheets/disconnect");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Disconnected", description: "Google Sheets has been disconnected." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/google-sheets/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Google Sheets", "logs"] });
      onClose();
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const connectUrl = "/api/tenant/integrations/google-sheets/oauth/start";

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SiGooglesheets className="w-5 h-5 text-green-400" />
            Google Sheets
          </DialogTitle>
        </DialogHeader>

        {statusLoading ? (
          <div className="space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : !status?.configured ? (
          <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center">
              <SiGooglesheets className="w-6 h-6 text-muted-foreground/50" />
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-sm">Google Sheets is not available yet</p>
              <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">
                This integration is not enabled on your plan or platform. Contact support if you need access.
              </p>
            </div>
          </div>
        ) : (
          <Tabs defaultValue="status">
            <TabsList className="grid grid-cols-3 w-full">
              <TabsTrigger value="status">{t("integrations.tabStatus")}</TabsTrigger>
              <TabsTrigger value="settings" disabled={!status.connected}>{t("integrations.tabSettings")}</TabsTrigger>
              <TabsTrigger value="logs">{t("integrations.tabActivity")}</TabsTrigger>
            </TabsList>

            {/* ── Status tab ─────────────────────────────────────────── */}
            <TabsContent value="status" className="space-y-4 pt-2">
              {status.connected ? (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-emerald-700">{t("integrations.sectionConnected")}</p>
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

              {status.lastError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/5 border border-red-500/15 text-xs text-red-600">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium mb-0.5">{t("integrations.lastError")}</p>
                    <p className="text-red-500/80">{status.lastError}</p>
                  </div>
                </div>
              )}

              {status.connected && (
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: "Connected",     value: timeAgo(status.connectedAt),                           icon: CheckCircle2 },
                    { label: t("integrations.statLastVerified"), value: timeAgo(status.lastSyncAt),                            icon: ShieldCheck  },
                    { label: "Spreadsheet",   value: status.selected_spreadsheet_name ?? "Not selected",    icon: SiGooglesheets as any },
                    { label: "Sheet tab",     value: status.selected_sheet_name ?? "Not selected",          icon: CalendarDays },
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

              <Separator />

              <div className="flex flex-wrap gap-2">
                {status.connected ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 text-xs"
                      onClick={() => checkMutation.mutate()}
                      disabled={checkMutation.isPending}
                      data-testid="button-gsheets-check"
                    >
                      {checkMutation.isPending
                        ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />{t("integrations.checking")}</>
                        : <><ShieldCheck className="w-3.5 h-3.5 mr-1.5" />{t("integrations.verifyConnection")}</>}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs text-red-500 hover:bg-red-500/10 hover:text-red-600"
                      onClick={() => disconnectMutation.mutate()}
                      disabled={disconnectMutation.isPending}
                      data-testid="button-gsheets-disconnect"
                    >
                      {disconnectMutation.isPending
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <><Unplug className="w-3.5 h-3.5 mr-1" />{t("integrations.disconnect")}</>}
                    </Button>
                  </>
                ) : (
                  <Button size="sm" className="flex-1 text-xs" asChild data-testid="button-gsheets-connect">
                    <a href={connectUrl}>
                      <SiGooglesheets className="w-3.5 h-3.5 mr-1.5" />
                      Connect with Google
                    </a>
                  </Button>
                )}
              </div>
            </TabsContent>

            {/* ── Settings tab ───────────────────────────────────────── */}
            <TabsContent value="settings" className="space-y-4 pt-2">
              {/* Spreadsheet picker */}
              <div>
                <p className="text-sm font-medium mb-1">Spreadsheet</p>
                <p className="text-xs text-muted-foreground mb-2">Choose which spreadsheet WhatsDash will use.</p>
                {ssLoading ? (
                  <Skeleton className="h-9 w-full" />
                ) : (
                  <Select
                    value={status?.selected_spreadsheet_id ?? ""}
                    onValueChange={(id) => {
                      setSelectedSheetId(id);
                      const ss = spreadsheets.find((s) => s.id === id);
                      settingsMutation.mutate({
                        selected_spreadsheet_id: id,
                        selected_spreadsheet_name: ss?.name ?? id,
                      });
                    }}
                  >
                    <SelectTrigger data-testid="select-gsheets-spreadsheet">
                      <SelectValue placeholder="Choose a spreadsheet…" />
                    </SelectTrigger>
                    <SelectContent>
                      {spreadsheets.map((ss) => (
                        <SelectItem key={ss.id} value={ss.id} data-testid={`option-ss-${ss.id}`}>
                          {ss.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Sheet tab picker (only if spreadsheet selected) */}
              {currentSpreadsheetId && (
                <div>
                  <p className="text-sm font-medium mb-1">Sheet Tab</p>
                  <p className="text-xs text-muted-foreground mb-2">Select the specific tab within that spreadsheet.</p>
                  {sheetTabsLoading ? (
                    <Skeleton className="h-9 w-full" />
                  ) : (
                    <Select
                      value={status?.selected_sheet_name ?? ""}
                      onValueChange={(title) => {
                        settingsMutation.mutate({
                          selected_spreadsheet_id: currentSpreadsheetId,
                          selected_spreadsheet_name: status?.selected_spreadsheet_name ?? currentSpreadsheetId,
                          selected_sheet_name: title,
                        });
                      }}
                    >
                      <SelectTrigger data-testid="select-gsheets-tab">
                        <SelectValue placeholder="Choose a sheet tab…" />
                      </SelectTrigger>
                      <SelectContent>
                        {sheets.map((s) => (
                          <SelectItem key={s.sheetId} value={s.title} data-testid={`option-tab-${s.sheetId}`}>
                            {s.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              )}

              {/* Usage mode */}
              <div>
                <p className="text-sm font-medium mb-1">Intended Use</p>
                <p className="text-xs text-muted-foreground mb-2">
                  Describes how WhatsDash will use this sheet (informational — all access is read-only for now).
                </p>
                <Select
                  value={status?.usage_mode ?? "read"}
                  onValueChange={(mode) => {
                    if (!currentSpreadsheetId) return;
                    settingsMutation.mutate({
                      selected_spreadsheet_id: currentSpreadsheetId,
                      selected_spreadsheet_name: status?.selected_spreadsheet_name ?? undefined,
                      selected_sheet_name: status?.selected_sheet_name ?? undefined,
                      usage_mode: mode,
                    });
                  }}
                >
                  <SelectTrigger data-testid="select-gsheets-mode">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="read">Read — import data from sheet</SelectItem>
                    <SelectItem value="export">Export — write records to sheet</SelectItem>
                    <SelectItem value="import">Import — sync both ways</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs text-muted-foreground">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                Current access: <span className="font-medium text-foreground ml-1">Read-only</span>
                <span className="ml-auto">WhatsDash never writes to your sheets yet</span>
              </div>
            </TabsContent>

            {/* ── Activity tab ────────────────────────────────────────── */}
            <TabsContent value="logs" className="pt-2">
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {logsLoading ? (
                  <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
                ) : logs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
                    <Activity className="w-8 h-8 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">{t("integrations.noActivityYet")}</p>
                  </div>
                ) : (
                  logs.map((log) => (
                    <div
                      key={log.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs ${
                        log.status === "error" ? "border-red-500/20 bg-red-500/5" : "border-border/40 bg-muted/20"
                      }`}
                      data-testid={`gsheets-log-${log.id}`}
                    >
                      <div className={`w-2 h-2 rounded-full mt-1 shrink-0 ${log.status === "error" ? "bg-red-500" : "bg-emerald-500"}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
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
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── WordPress Dashboard Dialog ────────────────────────────────────────────────
function WordPressDashboard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [siteUrl, setSiteUrl]       = useState("");
  const [username, setUsername]     = useState("");
  const [appPassword, setAppPwd]    = useState("");

  const { data: status, isLoading: statusLoading } = useQuery<WordPressStatus>({
    queryKey: ["/api/tenant/integrations/wordpress/status"],
    queryFn: async () => {
      const r = await fetch("/api/tenant/integrations/wordpress/status", { credentials: "include" });
      return r.json();
    },
    enabled: open,
    refetchInterval: open ? 15000 : false,
  });

  const { data: logs = [], isLoading: logsLoading } = useQuery<IntegrationLog[]>({
    queryKey: ["/api/tenant/integrations", "WordPress", "logs"],
    queryFn: async () => {
      const r = await fetch(`/api/tenant/integrations/${encodeURIComponent("WordPress")}/logs`, { credentials: "include" });
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    },
    enabled: open,
  });

  const connectMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/wordpress/connect", {
        site_url:     siteUrl.trim(),
        username:     username.trim(),
        app_password: appPassword.trim(),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({ error: "Connection failed" }));
        throw new Error(err.error ?? "Connection failed");
      }
      return r.json();
    },
    onSuccess: (data) => {
      toast({ title: "WordPress connected!", description: `Site "${data.siteInfo?.name}" linked successfully.` });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/wordpress/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "WordPress", "logs"] });
      setSiteUrl(""); setUsername(""); setAppPwd("");
    },
    onError: (e: any) => toast({ title: "Connection failed", description: e.message, variant: "destructive" }),
  });

  const checkMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/wordpress/check");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "WordPress verified", description: "Site is reachable and credentials are valid." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/wordpress/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "WordPress", "logs"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
    },
    onError: (e: any) => toast({ title: "Check failed", description: e.message, variant: "destructive" }),
  });

  const settingsMutation = useMutation({
    mutationFn: async (body: { content_mode: string }) => {
      const r = await apiRequest("PATCH", "/api/tenant/integrations/wordpress/settings", body);
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Settings saved" });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/wordpress/status"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/wordpress/disconnect");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Disconnected", description: "WordPress site has been disconnected." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/wordpress/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "WordPress", "logs"] });
      onClose();
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const canConnect = siteUrl.trim() && username.trim() && appPassword.trim();

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SiWordpress className="w-5 h-5 text-blue-500" />
            WordPress
          </DialogTitle>
        </DialogHeader>

        {statusLoading ? (
          <div className="space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : (
          <Tabs defaultValue="status">
            <TabsList className="grid grid-cols-3 w-full">
              <TabsTrigger value="status">{t("integrations.tabStatus")}</TabsTrigger>
              <TabsTrigger value="settings" disabled={!status?.connected}>{t("integrations.tabSettings")}</TabsTrigger>
              <TabsTrigger value="logs">{t("integrations.tabActivity")}</TabsTrigger>
            </TabsList>

            {/* ── Status tab ─────────────────────────────────────────── */}
            <TabsContent value="status" className="space-y-4 pt-2">
              {status?.connected ? (
                <>
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-emerald-700">{t("integrations.sectionConnected")}</p>
                      {status.site_name && (
                        <p className="text-xs text-muted-foreground mt-0.5">{status.site_name}</p>
                      )}
                    </div>
                    {status.content_mode && (
                      <Badge variant="outline" className="text-[10px] capitalize">
                        {status.content_mode === "read_only" ? "Read-only" : "Post Sync"}
                      </Badge>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { label: "Site",         value: status.site_name ?? "—",          icon: Info       },
                      { label: "URL",          value: status.site_url ?? "—",           icon: ExternalLink },
                      { label: "WP Version",   value: status.wp_version ? `v${status.wp_version}` : "—", icon: Settings2 },
                      { label: "User",         value: status.user_display_name ?? "—",  icon: Activity   },
                      { label: "Username",     value: status.username ? `@${status.username}` : "—",  icon: Info       },
                      { label: "Role",         value: (status.user_roles ?? []).join(", ") || "—",     icon: ShieldCheck },
                      { label: "Connected",    value: timeAgo(status.connectedAt),      icon: CheckCircle2 },
                      { label: t("integrations.statLastVerified"),value: timeAgo(status.lastSyncAt),       icon: Clock      },
                    ].map(({ label, value, icon: Icon }) => (
                      <div key={label} className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs">
                        <Icon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        <div className="min-w-0">
                          <p className="text-muted-foreground">{label}</p>
                          <p className="font-medium truncate">{value}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {status.site_description && (
                    <p className="text-xs text-muted-foreground px-1 italic truncate">{status.site_description}</p>
                  )}
                </>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5 p-3 rounded-lg bg-muted/40 border border-border/50 text-xs text-muted-foreground">
                    <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-blue-400" />
                    <div>
                      <p className="font-medium text-foreground mb-1">How to connect</p>
                      <p>In your WordPress dashboard, go to <strong>Users → Profile → Application Passwords</strong>. Create a new Application Password, copy it, and paste it below.</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <p className="text-xs font-medium">Site URL</p>
                      <Input
                        value={siteUrl}
                        onChange={(e) => setSiteUrl(e.target.value)}
                        placeholder="https://yoursite.com"
                        className="text-sm h-9"
                        data-testid="input-wp-site-url"
                      />
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium">WordPress Username</p>
                      <Input
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="admin"
                        className="text-sm h-9"
                        data-testid="input-wp-username"
                      />
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium">Application Password</p>
                      <Input
                        type="password"
                        value={appPassword}
                        onChange={(e) => setAppPwd(e.target.value)}
                        placeholder="xxxx xxxx xxxx xxxx xxxx xxxx"
                        className="text-sm h-9 font-mono"
                        data-testid="input-wp-app-password"
                      />
                      <p className="text-[10px] text-muted-foreground">
                        Different from your login password. Generated in WP Admin → Users → Profile.
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    className="w-full text-xs bg-blue-600 hover:bg-blue-700 text-white"
                    disabled={!canConnect || connectMutation.isPending}
                    onClick={() => connectMutation.mutate()}
                    data-testid="button-wp-connect"
                  >
                    {connectMutation.isPending
                      ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />{t("integrations.verifying")}</>
                      : <><SiWordpress className="w-3.5 h-3.5 mr-1.5" />Connect WordPress Site</>}
                  </Button>
                </div>
              )}

              {status?.lastError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/5 border border-red-500/15 text-xs text-red-600">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium mb-0.5">{t("integrations.lastError")}</p>
                    <p className="text-red-500/80">{status.lastError}</p>
                  </div>
                </div>
              )}

              {status?.connected && (
                <>
                  <Separator />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 text-xs"
                      onClick={() => checkMutation.mutate()}
                      disabled={checkMutation.isPending}
                      data-testid="button-wp-check"
                    >
                      {checkMutation.isPending
                        ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />{t("integrations.checking")}</>
                        : <><ShieldCheck className="w-3.5 h-3.5 mr-1.5" />Verify Site</>}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs text-red-500 hover:bg-red-500/10 hover:text-red-600"
                      onClick={() => disconnectMutation.mutate()}
                      disabled={disconnectMutation.isPending}
                      data-testid="button-wp-disconnect"
                    >
                      {disconnectMutation.isPending
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <><Unplug className="w-3.5 h-3.5 mr-1" />{t("integrations.disconnect")}</>}
                    </Button>
                  </div>
                </>
              )}
            </TabsContent>

            {/* ── Settings tab ───────────────────────────────────────── */}
            <TabsContent value="settings" className="space-y-4 pt-2">
              <div>
                <p className="text-sm font-medium mb-1">Content Mode</p>
                <p className="text-xs text-muted-foreground mb-2">
                  Controls how WhatsDash interacts with your WordPress content.
                </p>
                <Select
                  value={status?.content_mode ?? "read_only"}
                  onValueChange={(v) => settingsMutation.mutate({ content_mode: v })}
                >
                  <SelectTrigger data-testid="select-wp-content-mode">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="read_only">Read-only — view posts, pages, and site info</SelectItem>
                    <SelectItem value="post_sync">Post Sync — read content and sync to AI context</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {status?.site_url && (
                <div className="space-y-2 p-3 rounded-lg bg-muted/30 border border-border/40 text-xs">
                  <p className="font-medium text-foreground">Connected site</p>
                  {status.site_name && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Site name</span>
                      <span className="font-medium">{status.site_name}</span>
                    </div>
                  )}
                  {status.site_url && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">URL</span>
                      <span className="font-mono text-[10px] truncate max-w-[180px]">{status.site_url}</span>
                    </div>
                  )}
                  {status.wp_version && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">WordPress</span>
                      <span className="font-medium">v{status.wp_version}</span>
                    </div>
                  )}
                  {status.username && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Username</span>
                      <span className="font-mono text-[10px]">@{status.username}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs text-muted-foreground">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                Your Application Password is encrypted at rest — it is never returned to the browser after saving.
              </div>
            </TabsContent>

            {/* ── Activity tab ────────────────────────────────────────── */}
            <TabsContent value="logs" className="pt-2">
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {logsLoading ? (
                  <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
                ) : logs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
                    <Activity className="w-8 h-8 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">{t("integrations.noActivityYet")}</p>
                  </div>
                ) : (
                  logs.map((log) => (
                    <div
                      key={log.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs ${
                        log.status === "error" ? "border-red-500/20 bg-red-500/5" : "border-border/40 bg-muted/20"
                      }`}
                      data-testid={`wp-log-${log.id}`}
                    >
                      <div className={`w-2 h-2 rounded-full mt-1 shrink-0 ${log.status === "error" ? "bg-red-500" : "bg-emerald-500"}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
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
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── HubSpot Dashboard Dialog ──────────────────────────────────────────────────
function HubSpotDashboard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: status, isLoading: statusLoading } = useQuery<HubSpotStatus>({
    queryKey: ["/api/tenant/integrations/hubspot/status"],
    queryFn: async () => {
      const r = await fetch("/api/tenant/integrations/hubspot/status", { credentials: "include" });
      return r.json();
    },
    enabled: open,
    refetchInterval: open ? 15000 : false,
  });

  const { data: logs = [], isLoading: logsLoading } = useQuery<IntegrationLog[]>({
    queryKey: ["/api/tenant/integrations", "HubSpot", "logs"],
    queryFn: async () => {
      const r = await fetch(`/api/tenant/integrations/${encodeURIComponent("HubSpot")}/logs`, { credentials: "include" });
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    },
    enabled: open,
  });

  const checkMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/hubspot/check");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "HubSpot verified", description: "Portal connection is valid and token is active." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/hubspot/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "HubSpot", "logs"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
    },
    onError: (e: any) => toast({ title: "Check failed", description: e.message, variant: "destructive" }),
  });

  const settingsMutation = useMutation({
    mutationFn: async (body: { sync_mode: string }) => {
      const r = await apiRequest("PATCH", "/api/tenant/integrations/hubspot/settings", body);
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Settings saved" });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/hubspot/status"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/hubspot/disconnect");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Disconnected", description: "HubSpot portal has been disconnected." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/hubspot/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "HubSpot", "logs"] });
      onClose();
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SiHubspot className="w-5 h-5 text-orange-400" />
            HubSpot CRM
          </DialogTitle>
        </DialogHeader>

        {statusLoading ? (
          <div className="space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : (
          <Tabs defaultValue="status">
            <TabsList className="grid grid-cols-3 w-full">
              <TabsTrigger value="status">{t("integrations.tabStatus")}</TabsTrigger>
              <TabsTrigger value="settings" disabled={!status?.connected}>{t("integrations.tabSettings")}</TabsTrigger>
              <TabsTrigger value="logs">{t("integrations.tabActivity")}</TabsTrigger>
            </TabsList>

            {/* ── Status tab ─────────────────────────────────────────── */}
            <TabsContent value="status" className="space-y-4 pt-2">
              {status?.connected ? (
                <>
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-emerald-700">{t("integrations.sectionConnected")}</p>
                      {status.user_email && (
                        <p className="text-xs text-muted-foreground mt-0.5">{status.user_email}</p>
                      )}
                    </div>
                    {status.sync_mode && (
                      <Badge variant="outline" className="text-[10px] capitalize">
                        {status.sync_mode === "read_only" ? "Read-only" : "Read & Write"}
                      </Badge>
                    )}
                  </div>

                  {status.token_expiring && (
                    <div className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      Access token is expiring soon — click Verify to auto-refresh it.
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { label: "Portal ID",    value: status.portal_id ? `#${status.portal_id}` : "—",  icon: Info       },
                      { label: "Portal",       value: status.portal_domain ?? "—",                       icon: ExternalLink },
                      { label: "User",         value: status.user_email ?? "—",                          icon: Mail       },
                      { label: "Time zone",    value: status.time_zone ?? "—",                           icon: CalendarDays },
                      { label: "Currency",     value: status.currency ?? "—",                            icon: Activity   },
                      { label: "Data hosting", value: status.data_hosting ?? "—",                        icon: ShieldCheck },
                      { label: "Connected",    value: timeAgo(status.connectedAt),                       icon: CheckCircle2 },
                      { label: t("integrations.statLastVerified"),value: timeAgo(status.lastSyncAt),                        icon: Clock      },
                    ].map(({ label, value, icon: Icon }) => (
                      <div key={label} className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs">
                        <Icon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        <div className="min-w-0">
                          <p className="text-muted-foreground">{label}</p>
                          <p className="font-medium truncate">{value}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  {!status?.configured && (
                    <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700">
                      <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                      <p>HubSpot is not configured on this platform yet. Contact your administrator to enable it.</p>
                    </div>
                  )}
                  {status?.configured && (
                    <div className="space-y-3">
                      <div className="flex items-start gap-2.5 p-3 rounded-lg bg-muted/40 border border-border/50 text-xs text-muted-foreground">
                        <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-orange-400" />
                        <div>
                          <p className="font-medium text-foreground mb-1">{t("integrations.howToConnect")}</p>
                          <p>Click below to authorize WhatsDash in your HubSpot account. You'll be redirected to HubSpot and back automatically.</p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        className="w-full text-xs bg-orange-500 hover:bg-orange-600 text-white"
                        onClick={() => { window.location.href = "/api/tenant/integrations/hubspot/oauth/start"; }}
                        data-testid="button-hubspot-connect"
                      >
                        <SiHubspot className="w-3.5 h-3.5 mr-1.5" />
                        Connect HubSpot Portal
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {status?.lastError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/5 border border-red-500/15 text-xs text-red-600">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium mb-0.5">{t("integrations.lastError")}</p>
                    <p className="text-red-500/80">{status.lastError}</p>
                  </div>
                </div>
              )}

              {status?.connected && (
                <>
                  <Separator />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 text-xs"
                      onClick={() => checkMutation.mutate()}
                      disabled={checkMutation.isPending}
                      data-testid="button-hubspot-check"
                    >
                      {checkMutation.isPending
                        ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />{t("integrations.verifying")}</>
                        : <><ShieldCheck className="w-3.5 h-3.5 mr-1.5" />Verify Portal</>}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs"
                      onClick={() => { window.location.href = "/api/tenant/integrations/hubspot/oauth/start"; }}
                      data-testid="button-hubspot-reconnect"
                    >
                      <RefreshCw className="w-3.5 h-3.5 mr-1" />
                      {t("integrations.reconnect")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs text-red-500 hover:bg-red-500/10 hover:text-red-600"
                      onClick={() => disconnectMutation.mutate()}
                      disabled={disconnectMutation.isPending}
                      data-testid="button-hubspot-disconnect"
                    >
                      {disconnectMutation.isPending
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <><Unplug className="w-3.5 h-3.5 mr-1" />{t("integrations.disconnect")}</>}
                    </Button>
                  </div>
                </>
              )}
            </TabsContent>

            {/* ── Settings tab ───────────────────────────────────────── */}
            <TabsContent value="settings" className="space-y-4 pt-2">
              <div>
                <p className="text-sm font-medium mb-1">Sync Mode</p>
                <p className="text-xs text-muted-foreground mb-2">
                  Controls what WhatsDash is allowed to do with your HubSpot CRM data.
                </p>
                <Select
                  value={status?.sync_mode ?? "read_only"}
                  onValueChange={(v) => settingsMutation.mutate({ sync_mode: v })}
                >
                  <SelectTrigger data-testid="select-hubspot-sync-mode">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="read_only">Read-only — view contacts and companies</SelectItem>
                    <SelectItem value="read_write">Read & Write — sync CRM data both ways</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {status?.scopes && status.scopes.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">Authorized scopes</p>
                  <div className="flex flex-wrap gap-1">
                    {status.scopes.map((s) => (
                      <Badge key={s} variant="outline" className="text-[9px] h-4 px-1.5 font-mono">{s}</Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs text-muted-foreground">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                OAuth tokens are encrypted at rest — credentials are never stored in plain text or returned to the browser.
              </div>
            </TabsContent>

            {/* ── Activity tab ────────────────────────────────────────── */}
            <TabsContent value="logs" className="pt-2">
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {logsLoading ? (
                  <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
                ) : logs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
                    <Activity className="w-8 h-8 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">{t("integrations.noActivityYet")}</p>
                  </div>
                ) : (
                  logs.map((log) => (
                    <div
                      key={log.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs ${
                        log.status === "error" ? "border-red-500/20 bg-red-500/5" : "border-border/40 bg-muted/20"
                      }`}
                      data-testid={`hubspot-log-${log.id}`}
                    >
                      <div className={`w-2 h-2 rounded-full mt-1 shrink-0 ${log.status === "error" ? "bg-red-500" : "bg-emerald-500"}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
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
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Infomaniak Dashboard Dialog ───────────────────────────────────────────────
function InfomaniakDashboard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [tokenInput, setTokenInput] = useState("");

  const { data: status, isLoading: statusLoading } = useQuery<InfomaniakStatus>({
    queryKey: ["/api/tenant/integrations/infomaniak/status"],
    queryFn: async () => {
      const r = await fetch("/api/tenant/integrations/infomaniak/status", { credentials: "include" });
      return r.json();
    },
    enabled: open,
    refetchInterval: open ? 15000 : false,
  });

  const { data: logs = [], isLoading: logsLoading } = useQuery<IntegrationLog[]>({
    queryKey: ["/api/tenant/integrations", "Infomaniak", "logs"],
    queryFn: async () => {
      const r = await fetch(`/api/tenant/integrations/${encodeURIComponent("Infomaniak")}/logs`, { credentials: "include" });
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    },
    enabled: open,
  });

  const connectMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/infomaniak/connect", { api_token: tokenInput.trim() });
      if (!r.ok) {
        const err = await r.json().catch(() => ({ error: "Connection failed" }));
        throw new Error(err.error ?? "Connection failed");
      }
      return r.json();
    },
    onSuccess: (data) => {
      toast({ title: "Infomaniak connected!", description: `Account "${data.profile?.accountName}" linked.` });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/infomaniak/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Infomaniak", "logs"] });
      setTokenInput("");
    },
    onError: (e: any) => toast({ title: "Connection failed", description: e.message, variant: "destructive" }),
  });

  const checkMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/infomaniak/check");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Infomaniak verified", description: "Account is reachable and token is valid." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/infomaniak/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Infomaniak", "logs"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
    },
    onError: (e: any) => toast({ title: "Check failed", description: e.message, variant: "destructive" }),
  });

  const settingsMutation = useMutation({
    mutationFn: async (body: { scope: string }) => {
      const r = await apiRequest("PATCH", "/api/tenant/integrations/infomaniak/settings", body);
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Settings saved" });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/infomaniak/status"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/infomaniak/disconnect");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Disconnected", description: "Infomaniak account has been disconnected." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/infomaniak/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Infomaniak", "logs"] });
      onClose();
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SiInfomaniak className="w-5 h-5 text-green-500" />
            Infomaniak
          </DialogTitle>
        </DialogHeader>

        {statusLoading ? (
          <div className="space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : (
          <Tabs defaultValue="status">
            <TabsList className="grid grid-cols-3 w-full">
              <TabsTrigger value="status">{t("integrations.tabStatus")}</TabsTrigger>
              <TabsTrigger value="settings" disabled={!status?.connected}>{t("integrations.tabSettings")}</TabsTrigger>
              <TabsTrigger value="logs">{t("integrations.tabActivity")}</TabsTrigger>
            </TabsList>

            {/* ── Status tab ─────────────────────────────────────────── */}
            <TabsContent value="status" className="space-y-4 pt-2">
              {status?.connected ? (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-emerald-700">{t("integrations.sectionConnected")}</p>
                    {status.account_name && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {status.account_name}
                        {status.login && <span className="ml-1.5 font-mono text-[10px] opacity-60">@{status.login}</span>}
                      </p>
                    )}
                  </div>
                  {status.scope && (
                    <Badge variant="outline" className="text-[10px] capitalize">{status.scope}</Badge>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5 p-3 rounded-lg bg-muted/40 border border-border/50 text-xs text-muted-foreground">
                    <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-green-400" />
                    <div>
                      <p className="font-medium text-foreground mb-1">How to connect</p>
                      <p>Generate a Personal Access Token at <strong>manager.infomaniak.com → Profile → API</strong> with the required scopes, then paste it below.</p>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium">Personal Access Token</p>
                    <Input
                      type="password"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      placeholder="your-infomaniak-api-token"
                      className="text-sm h-9 font-mono"
                      data-testid="input-infomaniak-token"
                    />
                    <p className="text-[10px] text-muted-foreground">
                      Your token is encrypted immediately and never shown again.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    className="w-full text-xs"
                    disabled={!tokenInput.trim() || connectMutation.isPending}
                    onClick={() => connectMutation.mutate()}
                    data-testid="button-infomaniak-connect"
                  >
                    {connectMutation.isPending
                      ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />{t("integrations.verifying")}</>
                      : <><SiInfomaniak className="w-3.5 h-3.5 mr-1.5" />Connect Account</>}
                  </Button>
                </div>
              )}

              {status?.lastError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/5 border border-red-500/15 text-xs text-red-600">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium mb-0.5">{t("integrations.lastError")}</p>
                    <p className="text-red-500/80">{status.lastError}</p>
                  </div>
                </div>
              )}

              {status?.connected && (
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: "Connected",    value: timeAgo(status.connectedAt),  icon: CheckCircle2 },
                    { label: t("integrations.statLastVerified"),value: timeAgo(status.lastSyncAt),   icon: ShieldCheck  },
                    { label: "Account",      value: status.account_name ?? "—",   icon: Activity     },
                    { label: "Login",        value: status.login ? `@${status.login}` : "—",   icon: Info         },
                    { label: "Email",        value: status.account_email ?? "—",  icon: Mail         },
                    { label: "Language",     value: (status.language ?? "—").toUpperCase(), icon: CalendarDays },
                  ].map(({ label, value, icon: Icon }) => (
                    <div key={label} className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs">
                      <Icon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      <div className="min-w-0">
                        <p className="text-muted-foreground">{label}</p>
                        <p className="font-medium truncate">{value}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {status?.connected && (
                <>
                  <Separator />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 text-xs"
                      onClick={() => checkMutation.mutate()}
                      disabled={checkMutation.isPending}
                      data-testid="button-infomaniak-check"
                    >
                      {checkMutation.isPending
                        ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />{t("integrations.checking")}</>
                        : <><ShieldCheck className="w-3.5 h-3.5 mr-1.5" />Verify Account</>}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs text-red-500 hover:bg-red-500/10 hover:text-red-600"
                      onClick={() => disconnectMutation.mutate()}
                      disabled={disconnectMutation.isPending}
                      data-testid="button-infomaniak-disconnect"
                    >
                      {disconnectMutation.isPending
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <><Unplug className="w-3.5 h-3.5 mr-1" />{t("integrations.disconnect")}</>}
                    </Button>
                  </div>
                </>
              )}
            </TabsContent>

            {/* ── Settings tab ───────────────────────────────────────── */}
            <TabsContent value="settings" className="space-y-4 pt-2">
              <div>
                <p className="text-sm font-medium mb-1">Integration Scope</p>
                <p className="text-xs text-muted-foreground mb-2">
                  Controls which Infomaniak services WhatsDash is allowed to access.
                </p>
                <Select
                  value={status?.scope ?? "profile"}
                  onValueChange={(v) => settingsMutation.mutate({ scope: v })}
                >
                  <SelectTrigger data-testid="select-infomaniak-scope">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="profile">Profile only — account identity</SelectItem>
                    <SelectItem value="mail">Profile + Mail — account and email services</SelectItem>
                    <SelectItem value="full">Full — profile, mail, calendar, contacts</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {status?.account_name && (
                <div className="space-y-2 p-3 rounded-lg bg-muted/30 border border-border/40 text-xs">
                  <p className="font-medium text-foreground">Connected account</p>
                  {status.account_name && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Display name</span>
                      <span className="font-medium">{status.account_name}</span>
                    </div>
                  )}
                  {status.login && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Login</span>
                      <span className="font-mono text-[10px]">@{status.login}</span>
                    </div>
                  )}
                  {status.account_email && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Email</span>
                      <span className="font-medium">{status.account_email}</span>
                    </div>
                  )}
                  {status.account_id && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Account ID</span>
                      <span className="font-mono text-[10px]">{status.account_id}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs text-muted-foreground">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                Your Personal Access Token is encrypted at rest — it is never returned to the browser after saving.
              </div>
            </TabsContent>

            {/* ── Activity tab ────────────────────────────────────────── */}
            <TabsContent value="logs" className="pt-2">
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {logsLoading ? (
                  <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
                ) : logs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
                    <Activity className="w-8 h-8 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">{t("integrations.noActivityYet")}</p>
                  </div>
                ) : (
                  logs.map((log) => (
                    <div
                      key={log.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs ${
                        log.status === "error" ? "border-red-500/20 bg-red-500/5" : "border-border/40 bg-muted/20"
                      }`}
                      data-testid={`infomaniak-log-${log.id}`}
                    >
                      <div className={`w-2 h-2 rounded-full mt-1 shrink-0 ${log.status === "error" ? "bg-red-500" : "bg-emerald-500"}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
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
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Zapier Dashboard Dialog ───────────────────────────────────────────────────
function ZapierDashboard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [outboundInput, setOutboundInput] = useState("");

  const { data: status, isLoading: statusLoading } = useQuery<ZapierStatus>({
    queryKey: ["/api/tenant/integrations/zapier/status"],
    queryFn: async () => {
      const r = await fetch("/api/tenant/integrations/zapier/status", { credentials: "include" });
      return r.json();
    },
    enabled: open,
    refetchInterval: open ? 15000 : false,
  });

  const { data: logs = [], isLoading: logsLoading } = useQuery<IntegrationLog[]>({
    queryKey: ["/api/tenant/integrations", "Zapier", "logs"],
    queryFn: async () => {
      const r = await fetch(`/api/tenant/integrations/${encodeURIComponent("Zapier")}/logs`, { credentials: "include" });
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    },
    enabled: open,
  });

  const connectMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/zapier/connect");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Zapier activated!", description: "Your webhook URL is ready to use in Zaps." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/zapier/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Zapier", "logs"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const rotateMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/zapier/rotate-token");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Token rotated", description: "Update the URL in all your Zaps." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/zapier/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Zapier", "logs"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const checkMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/zapier/check");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Webhook verified", description: "Endpoint is reachable and responding." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/zapier/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Zapier", "logs"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
    },
    onError: (e: any) => toast({ title: "Check failed", description: e.message, variant: "destructive" }),
  });

  const settingsMutation = useMutation({
    mutationFn: async (body: { mode?: string; outbound_url?: string }) => {
      const r = await apiRequest("PATCH", "/api/tenant/integrations/zapier/settings", body);
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Settings saved" });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/zapier/status"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/zapier/disconnect");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Disconnected", description: "Zapier webhook deactivated." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/zapier/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Zapier", "logs"] });
      onClose();
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const copyUrl = () => {
    if (status?.webhook_url) {
      navigator.clipboard.writeText(status.webhook_url);
      toast({ title: "Copied!", description: "Webhook URL copied to clipboard." });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SiZapier className="w-5 h-5 text-orange-500" />
            Zapier
          </DialogTitle>
        </DialogHeader>

        {statusLoading ? (
          <div className="space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : (
          <Tabs defaultValue="status">
            <TabsList className="grid grid-cols-3 w-full">
              <TabsTrigger value="status">{t("integrations.tabStatus")}</TabsTrigger>
              <TabsTrigger value="settings" disabled={!status?.connected}>{t("integrations.tabSettings")}</TabsTrigger>
              <TabsTrigger value="logs">{t("integrations.tabActivity")}</TabsTrigger>
            </TabsList>

            {/* ── Status tab ─────────────────────────────────────────── */}
            <TabsContent value="status" className="space-y-4 pt-2">
              {!status?.connected ? (
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5 p-3 rounded-lg bg-muted/40 border border-border/50 text-xs text-muted-foreground">
                    <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-orange-400" />
                    <div>
                      <p className="font-medium text-foreground mb-1">How Zapier works here</p>
                      <p>Click Activate to generate a unique webhook URL. Paste it as a <strong>Catch Hook</strong> trigger in any Zap — no extra Zapier app or credentials needed.</p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    className="w-full text-xs"
                    onClick={() => connectMutation.mutate()}
                    disabled={connectMutation.isPending}
                    data-testid="button-zapier-activate"
                  >
                    {connectMutation.isPending
                      ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />{t("integrations.activating")}</>
                      : <><SiZapier className="w-3.5 h-3.5 mr-1.5" />Activate Zapier Webhook</>}
                  </Button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-emerald-700">Active</p>
                      <p className="text-xs text-muted-foreground">
                        {status.zap_count > 0
                          ? `${status.zap_count} payload${status.zap_count > 1 ? "s" : ""} received`
                          : "No payloads received yet — paste the URL below into your Zap"}
                      </p>
                    </div>
                    <Badge variant="outline" className="text-[10px] capitalize">{status.mode}</Badge>
                  </div>

                  {/* Webhook URL copy box */}
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium">Your Webhook URL</p>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 bg-muted/40 border border-border/50 rounded-lg px-3 py-2 text-[11px] font-mono truncate text-muted-foreground">
                        {status.webhook_url ?? "—"}
                      </div>
                      <Button
                        size="icon"
                        variant="outline"
                        className="shrink-0 h-8 w-8"
                        onClick={copyUrl}
                        title="Copy URL"
                        data-testid="button-zapier-copy-url"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      Use this URL as a <strong>Catch Hook</strong> trigger in Zapier. Keep it private.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { label: "Activated",    value: timeAgo(status.connectedAt),    icon: CheckCircle2 },
                      { label: t("integrations.statLastVerified"),value: timeAgo(status.lastSyncAt),     icon: ShieldCheck  },
                      { label: "Last payload", value: timeAgo(status.last_payload_at),icon: Activity     },
                      { label: "Total payloads",value: String(status.zap_count),      icon: Zap          },
                    ].map(({ label, value, icon: Icon }) => (
                      <div key={label} className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs">
                        <Icon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        <div>
                          <p className="text-muted-foreground">{label}</p>
                          <p className="font-medium">{value}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {status?.lastError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/5 border border-red-500/15 text-xs text-red-600">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium mb-0.5">{t("integrations.lastError")}</p>
                    <p className="text-red-500/80">{status.lastError}</p>
                  </div>
                </div>
              )}

              {status?.connected && (
                <>
                  <Separator />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 text-xs"
                      onClick={() => checkMutation.mutate()}
                      disabled={checkMutation.isPending}
                      data-testid="button-zapier-check"
                    >
                      {checkMutation.isPending
                        ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />{t("integrations.checking")}</>
                        : <><ShieldCheck className="w-3.5 h-3.5 mr-1.5" />Verify Endpoint</>}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs"
                      onClick={() => rotateMutation.mutate()}
                      disabled={rotateMutation.isPending}
                      title="Rotate webhook token (invalidates old URL)"
                      data-testid="button-zapier-rotate"
                    >
                      {rotateMutation.isPending
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <RotateCcw className="w-3.5 h-3.5" />}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs text-red-500 hover:bg-red-500/10 hover:text-red-600"
                      onClick={() => disconnectMutation.mutate()}
                      disabled={disconnectMutation.isPending}
                      data-testid="button-zapier-disconnect"
                    >
                      {disconnectMutation.isPending
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <><Unplug className="w-3.5 h-3.5 mr-1" />{t("integrations.deactivate")}</>}
                    </Button>
                  </div>
                </>
              )}
            </TabsContent>

            {/* ── Settings tab ───────────────────────────────────────── */}
            <TabsContent value="settings" className="space-y-4 pt-2">
              <div>
                <p className="text-sm font-medium mb-1">Webhook Mode</p>
                <p className="text-xs text-muted-foreground mb-2">
                  Choose how Zapier and WhatsDash exchange data.
                </p>
                <Select
                  value={status?.mode ?? "receive"}
                  onValueChange={(v) => settingsMutation.mutate({ mode: v })}
                >
                  <SelectTrigger data-testid="select-zapier-mode">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="receive">Receive — Zapier sends data to WhatsDash</SelectItem>
                    <SelectItem value="send">Send — WhatsDash triggers Zapier automations</SelectItem>
                    <SelectItem value="both">Both — bidirectional automation</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <p className="text-sm font-medium">Outbound Webhook URL (optional)</p>
                <p className="text-xs text-muted-foreground">
                  For <strong>Send</strong> or <strong>Both</strong> modes — paste your Zapier Catch Hook URL here so WhatsDash can trigger your Zaps.
                </p>
                <div className="flex gap-2">
                  <Input
                    value={outboundInput !== "" ? outboundInput : (status?.outbound_url ?? "")}
                    onChange={(e) => setOutboundInput(e.target.value)}
                    placeholder="https://hooks.zapier.com/hooks/catch/…"
                    className="text-sm h-9 font-mono text-xs"
                    data-testid="input-zapier-outbound-url"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    className="shrink-0 text-xs"
                    onClick={() => {
                      settingsMutation.mutate({ outbound_url: outboundInput });
                      setOutboundInput("");
                    }}
                    disabled={!outboundInput || settingsMutation.isPending}
                    data-testid="button-zapier-save-outbound"
                  >
                    Save
                  </Button>
                </div>
              </div>

              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs text-muted-foreground">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                Your webhook URL is unique and private — treat it like a password.
              </div>
            </TabsContent>

            {/* ── Activity tab ────────────────────────────────────────── */}
            <TabsContent value="logs" className="pt-2">
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {logsLoading ? (
                  <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
                ) : logs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
                    <Activity className="w-8 h-8 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">{t("integrations.noActivityYet")}</p>
                  </div>
                ) : (
                  logs.map((log) => (
                    <div
                      key={log.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs ${
                        log.status === "error" ? "border-red-500/20 bg-red-500/5" : "border-border/40 bg-muted/20"
                      }`}
                      data-testid={`zapier-log-${log.id}`}
                    >
                      <div className={`w-2 h-2 rounded-full mt-1 shrink-0 ${log.status === "error" ? "bg-red-500" : "bg-emerald-500"}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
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
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── WooCommerce Dashboard Dialog ──────────────────────────────────────────────
function WooCommerceDashboard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState({ site_url: "", consumer_key: "", consumer_secret: "" });

  const { data: status, isLoading: statusLoading } = useQuery<WooCommerceStatus>({
    queryKey: ["/api/tenant/integrations/woocommerce/status"],
    queryFn: async () => {
      const r = await fetch("/api/tenant/integrations/woocommerce/status", { credentials: "include" });
      return r.json();
    },
    enabled: open,
    refetchInterval: open ? 15000 : false,
  });

  const { data: logs = [], isLoading: logsLoading } = useQuery<IntegrationLog[]>({
    queryKey: ["/api/tenant/integrations", "WooCommerce", "logs"],
    queryFn: async () => {
      const r = await fetch(`/api/tenant/integrations/${encodeURIComponent("WooCommerce")}/logs`, { credentials: "include" });
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    },
    enabled: open,
  });

  const connectMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/woocommerce/connect", {
        site_url:        form.site_url.trim(),
        consumer_key:    form.consumer_key.trim(),
        consumer_secret: form.consumer_secret.trim(),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({ error: "Connection failed" }));
        throw new Error(err.error ?? "Connection failed");
      }
      return r.json();
    },
    onSuccess: (data) => {
      toast({ title: "WooCommerce connected!", description: `Store "${data.info?.siteName}" linked.` });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/woocommerce/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "WooCommerce", "logs"] });
      setForm({ site_url: "", consumer_key: "", consumer_secret: "" });
    },
    onError: (e: any) => toast({ title: "Connection failed", description: e.message, variant: "destructive" }),
  });

  const checkMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/woocommerce/check");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "WooCommerce verified", description: "Store is reachable and active." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/woocommerce/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "WooCommerce", "logs"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
    },
    onError: (e: any) => toast({ title: "Check failed", description: e.message, variant: "destructive" }),
  });

  const settingsMutation = useMutation({
    mutationFn: async (body: { sync_scope: string }) => {
      const r = await apiRequest("PATCH", "/api/tenant/integrations/woocommerce/settings", body);
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Settings saved" });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/woocommerce/status"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/woocommerce/disconnect");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Disconnected", description: "WooCommerce store has been disconnected." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/woocommerce/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "WooCommerce", "logs"] });
      onClose();
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const canConnect = form.site_url.trim() && form.consumer_key.trim() && form.consumer_secret.trim();

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SiWoocommerce className="w-5 h-5 text-purple-500" />
            WooCommerce
          </DialogTitle>
        </DialogHeader>

        {statusLoading ? (
          <div className="space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : (
          <Tabs defaultValue="status">
            <TabsList className="grid grid-cols-3 w-full">
              <TabsTrigger value="status">{t("integrations.tabStatus")}</TabsTrigger>
              <TabsTrigger value="settings" disabled={!status?.connected}>{t("integrations.tabSettings")}</TabsTrigger>
              <TabsTrigger value="logs">{t("integrations.tabActivity")}</TabsTrigger>
            </TabsList>

            {/* ── Status tab ─────────────────────────────────────────── */}
            <TabsContent value="status" className="space-y-4 pt-2">
              {status?.connected ? (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-emerald-700">{t("integrations.sectionConnected")}</p>
                    {status.site_name && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {status.site_name}
                        {status.site_url && (
                          <span className="ml-1.5 font-mono text-[10px] opacity-60">
                            {(() => { try { return new URL(status.site_url).hostname; } catch { return status.site_url; } })()}
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                  {status.wc_version && (
                    <Badge variant="outline" className="text-[10px]">WC {status.wc_version}</Badge>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5 p-3 rounded-lg bg-muted/40 border border-border/50 text-xs text-muted-foreground">
                    <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-purple-400" />
                    <div>
                      <p className="font-medium text-foreground mb-1">How to connect</p>
                      <p>In your WordPress dashboard, go to <strong>WooCommerce → Settings → Advanced → REST API</strong> and create a new key with <strong>Read</strong> permission. Then paste the details below.</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <p className="text-xs font-medium">Store URL</p>
                      <Input
                        value={form.site_url}
                        onChange={(e) => setForm(f => ({ ...f, site_url: e.target.value }))}
                        placeholder="https://yourstore.com"
                        className="text-sm h-9"
                        data-testid="input-woo-site-url"
                      />
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium">Consumer Key</p>
                      <Input
                        value={form.consumer_key}
                        onChange={(e) => setForm(f => ({ ...f, consumer_key: e.target.value }))}
                        placeholder="ck_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                        className="text-sm h-9 font-mono"
                        data-testid="input-woo-consumer-key"
                      />
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium">Consumer Secret</p>
                      <Input
                        type="password"
                        value={form.consumer_secret}
                        onChange={(e) => setForm(f => ({ ...f, consumer_secret: e.target.value }))}
                        placeholder="cs_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                        className="text-sm h-9 font-mono"
                        data-testid="input-woo-consumer-secret"
                      />
                    </div>
                    <Button
                      size="sm"
                      className="w-full text-xs mt-1"
                      disabled={!canConnect || connectMutation.isPending}
                      onClick={() => connectMutation.mutate()}
                      data-testid="button-woo-connect"
                    >
                      {connectMutation.isPending
                        ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />{t("integrations.verifying")}</>
                        : <><SiWoocommerce className="w-3.5 h-3.5 mr-1.5" />Connect Store</>}
                    </Button>
                  </div>
                </div>
              )}

              {status?.lastError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/5 border border-red-500/15 text-xs text-red-600">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium mb-0.5">{t("integrations.lastError")}</p>
                    <p className="text-red-500/80">{status.lastError}</p>
                  </div>
                </div>
              )}

              {status?.connected && (
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: "Connected",   value: timeAgo(status.connectedAt),                  icon: CheckCircle2 },
                    { label: t("integrations.statLastVerified"), value: timeAgo(status.lastSyncAt),                 icon: ShieldCheck  },
                    { label: "WC version",  value: status.wc_version ?? "—",                     icon: Zap          },
                    { label: "WP version",  value: status.wp_version ?? "—",                     icon: Activity     },
                    { label: "Currency",    value: `${(status.currency ?? "—").toUpperCase()}${status.currency_symbol ? ` (${status.currency_symbol})` : ""}`, icon: CalendarDays },
                    { label: "Country",     value: (status.country ?? "—").toUpperCase(),         icon: Info         },
                  ].map(({ label, value, icon: Icon }) => (
                    <div key={label} className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs">
                      <Icon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      <div>
                        <p className="text-muted-foreground">{label}</p>
                        <p className="font-medium">{value}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {status?.connected && (
                <>
                  <Separator />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 text-xs"
                      onClick={() => checkMutation.mutate()}
                      disabled={checkMutation.isPending}
                      data-testid="button-woo-check"
                    >
                      {checkMutation.isPending
                        ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />{t("integrations.checking")}</>
                        : <><ShieldCheck className="w-3.5 h-3.5 mr-1.5" />Verify Store</>}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs text-red-500 hover:bg-red-500/10 hover:text-red-600"
                      onClick={() => disconnectMutation.mutate()}
                      disabled={disconnectMutation.isPending}
                      data-testid="button-woo-disconnect"
                    >
                      {disconnectMutation.isPending
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <><Unplug className="w-3.5 h-3.5 mr-1" />{t("integrations.disconnect")}</>}
                    </Button>
                  </div>
                </>
              )}
            </TabsContent>

            {/* ── Settings tab ───────────────────────────────────────── */}
            <TabsContent value="settings" className="space-y-4 pt-2">
              <div>
                <p className="text-sm font-medium mb-1">Sync Scope</p>
                <p className="text-xs text-muted-foreground mb-2">
                  Controls which data WhatsDash can read from your WooCommerce store.
                </p>
                <Select
                  value={status?.sync_scope ?? "products"}
                  onValueChange={(v) => settingsMutation.mutate({ sync_scope: v })}
                >
                  <SelectTrigger data-testid="select-woo-sync-scope">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="products">Products only</SelectItem>
                    <SelectItem value="orders">Products and orders</SelectItem>
                    <SelectItem value="full">Full — products, orders, customers</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {status?.site_url && (
                <div className="space-y-2 p-3 rounded-lg bg-muted/30 border border-border/40 text-xs">
                  <p className="font-medium text-foreground">Connected store</p>
                  {status.site_name && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Site name</span>
                      <span className="font-medium">{status.site_name}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">URL</span>
                    <span className="font-mono text-[10px]">{status.site_url}</span>
                  </div>
                  {status.wc_version && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">WooCommerce</span>
                      <span className="font-medium">{status.wc_version}</span>
                    </div>
                  )}
                  {status.wp_version && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">WordPress</span>
                      <span className="font-medium">{status.wp_version}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs text-muted-foreground">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                Your consumer key and secret are encrypted at rest — they are never returned to the browser after saving.
              </div>
            </TabsContent>

            {/* ── Activity tab ────────────────────────────────────────── */}
            <TabsContent value="logs" className="pt-2">
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {logsLoading ? (
                  <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
                ) : logs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
                    <Activity className="w-8 h-8 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">{t("integrations.noActivityYet")}</p>
                  </div>
                ) : (
                  logs.map((log) => (
                    <div
                      key={log.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs ${
                        log.status === "error" ? "border-red-500/20 bg-red-500/5" : "border-border/40 bg-muted/20"
                      }`}
                      data-testid={`woo-log-${log.id}`}
                    >
                      <div className={`w-2 h-2 rounded-full mt-1 shrink-0 ${log.status === "error" ? "bg-red-500" : "bg-emerald-500"}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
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
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Shopify Dashboard Dialog ──────────────────────────────────────────────────
function ShopifyDashboard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [shopInput, setShopInput] = useState("");

  const { data: status, isLoading: statusLoading } = useQuery<ShopifyStatus>({
    queryKey: ["/api/tenant/integrations/shopify/status"],
    queryFn: async () => {
      const r = await fetch("/api/tenant/integrations/shopify/status", { credentials: "include" });
      return r.json();
    },
    enabled: open,
    refetchInterval: open ? 15000 : false,
  });

  const { data: logs = [], isLoading: logsLoading } = useQuery<IntegrationLog[]>({
    queryKey: ["/api/tenant/integrations", "Shopify", "logs"],
    queryFn: async () => {
      const r = await fetch(`/api/tenant/integrations/${encodeURIComponent("Shopify")}/logs`, { credentials: "include" });
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    },
    enabled: open,
  });

  const checkMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/shopify/check");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Shopify verified", description: "Store is reachable and active." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/shopify/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Shopify", "logs"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
    },
    onError: (e: any) => toast({ title: "Check failed", description: e.message, variant: "destructive" }),
  });

  const settingsMutation = useMutation({
    mutationFn: async (body: { sync_mode: string }) => {
      const r = await apiRequest("PATCH", "/api/tenant/integrations/shopify/settings", body);
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Settings saved" });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/shopify/status"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/shopify/disconnect");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Disconnected", description: "Shopify store has been disconnected." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/shopify/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Shopify", "logs"] });
      setShopInput("");
      onClose();
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const connectHref = shopInput.trim()
    ? `/api/tenant/integrations/shopify/oauth/start?shop=${encodeURIComponent(shopInput.trim())}`
    : "#";

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SiShopify className="w-5 h-5 text-green-500" />
            Shopify
          </DialogTitle>
        </DialogHeader>

        {statusLoading ? (
          <div className="space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : !status?.configured ? (
          <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center">
              <SiShopify className="w-6 h-6 text-muted-foreground/50" />
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-sm">Shopify integration is not configured</p>
              <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">
                This integration is not enabled on this platform. Contact support to get access.
              </p>
            </div>
          </div>
        ) : (
          <Tabs defaultValue="status">
            <TabsList className="grid grid-cols-3 w-full">
              <TabsTrigger value="status">{t("integrations.tabStatus")}</TabsTrigger>
              <TabsTrigger value="settings" disabled={!status.connected}>{t("integrations.tabSettings")}</TabsTrigger>
              <TabsTrigger value="logs">{t("integrations.tabActivity")}</TabsTrigger>
            </TabsList>

            {/* ── Status tab ─────────────────────────────────────────── */}
            <TabsContent value="status" className="space-y-4 pt-2">
              {status.connected ? (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-emerald-700">{t("integrations.sectionConnected")}</p>
                    {status.shop_name && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {status.shop_name}
                        {status.shop_domain && <span className="ml-1.5 font-mono text-[10px] opacity-60">{status.shop_domain}</span>}
                      </p>
                    )}
                  </div>
                  {status.plan_name && (
                    <Badge variant="outline" className="text-[10px] capitalize">{status.plan_name}</Badge>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/40 border border-border/50">
                    <Unplug className="w-5 h-5 text-muted-foreground shrink-0" />
                    <p className="text-sm text-muted-foreground">Enter your Shopify store domain to connect.</p>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">Your Shopify store domain</p>
                    <div className="flex gap-2">
                      <Input
                        value={shopInput}
                        onChange={(e) => setShopInput(e.target.value)}
                        placeholder="mystore.myshopify.com"
                        className="text-sm h-9"
                        data-testid="input-shopify-domain"
                      />
                      <Button
                        size="sm"
                        className="shrink-0 text-xs"
                        disabled={!shopInput.trim()}
                        asChild
                        data-testid="button-shopify-connect"
                      >
                        <a href={connectHref}>
                          <SiShopify className="w-3.5 h-3.5 mr-1.5" />
                          Connect
                        </a>
                      </Button>
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      Example: <span className="font-mono">mystore.myshopify.com</span>
                    </p>
                  </div>
                </div>
              )}

              {status.lastError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/5 border border-red-500/15 text-xs text-red-600">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium mb-0.5">{t("integrations.lastError")}</p>
                    <p className="text-red-500/80">{status.lastError}</p>
                  </div>
                </div>
              )}

              {status.connected && (
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: "Connected",    value: timeAgo(status.connectedAt),                              icon: CheckCircle2 },
                    { label: t("integrations.statLastVerified"),value: timeAgo(status.lastSyncAt),                               icon: ShieldCheck  },
                    { label: "Plan",         value: status.plan_name ?? "—",                                  icon: Zap          },
                    { label: "Currency",     value: (status.currency ?? "—").toUpperCase(),                   icon: Activity     },
                    { label: "Country",      value: (status.country_code ?? "—").toUpperCase(),               icon: CalendarDays },
                    { label: "Timezone",     value: status.timezone ?? "—",                                   icon: Info         },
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

              {status.connected && (
                <>
                  <Separator />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 text-xs"
                      onClick={() => checkMutation.mutate()}
                      disabled={checkMutation.isPending}
                      data-testid="button-shopify-check"
                    >
                      {checkMutation.isPending
                        ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />{t("integrations.checking")}</>
                        : <><ShieldCheck className="w-3.5 h-3.5 mr-1.5" />Verify Store</>}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs text-red-500 hover:bg-red-500/10 hover:text-red-600"
                      onClick={() => disconnectMutation.mutate()}
                      disabled={disconnectMutation.isPending}
                      data-testid="button-shopify-disconnect"
                    >
                      {disconnectMutation.isPending
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <><Unplug className="w-3.5 h-3.5 mr-1" />{t("integrations.disconnect")}</>}
                    </Button>
                  </div>
                </>
              )}
            </TabsContent>

            {/* ── Settings tab ───────────────────────────────────────── */}
            <TabsContent value="settings" className="space-y-4 pt-2">
              <div>
                <p className="text-sm font-medium mb-1">Sync Mode</p>
                <p className="text-xs text-muted-foreground mb-2">
                  Controls which Shopify data WhatsDash is allowed to access from your store.
                </p>
                <Select
                  value={status?.sync_mode ?? "read"}
                  onValueChange={(v) => settingsMutation.mutate({ sync_mode: v })}
                >
                  <SelectTrigger data-testid="select-shopify-sync-mode">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="read">Read only — store info and products</SelectItem>
                    <SelectItem value="orders">Orders — products and order data</SelectItem>
                    <SelectItem value="full">Full — products, orders, customers</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {status?.shop_domain && (
                <div className="space-y-2 p-3 rounded-lg bg-muted/30 border border-border/40 text-xs">
                  <p className="font-medium text-foreground">Connected store</p>
                  {status.shop_name && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Store name</span>
                      <span className="font-medium">{status.shop_name}</span>
                    </div>
                  )}
                  {status.shop_email && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Owner email</span>
                      <span className="font-medium">{status.shop_email}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Domain</span>
                    <span className="font-mono text-[10px]">{status.shop_domain}</span>
                  </div>
                  {status.plan_name && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Shopify plan</span>
                      <span className="font-medium capitalize">{status.plan_name}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs text-muted-foreground">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                Connected via Shopify OAuth — your access token is encrypted and never shown in plaintext.
              </div>
            </TabsContent>

            {/* ── Activity tab ────────────────────────────────────────── */}
            <TabsContent value="logs" className="pt-2">
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {logsLoading ? (
                  <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
                ) : logs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
                    <Activity className="w-8 h-8 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">{t("integrations.noActivityYet")}</p>
                  </div>
                ) : (
                  logs.map((log) => (
                    <div
                      key={log.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs ${
                        log.status === "error" ? "border-red-500/20 bg-red-500/5" : "border-border/40 bg-muted/20"
                      }`}
                      data-testid={`shopify-log-${log.id}`}
                    >
                      <div className={`w-2 h-2 rounded-full mt-1 shrink-0 ${log.status === "error" ? "bg-red-500" : "bg-emerald-500"}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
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
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Stripe Dashboard Dialog ───────────────────────────────────────────────────
function StripeDashboard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: status, isLoading: statusLoading } = useQuery<StripeStatus>({
    queryKey: ["/api/tenant/integrations/stripe/status"],
    queryFn: async () => {
      const r = await fetch("/api/tenant/integrations/stripe/status", { credentials: "include" });
      return r.json();
    },
    enabled: open,
    refetchInterval: open ? 15000 : false,
  });

  const { data: logs = [], isLoading: logsLoading } = useQuery<IntegrationLog[]>({
    queryKey: ["/api/tenant/integrations", "Stripe", "logs"],
    queryFn: async () => {
      const r = await fetch(`/api/tenant/integrations/${encodeURIComponent("Stripe")}/logs`, { credentials: "include" });
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    },
    enabled: open,
  });

  const checkMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/stripe/check");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Stripe verified", description: "Account is reachable and active." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/stripe/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Stripe", "logs"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
    },
    onError: (e: any) => toast({ title: "Check failed", description: e.message, variant: "destructive" }),
  });

  const settingsMutation = useMutation({
    mutationFn: async (body: { payment_mode: string }) => {
      const r = await apiRequest("PATCH", "/api/tenant/integrations/stripe/settings", body);
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Settings saved" });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/stripe/status"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/stripe/disconnect");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Disconnected", description: "Stripe account has been disconnected." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/stripe/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Stripe", "logs"] });
      onClose();
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const connectUrl = "/api/tenant/integrations/stripe/oauth/start";

  const healthOk = status?.connected
    && status.charges_enabled
    && status.payouts_enabled;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SiStripe className="w-5 h-5 text-violet-400" />
            Stripe
          </DialogTitle>
        </DialogHeader>

        {statusLoading ? (
          <div className="space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : !status?.configured ? (
          <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center">
              <SiStripe className="w-6 h-6 text-muted-foreground/50" />
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-sm">Stripe Connect is not configured</p>
              <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">
                Stripe Connect has not been enabled on this platform. Contact support to get access.
              </p>
            </div>
          </div>
        ) : (
          <Tabs defaultValue="status">
            <TabsList className="grid grid-cols-3 w-full">
              <TabsTrigger value="status">{t("integrations.tabStatus")}</TabsTrigger>
              <TabsTrigger value="settings" disabled={!status.connected}>{t("integrations.tabSettings")}</TabsTrigger>
              <TabsTrigger value="logs">{t("integrations.tabActivity")}</TabsTrigger>
            </TabsList>

            {/* ── Status tab ─────────────────────────────────────────── */}
            <TabsContent value="status" className="space-y-4 pt-2">
              {status.connected ? (
                <div className={`flex items-center gap-3 p-3 rounded-lg border ${
                  healthOk
                    ? "bg-emerald-500/10 border-emerald-500/25"
                    : "bg-amber-500/10 border-amber-500/25"
                }`}>
                  <CheckCircle2 className={`w-5 h-5 shrink-0 ${healthOk ? "text-emerald-500" : "text-amber-500"}`} />
                  <div className="flex-1">
                    <p className={`text-sm font-medium ${healthOk ? "text-emerald-700" : "text-amber-700"}`}>
                      {healthOk ? "Connected & Healthy" : "Connected — action may be needed"}
                    </p>
                    {status.business_name && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {status.business_name}
                        {status.account_email && ` · ${status.account_email}`}
                      </p>
                    )}
                  </div>
                  <Badge className={`text-[10px] ${
                    status.livemode
                      ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                      : "bg-amber-500/10 text-amber-600 border-amber-500/20"
                  }`}>
                    {status.livemode ? "Live" : "Test"}
                  </Badge>
                </div>
              ) : (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/40 border border-border/50">
                  <Unplug className="w-5 h-5 text-muted-foreground shrink-0" />
                  <p className="text-sm text-muted-foreground">Not connected — click Connect to link your Stripe account.</p>
                </div>
              )}

              {status.lastError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/5 border border-red-500/15 text-xs text-red-600">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium mb-0.5">{t("integrations.lastError")}</p>
                    <p className="text-red-500/80">{status.lastError}</p>
                  </div>
                </div>
              )}

              {status.connected && (
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: "Connected",      value: timeAgo(status.connectedAt),                                    icon: CheckCircle2 },
                    { label: t("integrations.statLastVerified"),  value: timeAgo(status.lastSyncAt),                                     icon: ShieldCheck  },
                    { label: "Charges",        value: status.charges_enabled ? "Enabled" : "Disabled",                icon: Zap,         ok: status.charges_enabled },
                    { label: "Payouts",        value: status.payouts_enabled ? "Enabled" : "Disabled",                icon: Activity,    ok: status.payouts_enabled },
                    { label: "Currency",       value: (status.default_currency ?? "—").toUpperCase(),                 icon: CalendarDays },
                    { label: "Account ID",     value: status.stripe_user_id ?? "—",                                   icon: Info         },
                  ].map(({ label, value, icon: Icon, ok }) => (
                    <div key={label} className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs">
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${
                        ok === undefined ? "text-muted-foreground"
                        : ok             ? "text-emerald-500"
                        :                  "text-amber-500"
                      }`} />
                      <div>
                        <p className="text-muted-foreground">{label}</p>
                        <p className="font-medium truncate max-w-[120px]">{value}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <Separator />

              <div className="flex flex-wrap gap-2">
                {status.connected ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 text-xs"
                      onClick={() => checkMutation.mutate()}
                      disabled={checkMutation.isPending}
                      data-testid="button-stripe-check"
                    >
                      {checkMutation.isPending
                        ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />{t("integrations.checking")}</>
                        : <><ShieldCheck className="w-3.5 h-3.5 mr-1.5" />Verify Account</>}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs text-red-500 hover:bg-red-500/10 hover:text-red-600"
                      onClick={() => disconnectMutation.mutate()}
                      disabled={disconnectMutation.isPending}
                      data-testid="button-stripe-disconnect"
                    >
                      {disconnectMutation.isPending
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <><Unplug className="w-3.5 h-3.5 mr-1" />{t("integrations.disconnect")}</>}
                    </Button>
                  </>
                ) : (
                  <Button size="sm" className="flex-1 text-xs" asChild data-testid="button-stripe-connect">
                    <a href={connectUrl}>
                      <SiStripe className="w-3.5 h-3.5 mr-1.5" />
                      Connect with Stripe
                    </a>
                  </Button>
                )}
              </div>
            </TabsContent>

            {/* ── Settings tab ───────────────────────────────────────── */}
            <TabsContent value="settings" className="space-y-4 pt-2">
              <div>
                <p className="text-sm font-medium mb-1">Payment Mode</p>
                <p className="text-xs text-muted-foreground mb-2">
                  Indicates whether this Stripe account operates in live or test mode. This is set automatically when you connect.
                </p>
                <Select
                  value={status?.payment_mode ?? "test"}
                  onValueChange={(v) => settingsMutation.mutate({ payment_mode: v })}
                >
                  <SelectTrigger data-testid="select-stripe-mode">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="live">Live — real payments accepted</SelectItem>
                    <SelectItem value="test">Test — Stripe test mode</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {status?.stripe_user_id && (
                <div className="space-y-2 p-3 rounded-lg bg-muted/30 border border-border/40 text-xs">
                  <p className="font-medium text-foreground">Connected account</p>
                  {status.business_name && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Business name</span>
                      <span className="font-medium">{status.business_name}</span>
                    </div>
                  )}
                  {status.account_email && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Account email</span>
                      <span className="font-medium">{status.account_email}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Account ID</span>
                    <span className="font-mono text-[10px]">{status.stripe_user_id}</span>
                  </div>
                  {status.country && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Country</span>
                      <span className="font-medium uppercase">{status.country}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs text-muted-foreground">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                Connected via Stripe Connect OAuth — your credentials are never stored in plaintext.
              </div>
            </TabsContent>

            {/* ── Activity tab ────────────────────────────────────────── */}
            <TabsContent value="logs" className="pt-2">
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {logsLoading ? (
                  <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
                ) : logs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
                    <Activity className="w-8 h-8 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">{t("integrations.noActivityYet")}</p>
                  </div>
                ) : (
                  logs.map((log) => (
                    <div
                      key={log.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs ${
                        log.status === "error" ? "border-red-500/20 bg-red-500/5" : "border-border/40 bg-muted/20"
                      }`}
                      data-testid={`stripe-log-${log.id}`}
                    >
                      <div className={`w-2 h-2 rounded-full mt-1 shrink-0 ${log.status === "error" ? "bg-red-500" : "bg-emerald-500"}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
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
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Slack Dashboard Dialog ────────────────────────────────────────────────────
function SlackDashboard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: status, isLoading: statusLoading } = useQuery<SlackStatus>({
    queryKey: ["/api/tenant/integrations/slack/status"],
    queryFn: async () => {
      const r = await fetch("/api/tenant/integrations/slack/status", { credentials: "include" });
      return r.json();
    },
    enabled: open,
    refetchInterval: open ? 15000 : false,
  });

  const { data: channels = [], isLoading: channelsLoading } = useQuery<SlackChannel[]>({
    queryKey: ["/api/tenant/integrations/slack/channels"],
    queryFn: async () => {
      const r = await fetch("/api/tenant/integrations/slack/channels", { credentials: "include" });
      return r.json();
    },
    enabled: open && (status?.connected ?? false),
  });

  const { data: logs = [], isLoading: logsLoading } = useQuery<IntegrationLog[]>({
    queryKey: ["/api/tenant/integrations", "Slack", "logs"],
    queryFn: async () => {
      const r = await fetch(`/api/tenant/integrations/${encodeURIComponent("Slack")}/logs`, { credentials: "include" });
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    },
    enabled: open,
  });

  const checkMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/slack/check");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Connection verified", description: "Slack workspace is reachable." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/slack/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Slack", "logs"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
    },
    onError: (e: any) => toast({ title: "Check failed", description: e.message, variant: "destructive" }),
  });

  const settingsMutation = useMutation({
    mutationFn: async (body: {
      selected_channel_id: string;
      selected_channel_name?: string;
      notification_mode?: string;
    }) => {
      const r = await apiRequest("PATCH", "/api/tenant/integrations/slack/settings", body);
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Settings saved" });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/slack/status"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/tenant/integrations/slack/disconnect");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Disconnected", description: "Slack has been disconnected." });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/slack/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations/status"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/integrations", "Slack", "logs"] });
      onClose();
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const connectUrl = "/api/tenant/integrations/slack/oauth/start";

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SiSlack className="w-5 h-5 text-pink-400" />
            Slack
          </DialogTitle>
        </DialogHeader>

        {statusLoading ? (
          <div className="space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : !status?.configured ? (
          <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center">
              <SiSlack className="w-6 h-6 text-muted-foreground/50" />
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-sm">Slack is not available yet</p>
              <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">
                This integration is not enabled on your plan or platform. Contact support if you need access.
              </p>
            </div>
          </div>
        ) : (
          <Tabs defaultValue="status">
            <TabsList className="grid grid-cols-3 w-full">
              <TabsTrigger value="status">{t("integrations.tabStatus")}</TabsTrigger>
              <TabsTrigger value="settings" disabled={!status.connected}>{t("integrations.tabSettings")}</TabsTrigger>
              <TabsTrigger value="logs">{t("integrations.tabActivity")}</TabsTrigger>
            </TabsList>

            {/* ── Status tab ─────────────────────────────────────────── */}
            <TabsContent value="status" className="space-y-4 pt-2">
              {status.connected ? (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-emerald-700">{t("integrations.sectionConnected")}</p>
                    {status.team_name && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Workspace: <span className="font-medium">{status.team_name}</span>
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
                  <p className="text-sm text-muted-foreground">Not connected — click Connect to link your Slack workspace.</p>
                </div>
              )}

              {status.lastError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/5 border border-red-500/15 text-xs text-red-600">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium mb-0.5">{t("integrations.lastError")}</p>
                    <p className="text-red-500/80">{status.lastError}</p>
                  </div>
                </div>
              )}

              {status.connected && (
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: "Connected",    value: timeAgo(status.connectedAt),                             icon: CheckCircle2 },
                    { label: t("integrations.statLastVerified"),value: timeAgo(status.lastSyncAt),                              icon: ShieldCheck  },
                    { label: "Workspace",    value: status.team_name ?? "—",                                 icon: SiSlack as any },
                    { label: "Channel",      value: status.selected_channel_name ? `#${status.selected_channel_name}` : "Not set", icon: Activity },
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

              <Separator />

              <div className="flex flex-wrap gap-2">
                {status.connected ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 text-xs"
                      onClick={() => checkMutation.mutate()}
                      disabled={checkMutation.isPending}
                      data-testid="button-slack-check"
                    >
                      {checkMutation.isPending
                        ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />{t("integrations.checking")}</>
                        : <><ShieldCheck className="w-3.5 h-3.5 mr-1.5" />{t("integrations.verifyConnection")}</>}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs text-red-500 hover:bg-red-500/10 hover:text-red-600"
                      onClick={() => disconnectMutation.mutate()}
                      disabled={disconnectMutation.isPending}
                      data-testid="button-slack-disconnect"
                    >
                      {disconnectMutation.isPending
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <><Unplug className="w-3.5 h-3.5 mr-1" />{t("integrations.disconnect")}</>}
                    </Button>
                  </>
                ) : (
                  <Button size="sm" className="flex-1 text-xs" asChild data-testid="button-slack-connect">
                    <a href={connectUrl}>
                      <SiSlack className="w-3.5 h-3.5 mr-1.5" />
                      Connect with Slack
                    </a>
                  </Button>
                )}
              </div>
            </TabsContent>

            {/* ── Settings tab ───────────────────────────────────────── */}
            <TabsContent value="settings" className="space-y-4 pt-2">
              <div>
                <p className="text-sm font-medium mb-1">Default Channel</p>
                <p className="text-xs text-muted-foreground mb-2">
                  Notifications and alerts will be posted to this channel.
                </p>
                {channelsLoading ? (
                  <Skeleton className="h-9 w-full" />
                ) : (
                  <Select
                    value={status?.selected_channel_id ?? ""}
                    onValueChange={(id) => {
                      const ch = channels.find((c) => c.id === id);
                      settingsMutation.mutate({
                        selected_channel_id: id,
                        selected_channel_name: ch?.name ?? id,
                      });
                    }}
                  >
                    <SelectTrigger data-testid="select-slack-channel">
                      <SelectValue placeholder="Choose a channel…" />
                    </SelectTrigger>
                    <SelectContent>
                      {channels.map((c) => (
                        <SelectItem key={c.id} value={c.id} data-testid={`option-channel-${c.id}`}>
                          #{c.name}{c.isPrivate ? " 🔒" : ""}{c.memberCount > 0 ? ` · ${c.memberCount}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <div>
                <p className="text-sm font-medium mb-1">Notification Mode</p>
                <p className="text-xs text-muted-foreground mb-2">
                  Controls what WhatsDash sends to your Slack channel.
                </p>
                <Select
                  value={status?.notification_mode ?? "alerts"}
                  onValueChange={(mode) => {
                    if (!status?.selected_channel_id) return;
                    settingsMutation.mutate({
                      selected_channel_id: status.selected_channel_id,
                      selected_channel_name: status.selected_channel_name ?? undefined,
                      notification_mode: mode,
                    });
                  }}
                >
                  <SelectTrigger data-testid="select-slack-mode">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="alerts">Alerts only — critical events</SelectItem>
                    <SelectItem value="all">All — all SaaS activity</SelectItem>
                    <SelectItem value="off">Off — paused</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/40 text-xs text-muted-foreground">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                Bot token scope: <span className="font-medium text-foreground ml-1">read-only + post</span>
                <span className="ml-auto">Messages are one-way from WhatsDash to Slack</span>
              </div>
            </TabsContent>

            {/* ── Activity tab ────────────────────────────────────────── */}
            <TabsContent value="logs" className="pt-2">
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {logsLoading ? (
                  <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
                ) : logs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
                    <Activity className="w-8 h-8 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">{t("integrations.noActivityYet")}</p>
                  </div>
                ) : (
                  logs.map((log) => (
                    <div
                      key={log.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs ${
                        log.status === "error" ? "border-red-500/20 bg-red-500/5" : "border-border/40 bg-muted/20"
                      }`}
                      data-testid={`slack-log-${log.id}`}
                    >
                      <div className={`w-2 h-2 rounded-full mt-1 shrink-0 ${log.status === "error" ? "bg-red-500" : "bg-emerald-500"}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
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
      const data = await res.json();
      return Array.isArray(data) ? data : [];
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
  const isRealProvider = ["Google Calendar", "Google Sheets", "Slack", "Stripe", "Shopify", "WooCommerce", "Zapier", "Infomaniak", "HubSpot", "WordPress"].includes(status.name);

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
            isRealProvider && onConfigure ? (
              <Button
                variant="outline"
                size="sm"
                className="flex-1 text-xs border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/10"
                onClick={onConfigure}
                data-testid={`button-configure-${status.name.toLowerCase().replace(/\s+/g, "-")}`}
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
          ) : isRealProvider && onConfigure ? (
            <Button
              variant="default"
              size="sm"
              className="flex-1 text-xs"
              onClick={onConfigure}
              data-testid={`button-open-${status.name.toLowerCase().replace(/\s+/g, "-")}`}
            >
              <Icon className={`w-3.5 h-3.5 mr-1.5 ${color}`} />Connect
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
  const { t } = useTranslation();
  const [logTarget, setLogTarget]     = useState<IntegrationStatus | null>(null);
  const [gcalOpen, setGcalOpen]       = useState(false);
  const [gsheetsOpen, setGsheetsOpen] = useState(false);
  const [slackOpen, setSlackOpen]     = useState(false);
  const [stripeOpen, setStripeOpen]   = useState(false);
  const [shopifyOpen, setShopifyOpen] = useState(false);
  const [wooOpen, setWooOpen]         = useState(false);
  const [zapierOpen, setZapierOpen]     = useState(false);
  const [infoOpen, setInfoOpen]         = useState(false);
  const [hubspotOpen, setHubspotOpen]   = useState(false);
  const [wpOpen, setWpOpen]             = useState(false);
  const [location, setLocation]       = useLocation();
  const { toast } = useToast();

  // Handle OAuth redirect result in query params
  useEffect(() => {
    const url = new URL(window.location.href);
    const gcal    = url.searchParams.get("gcal");
    const gsheets = url.searchParams.get("gsheets");
    const slack   = url.searchParams.get("slack");
    const msg     = url.searchParams.get("msg");

    if (gcal === "connected") {
      toast({ title: "Google Calendar connected!", description: "Your calendar is now linked to WhatsDash." });
      setGcalOpen(true);
    } else if (gcal === "error") {
      toast({ title: "Google Calendar error", description: msg ?? "Connection failed.", variant: "destructive" });
    } else if (gcal === "misconfigured") {
      setGcalOpen(true);
    }

    if (gsheets === "connected") {
      toast({ title: "Google Sheets connected!", description: "Your Google account is now linked to WhatsDash." });
      setGsheetsOpen(true);
    } else if (gsheets === "error") {
      toast({ title: "Google Sheets error", description: msg ?? "Connection failed.", variant: "destructive" });
    } else if (gsheets === "misconfigured") {
      setGsheetsOpen(true);
    }

    if (slack === "connected") {
      toast({ title: "Slack connected!", description: "Your Slack workspace is now linked to WhatsDash." });
      setSlackOpen(true);
    } else if (slack === "error") {
      toast({ title: "Slack error", description: msg ?? "Connection failed.", variant: "destructive" });
    } else if (slack === "misconfigured") {
      setSlackOpen(true);
    }

    const stripe = url.searchParams.get("stripe");
    if (stripe === "connected") {
      toast({ title: "Stripe connected!", description: "Your Stripe account is now linked to WhatsDash." });
      setStripeOpen(true);
    } else if (stripe === "error") {
      toast({ title: "Stripe error", description: msg ?? "Connection failed.", variant: "destructive" });
    } else if (stripe === "misconfigured") {
      setStripeOpen(true);
    }

    const shopify = url.searchParams.get("shopify");
    if (shopify === "connected") {
      toast({ title: "Shopify connected!", description: "Your Shopify store is now linked to WhatsDash." });
      setShopifyOpen(true);
    } else if (shopify === "error") {
      toast({ title: "Shopify error", description: msg ?? "Connection failed.", variant: "destructive" });
    } else if (shopify === "misconfigured") {
      setShopifyOpen(true);
    }

    const hubspot = url.searchParams.get("hubspot");
    if (hubspot === "connected") {
      toast({ title: "HubSpot connected!", description: "Your HubSpot portal is now linked to WhatsDash." });
      setHubspotOpen(true);
    } else if (hubspot === "error") {
      toast({ title: "HubSpot error", description: msg ?? "Connection failed.", variant: "destructive" });
      setHubspotOpen(true);
    } else if (hubspot === "misconfigured") {
      setHubspotOpen(true);
    }

    if (gcal || gsheets || slack || stripe || shopify || hubspot) {
      url.searchParams.delete("gcal");
      url.searchParams.delete("gsheets");
      url.searchParams.delete("slack");
      url.searchParams.delete("stripe");
      url.searchParams.delete("shopify");
      url.searchParams.delete("hubspot");
      url.searchParams.delete("msg");
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  const { data: statusData, isLoading, isError } = useQuery<IntegrationStatusResponse>({
    queryKey: ["/api/tenant/integrations/status"],
  });

  // Static fallback — used when the API call fails so the catalog is ALWAYS visible.
  // Shape mirrors IntegrationStatus; all shown as "available" (not connected).
  const FALLBACK_INTEGRATIONS: IntegrationStatus[] = [
    "Google Calendar", "Google Sheets", "Slack", "Stripe", "Shopify",
    "WooCommerce", "HubSpot", "WordPress", "Zapier", "Infomaniak",
  ].map((name) => ({
    name, label: name, available: true, connected: false,
    connectedAt: null, lastSyncAt: null, lastError: null, errorCount: 0,
  }));

  // Use API data when available; fall back to static list on error (never show blank catalog).
  const integrations: IntegrationStatus[] =
    isLoading           ? [] :
    statusData?.integrations?.length ? statusData.integrations :
    FALLBACK_INTEGRATIONS;

  const connected    = integrations.filter((i) => i.connected);
  const available    = integrations.filter((i) => !i.connected && i.available);
  const comingSoon   = integrations.filter((i) => !i.connected && !i.available);

  return (
    <div className="p-6 space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t("integrations.title")}</h1>
        <p className="text-muted-foreground text-sm mt-1">{t("integrations.subtitle")}</p>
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
            { label: t("integrations.sectionConnected"),   value: connected.length,  icon: CheckCircle2, color: "text-emerald-500" },
            { label: t("integrations.sectionAvailable"),   value: available.length,  icon: Zap,          color: "text-primary"     },
            { label: t("integrations.sectionComingSoon"),  value: comingSoon.length, icon: Clock,        color: "text-muted-foreground" },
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
            <h2 className="text-sm font-semibold">{t("integrations.sectionConnected")}</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {connected.map((s) => (
              <IntegrationCard
                key={s.name}
                status={s}
                onViewLogs={() => setLogTarget(s)}
                onConfigure={
                  s.name === "Google Calendar" ? () => setGcalOpen(true)
                  : s.name === "Google Sheets"  ? () => setGsheetsOpen(true)
                  : s.name === "Slack"          ? () => setSlackOpen(true)
                  : s.name === "Stripe"         ? () => setStripeOpen(true)
                  : s.name === "Shopify"        ? () => setShopifyOpen(true)
                  : s.name === "WooCommerce"   ? () => setWooOpen(true)
                  : s.name === "Zapier"        ? () => setZapierOpen(true)
                  : s.name === "Infomaniak"    ? () => setInfoOpen(true)
                  : s.name === "HubSpot"       ? () => setHubspotOpen(true)
                  : s.name === "WordPress"     ? () => setWpOpen(true)
                  : undefined
                }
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
            <h2 className="text-sm font-semibold">{t("integrations.sectionAvailable")}</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {available.map((s) => (
              <IntegrationCard
                key={s.name}
                status={s}
                onViewLogs={() => setLogTarget(s)}
                onConfigure={
                  s.name === "Google Calendar" ? () => setGcalOpen(true)
                  : s.name === "Google Sheets"  ? () => setGsheetsOpen(true)
                  : s.name === "Slack"          ? () => setSlackOpen(true)
                  : s.name === "Stripe"         ? () => setStripeOpen(true)
                  : s.name === "Shopify"        ? () => setShopifyOpen(true)
                  : s.name === "WooCommerce"   ? () => setWooOpen(true)
                  : s.name === "Zapier"        ? () => setZapierOpen(true)
                  : s.name === "Infomaniak"    ? () => setInfoOpen(true)
                  : s.name === "HubSpot"       ? () => setHubspotOpen(true)
                  : s.name === "WordPress"     ? () => setWpOpen(true)
                  : undefined
                }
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
            <h2 className="text-sm font-semibold text-muted-foreground">{t("integrations.sectionComingSoon")}</h2>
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

      {/* Google Sheets Dashboard */}
      <GoogleSheetsDashboard open={gsheetsOpen} onClose={() => setGsheetsOpen(false)} />

      {/* Stripe Dashboard */}
      <StripeDashboard  open={stripeOpen}  onClose={() => setStripeOpen(false)}  />
      <ShopifyDashboard    open={shopifyOpen} onClose={() => setShopifyOpen(false)} />
      <WooCommerceDashboard  open={wooOpen}      onClose={() => setWooOpen(false)} />
      <ZapierDashboard       open={zapierOpen}  onClose={() => setZapierOpen(false)} />
      <InfomaniakDashboard   open={infoOpen}    onClose={() => setInfoOpen(false)} />
      <HubSpotDashboard      open={hubspotOpen} onClose={() => setHubspotOpen(false)} />
      <WordPressDashboard    open={wpOpen}      onClose={() => setWpOpen(false)} />

      {/* Slack Dashboard */}
      <SlackDashboard open={slackOpen} onClose={() => setSlackOpen(false)} />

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
