import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Zap, Package, AlertTriangle } from "lucide-react";
import { useNavigate } from "react-router-dom";

export const TOKEN_PACKS = [
  { label: "Starter",    tokens: 10_000,  price: 10  },
  { label: "Growth",     tokens: 50_000,  price: 50  },
  { label: "Scale",      tokens: 200_000, price: 200 },
  { label: "Power",      tokens: 500_000, price: 500 },
] as const;

interface RechargeModalProps {
  open: boolean;
  onClose: () => void;
  tokensRemaining: number;
  plan: string;
  isLow?: boolean;
}

export function RechargeModal({ open, onClose, tokensRemaining, plan, isLow }: RechargeModalProps) {
  const navigate = useNavigate();

  const handleBilling = () => {
    onClose();
    navigate("/billing");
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
              key={pack.price}
              data-testid={`pack-card-${pack.price}`}
              className="rounded-xl border border-border/60 bg-muted/30 p-3 flex flex-col gap-1"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                  {pack.label}
                </span>
                <Package className="w-3 h-3 text-muted-foreground" />
              </div>
              <p className="text-xl font-bold leading-none mt-0.5">{pack.price}€</p>
              <p className="text-xs text-muted-foreground">
                {pack.tokens >= 1_000
                  ? `${(pack.tokens / 1_000).toFixed(0)}K tokens`
                  : `${pack.tokens} tokens`}
              </p>
              <p className="text-[10px] text-muted-foreground">1€ = 1,000 tokens</p>
            </div>
          ))}
        </div>

        <Button
          className="w-full gap-2 mt-1"
          onClick={handleBilling}
          data-testid="button-recharge-go-billing"
        >
          <Zap className="w-4 h-4" /> View Billing &amp; Top Up
        </Button>
        <p className="text-[11px] text-center text-muted-foreground -mt-1">
          Token top-ups are processed via the billing page.
        </p>
      </DialogContent>
    </Dialog>
  );
}
