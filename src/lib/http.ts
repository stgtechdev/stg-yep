import "server-only";
import { NextResponse } from "next/server";
import { isBtc } from "./auth";

export class UserError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** Bọc route: kiểm tra đăng nhập và trả lỗi gọn, không lộ chi tiết hệ thống ra ngoài */
export function route<A extends unknown[]>(fn: (req: Request, ...a: A) => Promise<Response>, opts: { btc?: boolean } = {}) {
  return async (req: Request, ...a: A): Promise<Response> => {
    try {
      if (opts.btc && !(await isBtc())) throw new UserError("Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.", 401);
      return await fn(req, ...a);
    } catch (e) {
      if (e instanceof UserError) return NextResponse.json({ error: e.message }, { status: e.status });
      console.error("[api]", new URL(req.url).pathname, e);
      return NextResponse.json({ error: "Hệ thống đang gặp lỗi kết nối dữ liệu. Vui lòng thử lại." }, { status: 500 });
    }
  };
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") throw new UserError("Dữ liệu gửi lên không hợp lệ.");
  return body as Record<string, unknown>;
}

const hits = new Map<string, { n: number; reset: number }>();

/** Giới hạn số lần gọi mỗi phút theo IP. Nhân viên cùng văn phòng chung một IP nên để mức rộng. */
export function rateLimit(req: Request, bucket: string, perMinute: number) {
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "local";
  const now = Date.now();
  if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  const key = `${bucket}:${ip}`;
  const h = hits.get(key);
  if (!h || h.reset < now) hits.set(key, { n: 1, reset: now + 60_000 });
  else if (++h.n > perMinute) throw new UserError("Bạn thao tác quá nhanh. Vui lòng thử lại sau một phút.", 429);
}
