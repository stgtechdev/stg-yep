import "server-only";
import { isIP } from "node:net";
import { cookies } from "next/headers";
import { DEVICE_COOKIE, readDevice } from "./device";
import { UserError } from "./http";
import { hmac, safeEqual, secret } from "./secret";
import { plain } from "./text";

const MIN = 60_000;
const HOUR = 60 * MIN;

/** Ngưỡng chặn. Mức theo IP để rộng vì nhiều nhân viên cùng văn phòng dùng chung một IP. */
export const LIMITS = {
  /** Số lần tải tối đa cho cùng một thiệp trong 1 phút */
  perInvite: 10,
  device: { lookups: 20, guests10m: 10, guests1d: 20, misses: 15, seq: 6, seqSpan: 12, bad: 10 },
  ip: { lookups: 200, images: 400, guests10m: 150, misses: 60, seq: 20, seqSpan: 30, bad: 50 },
  loginFails: 10,
};

function envNumber(name: string, fallback: number) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
const blockMs = () => envNumber("SECURITY_BLOCK_MINUTES", 30) * MIN;
const ipLimit = (n: number) => Math.ceil(n * envNumber("SECURITY_IP_SCALE", 1));

type Store = {
  hits: Map<string, { at: number[]; ttl: number }>;
  seen: Map<string, { items: Map<string, number>; ttl: number; last: number }>;
  bans: Map<string, { until: number; strikes: number; reason: string }>;
  pairs: Map<string, { download: boolean; at: number }>;
  swept: number;
};
// Giữ trên globalThis để mọi route dùng chung một bộ đếm
const g = globalThis as typeof globalThis & { __yepGuard?: Store };
const store: Store = (g.__yepGuard ??= { hits: new Map(), seen: new Map(), bans: new Map(), pairs: new Map(), swept: 0 });

function sweep(now: number) {
  if (now - store.swept < MIN) return;
  store.swept = now;
  for (const [k, v] of store.hits) if (now - (v.at.at(-1) ?? 0) > v.ttl) store.hits.delete(k);
  for (const [k, v] of store.seen) if (now - v.last > v.ttl) store.seen.delete(k);
  for (const [k, v] of store.bans) if (now - v.until > 24 * HOUR) store.bans.delete(k);
  for (const [k, v] of store.pairs) if (now - v.at > 10_000) store.pairs.delete(k);
}

/** Ghi một lần gọi, trả về số lần trong khoảng `ttl` gần nhất */
function hit(key: string, ttl: number, max: number): number {
  const now = Date.now();
  const at = (store.hits.get(key)?.at ?? []).filter((t) => now - t < ttl);
  at.push(now);
  if (at.length > max + 1) at.shift();
  store.hits.set(key, { at, ttl });
  return at.length;
}

function count(key: string, ttl: number): number {
  const now = Date.now();
  return (store.hits.get(key)?.at ?? []).filter((t) => now - t < ttl).length;
}

/** Ghi một mục khác nhau, trả về các mục đã gặp trong khoảng `ttl` */
function distinct(key: string, item: string, ttl: number): string[] {
  const now = Date.now();
  const entry = store.seen.get(key) ?? { items: new Map<string, number>(), ttl, last: now };
  for (const [k, t] of entry.items) if (now - t >= ttl) entry.items.delete(k);
  entry.items.set(item, now);
  entry.last = now;
  store.seen.set(key, entry);
  return [...entry.items.keys()];
}

function wait(ms: number) {
  const m = Math.max(1, Math.ceil(ms / MIN));
  return m >= 90 ? `${Math.ceil(m / 60)} giờ` : `${m} phút`;
}

function blocked(until: number, reason: string): never {
  const ms = until - Date.now();
  throw new UserError(`${reason} Quyền truy cập tạm bị chặn, vui lòng thử lại sau ${wait(ms)} hoặc liên hệ ban tổ chức.`, 429, Math.ceil(ms / 1000));
}

function checkBan(key: string) {
  const b = store.bans.get(key);
  if (b && b.until > Date.now()) blocked(b.until, b.reason);
}

