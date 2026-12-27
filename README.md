# Check-in YEP 2026

| Trang | Ai dùng | Việc |
|---|---|---|
| `/` | Mọi khách | Nhập mã nhân viên hoặc đủ họ tên, tải thiệp mời có mã QR |
| `/btc` | Ban tổ chức | Quét QR bằng camera/súng quét, hoặc tìm tên rồi bấm Check-in |
| `/btc/danh-sach` | Ban tổ chức | Xem đã đến, chưa đến, khách phát sinh; xuất Excel |
| `/btc/them-khach` | Ban tổ chức | Thêm khách phát sinh (bắt buộc họ tên, công ty) |

Tài khoản ban tổ chức: `BTC_USERNAME`, `BTC_PASSWORD` trong `.env.local`.

## Chạy lần đầu

Máy chạy phải truy cập được NocoDB (mạng công ty hoặc VPN). Cần Node.js 20.9 trở lên.

```bash
npm install
npm run setup                                         # tạo table "GUEST 2026" trong base STG_YEP2026
npm run import -- "data/danh-sach-2025-tam.csv"       # danh sách 2025, chỉ để chạy thử
npm run dev                                           # mở http://localhost:3000
```

`npm run setup` chạy lại nhiều lần được: table đã có thì giữ nguyên.

## Thay bằng danh sách 2026

Bỏ file .xlsx hoặc .csv vào `data/`, rồi:

```bash
npm run import -- "data/ten-file.xlsx" --replace   # xóa danh sách tạm, nhập danh sách mới
npm run import -- "data/ten-file.xlsx"             # về sau: thêm người mới, cập nhật người đã có
```

- File cần có dòng tiêu đề với cột họ tên và công ty. Cột STT, mã NV, bộ phận là tùy chọn.
- **Khi đã phát thiệp thì không dùng `--replace` nữa**, vì mọi mã QR đã phát sẽ hỏng. Lệnh không có `--replace` giữ nguyên QR và trạng thái check-in.
- Nếu đã có người check-in, `--replace` sẽ dừng lại, cần thêm `--force`.

## Đưa lên server

```bash
docker compose up -d --build
```

Chạy `npm run setup` trước để `.env.local` có `NOCODB_TABLE_ID`. App nghe ở cổng 3000, đặt sau Nginx có HTTPS (điện thoại chỉ mở camera khi có HTTPS):

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Chỉ chạy một bản của app, không nhân bản.

## Lưu ý

- Không đổi `QR_SECRET` sau khi phát thiệp: mọi mã QR đã phát sẽ hỏng. Server và máy bạn phải dùng cùng một giá trị.
- Sau sự kiện, đặt `CHECKIN_OPEN=false` rồi khởi động lại app để khóa check-in.
- Mẫu thiệp nằm ở `assets/invite/thiep-nen.jpg` (1472 x 2560). Vị trí chữ và QR chỉnh trong `src/lib/invite.ts`.
