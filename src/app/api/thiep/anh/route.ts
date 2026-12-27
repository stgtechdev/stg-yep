import { guestByToken } from "@/lib/guests";
import { rateLimit, route, UserError } from "@/lib/http";
import { renderInvite } from "@/lib/invite";
import { plain } from "@/lib/text";

export const GET = route(async (req) => {
  rateLimit(req, "anh", 600);
  const params = new URL(req.url).searchParams;
  const guest = await guestByToken(params.get("ma") ?? "");
  if (!guest) throw new UserError("Không tìm thấy thiệp mời.", 404);
  const file = `Thiep-moi-YEP-2026-${plain(guest.name).replace(/[^a-z0-9]+/g, "-")}.jpg`;
  return new Response(new Uint8Array(await renderInvite(guest)), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Disposition": `${params.has("tai") ? "attachment" : "inline"}; filename="${file}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
});
