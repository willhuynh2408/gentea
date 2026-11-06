# DESIGN.md — GIỮ LÔ
## Website & Application Design Specification — Extended Version

**Project:** GIỮ LÔ  
**Product Type:** B2B Tea Lot Management Platform  
**Design Direction:** Modern Agricultural SaaS  
**Primary Language:** Vietnamese  
**Primary Devices:** Desktop, Tablet, Mobile

---

# 1. Product Vision

GIỮ LÔ là một nền tảng quản lý lô trà giúp các cơ sở chế biến, hợp tác xã và doanh nghiệp trà kiểm soát nguyên liệu trước khi đưa vào sản xuất.

Website cần truyền tải ba giá trị:

**Transparency — Control — Traceability**

- **Transparency:** Mỗi lô trà có thông tin và hồ sơ rõ ràng.
- **Control:** Lô chưa được phê duyệt không thể sử dụng trong quy trình phối trộn trên hệ thống.
- **Traceability:** Mỗi mẻ phối trộn có thể truy ngược về các lô nguyên liệu đầu vào.

### Core Product Statement

**Every tea lot matters.**

GIỮ LÔ không chỉ giúp lưu trữ dữ liệu mà còn hỗ trợ doanh nghiệp quyết định khi nào một lô trà được phép sử dụng.

---

# 2. Overall Design Direction

## 2.1. Visual Identity

Thiết kế kết hợp giữa:

- Sự tự nhiên và truyền thống của ngành trà Việt Nam.
- Tính minh bạch, chính xác của hệ thống quản lý chất lượng.
- Trải nghiệm tối giản của các sản phẩm SaaS hiện đại.

### Design Keywords

**Minimal — Organic — Trustworthy — Functional — Premium**

Giao diện không nên giống website bán trà thương mại điện tử.

Thay vào đó, GIỮ LÔ phải tạo cảm giác của một công cụ quản lý chuyên nghiệp, dễ sử dụng và đáng tin cậy.

## 2.2. Color System

| Design Token | Hex Code | Usage |
|---|---|---|
| Primary Dark | #173D32 | Sidebar, headings, primary buttons |
| Primary | #2F654C | Navigation, interactive elements |
| Primary Light | #E8F1EA | Selected states, soft backgrounds |
| Cream | #F8F7F2 | Main background |
| White | #FFFFFF | Cards, forms, tables |
| Tea Gold | #C6A66A | Brand accents |
| Text Primary | #20342B | Main content |
| Text Secondary | #64736B | Descriptions |
| Border | #E2E8E2 | Dividers, input borders |
| Success | #237A50 | Released lots |
| Warning | #B76A18 | Pending lots |
| Danger | #B42318 | Blocked lots |

### Color Usage Rules

- Xanh đậm dùng cho nhận diện thương hiệu và điều hướng.
- Nền trắng kem giúp giao diện nhẹ và dễ đọc.
- Vàng trà chỉ dùng làm điểm nhấn.
- Màu đỏ chỉ dùng cho lỗi, cảnh báo nghiêm trọng hoặc lô bị chặn.
- Trạng thái phải luôn có nhãn chữ, không chỉ dựa vào màu.

---

# 3. Typography & Spacing

## Typography

**Primary Font:** Be Vietnam Pro  
**Fallback:** Inter, Arial, sans-serif

| Element | Size | Weight |
|---|---|---|
| Hero Heading | 52px | 700 |
| Page Heading | 30px | 700 |
| Section Heading | 22px | 600 |
| Card Heading | 17px | 600 |
| Body | 15px | 400 |
| Table Text | 14px | 400 |
| Caption | 12px | 400 |

## Spacing System

Sử dụng hệ thống khoảng cách 8px:

- 4px — Khoảng cách rất nhỏ
- 8px — Giữa icon và text
- 16px — Giữa các thành phần trong card
- 24px — Padding tiêu chuẩn
- 32px — Khoảng cách giữa các section
- 48px — Khoảng cách lớn

## Border Radius

- Input: 8px
- Button: 10px
- Card: 14px
- Modal: 16px
- Status badge: 999px

## Shadows

Sử dụng bóng đổ nhẹ. Ưu tiên đường viền mỏng và khoảng trắng thay vì hiệu ứng nổi quá mạnh.

---

# 4. Information Architecture

