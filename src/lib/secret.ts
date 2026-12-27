import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export function secret(name: "SESSION_SECRET" | "QR_SECRET"): string {
  const v = process.env[name];
  if (!v || v.length < 32) throw new Error(`${name} phải có ít nhất 32 ký tự (xem .env.example)`);
  return v;
}

export function hmac(key: string, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest();
}

export function safeEqual(a: string, b: string): boolean {
  // So sánh hai mã băm cùng độ dài để không lộ độ dài chuỗi gốc
  return timingSafeEqual(hmac("cmp", a), hmac("cmp", b));
}
