import { NextResponse } from "next/server";
import { findForInvite } from "@/lib/guests";
import { rateLimit, readJson, route, UserError } from "@/lib/http";
import { clean } from "@/lib/text";

export const POST = route(async (req) => {
  rateLimit(req, "thiep", 300);
  const q = clean((await readJson(req)).q).slice(0, 100);
  if (!q) throw new UserError("Vui lòng nhập mã nhân viên hoặc họ tên.");
  const guests = await findForInvite(q);
  return NextResponse.json(guests.map((g) => ({ token: g.token, name: g.name, company: g.company, department: g.department })));
});
