// Automatic payment verification: read new FamPay alert emails and settle the orders they pay.
// FamApp's "you received" emails carry an amount and a UTR but no order name, so an order is confirmed when a
// verified email says money was received, carries a bank reference, arrived while the order was open, and exactly
// one open order of that mailbox's own FamPay account has that exact amount. The database keeps that true: one
// account holds only one unpaid order per amount, and one UTR settles only one order. Anything else waits for review.
import { decryptSecret } from "./crypto.server";
import { ApiError } from "./errors";
import { readFampayAlerts } from "./mailbox.server";
import {
  claimMailCheck, getAlert, getStoredOrder, listAlertsForReview, listFampayMailboxes, listOpenOrders, markOrderLate, markOrderPaid,
  recordAlert, saveMailboxCheck, settleAlert, type OrderRow,
} from "./store.server";
import { CLOCK_SKEW_SECONDS, LATE_MATCH_MINUTES, MAIL_CHECK_SECONDS, parseAmountToPaise } from "./rules.js";
import { sendPaymentCaptured } from "./webhooks.server";

const ORDER_ID = /\bord_[A-Za-z0-9_-]{1,40}\b/;
const AMOUNT = /(?:₹|rs\.?|inr)\s*([0-9]{1,7}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)/i;
const UTR = /\butr\W{0,5}([0-9]{10,22})\b/i;
const RECEIVED = /\byou(?:\s+have)?(?:\s+successfully)?\s+received\b/i;
const TXN_REF = /(?:upi\s*ref(?:erence)?(?:\s*(?:no|number|id))?|transaction\s*(?:id|ref(?:erence)?)|txn\s*(?:id|ref))\W{0,5}([A-Za-z0-9]{8,35})/i;

/** What an alert email tells us: the order it names, the money it says arrived, the bank's reference, and whether it reports money received. */
export function parseAlert(text: string): { order_id: string | null; amount_paise: number | null; txn_ref: string | null; received: boolean } {
  const order_id = (text.match(ORDER_ID) ?? [])[0] ?? null;
  const raw = (text.match(AMOUNT) ?? [])[1];
  let amount_paise: number | null = null;
  if (raw) { try { amount_paise = parseAmountToPaise(raw.replace(/,/g, "")); } catch { amount_paise = null; } }
  return { order_id, amount_paise, txn_ref: (text.match(UTR) ?? [])[1] ?? (text.match(TXN_REF) ?? [])[1] ?? null, received: RECEIVED.test(text) };
}

export type Decision =
  | { kind: "paid"; order: OrderRow }
  | { kind: "late"; order: OrderRow }
  | { kind: "review"; reason: "unknown_order" | "amount_mismatch" | "no_arrival_time" | "before_order" | "not_a_receipt" | "no_transaction_reference" | "no_matching_order" | "ambiguous_amount" };

type AlertFacts = { order_id: string | null; amount_paise: number | null; txn_ref: string | null; received: boolean; received_at: number | null };
/**
 * What one verified alert email means for the open orders of the FamPay account it arrived on.
 * `orders` must already be limited to that account and to orders not yet settled.
 */
export function decide(alert: AlertFacts, orders: OrderRow[]): Decision {
  const skew = CLOCK_SKEW_SECONDS * 1000;
  if (alert.order_id) {
    const order = orders.find((o) => o.id === alert.order_id);
    if (!order) return { kind: "review", reason: "unknown_order" };
    if (alert.amount_paise !== order.amount_paise) return { kind: "review", reason: "amount_mismatch" };
    if (alert.received_at === null) return { kind: "review", reason: "no_arrival_time" };
    if (alert.received_at < Date.parse(order.created_at) - skew) return { kind: "review", reason: "before_order" };
    if (alert.received_at > Date.parse(order.expires_at) + skew) return { kind: "late", order };
    return { kind: "paid", order };
  }
  // No order named (the normal FamApp email): the amount may stand in for it only when nothing else could be meant.
  if (!alert.received || alert.amount_paise === null) return { kind: "review", reason: "not_a_receipt" };
  if (!alert.txn_ref) return { kind: "review", reason: "no_transaction_reference" };
  if (alert.received_at === null) return { kind: "review", reason: "no_arrival_time" };
  const at = alert.received_at;
  const same = orders.filter((o) => o.amount_paise === alert.amount_paise && at >= Date.parse(o.created_at) - skew);
  const open = same.filter((o) => at <= Date.parse(o.expires_at) + skew);
  if (open.length > 1) return { kind: "review", reason: "ambiguous_amount" };
  if (open[0]) return { kind: "paid", order: open[0] };
  const expired = same.filter((o) => at <= Date.parse(o.expires_at) + LATE_MATCH_MINUTES * 60_000);
  if (expired.length === 1 && expired[0]) return { kind: "late", order: expired[0] };
  return { kind: "review", reason: "no_matching_order" };
}

export type VerifyResult = { checked: number; paid: string[]; late: string[]; needs_review: number; accounts: number; mailbox_unavailable: boolean };

