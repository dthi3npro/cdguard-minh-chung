# CDGuard Stage · Trình diễn app đầy đủ

Cập nhật 25/10/2026: phần trình diễn mở **app CDGuard chính**, không mở trang FPT/research-demo riêng. Vườn thực nghiệm chỉ là một hồ sơ trong app nếu người dùng chủ động chọn.

## Bộ thực nghiệm được giữ trong app

Tiện ích → **16 lượt & kết quả thực nghiệm** để xem nguồn CD01–CD16, mở bảng 8 nhóm và thêm bộ nguồn một lần nếu browser/profile chưa có. Trong vườn thực nghiệm, vào CRS → **Kết quả thực nghiệm**. Đây là màn hình trong app đầy đủ; giữ 16 lượt A/B thuộc 8 nhóm, không phải 16 mẫu độc lập. Cột Cd xét nghiệm nguồn là µg/kg, mg/kg có nhãn quy đổi chia 1.000. Cd mô hình tách nhãn và chưa tự gán đơn vị C_ref.

Có kịch bản **16 lượt Cd & kết quả thực nghiệm**. Tour chính cũng xem bộ kết quả ở cuối và giữ vườn thực nghiệm đã chọn. Kịch bản không tự import, không dựng tọa độ cho bộ nguồn; khi thiếu dữ liệu trong browser hiện tại, phần import phải chuẩn bị một lần từ Tiện ích.

## Một lần bấm, app tự thao tác

Bấm **▶ Tự chạy demo sử dụng app** ở đầu bảng điều khiển. Kịch bản 68 bước tự mở app, chọn cây hiện có, đổi sơ đồ/danh sách, mở hồ sơ cây, CRS, đồ thị, lịch sử, chi tiết pH, EC/NPK, phân tích và ảnh lá. Cuối cùng về Hôm nay. Màn hình có điểm chạm chuyển động để theo dõi hành động, không phải video phát sẵn. Không cần tự chạm từng nút.

Mặc định demo chạy ngay trong bảng điều khiển, ở khung điện thoại bên dưới. Chọn **Cửa sổ riêng cho máy chiếu** khi dùng hai màn hình. Nút chạy chờ đúng màn hình kết nối, đang hiển thị và app sẵn sàng; quá 45 giây thì hủy yêu cầu, không tự chạy lại khi bạn đang thao tác. Nếu đang dùng bảng cũ ở 4200, nút chạy chuyển sang bản cùng app ở 4198; không sao chép dữ liệu qua cổng.

Demo chat riêng tự gõ câu hỏi, bấm gửi và chờ câu trả lời thật từ cơ chế trợ lý hiện có. **App lưu câu hỏi/trả lời vào lịch sử thật**. Tour chính không tự gửi chat; chỉ các nút Trợ lý CRS/Trợ lý chăm sóc có thao tác đó và ghi nhãn rõ. Không dựng câu trả lời hoặc giả model online. Pause trong lúc gõ hủy ký tự tiếp; sau khi gửi, yêu cầu đã bay có thể hoàn tất nhưng kịch bản không tự làm bước kế. Resume bước gửi không tự gửi lặp yêu cầu đã gửi.

## Chạy cùng app đang dùng

1. App hiện tại đang chạy ở `http://127.0.0.1:4198/`. Mở `http://127.0.0.1:4198/presentation/controller.html` trong cùng browser/profile để giữ phiên đăng nhập, dữ liệu vườn và đường AI của app.
2. Bấm **Mở màn hình giám khảo**. Cửa sổ mới hiện app đầy đủ trong khung điện thoại 390 × 844. Đăng nhập, xem hướng dẫn và chọn vườn bằng luồng app bình thường nếu chưa chuẩn bị; không tự bỏ qua.
3. Windows + P → Extend, kéo cửa sổ giám khảo sang máy chiếu rồi bấm Toàn màn hình. Bảng điều khiển giữ ở laptop.
4. Kịch bản giữ cây đang chọn nếu có; nếu chưa có thì chọn cây đầu tiên đang tồn tại trong danh sách Hôm nay. Không tạo cây, không cố định mã CD01 và không sửa số đo. Bạn có thể chọn cây khác trước khi chạy.
5. Bấm một kịch bản. **Pause/chạm/nhập/cuộn trên app** dừng tự động. Chọn bước và bấm Tiếp tục khi muốn chạy lại; không tự giành quyền.
6. Nút Hiện màn hình app quay từ slide về app; Hiện slide dừng demo trước khi đổi lớp. Đổi vườn bằng nút của app, không chọn qua hồ sơ nghiên cứu riêng.

