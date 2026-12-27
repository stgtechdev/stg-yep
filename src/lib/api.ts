/** Gọi API từ trình duyệt, ném lỗi kèm câu thông báo tiếng Việt */
export async function send<T>(url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, body === undefined ? { cache: "no-store" } : {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Mất kết nối mạng. Vui lòng thử lại.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && location.pathname.startsWith("/btc")) location.href = "/login";
  if (!res.ok) throw new Error(data.error || "Có lỗi xảy ra. Vui lòng thử lại.");
  return data as T;
}
