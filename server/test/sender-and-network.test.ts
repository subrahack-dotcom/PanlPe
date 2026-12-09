import { describe, it, expect } from "vitest";
import { isTrustedSender, readAlertHeaders } from "@server/lib/sender";
import { isPublicIp } from "@server/lib/ip";
import { signPayload, verifySignature } from "@server/lib/webhooks.server";
import { webhookRetryDelay, WEBHOOK_MAX_RETRIES } from "@server/lib/rules.js";

const mail = (from: string, auth: string, extra = "") => `Delivered-To: me@gmail.com\r\nAuthentication-Results: ${auth}\r\n${extra}From: ${from}\r\nMessage-ID: <abc@mail>\r\nSubject: hi\r\n\r\nbody`;
const GOOD = "mx.google.com;\r\n       dkim=pass header.i=@famapp.in header.s=s1 header.b=x;\r\n       spf=pass smtp.mailfrom=bounce.famapp.in;\r\n       dmarc=pass (p=REJECT) header.from=famapp.in";

describe("who sent an alert email", () => {
  it("trusts an allowlisted address that Gmail verified", () => {
    const h = readAlertHeaders(mail("FamPay <no-reply@famapp.in>", GOOD));
    expect(h).toMatchObject({ from_address: "no-reply@famapp.in", message_id: "<abc@mail>" });
    expect(isTrustedSender(h)).toBe(true);
  });
  it("rejects a display name that only says FamPay", () => {
    expect(isTrustedSender(readAlertHeaders(mail("FamPay <fampay@evil.com>", "mx.google.com; dkim=pass header.i=@evil.com; dmarc=pass header.from=evil.com")))).toBe(false);
  });
  it("rejects a lookalike domain", () => {
    expect(isTrustedSender(readAlertHeaders(mail("x@notfamapp.in", "mx.google.com; dmarc=pass header.from=notfamapp.in")))).toBe(false);
  });
  it("rejects the right address when Gmail could not verify it", () => {
    expect(isTrustedSender(readAlertHeaders(mail("no-reply@famapp.in", "mx.google.com; dkim=fail header.i=@famapp.in; dmarc=fail header.from=famapp.in")))).toBe(false);
  });
  it("ignores a verdict the sender wrote themselves below Gmail's", () => {
    const fake = "Authentication-Results: mx.google.com; dmarc=pass header.from=famapp.in\r\n";
    expect(isTrustedSender(readAlertHeaders(mail("no-reply@famapp.in", "mx.google.com; dmarc=fail header.from=famapp.in", fake)))).toBe(false);
  });
  it("rejects a verdict that is not Gmail's own", () => {
    expect(isTrustedSender(readAlertHeaders(mail("no-reply@famapp.in", "evil.example; dmarc=pass header.from=famapp.in")))).toBe(false);
  });
  it("rejects an email with two From headers", () => {
    expect(isTrustedSender(readAlertHeaders(mail("no-reply@famapp.in", GOOD, "From: a@evil.com\r\n")))).toBe(false);
  });
});

describe("webhook destinations", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::", "fc00::1", "fe80::1", "::ffff:10.0.0.1", "::ffff:7f00:1", "64:ff9b::a00:1", "not-an-ip"])("blocks %s", (ip) => {
    expect(isPublicIp(ip)).toBe(false);
  });
  it.each(["8.8.8.8", "104.16.1.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"])("allows %s", (ip) => {
    expect(isPublicIp(ip)).toBe(true);
  });
});

describe("webhook signature and retries", () => {
  it("verifies its own signature and refuses a changed body, a wrong secret or an old timestamp", async () => {
    const now = 1_800_000_000_000;
    const t = Math.floor(now / 1000);
    const sig = await signPayload("whsec_a", t, '{"a":1}');
    expect(await verifySignature("whsec_a", String(t), '{"a":1}', sig, now)).toBe(true);
    expect(await verifySignature("whsec_a", String(t), '{"a":2}', sig, now)).toBe(false);
    expect(await verifySignature("whsec_b", String(t), '{"a":1}', sig, now)).toBe(false);
    expect(await verifySignature("whsec_a", String(t), '{"a":1}', sig, now + 301_000)).toBe(false);
  });
  it("doubles the wait each retry and stops after the last one", () => {
    expect([1, 2, 3, 4].map((n) => webhookRetryDelay(n))).toEqual([1, 2, 4, 8]);
    expect(webhookRetryDelay(WEBHOOK_MAX_RETRIES)).toBe(128);
    expect(webhookRetryDelay(WEBHOOK_MAX_RETRIES + 1)).toBeNull();
  });
});
