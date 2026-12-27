// Tạo table "GUEST 2026" trong base STG_YEP2026. Chạy lại nhiều lần không sao: đã có table thì giữ nguyên.
import { api, fail, loadEnv, saveEnv } from "./lib.mjs";

loadEnv();
const baseName = process.env.NOCODB_BASE_NAME || "STG_YEP2026";
const tableName = process.env.NOCODB_TABLE_NAME || "GUEST 2026";

const COLUMNS = [
  { title: "Name", uidt: "SingleLineText", pv: true, rqd: true },
  { title: "STT", uidt: "Number" },
  { title: "Code", uidt: "SingleLineText" },
  { title: "Company", uidt: "SingleLineText" },
  { title: "Department", uidt: "SingleLineText" },
  { title: "Source", uidt: "SingleLineText" }, // "Danh sách" | "Phát sinh"
  { title: "Checkin", uidt: "Checkbox" },
  { title: "CheckinTime", uidt: "SingleLineText" }, // DD/MM/YYYY - HH:MM:SS
  { title: "CheckinMethod", uidt: "SingleLineText" }, // "QR" | "BTC"
  { title: "CancelCheckin", uidt: "SingleLineText" },
];

let baseId = process.env.NOCODB_BASE_ID;
if (!baseId) {
  const bases = (await api("/api/v2/meta/bases")).list;
  const found = bases.filter((b) => b.title === baseName);
  if (found.length !== 1)
    fail(
      `${found.length ? "Có nhiều" : "Không thấy"} base tên "${baseName}". Token này thấy các base: ` +
        `${bases.map((b) => `${b.title} (${b.id})`).join(", ") || "(không có)"}.\n` +
        `  Base ${baseName} có thể đã tồn tại nhưng tài khoản của token chưa được mời vào base đó.\n` +
        `  Điền NOCODB_BASE_ID vào .env.local rồi chạy lại.`,
    );
  baseId = found[0].id;
}

const findTable = async () => (await api(`/api/v2/meta/bases/${baseId}/tables`)).list.find((t) => t.title === tableName);

let table = await findTable();
if (table) {
  const have = new Set((await api(`/api/v2/meta/tables/${table.id}`)).columns.map((c) => c.title));
  const missing = COLUMNS.filter((c) => !have.has(c.title)).map((c) => c.title);
  if (!have.has("Id")) missing.unshift("Id");
  if (missing.length) fail(`Table "${tableName}" đã có sẵn nhưng thiếu cột: ${missing.join(", ")}. Tôi không tự sửa table có sẵn.`);
  console.log(`✔ Table "${tableName}" đã có sẵn (${table.id}), giữ nguyên.`);
} else {
  await api(`/api/v2/meta/bases/${baseId}/tables`, {
    method: "POST",
    body: {
      title: tableName,
      table_name: tableName.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
      columns: [{ title: "Id", column_name: "id", uidt: "ID" }, ...COLUMNS.map((c) => ({ ...c, column_name: c.title }))],
    },
  });
  table = await findTable();
  if (!table) fail("Đã gửi lệnh tạo table nhưng không tìm thấy table sau đó.");
  console.log(`✔ Đã tạo table "${tableName}" (${table.id}) trong base ${baseName}.`);
}

saveEnv({ NOCODB_BASE_ID: baseId, NOCODB_TABLE_ID: table.id });
console.log("✔ Đã ghi NOCODB_BASE_ID và NOCODB_TABLE_ID vào .env.local.");
