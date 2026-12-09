// The one PostgreSQL connection pool of the backend (Neon). DATABASE_URL is a server secret and never reaches the browser.
import postgres from "postgres";

type Sql = ReturnType<typeof postgres>;
const iso = (value: string) => new Date(value).toISOString();
// Kept on globalThis so hot reloads and repeated imports share one pool instead of opening new ones.
const holder = globalThis as unknown as { __panelpaySql?: Sql };

export function db(): Sql {
  if (holder.__panelpaySql) return holder.__panelpaySql;
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL is not set.");
  holder.__panelpaySql = postgres(url, {
    // Neon requires TLS; the certificate is verified. Only an explicit sslmode=disable (local tests) turns it off.
    ssl: /[?&]sslmode=disable\b/.test(url) ? false : "verify-full",
    max: Math.max(1, Number(process.env["DATABASE_POOL_MAX"] ?? 5) || 5),
    idle_timeout: 20,
    connect_timeout: 15,
    // Neon's pooled (-pooler) endpoint is PgBouncer in transaction mode, which cannot keep named prepared statements.
    prepare: false,
    onnotice: () => undefined,
    types: {
      // Times and dates come back as the same strings the screens and rules already expect.
      time: { to: 1184, from: [1184, 1114], serialize: (v: unknown) => (v instanceof Date ? v.toISOString() : String(v)), parse: iso },
      day: { to: 1082, from: [1082], serialize: (v: unknown) => String(v), parse: (v: string) => v },
    },
  });
  return holder.__panelpaySql;
}
/** The PostgreSQL error code of a failed query (23505 = unique violation), or null. */
export const pgCode = (error: unknown): string | null =>
  error && typeof error === "object" && "code" in error && typeof (error as { code: unknown }).code === "string" ? (error as { code: string }).code : null;
