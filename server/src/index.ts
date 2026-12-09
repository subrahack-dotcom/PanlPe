// PanelPay backend entry (Railway): a standalone Node HTTP server for the REST API, plus the background worker
// loop (payment-email verification and webhook retries every PANELPAY_WORKER_SECONDS).
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { handle } from "./app";

const required = ["DATABASE_URL", "PANELPAY_ENCRYPTION_KEY", "PANELPAY_WORKER_SECRET"];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) { console.error(`Missing required environment variables: ${missing.join(", ")}`); process.exit(1); }

const port = Number(process.env["PORT"] ?? 3000);
const host = process.env["HOST"] ?? "0.0.0.0";

async function toRequest(req: IncomingMessage): Promise<Request> {
  const proto = (req.headers["x-forwarded-proto"] as string | undefined)?.split(",")[0] ?? "http";
  const url = `${proto}://${req.headers.host ?? "localhost"}${req.url ?? "/"}`;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
  let body: Buffer | undefined;
  if (req.method !== "GET" && req.method !== "HEAD") {
    const chunks: Buffer[] = []; let size = 0;
    for await (const c of req) { size += (c as Buffer).length; if (size > 64 * 1024) break; chunks.push(c as Buffer); }
    body = Buffer.concat(chunks);
  }
  return new Request(url, { method: req.method ?? "GET", headers, ...(body ? { body: new Uint8Array(body) } : {}) });
}
async function write(res: ServerResponse, response: Response) {
  res.statusCode = response.status;
  response.headers.forEach((v, k) => res.setHeader(k, v));
  res.end(Buffer.from(await response.arrayBuffer()));
}
const server = createServer(async (req, res) => {
  try { await write(res, await handle(await toRequest(req))); }
  catch (error) { console.error(error); res.statusCode = 500; res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ error: "Server error." })); }
});
server.listen(port, host, () => console.log(`PanelPay API listening on ${host}:${port}`));

const workerOn = !/^(0|off|false|no)$/i.test(process.env["PANELPAY_WORKER"] ?? "on");
const everyMs = Math.max(10, Number(process.env["PANELPAY_WORKER_SECONDS"] ?? 30) || 30) * 1000;
let stopping = false;
async function pass() {
  try {
    const r = await handle(new Request(`http://127.0.0.1:${port}/api/public/jobs/verify-payments`, { method: "POST", headers: { authorization: `Bearer ${process.env["PANELPAY_WORKER_SECRET"]}` } }));
    const text = await r.text();
    if (!r.ok) console.error(`[worker] pass failed [${r.status}]: ${text.slice(0, 300)}`);
    else { const x = JSON.parse(text); if (x.owners || x.paid || x.retried) console.log(`[worker] owners=${x.owners} paid=${x.paid} webhook_retries=${x.retried}`); }
  } catch (error) { console.error("[worker] pass failed:", (error as Error)?.message ?? error); }
}
async function loop() { while (!stopping) { await pass(); await new Promise((r) => setTimeout(r, everyMs)); } }
if (workerOn) { console.log(`[worker] every ${everyMs / 1000}s`); setTimeout(loop, 3000); } else console.log("[worker] disabled");
for (const s of ["SIGTERM", "SIGINT"] as const) process.on(s, () => { stopping = true; server.close(); setTimeout(() => process.exit(0), 500); });
