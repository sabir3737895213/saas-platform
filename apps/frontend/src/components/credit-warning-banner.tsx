import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { AlertTriangle, AlertCircle, XCircle, ArrowRight } from "lucide-react";
import type { Tenant } from "@shared/schema";

import { PLAN_LIMITS } from "@/lib/planLimits";

export function CreditWarningBanner() {
  const { data: tenant } = useQuery<Tenant>({ queryKey: ["/api/tenant"] });

  if (!tenant) return null;

  const plan = tenant.plan ?? "PRO";
  const limit = (PLAN_LIMITS[plan] ?? 100) + ((tenant as any)?.tokenTopupTotal ?? 0);
  const used = tenant.tokensUsed ?? 0;
  const remaining = Math.max(0, limit - used);
  const ratio = limit > 0 ? remaining / limit : 0;

  if (remaining > 100 && ratio > 0.2) return null;

  const isExhausted = remaining <= 0;
  const isUrgent    = !isExhausted && (remaining <= 100 || ratio <= 0.05);
  const isWarning   = !isExhausted && !isUrgent && ratio < 0.2;

  if (!isExhausted && !isUrgent && !isWarning) return null;

  if (isExhausted) {
    return (
      <div
        data-testid="banner-credits-exhausted"
        className="flex items-center gap-3 px-4 py-2.5 bg-red-50 dark:bg-red-950/30 border-b border-red-200 dark:border-red-800 text-red-900 dark:text-red-200 text-sm flex-shrink-0"
      >
        <XCircle className="w-4 h-4 shrink-0 text-red-500" />
        <span className="flex-1 font-medium">
          Your AI credits are exhausted. AI features are paused until you top up.
        </span>
        <Link
          href="/billing"
          data-testid="link-credits-billing-cta"
          className="flex items-center gap-1 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white px-3 py-1 rounded-md transition-colors shrink-0"
        >
          Top up now <ArrowRight className="w-3 h-3" />
        </Link>
      </div>
    );
  }

  if (isUrgent) {
    return (
      <div
        data-testid="banner-credits-urgent"
        className="flex items-center gap-3 px-4 py-2 bg-orange-50 dark:bg-orange-950/30 border-b border-orange-200 dark:border-orange-800 text-orange-900 dark:text-orange-200 text-sm flex-shrink-0"
      >
        <AlertCircle className="w-4 h-4 shrink-0 text-orange-500" />
        <span className="flex-1">
          <span className="font-semibold">Critical:</span> only{" "}
          <span className="font-semibold">{remaining.toLocaleString()}</span> AI tokens remaining.
        </span>
        <Link
          href="/billing"
          data-testid="link-credits-urgent-cta"
          className="text-xs font-semibold text-orange-700 dark:text-orange-300 hover:underline shrink-0 flex items-center gap-1"
        >
          Top up <ArrowRight className="w-3 h-3" />
        </Link>
      </div>
    );
  }

  return (
    <div
      data-testid="banner-credits-warning"
      className="flex items-center gap-3 px-4 py-2 bg-yellow-50 dark:bg-yellow-950/30 border-b border-yellow-200 dark:border-yellow-800 text-yellow-900 dark:text-yellow-200 text-sm flex-shrink-0"
    >
      <AlertTriangle className="w-4 h-4 shrink-0 text-yellow-500" />
      <span className="flex-1">
        <span className="font-semibold">Low credits:</span>{" "}
        <span className="font-semibold">{remaining.toLocaleString()}</span> of{" "}
        <span className="font-semibold">{limit.toLocaleString()}</span> AI tokens remaining.
      </span>
      <Link
        href="/billing"
        data-testid="link-credits-warning-cta"
        className="text-xs font-semibold text-yellow-700 dark:text-yellow-300 hover:underline shrink-0 flex items-center gap-1"
      >
        Manage <ArrowRight className="w-3 h-3" />
      </Link>
    </div>
  );
}
