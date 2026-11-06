1. Tổng quan
- xóa icon trong các kpi card
- span count pill: một span không border, không background, height (bằng cả section tiel với 2px padding) và font size to lên
- về badge danger: xóa backhground và border. đổi bị chặn icon thành icon dấu chấm than
- phần quy trình kiểm soát: cho một button với fullwidth và một ít padding ở border dưới của span, với nội dung: "bắt đầu kiểm soát" và icon dấu chấm than ở bên phải. Khi click vào button sẽ mở ra một modal với nội dung: "Bạn có chắc chắn muốn bắt đầu kiểm soát không?" và 2 button: "Hủy" và "Xác nhận". Khi click vào "Xác nhận" sẽ gọi API để bắt đầu kiểm soát. Xóa các hyperlink trong các icon.

2. Quản lí lô trà
- Thay QC check thafh đạt/ không đạt/ cần kiểm tra.
- span badge success: xóa background và border
- cho phép chọn số lô hiển thị trong 1 trang (10, 20, 50, 100) và hiển thị tổng số lô trà

Thiết kế UI/UX

1. Color patelete cho các loại trà
- ô long: Leaf #8A6A37, Background #F8EED9
-Trà Shan Tuyết: leaf	#698278 (Silver Sage);bg color #F0F3F0 (Misty White)
-Trà Đen	#8E4635 (Copper Brown)	#F9E9E2 (Soft Peach)
-Trà Xanh	#3D8451 (Jade Green)	#E8F4E8 (Light Mint)
- tất cả span badge: xóa background và border, font size to lên, height bằng cả section title với 2px padding

Tổng quan:
- Tham khảo các nguồn reference về mẫu thiết kế: mobbin
- tham khảo compoentn shadcn/ui
- tham khảo baymard để testing và đưa ra quyết định cho việc sử dụng UX