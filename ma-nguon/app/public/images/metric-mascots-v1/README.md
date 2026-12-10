# Bộ nhân vật chỉ số CDGuard — 21/10/2026

Tạo bằng công cụ image_gen tích hợp, không dùng CLI/API key. 8 ảnh PNG atlas nền trong suốt, 2172×724, mỗi ảnh gồm 3 ô vuông 724×724: trái vui, giữa lo lắng, phải không có nét mặt. pH, EC, độ ẩm, nhiệt độ, CRS, N, P, K. Mở index.html để xem toàn bộ, hoặc http://127.0.0.1:4198/images/metric-mascots-v1/.

Ảnh gốc được giữ nguyên alpha, không cắt/sửa bằng script. Component MetricMascot dùng background-position chọn ô, không tải lại ba ảnh cho ba biểu cảm. Có 24 hình thể hiện trong 8 atlas. Chưa xuất 24 PNG rời.

Đã gắn ảnh vào MetricSummaryCard, NutrientEstimatesPanel, hai ô trang chủ và SavedCRSGauge. Giữ số và nhãn, ảnh chỉ bổ trợ. Biểu cảm nhận assessment sẵn có: within → vui; above/below/quality → lo lắng; missing/unrated → không nét mặt. CRS và N/P/K luôn dùng bản không nét mặt, không tạo ngưỡng hoặc kết luận an toàn. Bộ ảnh vui/lo của CRS và N/P/K có trong atlas để dự phòng, chưa được bật theo số đo. Không coi cứ thấp là xấu vì từng chỉ số có ý nghĩa khác nhau.

Hoạt ảnh CSS tối đa 2 nhịp lúc hiện; không vòng lặp liên tục. Tắt theo prefers-reduced-motion và chế độ light của app. Không sửa công thức CRS/luật cảnh báo/luồng đo. Prompt thiết kế lưu trong generation-prompts.json.

Kiểm tra: metadata cả 8 PNG có RGBA, alpha 0–255; TypeScript lint đạt. Kết quả build xem outputs/CDGuard_mascots_20261021_build.log. Chưa kiểm tra trực quan giao diện cuối trên điện thoại vì quyền trình duyệt đang tắt. Không cập nhật site/APK/GitHub.