/** Reads the new emails of the owner's mailboxes (or of one account only) and settles what they prove. */
export async function verifyOrders(userId: string, onlyAccountId: string | null = null): Promise<VerifyResult> {
  const mailboxes = (await listFampayMailboxes(userId)).filter((m) => !onlyAccountId || m.id === onlyAccountId);
  const open = await listOpenOrders(userId);
  const result: VerifyResult = { checked: 0, paid: [], late: [], needs_review: 0, accounts: mailboxes.length, mailbox_unavailable: false };
  for (const mailbox of mailboxes) {
    let appPassword: string;
    try { appPassword = await decryptSecret(mailbox.app_password_enc); } catch { result.mailbox_unavailable = true; continue; }
    const read = await readFampayAlerts(mailbox.gmail_address, appPassword, Number(mailbox.last_uid));
    if (read === null) { result.mailbox_unavailable = true; await saveMailboxCheck(mailbox.id, null).catch(() => undefined); continue; }
    // A payment only counts for orders created on this very account.
    const mine = open.filter((o) => o.fampay_account_id === mailbox.id);
    for (const alert of read.alerts) {
      result.checked += 1;
      const parsed = parseAlert(alert.text);
      const id = await recordAlert({
        user_id: userId, fampay_account_id: mailbox.id, mailbox: mailbox.gmail_address, message_uid: alert.uid, message_id: alert.message_id,
        sender: alert.sender.slice(0, 254), subject: alert.subject.slice(0, 200), amount_paise: parsed.amount_paise, named_order_id: parsed.order_id,
        txn_ref: parsed.txn_ref, received_at: alert.received_at === null ? null : new Date(alert.received_at).toISOString(),
      });
      if (!id) continue; // this exact email was already processed
      if (!alert.trusted) { await settleAlert(userId, id, "rejected_sender", "sender_not_verified", null); continue; }
      if (!parsed.order_id && parsed.amount_paise === null) { await settleAlert(userId, id, "ignored", "not_a_payment", null); continue; }
      const decision = decide({ ...parsed, received_at: alert.received_at }, mine);
      // FamApp also emails about money sent, offers and the like: those are not payments to an order.
      if (decision.kind === "review" && decision.reason === "not_a_receipt") { await settleAlert(userId, id, "ignored", "not_a_receipt", null); continue; }
      if (decision.kind === "review") { await settleAlert(userId, id, "unmatched", decision.reason, null); result.needs_review += 1; continue; }
      const order = decision.order;
      if (decision.kind === "late") {
        await markOrderLate(userId, order.id);
        await settleAlert(userId, id, "late", "after_expiry", order.id);
        result.late.push(order.id); result.needs_review += 1;
        mine.splice(mine.indexOf(order), 1);
        continue;
      }
      // The alert claims the order first (one alert per order, enforced by the database), then the order is marked.
      if (!(await settleAlert(userId, id, "matched", null, order.id))) { await settleAlert(userId, id, "unmatched", "order_already_settled", null); result.needs_review += 1; continue; }
      if (!(await markOrderPaid(userId, order.id))) { await settleAlert(userId, id, "unmatched", "order_already_settled", null); result.needs_review += 1; continue; }
      result.paid.push(order.id);
      mine.splice(mine.indexOf(order), 1);
      await sendPaymentCaptured(userId, order).catch(() => undefined);
    }
    await saveMailboxCheck(mailbox.id, read.last_uid);
  }
  return result;
}

/** Same as verifyOrders, but does nothing when this owner's mailboxes were read a few seconds ago. */
export async function verifyOrdersSoon(userId: string, onlyAccountId: string | null = null): Promise<VerifyResult | null> {
  if (!(await claimMailCheck(userId, MAIL_CHECK_SECONDS))) return null;
  return verifyOrders(userId, onlyAccountId);
}

// ---- Manual review: the merchant decides what an unmatched or late payment email was for. ----
export const reviewView = (userId: string) => listAlertsForReview(userId);
/** The merchant confirms that this email paid that order. The amounts must agree and the order must still be open. */
export async function acceptAlert(userId: string, alertId: string, orderId: string) {
  const alert = await getAlert(userId, alertId);
  if (!alert || !["unmatched", "late"].includes(alert.status)) throw new ApiError("This payment email is no longer waiting for review.", 404);
  const order = await getStoredOrder(userId, orderId.trim());
  if (!order) throw new ApiError("Order not found.", 404);
  if (!["pending", "late_payment"].includes(order.status)) throw new ApiError("This order is already settled.", 409, "order_already_settled");
  if (alert.amount_paise === null || alert.amount_paise !== order.amount_paise) throw new ApiError("The amount in this email does not match the order amount.", 409, "amount_mismatch");
  if (!(await settleAlert(userId, alertId, "resolved", "accepted_by_merchant", order.id, ["unmatched", "late"]))) throw new ApiError("This order is already settled by another payment.", 409, "order_already_settled");
  if (!(await markOrderPaid(userId, order.id, ["pending", "late_payment"]))) {
    await settleAlert(userId, alertId, "unmatched", "order_already_settled", null);
    throw new ApiError("This order is already settled.", 409, "order_already_settled");
  }
  await sendPaymentCaptured(userId, order).catch(() => undefined);
  return listAlertsForReview(userId);
}
export async function dismissAlert(userId: string, alertId: string) {
  if (!(await settleAlert(userId, alertId, "dismissed", "dismissed_by_merchant", null, ["unmatched", "late", "rejected_sender"]))) throw new ApiError("This payment email is no longer waiting for review.", 404);
  return listAlertsForReview(userId);
}