function ban(key: string, reason: string, opts: { ms?: number; escalate?: boolean } = {}) {
  const now = Date.now();
  const prev = store.bans.get(key);
  const strikes = (prev && now - prev.until < 24 * HOUR ? prev.strikes : 0) + 1;
  const base = opts.ms ?? blockMs();
  const ms = opts.escalate ? Math.min(base * 4 ** (strikes - 1), Math.max(base, 24 * HOUR)) : base;
  store.bans.set(key, { until: now + ms, strikes, reason });
  console.warn(`[bao-mat] Chặn ${key} trong ${wait(ms)} (lần ${strikes}): ${reason}`);
  return now + ms;
}

function tooFast(): never {
  throw new UserError("Bạn thao tác quá nhanh. Vui lòng thử lại sau một phút.", 429, 60);
}

function normalizeIp(raw: string): string | null {
  let ip = raw.trim().toLowerCase();
  if (ip.startsWith("::ffff:") && isIP(ip.slice(7)) === 4) ip = ip.slice(7);
  const v = isIP(ip);
  if (v === 4) return ip;
  if (v !== 6) return null;
  // Một thuê bao IPv6 thường có cả dải /64 nên gom theo dải
  const [head, tail] = ip.split("%")[0].split("::");
  const a = head ? head.split(":") : [];
  const b = tail ? tail.split(":") : [];
  const full = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b];
  return full.slice(0, 4).map((x) => parseInt(x, 16).toString(16)).join(":") + "::/64";
}

export function clientIp(req: Request): string {
  const custom = process.env.SECURITY_IP_HEADER?.trim().toLowerCase();
  const raw = (custom && req.headers.get(custom)) || req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for") || "";
  return normalizeIp(raw.split(",").pop() ?? "") ?? "unknown";
}

function ipAllowed(ip: string) {
  return (process.env.SECURITY_ALLOW_IPS ?? "").split(",").some((x) => x.trim() && normalizeIp(x) === ip);
}

const SCRAPER = /curl|wget|python|scrapy|httpx|aiohttp|go-http-client|java\/|libwww|node-fetch|axios|undici|^node$|postman|insomnia|headless|phantomjs|puppeteer|playwright|selenium|httpclient|guzzle|okhttp|(?<!cu)bot[/;)]|(?<!cu)bot$|spider|crawl|slurp|sqlmap|nikto|nmap|zgrab|masscan|nuclei/i;
// Trình tải file của điện thoại có thể dùng okhttp, nên với ảnh thiệp chỉ chặn công cụ quét rõ ràng
const SCANNER = /scrapy|sqlmap|nikto|nmap|zgrab|masscan|nuclei|spider|crawl|gptbot|claudebot|bytespider|ahrefs|semrush|mj12bot|petalbot/i;

export type Client = { ip: string; device: string; anon: boolean; trustedIp: boolean };

function client(req: Request, device: string | null): Client {
  sweep(Date.now());
  const ip = clientIp(req);
  return { ip, device: device ?? `anon-${ip}`, anon: !device || device.startsWith("anon-"), trustedIp: ipAllowed(ip) };
}

const devKey = (c: Client) => `may:${c.device}`;
const ipKey = (c: Client) => `ip:${c.ip}`;
const inviteKey = (c: Client, id: number) => `thiep:${id}@${c.ip}`;
const devLimit = (c: Client, n: number) => (c.anon ? n * 2 : n);

function checkClient(c: Client) {
  checkBan(devKey(c));
  if (!c.trustedIp) checkBan(ipKey(c));
}

const SCRAPE_MSG = "Hệ thống phát hiện truy cập bất thường.";
function banDevice(c: Client, reason = SCRAPE_MSG): never {
  blocked(ban(devKey(c), reason, { escalate: !c.anon }), reason);
}
function banIp(c: Client): never {
  blocked(ban(ipKey(c), SCRAPE_MSG), SCRAPE_MSG);
}

