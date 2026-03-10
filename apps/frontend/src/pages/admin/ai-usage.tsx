import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { adminApiClient } from "@/services/api-client";
import { Activity, Search } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

const PURPOSE_BADGE: Record<string, { variant: "default" | "secondary" | "outline" | "destructive"; label: string }> = {
  devis_generate:  { variant: "default",     label: "Devis Gen" },
  devis_assistant: { variant: "secondary",   label: "Devis Chat" },
  whatsapp_reply:  { variant: "outline",     label: "WhatsApp" },
  offer_parse:     { variant: "secondary",   label: "Offer Parse" },
  ai_test:         { variant: "destructive", label: "AI Test" },
  support_chat:    { variant: "outline",     label: "Support" },
};

interface UsageLog {
  id: string;
  tenantId: string | null;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  purpose: string | null;
  requestId: string | null;
  createdAt: string;
}

function purposeBadge(purpose: string | null) {
  const def = PURPOSE_BADGE[purpose ?? ""] ?? { variant: "outline" as const, label: purpose ?? "unknown" };
  return <Badge variant={def.variant} className="text-[10px] px-1.5 py-0">{def.label}</Badge>;
}

export default function AiUsagePage() {
  const [filter, setFilter] = useState("");

  const { data: logs, isLoading } = useQuery<UsageLog[]>({
    queryKey: ["/api/admin/usage-logs"],
    queryFn: () => adminApiClient.get("/api/admin/usage-logs").then((r) => r.json()),
    refetchInterval: 30_000,
  });

  const q = filter.trim().toLowerCase();
  const filtered = logs?.filter((l) =>
    !q ||
    (l.tenantId ?? "platform").toLowerCase().includes(q) ||
    (l.purpose ?? "").toLowerCase().includes(q) ||
    l.model.toLowerCase().includes(q)
  ) ?? [];

  const totalTokens = filtered.reduce((s, l) => s + l.totalTokens, 0);
  const totalCalls  = filtered.length;

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-center gap-3">
        <Activity className="w-6 h-6 text-primary" />
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-ai-usage-title">AI Usage Logs</h1>
          <p className="text-muted-foreground text-sm mt-0.5">Last 200 AI calls across all tenants — read-only</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Calls shown</p>
            <p className="text-2xl font-bold tabular-nums mt-0.5" data-testid="text-ai-usage-calls">{totalCalls.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total tokens</p>
            <p className="text-2xl font-bold tabular-nums mt-0.5" data-testid="text-ai-usage-tokens">{totalTokens.toLocaleString()}</p>
          </CardContent>
        </Card>
      </div>

      <div className="relative">
        <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
        <Input
          data-testid="input-ai-usage-filter"
          placeholder="Filter by tenant ID, purpose, or model…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="pl-9"
        />
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Usage History</CardTitle>
          <CardDescription>Most recent AI requests first</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4 space-y-2">
              {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
            </div>
          ) : filtered.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No usage logs found.</p>
          ) : (
            <div className="divide-y divide-border">
              {filtered.map((log) => (
                <div key={log.id} className="flex items-center gap-3 px-4 py-3 text-sm" data-testid={`row-ai-usage-${log.id}`}>
                  <div className="w-36 shrink-0">{purposeBadge(log.purpose)}</div>
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-xs text-muted-foreground font-mono">{log.tenantId ?? <span className="text-primary font-semibold">platform</span>}</p>
                    <p className="truncate text-xs text-muted-foreground">{log.model}</p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="text-xs font-semibold">{log.totalTokens.toLocaleString()} tok</p>
                    <p className="text-[10px] text-muted-foreground">{log.promptTokens}p / {log.completionTokens}c</p>
                  </div>
                  <div className="text-right shrink-0 w-20">
                    <p className="text-[10px] text-muted-foreground">
                      {formatDistanceToNow(new Date(log.createdAt), { addSuffix: true })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
