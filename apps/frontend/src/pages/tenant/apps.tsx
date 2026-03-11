import { AppWindow, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

export default function Apps() {
  const { toast } = useToast();

  return (
    <div className="p-6 flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6">
      <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
        <AppWindow className="w-8 h-8 text-primary" />
      </div>

      <div className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight">App Marketplace</h1>
        <p className="text-muted-foreground text-sm max-w-md">
          Browse and install powerful add-ons for your WhatsDash workspace — AI helpers,
          automation bots, e-commerce integrations, and more.
        </p>
      </div>

      <Badge className="px-3 py-1 text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
        Coming Soon
      </Badge>

      <Button
        variant="outline"
        className="gap-2"
        data-testid="button-notify-apps"
        onClick={() =>
          toast({
            title: "You're on the list!",
            description: "We'll notify you as soon as the App Marketplace launches.",
          })
        }
      >
        <Bell className="w-4 h-4" />
        Notify Me
      </Button>
    </div>
  );
}
