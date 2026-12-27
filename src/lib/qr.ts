import "server-only";
import { hmac, safeEqual, secret } from "./secret";
import { QR_PATTERN } from "./text";

/**
 * Mã QR = 2026 + Id (6 số) + chữ ký (10 số). Không đoán được mã của người khác nếu không có QR_SECRET.
 * Ký kèm thời điểm tạo dòng, vì sau khi xóa và nhập lại danh sách, NocoDB có thể cấp lại Id cũ cho người khác.
 */
export function makeToken(id: number, createdAt: string): string {
  const seconds = Math.floor(Date.parse(createdAt) / 1000);
  if (!Number.isFinite(seconds)) throw new Error(`Khách Id ${id} không có CreatedAt hợp lệ`);
  const sig = hmac(secret("QR_SECRET"), `${id}|${seconds}`).readBigUInt64BE() % 10_000_000_000n;
  return `2026${String(id).padStart(6, "0")}${String(sig).padStart(10, "0")}`;
}

export function tokenId(token: string): number | null {
  return QR_PATTERN.test(token) ? Number(token.slice(4, 10)) : null;
}

export { safeEqual };
