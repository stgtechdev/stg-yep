import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** Mã nhận diện trình duyệt, để chặn đúng máy đang cào dữ liệu mà không chặn cả văn phòng chung IP */
export const DEVICE_COOKIE = "yep2026_may";
export const DEVICE_MAX_AGE = 60 * 60 * 24 * 30;

function sign(id: string): string | null {
  const key = process.env.SESSION_SECRET;
  if (!key || key.length < 32) return null;
  return createHmac("sha256", key).update(`device|${id}`).digest("base64url").slice(0, 22);
}

export function newDevice(): { id: string; cookie: string } | null {
  const id = randomBytes(9).toString("base64url");
  const sig = sign(id);
  return sig ? { id, cookie: `${id}.${sig}` } : null;
}

export function readDevice(value: string | undefined): string | null {
  if (!value || value.length > 64) return null;
  const [id, sig] = value.split(".");
  const expected = id && sig ? sign(id) : null;
  if (!expected || sig.length !== expected.length) return null;
  const a = Buffer.from(sig), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}

export function deviceCookie(req: Request) {
  const secure = req.headers.get("x-forwarded-proto") === "https" || req.url.startsWith("https:");
  return { httpOnly: true, sameSite: "lax" as const, secure, path: "/", maxAge: DEVICE_MAX_AGE };
}
