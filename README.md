# GIỮ LÔ

GIỮ LÔ 2.0 adds the Business workspace at `/business` and Digital Tea Passport lookup at `/passport`. See [rollout and verification](docs/assurance-rollout.md) for migration, role setup and pilot limits. The operating guide below documents the compatible 1.0 workflows.

**Giữ rõ nguồn gốc. Kiểm soát từng lô trà.**

GIỮ LÔ là nền tảng quản lý lô trà dành cho hợp tác xã, cơ sở chế biến và doanh nghiệp sản xuất trà. Hệ thống kết nối thông tin nguồn cung, hồ sơ chất lượng, quyết định phê duyệt và nguyên liệu đầu vào của từng mẻ sản xuất trong một không gian làm việc theo tổ chức.

**Quy trình vận hành:** Tiếp nhận lô → Kiểm tra hồ sơ và QC → Phê duyệt sử dụng → Phối trộn → Sản xuất, thành phẩm → Truy xuất.

README này dành cho quản lý doanh nghiệp, nhân sự vận hành, bộ phận chất lượng và đội kỹ thuật triển khai.

## 1. Mục tiêu và giá trị sử dụng

GIỮ LÔ giúp doanh nghiệp:

- Tập trung thông tin từng lô nguyên liệu, nguồn cung, khối lượng và hồ sơ liên quan.
- Chuẩn hóa bước kiểm tra trước khi nguyên liệu được đưa vào phối trộn.
- Nhận biết lô còn thiếu hồ sơ, chờ QC, chưa được phê duyệt hoặc đang bị giữ.
- Ghi nhận chính xác khối lượng lấy từ từng lô và cập nhật tồn kho khi tạo mẻ thành công.
- Tra cứu hai chiều giữa nguyên liệu, mẻ phối trộn và thành phẩm.
- Theo dõi người thực hiện, thời điểm và lý do của các thao tác quan trọng.

| Đối tượng quản lý | Ý nghĩa |
|---|---|
| Lô nguyên liệu | Một đơn vị nguyên liệu được tiếp nhận, có mã lô, nguồn gốc, khối lượng và trạng thái kiểm soát riêng |
| Mẻ phối trộn | Tập hợp nguyên liệu lấy từ một hoặc nhiều lô đã được phê duyệt, kèm khối lượng và tỷ lệ |
| Thành phẩm | Sản phẩm được ghi nhận từ mẻ đã đi qua quy trình sản xuất, có liên kết truy xuất về đầu vào |

Website giới thiệu gồm Trang chủ, Giới thiệu và Giải pháp. Không gian vận hành yêu cầu đăng nhập; dữ liệu nghiệp vụ được giới hạn theo tổ chức và quyền của người dùng.

## 2. Vai trò và trách nhiệm

| Vai trò | Trách nhiệm chính |
|---|---|
| Quản trị viên — Admin | Khởi tạo tổ chức, quản lý nhân sự và phân quyền; cấu hình QC/hồ sơ; thực hiện các nghiệp vụ vận hành trong tổ chức |
| Nhân viên chất lượng — QC | Kiểm tra và xác minh hồ sơ, bắt đầu kiểm soát lô, ghi kết quả QC, phê duyệt hoặc giữ lô |
| Nhân viên vận hành — Operator | Tiếp nhận và quản lý nguyên liệu, phối trộn từ lô hợp lệ, ghi nhận sản xuất và thành phẩm |

Một nhân sự có thể được gán nhiều vai trò. Doanh nghiệp nên cấp tài khoản riêng cho từng người để lịch sử thao tác thể hiện đúng trách nhiệm. Quyền được kiểm tra tại backend, kể cả khi yêu cầu được gửi trực tiếp qua API.

## 3. Chuẩn bị trước khi vận hành

Quản trị viên cần chuẩn bị tên tổ chức, danh sách nhân sự và vai trò, thông tin nhà cung cấp, quy ước mã lô/mã mẻ, bộ tiêu chí QC và danh mục hồ sơ bắt buộc.

