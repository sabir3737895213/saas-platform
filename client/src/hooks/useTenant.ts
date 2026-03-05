import { useQuery } from "@tanstack/react-query";
import type { Tenant } from "@shared/schema";

export function useTenant() {
  const { data: tenant, isLoading, error } = useQuery<Tenant>({
    queryKey: ["/api/tenant"],
  });

  return {
    tenant,
    isLoading,
    error,
    plan: tenant?.plan ?? "PRO",
    status: tenant?.status,
    isPending: tenant?.status === "PENDING_PAYMENT",
    isActive: tenant?.status === "ACTIVE",
    isSuspended: tenant?.status === "SUSPENDED",
  };
}