Script `scripts/Start-CDGuard-Presentation.ps1` ưu tiên app 4198 đang chạy; nếu chưa có thì khởi động server đầy đủ từ bản build trên 4198. Không tự sao chép hoặc xóa dữ liệu để làm demo, không ép vườn thực nghiệm. AI chỉ hoạt động theo cấu hình proxy thực tế của server.

Có thể truyền `app=/?garden=ID` dưới dạng URL-encoded trong địa chỉ bảng điều khiển để mở một vườn đã tồn tại. Chỉ chấp nhận đường app chính cùng origin, không chấp nhận URL ngoài hoặc cờ research-demo/fpt-research. Thiếu hồ sơ hoặc chưa đăng nhập thì xử lý thủ công.

## Kiến trúc

```mermaid
flowchart LR
  C[Bảng điều khiển laptop] <-->|Ghép phiên + heartbeat| A[Cửa sổ giám khảo]
  C --> S[14 kịch bản + lời thuyết trình]
  A --> V[Slide HTML / khung điện thoại]
  V --> W[App CDGuard đầy đủ cùng origin]
  S --> R[Một bước tại một thời điểm]
  R --> G[Kiểm tra trạng thái DOM + quyền]
  G --> W
  U[Pause hoặc thao tác trực tiếp] --> P[Hủy quyền phiên tự động]
  P --> R
```

Chỉ thay mã trình diễn và script khởi động/kiểm thử, không thay thuật toán, Firebase, đăng nhập hoặc nguồn cảm biến. Kịch bản điều hướng giao diện thật, không phát video kết quả dựng sẵn. Không tự lưu số đo, xóa hồ sơ, nhập thí nghiệm hoặc bắt đầu đo. Demo chat riêng được gửi câu hỏi thật và app tự lưu lịch sử như bình thường; có ghi nhãn trước khi chạy. Mã cửa sổ mới giúp không gửi lệnh nhầm sang cửa sổ cũ. Có đường dẫn mở trực tiếp khi popup chưa kết nối.

## Thư viện demo

| Demo | Thao tác |
|---|---|
| Trang chủ | Hôm nay → thao tác nhanh → hai ô chức năng |
| Vườn | Mở danh sách/sơ đồ rồi nhường quyền chọn cây |
| CRS | Hôm nay → CRS → kết quả → giới hạn mô hình |
| Lịch sử | CRS → lịch sử của phạm vi đang chọn; không tự ghi phân tích |
| Đồ thị | CRS → đồ thị CRS/pH → Cd/pH |
| Chăm sóc | Hôm nay → chăm sóc → chỉ số → biểu đồ theo cây/toàn vườn có nhãn |
| Trợ lý CRS | Mở chat, tự gõ/gửi câu hỏi, chờ trả lời thật |
| Trợ lý chăm sóc | Mở chat, tự gõ/gửi câu hỏi, chờ trả lời thật |
| Nhận diện lá | Chụp ảnh trong app → ảnh tham khảo có nguồn → ONNX thật |
| Xuất dữ liệu | Mở lịch sử rồi tự bấm tải JSON thật |
| Đo đất | Mở quy trình đo rồi nhường quyền; không gửi lệnh thiết bị |
| Tutorial | Mở lời mời và lần lượt chuyển các bước hướng dẫn thật đến Hoàn tất |

Nếu phạm vi chưa có dữ liệu cần thiết, giữ rỗng hoặc dừng với lý do cụ thể. Không chuyển ngầm sang vườn có số đẹp hơn.

## Quyền tự động/thủ công và sự cố

```mermaid
stateDiagram-v2
  [*] --> SanSang
  SanSang --> TuDong: Chọn kịch bản
  TuDong --> ThuCong: Pause / chạm / nhập / cuộn
  TuDong --> DungAnToan: Sai trạng thái / timeout / mất kết nối
  TuDong --> HoanTat: Hết bước
  ThuCong --> TuDong: Bấm Tiếp tục hoặc chạy một bước
  DungAnToan --> TuDong: Xử lý xong + chọn bước + bấm chạy
```

