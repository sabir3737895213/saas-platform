import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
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
  WifiOff, Wifi, Bell, Search, TrendingUp, TrendingDown,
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
interface WhatsAppSession { connected?: boolean; phone?: string | null }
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
const GLASS      = "rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xl shadow-xl shadow-black/20 hover:border-white/15 hover:shadow-teal-500/5 transition-all duration-300";
const DONUT_COLORS      = ["#14b8a6", "#22c55e", "#475569"];
const DONUT_DOT_CLASSES = ["bg-teal-500", "bg-green-500", "bg-slate-500"];

const SVC_PROGRESS_CLS: Record<string, string> = {
  "bg-teal-500":   "[&>div]:bg-teal-500",
  "bg-blue-500":   "[&>div]:bg-blue-500",
  "bg-violet-500": "[&>div]:bg-violet-500",
  "bg-amber-500":  "[&>div]:bg-amber-500",
  "bg-emerald-500":"[&>div]:bg-emerald-500",
};

const QUICK_ACTIONS = [
  { labelKey: "dashboard.connectWhatsApp", url: "/whatsapp",     icon: Smartphone },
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
    <Card className={GLASS}>
      <CardContent className="p-4 space-y-2">
        <Skeleton className="h-2.5 w-16 bg-white/8" />
        <Skeleton className="h-8 w-24 bg-white/8" />
        <Skeleton className="h-1.5 w-full bg-white/8" />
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
  const { t }      = useTranslation();
  const navigate   = useNavigate();
  const [search, setSearch] = useState("");

  const { data: tenant }                                = useQuery<Tenant>({ queryKey: ["/api/tenant"] });
  const { data: session,  isLoading: sessionLoading }  = useQuery<WhatsAppSession | null>({ queryKey: ["/api/tenant/session"] });
  const { data: metrics,  isLoading: metricsLoading }  = useQuery<MetricsOverview>({ queryKey: ["/api/tenant/metrics/overview"] });
  const { data: convs,    isLoading: convsLoading }    = useQuery<ConvItem[]>({ queryKey: ["/api/tenant/conversations"] });

  const plan        = tenant?.plan ?? "PRO";
  const kpis        = metrics?.kpis;
  const isConnected = (session as any)?.connected === true;
  const waPhone     = (session as any)?.phone ?? null;
  const tokenPct    = kpis?.tokenLimitPct ?? 0;

  // Activity chart
  const activityData = useMemo(() => {
    if (metrics?.charts.activity7d?.length) return metrics.charts.activity7d;
    const days: { label: string; date: string; value: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      days.push({ date: d.toISOString().slice(0, 10), label: d.toLocaleDateString("en", { weekday: "short" }), value: 0 });
    }
    (convs ?? []).forEach((c) => {
      const key = new Date(c.updatedAt).toISOString().slice(0, 10);
      const slot = days.find((d) => d.date === key);
      if (slot) slot.value++;
    });
    return days;
  }, [metrics, convs]);

  // Campaign donut (translated names)
  const donutData = useMemo(() => {
    const map: Record<string, string> = { Running: t("dashboard.running"), Completed: t("dashboard.completed"), Other: t("dashboard.draft") };
    return (metrics?.charts.campaignBreakdown ?? [])
      .map((d) => ({ name: map[d.name] ?? d.name, value: d.value }))
      .filter((d) => d.value > 0);
  }, [metrics, t]);

  // Filtered conversation feed (10 items)
  const feedConvs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const source = convs ?? [];
    const filtered = q
      ? source.filter((c) => (c.customer.name ?? c.customer.phone).toLowerCase().includes(q) || c.lastMessage?.content.toLowerCase().includes(q))
      : source;
    return filtered.slice(0, 10);
  }, [convs, search]);

  // Service usage bars (normalised)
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

  return (
    <div className="relative overflow-auto h-full bg-slate-950">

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
          </div>
        </div>

        {/* ── ROW 1 — 6 KPI CARDS ─────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">

          {/* 1 — WhatsApp */}
          {sessionLoading ? <KpiSkeleton /> : (
            <Card className={GLASS} data-testid="kpi-whatsapp">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">{t("dashboard.kpis.whatsappProfiles")}</p>
                  {isConnected ? <TrendingUp className="w-3.5 h-3.5 text-emerald-400" /> : <TrendingDown className="w-3.5 h-3.5 text-slate-600" />}
                </div>
                <p className={`text-2xl font-bold tabular-nums truncate mb-2 ${isConnected ? "text-emerald-400" : "text-slate-500"}`}>
                  {waPhone ?? "—"}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <Progress value={isConnected ? 100 : 0} className="h-1 flex-1 [&>div]:bg-emerald-500" />
                  <span className="text-[10px] font-bold text-slate-500 tabular-nums w-8 text-end">
                    {isConnected ? "ON" : "OFF"}
                  </span>
                </div>
                <p className="text-[10px] text-slate-600 mt-1.5">
                  {isConnected ? t("dashboard.connected") : t("dashboard.disconnected")}
                </p>
              </CardContent>
            </Card>
          )}

          {/* 2 — Conversations */}
          {metricsLoading ? <KpiSkeleton /> : (
            <Card className={GLASS} data-testid="kpi-conversations">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">{t("dashboard.metrics.conversations")}</p>
                  <TrendingUp className="w-3.5 h-3.5 text-blue-400" />
                </div>
                <p className="text-2xl font-bold tabular-nums text-blue-400 mb-2">{fmt(kpis?.activeConversations ?? 0)}</p>
                <div className="flex items-center justify-between gap-2">
                  <Progress value={Math.min(((kpis?.activeConversations ?? 0) / 100) * 100, 100)} className="h-1 flex-1 [&>div]:bg-blue-500" />
                  <span className="text-[10px] font-bold text-blue-400 tabular-nums w-8 text-end">
                    {Math.min(kpis?.activeConversations ?? 0, 100)}%
                  </span>
                </div>
                <p className="text-[10px] text-slate-600 mt-1.5">{fmt(kpis?.messagesUsed ?? 0)} {t("dashboard.messages")}</p>
              </CardContent>
            </Card>
          )}

          {/* 3 — Campaigns */}
          {metricsLoading ? <KpiSkeleton /> : (
            <Card className={GLASS} data-testid="kpi-campaigns">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">{t("dashboard.metrics.campaigns")}</p>
                  <Megaphone className="w-3.5 h-3.5 text-violet-400" />
                </div>
                <p className="text-2xl font-bold tabular-nums text-violet-400 mb-2">{fmt(kpis?.totalCampaigns ?? 0)}</p>
                <div className="flex items-center justify-between gap-2">
                  <Progress
                    value={kpis?.totalCampaigns
                      ? Math.min(((metrics?.charts.campaignBreakdown.find(b => b.name === "Running")?.value ?? 0) / kpis.totalCampaigns) * 100, 100)
                      : 0}
                    className="h-1 flex-1 [&>div]:bg-violet-500"
                  />
                  <span className="text-[10px] font-bold text-violet-400 tabular-nums w-8 text-end">
                    {metrics?.charts.campaignBreakdown.find(b => b.name === "Running")?.value ?? 0}
                  </span>
                </div>
                <p className="text-[10px] text-slate-600 mt-1.5">{t("dashboard.running")}</p>
              </CardContent>
            </Card>
          )}

          {/* 4 — Devis count */}
          {metricsLoading ? <KpiSkeleton /> : (
            <Card className={GLASS} data-testid="kpi-devis-count">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">{t("dashboard.kpis.devisThisMonth")}</p>
                  <Hammer className="w-3.5 h-3.5 text-amber-400" />
                </div>
                <p className="text-2xl font-bold tabular-nums text-amber-400 mb-2">{fmt(kpis?.devisThisMonth ?? 0)}</p>
                <div className="flex items-center justify-between gap-2">
                  <Progress
                    value={kpis?.devisTotal ? Math.min((kpis.devisThisMonth / kpis.devisTotal) * 100, 100) : 0}
                    className="h-1 flex-1 [&>div]:bg-amber-500"
                  />
                  <span className="text-[10px] font-bold text-amber-400 tabular-nums w-8 text-end">
                    {kpis?.devisTotal ? Math.round((kpis.devisThisMonth / kpis.devisTotal) * 100) : 0}%
                  </span>
                </div>
                <p className="text-[10px] text-slate-600 mt-1.5">{kpis?.devisTotal ?? 0} {t("dashboard.viewAll").toLowerCase()}</p>
              </CardContent>
            </Card>
          )}

          {/* 5 — Devis Revenue */}
          {metricsLoading ? <KpiSkeleton /> : (
            <Card className={GLASS} data-testid="kpi-devis-revenue">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">{t("dashboard.kpis.devisRevenue")}</p>
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                </div>
                <p className="text-2xl font-bold tabular-nums text-emerald-400 mb-2 truncate">
                  {kpis?.devisRevenueThisMonth ?? "0.00"}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <Progress value={parseFloat(kpis?.devisRevenueThisMonth ?? "0") > 0 ? 72 : 0} className="h-1 flex-1 [&>div]:bg-emerald-500" />
                  <span className="text-[10px] font-bold text-emerald-400 tabular-nums w-8 text-end">
                    {kpis?.currency ?? "EUR"}
                  </span>
                </div>
                <p className="text-[10px] text-slate-600 mt-1.5">{t("dashboard.metrics.thisMonth")}</p>
              </CardContent>
            </Card>
          )}

          {/* 6 — AI Tokens */}
          {metricsLoading ? <KpiSkeleton /> : (
            <Card className={GLASS} data-testid="kpi-ai-tokens">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">{t("dashboard.kpis.aiTokens")}</p>
                  <Zap className="w-3.5 h-3.5 text-teal-400" />
                </div>
                <p className={`text-2xl font-bold tabular-nums mb-2 ${tokenPct > 80 ? "text-destructive" : "text-teal-400"}`}>
                  {fmt(kpis?.tokensUsed ?? 0)}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <Progress value={tokenPct} className={`h-1 flex-1 ${tokenPct > 80 ? "[&>div]:bg-destructive" : "[&>div]:bg-teal-500"}`} />
                  <span className={`text-[10px] font-bold tabular-nums w-8 text-end ${tokenPct > 80 ? "text-destructive" : "text-teal-400"}`}>
                    {tokenPct}%
                  </span>
                </div>
                <p className="text-[10px] text-slate-600 mt-1.5">
                  {t("dashboard.kpis.aiCost")} {kpis?.currency ?? "EUR"} {kpis?.estimatedCost ?? "0.00"}
                </p>
              </CardContent>
            </Card>
          )}

        </div>

        {/* ── ROW 2 — MAIN CHART (8) + DONUT (4) ─────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">

          {/* Activity chart — col-span-8 */}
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

        {/* ── ROW 3 — ACTIVITY FEED + SERVICE USAGE + QUICK ACTIONS ───── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

          {/* Activity Feed */}
          <Card className={GLASS}>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2 px-5 pt-4">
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
                <div className="px-5 pb-4 space-y-1.5">
                  {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-10 w-full rounded-lg bg-white/5" />)}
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
                <div className="px-3 pb-3 space-y-1">
                  {feedConvs.map((c) => {
                    const isBot = c.lastMessage?.sender === "BOT";
                    return (
                      <Link key={c.id} to={`/conversations?id=${c.id}`}>
                        <div className="flex items-center gap-2.5 px-2 py-2 rounded-xl hover:bg-teal-500/5 hover:border-teal-500/15 border border-transparent transition-all cursor-pointer"
                          data-testid={`conv-feed-${c.id}`}>
                          <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 border ${isBot ? "bg-teal-500/10 border-teal-500/15" : "bg-slate-700/40 border-white/8"}`}>
                            {isBot ? <Bot className="w-3.5 h-3.5 text-teal-400" /> : <User className="w-3.5 h-3.5 text-slate-400" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <p className="text-xs font-semibold text-slate-200 truncate">{c.customer.name ?? c.customer.phone}</p>
                              <span className="text-[10px] text-slate-600 flex-shrink-0">
                                {c.updatedAt ? formatDistanceToNow(new Date(c.updatedAt), { addSuffix: true }) : ""}
                              </span>
                            </div>
                            {c.lastMessage && <p className="text-[11px] text-slate-500 truncate">{c.lastMessage.content}</p>}
                          </div>
                          <Badge className={`text-[9px] px-1 h-4 border-0 font-bold flex-shrink-0 ${isBot ? "bg-teal-500/15 text-teal-400" : "bg-white/8 text-slate-400"}`}>
                            {isBot ? "AI" : t("dashboard.tableColSenderUser")}
                          </Badge>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Service Usage — horizontal bars */}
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
                        <span className="text-xs text-slate-300 font-medium">{t(s.labelKey)}</span>
                        <span className="text-xs font-bold text-slate-200 tabular-nums">{fmt(s.value)}</span>
                      </div>
                      <Progress value={s.pct} className={`h-2 bg-white/5 ${SVC_PROGRESS_CLS[s.color] ?? "[&>div]:bg-teal-500"}`} />
                    </div>
                  ))}
                </div>
              )}

              {/* Customer stat footer */}
              <div className="mt-4 pt-3 border-t border-white/8 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-amber-500/10 border border-amber-500/15 flex items-center justify-center">
                    <Users className="w-3 h-3 text-amber-400" />
                  </div>
                  <span className="text-[11px] text-slate-400">{t("dashboard.kpis.customers")}</span>
                </div>
                <span className="text-sm font-bold text-white tabular-nums">{metricsLoading ? "…" : (kpis?.totalCustomers ?? "—")}</span>
              </div>
            </CardContent>
          </Card>

          {/* Quick Actions */}
          <Card className={GLASS}>
            <CardHeader className="pb-2 px-5 pt-4">
              <CardTitle className="text-sm font-semibold text-slate-100">{t("dashboard.quickActions")}</CardTitle>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {t("dashboard.estimatedRevenue")}:{" "}
                <span className="text-slate-300 font-semibold">
                  {metricsLoading ? "…" : `${kpis?.currency ?? "EUR"} ${kpis?.estimatedCost ?? "0.00"}`}
                </span>
              </p>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <div className="space-y-2">
                {QUICK_ACTIONS.map((action) => (
                  <Button key={action.url} variant="ghost"
                    className="w-full flex items-center justify-start h-10 gap-3 px-3 border border-white/8 hover:border-teal-500/30 hover:bg-teal-500/8 rounded-xl transition-all duration-200"
                    onClick={() => navigate(action.url)}
                    data-testid={`quick-action-${action.url.replace("/", "")}`}>
                    <div className="w-6 h-6 rounded-lg bg-teal-500/10 border border-teal-500/15 flex items-center justify-center flex-shrink-0">
                      <action.icon className="w-3 h-3 text-teal-400" />
                    </div>
                    <span className="text-xs font-medium text-slate-300 truncate">{t(action.labelKey)}</span>
                    <ArrowRight className="w-3 h-3 text-slate-600 ms-auto flex-shrink-0" />
                  </Button>
                ))}
              </div>

              {/* Token bar */}
              <div className="mt-4 pt-3 border-t border-white/8">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] text-slate-400">{t("dashboard.tokensRemaining")}</span>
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
  );
}
