# DESIGN.md — GIỮ LÔ

**Tên sản phẩm:** GIỮ LÔ  
**Tagline:** Giữ rõ nguồn gốc. Kiểm soát từng lô trà.   
**Loại sản phẩm:** B2B Web Platform  
**Ngôn ngữ:** Tiếng Việt  
**Đối tượng:** Hợp tác xã, cơ sở chế biến và doanh nghiệp sản xuất trà

---

## 1. Product Overview

### 1.1. GIỮ LÔ là gì?

GIỮ LÔ là nền tảng hỗ trợ quản lý, kiểm tra và theo dõi các lô trà trong quá trình thu mua, chế biến và phối trộn.

Hệ thống giúp doanh nghiệp:

- Lưu trữ thông tin nguồn gốc từng lô trà.
- Quản lý hồ sơ và kết quả kiểm tra chất lượng.
- Xác định lô trà đủ hoặc chưa đủ điều kiện đưa vào phối trộn.
- Ghi nhận mối liên kết giữa lô nguyên liệu và lô thành phẩm.
- Truy xuất lịch sử xử lý khi phát sinh vấn đề.

### 1.2. Vấn đề cần giải quyết

Trong chuỗi cung ứng trà, nguyên liệu có thể đến từ nhiều nông hộ, hợp tác xã và nhà cung cấp khác nhau.

Khi các lô trà được thu mua, xử lý hoặc phối trộn, thông tin về nguồn gốc và chất lượng có nguy cơ bị phân tán nếu không được quản lý nhất quán.

GIỮ LÔ tập trung giải quyết vấn đề này bằng cách thiết lập một bước kiểm soát trước khi lô trà được sử dụng trong sản xuất.

### 1.3. Giá trị cốt lõi

**Kiểm soát trước — Truy xuất sau — Minh bạch xuyên suốt.**

GIỮ LÔ không chỉ lưu trữ thông tin lô trà mà còn hỗ trợ đưa ra quyết định: **lô trà này đã đủ điều kiện để sử dụng hay chưa?**

---

## 2. Product Goals

### Mục tiêu chính

Xây dựng một website có khả năng:

1. Quản lý thông tin các lô trà trên một nền tảng tập trung.
2. Chuẩn hóa quy trình kiểm tra trước phối trộn.
3. Cảnh báo các lô trà chưa đủ điều kiện.
4. Ghi nhận nguyên liệu đầu vào của từng mẻ phối trộn.
5. Hiển thị lịch sử và mối liên kết giữa các lô trà.

### Mục tiêu trải nghiệm

- Dễ sử dụng với nhân sự vận hành tại cơ sở chế biến.
- Giao diện trực quan, hạn chế nhập liệu phức tạp.
- Có thể nhận biết trạng thái lô trà chỉ trong vài giây.
- Hoạt động tốt trên máy tính và điện thoại.
- Phù hợp để trình diễn MVP trong cuộc thi GenTea.

### Ngoài phạm vi MVP

- Không thay thế phòng kiểm nghiệm chất lượng.
- Không tự xác nhận tính chính xác của tài liệu do nhà cung cấp khai báo.
- Không tích hợp blockchain trong phiên bản đầu tiên.
- Không triển khai hệ thống ERP toàn diện.
- Không tự động chứng nhận sản phẩm đạt tiêu chuẩn pháp lý.

---

## 3. Target Users

| Người dùng | Nhu cầu chính |
|---|---|
| Nhân viên thu mua | Tạo lô, nhập nguồn gốc và thông tin nguyên liệu |
| Nhân viên QC | Kiểm tra hồ sơ, ghi nhận kết quả chất lượng |
| Nhân viên sản xuất | Xem lô được phép sử dụng và tạo mẻ phối trộn |
| Quản lý | Theo dõi trạng thái lô, rủi ro và hiệu quả vận hành |
| Doanh nghiệp thương hiệu trà | Xem thông tin nguồn gốc và lịch sử lô được chia sẻ |

### Phân quyền MVP

