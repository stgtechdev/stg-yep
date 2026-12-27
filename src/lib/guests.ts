import "server-only";
import { getRow, insertRow, listRows, patchRow, type Row } from "./nocodb";
import { makeToken, safeEqual, tokenId } from "./qr";
import { UserError } from "./http";
import { clean, isRealCode, plain } from "./text";
import type { CheckinResult, Guest } from "./types";

function toGuest(r: Row): Guest {
  return {
    id: r.Id,
    stt: r.STT,
    code: clean(r.Code),
    name: clean(r.Name),
    company: clean(r.Company),
    department: clean(r.Department),
    walkIn: plain(r.Source) === "phat sinh",
    checkedIn: Boolean(r.Checkin),
    checkinTime: r.CheckinTime ?? "",
    checkinMethod: r.CheckinMethod ?? "",
    cancelTime: r.CancelCheckin ?? "",
    token: makeToken(r.Id, r.CreatedAt),
  };
}

// Danh sách được giữ 3 giây trong bộ nhớ để nhiều máy cùng mở không dồn tải vào NocoDB
const TTL = 3000;
let cache: { at: number; guests: Guest[] } | null = null;
let loading: Promise<Guest[]> | null = null;
let version = 0;

export async function getGuests(): Promise<Guest[]> {
  if (cache && Date.now() - cache.at < TTL) return cache.guests;
  loading ??= (async () => {
    const v = version;
    const guests = (await listRows()).filter((r) => clean(r.Name)).map(toGuest);
    // Có người vừa check-in trong lúc đang tải thì không giữ bản này
    if (v === version) cache = { at: Date.now(), guests };
    return guests;
  })().finally(() => (loading = null));
  return loading;
}

function changed() {
  version++;
  cache = null;
  loading = null;
}

/** Xếp hàng các thao tác ghi cùng một khóa để hai cửa quét cùng lúc không ghi đè nhau */
const queue = new Map<string, Promise<unknown>>();
function serial<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const next = (queue.get(key) ?? Promise.resolve()).catch(() => {}).then(fn);
  queue.set(key, next);
  const done = () => queue.get(key) === next && queue.delete(key);
  next.then(done, done);
  return next;
}

function nowVN(): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return `${p.day}/${p.month}/${p.year} - ${p.hour}:${p.minute}:${p.second}`;
}

const checkinOpen = () => process.env.CHECKIN_OPEN?.toLowerCase() !== "false";

export async function guestByToken(token: string): Promise<Guest | null> {
  const id = tokenId(token);
  const row = id ? await getRow(id) : null;
  if (!row || !clean(row.Name)) return null;
  const g = toGuest(row);
  return safeEqual(g.token, token) ? g : null;
}

export async function setCheckin(target: { token: string } | { id: number }, checked: boolean): Promise<CheckinResult> {
  if (!checkinOpen()) throw new UserError("Check-in đã khóa (sự kiện kết thúc).", 403);
  const byQr = "token" in target;
  const id = byQr ? tokenId(target.token) : target.id;
  if (!id) return { status: "invalid", message: "Đây không phải mã QR trên thiệp mời YEP 2026." };

  return serial(`g${id}`, async () => {
    // Luôn đọc lại từ NocoDB, không dựa vào bản tạm
    const row = await getRow(id);
    if (!row) return { status: "invalid", message: "Không tìm thấy khách trong danh sách." };
    const g = toGuest(row);
    if (byQr && !safeEqual(g.token, target.token))
      return { status: "invalid", message: "Mã QR không hợp lệ hoặc thuộc danh sách cũ. Hãy tìm khách theo tên." };
    if (checked && g.checkedIn) return { status: "already", guest: g };
    if (!checked && !g.checkedIn) return { status: "cancelled", guest: g };

    const time = nowVN();
    const method = byQr ? "QR" : "BTC";
    await patchRow(id, checked ? { Checkin: true, CheckinTime: time, CheckinMethod: method } : { Checkin: false, CancelCheckin: time });
    changed();
    return checked
      ? { status: "ok", guest: { ...g, checkedIn: true, checkinTime: time, checkinMethod: method } }
      : { status: "cancelled", guest: { ...g, checkedIn: false, cancelTime: time } };
  });
}

export type NewGuest = { code: string; name: string; company: string; department: string; checkin: boolean; confirmDuplicate: boolean };

export function addWalkIn(input: NewGuest): Promise<{ guest: Guest } | { duplicate: Guest }> {
  if (input.checkin && !checkinOpen()) throw new UserError("Check-in đã khóa (sự kiện kết thúc).", 403);
  return serial("add", async () => {
    changed();
    const guests = await getGuests();
    const sameCode = isRealCode(input.code) && guests.find((g) => plain(g.code) === plain(input.code));
    if (sameCode) throw new UserError(`Mã ${sameCode.code} đã có trong danh sách: ${sameCode.name} (${sameCode.company}).`, 409);
    const same = guests.find((g) => plain(g.name) === plain(input.name) && plain(g.company) === plain(input.company));
    if (same && !input.confirmDuplicate) return { duplicate: same };

    const id = await insertRow({
      STT: Math.max(0, ...guests.map((g) => g.stt ?? 0)) + 1,
      Code: input.code,
      Name: input.name,
      Company: input.company,
      Department: input.department,
      Source: "Phát sinh",
      Checkin: input.checkin,
      ...(input.checkin ? { CheckinTime: nowVN(), CheckinMethod: "BTC" } : {}),
    });
    changed();
    const row = await getRow(id);
    if (!row) throw new Error(`Không đọc lại được khách ${id}`);
    return { guest: toGuest(row) };
  });
}

/** Tìm để tải thiệp: phải khớp trọn mã nhân viên hoặc trọn họ tên, để người ngoài không dò được danh sách */
export async function findForInvite(query: string): Promise<Guest[]> {
  const q = plain(query);
  if (!q) return [];
  const guests = await getGuests();
  const byCode = isRealCode(q) ? guests.filter((g) => plain(g.code) === q) : [];
  if (byCode.length) return byCode;
  const accented = clean(query).toLowerCase();
  const byName = guests.filter((g) => plain(g.name) === q);
  const exact = byName.filter((g) => g.name.toLowerCase() === accented);
  return exact.length ? exact : byName;
}
