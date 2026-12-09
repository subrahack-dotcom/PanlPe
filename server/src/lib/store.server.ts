// Every database read and write of PanelPay lives here, so the rules around them stay testable without a database.
// The database is Neon PostgreSQL, reached only from the backend through DATABASE_URL. There is no row-level
// security to lean on: every query here is scoped by the owner's user id, which the caller must already hold
// from the signed-in session or the API key.
import { db, pgCode } from "./db.server";

const one = <T>(rows: readonly T[]): T | null => rows[0] ?? null;

// ---- Sign-in: users, emailed codes and sessions. Passwords, codes and session tokens are stored only as hashes. ----
export type UserRow = { id: string; email: string; password_hash: string; email_verified_at: string | null; full_name: string };
export async function getUserByEmail(email: string): Promise<UserRow | null> {
  return one(await db()<UserRow[]>`select u.id, u.email, u.password_hash, u.email_verified_at, coalesce(p.full_name, '') as full_name
    from users u left join profiles p on p.id = u.id where u.email = ${email}`);
}
/**
 * Creates the account with its profile and merchant id in one transaction. An address that registered but never
 * confirmed its email may register again (new password and details). Null when the address is already confirmed.
 */
export async function createUser(u: { email: string; password_hash: string; full_name: string; phone_number: string | null }): Promise<string | null> {
  return db().begin(async (tx) => {
    const row = one(await tx<{ id: string }[]>`insert into users (email, password_hash) values (${u.email}, ${u.password_hash})
      on conflict (email) do update set password_hash = excluded.password_hash where users.email_verified_at is null returning id`);
    if (!row) return null;
    await tx`insert into profiles (id, full_name, phone_number) values (${row.id}, ${u.full_name}, ${u.phone_number})
      on conflict (id) do update set full_name = excluded.full_name, phone_number = excluded.phone_number`;
    await tx`insert into merchant_accounts (user_id) values (${row.id}) on conflict (user_id) do nothing`;
    return row.id;
  });
}
/** Stores a fresh code. False when the previous one was sent less than `resendSeconds` ago. */
export async function saveAuthCode(userId: string, purpose: "signup" | "reset", codeHash: string, minutes: number, resendSeconds: number): Promise<boolean> {
  const rows = await db()`insert into auth_codes (user_id, purpose, code_hash, expires_at) values (${userId}, ${purpose}, ${codeHash}, now() + make_interval(mins => ${minutes}))
    on conflict (user_id, purpose) do update set code_hash = excluded.code_hash, attempts = 0, sent_at = now(), expires_at = excluded.expires_at
    where auth_codes.sent_at < now() - make_interval(secs => ${resendSeconds}) returning user_id`;
  return rows.length > 0;
}
/** Counts one attempt and returns the stored hash, or null when there is no live code or the attempts are used up. */
export async function tryAuthCode(userId: string, purpose: "signup" | "reset", maxAttempts: number): Promise<string | null> {
  return one(await db()<{ code_hash: string }[]>`update auth_codes set attempts = attempts + 1
    where user_id = ${userId} and purpose = ${purpose} and expires_at > now() and attempts < ${maxAttempts} returning code_hash`)?.code_hash ?? null;
}
export async function clearAuthCode(userId: string, purpose: "signup" | "reset"): Promise<void> {
  await db()`delete from auth_codes where user_id = ${userId} and purpose = ${purpose}`;
}
export async function markEmailVerified(userId: string): Promise<void> {
  await db()`update users set email_verified_at = coalesce(email_verified_at, now()) where id = ${userId}`;
}
/** Sets a new password and signs the account out everywhere. */
export async function setPassword(userId: string, passwordHash: string): Promise<void> {
  await db().begin(async (tx) => {
    await tx`update users set password_hash = ${passwordHash}, email_verified_at = coalesce(email_verified_at, now()) where id = ${userId}`;
    await tx`delete from sessions where user_id = ${userId}`;
  });
}
export async function createSession(tokenHash: string, userId: string, days: number): Promise<void> {
  await db()`insert into sessions (token_hash, user_id, expires_at) values (${tokenHash}, ${userId}, now() + make_interval(days => ${days}))`;
  await db()`delete from sessions where expires_at < now()`;
}
export async function getSessionUser(tokenHash: string): Promise<{ id: string; email: string; full_name: string } | null> {
  return one(await db()<{ id: string; email: string; full_name: string }[]>`select u.id, u.email, coalesce(p.full_name, '') as full_name
    from sessions s join users u on u.id = s.user_id left join profiles p on p.id = u.id where s.token_hash = ${tokenHash} and s.expires_at > now()`);
}
export async function deleteSession(tokenHash: string): Promise<void> {
  await db()`delete from sessions where token_hash = ${tokenHash}`;
}

