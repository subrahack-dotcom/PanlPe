// Turns per-day order totals into a gap-free series for the last `days` days (India time), oldest first.
export function fillDays(rows, days, now = new Date()) {
 const byDay = new Map(rows.map((r) => [r.day, r]));
 const out = [];
 const ist = new Date(now.getTime() + 330 * 60000);
 for (let i = days - 1; i >= 0; i -= 1) {
  const day = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() - i)).toISOString().slice(0, 10);
  const row = byDay.get(day);
  out.push({ day, requests: Number(row?.requests ?? 0), revenue_paise: Number(row?.revenue_paise ?? 0) });
 }
 return out;
}
