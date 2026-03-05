import { useAuthStore } from "@/store/auth";
import { queryClient } from "@/lib/queryClient";

export function useAuth() {
  const store = useAuthStore();

  return {
    isAuthenticated: store.isAuthenticated(),
    isAdmin: store.isAdmin(),
    user: store.user,
    token: store.token,

    logout() {
      store.logout();
      queryClient.clear();
    },

    logoutAdmin() {
      store.logoutAdmin();
      queryClient.clear();
    },
  };
}