Hệ thống gồm hai khu vực độc lập.

## A. Marketing Website

**Mục tiêu:** Giúp người xem hiểu GIỮ LÔ và trải nghiệm demo.

Cấu trúc:

- Home
- The Problem
- Our Solution
- How It Works
- Product Preview
- About GIỮ LÔ
- Login / Try Demo

## B. Management Application

**Mục tiêu:** Quản lý vận hành lô trà.

Sidebar navigation:

**Overview**
- Dashboard

**Operations**
- Quản lý lô trà
- Kiểm tra chất lượng
- Release Gate
- Phối trộn

**Insights**
- Truy xuất nguồn gốc
- Báo cáo

**System**
- Quản lý nhà cung cấp
- Người dùng
- Cài đặt

Navigation phải nhất quán trên toàn bộ ứng dụng.

---

# 5. Marketing Website Design

## 5.1. Hero Section

### Layout

Thiết kế hai cột trên desktop.

**Left Column — 55%**

Eyebrow:

TEA SUPPLY CHAIN MANAGEMENT

Headline:

**Mỗi lô trà đều có nguồn gốc. GIỮ LÔ giúp bạn kiểm soát hành trình ấy.**

Supporting Text:

Nền tảng quản lý lô trà giúp doanh nghiệp theo dõi nguồn gốc, kiểm tra điều kiện chất lượng và kiểm soát nguyên liệu trước khi phối trộn.

Primary CTA:

**Trải nghiệm Demo**

Secondary CTA:

**Khám phá giải pháp**

**Right Column — 45%**

Hiển thị mockup Dashboard GIỮ LÔ với:

- Thẻ trạng thái lô.
- Danh sách nguyên liệu.
- Cảnh báo hồ sơ thiếu.
- Biểu tượng xác nhận phê duyệt.

Có thể sử dụng hình ảnh đồi chè làm background rất nhẹ, không che khuất nội dung.

## 5.2. Problem Section

Heading:

**Khi nhiều lô trà cùng đi vào sản xuất, việc kiểm soát trở nên phức tạp hơn.**

Ba vấn đề:

**01. Thông tin phân tán**

Hồ sơ nguồn gốc và kết quả kiểm tra có thể nằm ở nhiều nơi.

**02. Khó kiểm soát trạng thái lô**

Nhân sự cần biết nguyên liệu nào đã đủ điều kiện sử dụng.

**03. Truy xuất sau phối trộn**

Cần duy trì liên kết giữa từng lô đầu vào và mẻ thành phẩm.

## 5.3. Solution Section

Heading:

**Một hệ thống. Một quy trình kiểm soát rõ ràng.**

Bốn bước:

1. Ghi nhận lô trà.
2. Kiểm tra hồ sơ và chất lượng.
3. Phê duyệt trước phối trộn.
4. Truy xuất quan hệ lô.

Mỗi bước có icon, tiêu đề ngắn và mô tả một câu.

## 5.4. Product Preview

Hiển thị ba ảnh giao diện:

- Dashboard
- Release Gate
- Traceability

Mỗi ảnh cần kèm mô tả giá trị sử dụng.

## 5.5. Final CTA

Heading:

**Bắt đầu kiểm soát từ từng lô trà.**

Button:

**Khám phá GIỮ LÔ**

---

# 6. Application Shell

## Desktop Layout

### Sidebar

Width: 248px.

Background: Primary Dark.

Sidebar gồm:

- Logo GIỮ LÔ.
- Nhóm navigation.
- Trạng thái mục đang chọn.
- Tên tổ chức.
- User profile ở cuối.

### Topbar

Height: 72px.

Hiển thị:

- Breadcrumb.
- Page title.
- Nút thao tác chính.
- User avatar.

### Main Content

Background: Cream.

Maximum content width: 1440px.

Padding desktop: 32px.

Tất cả bảng dữ liệu và form sử dụng card nền trắng.

## Mobile Layout

- Sidebar chuyển thành drawer.
- Topbar thu gọn.
- Dashboard card hiển thị theo chiều dọc.
- Bảng lớn chuyển sang chế độ cuộn ngang hoặc danh sách card.
- Các nút thao tác quan trọng phải dễ chạm.

---

# 7. Dashboard Screen

## Purpose

Giúp người quản lý nhận biết ngay tình trạng lô trà và các công việc cần xử lý.

