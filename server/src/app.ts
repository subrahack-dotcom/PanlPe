// PanelPay REST API (Railway). One fetch handler for everything:
//   /api/public/health              health check
//   /api/public/v1/*                merchant API (API key, open CORS)
//   /api/public/jobs/verify-payments  background pass (worker secret)
//   /api/auth/*, /api/app/*, /api/checkout/:id   dashboard API for the Vercel frontend (bearer session, allowed origins only)
// Dashboard routes answer Result<T> ({ ok, data } | { ok:false, error, status, code }) and add `token` when a session is issued or cleared.
import { z } from "zod";
import { runWithRequest } from "./context";
import { registerAccount, requestReset, resendSignupCode, resetAccountPassword, sessionUser, signInAccount, signOutAccount, verifySignup } from "./lib/auth.server";
import { apiKeyView, profileView, rollApiKey, transactionsView, updateProfileFor } from "./lib/account.server";
import { ApiError, toResult } from "./lib/errors";
import { connectFampayAccount, disconnectFampay, fampayView, setPrimaryFampay } from "./lib/fampay.server";
import { preflight, publicOrigin, readJson, respond } from "./lib/http.server";
import { cronFailure, runBackgroundPass } from "./lib/jobs.server";
import { apiKeyOwner, checkoutView, createOrderFor, readOrderFor } from "./lib/orders.server";
import { acceptAlert, dismissAlert, reviewView, verifyOrdersSoon } from "./lib/verification.server";
import { addWebhookEndpoint, removeWebhookEndpoint, retryWebhookDelivery, testWebhookEndpoint, webhooksView } from "./lib/webhooks.server";

const text = (max: number) => z.string().max(max);
const idBody = z.object({ id: z.string().uuid() });
const emailBody = z.object({ email: text(320) });

type Handler = (body: unknown) => Promise<unknown>;
type AppHandler = (userId: string, body: unknown) => Promise<unknown>;
const p = <S extends z.ZodTypeAny>(schema: S, body: unknown): z.infer<S> => {
  const r = schema.safeParse(body ?? {});
  if (!r.success) throw new ApiError(r.error.issues[0]?.message ?? "Invalid request.", 400);
  return r.data;
};

// Public sign-in routes: POST /api/auth/<name>
const AUTH: Record<string, [Handler, string]> = {
  me: [async () => sessionUser(), "Unable to check your session."],
  register: [async (b) => { await registerAccount(p(z.object({ email: text(320), password: text(400), full_name: text(200), phone_number: text(40) }), b)); return null; }, "Unable to create your account."],
  "resend-code": [async (b) => { await resendSignupCode(p(emailBody, b).email); return null; }, "Unable to send the code."],
  "verify-email": [async (b) => { const d = p(z.object({ email: text(320), code: text(20) }), b); return verifySignup(d.email, d.code); }, "Unable to verify your email."],
  "sign-in": [async (b) => { const d = p(z.object({ email: text(320), password: text(400) }), b); return signInAccount(d.email, d.password); }, "Unable to sign you in."],
  "request-reset": [async (b) => { await requestReset(p(emailBody, b).email); return null; }, "Unable to send the reset code."],
  "reset-password": [async (b) => resetAccountPassword(p(z.object({ email: text(320), code: text(20), password: text(400) }), b)), "Unable to update your password."],
  "sign-out": [async () => { await signOutAccount(); return null; }, "Unable to sign you out."],
};
// Signed-in routes: POST /api/app/<name>. The owner always comes from the session, never from the body.
const APP: Record<string, [AppHandler, string]> = {
  profile: [(u) => profileView(u), "Unable to load your account."],
  "profile/update": [(u, b) => updateProfileFor(u, p(z.object({ full_name: text(200), phone_number: text(40), pin_code: text(20).optional(), state: text(200).optional(), district: text(200).optional(), full_address: text(1000).optional() }), b) as never), "Unable to save your profile."],
  "api-key": [(u) => apiKeyView(u), "Unable to load your API key."],
  "api-key/create": [(u) => rollApiKey(u), "Unable to create your API key."],
  fampay: [(u) => fampayView(u), "Unable to load your FamPay connection."],
  "fampay/connect": [(u, b) => connectFampayAccount(u, p(z.object({ gmail_address: text(254), upi_id: text(100), app_password: text(40) }), b)), "Unable to update your FamPay connection."],
  "fampay/primary": [(u, b) => setPrimaryFampay(u, p(idBody, b).id), "Unable to change the primary account."],
  "fampay/disconnect": [(u, b) => disconnectFampay(u, p(z.object({ id: z.string().uuid().nullable() }), b).id), "Unable to update your FamPay connection."],
  transactions: [(u) => transactionsView(u), "Unable to load transactions."],
  webhooks: [(u) => webhooksView(u), "Unable to load webhooks."],
  "webhooks/add": [(u, b) => addWebhookEndpoint(u, p(z.object({ name: text(200), url: text(600) }), b)), "Unable to update webhooks."],
  "webhooks/remove": [(u, b) => removeWebhookEndpoint(u, p(idBody, b).id), "Unable to update webhooks."],
  "webhooks/test": [(u, b) => testWebhookEndpoint(u, p(idBody, b).id), "Unable to send the test event."],
  "webhooks/retry": [(u, b) => retryWebhookDelivery(u, p(idBody, b).id), "Unable to send the delivery again."],
  review: [(u) => reviewView(u), "Unable to load payments for review."],
  "review/accept": [(u, b) => { const d = p(z.object({ id: z.string().uuid(), order_id: z.string().regex(/^\s*ord_[A-Za-z0-9_-]{1,40}\s*$/, "Enter a valid order ID.") }), b); return acceptAlert(u, d.id, d.order_id); }, "Unable to confirm this payment."],
  "review/dismiss": [(u, b) => dismissAlert(u, p(idBody, b).id), "Unable to dismiss this payment."],
};

