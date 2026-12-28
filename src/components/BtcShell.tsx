"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { send } from "@/lib/api";
import type { CheckinResult, Guest } from "@/lib/types";

type Ctx = { guests: Guest[]; loading: boolean; put: (g: Guest) => void; reload: () => Promise<void>; cancel: (g: Guest) => Promise<CheckinResult | null> };
const GuestContext = createContext<Ctx | null>(null);
export const useGuests = () => useContext(GuestContext)!;

const TABS = [
  ["/btc", "Check-in"],
  ["/btc/danh-sach", "Danh sách"],
  ["/btc/them-khach", "Thêm khách"],
];

export function BtcShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [guests, setGuests] = useState<Guest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const edits = useRef(0);

  const reload = useCallback(async () => {
    const before = edits.current;
    try {
      const list = await send<Guest[]>("/api/guests");
      // Nếu vừa có thao tác trong lúc tải thì bỏ bản này, lượt sau sẽ mới hơn
      if (before === edits.current) setGuests(list);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  const put = useCallback((g: Guest) => {
    edits.current++;
    setGuests((list) => (list.some((x) => x.id === g.id) ? list.map((x) => (x.id === g.id ? g : x)) : [...list, g]));
  }, []);

  /** Hỏi lại rồi hủy check-in. Trả về null nếu người dùng đổi ý. */
  const cancel = useCallback(
    async (g: Guest): Promise<CheckinResult | null> => {
      if (!confirm(`Hủy check-in của ${g.name}?`)) return null;
      try {
        const r = await send<CheckinResult>("/api/checkin", { id: g.id, checked: false });
        if (r.status !== "invalid") put(r.guest);
        return r;
      } catch (e) {
        return { status: "invalid", message: `Chưa hủy được. ${(e as Error).message}` };
      }
    },
    [put],
  );

  useEffect(() => {
    reload();
    const t = setInterval(() => document.visibilityState === "visible" && reload(), 5000);
    return () => clearInterval(t);
  }, [reload]);

  const checked = guests.filter((g) => g.checkedIn).length;
  const pct = guests.length ? Math.round((checked / guests.length) * 100) : 0;

  return (
    <GuestContext.Provider value={{ guests, loading, put, reload, cancel }}>
      <div className="btc-ui flex min-h-dvh flex-col bg-canvas text-navy">
        <header className="sticky top-0 z-20 bg-navy-deep text-white shadow-[0_8px_24px_-18px_rgb(0_0_0_/_0.7)]">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-2 gap-y-1.5 px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/sotrans-cinema.jpg" alt="" width={32} height={32} className="size-8 rounded-lg object-cover ring-1 ring-gold/40" />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight">YEP 2026</p>
                <p className="truncate text-[11px] text-white/70">Ban tổ chức</p>
              </div>
            </div>
            <div className="ml-auto flex items-center gap-2 sm:order-3" title={`Đã check-in ${checked}/${guests.length} (${pct}%)`}>
              <p className="text-sm font-semibold tabular-nums text-gold">{checked}/{guests.length} · {pct}%</p>
              <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-white/15 sm:block" aria-hidden>
                <div className="h-full rounded-full bg-gold" style={{ width: `${pct}%` }} />
              </div>
            </div>
            <button
              onClick={async () => { await send("/api/logout", {}); location.href = "/login"; }}
              className="rounded-lg border border-white/20 px-2 py-1 text-xs font-medium text-white/90 hover:bg-white/10 sm:order-4"
            >
              Đăng xuất
            </button>
            <nav className="flex w-full gap-0.5 rounded-xl bg-white/10 p-0.5 sm:order-2 sm:ml-2 sm:w-auto">
              {TABS.map(([href, label]) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={pathname === href ? "page" : undefined}
                  className={`flex-1 rounded-lg px-2.5 py-1.5 text-center text-xs font-medium whitespace-nowrap sm:flex-none ${pathname === href ? "bg-gold text-navy" : "text-white/80 hover:bg-white/10 hover:text-white"}`}
                >
                  {label}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        {error && <p role="alert" className="bg-brand px-3 py-1.5 text-center text-sm font-medium text-white">{error}</p>}
        <main className="mx-auto w-full max-w-5xl flex-1 p-3">{children}</main>
      </div>
    </GuestContext.Provider>
  );
}
