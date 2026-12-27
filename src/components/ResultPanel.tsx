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
      <div className="panel grid min-h-36 place-items-center border-dashed p-5 text-center text-slate-600">
        Kết quả check-in sẽ hiện ở đây.
      </div>
    );
  const [color, title] = STYLE[shown.status];
  return (
    <div key={shown.at} role="status" className={`relative min-h-36 overflow-hidden rounded-2xl p-5 pr-20 shadow-lg ${color}`}>
      <p className="text-xs font-semibold tracking-[0.16em] uppercase opacity-80">{title}</p>
      {shown.status === "invalid" ? (
        <p className="mt-1 text-xl font-bold">{shown.message}</p>
      ) : (
        <>
          <p className="mt-1 text-2xl leading-tight font-bold sm:text-3xl">{shown.guest.name}</p>
          <p className="mt-1">{[shown.guest.code, shown.guest.company, shown.guest.department].filter(Boolean).join(", ")}</p>
          {shown.guest.checkedIn && <p className="mt-1 tabular-nums">Lúc {shown.guest.checkinTime}</p>}
          {shown.guest.checkedIn && (
            <button className="btn-line mt-3" disabled={busy} onClick={() => onCancel(shown.guest)}>Hủy check-in</button>
          )}
        </>
      )}
      <button onClick={onClose} className="absolute top-3 right-3 min-h-11 px-2 text-sm font-medium underline underline-offset-4">Đóng</button>
    </div>
  );
}