**Admin:** Quản lý tài khoản, cấu hình và toàn bộ dữ liệu trong doanh nghiệp.

**QC:** Kiểm tra hồ sơ, cập nhật kết quả QC và quyết định phê duyệt chất lượng.

**Operator:** Tạo lô nguyên liệu, quản lý tồn kho và thực hiện phối trộn từ các lô đã được cho phép.

Một người có thể được gán nhiều vai trò tùy quy mô doanh nghiệp.

---

## 4. Product Structure

Website được chia thành hai phần.

### 4.1. Public Website — Website giới thiệu

Mục đích: Giải thích GIỮ LÔ, giới thiệu giá trị sản phẩm và hướng người dùng đến bản demo.

Các trang:

- `/` — Trang chủ
- `/about` — Giới thiệu GIỮ LÔ
- `/solution` — Giải pháp và cách hoạt động
- `/demo` — Giới thiệu bản dùng thử
- `/login` — Đăng nhập

### 4.2. Web Application — Hệ thống quản lý

Mục đích: Cho phép doanh nghiệp vận hành quy trình kiểm soát lô trà.

Các trang:

- `/dashboard` — Tổng quan
- `/lots` — Danh sách lô trà
- `/lots/new` — Tạo lô mới
- `/lots/[id]` — Chi tiết lô trà
- `/quality-control` — Kiểm tra chất lượng
- `/release-gate` — Kiểm soát trước phối trộn
- `/blending` — Danh sách mẻ phối trộn
- `/blending/new` — Tạo mẻ phối trộn
- `/traceability` — Truy xuất nguồn gốc
- `/reports` — Báo cáo
- `/settings` — Cài đặt

---

## 5. Core User Flow

### Quy trình chính

**Bước 1 — Tiếp nhận nguyên liệu**

Nhân viên tạo lô trà mới và nhập thông tin:

- Mã lô
- Nhà cung cấp
- Vùng trồng hoặc nguồn cung
- Loại trà
- Ngày thu mua
- Khối lượng
- Hồ sơ liên quan

**Bước 2 — Kiểm tra hồ sơ và chất lượng**

Nhân viên QC xem xét thông tin và ghi nhận kết quả kiểm tra theo bộ tiêu chí do doanh nghiệp cấu hình.

**Bước 3 — Release Gate**

Hệ thống kiểm tra điều kiện sử dụng của lô trà.

Nếu đạt yêu cầu, lô có thể được phê duyệt để đưa vào phối trộn.

Nếu chưa đạt, hệ thống hiển thị lý do và ngăn sử dụng lô trong quy trình phối trộn thông thường.

**Bước 4 — Phối trộn**

Nhân viên sản xuất chọn các lô đã được cho phép sử dụng, nhập khối lượng và tạo mẻ phối trộn.

**Bước 5 — Truy xuất**

Hệ thống ghi nhận quan hệ giữa các lô nguyên liệu đầu vào và mẻ phối trộn đầu ra.

Khi cần, người dùng có thể tra cứu ngược từ thành phẩm về các lô nguyên liệu đã sử dụng.

---

## 6. Key Screens

### 6.1. Landing Page

**Mục tiêu:** Giải thích sản phẩm trong vòng 10–15 giây đầu tiên.

**Hero section**

Headline:

**Mỗi lô trà đều có một câu chuyện. Đừng để câu chuyện ấy bị thất lạc.**

Subheadline:

GIỮ LÔ giúp doanh nghiệp quản lý nguồn gốc, kiểm soát chất lượng và theo dõi từng lô trà trước khi phối trộn.

CTA chính: **Khám phá bản demo**

CTA phụ: **Tìm hiểu cách hoạt động**

Các section tiếp theo:

1. Thực trạng trong quản lý lô trà.
2. GIỮ LÔ giải quyết vấn đề gì?
3. Quy trình hoạt động gồm 4 bước.
4. Giao diện minh họa sản phẩm.
5. Lợi ích cho doanh nghiệp.
6. CTA trải nghiệm hệ thống.

**Định hướng hình ảnh:** Vùng trà, lá trà, lô nguyên liệu, hồ sơ kiểm soát và giao diện dashboard.

