// Shared plumbing for the public REST API that merchants' own servers and bots call with an API key.
import { ApiError } from "./errors";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Cache-Control": "no-store",
};
export const preflight = () => new Response(null, { status: 204, headers: CORS });
export const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });
/** A JSON object body of at most 16 KB; anything else is a 400. */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const raw = await request.text();
  if (raw.length > 16 * 1024) throw new ApiError("Request body is too large.", 413);
  let parsed: unknown;
  try { parsed = raw ? JSON.parse(raw) : {}; } catch { throw new ApiError("Request body must be JSON.", 400); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new ApiError("Request body must be a JSON object.", 400);
  return parsed as Record<string, unknown>;
}
/** Runs one endpoint and answers `{ data }` or `{ error, code }` with the right status. */
export async function respond(work: () => Promise<unknown>, fallback: string, okStatus = 200): Promise<Response> {
  try { return reply({ data: await work() }, okStatus); }
  catch (error) {
    if (error instanceof ApiError) return reply({ error: error.message, ...(error.code ? { code: error.code } : {}) }, error.status);
    console.error(error);
    return reply({ error: fallback }, 500);
  }
}
/** The public address of this app, for payment links: PANELPAY_APP_URL when set (the Vercel address), else the address the request came to. */
export function publicOrigin(request: Request): string {
  const fixed = (process.env["PANELPAY_APP_URL"] ?? "").trim().replace(/\/+$/, "");
  if (/^https?:\/\/[^\s/]+$/.test(fixed)) return fixed;
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? url.host;
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return /^[A-Za-z0-9.-]+(:\d+)?$/.test(host) ? `${proto === "http" && !host.startsWith("localhost") ? "https" : proto}://${host}` : url.origin;
}
