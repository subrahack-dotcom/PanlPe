// Browser-side account session: calls the sign-in endpoints of the PanelPay API and tells the app when the signed-in user changed.
import { apiCall, getToken, type Result } from "./api";

export type AccountUser = { id: string; email: string; full_name: string };
export class AuthError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message); }
}
/** Turns an API result into its data, or throws the reason the server gave. */
export async function unwrap<T>(call: Promise<Result<T>>): Promise<T> {
  let result: Result<T>;
  try { result = await call; }
  catch (error) {
    if (error instanceof Error && /unauthorized/i.test(error.message)) throw new AuthError("Sign in to access your account.", 401);
    throw new AuthError("Something went wrong. Please try again.", 500);
  }
  if (!result.ok) throw new AuthError(result.error, result.status, result.code ?? undefined);
  return result.data;
}

// ---- Who is signed in, shared by every screen. AuthProvider is the only listener. ----
export type AuthEvent = "SIGNED_IN" | "SIGNED_OUT";
type Listener = (event: AuthEvent, user: AccountUser | null) => void;
const listeners = new Set<Listener>();
export function onAuthChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
// Remembers the confirmed user for this browser session token, so page changes skip a server round trip.
let known: { token: string | null; user: AccountUser } | null = null;
const announce = (user: AccountUser | null) => { known = user ? { token: getToken(), user } : null; for (const listener of listeners) listener(user ? "SIGNED_IN" : "SIGNED_OUT", user); };

export async function register(input: { email: string; password: string; full_name: string; phone_number: string }): Promise<void> {
  await unwrap(apiCall("/api/auth/register", input));
}
export async function resendConfirmation(email: string): Promise<void> {
  await unwrap(apiCall("/api/auth/resend-code", { email }));
}
export async function signIn(email: string, password: string): Promise<AccountUser | null> {
  const user = await unwrap(apiCall<AccountUser>("/api/auth/sign-in", { email, password }));
  announce(user);
  return user;
}
export async function requestPasswordReset(email: string): Promise<void> {
  await unwrap(apiCall("/api/auth/request-reset", { email }));
}
/** Confirms a new account with the 6-digit code from the sign-up email, and signs the person in. */
export async function verifyEmail(email: string, code: string): Promise<AccountUser | null> {
  const user = await unwrap(apiCall<AccountUser>("/api/auth/verify-email", { email, code }));
  announce(user);
  return user;
}
/** Sets a new password. The 6-digit code from the reset email proves who is asking. */
export async function resetPassword(input: { email: string; code: string; password: string }): Promise<void> {
  if (!input.code) throw new AuthError("Enter the 6-digit code from your email.", 400, "code_required");
  announce(await unwrap(apiCall<AccountUser>("/api/auth/reset-password", input)));
}
export async function signOut(): Promise<void> {
  try { await unwrap(apiCall("/api/auth/sign-out")); } finally { announce(null); }
}
/** The signed-in user, confirmed with the server; null when signed out. */
export async function currentUser(): Promise<AccountUser | null> {
  if (known && known.token === getToken()) return known.user;
  try {
    const user = await unwrap(apiCall<AccountUser | null>("/api/auth/me"));
    known = user ? { token: getToken(), user } : null;
    return user;
  } catch { known = null; return null; }
}
