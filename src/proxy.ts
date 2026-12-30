import { NextResponse, type NextRequest } from "next/server";
import { DEVICE_COOKIE, deviceCookie, newDevice, readDevice } from "@/lib/device";

/** Cấp mã nhận diện trình duyệt ngay khi mở trang tải thiệp */
export function proxy(req: NextRequest) {
  const res = NextResponse.next();
  if (!readDevice(req.cookies.get(DEVICE_COOKIE)?.value)) {
    const d = newDevice();
    if (d) res.cookies.set(DEVICE_COOKIE, d.cookie, deviceCookie(req));
  }
  return res;
}

export const config = { matcher: "/" };
