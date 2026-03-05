import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { GitBranch, Plus, MessageSquare, Clock, CheckCircle, ArrowRight, Zap } from "lucide-react";

const FLOWS = [
  { id: 1, name: "Welcome Flow", triggers: "New customer", nodes: 4, status: "active" },
  { id: 2, name: "Order Follow-up", triggers: "Post-purchase", nodes: 6, status: "active" },
  { id: 3, name: "Abandoned Cart", triggers: "No reply 24h", nodes: 3, status: "draft" },
];

function FlowNode({ icon: Icon, label, color }: { icon: React.ElementType; label: string; color: string }) {
  return (
    <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium ${color}`}>
      <Icon className="w-3.5 h-3.5" />
      {label}
    </div>
  );
}

export default function FlowBuilder() {
  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Flow Builder</h1>
          <p className="text-muted-foreground text-sm mt-1">Design automated WhatsApp conversation flows</p>
        </div>
        <Button className="bg-primary hover:bg-primary/90 text-white gap-2" data-testid="button-new-flow">
          <Plus className="w-4 h-4" /> New Flow
        </Button>
      </div>

      {/* Visual teaser */}
      <Card className="rounded-xl border-border/60 bg-gradient-to-br from-card to-muted/20">
        <CardContent className="p-8">
          <div className="flex items-center gap-3 overflow-x-auto pb-2">
            <FlowNode icon={Zap} label="Trigger" color="border-primary/40 bg-primary/10 text-primary" />
            <ArrowRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <FlowNode icon={MessageSquare} label="Send Message" color="border-violet-500/40 bg-violet-500/10 text-violet-400" />
            <ArrowRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <FlowNode icon={Clock} label="Wait 2h" color="border-amber-500/40 bg-amber-500/10 text-amber-400" />
            <ArrowRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <FlowNode icon={CheckCircle} label="Check Reply" color="border-emerald-500/40 bg-emerald-500/10 text-emerald-400" />
            <ArrowRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <FlowNode icon={MessageSquare} label="Follow-up" color="border-violet-500/40 bg-violet-500/10 text-violet-400" />
          </div>
          <p className="text-xs text-muted-foreground mt-4 text-center">
            Drag-and-drop flow editor — full canvas coming soon
          </p>
        </CardContent>
      </Card>

      {/* Flow list */}
      <div className="space-y-3">
        {FLOWS.map(flow => (
          <Card key={flow.id} className="rounded-xl border-border/60 hover:border-primary/30 transition-colors cursor-pointer" data-testid={`flow-card-${flow.id}`}>
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                <GitBranch className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-semibold text-sm">{flow.name}</p>
                  <Badge className={`text-[10px] ${flow.status === "active" ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/20" : "bg-muted text-muted-foreground border-border"}`}>
                    {flow.status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">Trigger: {flow.triggers} · {flow.nodes} nodes</p>
              </div>
              <Button variant="ghost" size="sm" className="text-primary flex-shrink-0">Edit</Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
