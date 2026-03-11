import { GitBranch, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

export default function FlowBuilder() {
  const { toast } = useToast();

  return (
    <div className="p-6 flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6">
      <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
        <GitBranch className="w-8 h-8 text-primary" />
      </div>

      <div className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight">Flow Builder</h1>
        <p className="text-muted-foreground text-sm max-w-md">
          Design automated WhatsApp conversation flows with a visual drag-and-drop canvas —
          triggers, wait steps, condition branches, and follow-up messages.
        </p>
      </div>

      <Badge className="px-3 py-1 text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
        Coming Soon
      </Badge>

      <Button
        variant="outline"
        className="gap-2"
        data-testid="button-notify-flow-builder"
        onClick={() =>
          toast({
            title: "You're on the list!",
            description: "We'll notify you when the Flow Builder is ready.",
          })
        }
      >
        <Bell className="w-4 h-4" />
        Notify Me
      </Button>
    </div>
  );
}