// ---- Account ----
export type Account = { id: string; full_name: string; phone_number: string | null; pin_code: string; state: string; district: string; full_address: string; mid: string | null };
export async function getAccount(userId: string): Promise<Account | null> {
  return one(await db()<Account[]>`select p.id, p.full_name, p.phone_number, p.pin_code, p.state, p.district, p.full_address, m.mid
    from profiles p left join merchant_accounts m on m.user_id = p.id where p.id = ${userId}`);
}
const PROFILE_COLUMNS = ["full_name", "phone_number", "pin_code", "state", "district", "full_address"] as const;
/** Only the listed profile columns can be written. */
export async function saveProfile(userId: string, data: Record<string, unknown>): Promise<void> {
  const update: Record<string, string> = { updated_at: new Date().toISOString() };
  for (const column of PROFILE_COLUMNS) { const value = data[column]; if (typeof value === "string") update[column] = value; }
  const sql = db();
  await sql`update profiles set ${sql(update)} where id = ${userId}`;
}

// ---- API key ----
export type ApiKeyInfo = { key_hint: string; request_count: number; last_used_at: string | null; created_at: string };
export async function getApiKey(userId: string): Promise<ApiKeyInfo | null> {
  return one(await db()<ApiKeyInfo[]>`select key_hint, request_count::float8 as request_count, last_used_at, created_at from api_keys where user_id = ${userId}`);
}
/** Creates the user's key or replaces it; the old key stops working at once. */
export async function replaceApiKey(userId: string, keyHash: string, keyHint: string): Promise<void> {
  await db()`insert into api_keys (user_id, key_hash, key_hint) values (${userId}, ${keyHash}, ${keyHint})
    on conflict (user_id) do update set key_hash = excluded.key_hash, key_hint = excluded.key_hint, request_count = 0, last_used_at = null, created_at = now()`;
}
/** Resolves an API key hash to its owner and records the use. */
export async function findApiKeyOwner(keyHash: string): Promise<string | null> {
  return one(await db()<{ owner: string | null }[]>`select use_api_key(${keyHash}) as owner`)?.owner ?? null;
}
export async function apiKeyDaily(userId: string, days: number): Promise<{ day: string; requests: number }[]> {
  const since = new Date(Date.now() + 330 * 60000 - days * 864e5).toISOString().slice(0, 10);
  return [...await db()<{ day: string; requests: number }[]>`select day, requests from api_key_usage where user_id = ${userId} and day > ${since}::date`];
}