## Layout

### Section 1 — Page Header

Title:

**Tổng quan vận hành**

Subtitle:

Theo dõi tình trạng nguyên liệu và hoạt động kiểm soát lô trà.

Primary Action:

**+ Tạo lô mới**

### Section 2 — KPI Cards

Bốn cards:

**Tổng số lô**

Tổng số lô được ghi nhận.

**Được phép sử dụng**

Số lô đã được phê duyệt và còn hiệu lực.

**Chờ xử lý**

Số lô đang thiếu hồ sơ hoặc chờ kiểm tra.

**Bị chặn**

Số lô không được phép sử dụng.

### Section 3 — Attention Required

Heading:

**Lô cần xử lý**

Bảng hiển thị:

- Mã lô
- Nhà cung cấp
- Ngày nhập
- Vấn đề
- Trạng thái
- Hành động

Mỗi dòng có nút **Xem chi tiết**.

### Section 4 — Recent Activities

Timeline:

- LOT-001 được phê duyệt.
- LOT-002 được bổ sung hồ sơ.
- BLEND-001 được tạo.
- LOT-003 bị chặn.

Dữ liệu demo phải được ghi rõ là minh họa.

---

# 8. Lot Management Screen

## Purpose

Cho phép người dùng quản lý toàn bộ nguyên liệu đầu vào.

## Components

### Search & Filters

- Search theo mã lô.
- Filter theo loại trà.
- Filter theo nhà cung cấp.
- Filter theo trạng thái.
- Filter theo khoảng ngày.

### Data Table

Columns:

| Field | Description |
|---|---|
| Lot ID | Mã định danh |
| Tea Type | Loại trà |
| Supplier | Nguồn cung |
| Received Date | Ngày tiếp nhận |
| Weight | Khối lượng khả dụng |
| QC Status | Trạng thái kiểm tra |
| Release Status | Trạng thái sử dụng |
| Action | Xem chi tiết |

### Row Interaction

Khi người dùng chọn một dòng, điều hướng đến trang chi tiết lô.

### Empty State

Nếu chưa có dữ liệu:

**Chưa có lô trà nào được ghi nhận.**

Button: **Tạo lô đầu tiên**

---

# 9. Lot Detail Screen

## Layout

### Header

Hiển thị:

**LOT-001**

Trà xanh — Nhà cung cấp A

Status Badge: Được phép sử dụng

### Tabs

**Tab 1 — Tổng quan**

- Thông tin nguyên liệu.
- Nhà cung cấp.
- Ngày nhập.
- Khối lượng.
- Trạng thái hiện tại.

**Tab 2 — Hồ sơ**

- Danh sách tài liệu.
- Loại tài liệu.
- Ngày tải lên.
- Người tải lên.
- Trạng thái xác minh.

**Tab 3 — Chất lượng**

- Danh sách tiêu chí QC.
- Kết quả kiểm tra.
- Nhân viên kiểm tra.
- Ghi chú.

**Tab 4 — Lịch sử**

Timeline ghi nhận:

- Lô được tạo.
- Hồ sơ được bổ sung.
- QC được cập nhật.
- Lô được phê duyệt.
- Lô được sử dụng trong mẻ nào.

## Important UX Rule

Nếu lô chưa đủ điều kiện, hệ thống phải hiển thị rõ:

**Lô chưa được phép sử dụng**

Lý do:

“Thiếu hồ sơ bắt buộc” hoặc “Chưa có kết quả QC đạt yêu cầu”.

Không chỉ hiển thị trạng thái màu đỏ mà không giải thích.

---

# 10. Release Gate Screen

## Core Feature

Release Gate là màn hình quan trọng nhất của GIỮ LÔ.

Mục tiêu là giúp nhân viên QC đánh giá một lô trà có đủ điều kiện để sử dụng hay không.

## Screen Layout

### Left Panel — Lot Information

- Mã lô.
- Loại trà.
- Nhà cung cấp.
- Khối lượng.
- Ngày nhập.

### Center Panel — Validation Checklist

Các tiêu chí:

- Thông tin nguồn gốc đầy đủ.
- Hồ sơ bắt buộc hợp lệ.
- QC đạt yêu cầu.
- Không có cảnh báo chặn.
- Còn khối lượng khả dụng.

Mỗi tiêu chí có trạng thái:

