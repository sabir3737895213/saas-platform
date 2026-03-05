import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { type Tenant } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle, Zap, Loader2, MessageSquare, Bot, Megaphone, Smartphone, Package } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const PRO_FEATURES = [
  { icon: MessageSquare, label: "10,000 messages / month" },
  { icon: Bot,           label: "AI-powered bot replies" },
  { icon: Megaphone,     label: "Unlimited campaigns" },
  { icon: Smartphone,    label: "WhatsApp session (Baileys)" },
  { icon: Package,       label: "Product catalog integration" },
];

export function ActivationWall() {
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: tenant } = useQuery<Tenant>({ queryKey: ["/api/tenant"] });

  const activateMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/auth/activate", {});
      return res.json();
    },
    onSuccess: (data: Tenant) => {
      qc.setQueryData(["/api/tenant"], data);
      qc.invalidateQueries({ queryKey: ["/api/tenant"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/stats"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/conversations"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/customers"] });
      qc.invalidateQueries({ queryKey: ["/api/tenant/campaigns"] });
      toast({
        title: "Account activated!",
        description: "Your PRO plan is now active. Welcome aboard!",
      });
    },
    onError: (e: any) => {
      toast({ title: "Activation failed", description: e.message, variant: "destructive" });
    },
  });

  if (!tenant || tenant.status !== "PENDING_PAYMENT") return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 backdrop-blur-sm">
      <div className="w-full max-w-md mx-4">
        {/* Card */}
        <div className="rounded-2xl border bg-card shadow-2xl overflow-hidden">
          {/* Header strip */}
          <div className="bg-primary px-6 py-5 text-primary-foreground">
            <div className="flex items-center gap-3 mb-1">
              <div className="w-9 h-9 rounded-full bg-primary-foreground/15 flex items-center justify-center">
                <Zap className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-medium opacity-80 uppercase tracking-widest">WhatsDash</p>
                <h2 className="text-xl font-bold leading-tight">Activate Your Account</h2>
              </div>
            </div>
          </div>

          {/* Body */}
          <div className="px-6 py-6 space-y-5">
            <div className="flex items-center gap-2">
              <Badge variant="default" className="text-sm">PRO Plan</Badge>
              <span className="text-sm text-muted-foreground">— everything you need to launch on WhatsApp</span>
            </div>

            <ul className="space-y-2.5">
              {PRO_FEATURES.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-3 text-sm">
                  <div className="w-7 h-7 rounded-md bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <Icon className="w-3.5 h-3.5 text-primary" />
                  </div>
                  <span className="text-foreground/90">{label}</span>
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-500 ml-auto flex-shrink-0" />
                </li>
              ))}
            </ul>

            <Button
              className="w-full gap-2 h-11 text-base"
              onClick={() => activateMutation.mutate()}
              disabled={activateMutation.isPending}
              data-testid="button-activate-account"
            >
              {activateMutation.isPending
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <Zap className="w-4 h-4" />}
              {activateMutation.isPending ? "Activating…" : "Activate Account"}
            </Button>

            <p className="text-xs text-center text-muted-foreground">
              In production this connects to your payment provider.
              <br />
              Click the button above to simulate a successful payment.
            </p>
          </div>
        </div>

        <p className="text-xs text-center text-muted-foreground mt-4">
          Logged in as <span className="font-medium text-foreground">{tenant.email}</span>
        </p>
      </div>
    </div>
  );
}
