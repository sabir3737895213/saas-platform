import { useState, useRef, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from "recharts";
import {
  Mail, Upload, Plus, Send, Trash2, BarChart2, Users, FileText, Link as LinkIcon,
  Calendar, CheckCircle, XCircle, Clock, AlertTriangle, FlaskConical,
  TrendingUp, Inbox, Image as ImageIcon,
} from "lucide-react";
import type { Tenant } from "@shared/schema";

// ── Types ──────────────────────────────────────────────────────────────────────

interface EmailHealth { resendConfigured: boolean; fromEmailMasked: string | null; redisConfigured: boolean; tenantConfigured?: boolean }
interface EmailConfig { configured: boolean; resendFromEmail: string | null }
interface EmailTemplate { id: string; name: string; heading: string | null; subtext: string | null; imageUrl: string | null; ctaText: string | null; ctaUrl: string | null; createdAt: string; updatedAt: string }
interface MediaItem { id: string; mimeType: string; url: string; alt: string | null; title: string | null; filename: string }
interface Contact { id: string; email: string; firstName: string | null; lastName: string | null; unsubscribedAt: string | null; createdAt: string | null }
interface Campaign { id: string; name: string; subject: string; content: string; status: string; scheduledAt: string | null; sentCount: number | null; failedCount: number | null; createdAt: string | null }
interface EmailLog { id: string; email: string; status: string; resendId: string | null; error: string | null; createdAt: string | null }
interface EmailStats { totalContacts: number; emailsSentThisMonth: number; campaignCount: number; monthlyLimit: number; plan: string }

// ── Constants ─────────────────────────────────────────────────────────────────

const STATUS_COLORS: Record<string, string> = {
  DRAFT:     "bg-slate-500/20 text-slate-300 border-slate-500/30",
  QUEUED:    "bg-yellow-500/20 text-yellow-300 border-yellow-500/30",
  SCHEDULED: "bg-blue-500/20 text-blue-300 border-blue-500/30",
  SENT:      "bg-green-500/20 text-green-300 border-green-500/30",
  FAILED:    "bg-red-500/20 text-red-300 border-red-500/30",
};

const STATUS_DOT: Record<string, string> = {
  DRAFT:     "bg-slate-400",
  QUEUED:    "bg-yellow-400",
  SCHEDULED: "bg-blue-400",
  SENT:      "bg-green-400",
  FAILED:    "bg-red-400",
};

const PIE_COLORS = ["#10b981", "#ef4444"];

// ── Helpers ───────────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={`text-xs font-medium ${STATUS_COLORS[status] ?? ""}`} data-testid={`badge-status-${status}`}>
      {status}
    </Badge>
  );
}

