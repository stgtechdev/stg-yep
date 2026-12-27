"use client";

import { useCallback, useMemo, useState } from "react";
import { useGuests } from "@/components/BtcShell";
import { ResultPanel, type Shown } from "@/components/ResultPanel";
import { Scanner } from "@/components/Scanner";
import { send } from "@/lib/api";
import { beep } from "@/lib/beep";
import { matchGuest, QR_PATTERN } from "@/lib/text";
import type { CheckinResult, Guest } from "@/lib/types";

export default function CheckinPage() {
  const { guests, loading, put, cancel } = useGuests();
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState<Shown | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const run = useCallback(
    async (body: { token: string } | { id: number; checked: boolean }) => {
      try {
        const r = await send<CheckinResult>("/api/checkin", body);
        if (r.status !== "invalid") put(r.guest);
        setShown({ ...r, at: Date.now() });
        beep(r.status === "ok" ? "ok" : r.status === "cancelled" ? "none" : "bad");
      } catch (e) {
        setShown({ status: "invalid", message: (e as Error).message, at: Date.now() });
        beep("bad");
      }
    },
    [put],
  );

  const onScan = useCallback((token: string) => run({ token }), [run]);

  async function toggle(g: Guest) {
    setBusy(g.id);
    if (g.checkedIn) {
      const r = await cancel(g);
      if (r) setShown({ ...r, at: Date.now() });
    } else await run({ id: g.id, checked: true });
    setBusy(null);
  }

  // Súng quét gõ thẳng mã vào ô tìm kiếm
  function onQuery(value: string) {
    if (QR_PATTERN.test(value.trim())) {
      setQuery("");
      run({ token: value.trim() });
    } else setQuery(value);
  }

  const matches = useMemo(() => guests.filter((g) => matchGuest(g, query)), [guests, query]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="space-y-4">
        <ResultPanel shown={shown} busy={busy !== null} onClose={() => setShown(null)} onCancel={toggle} />
        <Scanner onScan={onScan} />
      </div>

      <section className="panel flex min-h-0 flex-col p-4 sm:p-5 lg:h-[calc(100dvh-7.5rem)]">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">Thủ công</p>
            <label htmlFor="search" className="text-lg font-bold">Tìm khách để check-in giúp</label>
          </div>
        </div>
        <input
          id="search" type="search" className="field bg-canvas" value={query} autoComplete="off"
          placeholder="Tên, mã nhân viên, STT hoặc công ty" onChange={(e) => onQuery(e.target.value)}
        />
        <p className="py-3 text-sm text-slate-600">
          {loading ? "Đang tải danh sách..." : `${matches.length} khách${matches.length > 60 ? ", đang hiện 60 người đầu. Gõ thêm để lọc." : ""}`}
        </p>
        <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          {matches.slice(0, 60).map((g) => (
            <li key={g.id} className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${g.checkedIn ? "border-emerald-200 bg-emerald-50/70" : "border-navy/8 bg-canvas/60 hover:border-navy/20"}`}>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{g.name}</p>
                <p className="text-sm text-slate-600">{[g.code, g.company, g.department].filter(Boolean).join(", ")}</p>
                {g.checkedIn && <p className="text-sm font-medium text-emerald-800">Đã đến lúc {g.checkinTime.split(" - ")[1] || "-"}</p>}
              </div>
              <button className={`${g.checkedIn ? "btn-line" : "btn-red"} shrink-0`} disabled={busy === g.id} onClick={() => toggle(g)}>
                {busy === g.id ? "Đang lưu" : g.checkedIn ? "Hủy check-in" : "Check-in"}
              </button>
            </li>
          ))}
          {!loading && !matches.length && (
            <li className="rounded-xl bg-canvas px-4 py-10 text-center text-slate-600">Không có khách nào khớp. Nếu là khách phát sinh, vào mục Thêm khách.</li>
          )}
        </ul>
      </section>
    </div>
  );
}
