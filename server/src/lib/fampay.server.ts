// Owner-only Gmail + FamPay UPI connections. The app password is checked against Gmail, then stored encrypted.
// A merchant keeps up to MAX_FAMPAY_ACCOUNTS accounts: one primary (new orders are paid to it) and the rest standby.
import { MAX_FAMPAY_ACCOUNTS, normalizeAppPassword, normalizeGmail, normalizeUpiId } from "./rules.js";
import { encryptSecret } from "./crypto.server";
import { ApiError, input } from "./errors";
import { checkMailbox } from "./mailbox.server";
import { deleteFampayAccountById, deleteFampayAccounts, listFampayAccounts, saveFampayAccount, setPrimaryFampayAccount } from "./store.server";

export async function fampayView(userId: string) {
  const accounts = await listFampayAccounts(userId);
  const primary = accounts.find((a) => a.is_primary) ?? null;
  return { accounts, primary, account: primary };
}
export async function connectFampayAccount(userId: string, body: { gmail_address: string; upi_id: string; app_password: string }) {
  const gmail = input(() => normalizeGmail(body.gmail_address));
  const upi = input(() => normalizeUpiId(body.upi_id));
  const password = input(() => normalizeAppPassword(body.app_password));
  const existing = await listFampayAccounts(userId);
  if (existing.length >= MAX_FAMPAY_ACCOUNTS) throw new ApiError(`You can connect at most ${MAX_FAMPAY_ACCOUNTS} FamPay accounts. Disconnect one first.`, 409, "account_limit_reached");
  if (existing.some((a) => a.gmail_address === gmail)) throw new ApiError("That Gmail address is already connected.", 409, "duplicate_gmail");
  if (existing.some((a) => a.upi_id === upi)) throw new ApiError("That FamPay UPI ID is already connected.", 409, "duplicate_upi");
  const check = await checkMailbox(gmail, password);
  if (!check.ok) {
    throw check.reason === "auth"
      ? new ApiError("Gmail rejected this App Password. Check the address, IMAP access and the 16-letter password.", 400, "mailbox_auth_failed")
      : new ApiError("Could not reach Gmail right now. Try again in a minute.", 502, "mailbox_unreachable");
  }
  try { await saveFampayAccount(userId, { gmail_address: gmail, upi_id: upi, app_password_enc: await encryptSecret(password), last_uid: check.last_uid }); }
  catch (error) {
    // The database itself refuses a 6th account or a duplicate, even when two requests arrive together.
    const message = error instanceof Error ? error.message : "";
    if (message.includes("account_limit_reached")) throw new ApiError(`You can connect at most ${MAX_FAMPAY_ACCOUNTS} FamPay accounts. Disconnect one first.`, 409, "account_limit_reached");
    if (message.includes("duplicate key")) throw new ApiError("That FamPay account is already connected.", 409, "duplicate_account");
    throw error;
  }
  return { ...(await fampayView(userId)), fampay_alerts: check.fampay_alerts };
}
export async function setPrimaryFampay(userId: string, id: string) {
  if (!(await setPrimaryFampayAccount(userId, id))) throw new ApiError("That FamPay account is not connected to your account.", 404);
  return fampayView(userId);
}
export async function disconnectFampay(userId: string, id: string | null) {
  if (id) { if (!(await deleteFampayAccountById(userId, id))) throw new ApiError("That FamPay account is not connected to your account.", 404); }
  else await deleteFampayAccounts(userId);
  return fampayView(userId);
}
