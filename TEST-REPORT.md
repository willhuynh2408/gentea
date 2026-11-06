# Báo cáo kiểm thử GIỮ LÔ

Đợt điều chỉnh mới nhất theo `flow.md`: **71 test unit/DB/UI, 24 kiểm tra HTTP start-control, 373 hồi quy nghiệp vụ, 25 route SSR và 22 kiểm tra hosted đạt**. Typecheck đạt; lint 0 lỗi, còn 1 cảnh báo font có sẵn; build cuối đạt. Review không còn phát hiện mở. Chi tiết: [FLOW-REPORT.md](FLOW-REPORT.md). Các bảng dưới lưu cả bằng chứng của phiên bản nền trước đợt chỉnh flow; không coi test SSR là visual QA.

Cập nhật **06/11/2026**, đối chiếu `features.md`, `design.md` và `COMPLETION-PLAN.md`.

## Kết quả

Luồng tạo lô → hồ sơ → QC cấu hình → phê duyệt → phối trộn → công đoạn → thành phẩm → truy xuất đã có backend và tương tác UI. Các module P0/P1/P2 được đối chiếu tại [SPEC-CHECKLIST.md](SPEC-CHECKLIST.md). Không tuyên bố nghiệm thu visual/mobile hoặc kết nối ERP thực khi chưa có bằng chứng.

## Kiểm thử đã thực thi trên phiên bản cuối

| Kiểm tra | Kết quả | Bằng chứng/phạm vi |
|---|---|---|
| `npm.cmd test` | **61/61 đạt** | SQLite/D1 guards, rollback, tồn kho, vai trò, session race, migration splitter, cấu hình/quyền, điều chỉnh/sản xuất, CSV/ERP/outbox mock, offline/service worker và SSR public components |
| `npm.cmd run typecheck` | **Đạt** | TypeScript strict; request JSON dùng unknown và validation, dữ liệu nghiệp vụ có kiểu |
| `npm.cmd run lint` | **0 lỗi, 1 cảnh báo** | Cảnh báo quy tắc font `no-page-custom-font` với khai báo tại App Router root layout; không tắt lint toàn dự án |
| Sites build helper → `npm.cmd run build` | **Đạt, exit 0** | Vinext client/RSC/SSR/Worker bundle; kiểm tra runtime tiếp theo trên bản build |
| `tests/api.integration.mjs` | **373 kiểm tra HTTP đạt** | Luồng chính, upload/verify/QC/gate/blend, tenant/role/CSRF, tranh chấp kho, thu hồi duyệt, 305 thay đổi audit và lịch sử lô phân trang |
| `tests/auth.integration.mjs` | **20 kiểm tra HTTP đạt** | Tổ chức thật, hash mật khẩu, đăng nhập lại, nhân sự, đổi mật khẩu và tách demo |
| `tests/management.integration.mjs` | **24 kiểm tra HTTP đạt** | Nhà cung cấp/portal/intake, chính sách mới thu hồi QC/duyệt, tiêu chí QC, báo cáo, thông báo và quyền; tỷ lệ kiểm soát giữ bằng chứng lịch sử |
| `tests/completion.integration.mjs` | **3/3 case, 101 kiểm tra HTTP đạt** | Hồ sơ cấu hình, custom QC, revision và bù kho, khóa revision/stage/order/mass, thành phẩm, QR/redaction/revoke/cross-tenant, portal rotation và 5 vòng accept/reject race không lô mồ côi, nhiều vai trò/khóa, API key READ/IMPORT/revoke, import atomic |
| `tests/worker-errors.integration.mjs` | **8 yêu cầu từ chối liên tiếp đạt** | Đúng 403, các kết nối sau tiếp tục hoạt động |
| `tests/routes.integration.mjs` | **25 route SSR + API 401 đạt** | Các trang public/quản trị/sản xuất/offline/integration trả HTML tiếng Việt, không nhúng hash nhạy cảm; API dữ liệu vẫn yêu cầu đăng nhập |
| `tests/hosted.integration.mjs` | **19 kiểm tra HTTP hosted đạt** | HTTPS, 5 trang SSR, API yêu cầu phiên, cookie HttpOnly/Strict/Secure, D1 demo/tạo lô, R2 upload/download/xác minh, chặn duyệt thiếu hồ sơ, QC/duyệt hợp lệ, phối nhiều lô/trừ kho/quan hệ/audit và đăng xuất |

Toàn bộ các bộ HTTP trong bảng đã chạy lại đạt trên **Worker từ bản build tại `127.0.0.1:8788`**, dùng D1/R2 local đã migrate `0000`–`0004`. Các test tự tạo tổ chức QA riêng; không sửa tổ chức đang mở của người dùng. Các bộ nghiệp vụ/auth/quản trị/mở rộng cũng chạy đạt trên dev server `127.0.0.1:5173` trong quá trình tích hợp.

