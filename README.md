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

## Nhập danh sách chính thức 2026

Bỏ file .xlsx hoặc .csv vào `data/`, rồi:

```bash
npm run import -- "data/ten-file.xlsx" --replace     # một lần duy nhất: xóa danh sách tạm, nhập danh sách chính thức
npm run import -- "data/file-moi.xlsx" --xem-truoc   # về sau: xem trước sẽ thêm/sửa gì, không ghi
npm run import -- "data/file-moi.xlsx"               # thêm người mới, giữ nguyên QR và check-in của người cũ
```

- File có sheet `TOTAL` thì chỉ đọc sheet đó. Không có thì đọc mọi sheet đang hiện.
- Cần dòng tiêu đề với cột họ tên và công ty. Mã công ty (STH, STL, SWC, VTX, CMN, VICT) được đổi thành tên in trên thiệp, sửa trong `scripts/guests.mjs`.
- File mới có thể là danh sách đầy đủ hoặc chỉ gồm người bổ sung. Người cũ không có trong file vẫn được giữ.
- Trùng mã nhưng khác họ tên được coi là hai người, để QR đã phát không chuyển sang người khác.
- Sau lần `--replace` đầu tiên, file `data/DA-CHOT-DANH-SACH.txt` chặn không cho `--replace` nữa, vì sẽ làm hỏng QR đã phát.
- Mỗi lần nhập đều sao lưu danh sách hiện có vào `data/sao-luu`.

## Xuất ảnh thiệp hàng loạt

```bash
npm run xuat -- "data/danh-sach-sep.xlsx"   # những người trong file, ảnh vào data/thiep/danh-sach-sep
npm run xuat                                # tất cả, ảnh vào data/thiep/tat-ca
```

Ảnh giống hệt ảnh tải trên web. Xuất lại bao nhiêu lần thì QR vẫn như cũ.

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

App nhận diện IP qua `X-Real-IP`, nên proxy phải tự ghi đè header này. Khi đã có Nginx trên cùng máy, nên đổi cổng trong `docker-compose.yml` thành `"127.0.0.1:3000:3000"` để người ngoài không gọi thẳng vào app và giả IP.

## Chống cào dữ liệu

| Dấu hiệu | Xử lý |
|---|---|
| Tải cùng một thiệp quá 10 lần trong 1 phút | Chặn trình duyệt đó 30 phút, và chặn riêng thiệp đó trên IP ấy |
| Một trình duyệt tìm quá 10 người trong 10 phút, quá 20 người trong 24 giờ, tìm sai quá 15 lần, hoặc dò 6 mã liên tiếp | Chặn trình duyệt 30 phút; tái phạm thì 2 giờ, 8 giờ, tối đa 24 giờ |
| Một IP tìm quá 150 người hoặc tìm sai quá 60 lần trong 10 phút, hoặc dò 20 mã liên tiếp | Chặn IP 30 phút |
| Một trình duyệt tra cứu quá 20 lần/phút, một IP quá 200 lần/phút | Từ chối tạm thời trong 1 phút |
| Công cụ tự động (curl, python, bot...) gọi tra cứu | Từ chối |
| Đăng nhập sai 10 lần trong 10 phút | Khóa đăng nhập từ IP đó 15 phút |

- Người đã đăng nhập ban tổ chức không bị giới hạn tải thiệp. Cần nhiều thiệp thì dùng `npm run xuat`.
- Link ảnh thiệp trên web có hạn 1 giờ. Mã QR in trên thiệp vẫn dùng bình thường.
- Chỉnh thời gian chặn, nới ngưỡng theo IP hoặc miễn chặn cho IP văn phòng trong `.env.local` (xem `.env.example`). Các ngưỡng chi tiết nằm ở đầu `src/lib/guard.ts`.
- Mỗi lần chặn được ghi vào log với nhãn `[bao-mat]`. Khởi động lại app sẽ gỡ mọi lệnh chặn.
## Lưu ý

- Không đổi `QR_SECRET` sau khi phát thiệp: mọi mã QR đã phát sẽ hỏng. Server và máy bạn phải dùng cùng một giá trị.
- Sau sự kiện, đặt `CHECKIN_OPEN=false` rồi khởi động lại app để khóa check-in.
- Không xóa dòng trong NocoDB rồi thêm lại: người đó sẽ có QR khác.
- Mẫu thiệp nằm ở `assets/invite/thiep-nen.jpg` (1472 x 2560). Vị trí chữ và QR chỉnh trong `src/lib/invite-core.mjs`.
