// The background pass: confirms payments for merchants with open orders (even when nobody is watching a payment
// page) and re-sends failed payment webhooks that are due. Safe to run from several workers at once: mailbox
// reads are claimed per owner in the database, every email is recorded once, and due retries are leased.
import { sha256Hex } from "./crypto.server";
import { listOwnersToVerify } from "./store.server";
import { verifyOrdersSoon } from "./verification.server";
import { processWebhookRetries } from "./webhooks.server";

export async function runBackgroundPass(): Promise<{ owners: number; paid: number; retried: number }> {
  let paid = 0;
  const owners = await listOwnersToVerify();
  for (const owner of owners) {
    try { paid += (await verifyOrdersSoon(owner))?.paid.length ?? 0; } catch (error) { console.error("verify failed", error); }
  }
  const retried = await processWebhookRetries().catch((error) => { console.error("webhook retries failed", error); return 0; });
  return { owners: owners.length, paid, retried };
}
/** Only the scheduler may start a pass: it must send `Authorization: Bearer <PANELPAY_WORKER_SECRET>`. */
export async function cronFailure(request: Request): Promise<Response | null> {
  const secret = process.env["PANELPAY_WORKER_SECRET"];
  if (!secret || secret.length < 16) return new Response("Server configuration error", { status: 500 });
  const token = /^Bearer ([^\s,]+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  // Hashes of equal length are compared, so the comparison time says nothing about the secret.
  if (!token || (await sha256Hex(token)) !== (await sha256Hex(secret))) return new Response("Unauthorized", { status: 401 });
  return null;
}