1. **Tạo tổ chức hoặc đăng nhập:** vào `/login`. Tổ chức mới bắt đầu với dữ liệu trống. Nhân sự đã được cấp tài khoản đăng nhập vào tổ chức hiện có, tránh tạo tổ chức riêng ngoài ý muốn.
2. **Cấu hình tiêu chí:** mở **Cài đặt & tiêu chí QC** để thiết lập ngưỡng độ ẩm, tiêu chí bổ sung và loại hồ sơ cần kiểm tra theo quy trình doanh nghiệp.
3. **Cấp tài khoản:** mở **Người dùng**, tạo nhân sự và gán vai trò phù hợp. Mật khẩu có từ 12 đến 128 ký tự; ứng dụng hiện không tự gửi email mời.
4. **Chuẩn bị nguồn cung:** cập nhật danh sách nhà cung cấp, vùng nguyên liệu và thông tin liên hệ.
5. **Thống nhất cách nhập liệu:** dùng mã riêng cho từng đối tượng; khối lượng nhập theo kg, hỗ trợ tối đa ba chữ số thập phân.

Ngưỡng QC mặc định cần được doanh nghiệp rà soát trước khi dùng cho vận hành. GIỮ LÔ hỗ trợ thực thi quy trình nội bộ; kết quả ghi nhận trên hệ thống không thay thế kiểm nghiệm hoặc chứng nhận chất lượng có thẩm quyền.

## 4. Hướng dẫn quy trình sử dụng

### Bước 1 — Tiếp nhận lô nguyên liệu

Mở **Quản lý lô trà → Tạo lô mới**, nhập mã lô, loại trà, nhà cung cấp, vùng nguyên liệu, ngày tiếp nhận và khối lượng. Kiểm tra thông tin rồi lưu.

Sau khi tạo, lô có hồ sơ riêng để theo dõi tồn kho, tài liệu, QC, phê duyệt và lịch sử. Dùng tìm kiếm, bộ lọc hoặc phân trang để tìm lại lô; bảng hỗ trợ 10, 20, 50 hoặc 100 dòng mỗi trang.

### Bước 2 — Bổ sung và xác minh hồ sơ

Mở chi tiết lô, chọn khu vực hồ sơ, tải tài liệu lên và chọn đúng loại hồ sơ. Hệ thống hỗ trợ **PDF, PNG, JPEG**, tối đa **5 MB mỗi tệp**.

QC hoặc Admin kiểm tra tài liệu và xác minh trên hệ thống. Tải tệp lên và xác minh tệp là hai thao tác riêng; hồ sơ chưa được xác minh vẫn có thể khiến lô chưa đủ điều kiện sử dụng.

### Bước 3 — Kiểm tra chất lượng

QC hoặc Admin chọn **Bắt đầu kiểm soát** trên Dashboard, chọn một lô và xác nhận; hoặc mở màn hình **Kiểm tra chất lượng** để xử lý lô cần kiểm tra.

Ghi nhận độ ẩm, cảm quan, tạp chất và các tiêu chí bổ sung được cấu hình, sau đó lưu kết quả cùng ghi chú. Hệ thống tính kết quả theo chính sách hiện hành và lưu người kiểm tra, thời điểm, phiên bản chính sách.

**QC đạt chưa đồng nghĩa với được phép phối trộn.** Lô cần được xét duyệt tại Release Gate. Bắt đầu kiểm soát lại một lô đã duyệt sẽ làm mất hiệu lực phê duyệt hiện hành và yêu cầu thực hiện lại QC/phê duyệt.

### Bước 4 — Phê duyệt tại Release Gate

Mở **Release Gate**, chọn lô và kiểm tra các điều kiện:

