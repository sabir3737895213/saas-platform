import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApiClient } from "@/services/api-client";
import { Users, DollarSign, MessageSquare, Megaphone, CheckCircle, Clock, Ban } from "lucide-react";

interface AdminStats {
  totalTenants: number;
  activeTenants: number;
  pendingTenants: number;
  suspendedTenants: number;
  totalMessagesUsed: number;
  totalCampaigns: number;
  estimatedMRR: number;
}

function KpiCard({ icon: Icon, label, value, sub, color }: {
  icon: React.ElementType; label: string; value: string | number; sub?: string; color?: string;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="text-3xl font-bold mt-1 tabular-nums">{value}</p>
            {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
          </div>
          <div className={`w-10 h-10 rounded-md flex items-center justify-center flex-shrink-0 ${color ?? "bg-primary/10"}`}>
            <Icon className={`w-5 h-5 ${color ? "text-white" : "text-primary"}`} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function AdminDashboard() {
  const { data: stats, isLoading } = useQuery<AdminStats>({
    queryKey: ["/api/admin/stats"],
    queryFn: () => adminApiClient.get("/api/admin/stats").then(r => r.json()),
  });

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-admin-dashboard-title">Admin Overview</h1>
        <p className="text-muted-foreground text-sm mt-1">Global platform metrics and revenue</p>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-28 w-full" />)}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard icon={Users} label="Total Tenants" value={stats?.totalTenants ?? 0} />
            <KpiCard
              icon={DollarSign}
              label="Est. MRR"
              value={`$${(stats?.estimatedMRR ?? 0).toLocaleString()}`}
              sub="Active tenants only"
              color="bg-emerald-500"
            />
            <KpiCard icon={MessageSquare} label="Total Messages" value={(stats?.totalMessagesUsed ?? 0).toLocaleString()} />
            <KpiCard icon={Megaphone} label="Total Campaigns" value={stats?.totalCampaigns ?? 0} />
          </div>

          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Account Status Breakdown</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="border-emerald-200 dark:border-emerald-800">
              <CardContent className="p-5 flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center">
                  <CheckCircle className="w-5 h-5 text-emerald-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold tabular-nums">{stats?.activeTenants ?? 0}</p>
                  <p className="text-sm text-muted-foreground">Active</p>
                </div>
              </CardContent>
            </Card>
            <Card className="border-amber-200 dark:border-amber-800">
              <CardContent className="p-5 flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center">
                  <Clock className="w-5 h-5 text-amber-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold tabular-nums">{stats?.pendingTenants ?? 0}</p>
                  <p className="text-sm text-muted-foreground">Pending Payment</p>
                </div>
              </CardContent>
            </Card>
            <Card className="border-destructive/30">
              <CardContent className="p-5 flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-destructive/10 flex items-center justify-center">
                  <Ban className="w-5 h-5 text-destructive" />
                </div>
                <div>
                  <p className="text-2xl font-bold tabular-nums">{stats?.suspendedTenants ?? 0}</p>
                  <p className="text-sm text-muted-foreground">Suspended</p>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Revenue Estimate</CardTitle>
              <CardDescription className="text-xs">Based on PRO ($29/mo) and BUSINESS ($99/mo) active accounts</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-end gap-2">
                <p className="text-4xl font-bold">${(stats?.estimatedMRR ?? 0).toLocaleString()}</p>
                <p className="text-muted-foreground mb-1">/month</p>
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                {stats?.activeTenants ?? 0} paying customers · ${((stats?.estimatedMRR ?? 0) * 12).toLocaleString()} ARR
              </p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