- Đạt
- Chưa đạt
- Chờ kiểm tra

### Right Panel — Decision Summary

Hiển thị:

**Kết quả kiểm tra điều kiện**

Trạng thái:

**Đủ điều kiện xét duyệt** hoặc **Chưa đủ điều kiện**.

Nếu đủ điều kiện, người có quyền QC có thể nhấn:

**Phê duyệt sử dụng**

Nếu chưa đủ điều kiện:

Nút phê duyệt bị vô hiệu hóa, kèm giải thích.

## Approval Interaction

Khi nhấn phê duyệt:

1. Mở hộp thoại xác nhận.
2. Hiển thị mã lô và các tiêu chí đã đạt.
3. Yêu cầu xác nhận quyết định.
4. Server kiểm tra lại toàn bộ điều kiện.
5. Ghi lịch sử phê duyệt.
6. Cập nhật trạng thái lô.

**Quan trọng:** Việc chặn phải được thực thi ở backend. Không được chỉ dựa vào việc vô hiệu hóa nút trên giao diện.

---

# 11. Blending Screen

## Purpose

Tạo mẻ phối trộn từ những lô nguyên liệu được phép sử dụng.

## Workflow

### Step 1 — Batch Information

Nhập:

- Mã mẻ phối trộn.
- Tên sản phẩm hoặc công thức.
- Ngày sản xuất.
- Người phụ trách.
- Ghi chú.

### Step 2 — Select Lots

Hiển thị danh sách lô đã được phê duyệt.

Người dùng có thể:

- Tìm kiếm lô.
- Chọn nhiều lô.
- Xem khối lượng khả dụng.
- Nhập khối lượng cần sử dụng.

Các lô bị chặn không được phép thêm vào mẻ.

### Step 3 — Blend Summary

Hiển thị:

- Tổng khối lượng đầu vào.
- Tỷ lệ từng lô.
- Số lượng lô tham gia.
- Cảnh báo nếu dữ liệu không hợp lệ.

### Step 4 — Confirmation

Nút:

**Xác nhận tạo mẻ**

Khi xác nhận:

- Server kiểm tra lại trạng thái từng lô.
- Kiểm tra khối lượng khả dụng.
- Tạo mẻ phối trộn.
- Ghi nhận quan hệ đầu vào.
- Cập nhật tồn kho trong cùng một giao dịch dữ liệu.

Nếu bất kỳ bước nào thất bại, không được trừ tồn kho một phần.

---

# 12. Traceability Screen

## Purpose

Giúp người dùng hiểu hành trình của nguyên liệu qua các mẻ phối trộn.

## Visualization

Sử dụng sơ đồ node và đường nối.

### Example

**LOT-001 + LOT-003 → BLEND-001 → FINISHED-001**

Mỗi node hiển thị:

- Mã định danh.
- Loại đối tượng.
- Trạng thái.
- Ngày tạo.

### Interaction

Khi click một node:

- Mở side panel.
- Hiển thị thông tin chi tiết.
- Cho phép mở trang lô hoặc mẻ tương ứng.

### Search

Người dùng có thể nhập:

- Mã lô nguyên liệu.
- Mã mẻ phối trộn.
- Mã lô thành phẩm, nếu đã được ghi nhận.

### Traceability Modes

**Backward Traceability**

Từ thành phẩm truy ngược về các lô nguyên liệu.

**Forward Traceability**

Từ một lô nguyên liệu xác định các mẻ đã sử dụng lô đó.

Trong MVP, cần hỗ trợ tối thiểu truy xuất giữa lô nguyên liệu và mẻ phối trộn. Truy xuất đến thành phẩm chỉ hiển thị khi hệ thống có dữ liệu thành phẩm tương ứng.

---

# 13. Status & Interaction Design

## Lot Status

| Status | Display Label | Color |
|---|---|---|
| NOT_READY | Chưa đủ điều kiện | Gray |
| PENDING | Chờ kiểm tra | Amber |
| RELEASED | Được phép sử dụng | Green |
| BLOCKED | Bị chặn | Red |

## UX Rules

- Mọi trạng thái đều có mô tả.
- Các thao tác bị khóa cần hiển thị lý do.
- Không sử dụng thông báo lỗi chung chung.
- Người dùng luôn biết bước tiếp theo cần thực hiện.

