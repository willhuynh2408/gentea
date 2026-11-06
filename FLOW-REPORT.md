# Đối chiếu điều chỉnh flow.md

Cập nhật nút theo yêu cầu tiếp theo: chữ “Bắt đầu kiểm soát” căn giữa theo toàn bộ chiều rộng; icon đổi thành ArrowRight, cố định bên phải. Modal và nghiệp vụ API giữ nguyên. 5 test UI, scoped lint, strict typecheck và build đều đạt cho chỉnh sửa này.

Ngày 06/11/2026. Tài liệu nguồn: [flow.md](flow.md). Người dùng đã xác nhận nút bắt đầu áp dụng cho **một lô được chọn**.

| Mục | Thay đổi đã thực hiện |
|---|---|
| KPI | Bỏ icon trong toàn bộ bốn card, giữ số liệu và liên kết lọc của card |
| Count pill / badge | Bỏ nền và viền, tăng font, min-height 32px, padding dọc 2px; count trong section title giãn theo chiều cao tiêu đề; có wrap khi thiếu chỗ |
| Trạng thái bị chặn | Dùng CircleAlert, giữ nhãn chữ và màu để dễ hiểu |
| Quy trình | Năm bước tĩnh không chứa hyperlink; thêm nút toàn chiều ngang và dấu chấm than bên phải |
| Bắt đầu kiểm soát | Modal chọn một lô, đúng câu xác nhận và nút Hủy/Xác nhận; khóa bấm lặp; thành công mở QC đúng lô |
| Backend | `POST /api/lots/:id/start-control`; quyền Admin/QC active được kiểm tra tại API và database; ghi sự kiện/audit bất biến, chuyển PENDING và thu hồi duyệt hiện hành |
| Lịch sử và kho | Giữ quyết định giữ lô, kết quả QC/duyệt và đầu vào mẻ cũ; không thay đổi tồn kho khi bắt đầu; QC đạt vẫn cần quyết định duyệt mới |
| Nhãn QC | Đạt / Không đạt / Cần kiểm tra |
| Phân trang | Mặc định 10; chọn 10/20/50/100; reset trang khi đổi lọc/kích thước; hiện tổng lô, số khớp và khoảng dòng |
| Màu trà | Ô long #8A6A37/#F8EED9, Shan Tuyết #698278/#F0F3F0, đen #8E4635/#F9E9E2, xanh #3D8451/#E8F4E8; dùng TeaIcon chung cho danh sách, chi tiết, QC, chọn phối trộn và truy xuất |

## Bằng chứng kiểm tra

- **71/71 test đạt**, bao gồm 5 ca database cho bắt đầu kiểm soát và 5 ca component/palette/handler mới. Component tests là SSR và mô phỏng handler, không phải browser automation.
- **24 kiểm tra HTTP start-control đạt**: auth, quyền, khác tổ chức, thu hồi duyệt/giữ lịch sử, lưu trữ, trùng lệnh và tranh chấp đồng thời.
- **373 kiểm tra HTTP nghiệp vụ cũ và 25 route SSR đạt** trên Worker local đã migrate `0005_aberrant_ego.sql`.
- Strict typecheck đạt; lint 0 lỗi, còn một cảnh báo font của App Router root layout đã có từ trước.
- Kiểm tra migration local xác nhận đủ bảng sự kiện và bốn trigger. Migration `0000`–`0004` được giữ nguyên.
- Review độc lập đã đóng toàn bộ phát hiện: [FLOW-REVIEW.md](FLOW-REVIEW.md).

Bản build đầu đạt. Lần build cập nhật CSS cuối gặp khóa thư mục `dist` do preview Worker đang chạy; đã dừng đúng preview do agent tạo và chạy lại build **đạt, exit 0**. Không xóa mã nguồn hoặc thay đổi dữ liệu để xử lý lỗi build.

## Thiết kế và giới hạn

Bản tham chiếu Superdesign cùng draft đã lên phiên bản 2: https://superdesign.dev/teams/83c8280d-e2a8-42f6-a62f-3f0177f8895c/projects/8802290d-f2d9-4aef-aa55-e0b0b8266d4a . Đây là hình minh họa thiết kế, không thay cho các tương tác/API của ứng dụng.

Quyết định UX và nguồn Mobbin/shadcn/Baymard: [ghi chú thiết kế](docs/superpowers/specs/2026-11-06-flow-design.md). Không tuyên bố các nguồn này đã user-test sản phẩm GIỮ LÔ. Visual/mobile/keyboard thực tế vẫn chưa được nghiệm thu vì công cụ browser không kết nối; kịch bản cần chạy nằm trong `BROWSER-QA.md`.

Bản điều chỉnh đã được native Sites xác nhận **succeeded** tại https://giu-lo-gentea-2026.fernymallard.chatgpt.site và đạt **22/22 kiểm tra hosted**, gồm bắt đầu QC một lô, audit, từ chối trùng lệnh, R2, QC/phê duyệt và phối nhiều lô. Quyền riêng tư của Site được giữ nguyên.

Bằng chứng lần xuất bản flow đầu tiên: source `80afa49289bbadaa12418cfaffdda702b26885a8`, deployment `appgdep_6aed55555fc48191ab3085d33381f65c`. Sau kiểm tra hosted, nhãn sự kiện hiển thị được Việt hóa thành “Bắt đầu kiểm soát” trong Dashboard/lịch sử/báo cáo/CSV; mã máy trong database không đổi và tìm kiếm lịch sử nhận cả nhãn lẫn mã. Bản nguồn tiếp theo đồng bộ các tài liệu kết quả và chỉnh sửa câu chữ này, giữ nguyên nghiệp vụ API đã kiểm thử.
