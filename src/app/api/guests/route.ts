import { NextResponse } from "next/server";
import { addWalkIn, getGuests } from "@/lib/guests";
import { readJson, route, UserError } from "@/lib/http";
import { clean } from "@/lib/text";

export const GET = route(async () => NextResponse.json(await getGuests(), { headers: { "Cache-Control": "no-store" } }), { btc: true });

export const POST = route(
  async (req) => {
    const b = await readJson(req);
    const text = (v: unknown) => clean(v).slice(0, 150);
    const input = {
      code: text(b.code), name: text(b.name), company: text(b.company), department: text(b.department),
      checkin: b.checkin === true, confirmDuplicate: b.confirmDuplicate === true,
    };
    if (!input.name) throw new UserError("Vui lòng nhập họ tên.");
    if (!input.company) throw new UserError("Vui lòng nhập công ty.");
    return NextResponse.json(await addWalkIn(input));
  },
  { btc: true },
);
