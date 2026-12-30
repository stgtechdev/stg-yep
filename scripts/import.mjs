// npm run import -- "data/file.xlsx" --xem-truoc  chỉ in ra sẽ thêm/sửa gì, không ghi
// npm run import -- "data/file.xlsx"              thêm người mới, cập nhật người đã có (giữ check-in và mã QR)
// npm run import -- "data/file.xlsx" --replace    xóa danh sách tạm rồi nhập lại. Chỉ dùng được một lần, trước khi phát thiệp
import fs from "node:fs";
import path from "node:path";
import { api, fail, listAll, loadEnv, need, ROOT } from "./lib.mjs";
import { clean, codeKey, matchGuests, plain, readGuests } from "./guests.mjs";

loadEnv();
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const replace = args.includes("--replace");
const preview = args.includes("--xem-truoc");
if (!file) fail('Thiếu tên file. Ví dụ: npm run import -- "data/danh-sach.xlsx"');
const tableId = process.env.NOCODB_TABLE_ID || fail("Chưa có NOCODB_TABLE_ID. Chạy npm run setup trước.");
need("NOCODB_API_TOKEN");

const LOCK = path.join(ROOT, "data", "DA-CHOT-DANH-SACH.txt");
if (replace && fs.existsSync(LOCK))
  fail(
    "Danh sách chính thức đã chốt, không dùng --replace nữa vì mọi QR đã phát sẽ hỏng.\n" +
      "  Bỏ --replace để bổ sung người mới. Nếu chắc chắn chưa gửi thiệp cho ai, xóa file data/DA-CHOT-DANH-SACH.txt rồi chạy lại.",
  );

const guests = readGuests(file);

const send = async (method, list) => {
  for (let i = 0; i < list.length; i += 50) {
    await api(`/api/v2/tables/${tableId}/records`, { method, body: list.slice(i, i + 50) });
    process.stdout.write(`\r  ${Math.min(i + 50, list.length)}/${list.length}`);
  }
  if (list.length) process.stdout.write("\n");
};

let current = await listAll(tableId);
if (current.length && !preview) {
  const dir = path.join(ROOT, "data", "sao-luu");
  fs.mkdirSync(dir, { recursive: true });
  const backup = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  fs.writeFileSync(backup, JSON.stringify(current, null, 1));
  console.log(`Đã sao lưu ${current.length} khách hiện có vào ${path.relative(ROOT, backup)}`);
}
if (replace && current.length) {
  const checked = current.filter((r) => r.Checkin).length;
  if (checked && !args.includes("--force"))
    fail(`Có ${checked} khách đã check-in. Nếu chắc chắn muốn xóa hết, thêm --force.`);
  console.log(`${preview ? "Sẽ xóa" : "Xóa"} ${current.length} khách cũ...`);
  if (!preview) await send("DELETE", current.map((r) => ({ Id: r.Id })));
  current = [];
}

const matched = matchGuests(guests, current);
const usedStt = new Set(current.map((r) => r.STT));
let nextStt = Math.max(0, ...current.map((r) => r.STT || 0), ...guests.map((g) => g.STT || 0));
const create = [];
const update = [];
for (const g of guests) {
  const old = matched.get(g);
  if (!old) {
    const stt = g.STT && !usedStt.has(g.STT) ? g.STT : ++nextStt;
    usedStt.add(stt);
    create.push({ STT: stt, Code: g.Code, Name: g.Name, Company: g.Company, Department: g.Department, Source: "Danh sách", Checkin: false });
    for (const r of current) {
      if (codeKey(g.Code) && codeKey(g.Code) === codeKey(r.Code))
        console.warn(`⚠ Mã ${g.Code} đang là của ${r.Name}. ${g.Name} được thêm thành người mới, QR của ${r.Name} giữ nguyên.`);
      else if (plain(g.Name) === plain(r.Name) && plain(g.Company) === plain(r.Company))
        console.warn(`⚠ Trùng tên với khách đã có: ${g.Name} (${g.Code || "không mã"} và ${r.Code || "không mã"}). Thêm thành người mới, nên kiểm tra lại.`);
    }
    continue;
  }
  // Ô trống trong file mới không xóa thông tin đã có
  const row = { Id: old.Id };
  for (const k of ["Name", "Company", "Code", "Department"]) row[k] = g[k] || old[k] || "";
  if (["Name", "Company", "Code", "Department"].some((k) => clean(row[k]) !== clean(old[k]))) {
    update.push(row);
    if (clean(row.Name) !== clean(old.Name)) console.log(`  Sửa tên: ${old.Name} -> ${row.Name}`);
    if (clean(row.Code) !== clean(old.Code)) console.log(`  Đổi mã của ${row.Name}: ${old.Code || "(chưa có)"} -> ${row.Code}`);
  }
}
console.log(
  `${preview ? "[Xem trước] " : ""}Thêm mới ${create.length}, cập nhật ${update.length}, không đổi ${matched.size - update.length}, ` +
    `có sẵn nhưng không nằm trong file (vẫn giữ) ${current.length - matched.size}.`,
);
if (preview) {
  for (const g of create.slice(0, 50)) console.log(`  + ${g.Code || "(không mã)"}  ${g.Name}, ${g.Company}`);
  if (create.length > 50) console.log(`  ... và ${create.length - 50} người nữa`);
  process.exit(0);
}
await send("POST", create);
await send("PATCH", update);

const after = await listAll(tableId);
const byId = new Map(after.map((r) => [r.Id, r]));
const broken = current.filter((r) => Date.parse(byId.get(r.Id)?.CreatedAt) !== Date.parse(r.CreatedAt));
if (broken.length) fail(`QR của ${broken.length} khách cũ đã thay đổi: ${broken.slice(0, 10).map((r) => r.Name).join(", ")}. Xem bản sao lưu trong data/sao-luu.`);
if (current.length) console.log(`✔ Đã kiểm tra: QR của ${current.length} khách cũ giữ nguyên.`);
if (replace)
  fs.writeFileSync(LOCK, `Đã nhập danh sách chính thức ngày ${new Date().toLocaleString("vi-VN")} từ ${path.basename(file)}.\nFile này chặn lệnh import --replace để không làm hỏng QR đã phát.\n`);
console.log(`✔ Xong. Table hiện có ${after.length} khách.`);
