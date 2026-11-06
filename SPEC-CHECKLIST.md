# Checklist đặc tả GIỮ LÔ

Cập nhật 06/11/2026. Nguồn: `features.md` và `design.md`. `[x]` nghĩa là đã có mã và bằng chứng kiểm tra nêu kèm; các mục cần môi trường bên ngoài được giữ riêng, không đánh dấu đạt thay.

## Luồng chính và P0

- [x] Website giới thiệu, About, Solution, đăng nhập; ba hình xem trước Dashboard/Gate/Traceability giữ mô tả quy trình, không hiển thị số liệu giả. `/demo` chuyển về đăng nhập.
- [x] Đăng ký tổ chức trống, đăng nhập lại, đăng xuất, thay mật khẩu và hủy phiên cũ; demo tách khỏi dữ liệu thật.
- [x] Dashboard: bốn KPI, phân bố trạng thái, danh sách cần xử lý, ngày nhập, hoạt động gần đây và liên kết hành động từ dữ liệu server.
- [x] Danh sách lô: tìm mã, lọc trà/nguồn/trạng thái/ngày, sắp xếp, phân trang, CSV và mở hồ sơ từ dòng.
- [x] Tạo/sửa lô có validation; lưu trữ và khôi phục có lý do, thu hồi duyệt; lịch sử không bị xóa.
- [x] Chi tiết lô: thông tin nguồn, khối lượng ban đầu/khả dụng, hồ sơ, QC, phê duyệt và lịch sử phân trang riêng.
- [x] Upload/download hồ sơ riêng tư, loại hồ sơ, PDF/PNG/JPEG, kiểm tra signature và giới hạn 5 MB; QC/Admin xác minh.
- [x] QC: ngưỡng độ ẩm cấu hình, cảm quan, tạp chất, tiêu chí boolean/số bổ sung, tùy chọn/bắt buộc; server tự tính kết quả và lưu phiên bản chính sách.
- [x] Release Gate dùng năm điều kiện; giải thích lỗi, xác nhận/lý do/người/thời gian; kiểm tra lại tại API và database.
- [x] Chặn API phối trộn trực tiếp khi chưa duyệt, hồ sơ thiếu/chưa xác minh, QC không đạt, giữ/lưu trữ lô hoặc hết kho.
- [x] Phối nhiều lô, tỷ lệ tự tính, gram nguyên, giới hạn khối lượng; đầu vào/tồn kho/audit cùng giao dịch và rollback khi lỗi.
- [x] Điều chỉnh mẻ thành phiên bản bất biến; bù trừ chênh lệch tồn kho, kiểm tra gate phần tiêu thụ mới, khóa revision cũ và khóa sau khi bắt đầu sản xuất.
- [x] Truy xuất xuôi/ngược: nguyên liệu → mẻ → thành phẩm, tìm mã, xử lý trùng mã giữa loại đối tượng, sơ đồ và panel hồ sơ.
- [x] Giữ quan hệ gốc, mọi phiên bản, quyết định phê duyệt tại thời điểm dùng; thay đổi trạng thái hiện tại không mất lịch sử.
- [x] Audit tạo/sửa lô, hồ sơ, QC, phê duyệt/giữ, tiêu thụ, điều chỉnh, sản xuất, cấu hình, nhân sự, đối tác và chia sẻ; lịch sử quan trọng bất biến.

## P1 và Pilot

- [x] Nhà cung cấp: tạo/sửa, tìm, lưu trữ/khôi phục, vùng và liên hệ; dữ liệu theo tổ chức.
- [x] Nhân sự: tạo tài khoản, nhiều vai trò, sửa tên/quyền, khóa/mở; hủy phiên khi đổi quyền; bảo vệ Admin cuối cùng và tự khóa.
- [x] Kiểm tra quyền hiện hành trong giao dịch ghi để ngăn thao tác của Admin đã bị hạ quyền trong lúc xử lý.
- [x] Cấu hình tổ chức, ngưỡng QC, bộ tiêu chí và loại hồ sơ bắt buộc; thay chính sách yêu cầu QC/phê duyệt lại.
- [x] Notification center: việc cần xử lý, liên kết đúng hồ sơ, số chưa đọc, đánh dấu từng mục/tất cả theo người dùng.
- [x] Báo cáo khoảng ngày: tồn kho, lô/mẻ, xu hướng QC, chất lượng nguồn cung, hồ sơ, truy xuất, thao tác bị chặn và người thao tác.
- [x] Xuất CSV có chống công thức bảng tính; bản in báo cáo. Hoạt động báo cáo lấy trực tiếp toàn kỳ theo ngày UTC+7, không bị giới hạn 300 dòng của Dashboard.
- [x] KPI nguyên liệu đã qua kiểm soát tính trên các lô đã dùng và bằng chứng duyệt lịch sử. Thời gian tra cứu cục bộ được đo đến khung hình tiếp theo, có nhãn giới hạn phép đo.

