import "server-only";

export type Row = {
  Id: number;
  CreatedAt: string;
  STT: number | null;
  Code: string | null;
  Name: string | null;
  Company: string | null;
  Department: string | null;
  Source: string | null;
  Checkin: boolean | number | null;
  CheckinTime: string | null;
  CheckinMethod: string | null;
  CancelCheckin: string | null;
};

async function call<T>(path: string, init: RequestInit = {}): Promise<T | null> {
  const { NOCODB_BASE_URL, NOCODB_API_TOKEN, NOCODB_TABLE_ID } = process.env;
  if (!NOCODB_BASE_URL || !NOCODB_API_TOKEN || !NOCODB_TABLE_ID)
    throw new Error("Thiếu cấu hình NocoDB trong .env.local (chạy npm run setup)");
  const res = await fetch(`${NOCODB_BASE_URL.replace(/\/+$/, "")}/api/v2/tables/${NOCODB_TABLE_ID}/records${path}`, {
    ...init,
    headers: { "xc-token": NOCODB_API_TOKEN, "Content-Type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`NocoDB ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as T;
}

export async function listRows(): Promise<Row[]> {
  const rows: Row[] = [];
  for (;;) {
    const page = await call<{ list: Row[]; pageInfo: { isLastPage: boolean } }>(`?limit=200&offset=${rows.length}&sort=Id`);
    if (!page) throw new Error("NocoDB: không tìm thấy table, kiểm tra NOCODB_TABLE_ID");
    rows.push(...page.list);
    if (page.pageInfo.isLastPage || page.list.length === 0) return rows;
  }
}

export const getRow = (id: number) => call<Row>(`/${id}`);

export async function patchRow(id: number, data: Partial<Row>) {
  if (!(await call("", { method: "PATCH", body: JSON.stringify({ Id: id, ...data }) }))) throw new Error(`Không cập nhật được khách ${id}`);
}

export async function insertRow(data: Partial<Row>): Promise<number> {
  const res = await call<{ Id: number }>("", { method: "POST", body: JSON.stringify(data) });
  if (!res?.Id) throw new Error("NocoDB không trả về Id khách mới");
  return res.Id;
}
