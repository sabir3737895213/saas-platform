import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { adminApiClient } from "@/services/api-client";
import { useToast } from "@/hooks/use-toast";
import { MoreHorizontal, CheckCircle, Ban, ArrowUpCircle, Loader2, Users } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { Tenant } from "@shared/schema";

const statusBadge: Record<string, { variant: "default" | "secondary" | "outline" | "destructive"; label: string }> = {
  ACTIVE:          { variant: "default",     label: "Active" },
  PENDING_PAYMENT: { variant: "secondary",   label: "Pending" },
  SUSPENDED:       { variant: "destructive", label: "Suspended" },
};

const planBadge: Record<string, "default" | "secondary"> = {
  PRO:      "secondary",
  BUSINESS: "default",
};

export default function TenantsList() {
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data: tenants, isLoading } = useQuery<Tenant[]>({
    queryKey: ["/api/admin/tenants"],
    queryFn: () => adminApiClient.get("/api/admin/tenants").then(r => r.json()),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, ...data }: { id: string; status?: string; plan?: string }) => {
      const res = await adminApiClient.patch(`/api/admin/tenants/${id}`, data);
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/admin/tenants"] });
      qc.invalidateQueries({ queryKey: ["/api/admin/stats"] });
      toast({ title: "Tenant updated" });
    },
    onError: (e: any) => toast({ title: "Update failed", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await adminApiClient.delete(`/api/admin/tenants/${id}`);
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/admin/tenants"] });
      qc.invalidateQueries({ queryKey: ["/api/admin/stats"] });
      toast({ title: "Tenant deleted" });
    },
    onError: (e: any) => toast({ title: "Delete failed", description: e.message, variant: "destructive" }),
  });

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-tenants-title">Tenants</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {tenants?.length ?? 0} registered businesses
          </p>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="w-4 h-4" /> All Tenants
          </CardTitle>
          <CardDescription className="text-xs">Manage plans, status, and access for all registered businesses</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
            </div>
          ) : !tenants?.length ? (
            <div className="p-8 text-center text-muted-foreground">
              <Users className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No tenants yet</p>
            </div>
          ) : (
            <div className="divide-y">
              {tenants.map(t => {
                const sb = statusBadge[t.status ?? "ACTIVE"] ?? statusBadge.ACTIVE;
                return (
                  <div
                    key={t.id}
                    className="flex items-center gap-3 px-6 py-4 hover:bg-muted/30 transition-colors"
                    data-testid={`row-tenant-${t.id}`}
                  >
                    {/* Avatar */}
                    <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 font-semibold text-primary text-sm">
                      {t.name?.charAt(0) ?? "?"}
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{t.name}</p>
                      <p className="text-xs text-muted-foreground truncate">{t.email}</p>
                    </div>

                    {/* Plan */}
                    <Badge variant={planBadge[t.plan ?? "PRO"] ?? "secondary"} className="hidden sm:flex text-xs">
                      {t.plan ?? "PRO"}
                    </Badge>

                    {/* Status */}
                    <Badge variant={sb.variant} className="text-xs">{sb.label}</Badge>

                    {/* Usage */}
                    <span className="text-xs text-muted-foreground hidden md:block tabular-nums w-20 text-right">
                      {(t.messagesUsed ?? 0).toLocaleString()} msgs
                    </span>

                    {/* Age */}
                    <span className="text-xs text-muted-foreground hidden lg:block w-24 text-right">
                      {t.createdAt ? formatDistanceToNow(new Date(t.createdAt), { addSuffix: true }) : "—"}
                    </span>

                    {/* Actions */}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="w-8 h-8 flex-shrink-0"
                          disabled={updateMutation.isPending || deleteMutation.isPending}
                          data-testid={`button-tenant-actions-${t.id}`}
                        >
                          {(updateMutation.isPending || deleteMutation.isPending)
                            ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            : <MoreHorizontal className="w-3.5 h-3.5" />}
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {t.status !== "ACTIVE" && (
                          <DropdownMenuItem
                            onClick={() => updateMutation.mutate({ id: t.id, status: "ACTIVE" })}
                            data-testid={`action-activate-${t.id}`}
                          >
                            <CheckCircle className="w-3.5 h-3.5 mr-2 text-emerald-500" />
                            Activate
                          </DropdownMenuItem>
                        )}
                        {t.status !== "SUSPENDED" && (
                          <DropdownMenuItem
                            onClick={() => updateMutation.mutate({ id: t.id, status: "SUSPENDED" })}
                            className="text-destructive"
                            data-testid={`action-suspend-${t.id}`}
                          >
                            <Ban className="w-3.5 h-3.5 mr-2" />
                            Suspend
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        {t.plan !== "BUSINESS" && (
                          <DropdownMenuItem
                            onClick={() => updateMutation.mutate({ id: t.id, plan: "BUSINESS" })}
                            data-testid={`action-upgrade-${t.id}`}
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5 mr-2 text-primary" />
                            Upgrade to BUSINESS
                          </DropdownMenuItem>
                        )}
                        {t.plan !== "PRO" && (
                          <DropdownMenuItem
                            onClick={() => updateMutation.mutate({ id: t.id, plan: "PRO" })}
                            data-testid={`action-downgrade-${t.id}`}
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5 mr-2 rotate-180" />
                            Downgrade to PRO
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => {
                            if (confirm(`Delete ${t.name}? This cannot be undone.`)) {
                              deleteMutation.mutate(t.id);
                            }
                          }}
                          data-testid={`action-delete-${t.id}`}
                        >
                          <Ban className="w-3.5 h-3.5 mr-2" />
                          Delete Tenant
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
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
