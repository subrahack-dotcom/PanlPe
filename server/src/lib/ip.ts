// Decides whether an IP address is on the public internet. Used to keep webhooks away from internal networks.
function v4(parts: number[]): boolean {
  const [a = 0, b = 0, c = 0] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}
const parseV4 = (text: string): number[] | null => {
  const parts = text.split(".");
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255)) return null;
  return parts.map(Number);
};
/** The 8 groups of an IPv6 address, or null when the text is not one. */
function parseV6(text: string): number[] | null {
  let source = text;
  const tail = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(source);
  if (tail?.[1] !== undefined && tail[2]) {
    const quad = parseV4(tail[2]);
    if (!quad) return null;
    source = `${tail[1]}${(((quad[0] ?? 0) << 8) | (quad[1] ?? 0)).toString(16)}:${(((quad[2] ?? 0) << 8) | (quad[3] ?? 0)).toString(16)}`;
  }
  const halves = source.split("::");
  if (halves.length > 2) return null;
  const groups = (part: string) => (part ? part.split(":") : []);
  const head = groups(halves[0] ?? "");
  const rest = halves.length === 2 ? groups(halves[1] ?? "") : [];
  const missing = 8 - head.length - rest.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const all = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill("0"), ...rest];
  if (!all.every((g) => /^[0-9a-f]{1,4}$/i.test(g))) return null;
  return all.map((g) => parseInt(g, 16));
}
/** True only for an address that is certainly public. Anything private, local, reserved or unreadable is false. */
export function isPublicIp(input: string): boolean {
  const text = input.trim().replace(/^\[|\]$/g, "").toLowerCase();
  const quad = parseV4(text);
  if (quad) return v4(quad);
  const g = parseV6(text);
  if (!g) return false;
  const [g0 = 0, g1 = 0, , , , g5 = 0, g6 = 0, g7 = 0] = g;
  if (g.slice(0, 5).every((x) => x === 0) && (g5 === 0xffff || g5 === 0)) {
    if (g5 === 0 && g6 === 0 && g7 <= 1) return false; // :: and ::1
    return v4([g6 >> 8, g6 & 255, g7 >> 8, g7 & 255]); // IPv4-mapped or IPv4-compatible
  }
  if (g0 === 0x64 && g1 === 0xff9b) return false; // NAT64
  if ((g0 & 0xfe00) === 0xfc00) return false; // unique local
  if ((g0 & 0xffc0) === 0xfe80) return false; // link-local
  if ((g0 & 0xff00) === 0xff00) return false; // multicast
  if (g0 === 0x2001 && g1 === 0x0db8) return false; // documentation
  if (g0 === 0x2002) return false; // 6to4 can wrap a private IPv4
  return (g0 & 0xe000) === 0x2000; // global unicast only
}
/** True when the text is an IP address written out, rather than a name. */
export const isIpLiteral = (host: string) => parseV4(host) !== null || host.includes(":");