// ---- FamPay receiving accounts. The app password is only ever stored encrypted and never returned. ----
export type FampayAccount = { id: string; gmail_address: string; upi_id: string; status: string; is_primary: boolean; connected_at: string; last_checked_at: string | null };
export async function listFampayAccounts(userId: string): Promise<FampayAccount[]> {
  return [...await db()<FampayAccount[]>`select id, gmail_address, upi_id, status, is_primary, connected_at, last_checked_at
    from fampay_accounts where user_id = ${userId} order by is_primary desc, connected_at`];
}
export type Mailbox = { id: string; gmail_address: string; app_password_enc: string; last_uid: number };
export async function listFampayMailboxes(userId: string): Promise<Mailbox[]> {
  return [...await db()<Mailbox[]>`select id, gmail_address, app_password_enc, last_uid::float8 as last_uid
    from fampay_accounts where user_id = ${userId} order by is_primary desc, connected_at`];
}
/** Remembers the newest email already read, and whether Gmail still accepts the app password. */
export async function saveMailboxCheck(id: string, lastUid: number | null): Promise<void> {
  await db()`update fampay_accounts set last_checked_at = now(), status = ${lastUid === null ? "error" : "connected"}, last_uid = coalesce(${lastUid}::bigint, last_uid) where id = ${id}`;
}
/** Adds another receiving account. The first one connected becomes the primary. */
export async function saveFampayAccount(userId: string, a: { gmail_address: string; upi_id: string; app_password_enc: string; last_uid: number }): Promise<void> {
  await db()`select add_fampay_account(${userId}, ${a.gmail_address}, ${a.upi_id}, ${a.app_password_enc}, ${a.last_uid}::bigint)`;
}
export async function setPrimaryFampayAccount(userId: string, id: string): Promise<boolean> {
  return one(await db()<{ ok: boolean }[]>`select set_primary_fampay(${userId}, ${id}) as ok`)?.ok === true;
}
/** Removes one account. When it was the primary, the oldest remaining account takes over. */
export async function deleteFampayAccountById(userId: string, id: string): Promise<boolean> {
  return one(await db()<{ ok: boolean }[]>`select remove_fampay_account(${userId}, ${id}) as ok`)?.ok === true;
}
export async function deleteFampayAccounts(userId: string): Promise<void> {
  await db()`delete from fampay_accounts where user_id = ${userId}`;
}

// ---- Orders ----
export type OrderRow = { id: string; order_reference: string | null; amount_paise: number; upi_id: string; status: string; expires_at: string; created_at: string; paid_at: string | null; fampay_account_id: string | null };
const orderColumns = () => db()`id, order_reference, amount_paise, upi_id, status, expires_at, created_at, paid_at, fampay_account_id`;
/** A pending order past its expiry reads as expired everywhere. */
const toOrder = (row: OrderRow): OrderRow => (row.status === "pending" && Date.parse(row.expires_at) < Date.now() ? { ...row, status: "expired" } : row);
export async function createOrder(o: { id: string; user_id: string; order_reference: string | null; amount_paise: number; upi_id: string; fampay_account_id: string; expiry_minutes: number }): Promise<OrderRow | "duplicate_reference" | "amount_in_use"> {
  try {
    const rows = await db()<OrderRow[]>`insert into orders (id, user_id, order_reference, amount_paise, upi_id, fampay_account_id, expires_at)
      values (${o.id}, ${o.user_id}, ${o.order_reference}, ${o.amount_paise}, ${o.upi_id}, ${o.fampay_account_id}, now() + make_interval(mins => ${o.expiry_minutes}))
      returning ${orderColumns()}`;
    const row = rows[0];
    if (!row) throw new Error("order was not saved");
    return toOrder(row);
  } catch (error) {
    if (pgCode(error) === "23505") return "duplicate_reference";
    // Another unpaid order of this exact amount is open on this account (trigger orders_hold_amount).
    if (pgCode(error) === "PP001") return "amount_in_use";
    throw error;
  }
}
export async function getOrder(userId: string, id: string): Promise<OrderRow | null> {
  const row = await getStoredOrder(userId, id);
  return row ? toOrder(row) : null;
}
/** An order by its unguessable id, for the customer's payment page. */
export async function getCheckoutOrder(id: string): Promise<(OrderRow & { user_id: string; payee_name: string }) | null> {
  const row = one(await db()<(OrderRow & { user_id: string; payee_name: string })[]>`select o.id, o.order_reference, o.amount_paise, o.upi_id, o.status, o.expires_at, o.created_at, o.paid_at,
    o.fampay_account_id, o.user_id, coalesce(p.full_name, '') as payee_name from orders o left join profiles p on p.id = o.user_id where o.id = ${id}`);
  return row ? { ...toOrder(row), user_id: row.user_id, payee_name: row.payee_name } : null;
}
/**
 * Orders an alert email may still be about, oldest first: every order not yet settled, including ones past
 * their expiry (a payment for those is a late payment). Statuses are the stored ones, not the displayed ones.
 */