## Loading States

Sử dụng skeleton cho:

- Dashboard cards.
- Data tables.
- Lot detail.
- Traceability graph.

## Error States

Nếu lưu dữ liệu thất bại:

**Không thể lưu thay đổi. Vui lòng thử lại.**

Nếu phiên đăng nhập hết hạn:

**Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.**

Nếu lô đã thay đổi trạng thái trong lúc tạo mẻ:

**Trạng thái của lô đã thay đổi. Vui lòng kiểm tra lại trước khi tiếp tục.**

---

# 14. Critical Business Rules

## 14.1. Release Is Not Permanent

Nếu một lô đã được phê duyệt nhưng xuất hiện kết quả QC mới không đạt hoặc có quyết định giữ lô, hệ thống phải ngăn việc sử dụng tiếp theo.

Các mẻ đã tạo trước đó không được xóa hoặc sửa lịch sử tự động.

## 14.2. Historical Traceability

Lịch sử phối trộn phải lưu được:

- Lô đầu vào.
- Khối lượng đã sử dụng.
- Thời điểm tạo mẻ.
- Người thực hiện.
- Trạng thái phê duyệt tại thời điểm sử dụng.

## 14.3. Inventory Integrity

Không cho phép:

- Tồn kho âm.
- Sử dụng vượt số lượng khả dụng.
- Tạo mẻ với lô không hợp lệ.
- Trùng mã lô trong cùng tổ chức.

## 14.4. Audit Logs

Mọi thao tác quan trọng phải được ghi nhận:

- Thay đổi thông tin lô.
- Upload hoặc thay thế hồ sơ.
- Thay đổi kết quả QC.
- Phê duyệt hoặc chặn lô.
- Tạo và điều chỉnh mẻ.

## 14.5. System Limitations

GIỮ LÔ chỉ có thể ngăn sử dụng lô trong những quy trình được thực hiện thông qua hệ thống.

Phần mềm không thể tự ngăn việc nhân viên phối trộn nguyên liệu bên ngoài hệ thống và cũng không thể tự xác minh chất lượng vật lý của trà.

---

# 15. Permissions

| Action | Admin | QC | Operator |
|---|---|---|---|
| Xem lô | Yes | Yes | Yes |
| Tạo lô | Yes | Yes | Yes |
| Upload hồ sơ | Yes | Yes | Yes |
| Ghi nhận QC | Yes | Yes | No |
| Phê duyệt lô | Yes | Yes | No |
| Tạo mẻ phối trộn | Yes | No | Yes |
| Xem truy xuất | Yes | Yes | Yes |
| Quản lý người dùng | Yes | No | No |

Phân quyền phải được kiểm tra tại backend và database, không chỉ trên frontend.

---

# 16. Responsive Design

## Desktop — 1280px trở lên

- Sidebar cố định.
- Dashboard 4 KPI cards trên một hàng.
- Bảng dữ liệu đầy đủ.
- Release Gate có thể hiển thị 3 cột.
- Traceability sử dụng toàn bộ chiều rộng nội dung.

## Tablet — 768px đến 1279px

- Sidebar có thể thu gọn.
- KPI cards chia 2 cột.
- Release Gate chuyển thành 2 cột hoặc các section xếp dọc.
- Bảng hỗ trợ cuộn ngang.

## Mobile — Dưới 768px

- Menu dạng drawer.
- KPI cards xếp dọc.
- Danh sách lô có thể chuyển thành cards.
- Form chia thành từng bước.
- Confirmation modal tối ưu cho màn hình nhỏ.
- Các nút quan trọng có kích thước chạm tối thiểu khoảng 44px.

---

# 17. Accessibility

- Độ tương phản văn bản đáp ứng WCAG AA khi có thể.
- Input phải có label rõ ràng.
- Có thông báo lỗi gắn với trường nhập.
- Hỗ trợ thao tác bằng bàn phím.
- Có trạng thái focus rõ ràng.
- Modal phải quản lý focus hợp lý.
- Biểu đồ có mô tả bằng văn bản.
- Không sử dụng chỉ màu sắc để phân biệt trạng thái.

---

# 18. Demo Data Strategy

Để phục vụ GenTea, xây dựng một môi trường demo với dữ liệu giả lập nhưng hợp lý.

### Demo Suppliers

