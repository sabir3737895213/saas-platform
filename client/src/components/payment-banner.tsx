import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { type Tenant } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { CreditCard, CheckCircle, Zap, X, Loader2 } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

const PRO_FEATURES = [
  "10,000 messages / month",
  "AI-powered bot replies",
  "Unlimited campaigns",
  "WhatsApp session (Baileys)",
  "Product catalog integration",
];

export function PaymentBanner() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [dismissed, setDismissed] = useState(false);
  const { data: tenant } = useQuery<Tenant>({ queryKey: ["/api/tenant"] });

  const activateMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/auth/activate", {});
      return res.json();
    },
    onSuccess: (data) => {
      qc.setQueryData(["/api/tenant"], data);
      qc.invalidateQueries({ queryKey: ["/api/tenant"] });
      toast({ title: "Account activated!", description: "Your PRO plan is now active. Welcome aboard!" });
    },
    onError: (e: any) => {
      toast({ title: "Activation failed", description: e.message, variant: "destructive" });
    },
  });

  if (!tenant || tenant.status !== "PENDING_PAYMENT" || dismissed) return null;

  return (
    <div className="border-b bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800">
      <div className="px-4 py-3 flex items-start gap-4 flex-wrap sm:flex-nowrap">
        {/* Icon + text */}
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center flex-shrink-0 mt-0.5">
            <CreditCard className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
              Activate your PRO account to start using WhatsDash
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1">
              {PRO_FEATURES.map(f => (
                <span key={f} className="text-xs text-amber-700 dark:text-amber-300 flex items-center gap-1">
                  <CheckCircle className="w-3 h-3" /> {f}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <Button
            size="sm"
            className="bg-amber-600 hover:bg-amber-700 text-white gap-1.5"
            onClick={() => activateMutation.mutate()}
            disabled={activateMutation.isPending}
            data-testid="button-activate-account"
          >
            {activateMutation.isPending
              ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
              : <Zap className="w-3.5 h-3.5" />}
            Activate Account
          </Button>
          <button
            className="text-amber-500 hover:text-amber-700 dark:hover:text-amber-300 transition-colors"
            onClick={() => setDismissed(true)}
            data-testid="button-dismiss-banner"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
