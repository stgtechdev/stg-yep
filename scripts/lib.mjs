import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENV_FILE = path.join(ROOT, ".env.local");

export function loadEnv() {
  if (!fs.existsSync(ENV_FILE)) return;
  for (const line of fs.readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
}

export function saveEnv(values) {
  let text = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, "utf8") : "";
  for (const [key, value] of Object.entries(values)) {
    const re = new RegExp(`^${key}=.*$`, "m");
    text = re.test(text) ? text.replace(re, `${key}=${value}`) : `${text.trimEnd()}\n${key}=${value}\n`;
  }
  fs.writeFileSync(ENV_FILE, text);
}

export function need(key) {
  const v = process.env[key];
  if (!v) fail(`Thiếu ${key} trong .env.local`);
  return v;
}

export function fail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

export async function api(pathname, { method = "GET", body } = {}) {
  const base = need("NOCODB_BASE_URL").replace(/\/+$/, "");
  let res;
  try {
    res = await fetch(base + pathname, {
      method,
      headers: { "xc-token": need("NOCODB_API_TOKEN"), "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
  } catch (e) {
    fail(`Không kết nối được NocoDB ở ${base} (${e.cause?.code || e.message}). Máy này có đang ở mạng công ty/VPN không?`);
  }
  const text = await res.text();
  if (!res.ok) fail(`NocoDB trả lỗi ${res.status} khi gọi ${method} ${pathname}\n  ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : null;
}

export async function listAll(tableId) {
  const rows = [];
  for (;;) {
    const page = await api(`/api/v2/tables/${tableId}/records?limit=200&offset=${rows.length}&sort=Id`);
    rows.push(...page.list);
    if (page.pageInfo.isLastPage || page.list.length === 0) return rows;
  }
}
