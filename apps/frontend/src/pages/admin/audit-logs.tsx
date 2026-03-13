import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApiClient } from "@/services/api-client";
import { ScrollText } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

const ACTION_BADGE: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; label: string }> = {
  TOP_UP:          { variant: "default",     label: "Top-Up" },
  SET_PAID:        { variant: "default",     label: "Set Paid" },
  SUSPEND:         { variant: "destructive", label: "Suspend" },
  ACTIVATE:        { variant: "secondary",   label: "Activate" },
  UPDATE_SETTINGS:   { variant: "outline",     label: "Settings" },
  DELETE:            { variant: "destructive", label: "Deleted" },
  APPLY_AI_PROFILE:  { variant: "secondary",   label: "AI Profile" },
};

interface AuditLog {
  id: string;
  adminEmail: string;
  actionType: string;
  tenantId: string | null;
  deltaTokens: number;
  note: string | null;
  createdAt: string;
}

export default function AuditLogs() {
  const { data: logs, isLoading } = useQuery<AuditLog[]>({
    queryKey: ["/api/admin/audit-logs"],
    queryFn: () => adminApiClient.get("/api/admin/audit-logs").then((r) => r.json()),
    refetchInterval: 30_000,
  });

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-center gap-3">
        <ScrollText className="w-6 h-6 text-primary" />
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-audit-logs-title">Audit Logs</h1>
          <p className="text-muted-foreground text-sm mt-0.5">Latest 100 admin actions across all tenants</p>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Action History</CardTitle>
          <CardDescription>All admin-initiated operations sorted by most recent</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4 space-y-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : !logs?.length ? (
            <div className="p-8 text-center text-muted-foreground text-sm" data-testid="text-no-audit-logs">
              No audit logs yet. Admin actions will appear here.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {logs.map((log) => {
                const badge = ACTION_BADGE[log.actionType] ?? { variant: "outline" as const, label: log.actionType };
                return (
                  <div
                    key={log.id}
                    className="flex items-start gap-4 px-5 py-3.5 hover:bg-muted/30 transition-colors"
                    data-testid={`row-audit-log-${log.id}`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant={badge.variant} className="text-[10px] h-5 px-1.5">
                          {badge.label}
                        </Badge>
                        {log.deltaTokens > 0 && (
                          <span className="text-xs text-primary font-medium">
                            +{log.deltaTokens.toLocaleString()} tokens
                          </span>
                        )}
                        <span className="text-xs text-muted-foreground truncate">
                          by {log.adminEmail}
                        </span>
                      </div>
                      {log.note && (
                        <p className="text-xs text-muted-foreground mt-0.5 truncate" data-testid={`text-audit-note-${log.id}`}>
                          {log.note}
                        </p>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground whitespace-nowrap flex-shrink-0 mt-0.5">
                      {formatDistanceToNow(new Date(log.createdAt), { addSuffix: true })}
                    </span>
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
