import { NextResponse } from "next/server";
import { checkLogin, COOKIE, createSession, MAX_AGE } from "@/lib/auth";
import { guardLogin, loginFailed, loginOk } from "@/lib/guard";
import { readJson, route, UserError } from "@/lib/http";

export const POST = route(async (req) => {
  const ip = guardLogin(req);
  const { username, password } = await readJson(req);
  if (!checkLogin(String(username ?? ""), String(password ?? ""))) {
    loginFailed(ip);
    throw new UserError("Sai tên đăng nhập hoặc mật khẩu.", 401);
  }
  loginOk(ip);
  const res = NextResponse.json({ ok: true });
  const https = req.headers.get("x-forwarded-proto") === "https" || req.url.startsWith("https:");
  res.cookies.set(COOKIE, createSession(), { httpOnly: true, sameSite: "lax", secure: https, path: "/", maxAge: MAX_AGE });
  return res;
});
