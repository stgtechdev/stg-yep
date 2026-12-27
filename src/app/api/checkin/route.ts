import { NextResponse } from "next/server";
import { setCheckin } from "@/lib/guests";
import { readJson, route, UserError } from "@/lib/http";

export const POST = route(
  async (req) => {
    const { token, id, checked } = await readJson(req);
    if (typeof token === "string") return NextResponse.json(await setCheckin({ token: token.trim() }, true));
    if (Number.isInteger(id) && (id as number) > 0 && typeof checked === "boolean")
      return NextResponse.json(await setCheckin({ id: id as number }, checked));
    throw new UserError("Dữ liệu gửi lên không hợp lệ.");
  },
  { btc: true },
);
