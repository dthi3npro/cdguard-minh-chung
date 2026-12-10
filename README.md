# CDGuard · App, dữ liệu và minh chứng

- [Hồ sơ trình diễn](index.html)
- [Dữ liệu và nguồn nghiên cứu](Ho_So_Nghien_Cuu.html)
- [Nhật ký Codex và Claude](tep/ai/nhat-ky-prompt.html#lich-su)
- [Tải APK và ZIP ảnh](Tai_Tep.html)
- [Mã app React và Android](ma-nguon/app)
- [Máy chủ AI Worker](ma-nguon/ai-worker/index.js)
- [Firmware mẫu ESP32](ma-nguon/esp32/cdguard_do_gui_1_mau.ino)

## Chạy app

Trong thư mục ma-nguon/app, chạy npm ci rồi npm run dev. npm run build tạo bản web và máy chủ Node. Cấu hình môi trường theo .env.example. Với Android, build web, chạy Capacitor sync, rồi build bằng Android Studio. Bản kết nối Firebase cần google-services.json của dự án Android và cấu hình ký do quản trị dự án giữ.

## Đồng bộ dữ liệu minh chứng

Từ bản checkout trên máy đang có thư mục CDGuard_Minh_Chung_Tai_Cho cạnh repo, chạy node cong-cu/dong-bo-du-lieu.cjs --check để xem thay đổi. Chế độ --commit ghi commit cục bộ khi tệp thay đổi. Chế độ --push đẩy nhánh main của repo này bằng tài khoản GitHub CLI đã đăng nhập.

Cơ chế đồng bộ dùng danh sách tệp xuất nghiên cứu có sẵn. Nhật ký chat công khai là bản lưu đã ẩn thông tin truy cập nhận diện được. Nhật ký riêng và các bản ghi Firebase chưa xuất thành tệp nghiên cứu nằm ngoài đợt đồng bộ.
