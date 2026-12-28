"use client";

import { useMemo, useState } from "react";
import { useGuests } from "@/components/BtcShell";
import { send } from "@/lib/api";
import type { Guest } from "@/lib/types";

const EMPTY = { code: "", name: "", company: "", department: "" };
const FIELDS: [keyof typeof EMPTY, string, boolean][] = [
  ["name", "Họ và tên", true],
  ["company", "Công ty", true],
  ["code", "Mã nhân viên", false],
  ["department", "Bộ phận", false],
];

export default function AddGuestPage() {
  const { guests, put } = useGuests();
  const [form, setForm] = useState(EMPTY);
  const [checkin, setCheckin] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [duplicate, setDuplicate] = useState<Guest | null>(null);
  const [added, setAdded] = useState<Guest | null>(null);

  const options = useMemo(() => {
    const uniq = (k: "company" | "department") => [...new Set(guests.map((g) => g[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi"));
    return { company: uniq("company"), department: uniq("department") };
  }, [guests]);

  async function save(confirmDuplicate = false) {
    setBusy(true);
    setError("");
    setAdded(null);
    try {
      const r = await send<{ guest: Guest } | { duplicate: Guest }>("/api/guests", { ...form, checkin, confirmDuplicate });
      if ("duplicate" in r) return setDuplicate(r.duplicate);
      put(r.guest);
      setAdded(r.guest);
      setDuplicate(null);
      setForm(EMPTY);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-3">
      {added && (
        <div role="status" className="rounded-xl bg-emerald-700 p-3 text-sm text-white shadow-lg shadow-emerald-900/20">
          <p className="text-base font-bold">Đã thêm {added.name}</p>
          <p className="mt-0.5">{added.checkedIn ? `Đã check-in lúc ${added.checkinTime}.` : "Khách chưa check-in."}</p>
          <a className="mt-2 inline-block font-medium underline underline-offset-4" href={`/api/thiep/anh?ma=${added.token}`} target="_blank" rel="noreferrer">Xem thiệp mời</a>
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="panel p-4">
        <p className="text-[11px] font-semibold tracking-[0.16em] text-brand uppercase">Phát sinh</p>
        <h1 className="mb-3 text-base font-bold">Thêm khách phát sinh</h1>
        {FIELDS.map(([key, label, required]) => (
          <div key={key} className="mb-3">
            <label htmlFor={key} className="mb-1 block text-sm font-medium">
              {label} <span className="font-normal text-slate-600">{required ? "(bắt buộc)" : "(không bắt buộc)"}</span>
            </label>
            <input
              id={key} className="field bg-canvas" value={form[key]} required={required} maxLength={150} autoComplete="off"
              list={key === "company" || key === "department" ? `${key}-list` : undefined}
              onChange={(e) => { setForm({ ...form, [key]: e.target.value }); setDuplicate(null); }}
            />
          </div>
        ))}
        {(["company", "department"] as const).map((k) => <datalist key={k} id={`${k}-list`}>{options[k].map((v) => <option key={v} value={v} />)}</datalist>)}
        <label className="mb-3 flex min-h-9 items-center gap-2 rounded-lg bg-canvas px-2.5 text-sm font-medium">
          <input type="checkbox" className="size-4 accent-brand" checked={checkin} onChange={(e) => setCheckin(e.target.checked)} />
          Check-in luôn cho khách này
        </label>
        {error && <p role="alert" className="mb-3 rounded-lg bg-brand/10 px-3 py-2 text-sm font-medium text-brand-dark">{error}</p>}
        {duplicate ? (
          <div role="alert" className="rounded-lg bg-cream p-3 text-sm">
            <p>
              Danh sách đã có <strong>{duplicate.name}</strong> ({[duplicate.code, duplicate.company, duplicate.department].filter(Boolean).join(", ")}),{" "}
              {duplicate.checkedIn ? "đã check-in" : "chưa check-in"}. Nếu là cùng một người, hãy check-in ở mục Check-in.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className="btn-red" disabled={busy} onClick={() => save(true)}>Người khác, vẫn thêm</button>
              <button type="button" className="btn-line" onClick={() => setDuplicate(null)}>Không thêm</button>
            </div>
          </div>
        ) : (
          <button className="btn-red w-full" disabled={busy}>{busy ? "Đang lưu..." : "Thêm khách"}</button>
        )}
      </form>
    </div>
  );
}