| Điều kiện | Nội dung cần đáp ứng |
|---|---|
| Nguồn gốc | Có đầy đủ nhà cung cấp và vùng nguyên liệu |
| Hồ sơ | Đủ loại hồ sơ bắt buộc và các hồ sơ đã tải lên đều được xác minh |
| Chất lượng | Kết quả QC hiện hành đạt yêu cầu |
| Trạng thái lô | Không bị giữ hoặc lưu trữ |
| Tồn kho | Còn khối lượng khả dụng |

QC hoặc Admin xem các điều kiện chưa đáp ứng, bổ sung bằng chứng khi cần, rồi nhập lý do và xác nhận quyết định phê duyệt. Nếu cần giữ lô, ghi rõ lý do để bộ phận vận hành biết cách xử lý.

Backend và database kiểm tra lại điều kiện khi phê duyệt và khi sử dụng nguyên liệu. Thay đổi nguồn gốc, hồ sơ, chính sách QC hoặc kết quả kiểm tra có thể làm mất hiệu lực duyệt; lịch sử quyết định cũ vẫn được giữ lại.

### Bước 5 — Tạo mẻ phối trộn

Operator hoặc Admin mở **Phối trộn → Tạo mẻ phối trộn**:

1. Nhập mã mẻ, tên mẻ và ngày phối trộn.
2. Chọn các lô đã được phê duyệt và còn đủ tồn kho.
3. Nhập khối lượng lấy từ từng lô; kiểm tra tổng khối lượng và tỷ lệ hệ thống tính.
4. Xem lại thông tin, xác nhận và chờ thông báo thành công.

Khối lượng phải lớn hơn 0 và không vượt phần khả dụng. Hệ thống chỉ trừ tồn kho khi toàn bộ giao dịch thành công. Nếu quyền, trạng thái lô hoặc tồn kho thay đổi trong lúc thao tác, tải lại dữ liệu và kiểm tra trước khi gửi lại.

Khi cần điều chỉnh mẻ, nhập lý do và tạo phiên bản mới. Công thức gốc được giữ nguyên; tồn kho được bù trừ theo chênh lệch. Mẻ đã bắt đầu sản xuất không còn được điều chỉnh công thức.

### Bước 6 — Ghi nhận sản xuất và thành phẩm

Mở **Sản xuất & thành phẩm**, chọn mẻ và ghi nhận lần lượt các công đoạn: **Tiếp nhận → Phối trộn → Sấy → Đóng gói**.

Mỗi công đoạn cần phản ánh công việc đã hoàn thành thực tế và có ghi chú. Khi tạo thành phẩm, nhập mã, tên và khối lượng thực tế; tổng thành phẩm không được vượt khối lượng còn lại của mẻ.

### Bước 7 — Truy xuất và chia sẻ

Mở **Truy xuất nguồn gốc**, tìm theo mã lô, mã mẻ hoặc mã thành phẩm. Chọn đối tượng trong sơ đồ để xem nguồn đầu vào, khối lượng sử dụng và các quan hệ đầu ra.

Khi cần cung cấp thông tin cho đối tác, tạo liên kết chia sẻ hoặc QR cho đối tượng được chọn. Người giữ liên kết có thể xem phần thông tin truy xuất được chia sẻ; tệp QC và thông tin tài khoản nội bộ không được đưa vào nội dung công khai. Thu hồi liên kết khi không còn nhu cầu chia sẻ.

## 5. Các màn hình phục vụ vận hành

