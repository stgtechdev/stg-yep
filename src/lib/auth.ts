import "server-only";
import { cookies } from "next/headers";
import { hmac, safeEqual, secret } from "./secret";

export const COOKIE = "yep2026_btc";
export const MAX_AGE = 60 * 60 * 24 * 3;

/** Đổi mật khẩu BTC là mọi phiên đăng nhập cũ hết hiệu lực */
const sign = (exp: string) => hmac(secret("SESSION_SECRET"), `${exp}|${process.env.BTC_PASSWORD}`).toString("hex");

export function createSession(): string {
  const exp = String(Date.now() + MAX_AGE * 1000);
  return `${exp}.${sign(exp)}`;
}

export function checkLogin(username: string, password: string): boolean {
  const { BTC_USERNAME, BTC_PASSWORD } = process.env;
  if (!BTC_USERNAME || !BTC_PASSWORD) throw new Error("Chưa cấu hình BTC_USERNAME / BTC_PASSWORD");
  const okUser = safeEqual(username, BTC_USERNAME);
  const okPass = safeEqual(password, BTC_PASSWORD);
  return okUser && okPass;
}

export async function isBtc(): Promise<boolean> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return false;
  const [exp, sig] = value.split(".");
  return Number(exp) > Date.now() && !!sig && safeEqual(sig, sign(exp));
}
