export type Guest = {
  id: number;
  stt: number | null;
  code: string;
  name: string;
  company: string;
  department: string;
  walkIn: boolean;
  checkedIn: boolean;
  checkinTime: string;
  checkinMethod: string;
  cancelTime: string;
  /** Nội dung mã QR, cũng dùng để mở ảnh thiệp */
  token: string;
};

export type CheckinResult =
  | { status: "ok" | "already" | "cancelled"; guest: Guest }
  | { status: "invalid"; message: string };