### 6.2. Dashboard

**Mục tiêu:** Giúp người quản lý nắm được tình trạng nguyên liệu.

Hiển thị 4 KPI cards:

- Tổng số lô trà
- Lô đã được phép sử dụng
- Lô đang chờ kiểm tra
- Lô bị chặn

Các thành phần bổ sung:

- Biểu đồ phân bố trạng thái lô.
- Danh sách lô cần xử lý.
- Hoạt động gần đây.
- Nút **Tạo lô mới**.
- Nút **Kiểm tra lô chờ duyệt**.

Dashboard phải ưu tiên các vấn đề cần hành động, không chỉ hiển thị số liệu.

### 6.3. Lot Management

**Trang:** `/lots`

Hiển thị bảng dữ liệu:

| Mã lô | Loại trà | Nguồn cung | Khối lượng | Trạng thái |
|---|---|---|---|---|
| LOT-001 | Trà xanh | HTX A | 120 kg | Được phép sử dụng |
| LOT-002 | Trà đen | HTX B | 85 kg | Chờ kiểm tra |
| LOT-003 | Trà xanh | HTX C | 60 kg | Bị chặn |

*Dữ liệu trong bảng chỉ là dữ liệu minh họa.*

Chức năng:

- Tìm kiếm theo mã lô.
- Lọc theo loại trà, nguồn cung, trạng thái.
- Sắp xếp theo ngày nhập.
- Xem chi tiết.
- Tạo lô mới.
- Xuất dữ liệu CSV trong giai đoạn mở rộng.

### 6.4. Lot Detail

**Trang:** `/lots/[id]`

Gồm các khu vực:

**A. Thông tin chung**

- Mã lô
- Tên hoặc loại trà
- Nguồn cung
- Ngày nhập
- Khối lượng ban đầu
- Khối lượng còn khả dụng

**B. Hồ sơ nguồn gốc**

- Đơn vị cung cấp
- Vùng nguyên liệu
- Ngày thu hoạch, nếu có
- Tài liệu đính kèm

**C. Kiểm tra chất lượng**

- Bộ tiêu chí kiểm tra
- Kết quả
- Người kiểm tra
- Ngày kiểm tra
- Ghi chú

**D. Trạng thái sử dụng**

- Chưa đủ điều kiện
- Chờ kiểm tra
- Được phép sử dụng
- Bị chặn

**E. Lịch sử**

Timeline ghi nhận các thay đổi và thao tác liên quan đến lô trà.

### 6.5. Release Gate

**Trang:** `/release-gate`

Đây là tính năng khác biệt cốt lõi của GIỮ LÔ.

**Câu hỏi trung tâm:**

**Lô trà này đã đủ điều kiện để đưa vào phối trộn chưa?**

Mỗi lô được đánh giá theo checklist:

- Thông tin nguồn cung đã đầy đủ.
- Hồ sơ bắt buộc đã được cung cấp và kiểm tra.
- Kết quả QC đạt yêu cầu.
- Lô không có cảnh báo chặn đang hiệu lực.
- Khối lượng khả dụng lớn hơn 0.

Hệ thống hiển thị:

**Đủ điều kiện:** Có thể chuyển sang bước phê duyệt sử dụng.

**Chưa đủ điều kiện:** Hiển thị chính xác các tiêu chí chưa đáp ứng.

**Bị chặn:** Không thể lựa chọn lô trong màn hình phối trộn thông thường.

Quyết định phê duyệt phải được ghi nhận cùng người thực hiện và thời điểm.

### 6.6. Blending Management

**Trang:** `/blending/new`

Người dùng có thể:

1. Tạo mã mẻ phối trộn.
2. Chọn các lô nguyên liệu đã được phép sử dụng.
3. Nhập khối lượng lấy từ từng lô.
4. Xem tỷ lệ phối trộn.
5. Xác nhận tạo mẻ.

Ví dụ:

