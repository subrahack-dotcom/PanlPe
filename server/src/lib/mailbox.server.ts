// Gmail access: proves an app password works and reads the FamPay alert emails that arrived since the last check.
import { ALERT_SEARCH_WORDS, MAX_ALERTS_PER_CHECK } from "./rules.js";
import { isTrustedSender, readAlertHeaders } from "./sender";
import { parseEmailAlert } from "./email-parse.js";
import { ImapSession, ImapUnreachable, imapDate, quote } from "./imap.server";

export type MailboxResult = { ok: true; fampay_alerts: number; last_uid: number } | { ok: false; reason: "auth" | "unreachable" };
/** received_at is when Gmail got the email (ms), or null when Gmail did not say. */
export type RawAlert = { uid: number; subject: string; text: string; received_at: number | null; sender: string; message_id: string | null; trusted: boolean };
// Finds candidate emails only; whether one may confirm a payment is decided by isTrustedSender.
const SEARCH = ALERT_SEARCH_WORDS.map((w: string) => `FROM "${w}"`).reduce((a: string, b: string) => `OR ${a} ${b}`);
const numbers = (lines: string[]) => lines.filter((l) => /^\* SEARCH\b/i.test(l)).flatMap((l) => l.split(" ").slice(2).map(Number).filter((n) => Number.isInteger(n) && n > 0));

async function signIn(email: string, appPassword: string): Promise<{ session: ImapSession; last_uid: number } | "auth"> {
  const session = await ImapSession.open("imap.gmail.com");
  try {
    if (!(await session.command(`LOGIN ${quote(email)} ${quote(appPassword)}`)).ok) { await session.close(); return "auth"; }
    const inbox = await session.command("SELECT INBOX");
    if (!inbox.ok) throw new ImapUnreachable("inbox unavailable");
    const next = inbox.lines.map((l) => /\[UIDNEXT (\d+)\]/i.exec(l)?.[1]).find(Boolean);
    return { session, last_uid: next ? Number(next) - 1 : 0 };
  } catch (error) { await session.close(); throw error; }
}

export async function checkMailbox(email: string, appPassword: string): Promise<MailboxResult> {
  try {
    const opened = await signIn(email, appPassword);
    if (opened === "auth") return { ok: false, reason: "auth" };
    try {
      const found = await opened.session.command(`SEARCH ${SEARCH} SINCE ${imapDate(new Date(Date.now() - 30 * 864e5))}`);
      return { ok: true, fampay_alerts: numbers(found.lines).length, last_uid: opened.last_uid };
    } finally { await opened.session.close(); }
  } catch { return { ok: false, reason: "unreachable" }; }
}

/** FamPay alert emails newer than `afterUid`, oldest first. Null when Gmail cannot be reached or rejects the password. */
export async function readFampayAlerts(email: string, appPassword: string, afterUid: number): Promise<{ alerts: RawAlert[]; last_uid: number } | null> {
  try {
    const opened = await signIn(email, appPassword);
    if (opened === "auth") return null;
    const { session } = opened;
    try {
      if (opened.last_uid <= afterUid) return { alerts: [], last_uid: afterUid };
      const found = await session.command(`UID SEARCH UID ${afterUid + 1}:* ${SEARCH}`);
      if (!found.ok) return null;
      const found_all = numbers(found.lines).filter((uid) => uid > afterUid).sort((a, b) => a - b);
      // Oldest first, a batch at a time: the rest is read on the next pass, so no email is ever skipped.
      const more = found_all.length > MAX_ALERTS_PER_CHECK;
      const uids = found_all.slice(0, MAX_ALERTS_PER_CHECK);
      const alerts: RawAlert[] = [];
      for (const uid of uids) {
        const reply = await session.command(`UID FETCH ${uid} (INTERNALDATE BODY.PEEK[]<0.200000>)`);
        const raw = reply.literals[0];
        if (!reply.ok || !raw) continue;
        const stamp = reply.lines.map((l) => /INTERNALDATE "([^"]+)"/i.exec(l)?.[1]).find(Boolean);
        const time = stamp ? Date.parse(stamp.replace(/^(\d+)-(\w+)-(\d+) /, "$1 $2 $3 ")) : NaN;
        const source = new TextDecoder("utf-8").decode(raw);
        const parsed = parseEmailAlert(source);
        const headers = readAlertHeaders(source);
        alerts.push({ uid, subject: parsed.subject, text: parsed.text, received_at: Number.isNaN(time) ? null : time, sender: headers.from_address, message_id: headers.message_id, trusted: isTrustedSender(headers) });
      }
      return { alerts, last_uid: more ? (uids[uids.length - 1] ?? afterUid) : opened.last_uid };
    } finally { await session.close(); }
  } catch { return null; }
}