/** Origins allowed to call the dashboard API: PANELPAY_ALLOWED_ORIGINS (comma separated) plus PANELPAY_APP_URL. */
export function allowedOrigin(origin: string | null): string | null {
  if (!origin) return null;
  const list = `${process.env["PANELPAY_ALLOWED_ORIGINS"] ?? ""},${process.env["PANELPAY_APP_URL"] ?? ""}`
    .split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean);
  if (list.includes("*") || list.includes(origin)) return origin;
  return null;
}
function corsHeaders(request: Request): Record<string, string> {
  const origin = allowedOrigin(request.headers.get("origin"));
  return {
    ...(origin ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {}),
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600",
    "Cache-Control": "no-store",
  };
}
async function body(request: Request): Promise<unknown> {
  try { return await readJson(request); } catch { return {}; }
}

export async function handle(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (path === "/" || path === "/api/public/health") return Response.json({ status: "ok", service: "PanelPay API" }, { headers: { "Cache-Control": "no-store" } });

  // Merchant REST API
  if (path.startsWith("/api/public/v1/")) {
    if (request.method === "OPTIONS") return preflight();
    if (path === "/api/public/v1/orders" && request.method === "POST")
      return respond(async () => createOrderFor(await apiKeyOwner(request), await readJson(request), publicOrigin(request)), "Unable to process the order.", 201);
    if (path === "/api/public/v1/orders/verify" && request.method === "POST")
      return respond(async () => (await verifyOrdersSoon(await apiKeyOwner(request))) ?? { checked: 0, paid: [], late: [], needs_review: 0, accounts: 0, mailbox_unavailable: false, skipped: "checked_moments_ago" }, "Unable to verify payments right now.");
    const m = /^\/api\/public\/v1\/orders\/([^/]+)$/.exec(path);
    if (m && request.method === "GET") return respond(async () => {
      const owner = await apiKeyOwner(request);
      const id = decodeURIComponent(m[1] ?? "");
      if (!/^ord_[A-Za-z0-9_-]{1,40}$/.test(id)) throw new ApiError("Order not found.", 404, "order_not_found");
      return readOrderFor(owner, id, publicOrigin(request));
    }, "Unable to load the order.");
    return Response.json({ error: "Not found.", code: "not_found" }, { status: 404 });
  }

  if (path === "/api/public/jobs/verify-payments" && request.method === "POST") {
    const failure = await cronFailure(request);
    if (failure) return failure;
    return Response.json({ success: true, ...(await runBackgroundPass()) });
  }

  // Dashboard API for the frontend
  const cors = corsHeaders(request);
  const isAuth = path.startsWith("/api/auth/"), isApp = path.startsWith("/api/app/"), isCheckout = path.startsWith("/api/checkout/");
  if (!isAuth && !isApp && !isCheckout) return Response.json({ error: "Not found." }, { status: 404, headers: cors });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return Response.json({ ok: false, error: "Use POST.", status: 405, code: null }, { status: 405, headers: cors });

  const send = (result: unknown, issued?: string | null) =>
    Response.json(issued === undefined ? result : { ...(result as object), token: issued }, { headers: cors });

  if (isCheckout) {
    const id = decodeURIComponent(path.slice("/api/checkout/".length));
    if (!/^[A-Za-z0-9_-]{5,44}$/.test(id)) return send({ ok: false, error: "Payment not found.", status: 404, code: "order_not_found" });
    return send(await toResult(() => checkoutView(id), "Unable to load this payment."));
  }
  const input = await body(request);
  if (isAuth) {
    const entry = AUTH[path.slice("/api/auth/".length)];
    if (!entry) return send({ ok: false, error: "Not found.", status: 404, code: null });
    const { value, issued } = await runWithRequest(request, () => toResult(() => entry[0](input), entry[1]));
    return send(value, issued);
  }
  const entry = APP[path.slice("/api/app/".length)];
  if (!entry) return send({ ok: false, error: "Not found.", status: 404, code: null });
  const { value } = await runWithRequest(request, async () => {
    const user = await sessionUser();
    if (!user) return { ok: false as const, error: "Sign in to access your account.", status: 401, code: "unauthorized" };
    return toResult(() => entry[0](user.id, input), entry[1]);
  });
  return send(value);
}