| Lô đầu vào | Khối lượng | Tỷ lệ |
|---|---:|---:|
| LOT-001 | 60 kg | 60% |
| LOT-004 | 40 kg | 40% |
| **Tổng** | **100 kg** | **100%** |

Hệ thống tự tính tỷ lệ từ khối lượng đầu vào.

**Quy tắc bắt buộc:**

- Không cho phép chọn lô chưa được phê duyệt sử dụng.
- Không cho phép lấy vượt khối lượng khả dụng.
- Không cho phép nhập khối lượng bằng 0 hoặc âm.
- Lưu đầy đủ mối quan hệ giữa mẻ phối trộn và các lô đầu vào.
- Chỉ trừ tồn kho khi giao dịch tạo mẻ được xác nhận thành công.

### 6.7. Traceability

**Trang:** `/traceability`

Hiển thị sơ đồ quan hệ lô theo dạng flowchart.

Ví dụ:

LOT-001 + LOT-004 → BLEND-001 → FINISHED-001

Khi chọn một lô hoặc mẻ phối trộn, hệ thống cho phép xem:

- Các lô đầu vào.
- Nguồn cung tương ứng.
- Khối lượng đã sử dụng.
- Kết quả kiểm tra liên quan.
- Các mẻ đầu ra có sử dụng lô đó.

Mục tiêu là hỗ trợ truy xuất hai chiều: từ nguyên liệu đến thành phẩm và ngược lại.

---

## 7. Design System

### 7.1. Brand Personality

GIỮ LÔ cần thể hiện bốn đặc tính:

- **Tin cậy:** Dữ liệu rõ ràng, trạng thái dễ hiểu.
- **Tự nhiên:** Lấy cảm hứng từ ngành trà Việt Nam.
- **Hiện đại:** Giao diện SaaS đơn giản, chuyên nghiệp.
- **Thực tiễn:** Ưu tiên hiệu quả vận hành hơn yếu tố trang trí.

### 7.2. Color Palette

| Token | Màu | Hex | Mục đích |
|---|---|---|---|
| Primary | Xanh trà đậm | `#173D32` | Sidebar, nút chính, thương hiệu |
| Secondary | Xanh lá | `#4F8063` | Điểm nhấn |
| Background | Trắng kem | `#F7F7F1` | Nền trang |
| Surface | Trắng | `#FFFFFF` | Card, bảng, form |
| Accent | Vàng trà | `#C9A66B` | Chi tiết trang trí |
| Text | Xanh đen | `#202E28` | Nội dung |
| Border | Xám xanh nhạt | `#E1E7E1` | Đường phân cách |
| Success | Xanh thành công | `#287A53` | Đạt yêu cầu |
| Warning | Cam đậm | `#A96213` | Chờ xử lý |
| Danger | Đỏ đậm | `#B42318` | Bị chặn |

Không sử dụng màu sắc làm phương tiện duy nhất để biểu thị trạng thái. Luôn có nhãn chữ và biểu tượng đi kèm.

### 7.3. Typography

**Font chính:** Be Vietnam Pro

**Font thay thế:** Inter, sans-serif

Quy ước:

- H1: 40–48 px
- H2: 28–32 px
- H3: 20–24 px
- Body: 14–16 px
- Caption: 12–13 px

Ưu tiên độ dễ đọc, đặc biệt với bảng dữ liệu và biểu mẫu.

### 7.4. Components

Các thành phần UI dùng chung:

- Button
- Input
- Select
- Search bar
- Status badge
- KPI card
- Data table
- Modal
- Drawer
- Tabs
- Timeline
- File uploader
- Checklist
- Confirmation dialog
- Toast notification
- Empty state
- Loading skeleton

### 7.5. Layout

**Desktop**

- Sidebar cố định bên trái.
- Topbar chứa tên trang, tài khoản và thông báo.
- Khu vực nội dung sử dụng card và bảng.
- Dashboard theo lưới 12 cột.

**Mobile**

- Sidebar chuyển thành menu thu gọn.
- KPI cards xếp dọc hoặc thành hai cột.
- Bảng dữ liệu hỗ trợ cuộn ngang hoặc chuyển sang card.
- Nút thao tác chính dễ chạm.
- Form chia thành các bước ngắn.

