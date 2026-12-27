export function clean(value: unknown): string {
  return String(value ?? "").normalize("NFC").replace(/[\s\u00a0]+/g, " ").trim();
}

/** Bỏ dấu, viết thường: "Đặng Phương" -> "dang phuong" */
export function plain(value: unknown): string {
  return clean(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
}

/** "Khách mời" hay ô trống không phải mã nhân viên riêng của ai */
export function isRealCode(code: string): boolean {
  return /\d/.test(code);
}

/** Mã QR chỉ gồm chữ số để súng quét không bị Unikey (Telex/VNI) làm sai */
export const QR_PATTERN = /^2026\d{16}$/;

export function matchGuest(g: { name: string; code: string; stt: number | null; company: string }, query: string): boolean {
  const q = plain(query);
  if (!q) return true;
  return String(g.stt ?? "") === q || plain(g.code).includes(q) || plain(g.name).includes(q) || plain(g.company).includes(q);
}
