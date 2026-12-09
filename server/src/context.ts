// Per-request state for the standalone API: the caller's bearer session token, and a token issued by sign-in.
import { AsyncLocalStorage } from "node:async_hooks";

type Ctx = { token: string | null; issued?: string | null };
const store = new AsyncLocalStorage<Ctx>();

export function runWithRequest<T>(request: Request, work: () => Promise<T>): Promise<{ value: T; issued: string | null | undefined }> {
  const header = request.headers.get("authorization") ?? "";
  const ctx: Ctx = { token: /^Bearer\s+(\S{10,200})$/i.exec(header)?.[1] ?? null };
  return store.run(ctx, async () => ({ value: await work(), issued: ctx.issued }));
}
export const requestToken = (): string | null => store.getStore()?.token ?? null;
export function issueToken(token: string): void { const c = store.getStore(); if (c) c.issued = token; }
export function clearToken(): void { const c = store.getStore(); if (c) c.issued = null; }
