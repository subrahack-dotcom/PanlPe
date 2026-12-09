// WebCrypto only, so the same code runs in the dev server and after publishing.
const encoder = new TextEncoder();
const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export async function sha256Hex(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(text)));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}
export function randomToken(): string {
  return toBase64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// AES-256-GCM for secrets we must read back (Gmail app passwords, webhook signing secrets).
// The key is the SHA-256 of PANELPAY_ENCRYPTION_KEY, so any long random secret works.
export class EncryptionNotConfigured extends Error {}
async function secretKey(): Promise<CryptoKey> {
  const raw = process.env["PANELPAY_ENCRYPTION_KEY"] ?? "";
  if (raw.length < 16) throw new EncryptionNotConfigured("Encryption key is not configured.");
  const bytes = await crypto.subtle.digest("SHA-256", encoder.encode(raw));
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function encryptSecret(text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await secretKey(), encoder.encode(text)));
  return `v1$${toBase64(iv)}$${toBase64(data)}`;
}
export async function decryptSecret(stored: string): Promise<string> {
  const [version, iv, data] = stored.split("$");
  if (version !== "v1" || !iv || !data) throw new Error("Unknown secret format.");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(iv) as BufferSource }, await secretKey(), fromBase64(data) as BufferSource);
  return new TextDecoder().decode(plain);
}