---

## 8. UX Writing Guidelines

Ngôn ngữ sử dụng phải đơn giản, trực tiếp và dễ hiểu với người vận hành.

Ưu tiên:

- “Tạo lô trà”
- “Chờ kiểm tra”
- “Đủ điều kiện sử dụng”
- “Bị chặn”
- “Xem hồ sơ”
- “Tạo mẻ phối trộn”
- “Truy xuất nguồn gốc”

Tránh dùng quá nhiều thuật ngữ kỹ thuật bằng tiếng Anh trong giao diện.

### Thông báo mẫu

**Thành công**

“Lô trà đã được tạo thành công.”

**Cảnh báo**

“Lô trà còn thiếu hồ sơ nguồn gốc. Vui lòng bổ sung trước khi gửi kiểm tra.”

**Bị chặn**

“Lô trà chưa được phép phối trộn vì chưa đạt yêu cầu kiểm tra chất lượng.”

**Xác nhận**

“Bạn có chắc muốn tạo mẻ phối trộn từ 2 lô nguyên liệu đã chọn?”

Thông báo lỗi phải nêu được nguyên nhân và hướng xử lý khi có thể.

---

## 9. Data Model

Các bảng dữ liệu đề xuất cho MVP:

### organizations

- id
- name
- created_at

### users

- id
- organization_id
- full_name
- email
- role
- created_at

### suppliers

- id
- organization_id
- name
- region
- contact_information

### lots

- id
- organization_id
- lot_code
- tea_type
- supplier_id
- origin_description
- received_at
- initial_weight_kg
- available_weight_kg
- qc_status
- release_status
- created_by
- created_at
- updated_at

### lot_documents

- id
- lot_id
- document_type
- file_path
- verification_status
- uploaded_by
- uploaded_at

### qc_checks

- id
- lot_id
- criterion
- result
- note
- checked_by
- checked_at

### release_decisions

- id
- lot_id
- decision
- reason
- decided_by
- decided_at

### blend_batches

- id
- organization_id
- blend_code
- total_input_weight_kg
- created_by
- created_at

### blend_inputs

- id
- blend_batch_id
- lot_id
- weight_used_kg

### audit_logs

- id
- organization_id
- actor_id
- entity_type
- entity_id
- action
- previous_value
- new_value
- created_at

**Lưu ý:** Mỗi doanh nghiệp chỉ được truy cập dữ liệu thuộc phạm vi được cấp quyền. Các hành động phê duyệt và thay đổi quan trọng phải có lịch sử ghi nhận.

---

## 10. Business Logic

### 10.1. QC Status

- `NOT_STARTED` — Chưa kiểm tra
- `PENDING` — Đang kiểm tra
- `PASSED` — Đạt yêu cầu
- `FAILED` — Không đạt

### 10.2. Release Status

- `NOT_READY` — Chưa đủ điều kiện
- `READY_FOR_REVIEW` — Sẵn sàng xét duyệt
- `RELEASED` — Được phép sử dụng
- `BLOCKED` — Bị chặn

QC và Release là hai trạng thái độc lập.

Một lô có kết quả QC đạt chưa đồng nghĩa với việc đã được phép sử dụng nếu hồ sơ hoặc các điều kiện khác chưa hoàn chỉnh.

### 10.3. Release Gate Rules

Một lô chỉ có thể được phê duyệt khi:

1. Thông tin bắt buộc đầy đủ.
2. Hồ sơ bắt buộc đã được kiểm tra.
3. Kết quả QC là `PASSED`.
4. Không có cảnh báo chặn còn hiệu lực.
5. Có khối lượng khả dụng.

Bộ tiêu chí kiểm tra cụ thể và ngưỡng chất lượng phải được doanh nghiệp xác định theo quy trình thực tế.

### 10.4. Auditability

