// npm run import -- "data/file.xlsx"            thêm người mới, cập nhật người đã có (giữ check-in và mã QR)
// npm run import -- "data/file.xlsx" --replace  xóa hết danh sách cũ rồi nhập lại (mã QR cũ sẽ hỏng)
import fs from "node:fs";
import XLSX from "xlsx";
import { api, fail, listAll, loadEnv, need } from "./lib.mjs";

loadEnv();
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const replace = args.includes("--replace");
if (!file) fail('Thiếu tên file. Ví dụ: npm run import -- "data/danh-sach.xlsx"');
if (!fs.existsSync(file)) fail(`Không thấy file ${file}`);
const tableId = process.env.NOCODB_TABLE_ID || fail("Chưa có NOCODB_TABLE_ID. Chạy npm run setup trước.");
need("NOCODB_API_TOKEN");

const clean = (v) => String(v ?? "").normalize("NFC").replace(/[\s\u00a0]+/g, " ").trim();
const plain = (v) => clean(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
const HEADERS = {
  STT: ["stt", "so thu tu", "no", "no."],
  Code: ["code", "ma", "ma nv", "manv", "ma nhan vien", "msnv", "ma so nhan vien", "ma so"],
  Name: ["name", "ten", "ho ten", "ho va ten", "ten nhan vien", "ho ten nhan vien", "ho va ten nhan vien", "full name"],
  Company: ["company", "cong ty", "ten cong ty", "don vi"],
  Department: ["department", "bo phan", "phong ban", "phong", "phong/ban", "bo phan/phong ban", "phong ban/bo phan"],
};
const fieldOf = (h) => Object.keys(HEADERS).find((k) => HEADERS[k].includes(plain(h)));

const buf = fs.readFileSync(file);
const wb = /\.csv$/i.test(file)
  ? XLSX.read(buf.toString("utf8").replace(/^\ufeff/, ""), { type: "string", raw: true })
  : XLSX.read(buf, { type: "buffer" });
const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: "" });

const headerAt = rows.slice(0, 20).findIndex((r) => {
  const f = r.map(fieldOf);
  return f.includes("Name") && f.includes("Company");
});
if (headerAt < 0) fail("Không tìm thấy dòng tiêu đề có cột Họ tên và Công ty trong sheet đầu tiên.");
const cols = rows[headerAt].map(fieldOf);

const guests = [];
const bad = [];
rows.slice(headerAt + 1).forEach((r, i) => {
  if (!r.some((v) => clean(v))) return;
  const g = {};
  cols.forEach((c, j) => c && g[c] === undefined && (g[c] = clean(r[j])));
  if (!g.Name || !g.Company) return bad.push(headerAt + i + 2);
  g.STT = parseInt(g.STT, 10) || null;
  g.Code ||= "";
  g.Department ||= "";
  guests.push(g);
});
if (bad.length) console.warn(`⚠ Bỏ qua ${bad.length} dòng thiếu họ tên hoặc công ty: dòng ${bad.slice(0, 20).join(", ")}`);
if (!guests.length) fail("File không có khách nào hợp lệ.");

// Mã phải có chữ số mới tính là mã nhân viên ("Khách mời" không phải mã riêng của ai)
const realCode = (c) => /\d/.test(c || "");
const keyOf = (g) => (realCode(g.Code) ? `c:${plain(g.Code)}` : `n:${plain(g.Name)}|${plain(g.Company)}`);

const seen = new Map();
for (const g of guests) {
  if (seen.has(keyOf(g))) console.warn(`⚠ Trùng trong file, chỉ lấy dòng đầu: ${g.Name} (${g.Code || "không mã"})`);
  else seen.set(keyOf(g), g);
}

const send = async (method, list) => {
  for (let i = 0; i < list.length; i += 50) {
    await api(`/api/v2/tables/${tableId}/records`, { method, body: list.slice(i, i + 50) });
    process.stdout.write(`\r  ${Math.min(i + 50, list.length)}/${list.length}`);
  }
  if (list.length) process.stdout.write("\n");
};

let current = await listAll(tableId);
if (replace && current.length) {
  const checked = current.filter((r) => r.Checkin).length;
  if (checked && !args.includes("--force"))
    fail(`Có ${checked} khách đã check-in. Nếu chắc chắn muốn xóa hết, thêm --force.`);
  console.log(`Xóa ${current.length} khách cũ...`);
  await send("DELETE", current.map((r) => ({ Id: r.Id })));
  current = [];
}

const existing = new Map(current.map((r) => [keyOf(r), r]));
let nextStt = Math.max(0, ...current.map((r) => r.STT || 0), ...guests.map((g) => g.STT || 0));
const create = [];
const update = [];
for (const [key, g] of seen) {
  const old = existing.get(key);
  if (!old) create.push({ ...g, STT: g.STT ?? ++nextStt, Source: "Danh sách", Checkin: false });
  else {
    const row = { Id: old.Id, Name: g.Name, Company: g.Company, Code: g.Code, Department: g.Department || old.Department || "" };
    if (["Name", "Company", "Code", "Department"].some((k) => clean(row[k]) !== clean(old[k]))) update.push(row);
  }
}
console.log(`Thêm mới ${create.length}, cập nhật ${update.length}, không đổi ${seen.size - create.length - update.length}.`);
await send("POST", create);
await send("PATCH", update);
console.log(`✔ Xong. Table hiện có ${(await listAll(tableId)).length} khách.`);
