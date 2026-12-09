// Webhooks: merchants register HTTPS endpoints; PanelPay POSTs signed events to them and logs each attempt.
import { MAX_WEBHOOK_ENDPOINTS, WEBHOOK_TIMEOUT_MS, WEBHOOK_TOLERANCE_SECONDS, normalizeEndpointName, normalizeWebhookUrl, webhookRetryDelay } from "./rules.js";
import { blockedDestination } from "./net.server";
import { decryptSecret, encryptSecret, randomToken } from "./crypto.server";
import { ApiError, input } from "./errors";
import {
  createWebhookEndpoint, deleteWebhookEndpoint, getWebhookTarget, listWebhookDeliveries, listWebhookEndpoints,
  listWebhookTargets, logWebhookDelivery, claimDueWebhookRetries, queueWebhookRetry, rescheduleWebhookRetry, removeWebhookRetry, getWebhookDelivery, type OrderRow, type WebhookTarget,
} from "./store.server";

/**
 * Hex HMAC-SHA256 of `<timestamp>.<raw body>`, sent as X-PanelPay-Signature next to X-PanelPay-Timestamp.
 * Signing the time with the body lets the receiver refuse an old request that someone replays.
 */
export async function signPayload(secret: string, timestamp: number, body: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`)));
  return Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
}
/** What the receiver does: same signature, compared in constant time, and a timestamp that is not too old. */
export async function verifySignature(secret: string, timestamp: string, body: string, signature: string, now = Date.now()): Promise<boolean> {
  const at = Number(timestamp);
  if (!Number.isInteger(at) || Math.abs(now / 1000 - at) > WEBHOOK_TOLERANCE_SECONDS) return false;
  const expected = await signPayload(secret, at, body);
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

function deliver(userId: string, target: WebhookTarget, event: string, data: Record<string, unknown>, orderId: string | null) {
  const body = JSON.stringify({ id: `evt_${randomToken().slice(0, 24)}`, event, created_at: new Date().toISOString(), data });
  return send(userId, target, event, body, orderId, 0, null);
}

/**
 * One delivery attempt, always logged. `attempt` 0 is the first try; `retryId` is the queue row of a retry.
 * A failed payment event stays queued (twice the wait each time) until it is delivered or its retries run out.
 */
async function send(userId: string, target: WebhookTarget, event: string, body: string, orderId: string | null, attempt: number, retryId: string | null, requeue = true) {
  let status_code: number | null = null;
  let error: string | null = null;
  let response_body: string | null = null;
  try {
    error = await blockedDestination(target.url);
    if (!error) {
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = await signPayload(await decryptSecret(target.secret_enc), timestamp, body);
      const response = await fetch(target.url, {
        method: "POST",
        redirect: "manual", // never follow a redirect: it could point at an internal address
        headers: { "Content-Type": "application/json", "User-Agent": "PanelPay-Webhooks/1", "X-PanelPay-Event": event, "X-PanelPay-Timestamp": String(timestamp), "X-PanelPay-Signature": signature, "X-PanelPay-Attempt": String(attempt + 1) },
        body,
        signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
      });
      status_code = response.status;
      response_body = (await response.text().catch(() => "")).slice(0, 500) || null;
      if (status_code >= 300 && status_code < 400) error = "Redirects are not followed";
    }
  } catch (reason) {
    error = reason instanceof Error && reason.name === "TimeoutError" ? "Timed out" : "Could not reach endpoint";
  }
  const ok = status_code !== null && status_code >= 200 && status_code < 300;
  const delay = !ok && requeue && event !== "webhook.test" ? webhookRetryDelay(attempt + 1) : null;
  await logWebhookDelivery(userId, {
    endpoint_id: target.id, endpoint_url: target.url, event, order_id: orderId, status_code, ok, error: ok ? null : error ?? `HTTP ${status_code}`,
    attempt: attempt + 1, status: ok ? "success" : delay !== null ? "retrying" : "failed", response_body, body,
  });
  if (retryId) {
    if (delay !== null) await rescheduleWebhookRetry(retryId, attempt + 1, delay);
    else await removeWebhookRetry(retryId);
  } else if (delay !== null) {
    await queueWebhookRetry({ user_id: userId, endpoint_id: target.id, event, order_id: orderId, body, attempt: attempt + 1 }, delay).catch(() => undefined);
  }
  return ok;
}

/** Sends the retries that are due, one after another. A retry leaves the queue only after it was sent or gave up. */
export async function processWebhookRetries(): Promise<number> {
  const due = await claimDueWebhookRetries();
  for (const retry of due) {
    const target = await getWebhookTarget(retry.user_id, retry.endpoint_id);
    if (!target) { await removeWebhookRetry(retry.id).catch(() => undefined); continue; }
    await send(retry.user_id, target, retry.event, retry.body, retry.order_id, retry.attempt, retry.id).catch(() => false);
  }
  return due.length;
}

/** Sends payment.captured for an order that was just confirmed, to every endpoint of its owner (at most 5). */
export async function sendPaymentCaptured(userId: string, order: OrderRow): Promise<void> {
  const targets = await listWebhookTargets(userId);
  const data = { order_id: order.id, order_reference: order.order_reference, amount: (order.amount_paise / 100).toFixed(2), currency: "INR", upi_id: order.upi_id, status: "paid" };
  for (const target of targets.slice(0, MAX_WEBHOOK_ENDPOINTS)) await deliver(userId, target, "payment.captured", data, order.id).catch(() => false);
}

export async function webhooksView(userId: string) {
  const [endpoints, deliveries] = await Promise.all([listWebhookEndpoints(userId), listWebhookDeliveries(userId)]);
  return { endpoints, deliveries, max_endpoints: MAX_WEBHOOK_ENDPOINTS as number };
}
export async function addWebhookEndpoint(userId: string, body: { name: string; url: string }) {
  const name = input(() => normalizeEndpointName(body.name));
  const url = input(() => normalizeWebhookUrl(body.url));
  const blocked = await blockedDestination(url);
  if (blocked) throw new ApiError("Endpoint must be a public internet address.", 400, "blocked_destination");
  if ((await listWebhookEndpoints(userId)).length >= MAX_WEBHOOK_ENDPOINTS) {
    throw new ApiError(`You can add up to ${MAX_WEBHOOK_ENDPOINTS} endpoints.`, 409, "endpoint_limit_reached");
  }
  const secret = `whsec_${randomToken()}`;
  const endpoint = await createWebhookEndpoint(userId, { name, url, secret_enc: await encryptSecret(secret) });
  if (!endpoint) throw new ApiError("This endpoint URL is already added.", 409, "duplicate_url");
  return { ...(await webhooksView(userId)), secret };
}
export async function removeWebhookEndpoint(userId: string, id: string) {
  if (!(await deleteWebhookEndpoint(userId, id))) throw new ApiError("Endpoint not found.", 404);
  return webhooksView(userId);
}
export async function testWebhookEndpoint(userId: string, id: string) {
  const target = await getWebhookTarget(userId, id);
  if (!target) throw new ApiError("Endpoint not found.", 404);
  const delivered = await deliver(userId, target, "webhook.test", { message: "Test event from PanelPay." }, null);
  return { ...(await webhooksView(userId)), delivered };
}
/** Sends a failed delivery once more, by hand, with the same payload and a fresh signature. */
export async function retryWebhookDelivery(userId: string, deliveryId: string) {
  const delivery = await getWebhookDelivery(userId, deliveryId);
  if (!delivery || !delivery.body) throw new ApiError("This delivery cannot be sent again.", 404);
  if (delivery.ok) throw new ApiError("This delivery already succeeded.", 409);
  const target = delivery.endpoint_id ? await getWebhookTarget(userId, delivery.endpoint_id) : null;
  if (!target) throw new ApiError("The endpoint for this delivery was removed.", 404);
  const delivered = await send(userId, target, delivery.event, delivery.body, delivery.order_id, 0, null, false);
  return { ...(await webhooksView(userId)), delivered };
}