/** Gọi trước khi tra cứu thiệp */
export async function guardLookup(req: Request): Promise<Client> {
  const c = client(req, readDevice((await cookies()).get(DEVICE_COOKIE)?.value));
  checkClient(c);
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua || SCRAPER.test(ua)) throw new UserError("Vui lòng mở trang bằng trình duyệt thông thường để tải thiệp.", 403);
  const max = devLimit(c, LIMITS.device.lookups);
  if (hit(`tim:${c.device}`, MIN, max) > max) tooFast();
  const ipMax = ipLimit(LIMITS.ip.lookups);
  if (!c.trustedIp && hit(`tim-ip:${c.ip}`, MIN, ipMax) > ipMax) tooFast();
  return c;
}

/** Có `n` mã cùng tiền tố nằm sát nhau trong khoảng `span` số hay không (STH00001, STH00002, ...) */
function isSequential(codes: string[], n: number, span: number) {
  if (codes.length < n) return false;
  const groups = new Map<string, number[]>();
  for (const code of codes) {
    const [prefix, num] = code.split("#");
    groups.set(prefix, [...(groups.get(prefix) ?? []), Number(num)]);
  }
  for (const nums of groups.values()) {
    nums.sort((a, b) => a - b);
    for (let i = n - 1; i < nums.length; i++) if (nums[i] - nums[i - n + 1] <= span) return true;
  }
  return false;
}

function codeKey(q: string): string | null {
  const m = plain(q).match(/^([a-z]*)[\s._-]*(\d{1,9})([a-z]*)$/);
  return m ? `${m[1]}*${m[3]}#${Number(m[2])}` : null;
}

/** Ghi nhận kết quả tra cứu và chặn nếu có dấu hiệu dò danh sách */
export function recordLookup(c: Client, q: string, ids: number[]) {
  checkClient(c);
  const d = LIMITS.device, i = LIMITS.ip, W = 10 * MIN;
  const code = codeKey(q);
  if (code) {
    if (isSequential(distinct(`day:${c.device}`, code, W), devLimit(c, d.seq), devLimit(c, d.seqSpan))) banDevice(c);
    if (!c.trustedIp && isSequential(distinct(`day-ip:${c.ip}`, code, W), ipLimit(i.seq), ipLimit(i.seqSpan))) banIp(c);
  }
  if (!ids.length) {
    const miss = plain(q);
    if (distinct(`sai:${c.device}`, miss, W).length > devLimit(c, d.misses)) banDevice(c);
    if (!c.trustedIp && distinct(`sai-ip:${c.ip}`, miss, W).length > ipLimit(i.misses)) banIp(c);
    return;
  }
  // Trùng tên thì tính là một lượt tìm
  const item = String(Math.min(...ids));
  if (distinct(`khach:${c.device}`, item, W).length > devLimit(c, d.guests10m)) banDevice(c);
  if (distinct(`khach-ngay:${c.device}`, item, 24 * HOUR).length > devLimit(c, d.guests1d)) banDevice(c);
  if (!c.trustedIp && distinct(`khach-ip:${c.ip}`, item, W).length > ipLimit(i.guests10m)) banIp(c);
  if (ids.length === 1) checkInviteQuota(c, ids[0]);
}

const INVITE_MSG = `Thiệp này đã được tải quá ${LIMITS.perInvite} lần trong 1 phút.`;

function checkInviteQuota(c: Client, id: number) {
  checkBan(inviteKey(c, id));
  if (count(`tai:${c.device}:${id}`, MIN) >= LIMITS.perInvite || count(`tai-ip:${c.ip}:${id}`, MIN) >= LIMITS.perInvite) {
    // Chặn máy vi phạm và chặn riêng thiệp này trên IP đó, để người khác cùng văn phòng vẫn tải được thiệp của họ
    const until = ban(devKey(c), INVITE_MSG);
    ban(inviteKey(c, id), INVITE_MSG, { ms: until - Date.now() });
    store.hits.delete(`tai:${c.device}:${id}`);
    store.hits.delete(`tai-ip:${c.ip}:${id}`);
    blocked(until, INVITE_MSG);
  }
}

