import "server-only";
import { NextResponse } from "next/server";
import { isBtc } from "./auth";

export class UserError extends Error {
  constructor(message: string, public status = 400, public retryAfter?: number) {
    super(message);
  }
}

/** Bọc route: kiểm tra đăng nhập và trả lỗi gọn, không lộ chi tiết hệ thống ra ngoài */
export function route<A extends unknown[]>(fn: (req: Request, ...a: A) => Promise<Response>, opts: { btc?: boolean } = {}) {
  return async (req: Request, ...a: A): Promise<Response> => {
    try {
      if (req.method === "POST" && req.headers.get("sec-fetch-site") === "cross-site")
        throw new UserError("Yêu cầu không hợp lệ.", 403);
      if (opts.btc && !(await isBtc())) throw new UserError("Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.", 401);
      return await fn(req, ...a);
    } catch (e) {
      if (e instanceof UserError) {
        const headers: Record<string, string> = { "Cache-Control": "no-store" };
        if (e.retryAfter) headers["Retry-After"] = String(e.retryAfter);
        // Mở thẳng link ảnh thiệp thì hiện câu thông báo dễ đọc
        if (req.method === "GET" && req.headers.get("sec-fetch-mode") === "navigate")
          return new Response(e.message, { status: e.status, headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" } });
        return NextResponse.json({ error: e.message }, { status: e.status, headers });
      }
      console.error("[api]", new URL(req.url).pathname, e);
      return NextResponse.json({ error: "Hệ thống đang gặp lỗi kết nối dữ liệu. Vui lòng thử lại." }, { status: 500 });
    }
  };
}

const MAX_BODY = 8 * 1024;

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  // Bắt buộc JSON: trang web khác không gửi lén được bằng form thường
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
    throw new UserError("Dữ liệu gửi lên không hợp lệ.", 415);
  const tooBig = () => new UserError("Dữ liệu gửi lên quá lớn.", 413);
  if (Number(req.headers.get("content-length")) > MAX_BODY) throw tooBig();

  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = req.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel().catch(() => {});
      throw tooBig();
    }
    chunks.push(value);
  }
  let body: unknown = null;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {}
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new UserError("Dữ liệu gửi lên không hợp lệ.");
  return body as Record<string, unknown>;
}
