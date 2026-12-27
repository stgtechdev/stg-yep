import { redirect } from "next/navigation";
import { BtcShell } from "@/components/BtcShell";
import { isBtc } from "@/lib/auth";

export default async function BtcLayout({ children }: { children: React.ReactNode }) {
  if (!(await isBtc())) redirect("/login");
  return <BtcShell>{children}</BtcShell>;
}
