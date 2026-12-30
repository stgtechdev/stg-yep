import { isBtc } from "@/lib/auth";
import { guardImage, recordDownload } from "@/lib/guard";
import { getGuests, guestByToken } from "@/lib/guests";
import { route, UserError } from "@/lib/http";
import { renderInvite } from "@/lib/invite";
import { plain } from "@/lib/text";
import type { Guest } from "@/lib/types";

export const GET = route(async (req) => {
  const params = new URL(req.url).searchParams;
  const ma = params.get("ma") ?? "";
  const mode = params.has("kiemtra") ? "check" : params.has("tai") ? "download" : "view";

  let guest: Guest | null | undefined;
  if (!ma.includes(".") && (await isBtc())) guest = await guestByToken(ma);
  else {
    const { c, id, matches } = await guardImage(req, ma);
    recordDownload(c, id, mode);
    guest = (await getGuests()).find((g) => g.id === id);
    if (guest && !matches(guest.token)) guest = null;
  }
  if (!guest) throw new UserError("Không tìm thấy thiệp mời.", 404);
  if (mode === "check") return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });

  const file = `Thiep-moi-YEP-2026-${plain(guest.name).replace(/[^a-z0-9]+/g, "-")}.jpg`;
  return new Response(new Uint8Array(await renderInvite(guest)), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Disposition": `${mode === "download" ? "attachment" : "inline"}; filename="${file}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
});