- Không xóa âm thầm lịch sử phê duyệt.
- Mọi quyết định đều lưu người thực hiện và thời điểm.
- Khi chỉnh sửa dữ liệu quan trọng, phải ghi nhận thay đổi.
- Không cho phép thay đổi kết quả QC mà không lưu vết.
- Nếu lô đã được sử dụng, các mối liên kết lịch sử phải được giữ nguyên.

---

## 11. Suggested Tech Stack

### Frontend

- Next.js
- React
- TypeScript
- Tailwind CSS
- shadcn/ui
- Lucide Icons
- Recharts

### Backend & Database

- Supabase
- PostgreSQL
- Supabase Auth
- Supabase Storage
- Row Level Security

### Hosting

- Vercel cho frontend.
- Supabase cho cơ sở dữ liệu, xác thực và lưu trữ.

### Development Principles

- TypeScript strict mode.
- Component tái sử dụng.
- Phân quyền kiểm tra ở phía server, không chỉ ẩn nút trên giao diện.
- Kiểm tra dữ liệu đầu vào.
- Sử dụng giao dịch cơ sở dữ liệu cho thao tác tạo mẻ và trừ tồn kho.
- Không lưu mật khẩu hoặc thông tin nhạy cảm trong mã nguồn.
- Dữ liệu demo tách biệt với dữ liệu thật.

Đây là kiến trúc đề xuất để phát triển MVP nhanh, không phải yêu cầu bắt buộc.

---

## 12. MVP Scope

### Phase 1 — Core Prototype

Các tính năng bắt buộc:

- Đăng nhập.
- Dashboard.
- Tạo và quản lý lô trà.
- Upload hồ sơ.
- Ghi nhận kết quả QC.
- Release Gate.
- Tạo mẻ phối trộn.
- Truy xuất quan hệ giữa các lô.
- Dữ liệu demo.

### Phase 2 — Pilot

- Phân quyền chi tiết.
- Báo cáo và xuất dữ liệu.
- Cấu hình checklist QC.
- Quản lý tài liệu nâng cao.
- Thông báo lô cần xử lý.
- Cải thiện trải nghiệm mobile.

### Phase 3 — Expansion

- QR truy xuất cho đối tác hoặc người tiêu dùng.
- Kết nối dữ liệu từ nhà cung cấp.
- Tích hợp thiết bị hoặc hệ thống quản lý hiện có.
- Phân tích xu hướng chất lượng.
- Theo dõi nhiều công đoạn sản xuất.

Các tính năng giai đoạn 2–3 chỉ triển khai sau khi kiểm chứng nhu cầu thực tế.

---

## 13. MVP Demo Scenario

Chuẩn bị ba lô trà giả lập.

**LOT-001**

- Hồ sơ đầy đủ.
- QC đạt.
- Được phép sử dụng.

**LOT-002**

- Thiếu hồ sơ nguồn gốc.
- Chưa đủ điều kiện sử dụng.

**LOT-003**

- Hồ sơ đầy đủ.
- QC đạt.
- Được phép sử dụng.

### Kịch bản trình diễn

1. Đăng nhập và mở Dashboard.
2. Xem danh sách ba lô trà.
3. Mở LOT-002 để thấy cảnh báo thiếu hồ sơ.
4. Thử chọn LOT-002 để phối trộn và quan sát hệ thống chặn.
5. Chọn LOT-001 và LOT-003.
6. Tạo BLEND-001.
7. Mở Traceability để xem hai lô đầu vào của BLEND-001.

**Thông điệp demo:**

GIỮ LÔ giúp doanh nghiệp phát hiện và ngăn lô chưa đủ điều kiện trước khi nguyên liệu đi vào phối trộn, đồng thời duy trì mối liên kết để truy xuất về sau.

---

## 14. Success Metrics

Các KPI đề xuất để đánh giá khi thử nghiệm thực tế:

