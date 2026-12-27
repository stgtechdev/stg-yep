import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { isBtc } from "@/lib/auth";

export default async function LoginPage() {
  if (await isBtc()) redirect("/btc");
  return (
    <main className="relative min-h-dvh overflow-hidden bg-navy-deep text-white">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_12%,rgb(243_207_107_/_0.22),transparent_36%),radial-gradient(circle_at_88%_86%,rgb(194_56_59_/_0.28),transparent_34%)]"
      />
      <div className="relative mx-auto grid min-h-dvh max-w-6xl items-center gap-6 px-4 py-8 sm:gap-8 sm:py-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:px-8">
        <section className="text-center lg:text-left">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/sotrans-cinema.jpg"
            alt="Sotrans Cinema, Year-End Party 2026"
            width={1270}
            height={805}
            className="mx-auto w-full max-w-sm rounded-2xl shadow-2xl shadow-black/40 sm:max-w-md lg:mx-0 lg:max-w-lg"
          />
          <p className="mt-4 text-xs font-semibold tracking-[0.28em] text-gold uppercase sm:mt-6">Khu vực nội bộ</p>
          <p className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Ban tổ chức</p>
          <p className="mt-3 text-sm text-white/75 sm:text-base">
            17:00, ngày 14.01.2027
            <br />
            Riverside Palace, 360D Bến Vân Đồn, TP.HCM
          </p>
        </section>
        <LoginForm />
      </div>
    </main>
  );
}
