// Minimal MIME reader for one job: pull the subject and the plain text out of a Gmail message source.
// No dependencies, so it runs the same on Node (Railway) and on edge runtimes.
const decodeBase64 = (text) => {
  try {
    const binary = atob(text.replace(/[^A-Za-z0-9+/=]/g, ""));
    return new TextDecoder("utf-8").decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
  } catch { return ""; }
};
const decodeQuotedPrintable = (text) => {
  const bytes = [];
  const clean = text.replace(/=\r?\n/g, "");
  for (let i = 0; i < clean.length; i++) {
    if (clean[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(clean.slice(i + 1, i + 3))) { bytes.push(parseInt(clean.slice(i + 1, i + 3), 16)); i += 2; }
    else bytes.push(clean.charCodeAt(i));
  }
  try { return new TextDecoder("utf-8").decode(Uint8Array.from(bytes)); } catch { return ""; }
};
const decodeWords = (text) => text.replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g, (_all, _charset, kind, data) =>
  (kind.toLowerCase() === "b" ? decodeBase64(data) : decodeQuotedPrintable(data.replace(/_/g, " "))));
const header = (headers, name) => {
  const match = headers.match(new RegExp(`^${name}:[ \\t]*([^\\n]*(?:\\n[ \\t]+[^\\n]*)*)`, "im"));
  return match ? decodeWords(match[1].replace(/\n[ \t]+/g, " ")) : "";
};
const boundaryOf = (value) => (value.match(/boundary="?([^";\s]+)"?/i) ?? [])[1] ?? null;
const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const decodePart = (body, encoding) => (encoding === "base64" ? decodeBase64(body) : encoding === "quoted-printable" ? decodeQuotedPrintable(body) : body);
const stripHtml = (value) => value
  .replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&[a-z]+;/gi, " ").replace(/\s+/g, " ").trim();

/** { subject, text } where text is subject + readable body, collapsed to one line for matching. */
export function parseEmailAlert(source) {
  const raw = String(source ?? "").replace(/\r\n/g, "\n");
  const split = raw.indexOf("\n\n");
  const headers = split < 0 ? raw : raw.slice(0, split);
  const body = split < 0 ? "" : raw.slice(split + 2);
  const subject = header(headers, "Subject");
  const type = header(headers, "Content-Type");
  const boundary = boundaryOf(type);
  let plain = "";
  let html = "";
  if (boundary) {
    for (const part of body.split(new RegExp(`--${escape(boundary)}(?:--)?`))) {
      const at = part.indexOf("\n\n");
      if (at < 0) continue;
      const partHeaders = part.slice(0, at);
      if (header(partHeaders, "Content-Disposition").toLowerCase().includes("attachment")) continue;
      const partType = header(partHeaders, "Content-Type").toLowerCase();
      const decoded = decodePart(part.slice(at + 2), header(partHeaders, "Content-Transfer-Encoding").toLowerCase());
      if (partType.includes("text/plain") && !plain) plain = decoded;
      else if (partType.includes("text/html") && !html) html = decoded;
    }
  } else {
    const decoded = decodePart(body, header(headers, "Content-Transfer-Encoding").toLowerCase());
    if (type.toLowerCase().includes("text/html")) html = decoded; else plain = decoded;
  }
  const readable = plain || stripHtml(html);
  return { subject, text: `${subject} ${readable}`.replace(/\s+/g, " ").trim() };
}
