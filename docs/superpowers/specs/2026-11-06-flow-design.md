# Điều chỉnh GIỮ LÔ theo flow.md

Nguồn thiết kế: `flow.md` do người dùng cung cấp. Phạm vi API đã được người dùng xác nhận: **một lô được chọn**, không tạo đợt hàng loạt. Giữ React/Vinext, D1/R2 và quyền truy cập Site hiện có.

## Phương án và quyết định

Hai phạm vi được đưa ra: bắt đầu cho một lô hoặc tạo đợt cho mọi lô đang chờ. Người dùng chọn một lô. Triển khai trực tiếp các thay đổi UI cụ thể trong flow.md; không đổi cấu trúc dữ liệu QC/phê duyệt/tồn kho hiện hành.

## Giao diện

- Dashboard: bỏ mọi icon trong bốn KPI card, giữ số liệu và liên kết của card. Count pill và mọi badge không nền/viền, tăng chữ; phần label tối thiểu 32px với padding dọc 2px, giãn theo section title và xuống dòng khi cần.
- Badge bị chặn dùng CircleAlert. QC hiển thị Đạt / Không đạt / Cần kiểm tra.
- Quy trình năm bước là nội dung tĩnh, không có hyperlink trên icon. Nút toàn chiều ngang “Bắt đầu kiểm soát”, CircleAlert bên phải, có khoảng đệm và đường phân cách trên vùng hành động.
- Modal có câu “Bạn có chắc chắn muốn bắt đầu kiểm soát không?”, select lô rõ ràng, Hủy/Xác nhận. Chỉ Admin/QC bắt đầu được; trường hợp không có lô hoặc không có quyền có thông báo cụ thể. Sau thành công mở QC đúng lô.
- Danh sách lô mặc định 10, chọn 10/20/50/100, reset trang khi đổi lọc hoặc kích thước trang; hiện tổng lô và số khớp bộ lọc.
- Icon lá theo loại trà: Ô long #8A6A37/#F8EED9; Shan Tuyết #698278/#F0F3F0; Trà đen #8E4635/#F9E9E2; Trà xanh #3D8451/#E8F4E8. Loại khác dùng màu thương hiệu. Dùng thành phần chung trên các màn hình có nguyên liệu.

## API và lịch sử

`POST /api/lots/:id/start-control` ghi sự kiện bất biến theo tổ chức/người/thời gian. Giao dịch chuyển QC sang PENDING và thu hồi quyền sử dụng hiện hành, giữ quyết định giữ lô nếu có. Không xóa kết quả QC/phê duyệt hoặc quan hệ mẻ cũ. Chỉ QC/Admin hiện đang active; database kiểm tra lại quyền tại thời điểm ghi. Lô đã lưu trữ, khác tổ chức hoặc đang PENDING bị từ chối. Hai yêu cầu đồng thời chỉ tạo một sự kiện/audit. QC kết thúc vẫn dùng API hiện có và cần phê duyệt mới trước phối trộn.

## Nghiệm thu

Đối chiếu từng dòng flow.md; kiểm tra quyền/tenant/race, thu hồi duyệt và giữ lịch sử. Kiểm tra các lựa chọn phân trang và màu/icon/nhãn qua component render; typecheck, lint và build. Chạy HTTP xuyên suốt và xuất bản Site đã được cho phép. Browser visual tiếp tục là mục chưa xác minh nếu công cụ vẫn không kết nối.

## Tham khảo

- Mobbin: https://mobbin.com/blog/what-good-dashboard-design-looks-like — bố cục phân cấp thông tin dashboard.
- shadcn/ui Alert Dialog: https://ui.shadcn.com/docs/components/base/alert-dialog — tách nội dung, hành động hủy và xác nhận rõ ràng.
- Baymard: https://baymard.com/blog/number-of-items-loaded-by-default — cân nhắc mật độ và cơ chế tải danh sách; giữ yêu cầu phân trang cụ thể của người dùng cho bảng vận hành B2B.

Các tham khảo định hướng quyết định UX; không phải tuyên bố đã thực hiện user testing của Mobbin/Baymard trên ứng dụng này.
