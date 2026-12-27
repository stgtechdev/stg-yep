import { InviteForm } from "@/components/InviteForm";

export default function Home() {
  return (
    <main className="min-h-dvh bg-cream px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-md overflow-hidden rounded-b-2xl shadow-xl shadow-navy/25">
        <div className="ticket-edge" />
        <div className="bg-navy text-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/sotrans-cinema.jpg" alt="Sotrans Cinema, Year-End Party 2026" width={1270} height={805} className="w-full [mask-image:linear-gradient(to_bottom,black_92%,transparent)]" />
          <p className="px-6 pb-6 text-center font-medium">
            17:00, ngày 14.01.2027
            <br />
            Riverside Palace, 360D Bến Vân Đồn, TP.HCM
          </p>
          <div className="border-t-4 border-dotted border-cream" />
          <InviteForm />
        </div>
      </div>
    </main>
  );
}
