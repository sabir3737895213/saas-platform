import { getToken, getAdminToken, clearToken, clearAdminToken } from "@/lib/auth";

type TokenType = "tenant" | "admin";

async function request(
  method: string,
  url: string,
  data?: unknown,
  tokenType: TokenType = "tenant",
  opts?: { skipRedirectOn401?: boolean },
): Promise<Response> {
  const token = tokenType === "admin" ? getAdminToken() : getToken();
  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (data !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(url, {
    method,
    headers,
    body: data !== undefined ? JSON.stringify(data) : undefined,
    credentials: "include",
  });

  if (!res.ok) {
    if (res.status === 401 && !opts?.skipRedirectOn401) {
      if (tokenType === "admin") {
        clearAdminToken();
        window.location.href = "/admin/login";
      } else {
        clearToken();
        window.location.href = "/login";
      }
    }
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
  return res;
}

export const apiClient = {
  get:    (url: string, opts?: { skipRedirectOn401?: boolean }) =>
    request("GET",    url, undefined, "tenant", opts),
  post:   (url: string, data: unknown, opts?: { skipRedirectOn401?: boolean }) =>
    request("POST",   url, data,      "tenant", opts),
  patch:  (url: string, data: unknown, opts?: { skipRedirectOn401?: boolean }) =>
    request("PATCH",  url, data,      "tenant", opts),
  delete: (url: string, opts?: { skipRedirectOn401?: boolean }) =>
    request("DELETE", url, undefined, "tenant", opts),
};

export const adminApiClient = {
  get:    (url: string, opts?: { skipRedirectOn401?: boolean }) =>
    request("GET",    url, undefined, "admin", opts),
  post:   (url: string, data: unknown, opts?: { skipRedirectOn401?: boolean }) =>
    request("POST",   url, data,      "admin", opts),
  patch:  (url: string, data: unknown, opts?: { skipRedirectOn401?: boolean }) =>
    request("PATCH",  url, data,      "admin", opts),
  delete: (url: string, opts?: { skipRedirectOn401?: boolean }) =>
    request("DELETE", url, undefined, "admin", opts),
};
