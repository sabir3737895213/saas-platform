import { useAuthStore } from "@/store/auth";

// ── Tenant auth ─────────────────────────────────────────────────────────────
export function getToken(): string | null {
  return useAuthStore.getState().token;
}
export function setToken(token: string): void {
  useAuthStore.getState().setToken(token);
}
export function clearToken(): void {
  useAuthStore.setState({ token: null, user: null });
}
export function isAuthenticated(): boolean {
  return useAuthStore.getState().isAuthenticated();
}

// ── Admin auth ───────────────────────────────────────────────────────────────
export function getAdminToken(): string | null {
  return useAuthStore.getState().adminToken;
}
export function setAdminToken(token: string): void {
  useAuthStore.getState().setAdminToken(token);
}
export function clearAdminToken(): void {
  useAuthStore.setState({ adminToken: null });
}
export function isAdmin(): boolean {
  return useAuthStore.getState().isAdmin();
}