`node:sqlite` hiện báo experimental, Wrangler phụ thuộc `punycode` có deprecation warning; không có test thất bại do các cảnh báo này. Thông báo Vinext chưa phân loại được một số route bằng static analysis được kiểm tra bổ sung bằng 25 route runtime.

## Những lỗi đã tìm và sửa

- Release Gate được bảo vệ tại API và database; đầu vào thứ hai lỗi làm rollback toàn bộ mẻ, tránh trừ kho dở dang.
- QC/hồ sơ/nguồn hoặc chính sách mới thu hồi quyền sử dụng hiện hành; mẻ cũ giữ tham chiếu phê duyệt lịch sử.
- Race đổi mật khẩu không tạo phiên bằng hash đã cũ. Race hạ quyền Admin không cho tự cấp lại quyền hoặc sửa cấu hình trong giao dịch đang chạy.
- Chấp nhận/từ chối cùng một đề nghị chỉ ghi nhận một quyết định; giao dịch thua không để lại lô mồ côi.
- Dữ liệu chia sẻ thành phẩm chỉ chứa thành phẩm được chọn; không lộ các thành phẩm cùng mẻ, hồ sơ QC hoặc tài khoản nội bộ.
- Sinh mã tiêu chí QC đúng giới hạn API; UI nhập các tiêu chí cấu hình và dùng đúng ngưỡng hiện hành; hồ sơ QC hiển thị phiên bản và giá trị cũ.
- Liên kết sản xuất chọn đúng mẻ; ngày bằng chứng công thức sau điều chỉnh dùng thời điểm phiên bản tương ứng, giữ riêng snapshot gốc.
- Báo cáo truy vấn lịch sử theo toàn kỳ UTC+7, không lọc từ 300 sự kiện mới nhất. Test tái hiện 305 sự kiện mới hơn và sự kiện sát ranh giới ngày đã RED trước, GREEN sau sửa.
- Từ chối quyền sớm vẫn đọc/hủy phần body có giới hạn để không gây lỗi 503 cho yêu cầu Worker tiếp theo.
- Bộ test SSR phân giải đúng file `ui.tsx`, thay vì đọc nhầm thư mục `ui`.

Review độc lập F1–F5 và bản đồ yêu cầu: [SPEC-AUDIT.md](SPEC-AUDIT.md). Hai câu chữ còn được nhắc trong thời điểm review (ngưỡng 7% cố định ở lịch sử QC và nhãn metric lỗi dấu) cũng đã được sửa.

## Các giới hạn còn mở

1. **Browser visual/mobile/keyboard:** công cụ trả `The browser access host is unavailable`; lần native approval ở phiên trước timeout. Đã có CSS responsive, label, focus, native dialog, drawer trap/inert, reduced motion và các test SSR/offline; chưa có ảnh chụp QA hay xác nhận tương tác trên browser thật. Không dùng kết quả HTTP thay cho mục này.
2. **ERP khách hàng:** API/import/export/outbox đã hoạt động và có kiểm thử; HMAC, lease, idempotency và redirect được thử bằng mock fetch. Chưa có endpoint/credentials khách hàng và chưa gửi payload thực ra ngoài.
Hosted đã được native Sites xác nhận **succeeded** ngày 06/11/2026 tại `https://giu-lo-gentea-2026.fernymallard.chatgpt.site`. Người dùng đã cho phép gửi nguồn và xuất bản; quyền riêng tư hiện có được giữ nguyên. 19 kiểm tra HTTPS trên bản hosted đã chạy đạt, dùng dữ liệu demo QA riêng, không gửi payload tới ERP. Chi tiết lần triển khai đầu tiên: `DEPLOYMENT.md`.

Tiếp tục cùng ngày: đã kiểm tra lại 25 route SSR và API 401 trên Worker local, đều đạt. Browser host và native Computer Use pipe vẫn không khả dụng. Kịch bản nghiệm thu 22 ca được chuẩn bị tại `BROWSER-QA.md`, chưa đánh dấu ca browser nào đạt. Người dùng xác nhận chưa có endpoint ERP thử nghiệm.

Smoke test hosted được điều chỉnh để giữ cookie `giu_session` theo tên khi cổng Sites đồng thời đặt cookie riêng, và chấp nhận đúng status `201` của API tạo quyết định. Đây là sửa bộ kiểm thử; không thay đổi logic ứng dụng đã deploy. Bản chạy hoàn chỉnh sau sửa đạt 19/19; syntax check và scoped ESLint của script cũng đạt.

Ba hình xem trước trên website là SVG giao diện do dự án tạo, có nhãn minh họa; không trình bày chúng như screenshot nghiệm thu. Thời gian tra cứu hiển thị là phép đo cục bộ đến frame tiếp theo, không phải thời gian hoàn thành công việc của người dùng hay kết quả pilot. Các ngưỡng QC mặc định không phải tiêu chuẩn pháp lý.
