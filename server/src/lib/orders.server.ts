// Orders: created by a merchant's own server with an API key, paid to the merchant's primary FamPay UPI ID.
import { toString as qrToString } from "qrcode/lib/browser.js";
import { ORDER_EXPIRY_MINUTES, normalizeOrderReference, parseAmountToPaise } from "./rules.js";
import { randomToken, sha256Hex } from "./crypto.server";
import { ApiError, input } from "./errors";
import { createOrder, findApiKeyOwner, getAccount, getCheckoutOrder, getOrder, listFampayAccounts, type OrderRow } from "./store.server";
import { verifyOrdersSoon } from "./verification.server";

export function upiLink(order: { upi_id: string; payee_name: string; amount_paise: number; id: string }): string {
  const params = new URLSearchParams({ pa: order.upi_id, pn: order.payee_name || "PanelPay Merchant", am: (order.amount_paise / 100).toFixed(2), cu: "INR", tn: order.id, tr: order.id });
  return `upi://pay?${params.toString()}`;
}
async function present(order: OrderRow, payeeName: string) {
  const link = upiLink({ ...order, payee_name: payeeName });
  return {
    id: order.id,
    order_reference: order.order_reference,
    amount: (order.amount_paise / 100).toFixed(2),
    currency: "INR",
    status: order.status,
    upi_id: order.upi_id,
    upi_link: link,
    qr_svg: await qrToString(link, { type: "svg", margin: 1 }),
    expires_at: order.expires_at,
    created_at: order.created_at,
    paid_at: order.paid_at ?? null,
  };
}
/** The owner of the API key in `Authorization: Bearer …`, or a 401. Every use is counted. */
export async function apiKeyOwner(request: Request): Promise<string> {
  const key = /^Bearer\s+(\S{8,200})$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const owner = key ? await findApiKeyOwner(await sha256Hex(key)) : null;
  if (!owner) throw new ApiError("Send a valid API key as: Authorization: Bearer YOUR_API_KEY", 401, "invalid_api_key");
  return owner;
}
export async function createOrderFor(owner: string, body: Record<string, unknown>, origin: string) {
  const amount_paise = input(() => parseAmountToPaise(body["amount"]));
  const order_reference = input(() => normalizeOrderReference(body["order_reference"]));
  // Primary account first. An account can hold only one unpaid order per exact amount (that is what lets a payment
  // email be matched to its order), so when the amount is taken there, the next connected account is used.
  const accounts = (await listFampayAccounts(owner)).filter((a) => a.is_primary || a.status !== "error");
  if (!accounts.length) throw new ApiError("Connect a FamPay UPI account in Integrations before creating orders.", 409, "no_receiving_account");
  const id = `ord_${randomToken().slice(0, 20)}`;
  let order: Awaited<ReturnType<typeof createOrder>> = "amount_in_use";
  for (const fampay of accounts) {
    order = await createOrder({ id, user_id: owner, order_reference, amount_paise, upi_id: fampay.upi_id, fampay_account_id: fampay.id, expiry_minutes: ORDER_EXPIRY_MINUTES });
    if (order !== "amount_in_use") break;
  }
  if (order === "duplicate_reference") throw new ApiError("An order with this order_reference already exists.", 409, "duplicate_reference");
  if (order === "amount_in_use") throw new ApiError("Another unpaid order for this exact amount is already open. Wait for it to be paid or expire, or use a slightly different amount.", 409, "amount_busy");
  const payee = (await getAccount(owner))?.full_name ?? "";
  return { ...(await present(order, payee)), payment_url: `${origin}/pay/${order.id}` };
}
/** One order of this owner. While it still waits for money, the owner's FamPay emails are checked first. */
export async function readOrderFor(owner: string, id: string, origin: string) {
  let order = await getOrder(owner, id);
  if (!order) throw new ApiError("Order not found.", 404, "order_not_found");
  if (order.status === "pending" && (await verifyOrdersSoon(owner, order.fampay_account_id).catch(() => null))) order = (await getOrder(owner, id)) ?? order;
  const payee = (await getAccount(owner))?.full_name ?? "";
  return { ...(await present(order, payee)), payment_url: `${origin}/pay/${order.id}` };
}
/** What the customer's payment page shows. The unguessable order id is the only secret; nothing private is returned. */
export async function checkoutView(id: string) {
  if (!/^ord_[A-Za-z0-9_-]{1,40}$/.test(id)) throw new ApiError("This payment link is not valid.", 404);
  let order = await getCheckoutOrder(id);
  if (!order) throw new ApiError("This payment link is not valid.", 404);
  if (order.status === "pending" && (await verifyOrdersSoon(order.user_id, order.fampay_account_id).catch(() => null))) order = (await getCheckoutOrder(id)) ?? order;
  const { created_at: _created, ...view } = await present(order, order.payee_name);
  return { ...view, payee_name: order.payee_name || "PanelPay Merchant" };
}
