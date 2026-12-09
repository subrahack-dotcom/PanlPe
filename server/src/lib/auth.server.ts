// Sign-in for PanelPay: email + password, confirmed with a 6-digit emailed code, kept as a bearer session token (frontend and API live on different domains).
// The cookie holds a random token; the database keeps only its hash, so a database leak cannot be replayed as a session.
import { clearToken, issueToken, requestToken } from "../context";
import { OTP_LENGTH, OTP_MAX_ATTEMPTS, OTP_MINUTES, OTP_RESEND_SECONDS, SESSION_DAYS, normalizeCode, normalizeEmail, validatePassword } from "./rules.js";
import { validateProfile } from "./profile-validation.js";
import { randomToken, sha256Hex } from "./crypto.server";
import { sendCodeEmail } from "./email.server";
import { ApiError, input } from "./errors";
import { hashPassword, verifyPassword } from "./password.server";
import {
  clearAuthCode, createSession, createUser, deleteSession, getSessionUser, getUserByEmail, markEmailVerified, saveAuthCode, setPassword, tryAuthCode,
} from "./store.server";

export type SessionUser = { id: string; email: string; full_name: string };
type Purpose = "signup" | "reset";
const COOKIE = "pp_session";
const WRONG_CODE = "That code is wrong or has expired. Request a new one.";

function newCode(): string {
  const value = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
  return String(value % 10 ** OTP_LENGTH).padStart(OTP_LENGTH, "0");
}
const codeHash = (userId: string, purpose: Purpose, code: string) => sha256Hex(`${userId}:${purpose}:${code}`);

/** Emails a fresh code. Quietly does nothing when one was sent a moment ago, unless `strict`. */
async function sendCode(userId: string, email: string, purpose: Purpose, strict: boolean): Promise<void> {
  const code = newCode();
  if (!(await saveAuthCode(userId, purpose, await codeHash(userId, purpose, code), OTP_MINUTES, OTP_RESEND_SECONDS))) {
    if (strict) throw new ApiError(`Please wait ${OTP_RESEND_SECONDS} seconds before asking for another code.`, 429, "code_recently_sent");
    return;
  }
  await sendCodeEmail(email, code, purpose);
}
/** Checks a code. Each try is counted; after OTP_MAX_ATTEMPTS wrong tries the code is dead and a new one is needed. */
async function checkCode(userId: string, purpose: Purpose, code: string): Promise<void> {
  const stored = await tryAuthCode(userId, purpose, OTP_MAX_ATTEMPTS);
  if (!stored || stored !== (await codeHash(userId, purpose, code))) throw new ApiError(WRONG_CODE, 400, "invalid_code");
  await clearAuthCode(userId, purpose);
}
async function startSession(user: SessionUser): Promise<SessionUser> {
  const token = randomToken();
  await createSession(await sha256Hex(token), user.id, SESSION_DAYS);
  issueToken(token);
  return { id: user.id, email: user.email, full_name: user.full_name };
}

/** The signed-in user of this request, or null. */
export async function sessionUser(): Promise<SessionUser | null> {
  const token = requestToken();
  if (!token || token.length > 200) return null;
  return getSessionUser(await sha256Hex(token));
}
export async function registerAccount(body: { email: string; password: string; full_name: string; phone_number: string }): Promise<void> {
  const email = input(() => normalizeEmail(body.email));
  const password = input(() => validatePassword(body.password));
  const profile = input(() => validateProfile({ full_name: body.full_name, phone_number: body.phone_number }) as { full_name: string; phone_number: string });
  const id = await createUser({ email, password_hash: await hashPassword(password), full_name: profile.full_name, phone_number: profile.phone_number || null });
  if (!id) throw new ApiError("This email is already registered. Sign in instead.", 409, "already_registered");
  await sendCode(id, email, "signup", false);
}
export async function resendSignupCode(rawEmail: string): Promise<void> {
  const user = await getUserByEmail(input(() => normalizeEmail(rawEmail)));
  if (user && !user.email_verified_at) await sendCode(user.id, user.email, "signup", true);
}
export async function verifySignup(rawEmail: string, rawCode: string): Promise<SessionUser> {
  const code = input(() => normalizeCode(rawCode));
  const user = await getUserByEmail(input(() => normalizeEmail(rawEmail)));
  if (!user) throw new ApiError(WRONG_CODE, 400, "invalid_code");
  await checkCode(user.id, "signup", code);
  await markEmailVerified(user.id);
  return startSession(user);
}
export async function signInAccount(rawEmail: string, password: string): Promise<SessionUser> {
  const user = await getUserByEmail(input(() => normalizeEmail(rawEmail)));
  // The hash is checked even for an unknown address, so the reply time does not reveal who has an account.
  const ok = await verifyPassword(String(password ?? ""), user?.password_hash ?? "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$AA==");
  if (!user || !ok) throw new ApiError("Wrong email or password.", 401, "invalid_credentials");
  if (!user.email_verified_at) throw new ApiError("Confirm your email to continue.", 403, "verification_required");
  return startSession(user);
}
/** Always succeeds from the caller's view, so it cannot be used to find out which addresses have an account. */
export async function requestReset(rawEmail: string): Promise<void> {
  const user = await getUserByEmail(input(() => normalizeEmail(rawEmail)));
  if (user) await sendCode(user.id, user.email, "reset", false);
}
/** The emailed code proves who is asking. The new password signs the account out everywhere else and in here. */
export async function resetAccountPassword(body: { email: string; code: string; password: string }): Promise<SessionUser> {
  const code = input(() => normalizeCode(body.code));
  const password = input(() => validatePassword(body.password));
  const user = await getUserByEmail(input(() => normalizeEmail(body.email)));
  if (!user) throw new ApiError(WRONG_CODE, 400, "invalid_code");
  await checkCode(user.id, "reset", code);
  await setPassword(user.id, await hashPassword(password));
  return startSession(user);
}
export async function signOutAccount(): Promise<void> {
  const token = requestToken();
  if (token) await deleteSession(await sha256Hex(token));
  clearToken();
}
