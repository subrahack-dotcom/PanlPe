// Webhook destinations must be on the public internet. The name is resolved here and every address it points to
// is checked, both when the endpoint is added and again right before each delivery; redirects are never followed.
import { isIpLiteral, isPublicIp } from "./ip";
import { WEBHOOK_TIMEOUT_MS } from "./rules.js";

async function resolve(host: string, type: "A" | "AAAA"): Promise<string[]> {
  const response = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, {
    headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("dns lookup failed");
  const data = (await response.json()) as { Answer?: { type: number; data: string }[] };
  const wanted = type === "A" ? 1 : 28;
  return (data.Answer ?? []).filter((a) => a.type === wanted).map((a) => a.data);
}
/** Null when the URL may be called; otherwise the reason it is blocked. */
export async function blockedDestination(url: string): Promise<string | null> {
  let host: string;
  try { const parsed = new URL(url); if (parsed.protocol !== "https:") return "Blocked: not HTTPS"; host = parsed.hostname.replace(/^\[|\]$/g, ""); } catch { return "Blocked: invalid URL"; }
  if (isIpLiteral(host)) return isPublicIp(host) ? null : "Blocked: private or reserved address";
  let addresses: string[];
  try { addresses = (await Promise.all([resolve(host, "A"), resolve(host, "AAAA")])).flat(); } catch { return "Blocked: could not look up the address"; }
  if (addresses.length === 0) return "Blocked: address does not exist";
  return addresses.every(isPublicIp) ? null : "Blocked: resolves to a private or reserved address";
}
