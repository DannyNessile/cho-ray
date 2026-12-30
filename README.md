# Thư mời Tất niên - Xuân Đinh Mùi 2027 | Phòng Thiết Bị Y Tế — Bệnh viện Chợ Rẫy

Phiên bản thiết kế lại theo phong cách **Xanh Navy hoàng gia (`#062349`) — Nhũ vàng kim (`#F2D788`) — Giấy kem mỹ thuật (`#FAF6EC`)**, hiển thị toàn trang trên máy tính và tương thích mobile.

## Các trang trong dự án
1. **`index.html`** — Trang thiệp mời chính thức gửi đến khách mời (hiệu ứng mở phong bì 2 bước, thông tin sự kiện, lịch, đếm ngược, chương trình và khung gửi lời chúc Xuân).
2. **`tao-link.html`** — Công cụ Ban Tổ Chức nhập danh sách tên khách mời từ file Excel (`.xlsx`, `.xls`, `.csv`) và xuất file Excel kèm đường dẫn cá nhân hóa (`?ten=...`). Khách công ty (`?cty=...`): tên công ty ghi ở cột "Chức vị", họ tên ghi "Quý Anh/Chị" nếu mời chung. Xưng hô trên khung Zalo sửa tay được ở cột "Xưng hô", bấm "Lưu link ngắn" thì link đã gửi giữ nguyên.
3. **`loi-chuc.html`** — Trang trình chiếu các thiệp lời chúc Xuân **trôi tự do đa tầng có tương tác vật lý 2D** (phù hợp chiếu màn hình LED / máy chiếu, bấm `F11` toàn màn hình).
4. **`cam-on.html`** — Thư cảm ơn chung, mở từ mã QR trên poster: `https://dannynessile.github.io/cho-ray/cam-on.html`. Mã đã in không sửa được nên đừng đổi tên hay xoá file này.
5. **`chuc-tet.html`** — Thư chúc Tết chung cho người không mời dự tiệc, gửi bằng đường link: `https://dannynessile.github.io/cho-ray/chuc-tet.html`.

## Kết nối Google Sheets để đồng bộ lời chúc khi up lên GitHub Pages
1. Tạo 1 file **Google Sheets** mới → chọn **Tiện ích mở rộng → Apps Script**.
2. Copy toàn bộ nội dung file **`google-apps-script.gs`** dán vào, bấm **Lưu**.
3. Chọn **Triển khai (Deploy) → Tùy chọn triển khai mới → Ứng dụng web (Web app)**:
   - Thực thi dưới dạng: **Tôi (Me)**
   - Quyền truy cập: **Bất kỳ ai (Anyone)**
4. Copy đường dẫn Web App (`https://script.google.com/macros/s/.../exec`) và dán vào `googleSheetApiUrl` trong file **`js/config.js`**.
5. Khi đẩy toàn bộ thư mục lên GitHub Pages, người quản lý chỉ cần mở đúng link `.../loi-chuc.html` là mọi lời chúc từ điện thoại khách mời tự động lưu vào Google Sheet và bay lên màn hình.

## Chạy thử cục bộ trên máy tính
```bash
node server.js
```
Khi `googleSheetApiUrl` trong `js/config.js` đang để trống `""`, web tự dùng `/api/wishes` cục bộ (`data/wishes.json`).
