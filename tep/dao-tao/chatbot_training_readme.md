# CDGuard · Bộ SFT và đánh giá đã hiệu chỉnh

35 mẫu · 15 train · 8 validation · 12 holdout. Có 33 nhóm tình huống, 13 vườn, 14 cây và 41 lượt assistant.

- Giữ định dạng SFT `{messages:[...]}`. Metadata synthetic, mã hồ sơ và split nằm trong `chatbot_sft_index.jsonl` theo thứ tự bộ đánh giá.
- Train dùng để huấn luyện. Validation và holdout dùng để đánh giá. Không đưa file tổng hợp chatbot_eval_suite.jsonl vào huấn luyện vì chứa cả ba tập.
- Chia theo vườn và kiểm toàn bộ các lượt chuyển cây. Các hồ sơ đối chứng đứng riêng, không dùng như một tập giữ kín độc lập vì có trùng hồ sơ với bộ hội thoại.
- CRS/Cd trong JSON giữ độ chính xác số thực của công thức đã cung cấp. Hiển thị CRS 2 chữ số và Cd 4 chữ số sau dấu phẩy, làm tròn từ số thực. Giá trị ngoài miền được lưu dưới cờ outside và không dùng làm căn cứ can thiệp trong câu trả lời.
- Lịch 1–7 ngày chỉ còn ở bước quan sát thoát nước có nguồn SRC-11 trong bộ tri thức. Các lịch phản ứng đất chưa có căn cứ tại chỗ được để null.
- Báo cáo kiểm tra nằm trong validation_report.json. Đây là kiểm tra dữ liệu tổng hợp, chưa chạy huấn luyện hoặc chấm một mô hình.