export async function listOpenOrders(userId: string): Promise<OrderRow[]> {
  return [...await db()<OrderRow[]>`select ${orderColumns()} from orders where user_id = ${userId} and status = 'pending'
    and created_at > now() - interval '7 days' order by created_at limit 500`];
}
/** Confirms one payment. Only an order of this owner in one of `from` states can be marked, and only once. */
export async function markOrderPaid(userId: string, id: string, from: string[] = ["pending"]): Promise<boolean> {
  const sql = db();
  return (await sql`update orders set status = 'paid', paid_at = now() where user_id = ${userId} and id = ${id} and status in ${sql(from)} returning id`).length > 0;
}
/** Money arrived after the order expired: flagged for the merchant, never captured automatically. */
export async function markOrderLate(userId: string, id: string): Promise<boolean> {
  return (await db()`update orders set status = 'late_payment' where user_id = ${userId} and id = ${id} and status = 'pending' returning id`).length > 0;
}
/** One order of this owner exactly as stored (a pending order past expiry stays "pending" here). */
export async function getStoredOrder(userId: string, id: string): Promise<OrderRow | null> {
  return one(await db()<OrderRow[]>`select ${orderColumns()} from orders where user_id = ${userId} and id = ${id}`);
}

// ---- Payment alert emails: each one is recorded once, then matched, flagged for review, or ignored. ----
export type AlertStatus = "matched" | "unmatched" | "late" | "rejected_sender" | "ignored" | "resolved" | "dismissed";
export type PaymentAlert = { id: string; mailbox: string; sender: string; subject: string; amount_paise: number | null; named_order_id: string | null; txn_ref: string | null; received_at: string | null; status: string; reason: string | null; order_id: string | null; created_at: string };
const alertColumns = () => db()`id, mailbox, sender, subject, amount_paise, named_order_id, txn_ref, received_at, status, reason, order_id, created_at`;
/** Saves a newly read email. Returns its id, or null when this exact email was already recorded (also by another worker). */
export async function recordAlert(a: { user_id: string; fampay_account_id: string; mailbox: string; message_uid: number; message_id: string | null; sender: string; subject: string; amount_paise: number | null; named_order_id: string | null; txn_ref: string | null; received_at: string | null }): Promise<string | null> {
  const row = one(await db()<{ id: string }[]>`insert into payment_alerts (user_id, fampay_account_id, mailbox, message_uid, message_id, sender, subject, amount_paise, named_order_id, txn_ref, received_at, status, reason)
    values (${a.user_id}, ${a.fampay_account_id}, ${a.mailbox}, ${a.message_uid}::bigint, ${a.message_id}, ${a.sender}, ${a.subject}, ${a.amount_paise}, ${a.named_order_id}, ${a.txn_ref}, ${a.received_at}, 'unmatched', 'processing')
    on conflict do nothing returning id`);
  return row?.id ?? null;
}
/** Moves an alert to its outcome. False when another alert already settled that order or used that bank reference. */
export async function settleAlert(userId: string, id: string, status: AlertStatus, reason: string | null, orderId: string | null, from?: AlertStatus[]): Promise<boolean> {
  const sql = db();
  try {
    const rows = from
      ? await sql`update payment_alerts set status = ${status}, reason = ${reason}, order_id = ${orderId} where user_id = ${userId} and id = ${id} and status in ${sql(from)} returning id`
      : await sql`update payment_alerts set status = ${status}, reason = ${reason}, order_id = ${orderId} where user_id = ${userId} and id = ${id} returning id`;
    return rows.length > 0;
  } catch (error) {
    if (pgCode(error) === "23505") return false;
    throw error;
  }
}
export async function getAlert(userId: string, id: string): Promise<PaymentAlert | null> {
  return one(await db()<PaymentAlert[]>`select ${alertColumns()} from payment_alerts where user_id = ${userId} and id = ${id}`);
}
/** Alerts waiting for the merchant: unmatched, late, or from a sender that could not be verified. */
export async function listAlertsForReview(userId: string): Promise<PaymentAlert[]> {
  return [...await db()<PaymentAlert[]>`select ${alertColumns()} from payment_alerts where user_id = ${userId}
    and status in ('unmatched', 'late', 'rejected_sender') order by created_at desc limit 50`];
}
export async function listOrders(userId: string, limit = 200): Promise<OrderRow[]> {
  return (await db()<OrderRow[]>`select ${orderColumns()} from orders where user_id = ${userId} order by created_at desc limit ${limit}`).map(toOrder);
}
export type OrderSummary = { total: number; paid: number; pending: number; expired: number; failed: number; collected_paise: number };
export async function orderSummary(userId: string): Promise<OrderSummary> {
  const row = one(await db()<Record<keyof OrderSummary, string>[]>`select * from order_summary(${userId})`);
  return { total: Number(row?.total ?? 0), paid: Number(row?.paid ?? 0), pending: Number(row?.pending ?? 0), expired: Number(row?.expired ?? 0), failed: Number(row?.failed ?? 0), collected_paise: Number(row?.collected_paise ?? 0) };
}
export async function orderDaily(userId: string, days: number): Promise<{ day: string; requests: number; revenue_paise: number }[]> {
  const rows = await db()<{ day: string; requests: string; revenue_paise: string }[]>`select * from order_daily(${userId}, ${days})`;
  return rows.map((r) => ({ day: r.day, requests: Number(r.requests), revenue_paise: Number(r.revenue_paise) }));
}

