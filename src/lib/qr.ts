import "server-only";
import { safeEqual, secret } from "./secret";
import { QR_PATTERN } from "./text";
import { buildToken } from "./token-core.mjs";

/**
 * Mã QR = 2026 + Id (6 số) + chữ ký (10 số). Không đoán được mã của người khác nếu không có QR_SECRET.
 * Ký kèm thời điểm tạo dòng, vì sau khi xóa và nhập lại danh sách, NocoDB có thể cấp lại Id cũ cho người khác.
 */
export function makeToken(id: number, createdAt: string): string {
  return buildToken(secret("QR_SECRET"), id, createdAt);
}

export function tokenId(token: string): number | null {
  return QR_PATTERN.test(token) ? Number(token.slice(4, 10)) : null;
}

export { safeEqual };
