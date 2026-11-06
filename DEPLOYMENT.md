# GIỮ LÔ — bằng chứng xuất bản

Đợt cập nhật `flow.md` đã được native Sites xác nhận thành công ngày 06/11/2026, giữ nguyên URL/quyền riêng tư và đạt 22 kiểm tra hosted. Source đầu của đợt: `80afa49289bbadaa12418cfaffdda702b26885a8`, deployment `appgdep_6aed55555fc48191ab3085d33381f65c`. Bảng bên dưới ghi lần xuất bản đầu tiên của toàn dự án. Bản dọn production/tài khoản thật mới nhất vẫn ở local, chưa xuất bản; xem [COMPLETION-PLAN.md](COMPLETION-PLAN.md).

Ngày: **06/11/2026**, múi giờ Asia/Bangkok.

- URL: **https://giu-lo-gentea-2026.fernymallard.chatgpt.site**
- Quyền truy cập: **owner-private**, giữ nguyên cấu hình Site hiện có. Xuất bản không đồng nghĩa mở cho mọi người; chủ sở hữu đăng nhập qua cổng Sites và có thể vào demo/tài khoản của ứng dụng.
- Người dùng đã cho phép gửi mã nguồn lên Sites và xuất bản. Không gửi dữ liệu ERP hoặc tệp vận hành local.

## Lần xuất bản đầu tiên được xác nhận

| Trường | Giá trị |
|---|---|
| Site ID | `appgprj_6aebd0d5c10481918dd53dc604f2845d` |
| Phiên bản đầu | `1` |
| Source commit | `604cc0402ae84f6cadd9f252a0a05336a49df755` |
| Version ID | `appgprj_6aebd0d5c10481918dd53dc604f2845d~appgver_92ef4667bb148191918f92dc80ffaa63` |
| Deployment ID | `appgdep_6aed39288e788191a16f536b0c1891f5` |
| Trạng thái native | `succeeded` |

Kho nguồn được đồng bộ qua helper chính thức Sites, cùng Site ID; archive deployment xuất từ checkout đã push. Database local, upload, dependency và token không được gửi trong source repository. Việc thiết lập tin cậy Git chỉ áp dụng tạm thời cho đúng checkout trong tiến trình helper, không sửa cấu hình Git toàn máy.

## Kiểm thử trên bản hosted

Phiên bản trước của `tests/hosted.integration.mjs` chạy đạt **19/19 yêu cầu HTTPS**, với token truy cập Site truyền qua stdin ẩn và chỉ gửi đến đúng origin của Site. Lần kiểm tra lịch sử này dùng một tổ chức demo riêng. Script hiện tại đã chuyển sang tài khoản thật và cần chạy lại sau khi xuất bản bản dọn production.

Đã xác minh: 5 trang SSR; API chưa có phiên trả 401; cookie phiên có HttpOnly, SameSite=Strict và Secure; D1 tạo/đọc dữ liệu; R2 upload/download hồ sơ; từ chối phê duyệt khi thiếu hồ sơ; xác minh hồ sơ, QC và phê duyệt; mẻ hai lô trừ đúng tồn kho, giữ đầu vào và audit; đăng xuất chặn truy cập lại.

Các tài liệu closeout và smoke test được đồng bộ trong phiên bản tiếp theo; mã ứng dụng và build output giữ nguyên so với phiên bản đã kiểm thử hosted này. Bảng trên ghi bằng chứng lần xuất bản đầu, không giả định đó luôn là phiên bản mới nhất của Site.

## Còn chưa xác minh

- Visual/mobile/keyboard thật: browser access host không hoạt động; lần thử native gần nhất bị dừng bằng Escape. Xem 25 ca trong [BROWSER-QA.md](BROWSER-QA.md).
- ERP khách hàng: người dùng xác nhận chưa có endpoint thử nghiệm. Adapter API/import/export/outbox đã kiểm thử, chưa có kết nối ERP thực.

Không coi kết quả native deployment hay HTTP smoke là bằng chứng thay cho hai mục này.

## Cấu hình Vercel

`vercel.json` trong thư mục ứng dụng chọn framework Next.js, build bằng `npm run build` và output `.next`. Trong Vercel, Root Directory phải là thư mục chứa `package.json` và `vercel.json`: chọn `giu-lo` nếu repository chứa cả thư mục cha, hoặc `.` nếu repository bắt đầu ngay tại ứng dụng. Xóa giá trị `.output` trong Output Directory của Project Settings; để Next.js default hoặc dùng `.next` như cấu hình trong repository.

Thay đổi cấu hình này xử lý thư mục output; backend hiện vẫn phụ thuộc `cloudflare:workers` và binding D1/R2. Chạy Next.js trên Vercel cần điều chỉnh lớp truy cập backend/storage hoặc kết nối đến backend Cloudflare phù hợp. Chưa có bằng chứng build/deploy Vercel thành công; không coi thay đổi ba script Next.js hoặc thư mục output là hoàn tất chuyển nền tảng.
