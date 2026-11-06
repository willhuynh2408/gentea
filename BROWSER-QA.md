# Nghiệm thu trình duyệt GIỮ LÔ

Trạng thái: **chưa nghiệm thu trên browser thật**. Ngày kiểm tra môi trường gần nhất: 06/11/2026. Browser access host không khả dụng; lần thử native bị dừng bằng Escape, chưa xác minh giao diện. Không đánh dấu các ca dưới đây đạt bằng kết quả HTTP/SSR.

Ứng dụng local: `http://127.0.0.1:8788` khi chạy `npm.cmd start -- --port 8788` sau build và migration. Tại `/login`, tạo tổ chức QA riêng với dữ liệu trống; Admin cấp nhân sự QC và Operator tại `/users`. Tự tạo hai lô QA để kiểm tra thiếu/đủ hồ sơ và phối trộn. Không dùng tổ chức vận hành để chạy các bước thay đổi dữ liệu; `/demo` phải chuyển về `/login`.

## Ma trận thiết bị và bằng chứng

Thực hiện các ca liên quan ở viewport desktop 1440×900, tablet 1024×768 và mobile 390×844. Kiểm tra thêm 320px và zoom 200% cho tràn nội dung, focus và khả năng đọc.

Mỗi ca cần ghi browser/version, viewport, kết quả thực tế, lỗi console liên quan và ảnh bằng chứng khi cần. Chỉ chụp dữ liệu demo; không đưa raw token, mật khẩu hoặc hồ sơ thật vào ảnh công khai.

| ID | Thao tác | Kết quả cần quan sát | Trạng thái |
|---|---|---|---|
| V01 | Mở Home, About, Solution, Login và đường dẫn cũ `/demo` | Nội dung từng trang riêng; CTA tới đăng nhập; `/demo` chuyển về `/login`; ba hình mô tả quy trình, không có số liệu giả hoặc tài nguyên hỏng | Chưa chạy |
| V02 | Đăng nhập Admin của tổ chức QA rồi tải lại Dashboard | KPI/danh sách theo dữ liệu tổ chức; không có banner hoặc bộ chọn vai trò thử; hết loading, làm mới giữ phiên | Chưa chạy |
| V03 | Ở các viewport, mở/đóng menu mobile | Drawer không che nút đóng; nội dung nền không nhận focus; Escape đóng và focus trở về; trang cuộn bình thường sau đóng | Chưa chạy |
| V04 | Tìm/lọc trà, nguồn, trạng thái, khoảng ngày; đổi trang; xóa lọc | Bảng và số lượng đổi đúng; không tràn toàn trang; chỉ vùng bảng cuộn ngang; mở dòng đi đúng hồ sơ | Chưa chạy |
| V05 | Tạo lô `QA-BROWSER-<mốc thời gian>` với 10 kg và nguồn/vùng đầy đủ | Hiện lô mới, còn 10 kg, chưa duyệt; lỗi trường bắt buộc không làm mất các trường đã nhập | Chưa chạy |
| V06 | Upload PDF/PNG/JPEG minh họa nhỏ, chọn loại SOURCE; tải lại và xem tệp | Tệp gắn đúng lô/loại; trạng thái chờ xác minh; tệp mở/tải được; upload mới yêu cầu xét duyệt lại | Chưa chạy |
| V07 | Đăng nhập nhân sự Operator, thử xác minh/QC/phê duyệt; đăng nhập QC thực hiện lại | Operator bị giới hạn rõ ràng; QC xác minh và ghi được kết quả; các dialog có label/focus/thông báo lỗi | Chưa chạy |
| V08 | QC nhập 5% độ ẩm, cảm quan/tạp chất đạt và ghi chú | Server trả kết quả đạt; lịch sử có người/thời gian/phiên bản; Gate phản ánh điều kiện hiện hành | Chưa chạy |
| V09 | Mở Gate của lô QA thiếu hồ sơ và lô QA đủ điều kiện; phê duyệt lô đủ điều kiện với lý do | Lô thiếu hồ sơ có lý do và không duyệt được; lô đủ điều kiện yêu cầu xác nhận rồi đổi trạng thái; có audit | Chưa chạy |
| V10 | Chuẩn bị hai lô QA 10 kg đã duyệt; Admin/Operator tạo mẻ dùng 2 kg và 3 kg | Chỉ lô hợp lệ chọn được; tổng 5 kg và tỷ lệ 40/60%; xác nhận xong còn 8 kg và 7 kg; mẻ truy xuất được | Chưa chạy |
| V11 | Thử nhập 0, âm hoặc vượt tồn trong mẻ mới | Hiển thị lỗi rõ ràng; không có mẻ dở dang hoặc số tồn sai; dữ liệu người dùng đã nhập còn để sửa | Chưa chạy |
| V12 | Điều chỉnh mẻ V10 giảm phần lô mới từ 2 xuống 1 kg, có lý do; mở công thức gốc | Có phiên bản mới 4 kg; hoàn 1 kg tồn; công thức gốc 5 kg còn nguyên; lịch sử nêu lý do và thời gian | Chưa chạy |
| V13 | Ghi lần lượt Tiếp nhận, Phối trộn, Sấy, Đóng gói; tạo thành phẩm 3 kg | Không bỏ qua bước; bắt đầu sản xuất khóa điều chỉnh; thành phẩm không vượt 4 kg; còn lại trong mẻ 1 kg | Chưa chạy |
| V14 | Tra mã lô, mã mẻ, mã thành phẩm; chọn node; mở chi tiết sản xuất của mẻ V10 | Quan hệ xuôi/ngược đúng; panel đúng đối tượng; deep link chọn đúng mẻ; số đo thời gian có nhãn cục bộ | Chưa chạy |
| V15 | Cấp QR cho thành phẩm V13; mở URL trong cửa sổ riêng chưa đăng nhập; thu hồi và tải lại | QR tải được; dữ liệu công khai tối thiểu, không có hồ sơ QC/tài khoản; thu hồi làm liên kết không xem được | Chưa chạy |
| V16 | Lưu trữ rồi khôi phục lô mới, có lý do | Lô ẩn khỏi vận hành mặc định, có bộ lọc xem lưu trữ; lịch sử/quan hệ còn; khôi phục không tự duyệt lại | Chưa chạy |
| V17 | Admin đổi max độ ẩm sang 6, thêm boolean bắt buộc và số tùy chọn, thêm loại TEST_REPORT | Lưu cấu hình được; QC nhập được tiêu chí mới; bỏ số tùy chọn không lỗi; Gate không bỏ qua hồ sơ mới; duyệt cũ hết hiệu lực | Chưa chạy |
| V18 | Tạo nhà cung cấp và portal; mở portal riêng, gửi đề nghị; tiếp nhận hoặc từ chối trong app | Portal chỉ thấy nguồn cung của mình; app có yêu cầu chờ; xử lý xong đúng trạng thái; chấp nhận tạo lô chưa duyệt | Chưa chạy |
| V19 | Mở Notifications, đánh dấu đọc; Reports chọn kỳ, CSV và print preview | Badge/đã đọc đổi; các biểu đồ/bảng rỗng không lỗi; CSV tiếng Việt; bản in không bị sidebar che/cắt cột | Chưa chạy |
| V20 | Lưu nháp khi offline, đóng/mở lại trang lúc offline, online rồi đồng bộ | Bản nháp mang nhãn cục bộ và giữ dữ liệu; cold editor mở được; đúng tài khoản mới đồng bộ; trùng mã giữ lỗi để sửa; QC/Gate/blend không được gửi offline | Chưa chạy |
| V21 | Tổ chức test riêng: tạo nhân sự QC+Operator, đăng nhập; Admin khóa tài khoản | Nhân sự làm đúng cả hai vai trò; khóa kết thúc quyền truy cập; không dùng demo để nâng quyền tài khoản thật | Chưa chạy |
| V22 | Tab/Shift+Tab toàn luồng, Escape dialog, zoom và reduced motion | Focus nhìn rõ/không kẹt; nút thao tác chạm được; trạng thái có chữ/icon; label và lỗi đọc được; không tràn toàn trang | Chưa chạy |