## P2 và Expansion

- [x] QR thật dạng SVG và trang truy xuất công khai theo token; tạo/thu hồi chủ động, không công khai tệp QC/tài khoản/liên hệ nội bộ; chia sẻ thành phẩm không lộ thành phẩm cùng mẻ khác.
- [x] Cổng nhà cung cấp theo liên kết có hạn; đổi/thu hồi; gửi đề nghị, người vận hành kiểm tra rồi tiếp nhận/từ chối, cạnh tranh quyết định không tạo lô mồ côi.
- [x] ERP/API: API key hash với READ/IMPORT, thu hồi, nhập CSV/JSON có xem trước, validation và atomic import; xuất snapshot hiện hành theo tổ chức.
- [x] Outbox bền vững, gửi HTTPS có chữ ký HMAC, idempotency, lease, giới hạn lần thử và không theo redirect; gửi là hành động rõ ràng của người dùng.
- [x] Ngoại tuyến: IndexedDB theo tổ chức/người dùng, tạo/sửa/xóa bản nháp, trình nhập lạnh từ service worker, đồng bộ rõ ràng, giữ lỗi/trùng mã và không tự gửi lại mù quáng.
- [x] Service worker không cache SSR/API/hồ sơ riêng tư; QC/phê duyệt/phối trộn vẫn cần server.
- [x] Bốn công đoạn thực tế theo thứ tự: tiếp nhận → phối trộn → sấy → đóng gói; thành phẩm không vượt khối lượng còn lại; người/thời gian/ghi chú bất biến.

## Thiết kế và điều kiện nghiệm thu

- [x] Màu xanh trà/trắng kem, Be Vietnam Pro và font dự phòng; icon/nhãn chữ cho trạng thái, card/form/table chung.
- [x] Sidebar 248px, topbar, breadcrumb, tài khoản/thông báo; drawer mobile, bảng cuộn, KPI responsive, focus/skip link, modal native và trạng thái loading/lỗi/trống/toast.
- [x] TypeScript strict, kiểm tra phía server, cô lập tổ chức, file riêng tư, transaction và database constraints. D1/R2 được dùng thay kiến trúc Supabase gợi ý.
- [x] Luồng API xuyên suốt, quyền/tổ chức/CSRF, race/tồn kho, thu hồi duyệt và hồi quy được kiểm thử tự động; xem [COMPLETION-PLAN.md](COMPLETION-PLAN.md).
- [ ] Nghiệm thu visual/keyboard/mobile trên browser thật: công cụ báo `The browser access host is unavailable`. CSS và test SSR không thay thế bước này.
- [ ] Xác minh với endpoint ERP thực của doanh nghiệp: người dùng xác nhận chưa có endpoint thử nghiệm; adapter được kiểm thử bằng mock, chưa gửi dữ liệu tới ERP thật.
- [x] Xuất bản hosted: native Sites xác nhận thành công ngày 06/11/2026; giữ quyền riêng tư hiện có. 19 kiểm tra HTTP trên hosted đã đạt, gồm HTTPS/phiên/D1/R2/Gate/phối nhiều lô/tồn kho/truy xuất. Xem `DEPLOYMENT.md`.

Không triển khai blockchain, phòng kiểm nghiệm, chứng nhận pháp lý hay ERP toàn diện: hai tài liệu xác định chúng ngoài phạm vi. Không bịa kết quả pilot hoặc số liệu cải thiện hiệu suất người dùng.

## Điều chỉnh flow.md — 06/11/2026

- [x] KPI bỏ icon; count/badge phẳng, tăng chữ/chiều cao và CircleAlert cho bị chặn.
- [x] Quy trình tĩnh; nút toàn chiều ngang, modal chọn một lô và xác nhận gọi API có quyền/audit.
- [x] Nhãn QC, phân trang 10/20/50/100 và tổng/khoảng dòng.
- [x] Bốn palette đúng mã màu, TeaIcon chung trên các màn hình nguyên liệu.
- [x] Test database/UI/handler, HTTP mới và hồi quy; review độc lập. Bằng chứng gần nhất tại [COMPLETION-PLAN.md](COMPLETION-PLAN.md).
- [x] Native Sites xác nhận bản flow đã xuất bản thành công; 22/22 kiểm tra hosted đạt. Xem [DEPLOYMENT.md](DEPLOYMENT.md); bản dọn production tiếp theo chưa xuất bản.