/* Vé tải ảnh: có hạn dùng và gắn với máy đã tra cứu, nên mã QR gốc không lộ ra trong đường dẫn */
const TICKET_TTL = HOUR;
const ticketSig = (body: string) => hmac(secret("SESSION_SECRET"), `ticket|${body}`).toString("base64url").slice(0, 27);
const tokenMark = (token: string) => hmac(secret("SESSION_SECRET"), `mark|${token}`).toString("base64url").slice(0, 12);

export function makeTicket(c: Client, guest: { id: number; token: string }) {
  const body = Buffer.from(JSON.stringify([guest.id, c.device, Date.now() + TICKET_TTL, tokenMark(guest.token)])).toString("base64url");
  return `${body}.${ticketSig(body)}`;
}

function badTicket(c: Client): never {
  checkClient(c);
  if (hit(`ve-sai:${c.device}`, 10 * MIN, devLimit(c, LIMITS.device.bad)) > devLimit(c, LIMITS.device.bad)) banDevice(c);
  const ipMax = ipLimit(LIMITS.ip.bad);
  if (!c.trustedIp && hit(`ve-sai-ip:${c.ip}`, 10 * MIN, ipMax) > ipMax) banIp(c);
  throw new UserError("Không tìm thấy thiệp mời. Vui lòng mở lại trang tải thiệp.", 404);
}

export async function guardImage(req: Request, ticket: string) {
  const c0 = client(req, readDevice((await cookies()).get(DEVICE_COOKIE)?.value));
  // Trình tải file có thể không gửi cookie, khi đó chỉ xét máy ghi trong vé
  if (!c0.anon) checkClient(c0);
  else if (!c0.trustedIp) checkBan(ipKey(c0));
  if (SCANNER.test(req.headers.get("user-agent") ?? "")) throw new UserError("Truy cập bị từ chối.", 403);
  const ipMax = ipLimit(LIMITS.ip.images);
  if (!c0.trustedIp && hit(`anh-ip:${c0.ip}`, MIN, ipMax) > ipMax) tooFast();

  const [body, sig] = ticket.length < 400 ? ticket.split(".") : [];
  if (!body || !sig || !safeEqual(sig, ticketSig(body))) badTicket(c0);
  const [id, device, exp, mark] = JSON.parse(Buffer.from(body, "base64url").toString()) as [number, string, number, string];
  if (exp < Date.now()) throw new UserError("Liên kết tải thiệp đã hết hạn. Vui lòng mở lại trang và tìm lại thiệp.", 410);
  const c = client(req, device);
  checkClient(c);
  return { c, id, matches: (token: string) => safeEqual(mark, tokenMark(token)) };
}

export function recordDownload(c: Client, id: number, mode: "view" | "download" | "check") {
  checkClient(c);
  const key = `${c.device}:${id}`;
  const now = Date.now();
  // Trang web vừa tự tải vừa hiện ảnh: hai yêu cầu liền nhau chỉ tính một lần
  const prev = store.pairs.get(key);
  if (mode !== "check" && prev && now - prev.at < 10_000 && prev.download !== (mode === "download")) {
    checkBan(inviteKey(c, id));
    store.pairs.delete(key);
    return;
  }
  checkInviteQuota(c, id);
  if (mode === "check") return;
  hit(`tai:${key}`, MIN, LIMITS.perInvite);
  hit(`tai-ip:${c.ip}:${id}`, MIN, LIMITS.perInvite);
  store.pairs.set(key, { download: mode === "download", at: now });
}

export function guardLogin(req: Request): string {
  sweep(Date.now());
  const ip = clientIp(req);
  checkBan(`login:${ip}`);
  if (hit(`login:${ip}`, MIN, 20) > 20) tooFast();
  return ip;
}

export function loginFailed(ip: string) {
  if (hit(`login-sai:${ip}`, 10 * MIN, LIMITS.loginFails) >= LIMITS.loginFails) {
    store.hits.delete(`login-sai:${ip}`);
    const reason = "Đăng nhập sai quá nhiều lần.";
    blocked(ban(`login:${ip}`, reason, { ms: 15 * MIN }), reason);
  }
}

export function loginOk(ip: string) {
  store.hits.delete(`login-sai:${ip}`);
}
