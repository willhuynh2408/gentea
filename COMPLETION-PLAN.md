# Tiến độ GIỮ LÔ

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
