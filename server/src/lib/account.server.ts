// Owner-only profile, API key and transaction views.
import { validateProfile } from "./profile-validation.js";
import { fillDays } from "./analytics.js";
import { randomToken, sha256Hex } from "./crypto.server";
import { ApiError, input } from "./errors";
import { apiKeyDaily, getAccount, getApiKey, listOrders, orderDaily, orderSummary, replaceApiKey, saveProfile } from "./store.server";

export const API_KEY_PREFIX = "pp_live_";
export const keyHint = (key: string) => `${key.slice(0, API_KEY_PREFIX.length + 4)}…${key.slice(-4)}`;

export async function profileView(userId: string) {
  const account = await getAccount(userId);
  if (!account) throw new ApiError("Profile not found.", 404);
  return account;
}
export async function updateProfileFor(userId: string, body: Record<string, unknown>) {
  await saveProfile(userId, input(() => validateProfile(body) as Record<string, unknown>));
  return profileView(userId);
}
export async function apiKeyView(userId: string) {
  const [info, daily] = await Promise.all([getApiKey(userId), apiKeyDaily(userId, 30)]);
  return { info, daily: fillDays(daily, 30).map((d: { day: string; requests: number }) => ({ day: d.day, requests: d.requests })) };
}
/** Creates or rolls the key. The full key is returned only here; only its hash is stored. */
export async function rollApiKey(userId: string) {
  const key = API_KEY_PREFIX + randomToken();
  await replaceApiKey(userId, await sha256Hex(key), keyHint(key));
  return { key, info: await getApiKey(userId) };
}
export async function transactionsView(userId: string) {
  const [orders, summary, daily] = await Promise.all([listOrders(userId), orderSummary(userId), orderDaily(userId, 30)]);
  return {
    summary,
    daily: fillDays(daily, 30) as { day: string; requests: number; revenue_paise: number }[],
    orders: orders.map((o) => ({ id: o.id, order_reference: o.order_reference, amount: (o.amount_paise / 100).toFixed(2), upi_id: o.upi_id, status: o.status, created_at: o.created_at, paid_at: o.paid_at })),
  };
}
