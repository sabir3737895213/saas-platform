import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Smartphone, Users, Megaphone, MessageSquare, TrendingUp, Wifi, WifiOff, Clock } from "lucide-react";
import { type Instance, type Campaign } from "@shared/schema";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { formatDistanceToNow } from "date-fns";

interface Stats {
  totalInstances: number;
  connectedInstances: number;
  totalContacts: number;
  totalCampaigns: number;
  messagesSent: number;
}

const statusColor: Record<string, string> = {
  connected: "bg-status-online",
  connecting: "bg-status-away",
  disconnected: "bg-status-offline",
};

const campaignStatusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  draft: "secondary",
  running: "default",
  completed: "outline",
  failed: "destructive",
};

function StatCard({ icon: Icon, label, value, sub, loading }: {
  icon: React.ElementType;
  label: string;
  value: number | string;
  sub?: string;
  loading?: boolean;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-sm text-muted-foreground">{label}</p>
            {loading ? (
              <Skeleton className="h-8 w-16 mt-1" />
            ) : (
              <p className="text-3xl font-bold mt-1 tabular-nums">{value}</p>
            )}
            {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
          </div>
          <div className="w-10 h-10 rounded-md bg-primary/10 flex items-center justify-center flex-shrink-0">
            <Icon className="w-5 h-5 text-primary" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const { data: stats, isLoading: statsLoading } = useQuery<Stats>({ queryKey: ["/api/stats"] });
  const { data: instances, isLoading: instancesLoading } = useQuery<Instance[]>({ queryKey: ["/api/instances"] });
  const { data: campaigns, isLoading: campaignsLoading } = useQuery<Campaign[]>({ queryKey: ["/api/campaigns"] });

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-dashboard-title">Dashboard</h1>
        <p className="text-muted-foreground text-sm mt-1">Overview of your WhatsApp platform</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={Smartphone}
          label="Instances"
          value={statsLoading ? "—" : `${stats?.connectedInstances ?? 0}/${stats?.totalInstances ?? 0}`}
          sub="connected"
          loading={statsLoading}
        />
        <StatCard
          icon={Users}
          label="Contacts"
          value={statsLoading ? "—" : (stats?.totalContacts ?? 0)}
          loading={statsLoading}
        />
        <StatCard
          icon={Megaphone}
          label="Campaigns"
          value={statsLoading ? "—" : (stats?.totalCampaigns ?? 0)}
          loading={statsLoading}
        />
        <StatCard
          icon={MessageSquare}
          label="Messages Sent"
          value={statsLoading ? "—" : (stats?.messagesSent ?? 0)}
          loading={statsLoading}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle className="text-base">WhatsApp Instances</CardTitle>
              <CardDescription className="text-xs mt-0.5">Active connections</CardDescription>
            </div>
            <Link href="/instances">
              <Button variant="ghost" size="sm" data-testid="link-all-instances">View all</Button>
            </Link>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {instancesLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map(i => <Skeleton key={i} className="h-12 w-full" />)}
              </div>
            ) : !instances?.length ? (
              <div className="text-center py-8 text-muted-foreground">
                <Smartphone className="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p className="text-sm">No instances yet</p>
                <Link href="/instances">
                  <Button variant="outline" size="sm" className="mt-3" data-testid="link-create-instance">
                    Add instance
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                {instances.slice(0, 5).map(inst => (
                  <div key={inst.id} className="flex items-center gap-3 px-3 py-2.5 rounded-md bg-muted/40" data-testid={`card-instance-${inst.id}`}>
                    <div className={`w-2 h-2 rounded-full flex-shrink-0 ${statusColor[inst.status] ?? "bg-status-offline"}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{inst.name}</p>
                      <p className="text-xs text-muted-foreground truncate">{inst.phone ?? "No phone"}</p>
                    </div>
                    <Badge variant={inst.status === "connected" ? "default" : "secondary"} className="text-xs capitalize">
                      {inst.status === "connected" ? <Wifi className="w-3 h-3 mr-1" /> : <WifiOff className="w-3 h-3 mr-1" />}
                      {inst.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle className="text-base">Recent Campaigns</CardTitle>
              <CardDescription className="text-xs mt-0.5">Latest broadcast activity</CardDescription>
            </div>
            <Link href="/campaigns">
              <Button variant="ghost" size="sm" data-testid="link-all-campaigns">View all</Button>
            </Link>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {campaignsLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map(i => <Skeleton key={i} className="h-12 w-full" />)}
              </div>
            ) : !campaigns?.length ? (
              <div className="text-center py-8 text-muted-foreground">
                <Megaphone className="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p className="text-sm">No campaigns yet</p>
                <Link href="/campaigns">
                  <Button variant="outline" size="sm" className="mt-3" data-testid="link-create-campaign">
                    Create campaign
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                {campaigns.slice(0, 5).map(c => (
                  <div key={c.id} className="flex items-center gap-3 px-3 py-2.5 rounded-md bg-muted/40" data-testid={`card-campaign-${c.id}`}>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{c.name}</p>
                      <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3" />
                        {c.createdAt ? formatDistanceToNow(new Date(c.createdAt), { addSuffix: true }) : "—"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {c.status === "completed" && (
                        <div className="text-right">
                          <p className="text-xs font-medium text-chart-2">{c.successCount} sent</p>
                          {(c.failCount ?? 0) > 0 && <p className="text-xs text-destructive">{c.failCount} failed</p>}
                        </div>
                      )}
                      <Badge variant={campaignStatusVariant[c.status] ?? "secondary"} className="text-xs capitalize">
                        {c.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