| KPI | Cách đo |
|---|---|
| Tỷ lệ lô có hồ sơ đầy đủ | Lô đủ hồ sơ / Tổng lô |
| Tỷ lệ lô được kiểm tra trước phối trộn | Lô đã qua bước kiểm soát / Tổng lô được sử dụng |
| Số lần hệ thống chặn lô chưa đạt | Tổng số thao tác bị chặn hợp lệ |
| Thời gian tra cứu nguồn gốc | Thời gian tìm được các lô đầu vào của một mẻ |
| Tỷ lệ mẻ có liên kết đầu vào đầy đủ | Mẻ có dữ liệu đầu vào / Tổng mẻ |
| Mức độ sử dụng hệ thống | Số người dùng hoạt động và số lô được xử lý |

Các giá trị mục tiêu chỉ nên xác lập sau khi có dữ liệu thử nghiệm hoặc baseline.

---

## 15. Non-Functional Requirements

### Security

- Người dùng phải đăng nhập để truy cập dữ liệu vận hành.
- Mỗi tổ chức có phạm vi dữ liệu riêng.
- Chỉ người có quyền mới được phê duyệt lô.
- File tải lên được kiểm tra loại và dung lượng.
- Lưu lịch sử thao tác quan trọng.

### Performance

- Ưu tiên tải nhanh Dashboard và danh sách lô.
- Hỗ trợ phân trang bảng dữ liệu.
- Có trạng thái loading khi xử lý.
- Tránh mất dữ liệu khi người dùng thao tác sai.

### Accessibility

- Độ tương phản chữ và nền rõ ràng.
- Form có label và thông báo lỗi.
- Hỗ trợ thao tác bàn phím.
- Không phân biệt trạng thái chỉ bằng màu sắc.

### Data Integrity

- Mã lô không trùng trong cùng doanh nghiệp.
- Khối lượng không được âm.
- Không thể sử dụng vượt tồn kho.
- Quan hệ lô đầu vào và mẻ đầu ra phải nhất quán.
- Không xóa dữ liệu lịch sử đang được tham chiếu.

---

## 16. Acceptance Criteria

MVP được xem là đạt yêu cầu khi:

- Người dùng có thể tạo một lô trà mới.
- Có thể tải lên và xem hồ sơ liên quan.
- QC có thể ghi nhận kết quả kiểm tra.
- Release Gate hiển thị đúng điều kiện và lý do bị chặn.
- Lô chưa được phép sử dụng không thể đưa vào mẻ phối trộn.
- Người dùng có thể phối trộn từ nhiều lô hợp lệ.
- Khối lượng tồn kho được cập nhật chính xác.
- Hệ thống lưu lại quan hệ giữa mẻ phối trộn và lô nguyên liệu.
- Có thể truy xuất ngược từ mẻ phối trộn về các lô đầu vào.
- Các quyết định quan trọng có lịch sử thao tác.
- Giao diện hoạt động được trên desktop và mobile.

---

## 17. Design Principles

**01 — Prevention First**

Ưu tiên phát hiện và ngăn rủi ro trước khi phối trộn.

**02 — Every Lot Has an Identity**

Mỗi lô có mã định danh và hồ sơ riêng.

**03 — Traceability by Design**

Mối liên kết giữa các lô được ghi nhận ngay trong quy trình, không bổ sung thủ công sau đó.

**04 — Clarity Over Complexity**

Giao diện phải giúp người dùng biết cần làm gì tiếp theo.

**05 — Evidence Over Claims**

Thông tin chất lượng và nguồn gốc phải gắn với hồ sơ hoặc dữ liệu được ghi nhận; hệ thống không được tự tuyên bố đã xác minh những thông tin chưa được kiểm tra.

---

## 18. Final Product Direction

GIỮ LÔ không được thiết kế như một website chỉ để giới thiệu câu chuyện trà.

Đây là một **công cụ hỗ trợ ra quyết định trong quản lý nguyên liệu trà**, nơi mỗi lô được theo dõi từ lúc tiếp nhận đến khi sử dụng trong phối trộn.

Trải nghiệm cốt lõi cần thể hiện được ba hành động:

**Ghi nhận lô → Kiểm soát điều kiện → Truy xuất mối liên kết.**

**Thông điệp sản phẩm:**

*GIỮ LÔ — Giữ thông tin rõ ràng, giữ chất lượng trong tầm kiểm soát.*