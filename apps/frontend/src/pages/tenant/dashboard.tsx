import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { countryFlag } from "@/lib/countryFlag";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell,
} from "recharts";
import {
  Smartphone, MessageSquare, Megaphone, Zap, Hammer,
  Bot, User, FlaskConical, Mail, Users, ArrowRight,
  WifiOff, Wifi, Bell, Search, TrendingUp,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import type { Tenant } from "@shared/schema";

// ── Types ─────────────────────────────────────────────────────────────────────
interface ConvItem {
  id: string;
  updatedAt: string;
  customer: { name: string | null; phone: string };
  lastMessage?: { sender: string; content: string };
}
interface WAStatusResponse { status: "CONNECTED" | "WAITING_FOR_SCAN" | "RECONNECTING" | "DISCONNECTED"; phone: string | null }
interface DevisSettings { country: string; currency: string; vatRateDefault: number; defaultMarginPct: number }
interface MetricsOverview {
  kpis: {
    totalCustomers: number;
    activeConversations: number;
    totalCampaigns: number;
    messagesUsed: number;
    tokensUsed: number;
    tokensRemaining: number;
    tokenLimitPct: number;
    planLimit: number;
    devisTotal: number;
    devisThisMonth: number;
    devisRevenueThisMonth: string;
    estimatedCost: string;
    currency: string;
  };
  charts: {
    activity7d: { label: string; date: string; value: number }[];
    campaignBreakdown: { name: string; value: number }[];
  };
}

// ── Design tokens ─────────────────────────────────────────────────────────────
const GLASS     = "rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xl shadow-xl shadow-black/20 hover:border-white/15 hover:shadow-teal-500/5 transition-all duration-300";
const KPI_CARD  = "rounded-2xl border border-white/10 bg-slate-900/55 backdrop-blur-xl shadow-xl shadow-black/20 hover:border-white/15 hover:shadow-teal-500/10 transition-all duration-300";

const DONUT_COLORS      = ["#14b8a6", "#22c55e", "#475569"];
const DONUT_DOT_CLASSES = ["bg-teal-500", "bg-green-500", "bg-slate-500"];

const SVC_PROGRESS_CLS: Record<string, string> = {
  "bg-teal-500":    "[&>div]:bg-teal-500",
  "bg-blue-500":    "[&>div]:bg-blue-500",
  "bg-violet-500":  "[&>div]:bg-violet-500",
  "bg-amber-500":   "[&>div]:bg-amber-500",
  "bg-emerald-500": "[&>div]:bg-emerald-500",
};

const QUICK_ACTIONS = [
  { labelKey: "dashboard.connectWhatsApp", url: "/whatsapp",      icon: Smartphone },
  { labelKey: "dashboard.createDevis",     url: "/devis-builder", icon: Hammer },
  { labelKey: "dashboard.aiTest",          url: "/ai-test",       icon: FlaskConical },
  { labelKey: "dashboard.emailCampaign",   url: "/email",         icon: Mail },
  { labelKey: "dashboard.importContacts",  url: "/customers",     icon: Users },
] as const;

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `${(n / 1_000).toFixed(0)}k`;
  return n.toLocaleString();
}

// ── Sub-components ────────────────────────────────────────────────────────────
function KpiSkeleton() {
  return (
    <Card className={KPI_CARD}>
      <CardContent className="p-5 space-y-3">
        <div className="flex items-start justify-between">
          <Skeleton className="h-2.5 w-20 bg-white/8" />
          <Skeleton className="h-8 w-8 rounded-xl bg-white/8" />
        </div>
        <Skeleton className="h-9 w-28 bg-white/8" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-1 flex-1 bg-white/8" />
          <Skeleton className="h-3 w-7 bg-white/8" />
        </div>
      </CardContent>
    </Card>
  );
}

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-950/95 border border-white/10 rounded-xl px-3 py-2 shadow-2xl">
      <p className="text-[10px] text-slate-500 mb-1">{label}</p>
      <p className="text-sm font-bold text-teal-400">{payload[0].value}</p>
    </div>
  );
}

function DonutTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-950/95 border border-white/10 rounded-xl px-3 py-2 shadow-2xl">
      <p className="text-xs font-semibold text-slate-200">{payload[0].name}: {payload[0].value}</p>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const { t }    = useTranslation();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");

  const { data: tenant }                               = useQuery<Tenant>({ queryKey: ["/api/tenant"] });
  const { data: session,  isLoading: sessionLoading }  = useQuery<WAStatusResponse | null>({ queryKey: ["/api/tenant/whatsapp/status"] });
  const { data: metrics,  isLoading: metricsLoading }  = useQuery<MetricsOverview>({ queryKey: ["/api/tenant/metrics/overview"] });
  const { data: convs,    isLoading: convsLoading }    = useQuery<ConvItem[]>({ queryKey: ["/api/tenant/conversations"] });
  const { data: devisSettings, isLoading: devisLoading } = useQuery<DevisSettings | null>({ queryKey: ["/api/tenant/devis-settings"] });

  const plan        = tenant?.plan ?? "PRO";
  const kpis        = metrics?.kpis;
  const isConnected = session?.status === "CONNECTED";
  const waPhone     = session?.phone ?? null;
  const tokenPct    = kpis?.tokenLimitPct ?? 0;

  const activityData = useMemo(() => {
    if (metrics?.charts.activity7d?.length) return metrics.charts.activity7d;
    const days: { label: string; date: string; value: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      days.push({ date: d.toISOString().slice(0, 10), label: d.toLocaleDateString("en", { weekday: "short" }), value: 0 });
    }
    (convs ?? []).forEach((c) => {
      const d = c.updatedAt ? new Date(c.updatedAt) : null;
      if (!d || isNaN(d.getTime())) return;
      const key = d.toISOString().slice(0, 10);
      const slot = days.find((d) => d.date === key);
      if (slot) slot.value++;
    });
    return days;
  }, [metrics, convs]);

  const donutData = useMemo(() => {
    const map: Record<string, string> = { Running: t("dashboard.running"), Completed: t("dashboard.completed"), Other: t("dashboard.draft") };
    return (metrics?.charts.campaignBreakdown ?? [])
      .map((d) => ({ name: map[d.name] ?? d.name, value: d.value }))
      .filter((d) => d.value > 0);
  }, [metrics, t]);

  const feedConvs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const source = convs ?? [];
    const filtered = q
      ? source.filter((c) => (c.customer.name ?? c.customer.phone).toLowerCase().includes(q) || c.lastMessage?.content.toLowerCase().includes(q))
      : source;
    return filtered.slice(0, 10);
  }, [convs, search]);

  const serviceStats = useMemo(() => {
    const rows = [
      { labelKey: "dashboard.kpis.whatsappProfiles", value: kpis?.activeConversations ?? 0, color: "bg-teal-500" },
      { labelKey: "dashboard.messages",              value: kpis?.messagesUsed        ?? 0, color: "bg-blue-500" },
      { labelKey: "dashboard.metrics.campaigns",     value: kpis?.totalCampaigns      ?? 0, color: "bg-violet-500" },
      { labelKey: "dashboard.kpis.devisThisMonth",   value: kpis?.devisThisMonth      ?? 0, color: "bg-amber-500" },
      { labelKey: "dashboard.kpis.customers",        value: kpis?.totalCustomers      ?? 0, color: "bg-emerald-500" },
    ];
    const max = Math.max(...rows.map((r) => r.value), 1);
    return rows.map((r) => ({ ...r, pct: Math.round((r.value / max) * 100) }));
  }, [kpis]);

  const runningCampaigns = metrics?.charts.campaignBreakdown.find((b) => b.name === "Running")?.value ?? 0;
  const campaignPct = kpis?.totalCampaigns
    ? Math.min(Math.round((runningCampaigns / kpis.totalCampaigns) * 100), 100)
    : 0;

  return (
    <div className="relative bg-slate-950">

      {/* Ambient glows */}
      <div aria-hidden="true" className="pointer-events-none absolute -top-32 -left-24 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl opacity-60" />
      <div aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-80 h-80 bg-teal-400/8 rounded-full blur-3xl opacity-50" />

      <div className="relative max-w-[1400px] mx-auto px-6 py-5 space-y-5">

        {/* ── HEADER ──────────────────────────────────────────────────── */}
        <div className="flex items-center gap-3 flex-wrap border-b border-white/8 pb-4">
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-white" data-testid="text-dashboard-title">
              {t("dashboard.title")}
            </h1>
            <p className="text-slate-500 text-xs mt-0.5">
              {t("dashboard.welcome")}, <span className="font-semibold text-slate-300">{tenant?.name ?? "…"}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute start-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-500 pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("dashboard.searchPlaceholder")}
                className="h-8 ps-7 w-48 text-xs bg-white/5 border-white/10 focus-visible:ring-1 focus-visible:ring-teal-500/40 text-slate-300 placeholder:text-slate-600 rounded-xl"
                data-testid="input-dashboard-search"
              />
            </div>
            <button
              className="w-8 h-8 rounded-xl bg-white/5 border border-white/8 flex items-center justify-center text-slate-400 hover:text-slate-200 hover:bg-white/10 transition-colors"
              data-testid="button-notifications"
            >
              <Bell className="w-3.5 h-3.5" />
            </button>
            <Badge className="bg-teal-500/15 text-teal-400 border border-teal-500/25 px-2.5 py-0.5 text-[10px] font-bold tracking-widest">
              {plan}
            </Badge>
            {!devisLoading && (
              devisSettings?.country ? (
                <Badge
                  className="bg-slate-800/60 text-slate-300 border border-white/10 px-2.5 py-0.5 text-[10px] font-semibold gap-1.5"
                  data-testid="badge-country"
                >
                  <span>{countryFlag(devisSettings.country)}</span>
                  <span>{devisSettings.country}</span>
                  <span className="text-slate-500">·</span>
                  <span>{devisSettings.currency}</span>
                </Badge>
              ) : (
                <button
                  onClick={() => navigate("/devis-settings")}
                  data-testid="badge-devis-not-configured"
                  className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-800/40 border border-white/8 text-[10px] font-medium text-slate-500 hover:text-slate-300 hover:border-white/20 transition-colors cursor-pointer"
                >
                  <span>Devis: Not configured</span>
                  <ArrowRight className="w-2.5 h-2.5" />
                </button>
              )
            )}
          </div>
        </div>

        {/* ── ROW 1 — 4 KPI CARDS (TradeTrack compact strip) ──────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">

          {/* 1 — WhatsApp */}
          {sessionLoading ? <KpiSkeleton /> : (
            <Card className={KPI_CARD} data-testid="kpi-whatsapp">
              <CardContent className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400">
                    {t("dashboard.kpis.whatsappProfiles")}
                  </p>
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 shadow-lg ${isConnected ? "bg-emerald-500/15 shadow-emerald-500/20" : "bg-slate-700/40 shadow-black/20"}`}>
                    {isConnected
                      ? <Wifi className="w-4 h-4 text-emerald-400" />
                      : <WifiOff className="w-4 h-4 text-slate-500" />}
                  </div>
                </div>
                <p className={`text-3xl font-semibold tracking-tight mb-3 truncate ${isConnected ? "text-emerald-400" : "text-slate-500"}`}>
                  {waPhone ?? "—"}
                </p>
                <div className="flex items-center gap-2">
                  <Progress value={isConnected ? 100 : 0} className="h-1 flex-1 [&>div]:bg-emerald-500" />
                  <span className="text-[11px] font-bold text-slate-500 tabular-nums w-8 text-end">
                    {isConnected ? "ON" : "OFF"}
                  </span>
                </div>
              </CardContent>
            </Card>
          )}

          {/* 2 — Conversations */}
          {metricsLoading ? <KpiSkeleton /> : (
            <Card className={KPI_CARD} data-testid="kpi-conversations">
              <CardContent className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400">
                    {t("dashboard.metrics.conversations")}
                  </p>
                  <div className="w-8 h-8 rounded-xl bg-blue-500/15 flex items-center justify-center flex-shrink-0 shadow-lg shadow-blue-500/20">
                    <MessageSquare className="w-4 h-4 text-blue-400" />
                  </div>
                </div>
                <p className="text-3xl font-semibold tracking-tight text-blue-400 mb-3">
                  {fmt(kpis?.activeConversations ?? 0)}
                </p>
                <div className="flex items-center gap-2">
                  <Progress value={Math.min(((kpis?.activeConversations ?? 0) / 100) * 100, 100)} className="h-1 flex-1 [&>div]:bg-blue-500" />
                  <span className="text-[11px] font-bold text-blue-400 tabular-nums w-8 text-end">
                    {Math.min(kpis?.activeConversations ?? 0, 100)}%
                  </span>
                </div>
              </CardContent>
            </Card>
          )}

          {/* 3 — Campaigns */}
          {metricsLoading ? <KpiSkeleton /> : (
            <Card className={KPI_CARD} data-testid="kpi-campaigns">
              <CardContent className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400">
                    {t("dashboard.metrics.campaigns")}
                  </p>
                  <div className="w-8 h-8 rounded-xl bg-violet-500/15 flex items-center justify-center flex-shrink-0 shadow-lg shadow-violet-500/20">
                    <Megaphone className="w-4 h-4 text-violet-400" />
                  </div>
                </div>
                <p className="text-3xl font-semibold tracking-tight text-violet-400 mb-3">
                  {fmt(kpis?.totalCampaigns ?? 0)}
                </p>
                <div className="flex items-center gap-2">
                  <Progress value={campaignPct} className="h-1 flex-1 [&>div]:bg-violet-500" />
                  <span className="text-[11px] font-bold text-violet-400 tabular-nums w-8 text-end">
                    {runningCampaigns}
                  </span>
                </div>
              </CardContent>
            </Card>
          )}

          {/* 4 — AI Tokens */}
          {metricsLoading ? <KpiSkeleton /> : (
            <Card className={KPI_CARD} data-testid="kpi-ai-tokens">
              <CardContent className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400">
                    {t("dashboard.kpis.aiTokens")}
                  </p>
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 shadow-lg ${tokenPct > 80 ? "bg-destructive/15 shadow-destructive/20" : "bg-teal-500/15 shadow-teal-500/20"}`}>
                    <Zap className={`w-4 h-4 ${tokenPct > 80 ? "text-destructive" : "text-teal-400"}`} />
                  </div>
                </div>
                <p className={`text-3xl font-semibold tracking-tight mb-1 ${tokenPct > 80 ? "text-destructive" : "text-teal-400"}`} data-testid="kpi-tokens-remaining">
                  {fmt(kpis?.tokensRemaining ?? 0)}
                </p>
                <p className="text-[10px] text-slate-500 tabular-nums mb-3">
                  {fmt(kpis?.tokensUsed ?? 0)} used of {fmt(kpis?.planLimit ?? 0)}
                </p>
                <div className="flex items-center gap-2">
                  <Progress value={tokenPct} className={`h-1 flex-1 ${tokenPct > 80 ? "[&>div]:bg-destructive" : "[&>div]:bg-teal-500"}`} />
                  <span className={`text-[11px] font-bold tabular-nums w-8 text-end ${tokenPct > 80 ? "text-destructive" : "text-teal-400"}`}>
                    {tokenPct}%
                  </span>
                </div>
              </CardContent>
            </Card>
          )}

        </div>

        {/* ── ROW 2 — AREA CHART (8) + CAMPAIGN DONUT (4) ─────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">

          {/* Area chart — col-span-8 */}
          <Card className={`lg:col-span-8 ${GLASS}`}>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2 px-5 pt-4">
              <div>
                <CardTitle className="text-sm font-semibold text-slate-100">{t("dashboard.activityChart")}</CardTitle>
                <p className="text-[11px] text-slate-500 mt-0.5">{t("dashboard.conversations7d")}</p>
              </div>
              <Badge className="bg-teal-500/15 text-teal-400 border border-teal-500/25 text-[10px] px-2 h-5 flex-shrink-0">7d</Badge>
            </CardHeader>
            <CardContent className="px-1 pb-3">
              {metricsLoading ? (
                <Skeleton className="h-52 w-full rounded-xl bg-white/5" />
              ) : (
                <ResponsiveContainer width="100%" height={210}>
                  <AreaChart data={activityData} margin={{ top: 8, right: 12, left: -28, bottom: 0 }}>
                    <defs>
                      <linearGradient id="tealGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%"  stopColor="#14b8a6" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#14b8a6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: "#475569", fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: "#475569", fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTooltip />} />
                    <Area type="monotone" dataKey="value" stroke="#14b8a6" strokeWidth={2} fill="url(#tealGrad)"
                      dot={false} activeDot={{ r: 4, fill: "#14b8a6", stroke: "#0f172a", strokeWidth: 2 }} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          {/* Campaign donut — col-span-4 */}
          <Card className={`lg:col-span-4 ${GLASS}`}>
            <CardHeader className="pb-2 px-5 pt-4">
              <CardTitle className="text-sm font-semibold text-slate-100">{t("dashboard.campaignStatus")}</CardTitle>
              <p className="text-[11px] text-slate-500 mt-0.5">{t("dashboard.metrics.campaigns")}</p>
            </CardHeader>
            <CardContent className="px-5 pb-4">
              {metricsLoading ? (
                <Skeleton className="h-36 w-full rounded-xl bg-white/5" />
              ) : !donutData.length ? (
                <div className="flex flex-col items-center justify-center h-36 gap-2">
                  <div className="w-12 h-12 rounded-2xl bg-teal-500/10 border border-teal-500/15 flex items-center justify-center">
                    <Megaphone className="w-5 h-5 text-teal-400/40" />
                  </div>
                  <p className="text-xs text-slate-500 text-center">{t("dashboard.noCampaigns")}</p>
                  <Button size="sm" variant="outline"
                    className="gap-1 border-teal-500/25 text-teal-400 hover:bg-teal-500/10 rounded-xl text-[11px] h-7"
                    onClick={() => navigate("/campaigns")} data-testid="cta-create-campaign-donut">
                    <Megaphone className="w-3 h-3" />{t("dashboard.noCampaignsCta")}
                  </Button>
                </div>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height={130}>
                    <PieChart>
                      <Pie data={donutData} cx="50%" cy="50%" innerRadius={38} outerRadius={56} paddingAngle={3} dataKey="value">
                        {donutData.map((_, i) => <Cell key={i} fill={DONUT_COLORS[i % DONUT_COLORS.length]} stroke="transparent" />)}
                      </Pie>
                      <Tooltip content={<DonutTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="space-y-1.5 mt-1">
                    {donutData.map((d, i) => (
                      <div key={d.name} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${DONUT_DOT_CLASSES[i % DONUT_DOT_CLASSES.length]}`} />
                          <span className="text-slate-400">{d.name}</span>
                        </div>
                        <span className="font-semibold text-slate-200 tabular-nums">{d.value}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

        </div>

        {/* ── ROW 3 — ACTIVITY TABLE (8) + SERVICE USAGE + QUICK ACTIONS (4) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">

          {/* Recent Conversations — semantic table, col-span-8 */}
          <Card className={`lg:col-span-8 ${GLASS} overflow-hidden`}>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3 px-5 pt-4 border-b border-white/8">
              <div>
                <CardTitle className="text-sm font-semibold text-slate-100">{t("dashboard.recentActivity")}</CardTitle>
                <p className="text-[11px] text-slate-500 mt-0.5">{t("dashboard.recentConversations")}</p>
              </div>
              <Link to="/conversations">
                <Button variant="ghost" size="sm" className="text-[11px] text-teal-400 hover:text-teal-300 gap-1 h-7 px-2" data-testid="link-all-conversations">
                  {t("dashboard.viewAll")} <ArrowRight className="w-3 h-3" />
                </Button>
              </Link>
            </CardHeader>

            <CardContent className="p-0">
              {convsLoading ? (
                <div className="px-5 py-3 space-y-1.5">
                  {[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-9 w-full rounded-lg bg-white/5" />)}
                </div>
              ) : !feedConvs.length ? (
                <div className="flex flex-col items-center justify-center py-10 gap-2" data-testid="empty-conversations">
                  <div className="w-12 h-12 rounded-2xl bg-teal-500/10 border border-teal-500/15 flex items-center justify-center">
                    <MessageSquare className="w-5 h-5 text-teal-400/40" />
                  </div>
                  <p className="text-xs text-slate-500">{t("dashboard.noConversations")}</p>
                  <Button size="sm" variant="outline" className="gap-1 border-teal-500/25 text-teal-400 hover:bg-teal-500/10 rounded-xl text-[11px] h-7"
                    onClick={() => navigate("/whatsapp")} data-testid="cta-connect-whatsapp">
                    <Smartphone className="w-3 h-3" />{t("dashboard.noConversationsCta")}
                  </Button>
                </div>
              ) : (
                <table className="w-full text-start border-collapse">
                  <thead className="bg-slate-900/80 border-b border-white/8">
                    <tr>
                      <th className="px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500 text-start">{t("dashboard.tableColUser")}</th>
                      <th className="px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500 text-start">{t("dashboard.tableColSender")}</th>
                      <th className="px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500 text-start hidden md:table-cell">{t("dashboard.tableColLastMsg")}</th>
                      <th className="px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500 text-start">{t("dashboard.tableColTime")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {feedConvs.map((c) => {
                      const isBot = c.lastMessage?.sender === "BOT";
                      return (
                        <tr key={c.id} className="hover:bg-white/5 transition-colors cursor-pointer" data-testid={`conv-feed-${c.id}`}>
                          <td className="px-5 py-2.5">
                            <Link to={`/conversations?id=${c.id}`} className="flex items-center gap-2 min-w-0">
                              <div className={`w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 border ${isBot ? "bg-teal-500/10 border-teal-500/15" : "bg-slate-700/40 border-white/8"}`}>
                                {isBot ? <Bot className="w-3 h-3 text-teal-400" /> : <User className="w-3 h-3 text-slate-400" />}
                              </div>
                              <span className="text-xs font-semibold text-slate-200 truncate max-w-32">{c.customer.name ?? c.customer.phone}</span>
                            </Link>
                          </td>
                          <td className="px-5 py-2.5">
                            <Badge className={`text-[9px] px-1.5 h-4 border-0 font-bold ${isBot ? "bg-teal-500/15 text-teal-400" : "bg-white/8 text-slate-400"}`}>
                              {isBot ? "AI" : t("dashboard.tableColSenderUser")}
                            </Badge>
                          </td>
                          <td className="px-5 py-2.5 hidden md:table-cell max-w-xs">
                            <span className="text-[11px] text-slate-500 truncate block">{c.lastMessage?.content ?? "—"}</span>
                          </td>
                          <td className="px-5 py-2.5 whitespace-nowrap">
                            <span className="text-[10px] text-slate-600 tabular-nums">
                              {c.updatedAt ? formatDistanceToNow(new Date(c.updatedAt), { addSuffix: true }) : "—"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>

          {/* Service Usage card + Quick Actions card — col-span-4, two stacked cards */}
          <div className="lg:col-span-4 flex flex-col gap-5">

            {/* Card 1 — Service Usage bars */}
            <Card className={GLASS}>
              <CardHeader className="pb-2 px-5 pt-4">
                <CardTitle className="text-sm font-semibold text-slate-100">{t("dashboard.serviceUsage")}</CardTitle>
                <p className="text-[11px] text-slate-500 mt-0.5">{t("dashboard.serviceUsageDesc")}</p>
              </CardHeader>
              <CardContent className="px-5 pb-5">
                {metricsLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-8 w-full bg-white/5 rounded-lg" />)}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {serviceStats.map((s) => (
                      <div key={s.labelKey}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[11px] text-slate-400 font-medium">{t(s.labelKey)}</span>
                          <span className="text-[11px] font-bold text-slate-200 tabular-nums">{fmt(s.value)}</span>
                        </div>
                        <Progress value={s.pct} className={`h-1.5 bg-white/5 ${SVC_PROGRESS_CLS[s.color] ?? "[&>div]:bg-teal-500"}`} />
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Card 2 — Quick Actions + token bar */}
            <Card className={GLASS}>
              <CardHeader className="pb-2 px-5 pt-4">
                <CardTitle className="text-sm font-semibold text-slate-100">{t("dashboard.quickActions")}</CardTitle>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {t("dashboard.estimatedRevenue")}:{" "}
                  <span className="text-slate-300 font-semibold">
                    {metricsLoading ? "…" : `${devisSettings?.currency ?? kpis?.currency ?? "EUR"} ${kpis?.estimatedCost ?? "0.00"}`}
                  </span>
                </p>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <div className="space-y-1.5">
                  {QUICK_ACTIONS.map((action) => (
                    <Button key={action.url} variant="ghost"
                      className="w-full flex items-center justify-start h-9 gap-2.5 px-3 border border-white/8 hover:border-teal-500/30 hover:bg-teal-500/8 rounded-xl transition-all duration-200"
                      onClick={() => navigate(action.url)}
                      data-testid={`quick-action-${action.url.replace("/", "")}`}>
                      <div className="w-5 h-5 rounded-lg bg-teal-500/10 border border-teal-500/15 flex items-center justify-center flex-shrink-0">
                        <action.icon className="w-3 h-3 text-teal-400" />
                      </div>
                      <span className="text-[11px] font-medium text-slate-300 truncate">{t(action.labelKey)}</span>
                      <ArrowRight className="w-3 h-3 text-slate-600 ms-auto flex-shrink-0" />
                    </Button>
                  ))}
                </div>
                <div className="mt-4 pt-3 border-t border-white/8">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Zap className="w-3 h-3 text-teal-400" />
                      {t("dashboard.tokensRemaining")}
                    </span>
                    <span className={`text-[11px] font-bold tabular-nums ${tokenPct > 80 ? "text-destructive" : "text-teal-400"}`}>
                      {fmt(kpis?.tokensRemaining ?? 0)}
                    </span>
                  </div>
                  <Progress value={tokenPct} className={`h-1.5 ${tokenPct > 80 ? "[&>div]:bg-destructive" : "[&>div]:bg-teal-500"}`} />
                  <p className="text-[10px] text-slate-600 mt-1 tabular-nums">{tokenPct}% {t("dashboard.ofLimit")}</p>
                </div>
              </CardContent>
            </Card>

          </div>

        </div>
      </div>
    </div>
  );
}
