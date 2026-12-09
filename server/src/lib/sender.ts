// Who really sent an alert email. A payment is only ever confirmed from an email that passes isTrustedSender.
import { TRUSTED_SENDER_DOMAINS } from "./rules.js";

export type AlertHeaders = { from_address: string; message_id: string | null; auth_results: string };
const unfold = (value: string) => value.replace(/\r?\n[ \t]+/g, " ").trim();
function headersOf(source: string): string {
  const raw = source.replace(/\r\n/g, "\n");
  const end = raw.indexOf("\n\n");
  return end < 0 ? raw : raw.slice(0, end);
}
function all(headers: string, name: string): string[] {
  const out: string[] = [];
  const pattern = new RegExp(`^${name}:[ \\t]*([^\\n]*(?:\\n[ \\t]+[^\\n]*)*)`, "gim");
  for (let m = pattern.exec(headers); m; m = pattern.exec(headers)) out.push(unfold(m[1] ?? ""));
  return out;
}
/** Sender address, Message-ID and Gmail's own authentication verdict, read from a raw message. */
export function readAlertHeaders(source: string): AlertHeaders {
  const headers = headersOf(source);
  const from = all(headers, "From");
  // More than one From header is a classic spoofing trick: trust none of them.
  const address = from.length === 1 ? (/<([^<>\s]+@[^<>\s]+)>\s*$/.exec(from[0] ?? "")?.[1] ?? /^([^\s<>"]+@[^\s<>"]+)$/.exec(from[0] ?? "")?.[1] ?? "") : "";
  const id = all(headers, "Message-ID")[0] ?? "";
  // Gmail puts its own verdict above everything the sender wrote, so only the topmost header counts.
  const verdict = all(headers, "Authentication-Results")[0] ?? "";
  return { from_address: address.toLowerCase(), message_id: id ? id.slice(0, 300) : null, auth_results: verdict };
}
const inDomain = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);
const trustedDomain = (host: string) => TRUSTED_SENDER_DOMAINS.find((d: string) => inDomain(host, d)) ?? null;

/** True only when the address is on the allowlist and Gmail itself says the email really came from that domain. */
export function isTrustedSender(headers: AlertHeaders): boolean {
  const host = headers.from_address.split("@")[1] ?? "";
  const domain = trustedDomain(host);
  if (!domain) return false;
  const verdict = headers.auth_results.toLowerCase();
  if (!/^mx\.google\.com\s*;/.test(verdict)) return false;
  const dmarcFrom = /\bdmarc=pass\b[^;]*\bheader\.from=([a-z0-9.-]+)/.exec(verdict)?.[1];
  if (dmarcFrom && inDomain(host, dmarcFrom) && inDomain(dmarcFrom, domain)) return true;
  for (const part of verdict.split(";")) {
    if (!/\bdkim=pass\b/.test(part)) continue;
    const signer = /\bheader\.(?:i=[^@\s]*@|d=)([a-z0-9.-]+)/.exec(part)?.[1];
    if (signer && inDomain(signer, domain)) return true;
  }
  return false;
}
