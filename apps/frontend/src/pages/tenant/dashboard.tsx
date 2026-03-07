import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import {
  Smartphone, MessageSquare, Megaphone, Zap,
  TrendingUp, Bot, User, Hammer, FlaskConical,
  Mail, Users, ArrowRight, WifiOff, Wifi,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { type Tenant, type Campaign } from "@shared/schema";

interface ConversationWithCustomer {
  id: string;
  customerId: string;
  updatedAt: string;
  customer: { name: string | null; phone: string };
  lastMessage?: { sender: string; content: string; createdAt: string };
}

interface WhatsAppSession {
  id?: string;
  tenantId?: string;
  connected?: boolean;
  phone?: string | null;
  status?: string;
}

interface UsageSummary {
  estimatedCost?: number;
  currency?: string;
  totalMessages?: number;
  totalTokens?: number;
}

const PLAN_LIMITS: Record<string, number> = { FREE: 100_000, PRO: 10_000_000, BUSINESS: 100_000_000 };

const GLASS_CARD = "rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xl shadow-xl shadow-black/20 hover:border-white/15 hover:shadow-teal-500/5 transition-all duration-300";

function KpiCard({ icon: Icon, label, value, sub, loading, accentBg, accentIcon, children }: {
  icon: React.ElementType;
  label: string;
  value?: string | number;
  sub?: string;
  loading?: boolean;
  accentBg: string;
  accentIcon: string;
  children?: React.ReactNode;
}) {
  return (
    <Card className={GLASS_CARD}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3 mb-4">
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.18em] leading-tight pt-0.5">
            {label}
          </p>
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 border ${accentBg}`}>
            <Icon className={`w-5 h-5 ${accentIcon}`} />
          </div>
        </div>
        {loading ? (
          <Skeleton className="h-9 w-28 mb-1 bg-white/10" />
        ) : (
          <p className="text-3xl font-semibold tracking-tight text-white tabular-nums">{value}</p>
        )}
        {sub && <p className="text-xs text-slate-500 mt-1 font-mono">{sub}</p>}
        {children}
      </CardContent>
    </Card>
  );
}

const QUICK_ACTIONS = [
  { labelKey: "dashboard.connectWhatsApp", url: "/whatsapp",      icon: Smartphone },
  { labelKey: "dashboard.createDevis",     url: "/devis-builder", icon: Hammer },
  { labelKey: "dashboard.aiTest",          url: "/ai-test",       icon: FlaskConical },
  { labelKey: "dashboard.emailCampaign",   url: "/email",         icon: Mail },
  { labelKey: "dashboard.importContacts",  url: "/customers",     icon: Users },
] as const;

export default function Dashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const { data: tenant } = useQuery<Tenant>({ queryKey: ["/api/tenant"] });
  const { data: session, isLoading: sessionLoading } = useQuery<WhatsAppSession | null>({
    queryKey: ["/api/tenant/session"],
  });
  const { data: usage, isLoading: usageLoading } = useQuery<UsageSummary>({
    queryKey: ["/api/tenant/billing/usage-summary"],
  });
  const { data: conversations, isLoading: convsLoading } = useQuery<ConversationWithCustomer[]>({
    queryKey: ["/api/tenant/conversations"],
  });
  const { data: campaigns, isLoading: campsLoading } = useQuery<Campaign[]>({
    queryKey: ["/api/tenant/campaigns"],
  });

  const plan = tenant?.plan ?? "PRO";
  const tokenLimit = PLAN_LIMITS[plan as keyof typeof PLAN_LIMITS] ?? 10_000_000;
  const tokensUsed = tenant?.tokensUsed ?? 0;

  const tokenLimitBI = BigInt(tokenLimit);
  const tokensUsedBI = BigInt(tokensUsed);
  const remainingBI = tokenLimitBI > tokensUsedBI ? tokenLimitBI - tokensUsedBI : 0n;
  const tokenPct = tokenLimit > 0 ? Math.min(Number((tokensUsedBI * 100n) / tokenLimitBI), 100) : 0;

  const formatTokens = (n: bigint) => {
    const num = Number(n);
    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
    if (num >= 1_000) return `${(num / 1_000).toFixed(0)}k`;
    return num.toLocaleString();
  };

  const isConnected = (session as any)?.connected === true;
  const waPhone = (session as any)?.phone ?? null;
  const waStatus = sessionLoading
    ? "…"
    : isConnected
    ? t("dashboard.connected")
    : t("dashboard.disconnected");

  const estimatedRevenue = usage?.estimatedCost != null
    ? `${(usage.estimatedCost / 100).toFixed(2)} ${usage.currency ?? "CHF"}`
    : "—";

  return (
    <div className="relative overflow-auto h-full bg-slate-950">

      {/* ── Ambient glow blobs ────────────────────────────────────────── */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -left-24 w-[600px] h-[600px] bg-teal-500/8 rounded-full blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 w-[400px] h-[400px] bg-teal-400/5 rounded-full blur-[100px]"
      />

      <div className="relative max-w-[1400px] mx-auto px-6 py-6 space-y-6">

        {/* ── Header ─────────────────────────────────────────────────── */}
        <div className="flex items-start justify-between gap-4 flex-wrap pb-5 border-b border-white/8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white" data-testid="text-dashboard-title">
              {t("dashboard.title")}
            </h1>
            <p className="text-slate-400 text-sm mt-0.5">
              {t("dashboard.welcome")},{" "}
              <span className="font-semibold text-slate-200">{tenant?.name ?? "…"}</span>
            </p>
          </div>
          <Badge className="bg-teal-500/15 text-teal-400 border border-teal-500/25 px-3 py-1 text-xs font-bold tracking-widest">
            {plan}
          </Badge>
        </div>

        {/* ── KPI Cards ─────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <KpiCard
            icon={isConnected ? Wifi : WifiOff}
            label={t("dashboard.whatsappStatus")}
            value={waStatus}
            sub={waPhone ?? undefined}
            loading={sessionLoading}
            accentBg={isConnected ? "bg-emerald-500/15 border-emerald-500/20" : "bg-slate-700/40 border-white/8"}
            accentIcon={isConnected ? "text-emerald-400" : "text-slate-400"}
          >
            <div className="mt-3">
              <Link to="/whatsapp" data-testid="link-kpi-whatsapp">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-0 text-xs text-teal-400 hover:text-teal-300 gap-1 -ms-0.5"
                >
                  {t("dashboard.connectWhatsApp")}
                  <ArrowRight className="w-3 h-3" />
                </Button>
              </Link>
            </div>
          </KpiCard>

          <KpiCard
            icon={Zap}
            label={t("dashboard.tokensRemaining")}
            value={formatTokens(remainingBI)}
            loading={false}
            accentBg="bg-teal-500/15 border-teal-500/20"
            accentIcon="text-teal-400"
          >
            <div className="mt-2 space-y-1.5">
              <Progress
                value={tokenPct}
                className={`h-1 ${tokenPct > 80 ? "[&>div]:bg-destructive" : "[&>div]:bg-teal-500"}`}
              />
              <p className="text-[10px] text-slate-500 tabular-nums font-mono">
                {formatTokens(tokensUsedBI)} / {formatTokens(tokenLimitBI)} {t("dashboard.ofLimit")}
              </p>
            </div>
            <Link to="/billing" data-testid="link-kpi-tokens">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-0 text-xs text-teal-400 hover:text-teal-300 gap-1 -ms-0.5 mt-1"
              >
                {t("nav.billing")}
                <ArrowRight className="w-3 h-3" />
              </Button>
            </Link>
          </KpiCard>

          <KpiCard
            icon={TrendingUp}
            label={t("dashboard.estimatedRevenue")}
            value={estimatedRevenue}
            loading={usageLoading}
            accentBg="bg-amber-500/15 border-amber-500/20"
            accentIcon="text-amber-400"
          >
            <div className="mt-3">
              <Link to="/billing" data-testid="link-kpi-revenue">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-0 text-xs text-teal-400 hover:text-teal-300 gap-1 -ms-0.5"
                >
                  {t("nav.billing")}
                  <ArrowRight className="w-3 h-3" />
                </Button>
              </Link>
            </div>
          </KpiCard>
        </div>

        {/* ── Second row: Quick Actions + Activity ──────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Quick Actions — 1 col */}
          <Card className={GLASS_CARD}>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-slate-200 tracking-wide">
                {t("dashboard.quickActions")}
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-5">
              <div className="grid grid-cols-1 gap-2">
                {QUICK_ACTIONS.map((action) => (
                  <Button
                    key={action.url}
                    variant="ghost"
                    className="flex items-center justify-start h-10 gap-3 px-3 border border-white/8 hover:border-teal-500/30 hover:bg-teal-500/8 rounded-xl transition-all duration-200"
                    onClick={() => navigate(action.url)}
                    data-testid={`quick-action-${action.url.replace("/", "")}`}
                  >
                    <div className="w-7 h-7 rounded-lg bg-teal-500/10 border border-teal-500/15 flex items-center justify-center flex-shrink-0">
                      <action.icon className="w-3.5 h-3.5 text-teal-400" />
                    </div>
                    <span className="text-xs font-medium text-slate-300 truncate">{t(action.labelKey)}</span>
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Conversations + Campaigns — 2 cols */}
          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-6">

            {/* Recent Conversations */}
            <Card className={GLASS_CARD}>
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                <CardTitle className="text-sm font-semibold text-slate-200">
                  {t("dashboard.recentConversations")}
                </CardTitle>
                <Link to="/conversations">
                  <Button variant="ghost" size="sm" className="text-xs text-teal-400 hover:text-teal-300 gap-1 px-2" data-testid="link-all-conversations">
                    {t("dashboard.viewAll") ?? "View all"} <ArrowRight className="w-3 h-3" />
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                {convsLoading ? (
                  <div className="space-y-2.5">
                    {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full rounded-lg bg-white/5" />)}
                  </div>
                ) : !conversations?.length ? (
                  <div className="flex flex-col items-center justify-center py-10 gap-3" data-testid="empty-conversations">
                    <div className="w-14 h-14 rounded-2xl bg-teal-500/10 border border-teal-500/15 flex items-center justify-center">
                      <MessageSquare className="w-6 h-6 text-teal-400/50" />
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-medium text-slate-300">{t("dashboard.noConversations")}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 border-teal-500/25 text-teal-400 hover:bg-teal-500/10 hover:border-teal-500/40 rounded-xl"
                      onClick={() => navigate("/whatsapp")}
                      data-testid="cta-connect-whatsapp"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      {t("dashboard.noConversationsCta")}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {conversations.slice(0, 5).map((c) => (
                      <Link key={c.id} to={`/conversations?id=${c.id}`}>
                        <div
                          className="flex items-start gap-3 px-3 py-2.5 rounded-xl border border-white/6 bg-white/3 hover:bg-teal-500/5 hover:border-teal-500/15 transition-all cursor-pointer"
                          data-testid={`conv-preview-${c.id}`}
                        >
                          <div className="w-8 h-8 rounded-full bg-teal-500/15 border border-teal-500/20 flex items-center justify-center flex-shrink-0">
                            <span className="text-xs font-bold text-teal-400">
                              {(c.customer.name ?? c.customer.phone).charAt(0).toUpperCase()}
                            </span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-semibold truncate text-slate-200">{c.customer.name ?? c.customer.phone}</p>
                              <p className="text-[10px] text-slate-500 flex-shrink-0 tabular-nums">
                                {c.updatedAt ? formatDistanceToNow(new Date(c.updatedAt), { addSuffix: true }) : ""}
                              </p>
                            </div>
                            {c.lastMessage && (
                              <p className="text-xs text-slate-500 truncate flex items-center gap-1 mt-0.5">
                                {c.lastMessage.sender === "BOT" ? (
                                  <Bot className="w-3 h-3 flex-shrink-0 text-teal-400/60" />
                                ) : (
                                  <User className="w-3 h-3 flex-shrink-0 text-slate-500" />
                                )}
                                {c.lastMessage.content}
                              </p>
                            )}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Recent Campaigns */}
            <Card className={GLASS_CARD}>
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                <CardTitle className="text-sm font-semibold text-slate-200">
                  {t("dashboard.recentCampaigns")}
                </CardTitle>
                <Link to="/campaigns">
                  <Button variant="ghost" size="sm" className="text-xs text-teal-400 hover:text-teal-300 gap-1 px-2" data-testid="link-all-campaigns">
                    {t("dashboard.viewAll") ?? "View all"} <ArrowRight className="w-3 h-3" />
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                {campsLoading ? (
                  <div className="space-y-2.5">
                    {[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full rounded-lg bg-white/5" />)}
                  </div>
                ) : !campaigns?.length ? (
                  <div className="flex flex-col items-center justify-center py-10 gap-3" data-testid="empty-campaigns">
                    <div className="w-14 h-14 rounded-2xl bg-teal-500/10 border border-teal-500/15 flex items-center justify-center">
                      <Megaphone className="w-6 h-6 text-teal-400/50" />
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-medium text-slate-300">{t("dashboard.noCampaigns")}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 border-teal-500/25 text-teal-400 hover:bg-teal-500/10 hover:border-teal-500/40 rounded-xl"
                      onClick={() => navigate("/campaigns")}
                      data-testid="cta-create-campaign"
                    >
                      <Megaphone className="w-3.5 h-3.5" />
                      {t("dashboard.noCampaignsCta")}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {campaigns.slice(0, 5).map((c) => {
                      const pct = c.tasks ? Math.round((c.completed / c.tasks) * 100) : 0;
                      const isRunning = c.status === "RUNNING";
                      return (
                        <div
                          key={c.id}
                          className={`px-3 py-2.5 rounded-xl border transition-colors ${
                            isRunning
                              ? "border-teal-500/25 bg-teal-500/8 border-l-2 border-l-teal-500"
                              : "border-white/6 bg-white/3 hover:bg-white/5"
                          }`}
                          data-testid={`camp-row-${c.id}`}
                        >
                          <div className="flex items-center justify-between mb-1.5 gap-2">
                            <p className="text-sm font-semibold truncate text-slate-200">{c.name}</p>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              {c.tasks > 0 && (
                                <span className="text-[10px] text-slate-500 tabular-nums font-mono">
                                  {c.completed}/{c.tasks}
                                </span>
                              )}
                              <Badge
                                className={`text-[10px] px-2 h-4 capitalize font-semibold border-0 ${
                                  isRunning
                                    ? "bg-teal-500/20 text-teal-400"
                                    : c.status === "COMPLETED"
                                    ? "bg-emerald-500/15 text-emerald-400"
                                    : "bg-white/8 text-slate-400"
                                }`}
                              >
                                {c.status.toLowerCase()}
                              </Badge>
                            </div>
                          </div>
                          {c.tasks > 0 && (
                            <Progress
                              value={pct}
                              className={`h-1 ${isRunning ? "[&>div]:bg-teal-500" : "[&>div]:bg-slate-600"}`}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