| Màn hình | Đường dẫn | Công việc thường dùng |
|---|---|---|
| Tổng quan | `/dashboard` | Xem KPI, lô cần xử lý, hoạt động gần đây và bắt đầu kiểm soát một lô |
| Quản lý lô trà | `/lots` | Tạo, tìm, lọc, xuất CSV và mở hồ sơ lô |
| Kiểm tra chất lượng | `/quality-control` | Ghi nhận QC theo tiêu chí doanh nghiệp |
| Release Gate | `/release-gate` | Kiểm tra điều kiện, phê duyệt hoặc giữ lô |
| Phối trộn | `/blending` | Quản lý mẻ, đầu vào và phiên bản công thức |
| Sản xuất & thành phẩm | `/production` | Ghi công đoạn và đầu ra thực tế |
| Truy xuất nguồn gốc | `/traceability` | Tra cứu quan hệ nguyên liệu, mẻ và thành phẩm |
| Báo cáo & phân tích | `/reports` | Theo dõi tồn kho, chất lượng, nguồn cung; xuất CSV và in |
| Thông báo | `/notifications` | Xử lý việc cần làm, mở hồ sơ liên quan và đánh dấu đã đọc |
| Lịch sử thao tác | `/history` | Tra cứu người thực hiện, thời điểm và nội dung thay đổi |
| Nhà cung cấp | `/suppliers` | Quản lý đối tác và cấp liên kết cổng tiếp nhận |
| Cài đặt & tiêu chí QC | `/settings` | Cấu hình tổ chức, chính sách QC và hồ sơ bắt buộc |
| Người dùng | `/users` | Cấp tài khoản, thay đổi vai trò và khóa/mở nhân sự |
| Kết nối ERP/API | `/integrations` | Nhập/xuất dữ liệu, quản lý API key và cấu hình webhook |
| Bản nháp ngoại tuyến | `/offline` | Lưu bản nháp lô trên thiết bị và đồng bộ có xác nhận |
| Tài khoản | `/account` | Đổi mật khẩu tài khoản đang đăng nhập |

Các thao tác ghi dữ liệu được giới hạn theo vai trò dù người dùng có thể nhìn thấy đường dẫn màn hình.

### Cổng nhà cung cấp

Admin hoặc Operator cấp liên kết cho từng nhà cung cấp. Đối tác gửi đề nghị tiếp nhận qua liên kết đó; nhân sự vận hành kiểm tra và chấp nhận hoặc từ chối trong ứng dụng. Chấp nhận đề nghị tạo lô nguyên liệu mới, chưa tự phê duyệt sử dụng. Liên kết có thể được đổi hoặc thu hồi.

### Làm việc khi mất kết nối

Bản nháp ngoại tuyến lưu trên thiết bị và gắn với tài khoản/tổ chức đã xác thực. Khi có mạng, đăng nhập đúng tài khoản, kiểm tra bản nháp rồi chủ động đồng bộ. Bản nháp trùng mã hoặc gửi lỗi được giữ lại để xử lý.

Hồ sơ nghiệp vụ trên server và bản nháp trên thiết bị là hai nguồn lưu trữ riêng. Xóa dữ liệu trình duyệt có thể làm mất bản nháp chưa đồng bộ. QC, phê duyệt và phối trộn luôn cần kết nối server.

### Kết nối hệ thống khác

Màn hình Kết nối ERP/API hỗ trợ nhập CSV/JSON có kiểm tra trước khi ghi, xuất dữ liệu, API key với phạm vi READ/IMPORT và webhook có chữ ký. Đội kỹ thuật cần cấu hình endpoint và xác minh ánh xạ dữ liệu trước khi kết nối ERP doanh nghiệp; hiện chưa có endpoint khách hàng được kiểm thử thực tế.

## 6. Xử lý tình huống thường gặp

