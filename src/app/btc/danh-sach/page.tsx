"use client";

import { useMemo, useState } from "react";
import { useGuests } from "@/components/BtcShell";
import { matchGuest } from "@/lib/text";
import type { Guest } from "@/lib/types";

const FILTERS: [string, (g: Guest) => boolean][] = [
  ["Tất cả", () => true],
  ["Đã đến", (g) => g.checkedIn],
  ["Chưa đến", (g) => !g.checkedIn],
  ["Phát sinh", (g) => g.walkIn],
];

// "DD/MM/YYYY - HH:MM:SS" -> "YYYYMMDDHH:MM:SS" để so sánh
const timeKey = (t: string) => t.replace(/^(\d+)\/(\d+)\/(\d+) - /, "$3$2$1");

export default function ListPage() {
  const { guests, loading, cancel } = useGuests();
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState(0);
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const list = guests.filter((g) => FILTERS[tab][1](g) && matchGuest(g, query));
    return tab === 1
      ? list.sort((a, b) => timeKey(b.checkinTime).localeCompare(timeKey(a.checkinTime)))
      : list.sort((a, b) => (a.stt ?? Infinity) - (b.stt ?? Infinity));
  }, [guests, tab, query]);

  async function onCancel(g: Guest) {
    setBusy(g.id);
    setError("");
    const r = await cancel(g);
    if (r?.status === "invalid") setError(r.message);
    setBusy(null);
  }

  async function exportExcel() {
    const XLSX = await import("xlsx");
    const ws = XLSX.utils.json_to_sheet(
      rows.map((g) => ({
        STT: g.stt, "Mã NV": g.code, "Họ tên": g.name, "Công ty": g.company, "Bộ phận": g.department,
        "Trạng thái": g.checkedIn ? "Đã check-in" : "Chưa check-in", "Giờ check-in": g.checkinTime,
        "Cách check-in": g.checkinMethod, "Giờ hủy": g.cancelTime, "Loại khách": g.walkIn ? "Phát sinh" : "Danh sách",
      })),
    );
    ws["!cols"] = [6, 14, 30, 24, 30, 16, 22, 14, 22, 12].map((wch) => ({ wch }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Khách mời");
    XLSX.writeFile(wb, `YEP2026-khach-moi-${new Date().toLocaleDateString("sv")}.xlsx`);
  }

  return (
    <section className="panel flex min-h-0 flex-col overflow-x-hidden p-3 sm:p-4">
      <div className="mb-3">
        <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">Danh sách</p>
        <h1 className="text-lg font-bold">Khách mời</h1>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map(([label, fn], i) => (
          <button
            key={label} aria-pressed={tab === i} onClick={() => setTab(i)}
            className={`min-h-9 rounded-lg px-3 text-sm font-medium ${tab === i ? "bg-navy text-white" : "bg-canvas text-navy hover:bg-cream"}`}
          >
            {label} <span className="tabular-nums">({guests.filter(fn).length})</span>
          </button>
        ))}
        <button className="btn-line min-h-9 px-3 text-sm sm:ml-auto" onClick={exportExcel} disabled={!rows.length}>Xuất Excel</button>
      </div>
      <input
        type="search" aria-label="Tìm trong danh sách" className="field my-3 h-10 bg-canvas text-sm" placeholder="Tên, mã nhân viên, STT hoặc công ty"
        value={query} onChange={(e) => setQuery(e.target.value)}
      />
      {error && <p role="alert" className="mb-3 rounded-xl bg-brand/10 px-3 py-2 text-sm font-medium text-brand-dark">{error}</p>}
      {rows.length ? (
        <ul className="divide-y divide-navy/8 overflow-x-hidden rounded-xl border border-navy/10 bg-white text-sm">
          {rows.map((g) => (
            <li key={g.id} className="flex items-start gap-2 px-3 py-2 hover:bg-canvas/80">
              <span className="mt-0.5 w-7 shrink-0 tabular-nums text-xs text-slate-500">{g.stt ?? "-"}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-snug break-words">
                  {g.name}
                  {g.walkIn && <span className="ml-1.5 rounded-full bg-gold/50 px-1.5 py-0.5 text-[10px] font-medium text-navy">Phát sinh</span>}
                </p>
                <p className="truncate text-xs text-slate-600">{[g.code, g.company, g.department].filter(Boolean).join(" · ") || "-"}</p>
                <p className="text-xs tabular-nums">
                  {g.checkedIn
                    ? <span className="font-medium text-emerald-800">{g.checkinTime || "Đã đến"}</span>
                    : <span className="text-slate-500">Chưa đến</span>}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <a className="text-xs font-medium text-navy underline decoration-gold underline-offset-4" href={`/api/thiep/anh?ma=${g.token}`} target="_blank" rel="noreferrer">Thiệp</a>
                {g.checkedIn && (
                  <button className="rounded-lg border border-navy/15 bg-white px-2 py-1 text-xs font-medium text-navy hover:bg-cream disabled:opacity-60" disabled={busy === g.id} onClick={() => onCancel(g)}>
                    {busy === g.id ? "Đang hủy" : "Hủy"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-10 text-center text-slate-600">{loading ? "Đang tải danh sách..." : "Không có khách nào."}</p>
      )}
    </section>
  );
}
