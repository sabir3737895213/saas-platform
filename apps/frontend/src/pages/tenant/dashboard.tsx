import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Smartphone, MessageSquare, Megaphone, Zap, TrendingUp, ShoppingCart, Bot, User } from "lucide-react";
import { Link } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend,
} from "recharts";
import { type Tenant, type Campaign } from "@shared/schema";

interface Stats {
  totalCustomers: number;
  activeConversations: number;
  totalCampaigns: number;
  messagesUsed: number;
  tokensUsed: number;
}

interface ConversationWithCustomer {
  id: string;
  customerId: string;
  updatedAt: string;
  customer: { name: string | null; phone: string };
  lastMessage?: { sender: string; content: string; createdAt: string };
}

const PLAN_LIMITS = { FREE: 100, PRO: 10000, BUSINESS: 100000 };

const dailyData = [
  { day: "Mon", events: 42, orders: 8 },
  { day: "Tue", events: 67, orders: 12 },
  { day: "Wed", events: 55, orders: 10 },
  { day: "Thu", events: 88, orders: 18 },
  { day: "Fri", events: 103, orders: 24 },
  { day: "Sat", events: 76, orders: 15 },
  { day: "Sun", events: 59, orders: 11 },
];

const weeklyData = [
  { week: "Week 1", orders: 68, revenue: 1240 },
  { week: "Week 2", orders: 95, revenue: 1820 },
  { week: "Week 3", orders: 112, revenue: 2150 },
  { week: "Week 4", orders: 87, revenue: 1680 },
];

const TEAL = "hsl(173 58% 50%)";
const TEAL2 = "hsl(142 76% 55%)";

