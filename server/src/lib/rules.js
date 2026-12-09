// Shared account rules: one place so registration, sign-in and reset enforce the same limits.
export const OTP_LENGTH = 6;
export const OTP_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_SECONDS = 60;
export const SESSION_DAYS = 30;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;
export function normalizeEmail(input) {
 const email = String(input ?? '').trim().toLowerCase();
 if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
 return email;
}
export function validatePassword(input) {
 const password = String(input ?? '');
 if (password.length < PASSWORD_MIN) throw new Error(`Password must be at least ${PASSWORD_MIN} characters.`);
 if (password.length > PASSWORD_MAX) throw new Error('Password is too long.');
 return password;
}
export function normalizeCode(input) {
 const code = String(input ?? '').replace(/\s/g, '');
 if (!new RegExp(`^\\d{${OTP_LENGTH}}$`).test(code)) throw new Error(`Enter the ${OTP_LENGTH}-digit code from your email.`);
 return code;
}
// FamPay integration rules.
export const UPI_SUFFIXES = ['@fam', '@yesfam'];
export const MAX_FAMPAY_ACCOUNTS = 5;
// Payment verification reads every alert email it has not read yet (no time window), at most MAX_ALERTS_PER_CHECK per pass, oldest first.
export const MAX_ALERTS_PER_CHECK = 25;
export function normalizeGmail(input) {
 const email = normalizeEmail(input);
 if (!/@(gmail|googlemail)\.com$/.test(email)) throw new Error('Use the Gmail address linked to your FamPay account.');
 return email;
}
export function normalizeUpiId(input) {
 const upi = String(input ?? '').trim().toLowerCase();
 if (!/^[a-z0-9._-]{2,64}@[a-z]+$/.test(upi) || !UPI_SUFFIXES.some((s) => upi.endsWith(s))) throw new Error('FamPay UPI ID must end with @fam or @yesfam.');
 return upi;
}
export function normalizeAppPassword(input) {
 const value = String(input ?? '').replace(/\s/g, '');
 if (!/^[a-zA-Z]{16}$/.test(value)) throw new Error('Google App Password must be 16 letters.');
 return value.toLowerCase();
}
// Orders.
export const ORDER_MIN_RUPEES = 1;
export const ORDER_MAX_RUPEES = 100000;
export const ORDER_EXPIRY_MINUTES = 15;
/** Rupees (number or string, up to 2 decimals) to whole paise. */
export function parseAmountToPaise(input) {
 const text = typeof input === 'number' ? String(input) : String(input ?? '').trim();
 if (!/^\d+(\.\d{1,2})?$/.test(text)) throw new Error('Amount must be a number in rupees with up to 2 decimals.');
 const [whole, frac = ''] = text.split('.');
 const paise = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
 if (paise < ORDER_MIN_RUPEES * 100 || paise > ORDER_MAX_RUPEES * 100) throw new Error(`Amount must be between ₹${ORDER_MIN_RUPEES} and ₹${ORDER_MAX_RUPEES}.`);
 return paise;
}
export function normalizeOrderReference(input) {
 if (input === undefined || input === null || input === '') return null;
 const ref = String(input).trim();
 if (!/^[A-Za-z0-9_-]{1,64}$/.test(ref)) throw new Error('order_reference may use letters, digits, - and _ (max 64).');
 return ref;
}
// Webhook rules: public HTTPS endpoints only, a few per merchant, and a short delivery timeout.
export const MAX_WEBHOOK_ENDPOINTS = 5;
export const WEBHOOK_TIMEOUT_MS = 5000;
const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[?::1\]?$|\[?f[cd][0-9a-f]{2}:)/i;
export function normalizeWebhookUrl(input) {
 const raw = String(input ?? '').trim();
 let url;
 try { url = new URL(raw); } catch { throw new Error('Enter a valid endpoint URL.'); }
 if (url.protocol !== 'https:') throw new Error('Endpoint URL must start with https://');
 if (raw.length > 500) throw new Error('Endpoint URL is too long.');
 if (url.username || url.password || PRIVATE_HOST.test(url.hostname)) throw new Error('Endpoint must be a public internet address.');
 return url.toString();
}
export function normalizeEndpointName(input) {
 const name = String(input ?? '').trim().replace(/\s+/g, ' ');
 if (!name || name.length > 60) throw new Error('Endpoint name must be 1–60 characters.');
 return name;
}
// Background work: how often pending orders are checked, and when a failed payment webhook is tried again.
export const AUTO_VERIFY_SECONDS = 60;
// Exponential backoff: each retry waits twice as long as the one before, and after the last one the delivery is marked failed.
export const WEBHOOK_RETRY_MINUTES = [1, 2, 4, 8, 16, 32, 64, 128];
export const WEBHOOK_MAX_RETRIES = WEBHOOK_RETRY_MINUTES.length;
// A receiver should reject a webhook whose timestamp is older than this.
export const WEBHOOK_TOLERANCE_SECONDS = 300;
/** Minutes to wait before retry number `attempt` (1-based), or null when no retries are left. */
export function webhookRetryDelay(attempt) {
 return WEBHOOK_RETRY_MINUTES[attempt - 1] ?? null;
}
// A merchant's mailboxes are read at most once in this many seconds, however many pages or bots are asking.
export const MAIL_CHECK_SECONDS = 6;
// Only emails from these domains (or their subdomains), proven by Gmail's own DKIM/DMARC verdict, can confirm a payment.
// famapp.in is the address real FamApp/FamPay payment emails come from (no-reply@famapp.in). Add a domain only after seeing a real email from it.
export const TRUSTED_SENDER_DOMAINS = ['famapp.in'];
// Gmail search words used to find candidate alert emails; the sender is verified afterwards.
export const ALERT_SEARCH_WORDS = ['fampay', 'famapp'];
// Gmail's clock and ours can differ a little; an alert may be this much outside its order's window.
export const CLOCK_SKEW_SECONDS = 60;
// One receiving account holds only one unpaid order per exact amount, until this long after it expires (the database trigger orders_hold_amount uses the same 5 minutes).
export const AMOUNT_HOLD_MINUTES = 5;
// Money that arrives up to this long after its order expired is flagged on that order as a late payment; later than that it is just an unmatched email.
export const LATE_MATCH_MINUTES = 60;
