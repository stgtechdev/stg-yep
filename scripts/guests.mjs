// Đọc file danh sách và ghép với khách đã có trong NocoDB. Dùng chung cho import.mjs và xuat-thiep.mjs.
import fs from "node:fs";
import XLSX from "xlsx";
import { fail } from "./lib.mjs";

export const clean = (v) => String(v ?? "").normalize("NFC").replace(/[\s\u00a0]+/g, " ").trim();
export const plain = (v) => clean(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

const HEADERS = {
  STT: ["stt", "so thu tu", "no", "no."],
  Code: ["code", "ma", "ma nv", "manv", "ma nhan vien", "msnv", "ma so nhan vien", "ma so"],
  Name: ["name", "ten", "ho ten", "ho va ten", "ten nhan vien", "ho ten nhan vien", "ho va ten nhan vien", "full name"],
  Company: ["company", "cong ty", "ten cong ty", "don vi"],
  Department: ["department", "bo phan", "phong ban", "phong", "phong/ban", "bo phan/phong ban", "phong ban/bo phan", "khoi/phong/bo phan"],
  Title: ["chuc danh", "chuc vu", "title"],
  Email: ["email"],
};
const fieldOf = (h) => Object.keys(HEADERS).find((k) => HEADERS[k].includes(plain(h)));

// Tên in trên thiệp ứng với mã công ty trong file danh sách
const COMPANIES = {
  sth: "SOTRANS HOLDING",
  stl: "SOTRANS LOGISTICS",
  swc: "SOWATCO",
  vtx: "VIETRANSTIMEX",
  cmn: "Cảng miền Nam",
  vict: "VICT",
};

const findHeader = (rows) =>
  rows.slice(0, 20).findIndex((r) => {
    const f = r.map(fieldOf);
    return f.includes("Name") && f.includes("Company");
  });

/** Sheet TOTAL nếu có; không thì mọi sheet đang hiện có cột Họ tên và Công ty */
export function readGuests(file) {
  if (!fs.existsSync(file)) fail(`Không thấy file ${file}`);
  const buf = fs.readFileSync(file);
  const wb = /\.csv$/i.test(file)
    ? XLSX.read(buf.toString("utf8").replace(/^\ufeff/, ""), { type: "string", raw: true })
    : XLSX.read(buf, { type: "buffer" });
  const total = wb.SheetNames.filter((n) => plain(n) === "total");
  const visible = wb.SheetNames.filter((_, i) => !wb.Workbook?.Sheets?.[i]?.Hidden);
  const guests = [];
  const used = [];
  for (const sheet of total.length ? total : visible) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, raw: false, defval: "", blankrows: true });
    const headerAt = findHeader(rows);
    if (headerAt < 0) continue;
    used.push(sheet);
    const cols = rows[headerAt].map(fieldOf);
    const first = XLSX.utils.decode_range(wb.Sheets[sheet]["!ref"]).s.r + 1;
    rows.slice(headerAt + 1).forEach((r, i) => {
      const g = { STT: "", Code: "", Name: "", Company: "", Department: "", Title: "", Email: "" };
      cols.forEach((c, j) => c && !g[c] && (g[c] = clean(r[j])));
      if (!g.Name && !g.Code) return;
      if (!g.Name || !g.Company) return console.warn(`⚠ Bỏ qua dòng ${headerAt + i + 1 + first} sheet ${sheet}: thiếu họ tên hoặc công ty`);
      g.STT = parseInt(g.STT, 10) || null;
      g.Company = COMPANIES[plain(g.Company)] ?? g.Company;
      guests.push(g);
    });
  }
  if (!guests.length) fail("File không có khách nào hợp lệ. Cần dòng tiêu đề có cột Họ tên và Công ty.");
  console.log(`Đọc ${guests.length} dòng từ sheet ${used.join(", ")}.`);

  // Trùng cả mã lẫn họ tên mới là một người. Cùng mã mà khác tên thì giữ cả hai.
  const seen = new Map();
  const names = new Map();
  for (const g of guests) {
    const key = `${codeKey(g.Code)}|${plain(g.Name)}|${codeKey(g.Code) ? "" : plain(g.Company)}`;
    if (seen.has(key)) {
      console.warn(`⚠ Trùng trong file, chỉ lấy dòng đầu: ${g.Name} (${g.Code || "không mã"})`);
      continue;
    }
    seen.set(key, g);
    const code = codeKey(g.Code);
    if (!code) continue;
    if (names.has(code)) console.warn(`⚠ Hai người cùng mã ${g.Code}: ${names.get(code)} và ${g.Name}. Mỗi người vẫn có QR riêng, nên kiểm tra lại mã.`);
    else names.set(code, g.Name);
  }
  return [...seen.values()];
}

/** Mã phải có chữ số mới tính là mã nhân viên. STH0008 và STH00008 được coi là một mã. */
export const codeKey = (c) => (/\d/.test(c || "") ? plain(c).replace(/\s/g, "").replace(/(^|\D)0+(?=\d)/g, "$1") : "");
const personKey = (g) => `${plain(g.Name)}|${plain(g.Company)}`;

/** Số ký tự khác nhau giữa hai tên, để nhận ra tên được sửa lỗi chính tả */
function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

/**
 * Tìm khách đã có ứng với từng người trong file. Mỗi khách cũ chỉ ghép với một người.
 * Không bao giờ ghép hai người khác tên, để QR đã phát không bị chuyển sang người khác.
 */
export function matchGuests(guests, current) {
  const found = new Map();
  const free = new Set(current);
  const pass = (test, exact = false) => {
    for (const g of guests) {
      if (found.has(g)) continue;
      const hits = [...free].filter((r) => test(g, r));
      if (!hits.length || (hits.length > 1 && !exact)) continue;
      found.set(g, hits[0]);
      free.delete(hits[0]);
    }
  };
  const code = new Map([...guests, ...current].map((x) => [x, codeKey(x.Code)]));
  const name = new Map([...guests, ...current].map((x) => [x, plain(x.Name)]));
  const person = new Map([...guests, ...current].map((x) => [x, personKey(x)]));
  const sameCode = (g, r) => code.get(g) && code.get(g) === code.get(r);
  // 1. Cùng mã, cùng tên
  pass((g, r) => sameCode(g, r) && name.get(g) === name.get(r), true);
  // 2. Cùng tên và công ty, cả hai đều chưa có mã
  pass((g, r) => !code.get(g) && !code.get(r) && person.get(g) === person.get(r), true);
  // 3. Cùng mã, tên chỉ lệch 1-2 ký tự: sửa chính tả
  pass((g, r) => sameCode(g, r) && distance(name.get(g), name.get(r)) <= 2);
  // 4. Cùng tên và công ty, một bên trước đây chưa có mã
  pass((g, r) => !(code.get(g) && code.get(r)) && person.get(g) === person.get(r));
  return found;
}