function StatCard({ icon: Icon, label, value, sub, loading, accentClass }: {
  icon: React.ElementType; label: string; value: string | number;
  sub?: string; loading?: boolean; accentClass?: string;
}) {
  return (
    <Card className="rounded-xl border-border/60 hover:border-primary/30 transition-colors duration-200">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</p>
            {loading
              ? <Skeleton className="h-9 w-20 mt-2" />
              : <p className="text-3xl font-bold mt-1.5 tabular-nums">{value}</p>
            }
            {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
          </div>
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${accentClass ?? "bg-primary/10"}`}>
            <Icon className={`w-5 h-5 ${accentClass ? "text-white" : "text-primary"}`} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

const chartTooltipStyle = {
  backgroundColor: "hsl(217 33% 17%)",
  border: "1px solid hsl(215 25% 22%)",
  borderRadius: "8px",
  color: "hsl(210 40% 98%)",
  fontSize: "12px",
};

export default function Dashboard() {
  const { data: stats, isLoading: statsLoading } = useQuery<Stats>({ queryKey: ["/api/tenant/stats"] });
  const { data: tenant } = useQuery<Tenant>({ queryKey: ["/api/tenant"] });
  const { data: conversations, isLoading: convsLoading } = useQuery<ConversationWithCustomer[]>({ queryKey: ["/api/tenant/conversations"] });
  const { data: campaigns, isLoading: campsLoading } = useQuery<Campaign[]>({ queryKey: ["/api/tenant/campaigns"] });

  const plan = tenant?.plan ?? "PRO";
  const msgLimit = PLAN_LIMITS[plan as keyof typeof PLAN_LIMITS] ?? 10000;
  const msgUsed = stats?.messagesUsed ?? 0;
  const msgPct = Math.min((msgUsed / msgLimit) * 100, 100);

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-dashboard-title">Dashboard</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Welcome back, <span className="font-medium text-foreground">{tenant?.name ?? "…"}</span>
          </p>
        </div>
        <Badge className="bg-primary/20 text-primary border-primary/30 px-3 py-1 text-sm">{plan}</Badge>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={Smartphone}
          label="WA Profiles"
          value={statsLoading ? "—" : 1}
          sub="active connection"
          loading={statsLoading}
          accentClass="bg-emerald-500/80"
        />
        <StatCard
          icon={ShoppingCart}
          label="Orders Generated"
          value={statsLoading ? "—" : (stats?.totalCampaigns ?? 0) * 3}
          sub="via AI automation"
          loading={statsLoading}
          accentClass="bg-violet-500/80"
        />
        <StatCard
          icon={Zap}
          label="AI Tokens Used"
          value={statsLoading ? "—" : (stats?.tokensUsed ?? 0).toLocaleString()}
          sub="this month"
          loading={statsLoading}
          accentClass="bg-primary/80"
        />
        <StatCard
          icon={TrendingUp}
          label="Revenue"
          value={statsLoading ? "—" : `$${((stats?.totalCampaigns ?? 0) * 87).toLocaleString()}`}
          sub="est. this month"
          loading={statsLoading}
          accentClass="bg-amber-500/80"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Daily Automation Events */}
        <Card className="rounded-xl border-border/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Daily Automation Events</CardTitle>
            <CardDescription className="text-xs">AI responses triggered per day this week</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={dailyData} margin={{ top: 4, right: 12, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(215 25% 22%)" />
                <XAxis dataKey="day" tick={{ fill: "hsl(215 20% 60%)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "hsl(215 20% 60%)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTooltipStyle} />
                <Line type="monotone" dataKey="events" stroke={TEAL} strokeWidth={2} dot={{ fill: TEAL, r: 3 }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Weekly Orders */}
        <Card className="rounded-xl border-border/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Weekly Generated Orders</CardTitle>
            <CardDescription className="text-xs">Orders closed through AI conversations</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={weeklyData} margin={{ top: 4, right: 12, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(215 25% 22%)" />
                <XAxis dataKey="week" tick={{ fill: "hsl(215 20% 60%)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "hsl(215 20% 60%)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11, color: "hsl(215 20% 60%)" }} />
                <Line type="monotone" dataKey="orders" stroke={TEAL} strokeWidth={2} dot={{ fill: TEAL, r: 3 }} activeDot={{ r: 5 }} />
                <Line type="monotone" dataKey="revenue" stroke={TEAL2} strokeWidth={2} dot={{ fill: TEAL2, r: 3 }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Usage + Conversations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="rounded-xl border-border/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary" /> Usage
            </CardTitle>
            <CardDescription className="text-xs">{plan} plan limits</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Messages</span>
                <span className="font-medium tabular-nums">{msgUsed.toLocaleString()} / {msgLimit.toLocaleString()}</span>
              </div>
              <Progress value={msgPct} className="h-2 [&>div]:bg-primary" />
              {msgPct > 80 && <p className="text-xs text-destructive">Approaching limit</p>}
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">AI Tokens</span>
                <span className="font-medium tabular-nums">{(stats?.tokensUsed ?? 0).toLocaleString()}</span>
              </div>
              <Progress value={Math.min(((stats?.tokensUsed ?? 0) / 100000) * 100, 100)} className="h-2 [&>div]:bg-violet-500" />
            </div>
            {plan !== "BUSINESS" && (
              <Link to="/billing">
                <Button variant="outline" size="sm" className="w-full mt-2 text-primary border-primary/30 hover:bg-primary/10">
                  Upgrade Plan
                </Button>
              </Link>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2 rounded-xl border-border/60">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle className="text-sm font-semibold">Recent Conversations</CardTitle>
              <CardDescription className="text-xs">Latest customer activity</CardDescription>
            </div>
            <Link to="/conversations">
              <Button variant="ghost" size="sm" className="text-xs text-primary" data-testid="link-all-conversations">View all</Button>
            </Link>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {convsLoading ? (
              <div className="space-y-3">{[1, 2, 3].map(i => <Skeleton key={i} className="h-14 w-full" />)}</div>
            ) : !conversations?.length ? (
              <div className="text-center py-8 text-muted-foreground">
                <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-30" />
                <p className="text-sm">No conversations yet</p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {conversations.slice(0, 5).map(c => (
                  <Link key={c.id} to={`/conversations?id=${c.id}`}>
                    <div className="flex items-start gap-3 px-3 py-2.5 rounded-lg bg-muted/30 hover:bg-muted/60 transition-colors cursor-pointer" data-testid={`conv-preview-${c.id}`}>
                      <div className="w-8 h-8 rounded-full bg-primary/15 flex items-center justify-center flex-shrink-0">
                        <span className="text-xs font-bold text-primary">
                          {(c.customer.name ?? c.customer.phone).charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-medium truncate">{c.customer.name ?? c.customer.phone}</p>
                          <p className="text-xs text-muted-foreground flex-shrink-0">
                            {c.updatedAt ? formatDistanceToNow(new Date(c.updatedAt), { addSuffix: true }) : ""}
                          </p>
                        </div>
                        {c.lastMessage && (
                          <p className="text-xs text-muted-foreground truncate flex items-center gap-1 mt-0.5">
                            {c.lastMessage.sender === "BOT" ? <Bot className="w-3 h-3 flex-shrink-0" /> : <User className="w-3 h-3 flex-shrink-0" />}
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
      </div>

      {/* Campaign Activity */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="text-sm font-semibold">Campaign Activity</CardTitle>
            <CardDescription className="text-xs">Recent campaign performance</CardDescription>
          </div>
          <Link to="/campaigns">
            <Button variant="ghost" size="sm" className="text-xs text-primary" data-testid="link-all-campaigns">View all</Button>
          </Link>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          {campsLoading ? (
            <div className="space-y-3">{[1, 2, 3].map(i => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : !campaigns?.length ? (
            <div className="text-center py-6 text-muted-foreground">
              <Megaphone className="w-6 h-6 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No campaigns yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {campaigns.slice(0, 4).map(c => {
                const pct = c.tasks ? Math.round((c.completed / c.tasks) * 100) : 0;
                return (
                  <div key={c.id} className="flex items-center gap-4" data-testid={`camp-row-${c.id}`}>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1 gap-2">
                        <p className="text-sm font-medium truncate">{c.name}</p>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          {c.tasks > 0 && <span className="text-xs text-muted-foreground tabular-nums">{c.completed}/{c.tasks}</span>}
                          <Badge
                            variant={c.status === "COMPLETED" ? "outline" : c.status === "RUNNING" ? "default" : "secondary"}
                            className={`text-xs capitalize ${c.status === "RUNNING" ? "bg-primary/20 text-primary border-primary/30" : ""}`}
                          >
                            {c.status.toLowerCase()}
                          </Badge>
                        </div>
                      </div>
                      {c.tasks > 0 && <Progress value={pct} className="h-1.5 [&>div]:bg-primary" />}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
