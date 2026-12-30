import { createHmac } from "node:crypto";

/**
 * Mã QR = 2026 + Id (6 số) + chữ ký (10 số). Dùng chung cho web và lệnh "npm run xuat".
 * KHÔNG sửa công thức này sau khi đã phát thiệp: mọi mã QR cũ sẽ hỏng.
 * @param {string} key QR_SECRET
 * @param {number} id
 * @param {string} createdAt
 * @returns {string}
 */
export function buildToken(key, id, createdAt) {
  const seconds = Math.floor(Date.parse(createdAt) / 1000);
  if (!Number.isFinite(seconds)) throw new Error(`Khách Id ${id} không có CreatedAt hợp lệ`);
  const sig = createHmac("sha256", key).update(`${id}|${seconds}`).digest().readBigUInt64BE() % 10_000_000_000n;
  return `2026${String(id).padStart(6, "0")}${String(sig).padStart(10, "0")}`;
}
