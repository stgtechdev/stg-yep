import type { CheckinResult, Guest } from "@/lib/types";

export type Shown = CheckinResult & { at: number };

const STYLE = {
  ok: ["bg-emerald-700 text-white", "Check-in thành công"],
  already: ["bg-amber-300 text-navy", "Khách này đã check-in trước đó"],
  cancelled: ["bg-slate-600 text-white", "Đã hủy check-in"],
  invalid: ["bg-brand text-white", "Không check-in được"],
} as const;

export function ResultPanel({ shown, busy, onClose, onCancel }: {
  shown: Shown | null;
  busy: boolean;
  onClose: () => void;
  onCancel: (g: Guest) => void;
}) {
  if (!shown)
    return (
      <div className="panel grid min-h-12 place-items-center border-dashed p-3 text-center text-sm text-slate-600">
        Kết quả check-in sẽ hiện ở đây.
      </div>
    );
  const [color, title] = STYLE[shown.status];
  return (
    <div key={shown.at} role="status" className={`relative min-h-12 overflow-hidden rounded-xl p-3 pr-16 shadow-lg ${color}`}>
      <p className="text-[11px] font-semibold tracking-[0.14em] uppercase opacity-80">{title}</p>
      {shown.status === "invalid" ? (
        <p className="mt-0.5 text-base font-bold">{shown.message}</p>
      ) : (
        <>
          <p className="mt-0.5 text-lg leading-tight font-bold sm:text-xl">{shown.guest.name}</p>
          <p className="mt-0.5 text-sm">{[shown.guest.code, shown.guest.company, shown.guest.department].filter(Boolean).join(", ")}</p>
          {shown.guest.checkedIn && <p className="mt-0.5 text-sm tabular-nums">Lúc {shown.guest.checkinTime}</p>}
          {shown.guest.checkedIn && (
            <button className="btn-line mt-2" disabled={busy} onClick={() => onCancel(shown.guest)}>Hủy check-in</button>
          )}
        </>
      )}
      <button onClick={onClose} className="absolute top-2 right-2 min-h-8 px-1.5 text-xs font-medium underline underline-offset-4">Đóng</button>
    </div>
  );
}