function QuotaBar({ used, limit }: { used: number; limit: number }) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const color = pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-yellow-500" : "bg-emerald-500";
  return (
    <div className="space-y-1.5">
      <div className="h-2.5 rounded-full bg-muted overflow-hidden">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{used.toLocaleString()} sent</span>
        <span>{pct}% of {limit.toLocaleString()}</span>
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function EmailMarketing() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("contacts");
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
  const [showNewCampaign, setShowNewCampaign] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [showConfigForm, setShowConfigForm] = useState(false);
  const [cfgApiKey, setCfgApiKey] = useState("");
  const [cfgFromEmail, setCfgFromEmail] = useState("");
  const [showTemplateDialog, setShowTemplateDialog] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<EmailTemplate | null>(null);
  const [tplName, setTplName] = useState("");
  const [tplHeading, setTplHeading] = useState("");
  const [tplSubtext, setTplSubtext] = useState("");
  const [tplImageUrl, setTplImageUrl] = useState("");
  const [tplCtaText, setTplCtaText] = useState("");
  const [tplCtaUrl, setTplCtaUrl] = useState("");
  const [showMediaPicker, setShowMediaPicker] = useState(false);

  const { data: tenant } = useQuery<Tenant>({ queryKey: ["/api/tenant"] });
  const paymentVerified = tenant?.paymentVerified;

  const { data: health } = useQuery<EmailHealth>({
    queryKey: ["/api/tenant/email/health"],
    enabled: !!paymentVerified,
    refetchInterval: 30_000,
  });

  const { data: emailConfig } = useQuery<EmailConfig>({
    queryKey: ["/api/tenant/email/email-config"],
    enabled: !!paymentVerified,
  });

  const saveConfigMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PUT", "/api/tenant/email/email-config", {
        resendApiKey: cfgApiKey.trim(),
        resendFromEmail: cfgFromEmail.trim(),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? "Failed to save configuration");
      }
      return res.json();
    },
    onSuccess: () => {
      setCfgApiKey("");
      setCfgFromEmail("");
      setShowConfigForm(false);
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/email-config"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/health"] });
      toast({ title: "Email configuration saved", description: "Your Resend API key and sender address are now active." });
    },
    onError: (e: any) => toast({ title: "Save failed", description: e.message, variant: "destructive" }),
  });

  const deleteConfigMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("DELETE", "/api/tenant/email/email-config");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/email-config"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/health"] });
      toast({ title: "Email configuration removed" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  // ── Template helpers ────────────────────────────────────────────────────────
  const openNewTemplate = () => {
    setEditingTemplate(null);
    setTplName(""); setTplHeading(""); setTplSubtext(""); setTplImageUrl(""); setTplCtaText(""); setTplCtaUrl("");
    setShowMediaPicker(false);
    setShowTemplateDialog(true);
  };

  const openEditTemplate = (t: EmailTemplate) => {
    setEditingTemplate(t);
    setTplName(t.name); setTplHeading(t.heading ?? ""); setTplSubtext(t.subtext ?? "");
    setTplImageUrl(t.imageUrl ?? ""); setTplCtaText(t.ctaText ?? ""); setTplCtaUrl(t.ctaUrl ?? "");
    setShowMediaPicker(false);
    setShowTemplateDialog(true);
  };

  const { data: emailTemplates = [] } = useQuery<EmailTemplate[]>({
    queryKey: ["/api/tenant/email/templates"],
    enabled: !!paymentVerified,
  });

  const { data: mediaItems = [], isLoading: mediaLoading } = useQuery<MediaItem[]>({
    queryKey: ["/api/tenant/media"],
    enabled: showMediaPicker,
    staleTime: 60_000,
  });
  const mediaImages = mediaItems.filter(m => m.mimeType.startsWith("image/"));

  const createTemplateMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/tenant/email/templates", {
        name: tplName, heading: tplHeading, subtext: tplSubtext,
        imageUrl: tplImageUrl, ctaText: tplCtaText, ctaUrl: tplCtaUrl,
      });
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error ?? "Failed"); }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/templates"] });
      setShowTemplateDialog(false);
      toast({ title: "Template saved" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const updateTemplateMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PATCH", `/api/tenant/email/templates/${editingTemplate!.id}`, {
        name: tplName, heading: tplHeading, subtext: tplSubtext,
        imageUrl: tplImageUrl, ctaText: tplCtaText, ctaUrl: tplCtaUrl,
      });
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error ?? "Failed"); }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/templates"] });
      setShowTemplateDialog(false);
      toast({ title: "Template updated" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/tenant/email/templates/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/templates"] });
      toast({ title: "Template deleted" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const { data: stats, isLoading: statsLoading } = useQuery<EmailStats>({
    queryKey: ["/api/tenant/email/stats"],
    enabled: !!paymentVerified,
  });

  const { data: contacts, isLoading: contactsLoading } = useQuery<Contact[]>({
    queryKey: ["/api/tenant/email/contacts"],
    enabled: !!paymentVerified,
  });

  const { data: campaigns, isLoading: campaignsLoading } = useQuery<Campaign[]>({
    queryKey: ["/api/tenant/email/campaigns"],
    enabled: !!paymentVerified,
  });

  const { data: logs, isLoading: logsLoading } = useQuery<EmailLog[]>({
    queryKey: ["/api/tenant/email/campaigns", selectedCampaign?.id, "logs"],
    queryFn: () => fetch(`/api/tenant/email/campaigns/${selectedCampaign!.id}/logs`, {
      headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
    }).then((r) => r.json()),
    enabled: !!selectedCampaign && !!paymentVerified,
  });

  // ── Computed real metrics ───────────────────────────────────────────────────

  const agg = useMemo(() => {
    const activeContacts = contacts?.filter(c => !c.unsubscribedAt).length ?? 0;
    const unsubscribed   = contacts?.filter(c => !!c.unsubscribedAt).length ?? 0;
    const totalSent      = campaigns?.reduce((s, c) => s + (c.sentCount   ?? 0), 0) ?? 0;
    const totalFailed    = campaigns?.reduce((s, c) => s + (c.failedCount ?? 0), 0) ?? 0;
    const deliveryRate   = totalSent + totalFailed > 0
      ? Math.round((totalSent / (totalSent + totalFailed)) * 100)
      : null;

    const deliveryPie = totalSent + totalFailed > 0
      ? [{ name: "Delivered", value: totalSent }, { name: "Failed", value: totalFailed }]
      : [];

    const byMonth: Record<string, { month: string; sent: number; failed: number }> = {};
    campaigns?.forEach(c => {
      if (!c.createdAt) return;
      const d = new Date(c.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleString("en", { month: "short", year: "2-digit" });
      if (!byMonth[key]) byMonth[key] = { month: label, sent: 0, failed: 0 };
      byMonth[key].sent   += c.sentCount   ?? 0;
      byMonth[key].failed += c.failedCount ?? 0;
    });
    const sendActivity = Object.entries(byMonth)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);

    const statusCounts: Record<string, number> = {};
    campaigns?.forEach(c => { statusCounts[c.status] = (statusCounts[c.status] ?? 0) + 1; });
    const statusDist = Object.entries(statusCounts).sort(([, a], [, b]) => b - a);

    return { activeContacts, unsubscribed, totalSent, totalFailed, deliveryRate, deliveryPie, sendActivity, statusDist };
  }, [contacts, campaigns]);

  // ── Mutations ──────────────────────────────────────────────────────────────

  const testSendMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/tenant/email/test-send"),
    onSuccess: async (res) => {
      const d = await res.json();
      toast({ title: "Test email sent", description: `Delivered to ${d.sentTo} (ID: ${d.resendId})` });
    },
    onError: (e: any) => toast({ title: "Test send failed", description: e.message, variant: "destructive" }),
  });

  const importMutation = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/tenant/email/contacts/import", {
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: fd,
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error ?? "Import failed"); }
      return res.json();
    },
    onSuccess: (d) => {
      toast({ title: "Contacts imported", description: `${d.imported} imported, ${d.skipped} duplicates skipped` });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/contacts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/stats"] });
    },
    onError: (e: any) => toast({ title: "Import failed", description: e.message, variant: "destructive" }),
  });

  const deleteContactMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/tenant/email/contacts/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/contacts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/stats"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const sendMutation = useMutation({
    mutationFn: (id: string) => apiRequest("POST", `/api/tenant/email/campaigns/${id}/send`),
    onSuccess: () => {
      toast({ title: "Campaign queued", description: "Your emails are being sent" });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/campaigns"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/stats"] });
    },
    onError: (e: any) => toast({ title: "Send failed", description: e.message, variant: "destructive" }),
  });

  const deleteCampaignMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/tenant/email/campaigns/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/campaigns"] }),
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  // ── Paywall ────────────────────────────────────────────────────────────────

  if (!paymentVerified) {
    return (
      <div className="p-6 flex items-center justify-center h-full">
        <Card className="max-w-md w-full text-center">
          <CardContent className="pt-8 pb-8 space-y-4">
            <Mail className="w-12 h-12 mx-auto text-muted-foreground" />
            <h2 className="text-xl font-semibold">Email Marketing</h2>
            <p className="text-muted-foreground text-sm">Upgrade to PRO or BUSINESS to access email marketing features.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isDataLoading = statsLoading || contactsLoading || campaignsLoading;
  const isEmpty = !isDataLoading && !contacts?.length && !campaigns?.length;

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="p-6 space-y-6">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Email Marketing</h1>
          <p className="text-muted-foreground text-sm mt-1">Send targeted email campaigns to your contacts</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            size="sm"
            variant="outline"
            onClick={() => testSendMutation.mutate()}
            disabled={testSendMutation.isPending || !health?.resendConfigured}
            data-testid="button-test-send"
          >
            <FlaskConical className="w-4 h-4 mr-2" />
            {testSendMutation.isPending ? "Sending…" : "Send Test"}
          </Button>
          <input
            type="file"
            accept=".csv"
            ref={fileRef}
            className="hidden"
            data-testid="input-csv-file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importMutation.mutate(f);
              e.target.value = "";
            }}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => fileRef.current?.click()}
            disabled={importMutation.isPending}
            data-testid="button-import-csv"
          >
            <Upload className="w-4 h-4 mr-2" />
            {importMutation.isPending ? "Importing…" : "Import CSV"}
          </Button>
          <Button
            size="sm"
            onClick={() => { setShowNewCampaign(true); setActiveTab("campaigns"); }}
            data-testid="button-new-campaign-header"
          >
            <Plus className="w-4 h-4 mr-2" />
            New Campaign
          </Button>
        </div>
      </div>

      {/* ── Email Sending Configuration ─────────────────────────────────────── */}
      {paymentVerified && (
        <Card className="rounded-xl border-border/60" data-testid="card-email-config">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Mail className="w-4 h-4 text-teal-500" />
                Email Sending Configuration
              </CardTitle>
              {emailConfig?.configured ? (
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1.5 text-xs text-green-500 font-medium" data-testid="badge-email-configured">
                    <CheckCircle className="w-3.5 h-3.5" /> Configured
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs h-7 px-2"
                    onClick={() => { setShowConfigForm(v => !v); setCfgFromEmail(emailConfig.resendFromEmail ?? ""); }}
                    data-testid="button-edit-email-config"
                  >
                    Update
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs h-7 px-2 text-destructive hover:text-destructive"
                    onClick={() => deleteConfigMutation.mutate()}
                    disabled={deleteConfigMutation.isPending}
                    data-testid="button-remove-email-config"
                  >
                    Remove
                  </Button>
                </div>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs h-7"
                  onClick={() => setShowConfigForm(true)}
                  data-testid="button-setup-email-config"
                >
                  Set up
                </Button>
              )}
            </div>
            {emailConfig?.configured && !showConfigForm && (
              <p className="text-xs text-muted-foreground mt-1">
                Sending from <span className="font-mono text-foreground">{emailConfig.resendFromEmail}</span>
                {health?.tenantConfigured && <span className="ml-2 text-teal-500">(using your Resend key)</span>}
                {health?.redisConfigured && <span className="ml-2 text-muted-foreground">(BullMQ queue active)</span>}
              </p>
            )}
            {!emailConfig?.configured && !showConfigForm && (
              <p className="text-xs text-muted-foreground mt-1">
                Connect your <strong>Resend</strong> account to enable email delivery for campaigns and automations.
              </p>
            )}
          </CardHeader>

          {(showConfigForm || !emailConfig?.configured) && (
            <CardContent className="pt-0 space-y-3">
              <div className="space-y-2">
                <Label htmlFor="cfg-api-key" className="text-xs font-medium">
                  Resend API Key <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="cfg-api-key"
                  type="password"
                  placeholder={emailConfig?.configured ? "Enter new key to replace existing" : "re_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"}
                  value={cfgApiKey}
                  onChange={e => setCfgApiKey(e.target.value)}
                  className="font-mono text-sm"
                  data-testid="input-resend-api-key"
                  autoComplete="off"
                />
                <p className="text-xs text-muted-foreground">
                  Get your API key from{" "}
                  <a href="https://resend.com/api-keys" target="_blank" rel="noopener noreferrer" className="text-teal-500 underline underline-offset-2">
                    resend.com/api-keys
                  </a>. It will be stored encrypted and never exposed.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="cfg-from-email" className="text-xs font-medium">
                  Sender Email Address <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="cfg-from-email"
                  type="email"
                  placeholder="noreply@yourdomain.com"
                  value={cfgFromEmail}
                  onChange={e => setCfgFromEmail(e.target.value)}
                  className="font-mono text-sm"
                  data-testid="input-resend-from-email"
                />
                <p className="text-xs text-muted-foreground">
                  Must be a verified sender address in your Resend account. You can also use a display name:
                  <code className="ml-1 text-xs bg-muted px-1 rounded">Your Brand {"<"}noreply@domain.com{">"}</code>
                </p>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <Button
                  size="sm"
                  onClick={() => saveConfigMutation.mutate()}
                  disabled={saveConfigMutation.isPending || !cfgApiKey.trim() || !cfgFromEmail.trim()}
                  data-testid="button-save-email-config"
                >
                  {saveConfigMutation.isPending ? (
                    <><Clock className="w-3.5 h-3.5 mr-2 animate-spin" /> Saving…</>
                  ) : (
                    <><CheckCircle className="w-3.5 h-3.5 mr-2" /> Save Configuration</>
                  )}
                </Button>
                {showConfigForm && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => { setShowConfigForm(false); setCfgApiKey(""); }}
                    data-testid="button-cancel-email-config"
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </CardContent>
          )}
        </Card>
      )}

      {/* ── Configured status banner (platform fallback) ──────────────────── */}
      {health?.resendConfigured && health.fromEmailMasked && !emailConfig?.configured && (
        <div className="flex items-center gap-2 px-3 py-2 border border-green-500/20 bg-green-500/10 rounded-lg text-sm text-green-400" data-testid="banner-resend-configured">
          <CheckCircle className="w-4 h-4 shrink-0" />
          Platform email active — sending from <code className="ml-1 font-mono">{health.fromEmailMasked}</code>
          {health.redisConfigured && <span className="ml-2 text-xs text-muted-foreground">(BullMQ queue enabled)</span>}
        </div>
      )}

      {/* ── Getting started (first-time empty state) ───────────────────────── */}
      {isEmpty && (
        <Card className="border-dashed border-border/60">
          <CardContent className="pt-10 pb-10 text-center space-y-4">
            <Inbox className="w-10 h-10 mx-auto text-muted-foreground/50" />
            <div>
              <p className="font-semibold text-sm">Start building your audience</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                Import a CSV of contacts, then create and send your first campaign. Your delivery stats will appear here automatically.
              </p>
            </div>
            <div className="flex justify-center gap-3 flex-wrap">
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} data-testid="button-import-csv-empty">
                <Upload className="w-4 h-4 mr-2" /> Import CSV
              </Button>
              <Button size="sm" onClick={() => { setShowNewCampaign(true); setActiveTab("campaigns"); }} data-testid="button-new-campaign-empty">
                <Plus className="w-4 h-4 mr-2" /> New Campaign
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── KPI cards ──────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {isDataLoading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)
        ) : (
          <>
            <Card data-testid="stat-total-contacts">
              <CardContent className="pt-5 pb-4">
                <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1">
                  <Users className="w-3.5 h-3.5" /> Total Contacts
                </div>
                <p className="text-2xl font-bold">{contacts?.length ?? 0}</p>
                {agg.unsubscribed > 0 && (
                  <p className="text-xs text-muted-foreground mt-0.5">{agg.unsubscribed} unsubscribed</p>
                )}
              </CardContent>
            </Card>

            <Card data-testid="stat-active-subscribers">
              <CardContent className="pt-5 pb-4">
                <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1">
                  <CheckCircle className="w-3.5 h-3.5" /> Active Subscribers
                </div>
                <p className="text-2xl font-bold">{agg.activeContacts}</p>
                {contacts?.length ? (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {contacts.length > 0 ? Math.round((agg.activeContacts / contacts.length) * 100) : 0}% of list
                  </p>
                ) : null}
              </CardContent>
            </Card>

            <Card data-testid="stat-emails-sent">
              <CardContent className="pt-5 pb-4">
                <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1">
                  <Send className="w-3.5 h-3.5" /> Sent This Month
                </div>
                <p className="text-2xl font-bold">{stats?.emailsSentThisMonth ?? 0}</p>
                <p className="text-xs text-muted-foreground mt-0.5">of {(stats?.monthlyLimit ?? 0).toLocaleString()} limit</p>
              </CardContent>
            </Card>

            <Card data-testid="stat-campaigns">
              <CardContent className="pt-5 pb-4">
                <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1">
                  <FileText className="w-3.5 h-3.5" /> Campaigns
                </div>
                <p className="text-2xl font-bold">{stats?.campaignCount ?? 0}</p>
                {agg.statusDist.length > 0 && (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {agg.statusDist.find(([s]) => s === "SENT")?.[1] ?? 0} sent
                  </p>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {/* ── Visualization row ──────────────────────────────────────────────── */}
      {!isDataLoading && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

          {/* Monthly quota */}
          <Card data-testid="card-monthly-quota">
            <CardHeader className="pb-2 pt-4 px-5">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-muted-foreground" /> Monthly Quota
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5 space-y-3">
              {stats ? (
                <>
                  <QuotaBar used={stats.emailsSentThisMonth} limit={stats.monthlyLimit} />
                  <p className="text-xs text-muted-foreground">
                    {Math.max(0, stats.monthlyLimit - stats.emailsSentThisMonth).toLocaleString()} emails remaining this month on {stats.plan} plan
                  </p>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">No data</p>
              )}
            </CardContent>
          </Card>

          {/* Delivery overview */}
          <Card data-testid="card-delivery-overview">
            <CardHeader className="pb-2 pt-4 px-5">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-muted-foreground" /> Delivery Overview
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5">
              {agg.deliveryPie.length > 0 ? (
                <div className="flex items-center gap-4">
                  <PieChart width={80} height={80}>
                    <Pie data={agg.deliveryPie} cx={35} cy={35} innerRadius={22} outerRadius={38} dataKey="value" strokeWidth={0}>
                      {agg.deliveryPie.map((_, i) => <Cell key={i} fill={PIE_COLORS[i]} />)}
                    </Pie>
                  </PieChart>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                      <span className="text-muted-foreground">Delivered</span>
                      <span className="font-semibold ml-auto">{agg.totalSent.toLocaleString()}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0" />
                      <span className="text-muted-foreground">Failed</span>
                      <span className="font-semibold ml-auto">{agg.totalFailed.toLocaleString()}</span>
                    </div>
                    {agg.deliveryRate !== null && (
                      <div className="pt-1 border-t border-border">
                        <span className="text-muted-foreground">Delivery rate</span>
                        <span className="font-bold ml-2 text-emerald-400">{agg.deliveryRate}%</span>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground py-4 text-center">No send data yet</p>
              )}
            </CardContent>
          </Card>

          {/* Campaign status breakdown */}
          <Card data-testid="card-status-breakdown">
            <CardHeader className="pb-2 pt-4 px-5">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Clock className="w-4 h-4 text-muted-foreground" /> Campaign Status
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5">
              {agg.statusDist.length > 0 ? (
                <div className="space-y-2">
                  {agg.statusDist.map(([status, count]) => (
                    <div key={status} className="flex items-center gap-2 text-xs">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT[status] ?? "bg-muted"}`} />
                      <span className="text-muted-foreground flex-1">{status}</span>
                      <span className="font-semibold">{count}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground py-4 text-center">No campaigns yet</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ── Send activity chart (real data: campaigns grouped by month) ────── */}
      {!isDataLoading && agg.sendActivity.length > 0 && (
        <Card data-testid="card-send-activity">
          <CardHeader className="pb-2 pt-4 px-5">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-muted-foreground" /> Send Activity
              <span className="ml-auto text-xs font-normal text-muted-foreground">emails sent per campaign month</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={agg.sendActivity} barCategoryGap="30%">
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#888" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#888" }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ background: "#1a1a1a", border: "1px solid #333", borderRadius: "8px", fontSize: 12 }}
                  labelStyle={{ color: "#aaa" }}
                  cursor={{ fill: "rgba(255,255,255,0.04)" }}
                />
                <Bar dataKey="sent" name="Delivered" fill="#10b981" radius={[3, 3, 0, 0]} />
                <Bar dataKey="failed" name="Failed" fill="#ef4444" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* ── Tabs ───────────────────────────────────────────────────────────── */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-4">
          <TabsTrigger value="contacts" data-testid="tab-contacts">
            Contacts {contacts?.length ? <span className="ml-1.5 text-xs text-muted-foreground">({contacts.length})</span> : null}
          </TabsTrigger>
          <TabsTrigger value="campaigns" data-testid="tab-campaigns">
            Campaigns {campaigns?.length ? <span className="ml-1.5 text-xs text-muted-foreground">({campaigns.length})</span> : null}
          </TabsTrigger>
          <TabsTrigger value="analytics" data-testid="tab-analytics">Analytics</TabsTrigger>
          <TabsTrigger value="templates" data-testid="tab-templates">
            Templates {emailTemplates.length ? <span className="ml-1.5 text-xs text-muted-foreground">({emailTemplates.length})</span> : null}
          </TabsTrigger>
        </TabsList>

        {/* ── Contacts Tab ─────────────────────────────────────────────────── */}
        <TabsContent value="contacts" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-muted-foreground">
              {agg.activeContacts} active · {agg.unsubscribed} unsubscribed
            </h2>
            <Button
              size="sm"
              variant="outline"
              onClick={() => fileRef.current?.click()}
              disabled={importMutation.isPending}
              data-testid="button-import-csv-tab"
            >
              <Upload className="w-4 h-4 mr-2" />
              {importMutation.isPending ? "Importing…" : "Import CSV"}
            </Button>
          </div>

          {contactsLoading ? (
            <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>
          ) : !contacts?.length ? (
            <Card>
              <CardContent className="pt-10 pb-10 text-center text-muted-foreground text-sm">
                <Upload className="w-8 h-8 mx-auto mb-3 opacity-40" />
                <p className="font-medium">No contacts yet</p>
                <p className="text-xs mt-1">Upload a CSV file with <code>email</code>, <code>first_name</code>, <code>last_name</code> columns.</p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="text-left px-4 py-2.5 font-medium">Email</th>
                      <th className="text-left px-4 py-2.5 font-medium">Name</th>
                      <th className="text-left px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {contacts.map((c) => (
                      <tr key={c.id} className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors" data-testid={`row-contact-${c.id}`}>
                        <td className="px-4 py-2.5 font-mono text-xs">{c.email}</td>
                        <td className="px-4 py-2.5 text-muted-foreground text-xs">
                          {[c.firstName, c.lastName].filter(Boolean).join(" ") || "—"}
                        </td>
                        <td className="px-4 py-2.5">
                          {c.unsubscribedAt ? (
                            <Badge variant="outline" className="text-xs bg-red-500/10 text-red-400 border-red-500/20">Unsubscribed</Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs bg-green-500/10 text-green-400 border-green-500/20">Active</Badge>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="w-7 h-7 text-muted-foreground hover:text-red-400"
                            onClick={() => deleteContactMutation.mutate(c.id)}
                            data-testid={`button-delete-contact-${c.id}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </TabsContent>

        {/* ── Campaigns Tab ────────────────────────────────────────────────── */}
        <TabsContent value="campaigns" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-muted-foreground">{campaigns?.length ?? 0} campaigns</h2>
            <Button size="sm" onClick={() => setShowNewCampaign(true)} data-testid="button-new-campaign">
              <Plus className="w-4 h-4 mr-2" /> New Campaign
            </Button>
          </div>

          {campaignsLoading ? (
            <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
          ) : !campaigns?.length ? (
            <Card>
              <CardContent className="pt-10 pb-10 text-center text-muted-foreground text-sm">
                <FileText className="w-8 h-8 mx-auto mb-3 opacity-40" />
                <p className="font-medium">No campaigns yet</p>
                <p className="text-xs mt-1">Create a campaign, write your content, and send it to your active subscribers.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {campaigns.map((c) => (
                <Card key={c.id} data-testid={`card-campaign-${c.id}`}>
                  <CardContent className="pt-4 pb-4 px-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-sm truncate" data-testid={`text-campaign-name-${c.id}`}>{c.name}</span>
                          <StatusBadge status={c.status} />
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5 truncate">{c.subject}</p>
                        <div className="flex gap-4 mt-2 text-xs text-muted-foreground">
                          {(c.sentCount ?? 0) > 0 && (
                            <span className="flex items-center gap-1"><CheckCircle className="w-3 h-3 text-green-400" />{c.sentCount} delivered</span>
                          )}
                          {(c.failedCount ?? 0) > 0 && (
                            <span className="flex items-center gap-1"><XCircle className="w-3 h-3 text-red-400" />{c.failedCount} failed</span>
                          )}
                          {c.scheduledAt && (
                            <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{new Date(c.scheduledAt).toLocaleString()}</span>
                          )}
                          {c.createdAt && (
                            <span className="flex items-center gap-1 text-muted-foreground/60">
                              Created {new Date(c.createdAt).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {(c.status === "SENT" || c.status === "FAILED") && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-xs h-7"
                            onClick={() => { setSelectedCampaign(c); setActiveTab("analytics"); }}
                            data-testid={`button-view-logs-${c.id}`}
                          >
                            <BarChart2 className="w-3.5 h-3.5 mr-1" /> Logs
                          </Button>
                        )}
                        {(c.status === "DRAFT" || c.status === "SCHEDULED") && (
                          <Button
                            size="sm"
                            className="text-xs h-7"
                            onClick={() => sendMutation.mutate(c.id)}
                            disabled={sendMutation.isPending}
                            data-testid={`button-send-campaign-${c.id}`}
                          >
                            <Send className="w-3.5 h-3.5 mr-1" />
                            {c.status === "SCHEDULED" ? "Send Now" : "Send"}
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          className="w-7 h-7 text-muted-foreground hover:text-red-400"
                          onClick={() => deleteCampaignMutation.mutate(c.id)}
                          disabled={c.status === "QUEUED"}
                          data-testid={`button-delete-campaign-${c.id}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ── Analytics Tab ────────────────────────────────────────────────── */}
        <TabsContent value="analytics" className="space-y-4">
          <div className="flex items-center gap-3">
            <select
              className="flex h-8 text-sm rounded-md border border-input bg-background px-3 py-1 shadow-sm focus-visible:ring-1 focus-visible:ring-ring"
              value={selectedCampaign?.id ?? ""}
              onChange={(e) => {
                const c = campaigns?.find((x) => x.id === e.target.value) ?? null;
                setSelectedCampaign(c);
              }}
              data-testid="select-campaign-logs"
            >
              <option value="">— Select a campaign —</option>
              {campaigns?.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.status})</option>
              ))}
            </select>
          </div>

          {!selectedCampaign ? (
            <Card>
              <CardContent className="pt-10 pb-10 text-center text-muted-foreground text-sm">
                <BarChart2 className="w-8 h-8 mx-auto mb-3 opacity-40" />
                <p className="font-medium">Select a campaign</p>
                <p className="text-xs mt-1">Choose a campaign above to see per-recipient delivery logs.</p>
              </CardContent>
            </Card>
          ) : logsLoading ? (
            <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>
          ) : !logs?.length ? (
            <Card>
              <CardContent className="pt-10 pb-10 text-center text-muted-foreground text-sm">
                No delivery logs yet for this campaign.
              </CardContent>
            </Card>
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="text-left px-4 py-2.5 font-medium">Email</th>
                      <th className="text-left px-4 py-2.5 font-medium">Status</th>
                      <th className="text-left px-4 py-2.5 font-medium">Resend ID</th>
                      <th className="text-left px-4 py-2.5 font-medium">Error</th>
                      <th className="text-left px-4 py-2.5 font-medium">Sent at</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((l) => (
                      <tr key={l.id} className="border-b border-border last:border-0 hover:bg-muted/30" data-testid={`row-log-${l.id}`}>
                        <td className="px-4 py-2.5 font-mono text-xs">{l.email}</td>
                        <td className="px-4 py-2.5">
                          {l.status === "SENT" ? (
                            <span className="flex items-center gap-1 text-green-400 text-xs"><CheckCircle className="w-3 h-3" /> Delivered</span>
                          ) : (
                            <span className="flex items-center gap-1 text-red-400 text-xs"><XCircle className="w-3 h-3" /> Failed</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{l.resendId ?? "—"}</td>
                        <td className="px-4 py-2.5 text-xs text-red-400 max-w-xs truncate">{l.error ?? "—"}</td>
                        <td className="px-4 py-2.5 text-xs text-muted-foreground">
                          {l.createdAt ? new Date(l.createdAt).toLocaleString() : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </TabsContent>

        {/* ── Templates Tab ──────────────────────────────────────────────────── */}
        <TabsContent value="templates" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-muted-foreground">
              {emailTemplates.length} saved template{emailTemplates.length !== 1 ? "s" : ""}
            </h2>
            <Button size="sm" onClick={openNewTemplate} data-testid="button-new-template">
              <Plus className="w-4 h-4 mr-2" /> New Template
            </Button>
          </div>

          {emailTemplates.length === 0 ? (
            <Card className="rounded-xl border-border/60">
              <CardContent className="flex flex-col items-center justify-center py-16 text-center gap-3">
                <Mail className="w-10 h-10 text-muted-foreground/40" />
                <p className="text-sm text-muted-foreground">No templates yet.</p>
                <p className="text-xs text-muted-foreground max-w-xs">
                  Create reusable email blocks with heading, image, and a CTA button to speed up your campaigns.
                </p>
                <Button size="sm" variant="outline" onClick={openNewTemplate} data-testid="button-new-template-empty">
                  Create your first template
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {emailTemplates.map((tpl) => (
                <Card key={tpl.id} className="rounded-xl border-border/60 flex flex-col" data-testid={`card-template-${tpl.id}`}>
                  {tpl.imageUrl && (
                    <div className="h-36 rounded-t-xl overflow-hidden bg-muted">
                      <img src={tpl.imageUrl} alt={tpl.heading ?? tpl.name} className="w-full h-full object-cover" />
                    </div>
                  )}
                  <CardContent className="flex-1 p-4 space-y-2">
                    <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide truncate">{tpl.name}</p>
                    {tpl.heading && <p className="font-semibold text-sm leading-snug line-clamp-2">{tpl.heading}</p>}
                    {tpl.subtext && <p className="text-xs text-muted-foreground line-clamp-2">{tpl.subtext}</p>}
                    {tpl.ctaUrl && (
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground pt-1 truncate">
                        <LinkIcon className="w-3 h-3 shrink-0" />
                        <span className="truncate">{tpl.ctaUrl}</span>
                      </div>
                    )}
                    {tpl.ctaText && (
                      <div className="pt-1">
                        <span className="inline-block px-3 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary border border-primary/20">
                          {tpl.ctaText}
                        </span>
                      </div>
                    )}
                  </CardContent>
                  <div className="flex items-center gap-1 px-4 pb-3">
                    <Button size="sm" variant="outline" className="flex-1 h-7 text-xs" onClick={() => openEditTemplate(tpl)} data-testid={`button-edit-template-${tpl.id}`}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-destructive hover:text-destructive"
                      onClick={() => deleteTemplateMutation.mutate(tpl.id)}
                      disabled={deleteTemplateMutation.isPending}
                      data-testid={`button-delete-template-${tpl.id}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* ── New Campaign Dialog ───────────────────────────────────────────── */}
      <Dialog open={showNewCampaign} onOpenChange={setShowNewCampaign}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Campaign</DialogTitle>
          </DialogHeader>
          <NewCampaignForm
            templates={emailTemplates}
            onCreated={() => {
              setShowNewCampaign(false);
              queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/campaigns"] });
            }}
          />
        </DialogContent>
      </Dialog>

      {/* ── Template Create / Edit Dialog ─────────────────────────────────── */}
      <Dialog open={showTemplateDialog} onOpenChange={setShowTemplateDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingTemplate ? "Edit Template" : "New Email Template"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="tpl-name" className="text-xs font-medium">Template Name <span className="text-destructive">*</span></Label>
              <Input id="tpl-name" placeholder="e.g. Summer Sale Banner" value={tplName} onChange={e => setTplName(e.target.value)} data-testid="input-tpl-name" />
              <p className="text-xs text-muted-foreground">Internal reference only — customers won't see this.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-heading" className="text-xs font-medium">Email Heading / Title</Label>
              <Input id="tpl-heading" placeholder="e.g. 🎉 Big Summer Sale — up to 50% off" value={tplHeading} onChange={e => setTplHeading(e.target.value)} data-testid="input-tpl-heading" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-subtext" className="text-xs font-medium">Subtitle / Short Description</Label>
              <textarea
                id="tpl-subtext"
                className="w-full min-h-[64px] rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                placeholder="A short line describing the promotion or campaign..."
                value={tplSubtext}
                onChange={e => setTplSubtext(e.target.value)}
                data-testid="input-tpl-subtext"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-image" className="text-xs font-medium">Banner / Image URL</Label>
              <div className="flex gap-2">
                <Input
                  id="tpl-image"
                  type="url"
                  placeholder="https://cdn.example.com/banner.jpg"
                  value={tplImageUrl}
                  onChange={e => { setTplImageUrl(e.target.value); setShowMediaPicker(false); }}
                  className="flex-1"
                  data-testid="input-tpl-image-url"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0 text-xs"
                  onClick={() => setShowMediaPicker(v => !v)}
                  data-testid="button-open-media-picker"
                >
                  <ImageIcon className="w-3.5 h-3.5 mr-1.5" />
                  {showMediaPicker ? "Hide Library" : "Media Library"}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">Paste a URL above or pick an image from your Media Library.</p>

              {/* ── Inline Media Picker ────────────────────────────────────────── */}
              {showMediaPicker && (
                <div className="mt-2 rounded-lg border border-border/60 bg-muted/30 p-3 space-y-2" data-testid="panel-media-picker">
                  {mediaLoading ? (
                    <div className="flex items-center gap-2 py-4 justify-center text-xs text-muted-foreground">
                      <Clock className="w-4 h-4 animate-spin" /> Loading media…
                    </div>
                  ) : mediaImages.length === 0 ? (
                    <div className="flex flex-col items-center gap-1 py-6 text-center">
                      <p className="text-xs text-muted-foreground">No images found in your Media Library.</p>
                      <p className="text-xs text-muted-foreground/70">Upload images in the Media Library first.</p>
                    </div>
                  ) : (
                    <>
                      <p className="text-xs text-muted-foreground">{mediaImages.length} image{mediaImages.length !== 1 ? "s" : ""} — click one to use it</p>
                      <div className="grid grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-0.5">
                        {mediaImages.map(img => (
                          <button
                            key={img.id}
                            type="button"
                            onClick={() => { setTplImageUrl(img.url); setShowMediaPicker(false); }}
                            className={`relative rounded-md overflow-hidden border-2 transition-all hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-ring ${
                              tplImageUrl === img.url ? "border-primary" : "border-transparent"
                            }`}
                            title={img.alt ?? img.title ?? img.filename}
                            data-testid={`picker-img-${img.id}`}
                          >
                            <img
                              src={img.url}
                              alt={img.alt ?? img.filename}
                              className="w-full aspect-square object-cover bg-muted"
                            />
                            {tplImageUrl === img.url && (
                              <div className="absolute inset-0 flex items-center justify-center bg-primary/20">
                                <CheckCircle className="w-5 h-5 text-primary" />
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="tpl-cta-text" className="text-xs font-medium">CTA Button Text</Label>
                <Input id="tpl-cta-text" placeholder="e.g. Shop Now" value={tplCtaText} onChange={e => setTplCtaText(e.target.value)} data-testid="input-tpl-cta-text" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tpl-cta-url" className="text-xs font-medium">CTA Target URL</Label>
                <Input id="tpl-cta-url" type="url" placeholder="https://yourstore.com/sale" value={tplCtaUrl} onChange={e => setTplCtaUrl(e.target.value)} data-testid="input-tpl-cta-url" />
              </div>
            </div>
            {tplCtaUrl && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-muted/50 border border-border/50">
                <LinkIcon className="w-3.5 h-3.5 mt-0.5 text-muted-foreground shrink-0" />
                <div className="text-xs text-muted-foreground min-w-0">
                  <p className="font-medium text-foreground mb-0.5">Traffic destination</p>
                  <p className="truncate">{tplCtaUrl}</p>
                </div>
              </div>
            )}
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setShowTemplateDialog(false)} data-testid="button-tpl-cancel">Cancel</Button>
            <Button
              size="sm"
              onClick={() => editingTemplate ? updateTemplateMutation.mutate() : createTemplateMutation.mutate()}
              disabled={!tplName.trim() || createTemplateMutation.isPending || updateTemplateMutation.isPending}
              data-testid="button-tpl-save"
            >
              {(createTemplateMutation.isPending || updateTemplateMutation.isPending)
                ? <><Clock className="w-3.5 h-3.5 mr-2 animate-spin" /> Saving…</>
                : <><CheckCircle className="w-3.5 h-3.5 mr-2" /> {editingTemplate ? "Update Template" : "Save Template"}</>
              }
            </Button>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}

// ── New Campaign Form ─────────────────────────────────────────────────────────

function buildTemplateHtml(tpl: EmailTemplate): string {
  const preheader = tpl.subtext ?? tpl.heading ?? tpl.name;
  const imgBlock = tpl.imageUrl
    ? `<img src="${tpl.imageUrl}" alt="${tpl.heading ?? ""}" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;text-decoration:none;">`
    : "";
  const headingBlock = tpl.heading
    ? `<h1 style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.25;color:#111111;letter-spacing:-0.5px;">${tpl.heading}</h1>`
    : "";
  const subtextBlock = tpl.subtext
    ? `<p style="margin:0 0 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#555555;">${tpl.subtext}</p>`
    : "";
  const ctaBlock = (tpl.ctaText && tpl.ctaUrl)
    ? `<table border="0" cellpadding="0" cellspacing="0" role="presentation">
        <tr>
          <td align="center" style="border-radius:6px;background-color:#0d9488;">
            <a href="${tpl.ctaUrl}" target="_blank" style="display:inline-block;padding:14px 32px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:6px;background-color:#0d9488;letter-spacing:0.2px;">${tpl.ctaText}</a>
          </td>
        </tr>
      </table>`
    : "";
  const bodyPadding = (headingBlock || subtextBlock || ctaBlock)
    ? `<div style="padding:32px 40px 40px;">${headingBlock}${subtextBlock}${ctaBlock}</div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${tpl.heading ?? tpl.name}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;-webkit-font-smoothing:antialiased;">
  <!-- preheader -->
  <span style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${preheader}&nbsp;&#847;&nbsp;</span>

  <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" role="presentation" style="background-color:#f4f4f5;padding:40px 16px;">
    <tr>
      <td align="center">
        <!-- card -->
        <table border="0" cellpadding="0" cellspacing="0" width="600" style="max-width:600px;background-color:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e4e4e7;">
          <tr><td>${imgBlock}</td></tr>
          <tr><td>${bodyPadding}</td></tr>
          <tr>
            <td style="padding:20px 40px;border-top:1px solid #f0f0f0;background-color:#fafafa;">
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#999999;text-align:center;line-height:1.5;">
                You received this email because you subscribed to our list.<br>
                <a href="{{unsubscribe_url}}" style="color:#999999;text-decoration:underline;">Unsubscribe</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function NewCampaignForm({ onCreated, templates = [] }: { onCreated: () => void; templates?: EmailTemplate[] }) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [content, setContent] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const applyTemplate = (tpl: EmailTemplate) => {
    setSubject(tpl.heading ?? tpl.name);
    setContent(buildTemplateHtml(tpl));
    setSelectedTemplateId(tpl.id);
    setShowTemplatePicker(false);
  };

  const clearTemplate = () => {
    setSelectedTemplateId(null);
  };

  const selectedTpl = templates.find(t => t.id === selectedTemplateId) ?? null;

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest("POST", "/api/tenant/email/campaigns", {
        name,
        subject,
        content,
        ...(scheduledAt ? { scheduledAt } : {}),
      }),
    onSuccess: () => {
      toast({ title: "Campaign created" });
      onCreated();
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  return (
    <div className="space-y-4 mt-2">

      {/* ── Template Selector ──────────────────────────────────────────────── */}
      {templates.length > 0 && (
        <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-2" data-testid="section-template-picker">
          {selectedTpl ? (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {selectedTpl.imageUrl && (
                  <img src={selectedTpl.imageUrl} alt="" className="w-8 h-8 rounded object-cover shrink-0 border border-border/50" />
                )}
                <div>
                  <p className="text-xs font-medium text-foreground leading-tight">Using: {selectedTpl.name}</p>
                  {selectedTpl.heading && <p className="text-xs text-muted-foreground truncate max-w-56">{selectedTpl.heading}</p>}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-xs h-6 px-2"
                  onClick={() => setShowTemplatePicker(v => !v)}
                  data-testid="button-change-template"
                >
                  Change
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-xs h-6 px-2 text-muted-foreground"
                  onClick={clearTemplate}
                  data-testid="button-clear-template"
                >
                  Clear
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Start from a saved template?</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-xs h-6 px-2"
                onClick={() => setShowTemplatePicker(v => !v)}
                data-testid="button-open-template-picker"
              >
                <FileText className="w-3.5 h-3.5 mr-1" />
                {showTemplatePicker ? "Hide" : "Choose template"}
              </Button>
            </div>
          )}

          {showTemplatePicker && (
            <div className="grid grid-cols-1 gap-1.5 max-h-52 overflow-y-auto pr-0.5 pt-1 border-t border-border/40 mt-1">
              {templates.map(tpl => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className={`flex items-center gap-3 w-full text-left px-3 py-2 rounded-md border transition-colors hover:bg-accent ${
                    selectedTemplateId === tpl.id ? "border-primary bg-primary/5" : "border-transparent"
                  }`}
                  data-testid={`template-option-${tpl.id}`}
                >
                  {tpl.imageUrl ? (
                    <img src={tpl.imageUrl} alt="" className="w-10 h-10 rounded object-cover shrink-0 border border-border/50" />
                  ) : (
                    <div className="w-10 h-10 rounded bg-muted flex items-center justify-center shrink-0 border border-border/50">
                      <Mail className="w-4 h-4 text-muted-foreground/50" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium truncate">{tpl.name}</p>
                    {tpl.heading && <p className="text-xs text-muted-foreground truncate">{tpl.heading}</p>}
                    {tpl.ctaUrl && (
                      <p className="text-xs text-muted-foreground/60 truncate flex items-center gap-1 mt-0.5">
                        <LinkIcon className="w-2.5 h-2.5 shrink-0" />{tpl.ctaUrl}
                      </p>
                    )}
                  </div>
                  {selectedTemplateId === tpl.id && <CheckCircle className="w-4 h-4 text-primary shrink-0" />}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Campaign fields ───────────────────────────────────────────────── */}
      <div className="space-y-1.5">
        <Label htmlFor="camp-name">Campaign name</Label>
        <Input id="camp-name" placeholder="Black Friday Promo" value={name} onChange={(e) => setName(e.target.value)} data-testid="input-campaign-name" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="camp-subject">Email subject</Label>
        <Input id="camp-subject" placeholder="Exclusive offer just for you!" value={subject} onChange={(e) => setSubject(e.target.value)} data-testid="input-campaign-subject" />
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="camp-content" className="flex items-center gap-2">
            HTML content
            {selectedTpl && <span className="text-xs text-muted-foreground font-normal">(prefilled — edit freely)</span>}
          </Label>
          {content && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-xs h-6 px-2"
              onClick={() => setShowPreview(v => !v)}
              data-testid="button-toggle-preview"
            >
              {showPreview ? "Hide preview" : "Preview"}
            </Button>
          )}
        </div>
        <Textarea
          id="camp-content"
          placeholder="<h1>Hello {{firstName}}</h1><p>Your offer awaits...</p>"
          value={content}
          onChange={(e) => { setContent(e.target.value); }}
          rows={showPreview ? 3 : 6}
          className="font-mono text-xs"
          data-testid="input-campaign-content"
        />
        {showPreview && content && (
          <div className="rounded-lg border border-border/60 overflow-hidden bg-white" data-testid="panel-email-preview">
            <div className="flex items-center justify-between px-3 py-1.5 bg-muted/50 border-b border-border/40">
              <span className="text-xs text-muted-foreground font-medium">Rendered preview</span>
              <span className="text-xs text-muted-foreground/60">Approx. how it looks in an email client</span>
            </div>
            <iframe
              srcDoc={content}
              sandbox="allow-same-origin"
              title="Email preview"
              className="w-full border-0"
              style={{ height: "360px" }}
              data-testid="iframe-email-preview"
            />
          </div>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="camp-scheduled">Schedule (optional)</Label>
        <Input id="camp-scheduled" type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} data-testid="input-campaign-scheduled" />
      </div>
      <Button
        className="w-full"
        onClick={() => createMutation.mutate()}
        disabled={createMutation.isPending || !name || !subject || !content}
        data-testid="button-create-campaign"
      >
        {createMutation.isPending ? "Creating…" : "Create Campaign"}
      </Button>
    </div>
  );
}
