"use client";

import { useState } from "react";
import { send } from "@/lib/api";

type Found = { token: string; name: string; company: string; department: string };

export function InviteForm() {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Found[]>([]);
  const [chosen, setChosen] = useState<Found | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  function download(f: Found) {
    const a = document.createElement("a");
    a.href = `/api/thiep/anh?ma=${f.token}&tai`;
    a.click();
  }

  function choose(f: Found) {
    setLoaded(false);
    setChosen(f);
    // Bắt đầu tải ngay; ảnh vẫn hiện bên dưới cho trình duyệt không hỗ trợ tải (ví dụ mở trong Zalo)
    download(f);
  }

  /** Hỏi máy chủ lý do bị từ chối, lượt hỏi này không tính vào số lần tải */
  async function check(f: Found, fallback = ""): Promise<boolean> {
    try {
      await send(`/api/thiep/anh?ma=${f.token}&kiemtra`);
      if (!fallback) return true;
      setError(fallback);
    } catch (err) {
      setError((err as Error).message);
    }
    setChosen(null);
    return false;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setFound([]);
    setChosen(null);
    try {
      const list = await send<Found[]>("/api/thiep", { q });
      if (!list.length) setError("Không tìm thấy khách mời này. Hãy nhập đúng mã nhân viên, hoặc đầy đủ họ và tên.");
      else if (list.length === 1) choose(list[0]);
      else setFound(list);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="px-6 py-7">
      <form onSubmit={submit}>
        <label htmlFor="q" className="mb-2 block font-semibold">Mã nhân viên hoặc họ và tên</label>
        <input id="q" className="field" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="name" required maxLength={100} />
        <button className="btn-red mt-3 h-12 w-full" disabled={busy}>{busy ? "Đang tìm..." : "Tải thiệp mời"}</button>
      </form>

      <div aria-live="polite">
        {error && <p className="mt-4 rounded-lg bg-white px-4 py-3 text-brand-dark">{error}</p>}

        {found.length > 1 && !chosen && (
          <div className="mt-6">
            <p className="mb-2 font-semibold">Có {found.length} người trùng tên. Chọn đúng thông tin của bạn:</p>
            <ul className="space-y-2">
              {found.map((f) => (
                <li key={f.token}>
                  <button onClick={() => choose(f)} className="w-full rounded-lg bg-navy-soft px-4 py-3 text-left hover:bg-brand">
                    <span className="block font-semibold">{f.name}</span>
                    <span className="block text-sm">{[f.company, f.department].filter(Boolean).join(", ")}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {chosen && (
          <div className="mt-6">
            <p className="mb-3">
              Thiệp của <strong className="text-gold">{chosen.name}</strong>. Nếu máy chưa tự tải, nhấn giữ vào ảnh và chọn lưu ảnh.
            </p>
            {!loaded && <p className="rounded-lg bg-navy-soft py-10 text-center">Đang tạo thiệp...</p>}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={chosen.token}
              src={`/api/thiep/anh?ma=${chosen.token}`}
              alt={`Thiệp mời của ${chosen.name}`}
              className={loaded ? "w-full rounded-lg" : "h-px w-full opacity-0"}
              onLoad={() => setLoaded(true)}
              onError={() => check(chosen, "Chưa tạo được ảnh thiệp. Vui lòng thử lại.")}
            />
            <a
              href={`/api/thiep/anh?ma=${chosen.token}&tai`}
              onClick={async (e) => { e.preventDefault(); if (await check(chosen)) download(chosen); }}
              className="btn-line mt-4 w-full"
            >Tải lại thiệp</a>
            <p className="mt-3 text-sm">Đưa mã QR trên thiệp cho ban tổ chức khi đến check-in. Mỗi mã dùng cho một người.</p>
          </div>
        )}
      </div>
    </div>
  );
}