| Tình huống | Cách xử lý |
|---|---|
| Lô QC đạt nhưng không chọn được khi phối trộn | Kiểm tra quyết định Release Gate còn hiệu lực, hồ sơ đã xác minh, trạng thái giữ/lưu trữ và tồn kho |
| Lô đã duyệt chuyển về cần kiểm tra | Xem lịch sử thay đổi; kiểm tra nguồn gốc, hồ sơ, QC và chính sách rồi thực hiện xét duyệt lại |
| Không tải được hồ sơ | Kiểm tra định dạng PDF/PNG/JPEG, dung lượng tối đa 5 MB và kết nối mạng |
| Không đủ quyền thao tác | Nhờ Admin kiểm tra vai trò; đăng nhập lại nếu phiên đã thay đổi |
| Mã lô hoặc mã mẻ bị trùng | Tìm đối tượng đã tồn tại hoặc dùng mã khác theo quy ước doanh nghiệp |
| Đồng bộ bản nháp thất bại | Giữ bản nháp, đăng nhập đúng tài khoản/tổ chức, kiểm tra trùng mã và lỗi hiển thị trước khi gửi lại |
| Cần ngừng sử dụng một lô | Giữ lô hoặc lưu trữ với lý do; dùng chức năng khôi phục khi phù hợp để bảo toàn lịch sử |

Ứng dụng hỗ trợ đổi mật khẩu khi người dùng đang đăng nhập và biết mật khẩu hiện tại. Luồng quên mật khẩu qua email và xác minh email chưa được triển khai; doanh nghiệp cần thống nhất quy trình hỗ trợ tài khoản trước khi mở rộng sử dụng.

## 7. Hướng dẫn kỹ thuật cơ bản

Phần này dành cho đội CNTT hoặc đơn vị triển khai. Người dùng nghiệp vụ truy cập bằng trình duyệt, không cần cài database trên máy cá nhân.

### Kiến trúc

| Thành phần | Công nghệ và trách nhiệm |
|---|---|
| Giao diện và API | Next.js, React 19, TypeScript; chạy trên Node.js/Vercel |
| Dữ liệu | Turso/libSQL tương thích SQLite; giữ SQL trigger, tồn kho và lịch sử theo tổ chức |
| Hồ sơ | Vercel Blob **private**; tải qua API đã kiểm tra tài khoản và tổ chức |
| Ngoại tuyến | IndexedDB và service worker; chỉ lưu bản nháp theo tài khoản |
| Kiểm thử | SQLite/libSQL thật ở local; kiểm tra Gate, transaction, quyền và migration |

Khối lượng lưu bằng gram nguyên. Tạo mẻ, ghi đầu vào, trừ tồn kho và audit nằm trong cùng transaction; giao dịch lỗi không để lại mẻ dở dang. Mật khẩu được băm có salt; cookie phiên dùng HttpOnly, SameSite và Secure trên HTTPS.

### Cài đặt

Yêu cầu Node.js **24**, npm và Git. Chạy các lệnh từ thư mục chứa `package.json`. Ví dụ dùng PowerShell; trên macOS/Linux thay `npm.cmd` bằng `npm`.

```powershell
npm.cmd ci
Copy-Item .env.example .env.local
```

Điền ba giá trị phía server vào `.env.local`:

| Biến | Mục đích |
|---|---|
| `TURSO_DATABASE_URL` | URL của database libSQL trên Turso |
| `TURSO_AUTH_TOKEN` | Token đọc/ghi database |
| `BLOB_READ_WRITE_TOKEN` | Token của Blob store **private** trên Vercel |

Không thêm tiền tố `NEXT_PUBLIC_` vào các biến này. Không commit file môi trường có secret. Ứng dụng build được khi chưa có credentials; nghiệp vụ cần storage sẽ trả thông báo chưa cấu hình.

### Khởi tạo schema và chạy ứng dụng

Với database đích mới, chưa có dữ liệu vận hành:

```powershell
npm.cmd run db:migrate
npm.cmd run dev -- --hostname 127.0.0.1 --port 5173
```

Lệnh migration lưu ledger/hash và chỉ áp dụng phần chưa có. Không sửa các tệp SQL đã được áp dụng. Mở **http://127.0.0.1:5173**, đăng nhập hoặc tạo tổ chức riêng.

Các lệnh ứng dụng chuẩn:

```powershell
npm.cmd run dev
npm.cmd run build
npm.cmd start
```

