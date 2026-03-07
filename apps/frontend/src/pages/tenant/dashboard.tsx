import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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

function KpiCard({ icon: Icon, label, value, sub, loading, accent, children }: {
  icon: React.ElementType;
  label: string;
  value?: string | number;
  sub?: string;
  loading?: boolean;
  accent?: string;
  children?: React.ReactNode;
}) {
  return (
    <Card className="rounded-xl border-white/8 hover:border-primary/35 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3 mb-3">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-widest leading-tight">{label}</p>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm ${accent ?? "bg-primary/10"}`}>
            <Icon className={`w-5 h-5 ${accent ? "text-white" : "text-primary"}`} />
          </div>
        </div>
        {loading ? (
          <Skeleton className="h-9 w-28 mb-1" />
        ) : (
          <p className="text-3xl font-bold tabular-nums tracking-tight">{value}</p>
        )}
        {sub && <p className="text-xs text-muted-foreground mt-1 font-mono">{sub}</p>}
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
    <div className="p-6 space-y-6 overflow-auto h-full">

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap pb-2 border-b border-white/5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-dashboard-title">
            {t("dashboard.title")}
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            {t("dashboard.welcome")},{" "}
            <span className="font-semibold text-foreground">{tenant?.name ?? "…"}</span>
          </p>
        </div>
        <Badge className="bg-primary/15 text-primary border-primary/25 px-3 py-1 text-xs font-bold tracking-wider">
          {plan}
        </Badge>
      </div>

      {/* ── 3 KPI Cards ────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          icon={isConnected ? Wifi : WifiOff}
          label={t("dashboard.whatsappStatus")}
          value={waStatus}
          sub={waPhone ?? undefined}
          loading={sessionLoading}
          accent={isConnected ? "bg-emerald-500/80" : "bg-slate-600/80"}
        >
          <div className="mt-3">
            <Link to="/whatsapp" data-testid="link-kpi-whatsapp">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-0 text-xs text-primary hover:text-primary/80 gap-1 -ms-0.5"
              >
                {isConnected ? t("dashboard.connectWhatsApp") : t("dashboard.connectWhatsApp")}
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
          accent="bg-primary/80"
        >
          <div className="mt-2 space-y-1.5">
            <Progress
              value={tokenPct}
              className={`h-1.5 ${tokenPct > 80 ? "[&>div]:bg-destructive" : "[&>div]:bg-primary"}`}
            />
            <p className="text-[10px] text-muted-foreground tabular-nums font-mono">
              {formatTokens(tokensUsedBI)} / {formatTokens(tokenLimitBI)} {t("dashboard.ofLimit")}
            </p>
          </div>
          <Link to="/billing" data-testid="link-kpi-tokens">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-0 text-xs text-primary hover:text-primary/80 gap-1 -ms-0.5 mt-1"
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
          accent="bg-amber-500/80"
        >
          <div className="mt-3">
            <Link to="/billing" data-testid="link-kpi-revenue">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-0 text-xs text-primary hover:text-primary/80 gap-1 -ms-0.5"
              >
                {t("nav.billing")}
                <ArrowRight className="w-3 h-3" />
              </Button>
            </Link>
          </div>
        </KpiCard>
      </div>

      {/* ── Quick Actions ───────────────────────────────────────────────── */}
      <Card className="rounded-xl border-white/8">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold tracking-wide">{t("dashboard.quickActions")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {QUICK_ACTIONS.map((action) => (
              <Button
                key={action.url}
                variant="outline"
                className="flex flex-col h-auto py-4 gap-2 border-white/8 hover:border-primary/35 hover:bg-primary/5 hover:shadow-sm hover:shadow-primary/10 transition-all duration-200"
                onClick={() => navigate(action.url)}
                data-testid={`quick-action-${action.url.replace("/", "")}`}
              >
                <action.icon className="w-5 h-5 text-primary" />
                <span className="text-xs font-medium text-center leading-tight">{t(action.labelKey)}</span>
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* ── Recent Conversations + Campaigns ─────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Recent Conversations */}
        <Card className="rounded-xl border-white/8">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle className="text-sm font-semibold">{t("dashboard.recentConversations")}</CardTitle>
              <CardDescription className="text-xs mt-0.5">{t("dashboard.welcome")}</CardDescription>
            </div>
            <Link to="/conversations">
              <Button variant="ghost" size="sm" className="text-xs text-primary gap-1" data-testid="link-all-conversations">
                View all <ArrowRight className="w-3 h-3" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {convsLoading ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}
              </div>
            ) : !conversations?.length ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3 text-muted-foreground" data-testid="empty-conversations">
                <div className="w-14 h-14 rounded-2xl bg-white/4 border border-white/8 flex items-center justify-center">
                  <MessageSquare className="w-6 h-6 opacity-40" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium text-foreground/60 mb-0.5">{t("dashboard.noConversations")}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 border-primary/25 text-primary hover:bg-primary/10 hover:border-primary/40"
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
                      className="flex items-start gap-3 px-3 py-2.5 rounded-lg border border-white/5 bg-white/3 hover:bg-white/5 hover:border-white/10 transition-all cursor-pointer"
                      data-testid={`conv-preview-${c.id}`}
                    >
                      <div className="w-8 h-8 rounded-full bg-primary/15 border border-primary/20 flex items-center justify-center flex-shrink-0">
                        <span className="text-xs font-bold text-primary">
                          {(c.customer.name ?? c.customer.phone).charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold truncate">{c.customer.name ?? c.customer.phone}</p>
                          <p className="text-[10px] text-muted-foreground flex-shrink-0 tabular-nums">
                            {c.updatedAt ? formatDistanceToNow(new Date(c.updatedAt), { addSuffix: true }) : ""}
                          </p>
                        </div>
                        {c.lastMessage && (
                          <p className="text-xs text-muted-foreground truncate flex items-center gap-1 mt-0.5">
                            {c.lastMessage.sender === "BOT" ? (
                              <Bot className="w-3 h-3 flex-shrink-0 text-primary/60" />
                            ) : (
                              <User className="w-3 h-3 flex-shrink-0" />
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
        <Card className="rounded-xl border-white/8">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle className="text-sm font-semibold">{t("dashboard.recentCampaigns")}</CardTitle>
              <CardDescription className="text-xs mt-0.5">{t("dashboard.welcome")}</CardDescription>
            </div>
            <Link to="/campaigns">
              <Button variant="ghost" size="sm" className="text-xs text-primary gap-1" data-testid="link-all-campaigns">
                View all <ArrowRight className="w-3 h-3" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {campsLoading ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full rounded-lg" />)}
              </div>
            ) : !campaigns?.length ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3 text-muted-foreground" data-testid="empty-campaigns">
                <div className="w-14 h-14 rounded-2xl bg-white/4 border border-white/8 flex items-center justify-center">
                  <Megaphone className="w-6 h-6 opacity-40" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium text-foreground/60 mb-0.5">{t("dashboard.noCampaigns")}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 border-primary/25 text-primary hover:bg-primary/10 hover:border-primary/40"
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
                      className={`px-3 py-2.5 rounded-lg border transition-colors ${
                        isRunning
                          ? "border-primary/25 bg-primary/5 border-s-2 border-s-primary"
                          : "border-white/5 bg-white/3 hover:bg-white/5"
                      }`}
                      data-testid={`camp-row-${c.id}`}
                    >
                      <div className="flex items-center justify-between mb-1.5 gap-2">
                        <p className="text-sm font-semibold truncate">{c.name}</p>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          {c.tasks > 0 && (
                            <span className="text-[10px] text-muted-foreground tabular-nums font-mono">
                              {c.completed}/{c.tasks}
                            </span>
                          )}
                          <Badge
                            className={`text-[10px] px-2 h-4 capitalize font-semibold border-0 ${
                              isRunning
                                ? "bg-primary/20 text-primary"
                                : c.status === "COMPLETED"
                                ? "bg-emerald-500/15 text-emerald-400"
                                : "bg-white/8 text-muted-foreground"
                            }`}
                          >
                            {c.status.toLowerCase()}
                          </Badge>
                        </div>
                      </div>
                      {c.tasks > 0 && (
                        <Progress
                          value={pct}
                          className={`h-1 ${isRunning ? "[&>div]:bg-primary" : "[&>div]:bg-muted-foreground/40"}`}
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
  );
}
