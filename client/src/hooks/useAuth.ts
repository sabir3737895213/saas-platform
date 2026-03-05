import { isAuthenticated, isAdmin, clearToken, clearAdminToken } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";

export function useAuth() {
  return {
    isAuthenticated: isAuthenticated(),
    isAdmin: isAdmin(),

    logout() {
      clearToken();
      queryClient.clear();
      window.location.href = "/login";
    },

    logoutAdmin() {
      clearAdminToken();
      queryClient.clear();
      window.location.href = "/admin/login";
    },
  };
}
