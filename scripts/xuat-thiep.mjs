// npm run xuat -- "data/danh-sach-sep.xlsx"   xuất thiệp cho những người trong file
// npm run xuat                                xuất thiệp cho tất cả
// Ảnh nằm trong data/thiep/<tên file danh sách, hoặc "tat-ca">/<công ty>. Xuất lại bao nhiêu lần thì QR vẫn như cũ.
import fs from "node:fs";
import path from "node:path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import jsQR from "jsqr";
import XLSX from "xlsx";
import { renderInvite } from "../src/lib/invite-core.mjs";
import { buildToken } from "../src/lib/token-core.mjs";
import { fail, listAll, loadEnv, need, ROOT } from "./lib.mjs";
import { clean, matchGuests, plain, readGuests } from "./guests.mjs";

loadEnv();
const file = process.argv.slice(2).find((a) => !a.startsWith("--"));
const tableId = need("NOCODB_TABLE_ID");
const secret = need("QR_SECRET");
if (secret.length < 32) fail("QR_SECRET phải có ít nhất 32 ký tự.");

const wanted = file && readGuests(file);
const all = (await listAll(tableId)).filter((r) => clean(r.Name));
let list = all.map((r) => ({ r }));
if (wanted) {
  const matched = matchGuests(wanted, all);
  const missing = wanted.filter((g) => !matched.has(g));
  if (missing.length)
    fail(`${missing.length} người chưa có trong NocoDB, hãy import danh sách trước:\n  ${missing.map((g) => `${g.Code} ${g.Name}`).join("\n  ")}`);
  list = wanted.map((g) => ({ g, r: matched.get(g) }));
}

/** Đọc lại QR từ chính ảnh vừa xuất để chắc chắn quét được */
async function readQr(jpg) {
  const img = await loadImage(jpg);
  const ctx = createCanvas(360, 360).getContext("2d");
  ctx.drawImage(img, 987, 1918, 360, 360, 0, 0, 360, 360);
  const d = ctx.getImageData(0, 0, 360, 360);
  return jsQR(new Uint8ClampedArray(d.data), 360, 360)?.data;
}

const slug = (s) => plain(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const sub = file ? slug(path.basename(file, path.extname(file))) || "danh-sach" : "tat-ca";
const out = path.join(ROOT, "data", "thiep", sub);
const table = [];
for (const [i, { g, r }] of list.entries()) {
  const name = clean(r.Name);
  const company = clean(r.Company);
  const token = buildToken(secret, r.Id, r.CreatedAt);
  const jpg = await renderInvite({ name, company, token });
  if ((await readQr(jpg)) !== token) fail(`Không đọc lại được QR trên thiệp của ${name}. Đã dừng.`);
  const rel = path.join(slug(company) || "khac", `${slug(r.Code) || `id${r.Id}`}-${slug(name)}.jpg`);
  fs.mkdirSync(path.dirname(path.join(out, rel)), { recursive: true });
  fs.writeFileSync(path.join(out, rel), jpg);
  table.push({ "Mã NV": clean(r.Code), "Họ và tên": name, "Công ty": company, "Bộ phận": clean(r.Department), "Chức danh": g?.Title ?? "", Email: g?.Email ?? "", "File thiệp": rel });
  process.stdout.write(`\r  ${i + 1}/${list.length}`);
}
const wb = XLSX.utils.book_new();
const ws = XLSX.utils.json_to_sheet(table);
ws["!cols"] = [12, 28, 22, 34, 32, 36, 60].map((wch) => ({ wch }));
XLSX.utils.book_append_sheet(wb, ws, "Danh sách gửi");
fs.writeFileSync(path.join(out, "danh-sach-gui.xlsx"), XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
console.log(`\n✔ Đã xuất ${list.length} thiệp vào data/thiep/${sub}, mọi QR đều quét lại đúng. Danh sách kèm email: danh-sach-gui.xlsx trong cùng thư mục.`);
