import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Users, MessageSquare, Megaphone, Zap, TrendingUp, Clock, Bot, User } from "lucide-react";
import { type Tenant, type Campaign } from "@shared/schema";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { formatDistanceToNow, format } from "date-fns";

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

const PLAN_LIMITS = { PRO: 10000, BUSINESS: 100000 };

function StatCard({ icon: Icon, label, value, sub, loading, color }: {
  icon: React.ElementType; label: string; value: string | number; sub?: string; loading?: boolean; color?: string;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm text-muted-foreground">{label}</p>
            {loading ? <Skeleton className="h-9 w-20 mt-1" /> : (
              <p className="text-3xl font-bold mt-1 tabular-nums">{value}</p>
            )}
            {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
          </div>
          <div className={`w-10 h-10 rounded-md flex items-center justify-center flex-shrink-0 ${color ?? "bg-primary/10"}`}>
            <Icon className={`w-5 h-5 ${color ? "text-white" : "text-primary"}`} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const { data: stats, isLoading: statsLoading } = useQuery<Stats>({ queryKey: ["/api/stats"] });
  const { data: tenant } = useQuery<Tenant>({ queryKey: ["/api/tenant"] });
  const { data: conversations, isLoading: convsLoading } = useQuery<ConversationWithCustomer[]>({ queryKey: ["/api/conversations"] });
  const { data: campaigns, isLoading: campsLoading } = useQuery<Campaign[]>({ queryKey: ["/api/campaigns"] });

  const plan = tenant?.plan ?? "PRO";
  const status = tenant?.status;
  const msgLimit = PLAN_LIMITS[plan as keyof typeof PLAN_LIMITS] ?? 10000;
  const msgPct = Math.min(((stats?.messagesUsed ?? 0) / msgLimit) * 100, 100);

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-dashboard-title">Dashboard</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Welcome back, <span className="font-medium text-foreground">{tenant?.name ?? "…"}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="default" className="text-sm px-3 py-1">{plan}</Badge>
          {status === "PENDING_PAYMENT" && (
            <Badge variant="outline" className="text-sm px-3 py-1 border-amber-400 text-amber-600 dark:text-amber-400">
              Pending Activation
            </Badge>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Users} label="Customers" value={statsLoading ? "—" : (stats?.totalCustomers ?? 0)} loading={statsLoading} />
        <StatCard icon={MessageSquare} label="Conversations" value={statsLoading ? "—" : (stats?.activeConversations ?? 0)} loading={statsLoading} />
        <StatCard icon={Megaphone} label="Campaigns" value={statsLoading ? "—" : (stats?.totalCampaigns ?? 0)} loading={statsLoading} />
        <StatCard icon={Zap} label="AI Tokens Used" value={statsLoading ? "—" : (stats?.tokensUsed ?? 0).toLocaleString()} sub="this month" loading={statsLoading} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Usage */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="w-4 h-4" /> Usage
            </CardTitle>
            <CardDescription className="text-xs">{plan} plan limits</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Messages</span>
                <span className="font-medium tabular-nums">{(stats?.messagesUsed ?? 0).toLocaleString()} / {msgLimit.toLocaleString()}</span>
              </div>
              <Progress value={msgPct} className="h-2" />
              {msgPct > 80 && (
                <p className="text-xs text-destructive">Approaching limit — consider upgrading</p>
              )}
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">AI Tokens</span>
                <span className="font-medium tabular-nums">{(stats?.tokensUsed ?? 0).toLocaleString()}</span>
              </div>
              <Progress value={Math.min((stats?.tokensUsed ?? 0) / 100000 * 100, 100)} className="h-2" />
            </div>
            {plan === "PRO" && (
              <p className="text-xs text-muted-foreground text-center pt-1">
                Need more? <span className="font-medium text-foreground">Upgrade to BUSINESS</span> for 100k messages/month.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Recent Conversations */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle className="text-base">Recent Conversations</CardTitle>
              <CardDescription className="text-xs mt-0.5">Latest customer activity</CardDescription>
            </div>
            <Link href="/conversations">
              <Button variant="ghost" size="sm" data-testid="link-all-conversations">View all</Button>
            </Link>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {convsLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map(i => <Skeleton key={i} className="h-14 w-full" />)}
              </div>
            ) : !conversations?.length ? (
              <div className="text-center py-8 text-muted-foreground">
                <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-30" />
                <p className="text-sm">No conversations yet</p>
              </div>
            ) : (
              <div className="space-y-2">
                {conversations.slice(0, 5).map(c => (
                  <Link key={c.id} href={`/conversations?id=${c.id}`}>
                    <div className="flex items-start gap-3 px-3 py-2.5 rounded-md bg-muted/40 hover-elevate cursor-pointer" data-testid={`conv-preview-${c.id}`}>
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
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

      {/* Campaigns */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="text-base">Campaign Activity</CardTitle>
            <CardDescription className="text-xs">Recent campaign performance</CardDescription>
          </div>
          <Link href="/campaigns">
            <Button variant="ghost" size="sm" data-testid="link-all-campaigns">View all</Button>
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
                            className="text-xs capitalize"
                          >
                            {c.status.toLowerCase()}
                          </Badge>
                        </div>
                      </div>
                      {c.tasks > 0 && <Progress value={pct} className="h-1.5" />}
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
