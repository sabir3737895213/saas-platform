import { useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { CheckCircle, CreditCard, Lock, Zap, Loader2, ArrowLeft } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/services/api-client";
import { useTenant } from "@/hooks/useTenant";
import { useToast } from "@/hooks/use-toast";
import { useAuthStore } from "@/store/auth";

const PLANS = [
  {
    id: "PRO",
    name: "PRO",
    price: 29,
    features: ["10,000 messages/month", "AI bot replies", "Unlimited campaigns", "WhatsApp session", "Product catalog", "Email support"],
  },
  {
    id: "BUSINESS",
    name: "BUSINESS",
    price: 99,
    features: ["100,000 messages/month", "Priority AI replies", "Unlimited campaigns", "Multi-device sessions", "Product catalog", "Dedicated support", "Custom AI guidelines", "Analytics dashboard"],
  },
];

export default function Checkout() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { tenant } = useTenant();
  const urlPlan = searchParams.get("plan");
  const initialPlan: "PRO" | "BUSINESS" = urlPlan === "BUSINESS" ? "BUSINESS" : "PRO";
  const [selectedPlan, setSelectedPlan] = useState<"PRO" | "BUSINESS">(initialPlan);

  const checkoutMutation = useMutation({
    mutationFn: async () => {
      // Try real Stripe checkout first
      const stripeRes = await apiClient.post("/api/auth/create-checkout-session", { plan: selectedPlan }, { skipRedirectOn401: true });
      if (stripeRes.ok) {
        const data = await stripeRes.json();
        if (data.url) return { mode: "stripe" as const, url: data.url };
      } else {
        // Only fall through to dev-mode if Stripe is definitively not configured.
        // Any other error (missing price IDs, Stripe API error) must surface immediately.
        const errData = await stripeRes.json().catch(() => ({}));
        if (errData.code !== "STRIPE_NOT_CONFIGURED") {
          throw new Error(errData.error ?? "Payment configuration error. Contact support.");
        }
      }
      // Stripe is not configured — fall back to dev-mode activation
      const activateRes = await apiClient.post("/api/auth/activate", { plan: selectedPlan }, { skipRedirectOn401: true });
      if (!activateRes.ok) {
        const err = await activateRes.json().catch(() => ({}));
        throw new Error(err.error ?? "Activation failed");
      }
      const tenant = await activateRes.json();
      return { mode: "dev" as const, tenant };
    },
    onSuccess: (data) => {
      if (data.mode === "stripe" && data.url) {
        window.location.href = data.url;
        return;
      }
      // Dev mode — instant activation
      qc.setQueryData(["/api/tenant"], data.tenant);
      qc.invalidateQueries({ queryKey: ["/api/tenant"] });
      const currentUser = useAuthStore.getState().user;
      if (currentUser) {
        useAuthStore.getState().setUser({ ...currentUser, paymentVerified: true, plan: data.tenant?.plan ?? currentUser.plan });
      }
      toast({ title: "Payment successful!", description: `Your ${selectedPlan} plan is now active.` });
      navigate("/onboarding");
    },
    onError: (e: any) => {
      toast({ title: "Payment failed", description: e.message, variant: "destructive" });
    },
  });

  const plan = PLANS.find(p => p.id === selectedPlan)!;

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-2xl space-y-6">
        <div className="flex items-center gap-3">
          <Link to="/">
            <Button variant="ghost" size="sm" className="gap-1.5 transition-colors duration-200" data-testid="button-back">
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </Button>
          </Link>
          <div className="flex items-center gap-2 ms-auto text-xs text-muted-foreground">
            <Lock className="w-3.5 h-3.5" /> Secured checkout
          </div>
        </div>

        <div className="text-center space-y-1">
          <h1 className="text-2xl font-bold">Choose your plan</h1>
          <p className="text-muted-foreground text-sm">Start sending AI-powered WhatsApp messages today</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PLANS.map(p => (
            <button
              key={p.id}
              onClick={() => setSelectedPlan(p.id as any)}
              data-testid={`button-plan-${p.id.toLowerCase()}`}
              className={`rounded-xl border-2 p-5 text-left transition-all duration-200 ${
                selectedPlan === p.id
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/50"
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <Badge variant={selectedPlan === p.id ? "default" : "outline"}>{p.name}</Badge>
                {selectedPlan === p.id && <CheckCircle className="w-4 h-4 text-primary" />}
              </div>
              <p className="text-2xl font-bold">${p.price}<span className="text-sm font-normal text-muted-foreground">/mo</span></p>
              <ul className="mt-3 space-y-1.5">
                {p.features.map(f => (
                  <li key={f} className="flex items-center gap-2 text-xs text-muted-foreground">
                    <CheckCircle className="w-3 h-3 text-emerald-500 flex-shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
            </button>
          ))}
        </div>

        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CreditCard className="w-4 h-4" /> Order Summary
            </CardTitle>
            <CardDescription className="text-xs">
              Your plan activates immediately after confirmation.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">WhatsDash {plan.name} Plan</span>
                <span>${plan.price}.00</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Billing cycle</span>
                <span>Monthly</span>
              </div>
              {tenant && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Account</span>
                  <span className="truncate max-w-[180px]">{tenant.email}</span>
                </div>
              )}
              <Separator />
              <div className="flex justify-between font-semibold">
                <span>Total today</span>
                <span>${plan.price}.00</span>
              </div>
            </div>

            <Button
              className="w-full h-11 gap-2 text-base transition-colors duration-200"
              onClick={() => checkoutMutation.mutate()}
              disabled={checkoutMutation.isPending}
              data-testid="button-pay-now"
            >
              {checkoutMutation.isPending
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <Zap className="w-4 h-4" />}
              {checkoutMutation.isPending ? "Processing…" : `Continue to Payment — $${plan.price}.00/mo`}
            </Button>

            <p className="text-xs text-center text-muted-foreground flex items-center justify-center gap-1">
              <Lock className="w-3 h-3" />
              Secure payment via Stripe. You will be redirected to complete payment.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
