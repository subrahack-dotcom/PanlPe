// One result shape for every PanelPay server function, so screens can show the real reason a request failed.
export type Result<T> = { ok: true; data: T } | { ok: false; error: string; status: number; code: string | null };
export class ApiError extends Error {
  constructor(message: string, readonly status = 400, readonly code: string | null = null) { super(message); }
}
/** Runs a validator from rules.js and turns its message into a 400. */
export function input<T>(parse: () => T): T {
  try { return parse(); } catch (error) { throw new ApiError(error instanceof Error ? error.message : "Invalid request.", 400); }
}
export async function toResult<T>(work: () => Promise<T>, fallback: string): Promise<Result<T>> {
  try { return { ok: true, data: await work() }; }
  catch (error) {
    if (error instanceof ApiError) return { ok: false, error: error.message, status: error.status, code: error.code };
    console.error(error);
    return { ok: false, error: fallback, status: 500, code: null };
  }
}
