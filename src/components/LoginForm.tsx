"use client";

import { useState } from "react";
import { send } from "@/lib/api";

export function LoginForm() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await send("/api/login", Object.fromEntries(new FormData(e.currentTarget)));
      location.href = "/btc";
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel mx-auto w-full max-w-md p-7 text-navy sm:p-8 lg:mx-0 lg:justify-self-end">
      <div className="mb-5 h-1.5 w-14 rounded-full bg-brand" />
      <h1 className="text-2xl font-bold tracking-tight">Đăng nhập</h1>
      <p className="mt-1 mb-6 text-slate-600">Dùng tài khoản ban tổ chức để check-in khách mời.</p>
      <label htmlFor="username" className="mb-1.5 block font-medium">Tên đăng nhập</label>
      <input id="username" name="username" className="field mb-4 bg-canvas" autoComplete="username" autoCapitalize="none" required />
      <label htmlFor="password" className="mb-1.5 block font-medium">Mật khẩu</label>
      <input id="password" name="password" type="password" className="field bg-canvas" autoComplete="current-password" required />
      {error && <p role="alert" className="mt-4 rounded-xl bg-brand/10 px-3 py-2 font-medium text-brand-dark">{error}</p>}
      <button className="btn-red mt-6 h-12 w-full" disabled={busy}>{busy ? "Đang đăng nhập..." : "Đăng nhập"}</button>
    </form>
  );
}
