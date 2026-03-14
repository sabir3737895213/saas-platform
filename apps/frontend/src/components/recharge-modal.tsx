import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Zap, Package, AlertTriangle, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { TOKEN_PACKS, type PackKey } from "@/lib/tokenPacks";

interface RechargeModalProps {
  open: boolean;
  onClose: () => void;
  tokensRemaining: number;
  plan: string;
  isLow?: boolean;
}

export function RechargeModal({ open, onClose, tokensRemaining, plan, isLow }: RechargeModalProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState<PackKey | null>(null);

  const handleTopUp = async (packKey: PackKey) => {
    setLoading(packKey);
    try {
      const res = await apiRequest("POST", "/api/tenant/billing/create-topup-session", { packKey });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "STRIPE_NOT_CONFIGURED") {
          toast({
            title: "Payment not yet available",
            description: "Stripe is not configured. Contact your administrator to top up manually.",
            variant: "destructive",
          });
        } else {
          toast({ title: "Error", description: data.error ?? "Could not start checkout.", variant: "destructive" });
        }
        return;
      }
      if (data.url) {
        window.location.href = data.url;
      }
    } catch {
      toast({ title: "Network error", description: "Please try again.", variant: "destructive" });
    } finally {
      setLoading(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Zap className="w-4 h-4 text-primary" /> Top Up AI Tokens
          </DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-1 mt-1">
              {isLow && (
                <div className="flex items-center gap-1.5 text-destructive text-xs font-medium">
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                  AI credits critically low — top up to continue
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                Balance:{" "}
                <span className="font-semibold text-foreground">
                  {tokensRemaining.toLocaleString()} tokens
                </span>{" "}
                remaining ({plan} plan)
              </p>
            </div>
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2.5 mt-1">
          {TOKEN_PACKS.map((pack) => (
            <div
              key={pack.key}
              data-testid={`pack-card-${pack.price}`}
              className="rounded-xl border border-border/60 bg-muted/30 p-3 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                  {pack.label}
                </span>
                <Package className="w-3 h-3 text-muted-foreground" />
              </div>
              <div>
                <p className="text-xl font-bold leading-none">{pack.price}€</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {pack.tokens >= 1_000 ? `${(pack.tokens / 1_000).toFixed(0)}K tokens` : `${pack.tokens} tokens`}
                </p>
              </div>
              <Button
                size="sm"
                className="w-full gap-1.5 text-xs mt-0.5"
                disabled={loading !== null}
                onClick={() => handleTopUp(pack.key)}
                data-testid={`button-topup-modal-${pack.key}`}
              >
                {loading === pack.key ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Zap className="w-3 h-3" />
                )}
                {loading === pack.key ? "Redirecting…" : `Top Up ${pack.price}€`}
              </Button>
            </div>
          ))}
        </div>

        <p className="text-[11px] text-center text-muted-foreground mt-1">
          Secure payment via Stripe · 1€ = 1,000 tokens
        </p>
      </DialogContent>
    </Dialog>
  );
}
