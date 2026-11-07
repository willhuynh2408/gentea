# Tiến độ GIỮ LÔ

## Loại bỏ Cloudflare — yêu cầu hiện hành 06/11/2026

Người dùng chọn thay database và file storage, giữ dữ liệu, SQL trigger, Release Gate và transaction tồn kho. Quyết định triển khai: Turso/libSQL tương thích SQLite + Vercel Blob private. Giữ schema/trigger hiện có thay vì đổi dialect và viết lại các điều kiện bảo vệ; thay hợp đồng D1 bằng Database độc lập nhà cung cấp. Không xóa dữ liệu nguồn; không chuyển dữ liệu thật khi chưa có credentials đích.

- [ ] Database adapter libSQL: prepared parameters, batch write atomic, lỗi constraint an toàn; test trên libSQL thật ở local.
- [ ] Công cụ migrate schema và dữ liệu: giữ rowid/thứ tự lịch sử, mật khẩu băm và quan hệ, không chạy lại side effect của trigger khi chép snapshot; xác minh số lượng và integrity.
- [ ] File adapter Blob private, chuyển tệp theo storage key cũ, xác minh digest và không công khai hồ sơ.
- [ ] Bỏ runtime/dependency/scaffolding Cloudflare khỏi app, giữ `dev/build/start` Next.js; cập nhật cấu hình và tài liệu.
- [ ] Kiểm thử hồi quy và luồng nghiệp vụ bằng adapter mới; build/lint/typecheck, smoke production và review độc lập.
- [ ] Chuyển dữ liệu live và xác minh trên Vercel khi có credentials; hiện `.env` không chứa credentials D1/R2 hoặc đích mới.

## Khắc phục build Vercel — 06/11/2026

Mục tiêu: chạy Next.js trên Node/Vercel mà không import runtime `cloudflare:workers`; giữ D1/R2 và các quy tắc QC/Gate/tồn kho hiện hành. Cách thực hiện: binding native theo request khi chạy Worker; adapter D1 REST và R2 S3 khi chạy Node. Secret chỉ đọc phía server. Không chuyển schema hoặc tự gửi dữ liệu đến storage chưa được cấu hình.

- [x] Viết kiểm thử runtime, batch D1 atomic/rollback, R2 có chữ ký, lỗi và cô lập request; xác nhận lỗi trước khi sửa.
- [x] Thêm adapter và nối API/Worker; giữ batch thành một yêu cầu, không tự retry giao dịch ghi.
- [x] Kiểm thử: 121/121 ca đạt, gồm 11 ca runtime/native binding/luồng nghiệp vụ; typecheck và `next build` đạt; lint 0 lỗi, 1 cảnh báo font có sẵn; smoke Next.js local đạt 28 kiểm tra HTTP. Review độc lập không có phát hiện chặn.
- [x] Ghi sáu biến môi trường bắt buộc, quyền D1/R2 và hướng dẫn redeploy trong `.env.example`, README và DEPLOYMENT. Build không cần credentials; API thiếu storage trả 503 an toàn.
- [ ] Người triển khai nhập credentials thật vào Vercel, bảo đảm D1 đã migrate và R2 đúng bucket, redeploy rồi kiểm thử Cloudflare/Vercel thật. Chưa có credentials hoặc bằng chứng deploy Vercel trong phiên này. Upload qua Vercel còn chịu giới hạn payload 4,5 MB của nền tảng.

Cập nhật 06/11/2026. Nguồn yêu cầu: [features.md](features.md), [design.md](design.md), [flow.md](flow.md). Checklist chi tiết: [SPEC-CHECKLIST.md](SPEC-CHECKLIST.md).

## Đã triển khai

- Luồng tạo lô → hồ sơ → QC → phê duyệt → phối trộn → sản xuất → thành phẩm → truy xuất; kiểm tra Gate, quyền, tổ chức và tồn kho ở backend/database.
- Quản lý nhà cung cấp, nhân sự nhiều vai trò, cấu hình QC/hồ sơ, thông báo, báo cáo, lưu trữ/khôi phục, điều chỉnh mẻ có lịch sử bất biến.
- QR/chia sẻ có thu hồi, cổng nhà cung cấp, bản nháp offline theo tài khoản, API key/import/export và outbox có chữ ký.
- Điều chỉnh theo flow: bắt đầu kiểm soát một lô có xác nhận/API/audit, phân trang 10/20/50/100, màu trà và trạng thái thống nhất. Nút bắt đầu có chữ căn giữa và biểu tượng mũi tên.
- Dọn nội dung demo/phát triển khỏi UI, bỏ màn hình chọn vai trò và banner thử, bỏ markup/CSS đã hết chức năng; giữ cảnh báo nghiệp vụ và cấu trúc layout/accessibility.
- Production dùng tài khoản thật. `/demo` chuyển về `/login`; dữ liệu thử chỉ bật bằng cấu hình server `GIU_ENVIRONMENT=test`. Chặn phiên, API key, portal, truy xuất và QR của tổ chức thử ở production; giữ dữ liệu/lịch sử cũ.

## Bằng chứng kiểm tra gần nhất

Các kết quả dưới đây thuộc checkout local trong đợt dọn production, trước khi dọn tài liệu:

| Kiểm tra | Kết quả |
|---|---|
| Unit/database/UI/offline/nội dung/cô lập production | 110/110 đạt |
| HTTP nghiệp vụ trong môi trường test | 550 kiểm tra đạt |
| HTTP production với tài khoản thật | 43 kiểm tra đạt |
| HTTP cô lập production/test | 7 ca, 28 kiểm tra HTTP đạt |
| Route SSR và API chưa đăng nhập | 25 route đạt; API trả 401 |
| Typecheck và build | Đạt |
| Lint | 0 lỗi; 1 cảnh báo font tại root layout |

Không coi kiểm tra SSR/HTTP là nghiệm thu trực quan trên trình duyệt. Báo cáo tạm và kế hoạch cũ đã được gộp vào tài liệu này; mã kiểm thử được giữ nguyên trong `tests/`.

## Việc còn lại

- [ ] Cập nhật phiên bản cache service worker cho nội dung offline vừa thay đổi; kiểm tra lại offline liên quan.
- [ ] Xuất bản bản dọn production lên Site hiện có, giữ quyền riêng tư; chạy `tests/hosted.integration.mjs` bằng tài khoản thật sau deploy. Bản dọn mới chưa được xuất bản.
- [ ] Làm mới source ZIP sau khi hoàn tất thay đổi.
- [ ] Nghiệm thu visual/mobile/keyboard theo [BROWSER-QA.md](BROWSER-QA.md). Browser access host không khả dụng; lần thử native bị dừng bằng Escape và chưa xác minh giao diện.
- [ ] Kiểm thử ERP khách hàng khi có endpoint. Người dùng xác nhận hiện chưa có; không gửi dữ liệu ra ERP.

Người dùng đã cho phép gửi nguồn lên Sites và xuất bản. Quyền mở Site công khai chưa được yêu cầu; giữ audience hiện có. Xem [DEPLOYMENT.md](DEPLOYMENT.md) cho bằng chứng các phiên bản đã xuất bản.
