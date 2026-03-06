import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  plan: string;
  paymentVerified: boolean;
  messagesUsed: number;
  tokensUsed: number;
  preferredLocale?: string | null;
  preferredLanguage?: string | null;
}

interface AuthState {
  token: string | null;
  adminToken: string | null;
  user: AuthUser | null;

  setToken: (token: string) => void;
  setAdminToken: (token: string) => void;
  setUser: (user: AuthUser) => void;
  logout: () => void;
  logoutAdmin: () => void;
  isAuthenticated: () => boolean;
  isAdmin: () => boolean;
}

function parseJwt(token: string): any {
  try {
    return JSON.parse(atob(token.split(".")[1]));
  } catch {
    return null;
  }
}

function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  const payload = parseJwt(token);
  return !!payload && payload.exp * 1000 > Date.now();
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      adminToken: null,
      user: null,

      setToken: (token) => set({ token }),
      setAdminToken: (adminToken) => set({ adminToken }),
      setUser: (user) => set({ user }),

      logout: () => {
        set({ token: null, user: null });
        window.location.href = "/login";
      },

      logoutAdmin: () => {
        set({ adminToken: null });
        window.location.href = "/admin/login";
      },

      isAuthenticated: () => isTokenValid(get().token),

      isAdmin: () => {
        const t = get().adminToken;
        if (!isTokenValid(t)) return false;
        const payload = parseJwt(t!);
        return payload?.role === "SUPERADMIN";
      },
    }),
    {
      name: "whatsdash-auth",
      partialize: (state) => ({
        token: state.token,
        adminToken: state.adminToken,
        user: state.user,
      }),
    }
  )
);
