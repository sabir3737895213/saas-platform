import { useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle, Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/services/api-client";
import { useAuthStore } from "@/store/auth";

export default function CheckoutSuccess() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get("session_id");
  const qc = useQueryClient();
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const attemptsRef = useRef(0);

  useEffect(() => {
    const maxAttempts = 20;

    const poll = async () => {
      attemptsRef.current += 1;
      try {
        const res = await apiClient.get("/api/auth/me");
        if (res.ok) {
          const tenant = await res.json();
          if (tenant.paymentVerified) {
            if (pollRef.current) clearInterval(pollRef.current);
            qc.setQueryData(["/api/tenant"], tenant);
            qc.invalidateQueries({ queryKey: ["/api/tenant"] });
            const currentUser = useAuthStore.getState().user;
            if (currentUser) {
              useAuthStore.getState().setUser({ ...currentUser, paymentVerified: true, plan: tenant.plan ?? currentUser.plan });
            }
            navigate("/onboarding", { replace: true });
            return;
          }
        }
      } catch {
      }
      if (attemptsRef.current >= maxAttempts) {
        if (pollRef.current) clearInterval(pollRef.current);
        navigate("/checkout?error=verification_timeout", { replace: true });
      }
    };

    poll();
    pollRef.current = setInterval(poll, 2500);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, []);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="text-center space-y-4 max-w-sm">
        <div className="flex justify-center">
          <div className="relative">
            <CheckCircle className="w-16 h-16 text-green-500" />
            <Loader2 className="w-6 h-6 animate-spin text-primary absolute -bottom-1 -right-1" />
          </div>
        </div>
        <h1 className="text-xl font-semibold">Payment received!</h1>
        <p className="text-sm text-muted-foreground">
          Verifying your subscription{sessionId ? "" : ""}… this takes just a moment.
        </p>
        <p className="text-xs text-muted-foreground">You will be redirected automatically.</p>
      </div>
    </div>
  );
}