// ---- Webhooks ----
export type WebhookEndpoint = { id: string; name: string; url: string; created_at: string };
export type WebhookTarget = WebhookEndpoint & { secret_enc: string };
export type WebhookDelivery = { id: string; endpoint_url: string; event: string; order_id: string | null; status_code: number | null; ok: boolean; error: string | null; created_at: string; attempt: number; status: string; response_body: string | null };
export async function listWebhookEndpoints(userId: string): Promise<WebhookEndpoint[]> {
  return [...await db()<WebhookEndpoint[]>`select id, name, url, created_at from webhook_endpoints where user_id = ${userId} order by created_at`];
}
export async function listWebhookTargets(userId: string): Promise<WebhookTarget[]> {
  return [...await db()<WebhookTarget[]>`select id, name, url, created_at, secret_enc from webhook_endpoints where user_id = ${userId}`];
}
export async function createWebhookEndpoint(userId: string, e: { name: string; url: string; secret_enc: string }): Promise<WebhookEndpoint | null> {
  return one(await db()<WebhookEndpoint[]>`insert into webhook_endpoints (user_id, name, url, secret_enc) values (${userId}, ${e.name}, ${e.url}, ${e.secret_enc})
    on conflict do nothing returning id, name, url, created_at`);
}
export async function getWebhookTarget(userId: string, id: string): Promise<WebhookTarget | null> {
  return one(await db()<WebhookTarget[]>`select id, name, url, created_at, secret_enc from webhook_endpoints where user_id = ${userId} and id = ${id}`);
}
export async function deleteWebhookEndpoint(userId: string, id: string): Promise<boolean> {
  return (await db()`delete from webhook_endpoints where user_id = ${userId} and id = ${id} returning id`).length > 0;
}
export async function logWebhookDelivery(userId: string, d: { endpoint_id: string; endpoint_url: string; event: string; order_id: string | null; status_code: number | null; ok: boolean; error: string | null; attempt: number; status: "success" | "retrying" | "failed"; response_body: string | null; body: string }): Promise<void> {
  // The endpoint may have been removed while the event was on its way; the log line is kept without the link.
  await db()`insert into webhook_deliveries (user_id, endpoint_id, endpoint_url, event, order_id, status_code, ok, error, attempt, status, response_body, body)
    values (${userId}, (select id from webhook_endpoints where id = ${d.endpoint_id}), ${d.endpoint_url}, ${d.event}, ${d.order_id}, ${d.status_code}, ${d.ok}, ${d.error}, ${d.attempt}, ${d.status}, ${d.response_body}, ${d.body})`;
}
export async function listWebhookDeliveries(userId: string): Promise<WebhookDelivery[]> {
  return [...await db()<WebhookDelivery[]>`select id, endpoint_url, event, order_id, status_code, ok, error, created_at, attempt, status, response_body
    from webhook_deliveries where user_id = ${userId} order by created_at desc limit 100`];
}
/** One logged attempt of this owner, with the payload that was sent, for a manual retry. */
export async function getWebhookDelivery(userId: string, id: string): Promise<{ endpoint_id: string | null; event: string; order_id: string | null; body: string | null; ok: boolean } | null> {
  return one(await db()<{ endpoint_id: string | null; event: string; order_id: string | null; body: string | null; ok: boolean }[]>`select endpoint_id, event, order_id, body, ok
    from webhook_deliveries where user_id = ${userId} and id = ${id}`);
}
export type WebhookRetry = { id: string; user_id: string; endpoint_id: string; event: string; order_id: string | null; body: string; attempt: number };
/** Queues the first retry of a failed delivery. `attempt` is the number of the retry that will run next. */
export async function queueWebhookRetry(r: Omit<WebhookRetry, "id">, delayMinutes: number): Promise<void> {
  await db()`insert into webhook_retries (user_id, endpoint_id, event, order_id, body, attempt, next_at)
    values (${r.user_id}, ${r.endpoint_id}, ${r.event}, ${r.order_id}, ${r.body}, ${r.attempt}, now() + make_interval(mins => ${delayMinutes}))`;
}
/**
 * Reserves the retries that are due for two minutes, so a second worker does not send them too.
 * The rows stay in the queue: a retry is only removed once it was delivered or has run out of attempts,
 * so a crash in the middle loses nothing and the retry is simply picked up again.
 */
export async function claimDueWebhookRetries(limit = 20): Promise<WebhookRetry[]> {
  return [...await db()<WebhookRetry[]>`select id, user_id, endpoint_id, event, order_id, body, attempt from claim_webhook_retries(${limit})`];
}
export async function rescheduleWebhookRetry(id: string, attempt: number, delayMinutes: number): Promise<void> {
  await db()`update webhook_retries set attempt = ${attempt}, next_at = now() + make_interval(mins => ${delayMinutes}), locked_until = null where id = ${id}`;
}
export async function removeWebhookRetry(id: string): Promise<void> {
  await db()`delete from webhook_retries where id = ${id}`;
}

// ---- Background work ----
/** Owners with a recent pending order and at least one connected mailbox. */
export async function listOwnersToVerify(limit = 20): Promise<string[]> {
  return (await db()<{ owner: string }[]>`select owners_to_verify(${limit}) as owner`).map((r) => r.owner);
}
/** True at most once per `seconds` for one owner, so mailbox reads never run back to back, whichever worker asks. */
export async function claimMailCheck(userId: string, seconds: number): Promise<boolean> {
  return one(await db()<{ ok: boolean }[]>`select claim_mail_check(${userId}, ${seconds}) as ok`)?.ok === true;
}
