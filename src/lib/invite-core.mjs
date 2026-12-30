// Vẽ thiệp. Dùng chung cho web và lệnh "npm run xuat" nên viết bằng JavaScript thuần.
import path from "node:path";
import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";
import QRCode from "qrcode";

const DIR = path.join(process.cwd(), "assets", "invite");
// Tọa độ đo trên mẫu thiệp gốc 1472 x 2560
const CENTER = 729;
const NAME = { baseline: 1564, size: 82, max: 1030 };
const COMPANY = { baseline: 1643, size: 45, max: 780 };
const QR = { x: 1167, y: 2098, size: 260 };

/** @type {Promise<{ bg: import("@napi-rs/canvas").Image; star: import("@napi-rs/canvas").Image }> | null} */
let assets = null;
function load() {
  assets ??= (async () => {
    GlobalFonts.registerFromPath(path.join(DIR, "BVP-ExtraBold.ttf"), "InviteExtraBold");
    const [bg, star] = await Promise.all([loadImage(path.join(DIR, "thiep-nen.jpg")), loadImage(path.join(DIR, "sao.png"))]);
    return { bg, star };
  })().catch((e) => {
    assets = null;
    throw e;
  });
  return assets;
}

function gold(ctx, width) {
  const g = ctx.createLinearGradient(CENTER - width / 2, 0, CENTER + width / 2, 0);
  g.addColorStop(0, "#E6B74E");
  g.addColorStop(0.35, "#FFEE93");
  g.addColorStop(0.75, "#FBE38A");
  g.addColorStop(1, "#E8BC55");
  return g;
}

function fit(ctx, text, font, size, max) {
  ctx.font = `${size}px ${font}`;
  const w = ctx.measureText(text).width;
  return w > max ? (size * max) / w : size;
}

function line(ctx, text, font, size, baseline) {
  ctx.font = `${size}px ${font}`;
  const w = ctx.measureText(text).width;
  ctx.fillStyle = gold(ctx, w);
  ctx.fillText(text, CENTER, baseline);
  return w;
}

/** Chia tên dài thành hai dòng cân nhau nhất */
function split(ctx, text) {
  const words = text.split(" ");
  let best = [text, ""];
  let bestWidth = Infinity;
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const w = Math.max(...pair.map((p) => ctx.measureText(p).width));
    if (w < bestWidth) [best, bestWidth] = [pair, w];
  }
  return best;
}

/**
 * @param {{ name: string; company: string; token: string }} g
 * @returns {Promise<Buffer>}
 */
export async function renderInvite(g) {
  const { bg, star } = await load();
  const canvas = createCanvas(bg.width, bg.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bg, 0, 0);
  ctx.textAlign = "center";

  const name = g.name.toLocaleUpperCase("vi");
  const size = fit(ctx, name, "InviteExtraBold", NAME.size, NAME.max);
  if (size >= 58 || !name.includes(" ")) {
    line(ctx, name, "InviteExtraBold", size, NAME.baseline);
  } else {
    ctx.font = "54px InviteExtraBold";
    const pair = split(ctx, name);
    const s = Math.min(...pair.map((p) => fit(ctx, p, "InviteExtraBold", 54, NAME.max)));
    line(ctx, pair[0], "InviteExtraBold", s, NAME.baseline - 40);
    line(ctx, pair[1], "InviteExtraBold", s, NAME.baseline + 24);
  }

  const cSize = fit(ctx, g.company, "InviteExtraBold", COMPANY.size, COMPANY.max);
  const cWidth = line(ctx, g.company, "InviteExtraBold", cSize, COMPANY.baseline);
  for (const x of [CENTER - cWidth / 2 - 36, CENTER + cWidth / 2 + 36])
    ctx.drawImage(star, x - 23, COMPANY.baseline - 73);

  const { modules } = QRCode.create(g.token, { errorCorrectionLevel: "Q" });
  const cell = Math.floor(QR.size / modules.size);
  const start = (cell * modules.size) / 2;
  ctx.fillStyle = "#000";
  for (let r = 0; r < modules.size; r++)
    for (let c = 0; c < modules.size; c++)
      if (modules.get(r, c)) ctx.fillRect(QR.x - start + c * cell, QR.y - start + r * cell, cell, cell);

  return canvas.encode("jpeg", 92);
}
