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
  WifiOff, Wifi, Bell, Search,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import type { Tenant } from "@shared/schema";

// ── Types ─────────────────────────────────────────────────────────────────────
interface ConversationWithCustomer {
  id: string;
  customerId: string;
  updatedAt: string;
  customer: { name: string | null; phone: string };
  lastMessage?: { sender: string; content: string; createdAt: string };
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

// ── Constants ─────────────────────────────────────────────────────────────────
const GLASS = "rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xl shadow-xl shadow-black/20 hover:border-white/15 hover:shadow-teal-500/5 transition-all duration-300";
const DONUT_COLORS      = ["#14b8a6", "#22c55e", "#475569"];
const DONUT_DOT_CLASSES = ["bg-teal-500", "bg-green-500", "bg-slate-500"];
const QUICK_ACTIONS = [
  { labelKey: "dashboard.connectWhatsApp", url: "/whatsapp",     icon: Smartphone },
  { labelKey: "dashboard.createDevis",     url: "/devis-builder", icon: Hammer },
  { labelKey: "dashboard.aiTest",          url: "/ai-test",       icon: FlaskConical },
  { labelKey: "dashboard.emailCampaign",   url: "/email",         icon: Mail },
  { labelKey: "dashboard.importContacts",  url: "/customers",     icon: Users },
] as const;

// ── Sub-components ────────────────────────────────────────────────────────────
function SkeletonCard() {
  return (
    <Card className={GLASS}>
      <CardContent className="p-5 space-y-3">
        <Skeleton className="h-3 w-20 bg-white/8" />
        <Skeleton className="h-9 w-28 bg-white/8" />
        <Skeleton className="h-2 w-full bg-white/8" />
      </CardContent>
    </Card>
  );
}
function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-950/90 border border-white/10 rounded-xl px-3 py-2 shadow-xl backdrop-blur-xl">
      <p className="text-[10px] text-slate-500 mb-1">{label}</p>
      <p className="text-sm font-bold text-teal-400">{payload[0].value}</p>
    </div>
  );
}
function DonutTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-950/90 border border-white/10 rounded-xl px-3 py-2 shadow-xl backdrop-blur-xl">
      <p className="text-xs font-semibold text-slate-200">{payload[0].name}: {payload[0].value}</p>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");

  const { data: tenant }                                      = useQuery<Tenant>({ queryKey: ["/api/tenant"] });
  const { data: session, isLoading: sessionLoading }          = useQuery<WhatsAppSession | null>({ queryKey: ["/api/tenant/session"] });
  const { data: metrics, isLoading: metricsLoading }          = useQuery<MetricsOverview>({ queryKey: ["/api/tenant/metrics/overview"] });
  const { data: conversations, isLoading: convsLoading }      = useQuery<ConversationWithCustomer[]>({ queryKey: ["/api/tenant/conversations"] });

  const plan        = tenant?.plan ?? "PRO";
  const isConnected = (session as any)?.connected === true;
  const waPhone     = (session as any)?.phone ?? null;

  const kpis        = metrics?.kpis;
  const tokensUsed  = kpis?.tokensUsed  ?? 0;
  const tokenPct    = kpis?.tokenLimitPct ?? 0;

  const fmt = (n: number) => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000)     return `${(n / 1_000).toFixed(0)}k`;
    return n.toLocaleString();
  };

  // Activity chart — prefer pre-computed server data, fallback to client-side
  const activityData = useMemo(() => {
    if (metrics?.charts.activity7d?.length) return metrics.charts.activity7d;
    const days: { label: string; date: string; value: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push({ date: d.toISOString().slice(0, 10), label: d.toLocaleDateString("en", { weekday: "short" }), value: 0 });
    }
    (conversations ?? []).forEach((c) => {
      const key  = new Date(c.updatedAt).toISOString().slice(0, 10);
      const slot = days.find((dd) => dd.date === key);
      if (slot) slot.value++;
    });
    return days;
  }, [metrics, conversations]);

  // Campaign donut — translate the server names
  const donutData = useMemo(() => {
    const breakdown = metrics?.charts.campaignBreakdown;
    if (!breakdown?.length) return [];
    const nameMap: Record<string, string> = {
      Running:   t("dashboard.running"),
      Completed: t("dashboard.completed"),
      Other:     t("dashboard.draft"),
    };
    return breakdown
      .map((d) => ({ name: nameMap[d.name] ?? d.name, value: d.value }))
      .filter((d) => d.value > 0);
  }, [metrics, t]);

  // Filtered conversations for activity feed
  const filteredConvs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations?.slice(0, 6) ?? [];
    return (conversations ?? [])
      .filter((c) =>
        (c.customer.name ?? c.customer.phone).toLowerCase().includes(q) ||
        c.lastMessage?.content.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [conversations, search]);

  return (
    <div className="relative overflow-auto h-full bg-slate-950">

      {/* Ambient glow blobs */}
      <div aria-hidden="true" className="pointer-events-none absolute -top-32 -left-24 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl opacity-60" />
      <div aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-80 h-80 bg-teal-400/8 rounded-full blur-3xl opacity-50" />

      <div className="relative max-w-[1400px] mx-auto px-6 py-6 space-y-6">

        {/* ── HEADER ──────────────────────────────────────────────────── */}
        <div className="flex items-center gap-4 flex-wrap border-b border-white/8 pb-5">
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-white" data-testid="text-dashboard-title">
              {t("dashboard.title")}
            </h1>
            <p className="text-slate-400 text-sm mt-0.5">
              {t("dashboard.welcome")},{" "}
              <span className="font-semibold text-slate-200">{tenant?.name ?? "…"}</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute start-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500 pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("dashboard.searchPlaceholder")}
                className="h-9 ps-8 w-52 text-xs bg-white/5 border-white/10 focus-visible:ring-1 focus-visible:ring-teal-500/40 text-slate-300 placeholder:text-slate-600 rounded-xl"
                data-testid="input-dashboard-search"
              />
            </div>
            <button
              className="w-9 h-9 rounded-xl bg-white/5 border border-white/8 flex items-center justify-center text-slate-400 hover:text-slate-200 hover:bg-white/10 transition-colors"
              data-testid="button-notifications"
            >
              <Bell className="w-4 h-4" />
            </button>
            <Badge className="bg-teal-500/15 text-teal-400 border border-teal-500/25 px-3 py-1 text-xs font-bold tracking-widest">
              {plan}
            </Badge>
          </div>
        </div>

        {/* ── ROW 1 — KPI CARDS ───────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">

          {/* 1 — WhatsApp Status */}
          {sessionLoading ? <SkeletonCard /> : (
            <Card className={GLASS} data-testid="kpi-whatsapp">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.18em] leading-snug pt-0.5">
                    {t("dashboard.whatsappStatus")}
                  </p>
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border ${isConnected ? "bg-emerald-500/15 border-emerald-500/25 shadow-md shadow-emerald-500/20" : "bg-slate-700/40 border-white/8"}`}>
                    {isConnected ? <Wifi className="w-4 h-4 text-emerald-400" /> : <WifiOff className="w-4 h-4 text-slate-400" />}
                  </div>
                </div>
                <p className="text-2xl font-bold text-white tabular-nums truncate mb-1">{waPhone ?? "—"}</p>
                <Badge className={`text-[10px] px-1.5 h-4 border-0 font-semibold ${isConnected ? "bg-emerald-500/15 text-emerald-400" : "bg-slate-700/40 text-slate-400"}`}>
                  {isConnected ? t("dashboard.connected") : t("dashboard.disconnected")}
                </Badge>
                <Link to="/whatsapp" data-testid="link-kpi-whatsapp">
                  <Button variant="ghost" size="sm" className="h-7 px-0 text-[11px] text-teal-400 hover:text-teal-300 gap-1 -ms-0.5 mt-2">
                    {t("dashboard.connectWhatsApp")} <ArrowRight className="w-3 h-3" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )}

          {/* 2 — Conversations */}
          {metricsLoading ? <SkeletonCard /> : (
            <Card className={GLASS} data-testid="kpi-conversations">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.18em] leading-snug pt-0.5">
                    {t("dashboard.metrics.conversations")}
                  </p>
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border bg-blue-500/15 border-blue-500/25 shadow-md shadow-blue-500/20">
                    <MessageSquare className="w-4 h-4 text-blue-400" />
                  </div>
                </div>
                <p className="text-3xl font-bold text-white tabular-nums mb-1">{kpis?.activeConversations ?? 0}</p>
                <p className="text-[10px] text-slate-500 mb-2">{fmt(kpis?.messagesUsed ?? 0)} {t("dashboard.messages")}</p>
                <Progress value={Math.min(((kpis?.messagesUsed ?? 0) / 5000) * 100, 100)} className="h-1 [&>div]:bg-blue-500" />
                <Link to="/conversations" data-testid="link-kpi-conversations">
                  <Button variant="ghost" size="sm" className="h-7 px-0 text-[11px] text-teal-400 hover:text-teal-300 gap-1 -ms-0.5 mt-2">
                    {t("dashboard.viewAll")} <ArrowRight className="w-3 h-3" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )}

          {/* 3 — Campaigns */}
          {metricsLoading ? <SkeletonCard /> : (
            <Card className={GLASS} data-testid="kpi-campaigns">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.18em] leading-snug pt-0.5">
                    {t("dashboard.metrics.campaigns")}
                  </p>
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border bg-violet-500/15 border-violet-500/25 shadow-md shadow-violet-500/20">
                    <Megaphone className="w-4 h-4 text-violet-400" />
                  </div>
                </div>
                <p className="text-3xl font-bold text-white tabular-nums mb-1">{kpis?.totalCampaigns ?? 0}</p>
                <p className="text-[10px] text-slate-500 mb-2">
                  {metrics?.charts.campaignBreakdown.find(b => b.name === "Running")?.value ?? 0} {t("dashboard.running")}
                </p>
                <Progress
                  value={kpis?.totalCampaigns ? Math.min((metrics?.charts.campaignBreakdown.find(b => b.name === "Running")?.value ?? 0) / kpis.totalCampaigns * 100, 100) : 0}
                  className="h-1 [&>div]:bg-violet-500"
                />
                <Link to="/campaigns" data-testid="link-kpi-campaigns">
                  <Button variant="ghost" size="sm" className="h-7 px-0 text-[11px] text-teal-400 hover:text-teal-300 gap-1 -ms-0.5 mt-2">
                    {t("dashboard.viewAll")} <ArrowRight className="w-3 h-3" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )}

          {/* 4 — Devis */}
          {metricsLoading ? <SkeletonCard /> : (
            <Card className={GLASS} data-testid="kpi-devis">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.18em] leading-snug pt-0.5">
                    {t("dashboard.kpis.devisThisMonth")}
                  </p>
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border bg-amber-500/15 border-amber-500/25 shadow-md shadow-amber-500/20">
                    <Hammer className="w-4 h-4 text-amber-400" />
                  </div>
                </div>
                <p className="text-3xl font-bold text-white tabular-nums mb-1">{kpis?.devisThisMonth ?? 0}</p>
                <p className="text-[10px] text-slate-500 mb-2">
                  {kpis?.currency ?? "EUR"} {kpis?.devisRevenueThisMonth ?? "0.00"} {t("dashboard.kpis.devisRevenue").toLowerCase()}
                </p>
                <Progress
                  value={kpis?.devisTotal ? Math.min((kpis.devisThisMonth / kpis.devisTotal) * 100, 100) : 0}
                  className="h-1 [&>div]:bg-amber-500"
                />
                <Link to="/devis" data-testid="link-kpi-devis">
                  <Button variant="ghost" size="sm" className="h-7 px-0 text-[11px] text-teal-400 hover:text-teal-300 gap-1 -ms-0.5 mt-2">
                    {t("dashboard.viewAll")} <ArrowRight className="w-3 h-3" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )}

          {/* 5 — AI Credits */}
          {metricsLoading ? <SkeletonCard /> : (
            <Card className={GLASS} data-testid="kpi-ai-credits">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.18em] leading-snug pt-0.5">
                    {t("dashboard.tokensRemaining")}
                  </p>
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border bg-teal-500/15 border-teal-500/25 shadow-md shadow-teal-500/20">
                    <Zap className="w-4 h-4 text-teal-400" />
                  </div>
                </div>
                <p className="text-3xl font-bold text-white tabular-nums mb-1">{fmt(kpis?.tokensRemaining ?? 0)}</p>
                <p className="text-[10px] text-slate-500 mb-2 tabular-nums">{tokenPct}% {t("dashboard.ofLimit")}</p>
                <Progress
                  value={tokenPct}
                  className={`h-1 ${tokenPct > 80 ? "[&>div]:bg-destructive" : "[&>div]:bg-teal-500"}`}
                />
                <p className="text-[10px] text-slate-600 mt-2 tabular-nums">
                  ~{kpis?.currency ?? "EUR"} {kpis?.estimatedCost ?? "0.00"} {t("dashboard.usage").toLowerCase()}
                </p>
              </CardContent>
            </Card>
          )}

        </div>

        {/* ── ROW 2 — CHARTS ──────────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Activity area chart — 2/3 */}
          <Card className={`lg:col-span-2 ${GLASS}`}>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2 px-6 pt-5">
              <div>
                <CardTitle className="text-base font-semibold text-slate-100">{t("dashboard.activityChart")}</CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">{t("dashboard.conversations7d")}</p>
              </div>
              <Badge className="bg-teal-500/15 text-teal-400 border border-teal-500/25 text-[10px] px-2 h-5">7d</Badge>
            </CardHeader>
            <CardContent className="px-2 pb-4">
              {metricsLoading ? (
                <Skeleton className="h-48 w-full rounded-xl bg-white/5" />
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={activityData} margin={{ top: 8, right: 16, left: -24, bottom: 0 }}>
                    <defs>
                      <linearGradient id="tealGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%"  stopColor="#14b8a6" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#14b8a6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: "#475569", fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: "#475569", fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="#14b8a6"
                      strokeWidth={2}
                      fill="url(#tealGrad)"
                      dot={false}
                      activeDot={{ r: 4, fill: "#14b8a6", stroke: "#0f172a", strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          {/* Campaign donut — 1/3 */}
          <Card className={GLASS}>
            <CardHeader className="pb-2 px-6 pt-5">
              <CardTitle className="text-base font-semibold text-slate-100">{t("dashboard.campaignStatus")}</CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">{t("dashboard.metrics.campaigns")}</p>
            </CardHeader>
            <CardContent className="px-6 pb-5">
              {metricsLoading ? (
                <Skeleton className="h-40 w-full rounded-xl bg-white/5" />
              ) : !donutData.length ? (
                <div className="flex flex-col items-center justify-center h-40 gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-teal-500/10 border border-teal-500/15 flex items-center justify-center">
                    <Megaphone className="w-6 h-6 text-teal-400/40" />
                  </div>
                  <p className="text-xs text-slate-500 text-center">{t("dashboard.noCampaigns")}</p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1.5 border-teal-500/25 text-teal-400 hover:bg-teal-500/10 rounded-xl text-xs"
                    onClick={() => navigate("/campaigns")}
                    data-testid="cta-create-campaign-donut"
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                    {t("dashboard.noCampaignsCta")}
                  </Button>
                </div>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height={140}>
                    <PieChart>
                      <Pie data={donutData} cx="50%" cy="50%" innerRadius={42} outerRadius={62} paddingAngle={3} dataKey="value">
                        {donutData.map((_, i) => (
                          <Cell key={i} fill={DONUT_COLORS[i % DONUT_COLORS.length]} stroke="transparent" />
                        ))}
                      </Pie>
                      <Tooltip content={<DonutTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="space-y-2 mt-2">
                    {donutData.map((d, i) => (
                      <div key={d.name} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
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

        {/* ── ROW 3 — ACTIVITY FEED + QUICK ACTIONS ───────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Recent conversations — 2/3 */}
          <Card className={`lg:col-span-2 ${GLASS}`}>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3 px-6 pt-5">
              <div>
                <CardTitle className="text-base font-semibold text-slate-100">{t("dashboard.recentActivity")}</CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">{t("dashboard.recentConversations")}</p>
              </div>
              <Link to="/conversations">
                <Button variant="ghost" size="sm" className="text-xs text-teal-400 hover:text-teal-300 gap-1 px-2" data-testid="link-all-conversations">
                  {t("dashboard.viewAll")} <ArrowRight className="w-3 h-3" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              {convsLoading ? (
                <div className="px-6 pb-4 space-y-2">
                  {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full rounded-lg bg-white/5" />)}
                </div>
              ) : !filteredConvs.length ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3" data-testid="empty-conversations">
                  <div className="w-14 h-14 rounded-2xl bg-teal-500/10 border border-teal-500/15 flex items-center justify-center">
                    <MessageSquare className="w-6 h-6 text-teal-400/40" />
                  </div>
                  <p className="text-sm text-slate-500">{t("dashboard.noConversations")}</p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1.5 border-teal-500/25 text-teal-400 hover:bg-teal-500/10 rounded-xl"
                    onClick={() => navigate("/whatsapp")}
                    data-testid="cta-connect-whatsapp"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    {t("dashboard.noConversationsCta")}
                  </Button>
                </div>
              ) : (
                <div className="px-4 pb-4 space-y-2">
                  {filteredConvs.map((c) => {
                    const isBot = c.lastMessage?.sender === "BOT";
                    return (
                      <Link key={c.id} to={`/conversations?id=${c.id}`}>
                        <div
                          className="flex items-start gap-3 p-3 rounded-xl border border-white/5 bg-white/5 hover:bg-teal-500/5 hover:border-teal-500/15 transition-all cursor-pointer"
                          data-testid={`conv-feed-${c.id}`}
                        >
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 border ${isBot ? "bg-teal-500/10 border-teal-500/15 shadow-sm shadow-teal-500/20" : "bg-slate-700/40 border-white/8"}`}>
                            {isBot ? <Bot className="w-4 h-4 text-teal-400" /> : <User className="w-4 h-4 text-slate-400" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <p className="text-sm font-semibold text-slate-200 truncate">
                                {c.customer.name ?? c.customer.phone}
                              </p>
                              <div className="flex items-center gap-1.5 flex-shrink-0">
                                <span className="text-[10px] text-slate-600 tabular-nums whitespace-nowrap">
                                  {c.updatedAt ? formatDistanceToNow(new Date(c.updatedAt), { addSuffix: true }) : ""}
                                </span>
                                <Badge className={`text-[10px] px-1.5 h-4 border-0 font-semibold ${isBot ? "bg-teal-500/15 text-teal-400" : "bg-white/8 text-slate-400"}`}>
                                  {isBot ? "AI" : t("dashboard.tableColSenderUser")}
                                </Badge>
                              </div>
                            </div>
                            {c.lastMessage
                              ? <p className="text-xs text-slate-500 truncate">{c.lastMessage.content}</p>
                              : <p className="text-xs text-slate-600 italic">{t("dashboard.noConversations")}</p>}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Quick Actions — 1/3 */}
          <Card className={GLASS}>
            <CardHeader className="pb-3 px-6 pt-5">
              <CardTitle className="text-base font-semibold text-slate-100">{t("dashboard.quickActions")}</CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                {t("dashboard.estimatedRevenue")}:{" "}
                <span className="text-slate-300 font-semibold">
                  {metricsLoading ? "…" : `${kpis?.currency ?? "EUR"} ${kpis?.estimatedCost ?? "0.00"}`}
                </span>
              </p>
            </CardHeader>
            <CardContent className="px-4 pb-5">
              <div className="space-y-2">
                {QUICK_ACTIONS.map((action) => (
                  <Button
                    key={action.url}
                    variant="ghost"
                    className="w-full flex items-center justify-start h-10 gap-3 px-3 border border-white/8 hover:border-teal-500/30 hover:bg-teal-500/8 rounded-xl transition-all duration-200"
                    onClick={() => navigate(action.url)}
                    data-testid={`quick-action-${action.url.replace("/", "")}`}
                  >
                    <div className="w-7 h-7 rounded-lg bg-teal-500/10 border border-teal-500/15 flex items-center justify-center flex-shrink-0">
                      <action.icon className="w-3.5 h-3.5 text-teal-400" />
                    </div>
                    <span className="text-xs font-medium text-slate-300 truncate">{t(action.labelKey)}</span>
                    <ArrowRight className="w-3 h-3 text-slate-600 ms-auto flex-shrink-0" />
                  </Button>
                ))}
              </div>
              {/* Customer count footer */}
              <div className="mt-4 pt-4 border-t border-white/8">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/15 flex items-center justify-center">
                      <Users className="w-3.5 h-3.5 text-amber-400" />
                    </div>
                    <span className="text-xs text-slate-400">{t("dashboard.kpis.customers")}</span>
                  </div>
                  <span className="text-sm font-bold text-white tabular-nums">
                    {metricsLoading ? "…" : (kpis?.totalCustomers ?? "—")}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

        </div>
      </div>
    </div>
  );
}