## Bổ sung theo flow.md

| ID | Thao tác | Kết quả cần quan sát | Trạng thái |
|---|---|---|---|
| V23 | Xem KPI, count và trạng thái trên desktop/tablet/mobile | KPI không có icon; mọi badge không nền/viền, chữ đủ đọc; badge không bị cắt và count giãn theo section title; dấu chấm than ở trạng thái bị chặn | Chưa chạy |
| V24 | Trong tổ chức QA có ít nhất 23 lô, chọn 10/20/50/100; lọc khi đang ở trang cuối | Đúng giới hạn và tổng/khoảng dòng; đổi cỡ/lọc về trang hợp lệ; màu bốn loại trà đúng, tên loại vẫn đọc được | Chưa chạy |
| V25 | Dashboard → Bắt đầu kiểm soát → chọn một lô → Hủy; mở lại → Xác nhận; thử bấm liên tiếp | Hủy không đổi dữ liệu; xác nhận ghi đúng một lần, mở QC đúng lô; lô chuyển cần kiểm tra và mất duyệt hiện hành; Operator không thực hiện được | Chưa chạy |

## Điều kiện đóng E2

Ghi kết quả thật cho các ca trên, sửa lỗi chặn luồng chính hoặc phân quyền, chạy lại ca lỗi và test liên quan, rồi cập nhật [SPEC-CHECKLIST.md](SPEC-CHECKLIST.md) và [COMPLETION-PLAN.md](COMPLETION-PLAN.md). Chỉ đánh dấu nghiệm thu giao diện hoàn tất sau khi có bằng chứng trình duyệt; xuất bản và ERP thật có điều kiện riêng.
