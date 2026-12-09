// A very small IMAP client: just enough to sign in to Gmail, search the inbox and read messages.
// It opens the TLS connection with the hosting runtime's socket API when there is one, and with node:tls otherwise.
type Conn = { write(data: string): Promise<void>; read(): Promise<Uint8Array | null>; close(): Promise<void> };
const encoder = new TextEncoder();
const TIMEOUT_MS = 12_000;

async function openSocket(host: string, port: number): Promise<Conn> {
  type WorkerSocket = { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array>; close(): Promise<void> };
  let workers: { connect(address: { hostname: string; port: number }, options: { secureTransport: "on" }): WorkerSocket } | null = null;
  try { const name = "cloudflare:sockets"; workers = await import(/* @vite-ignore */ name); } catch { workers = null; }
  if (workers) {
    const socket = workers.connect({ hostname: host, port }, { secureTransport: "on" });
    const writer = socket.writable.getWriter();
    const reader = socket.readable.getReader();
    return {
      write: (data) => writer.write(encoder.encode(data)),
      read: async () => { const next = await reader.read(); return next.done ? null : next.value; },
      close: async () => { try { await socket.close(); } catch { /* already closed */ } },
    };
  }
  const tls = await import("node:tls");
  const socket = tls.connect({ host, port, servername: host });
  const chunks: Uint8Array[] = [];
  let ended = false;
  let failure: Error | null = null;
  let wake: (() => void) | null = null;
  const notify = () => { wake?.(); wake = null; };
  socket.on("data", (chunk: Uint8Array) => { chunks.push(new Uint8Array(chunk)); notify(); });
  socket.on("end", () => { ended = true; notify(); });
  socket.on("close", () => { ended = true; notify(); });
  socket.on("error", (error: Error) => { failure = error; notify(); });
  return {
    write: (data) => new Promise((resolve, reject) => socket.write(data, (error) => (error ? reject(error) : resolve()))),
    read: async () => {
      for (;;) {
        const chunk = chunks.shift();
        if (chunk) return chunk;
        if (failure) throw failure;
        if (ended) return null;
        await new Promise<void>((resolve) => { wake = resolve; });
      }
    },
    close: async () => { socket.destroy(); },
  };
}

export class ImapUnreachable extends Error {}
export type ImapReply = { ok: boolean; lines: string[]; literals: Uint8Array[] };

export class ImapSession {
  private buffer = new Uint8Array(0);
  private count = 0;
  private readonly deadline = Date.now() + TIMEOUT_MS;
  private constructor(private readonly conn: Conn) {}

  /** Connects and waits for the server greeting. Throws ImapUnreachable when the server cannot be reached. */
  static async open(host: string, port = 993): Promise<ImapSession> {
    let conn: Conn;
    try { conn = await openSocket(host, port); } catch { throw new ImapUnreachable("connect failed"); }
    const session = new ImapSession(conn);
    try { await session.line(); } catch (error) { await conn.close(); throw error; }
    return session;
  }
  private async fill(): Promise<void> {
    const left = this.deadline - Date.now();
    if (left <= 0) throw new ImapUnreachable("timed out");
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new ImapUnreachable("timed out")), left); });
    try {
      const chunk = await Promise.race([this.conn.read(), timeout]);
      if (!chunk) throw new ImapUnreachable("connection closed");
      const joined = new Uint8Array(this.buffer.length + chunk.length);
      joined.set(this.buffer); joined.set(chunk, this.buffer.length);
      this.buffer = joined;
    } catch (error) {
      throw error instanceof ImapUnreachable ? error : new ImapUnreachable("read failed");
    } finally { clearTimeout(timer); }
  }
  private async line(): Promise<string> {
    for (;;) {
      for (let i = 0; i + 1 < this.buffer.length; i++) {
        if (this.buffer[i] === 13 && this.buffer[i + 1] === 10) {
          const text = new TextDecoder("latin1").decode(this.buffer.subarray(0, i));
          this.buffer = this.buffer.subarray(i + 2);
          return text;
        }
      }
      await this.fill();
    }
  }
  private async bytes(length: number): Promise<Uint8Array> {
    while (this.buffer.length < length) await this.fill();
    const out = this.buffer.slice(0, length);
    this.buffer = this.buffer.subarray(length);
    return out;
  }
  /** Sends one command and collects everything the server says until its tagged answer. */
  async command(text: string): Promise<ImapReply> {
    const tag = `A${++this.count}`;
    try { await this.conn.write(`${tag} ${text}\r\n`); } catch { throw new ImapUnreachable("write failed"); }
    const lines: string[] = [];
    const literals: Uint8Array[] = [];
    for (;;) {
      const line = await this.line();
      if (line.startsWith(`${tag} `)) return { ok: /^\S+ OK\b/i.test(line), lines, literals };
      lines.push(line);
      const literal = /\{(\d+)\}$/.exec(line);
      if (literal?.[1]) {
        const size = Number(literal[1]);
        if (size > 4_000_000) throw new ImapUnreachable("message too large");
        literals.push(await this.bytes(size));
      }
    }
  }
  async close(): Promise<void> {
    try { await this.conn.write(`A${++this.count} LOGOUT\r\n`); } catch { /* closing anyway */ }
    await this.conn.close();
  }
}
export const quote = (value: string) => `"${value.replace(/[\\"]/g, "\\$&")}"`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** IMAP date for SEARCH SINCE, e.g. 9-Dec-2026. */
export const imapDate = (date: Date) => `${date.getUTCDate()}-${MONTHS[date.getUTCMonth()]}-${date.getUTCFullYear()}`;