- HTX Trà Minh Sơn
- HTX Chè Tân Phú
- Cơ sở Trà An Việt

### Demo Lots

**LOT-001 — Trà xanh**

- 120 kg
- Hồ sơ đầy đủ
- QC đạt
- Released

**LOT-002 — Trà xanh**

- 85 kg
- Thiếu hồ sơ
- Pending

**LOT-003 — Trà ô long**

- 60 kg
- QC không đạt
- Blocked

**LOT-004 — Trà xanh**

- 100 kg
- Hồ sơ đầy đủ
- QC đạt
- Released

### Demo Blending

**BLEND-001**

- LOT-001: 60 kg
- LOT-004: 40 kg
- Tổng: 100 kg

Dữ liệu demo phải được gắn nhãn **“Dữ liệu minh họa”** và không được trình bày như dữ liệu vận hành thực tế.

---

# 19. Recommended Technical Architecture

## Frontend

- Next.js App Router
- TypeScript
- Tailwind CSS
- shadcn/ui
- Lucide React
- Recharts
- React Flow cho sơ đồ truy xuất

## Backend

- Next.js Server Actions hoặc API Routes
- Supabase Auth
- PostgreSQL
- Supabase Storage
- Row Level Security

## Data Validation

- Zod cho validation.
- Kiểm tra phân quyền ở server.
- Database constraints cho dữ liệu quan trọng.
- Transaction cho phối trộn và cập nhật tồn kho.

## Data Security

- Mỗi tổ chức có dữ liệu riêng.
- Không công khai hồ sơ QC.
- Không cho phép truy cập file của tổ chức khác.
- Ghi lịch sử phê duyệt.
- Bảo vệ dữ liệu trước thao tác ghi đồng thời.

---

# 20. Development Priorities

## P0 — Must Have

- Authentication.
- Dashboard.
- Lot CRUD.
- Document upload.
- QC records.
- Release Gate.
- Blend creation.
- Inventory validation.
- Lot-to-batch traceability.
- Audit logging.

## P1 — Should Have

- Supplier management.
- Search and advanced filters.
- Export reports.
- User management.
- Notification center.
- Responsive improvements.

## P2 — Future

- QR traceability.
- Supplier portal.
- ERP integration.
- Advanced quality analytics.
- Offline data entry.
- Multi-stage production tracking.

---

# 21. Design Acceptance Criteria

Website được xem là hoàn thành MVP khi:

1. Có giao diện nhất quán theo hệ thống màu GIỮ LÔ.
2. Người dùng có thể đăng nhập và quản lý lô trà.
3. Dashboard hiển thị trạng thái từ dữ liệu thực của ứng dụng hoặc dữ liệu demo đã được gắn nhãn.
4. Có thể upload và xem hồ sơ lô.
5. QC có thể ghi nhận kết quả kiểm tra.
6. Release Gate chỉ cho phép người có quyền phê duyệt lô đủ điều kiện.
7. Lô chưa được phê duyệt không thể được thêm vào mẻ phối trộn.
8. Hệ thống không cho phép sử dụng vượt tồn kho.
9. Có thể tạo mẻ phối trộn từ nhiều lô hợp lệ.
10. Có thể truy xuất các lô đầu vào của một mẻ.
11. Có lịch sử cho những thay đổi quan trọng.
12. Website sử dụng tốt trên desktop và mobile.

---

# 22. Final Experience Goal

GIỮ LÔ cần tạo ra cảm giác rằng người dùng đang kiểm soát toàn bộ quá trình sử dụng nguyên liệu trà một cách rõ ràng, có tổ chức và đáng tin cậy.

Mỗi màn hình phải trả lời được một câu hỏi cụ thể:

- **Dashboard:** Hiện tại có vấn đề nào cần xử lý?
- **Lot Management:** Chúng ta đang có những lô trà nào?
- **Lot Detail:** Lô trà này có thông tin và hồ sơ gì?
- **Quality Control:** Lô này đã đạt các tiêu chí kiểm tra chưa?
- **Release Gate:** Lô này có được phép sử dụng không?
- **Blending:** Những lô nào đã đi vào mẻ này?
- **Traceability:** Nếu một lô có vấn đề, những mẻ nào có thể bị ảnh hưởng?

**GIỮ LÔ — Kiểm soát từng lô. Minh bạch từng mẻ.**