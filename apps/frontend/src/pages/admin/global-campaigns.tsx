import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApiClient } from "@/services/api-client";
import { Megaphone, Building2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { Campaign } from "@shared/schema";

type GlobalCampaign = Campaign & { tenantName: string; tenantEmail: string };

const statusVariant: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  DRAFT:     "outline",
  SCHEDULED: "secondary",
  RUNNING:   "default",
  DONE:      "secondary",
  FAILED:    "destructive",
};

export default function GlobalCampaigns() {
  const { data: campaigns, isLoading } = useQuery<GlobalCampaign[]>({
    queryKey: ["/api/admin/campaigns"],
    queryFn: () => adminApiClient.get("/api/admin/campaigns").then(r => r.json()),
  });

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-global-campaigns-title">Global Campaigns</h1>
        <p className="text-muted-foreground text-sm mt-1">
          All campaigns across {new Set(campaigns?.map(c => c.tenantId) ?? []).size} tenants
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Megaphone className="w-4 h-4" /> All Campaigns
          </CardTitle>
          <CardDescription className="text-xs">
            {campaigns?.length ?? 0} total campaigns across all tenants
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
            </div>
          ) : !campaigns?.length ? (
            <div className="p-8 text-center text-muted-foreground">
              <Megaphone className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No campaigns yet</p>
            </div>
          ) : (
            <div className="divide-y">
              {campaigns.map(c => (
                <div
                  key={c.id}
                  className="flex items-start gap-3 px-6 py-4 hover:bg-muted/30 transition-colors"
                  data-testid={`row-campaign-${c.id}`}
                >
                  {/* Icon */}
                  <div className="w-9 h-9 rounded-md bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Megaphone className="w-4 h-4 text-primary" />
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{c.name}</p>
                    <p className="text-xs text-muted-foreground line-clamp-1">{c.message}</p>
                    {/* Tenant */}
                    <div className="flex items-center gap-1 mt-1">
                      <Building2 className="w-3 h-3 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">{c.tenantName}</span>
                    </div>
                  </div>

                  {/* Status */}
                  <Badge variant={statusVariant[c.status ?? "DRAFT"] ?? "outline"} className="text-xs flex-shrink-0">
                    {c.status ?? "DRAFT"}
                  </Badge>

                  {/* Age */}
                  <span className="text-xs text-muted-foreground hidden sm:block flex-shrink-0">
                    {c.createdAt ? formatDistanceToNow(new Date(c.createdAt), { addSuffix: true }) : "—"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
