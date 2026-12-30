import { NextResponse } from "next/server";
import { isBtc } from "@/lib/auth";
import { guardLookup, makeTicket, recordLookup } from "@/lib/guard";
import { findForInvite } from "@/lib/guests";
import { readJson, route, UserError } from "@/lib/http";
import { clean } from "@/lib/text";

export const POST = route(async (req) => {
  // Ban tổ chức đã đăng nhập không bị giới hạn
  const c = (await isBtc()) ? null : await guardLookup(req);
  const raw = (await readJson(req)).q;
  const q = typeof raw === "string" ? clean(raw).slice(0, 100) : "";
  if (!q) throw new UserError("Vui lòng nhập mã nhân viên hoặc họ tên.");
  const guests = await findForInvite(q);
  if (c) recordLookup(c, q, guests.map((g) => g.id));
  return NextResponse.json(
    guests.map((g) => ({ token: c ? makeTicket(c, g) : g.token, name: g.name, company: g.company, department: g.department })),
    { headers: { "Cache-Control": "no-store" } },
  );
});