Pause hủy quyền gửi bước tiếp và thời gian chờ. Một thao tác đã gửi trước Pause có thể hoàn tất; không tự Undo dữ liệu. Chạy một bước luôn trả quyền thủ công. Đổi kịch bản thu hồi phiên cũ. F8/Esc hoạt động khi cửa sổ trình diễn/app nhận phím, không phải hotkey toàn Windows.

Mất heartbeat khoảng 8 giây, màn giám khảo bị ẩn, dialog DOM bất ngờ hoặc không có thành phần cần thiết sau 14 giây: dừng. Kết nối lại không tự Resume. Đăng nhập/tutorial lần đầu/chọn vườn cần người trình bày chuẩn bị. Chạy kịch bản khác chỉ đóng hộp chi tiết hoặc tutorial do chính demo mở; không tự đóng form người dùng. Pause cũng dừng tự chuyển tutorial do demo mở. Popup hoặc hộp thoại Windows xử lý thủ công. Không giả câu trả lời AI khi mạng kém. Trình chiếu local, số liệu đã lưu và ONNX local vẫn dùng được khi đủ tệp cục bộ; đường online/cảm biến phải kiểm tra riêng.

## Vận hành buổi bảo vệ 15 phút

| Thời gian | Nội dung |
|---|---|
| 0:00–1:00 | Vấn đề và mục tiêu sản phẩm |
| 1:00–2:15 | Vườn → cây → lần đo, nguồn dữ liệu |
| 2:15–3:15 | Công thức hiện tại và giới hạn |
| 3:15–4:15 | App Hôm nay và hai chức năng chính |
| 4:15–5:45 | Quản lý CRS và kết quả từ pH đo |
| 5:45–7:00 | Lịch sử và biểu đồ |
| 7:00–8:00 | Chăm sóc, thông số và NPK tham khảo |
| 8:00–9:00 | Nhận diện lá, nói rõ ảnh tham khảo |
| 9:00–10:00 | Hai trợ lý, chỉ hỏi online nếu đã kiểm tra kết nối |
| 10:00–11:00 | Giới hạn và minh họa Pause/thủ công |
| 11:00–14:30 | Hỏi đáp, gọi từng demo theo câu hỏi |
| 14:30–15:00 | Kết luận và hướng hoàn thiện |

Trước ngày thi: tổng duyệt đủ 14 demo trên đúng dữ liệu đã chọn, kiểm tra đăng nhập/tutorial, cáp, nguồn điện, độ phân giải, tệp ONNX và đường mạng cần thiết. Trước giờ thi 15 phút: khởi động app + hai cửa sổ, chọn đúng vườn/cây, thử Pause, mở sẵn ảnh tham khảo có nguồn; không phát sinh phép đo mới nếu chưa có thiết bị.

## Android và phạm vi bàn giao

Hiện tại tự động trên app web đầy đủ. Android thật có thể phản chiếu USB bằng [scrcpy](https://github.com/Genymobile/scrcpy); không gọi khung web là APK. Người dùng tự bật USB debugging trên thiết bị thử nghiệm và chấp nhận máy tin cậy. Không tự build APK hoặc bật debug bản phát hành.

Giai đoạn tự động APK cần adapter [Appium UiAutomator2](https://appium.github.io/appium-uiautomator2-driver/latest/) và kiểm tra WebView trên APK thực tế; [WebView debugging](https://developer.chrome.com/docs/devtools/remote-debugging/webviews) phải được bật thì mới inspect được. Cần thử riêng chạm điện thoại, mất USB, popup, xoay màn hình và chuyển nền. Chưa triển khai adapter hoặc kiểm thử Android/máy chiếu vật lý trong bản này.

Số đo thật, dữ liệu thí nghiệm và ảnh tham khảo phải có nhãn nguồn đúng. Cd là kết quả dự đoán từ pH đo theo module hiện tại; màu CRS minh họa, chưa là ngưỡng an toàn cây/quả. Không tự thay đổi dữ liệu để phục vụ trình diễn. Không cập nhật PowerPoint/báo cáo, deploy Site/Rules hoặc push Git trong tác vụ này.