`dev` dùng cho phát triển; `build` tạo bản production trong `.next`; `start` chạy bản đã build. Dữ liệu SQLite và tài liệu của hệ thống cũ không tự được chuyển khi thay đổi biến môi trường.

Next.js cho phép máy chủ phát triển nhận yêu cầu tài nguyên từ `172.22.32.1`. Nếu địa chỉ phát triển thay đổi, cập nhật hostname trong `allowedDevOrigins` của `next.config.ts` rồi khởi động lại `npm.cmd run dev`. Nếu cảnh báo hydration nhắc đến `data-cc-prev-cursor`, tắt Custom Cursor for Chrome trên trang phát triển hoặc mở trang trong hồ sơ trình duyệt không có tiện ích này.

### Di chuyển dữ liệu hiện có

Xem [DEPLOYMENT.md](DEPLOYMENT.md) để thực hiện preflight, sao chép database, chuyển hồ sơ, xác minh và cutover. Công cụ giữ rowid/thứ tự lịch sử, mật khẩu băm, quan hệ và số gram; không phát lại các side effect của trigger khi nhập dữ liệu cũ. Bản nguồn được mở chỉ đọc; database đích có dữ liệu sẽ bị từ chối thay vì ghi đè.

Các công cụ đọc bản SQLite/export và các tệp cũ để di chuyển; ứng dụng đang chạy không còn phụ thuộc Cloudflare. Chưa thực hiện chuyển dữ liệu live vì tài khoản đích chưa được cấu hình.

### Kiểm thử và triển khai

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Có thể kiểm tra bản build local khi chưa cấu hình storage:

```powershell
npm.cmd start -- --hostname 127.0.0.1 --port 8790
# Trong terminal khác:
node tests/next-runtime.integration.mjs
```

Kiểm thử nghiệp vụ HTTP chỉ chạy trên tổ chức QA trong môi trường đã được cho phép. Kết quả gần nhất và phần chưa nghiệm thu nằm trong [COMPLETION-PLAN.md](COMPLETION-PLAN.md); kịch bản giao diện tại [BROWSER-QA.md](BROWSER-QA.md).

Trên Vercel, chọn framework Next.js, dùng `npm run build`, Output Directory mặc định `.next`, cấu hình ba biến môi trường và redeploy. Giữ `GIU_ENVIRONMENT=production`; không bật tạo dữ liệu thử trên production. Dùng Blob store private, thống nhất sao lưu/phục hồi database và người phụ trách sự cố trước khi vận hành.

Đường upload qua Vercel Function hiện phù hợp với tệp dưới 4 MB; hỗ trợ trọn mức 5 MB cần luồng upload trực tiếp có kiểm soát. Xem [DEPLOYMENT.md](DEPLOYMENT.md) để biết giới hạn nền tảng và quy trình bàn giao.

## 8. Tài liệu tham chiếu

| Tài liệu | Nội dung |
|---|---|
| [features.md](features.md) | Mục tiêu sản phẩm, nghiệp vụ và phạm vi chức năng gốc |
| [design.md](design.md) | Thiết kế website/ứng dụng, trải nghiệm và quy tắc giao diện |
| [flow.md](flow.md) | Yêu cầu điều chỉnh luồng và thành phần giao diện |
| [SPEC-CHECKLIST.md](SPEC-CHECKLIST.md) | Đối chiếu các hạng mục đã triển khai với đặc tả |
| [COMPLETION-PLAN.md](COMPLETION-PLAN.md) | Tiến độ, bằng chứng kiểm tra và công việc còn lại |
| [BROWSER-QA.md](BROWSER-QA.md) | Kịch bản nghiệm thu trên trình duyệt và các kích thước màn hình |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Thông tin Site và bằng chứng các lần triển khai |

README mô tả cách sử dụng của mã nguồn hiện tại. Với hệ thống hosted, đội triển khai cần đối chiếu phiên bản đang chạy trước khi đào tạo hoặc bàn giao cho doanh nghiệp.
