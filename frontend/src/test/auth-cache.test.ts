import { describe, it, expect, vi, beforeEach } from "vitest";

describe("login check is remembered between pages", () => {
  beforeEach(() => { vi.resetModules(); vi.stubEnv("VITE_PANELPAY_API_URL", "https://api.test"); localStorage.setItem("panelpay_session", "t1"); });

  it("asks the server once, then reuses the answer", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, data: { id: "u", email: "a@b.c", full_name: "A" } })));
    vi.stubGlobal("fetch", fetchMock);
    const { currentUser } = await import("@/lib/auth-client");
    await currentUser(); await currentUser(); await currentUser();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks again when the session changes", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, data: { id: "u", email: "a@b.c", full_name: "A" } })));
    vi.stubGlobal("fetch", fetchMock);
    const { currentUser } = await import("@/lib/auth-client");
    await currentUser();
    localStorage.removeItem("panelpay_session");
    await currentUser();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
