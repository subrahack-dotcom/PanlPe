// The only place the frontend talks to the PanelPay REST API (Railway). Base address: VITE_PANELPAY_API_URL.
// The session is a bearer token kept in this browser (API and frontend are on different domains, so no cookie).
export type Result<T> = { ok: true; data: T } | { ok: false; error: string; status: number; code: string | null };
type Envelope<T> = Result<T> & { token?: string | null };

const TOKEN_KEY = "panelpay_session";
export const API_URL = String(import.meta.env["VITE_PANELPAY_API_URL"] ?? "").trim().replace(/\/+$/, "");

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try { return window.localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
function setToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try { if (token) window.localStorage.setItem(TOKEN_KEY, token); else window.localStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ }
}

/** POSTs JSON to the API and returns its Result. Network and config failures become a failed Result too. */
export async function apiCall<T>(path: string, body?: unknown): Promise<Result<T>> {
  if (!API_URL) return { ok: false, error: "The PanelPay API address is not set (VITE_PANELPAY_API_URL).", status: 503, code: "api_not_configured" };
  const token = getToken();
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body ?? {}),
    });
  } catch {
    return { ok: false, error: "The PanelPay server is not reachable right now.", status: 503, code: "backend_unreachable" };
  }
  let json: Envelope<T>;
  try { json = (await response.json()) as Envelope<T>; }
  catch { return { ok: false, error: "The PanelPay server sent an unexpected reply.", status: response.status || 502, code: null }; }
  if ("token" in json) setToken(json.token ?? null);
  if (!json.ok && json.status === 401) setToken(null);
  return json;
}
