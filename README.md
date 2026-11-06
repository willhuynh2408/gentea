# GIỮ LÔ

Nền tảng B2B quản lý lô trà: **tạo lô → hồ sơ → QC → phê duyệt → phối trộn → truy xuất**.

Đợt điều chỉnh theo `flow.md`: [đối chiếu và kiểm thử](FLOW-REPORT.md). Dashboard có bắt đầu kiểm soát theo một lô; danh sách hỗ trợ 10/20/50/100 dòng và bộ màu trà thống nhất.

Bản hosted: **https://giu-lo-gentea-2026.fernymallard.chatgpt.site** — quyền truy cập riêng tư theo chủ sở hữu Site. Xem [DEPLOYMENT.md](DEPLOYMENT.md) để biết bằng chứng triển khai và kiểm thử hosted.

## Khởi chạy

Yêu cầu Node.js 24 (các kiểm thử dùng `node:sqlite`), npm và Git. Trong PowerShell, dùng `npm.cmd` nếu máy chặn `npm.ps1`.

```powershell
cd D:\Projects\GenTea\giu-lo
npm.cmd ci
npm.cmd run dev -- --hostname 127.0.0.1 --port 5173
```

Mở `http://127.0.0.1:5173`. Cơ sở dữ liệu và kho tệp local của checkout hiện tại đã được khởi tạo; trạng thái nằm trong `.wrangler/state` và không được đưa lên Git.

Trên **checkout mới chưa có database local**, build rồi chạy từng migration một lần, đúng thứ tự, trước khi khởi động dev:

```powershell
npm.cmd run build
Get-ChildItem drizzle/*.sql | Sort-Object Name | ForEach-Object {
  node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file $_.FullName
  if ($LASTEXITCODE -ne 0) { throw 'Migration failed; stop and inspect before continuing.' }
}
```

Không chạy lại migration đã áp dụng. Database local và database hosted độc lập; Sites áp dụng migration khi publish. Không xóa hoặc sửa migration đã áp dụng, hãy tạo migration mới.

## Trải nghiệm

- `/` — website giới thiệu.
- `/demo` — phiên minh họa riêng với 8 lô và 1 mẻ đã ghi nhận; chọn hoặc đổi Admin / QC / Operator trong tổ chức demo đó.
- `/login` — đăng nhập tài khoản nhân sự hoặc khởi tạo tổ chức mới, bắt đầu bằng dữ liệu trống.
- `/users` — quản trị viên của tổ chức thật cấp tài khoản nhân sự; không gửi email tự động.
- `/account` — đổi mật khẩu, kết thúc mọi phiên đăng nhập của tài khoản.
- `/suppliers`, `/users`, `/settings`, `/notifications` — nhà cung cấp, nhân sự nhiều vai trò/khóa, chính sách QC/hồ sơ và việc cần xử lý.
- `/reports` — báo cáo theo ngày, xu hướng QC/nguồn cung, CSV và bản in.
- `/production` — điều chỉnh mẻ, bốn công đoạn và thành phẩm thực tế.
- `/integrations` — CSV/JSON, API key READ/IMPORT và outbox webhook có chữ ký.
- `/offline` — bản nháp IndexedDB theo tài khoản/tổ chức và đồng bộ rõ ràng.
- `/trace/[token]`, `/supplier-portal/[token]` — truy xuất QR và cổng đối tác chỉ khi liên kết được cấp.
- `/dashboard`, `/lots`, `/lots/new`, `/lots/[id]`, `/quality-control`, `/release-gate`, `/blending`, `/blending/new`, `/blending/[id]`, `/traceability`, `/history`.

Tài khoản nhân sự không thể dùng API demo để đổi vai trò. Demo tồn tại theo cookie phiên (7 ngày); rời phiên demo làm mất đường truy cập bằng cookie cũ. Tài khoản nhân sự có thể đăng nhập lại vào đúng tổ chức bằng email/mật khẩu.

## Kịch bản demo xuyên suốt

1. Vào `/demo` với Admin. Xem LOT-002 thiếu hồ sơ, LOT-006 QC không đạt.
2. Tạo một lô mới với nguồn cung, vùng nguyên liệu và khối lượng.
3. Trong tab Hồ sơ, tải PDF/PNG/JPEG tối đa 5 MB. QC/Admin xác minh tệp.
4. Ghi QC: độ ẩm ≤ 7%, cảm quan đạt, tạp chất đạt; nhập ghi chú. Đây là **bộ tiêu chí minh họa**, không phải chuẩn pháp lý.
5. Release Gate kiểm tra 5 điều kiện, xác nhận quyết định và lý do phê duyệt.
6. Operator/Admin chọn nhiều lô, nhập khối lượng, kiểm tra tỷ lệ và xác nhận tạo mẻ.
7. Tra mã mẻ để xem nguồn đầu vào; tra mã lô để xem các mẻ đã sử dụng.
8. Ghi QC mới không đạt hoặc giữ lô. Lô bị chặn khỏi giao dịch mới; liên kết của mẻ cũ vẫn còn.

## Kiểm thử

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
# Cần dev/built server đang chạy, database local đã migrate:
npm.cmd run test:api
npm.cmd run test:auth
npm.cmd run test:management
npm.cmd run test:completion
# Bản build đang chạy bằng npm start trên 8787:
npm.cmd run test:worker
```

`TEST_BASE_URL` chọn endpoint thử nghiệm khác. HTTP tests tạo dữ liệu QA trong tổ chức riêng, không sửa tổ chức của người dùng. Không chạy bộ HTTP mutating này lên hệ thống có dữ liệu vận hành khi chưa chọn đúng môi trường test.

Chi tiết đối chiếu hai đặc tả và giới hạn xác minh: [TEST-REPORT.md](TEST-REPORT.md).

## Kiến trúc và quy tắc

- React 19, TypeScript strict, Vinext/Next App Router, Lucide, CSS responsive theo màu GIỮ LÔ.
- D1 SQLite lưu dữ liệu bền vững; R2 lưu hồ sơ riêng, tải qua API đã kiểm tra tổ chức.
- Mật khẩu PBKDF2-SHA256 với salt ngẫu nhiên; cookie phiên HttpOnly, SameSite=Strict, Secure trên HTTPS; database chỉ lưu hash token.
- Login có giới hạn 10 lần thử / email / 15 phút. Tạo phiên ràng buộc với hash mật khẩu vừa xác minh để tránh race với đổi mật khẩu.
- Mọi query dữ liệu nghiệp vụ gắn `organization_id`; kiểm tra quyền ở server. Trigger database kiểm tra vai trò QC/release/blend và điều kiện sử dụng.
- Khối lượng được lưu bằng gram nguyên. Một `DB.batch` tạo mẻ, chèn mọi đầu vào, trừ tồn kho và audit; bất kỳ lỗi nào đều rollback toàn bộ.
- Trigger kiểm tra lại phê duyệt, hồ sơ, QC, tồn kho khi chèn từng đầu vào. QC/hồ sơ/nguồn gốc mới làm mất hiệu lực phê duyệt cũ.
- Quyết định phê duyệt, QC, đầu vào mẻ và audit là lịch sử bất biến. Mẻ lưu tham chiếu quyết định phê duyệt tại thời điểm dùng.
- Lịch sử của từng lô có API riêng, phân trang bằng cursor; không phụ thuộc 300 hoạt động mới nhất ở Dashboard.

## Đối chiếu phạm vi

Các module P0/P1/P2 của hai đặc tả đã có mã và tương tác với dữ liệu thật hoặc demo có nhãn. Xem từng mục và giới hạn bằng chứng tại [SPEC-CHECKLIST.md](SPEC-CHECKLIST.md), kết quả tester tại [TEST-REPORT.md](TEST-REPORT.md), và review độc lập tại [SPEC-AUDIT.md](SPEC-AUDIT.md).

Responsive và keyboard behavior đã triển khai; visual QA trên browser thật chưa xác minh vì browser access host không kết nối. ERP có API/import/export/outbox được kiểm thử, chưa kết nối ERP khách hàng. Các liên kết công khai và giao hàng webhook chỉ phát sinh khi người dùng chủ động thực hiện.

Ngưỡng 7% mặc định là minh họa, không phải chuẩn pháp lý. Admin cấu hình theo quy trình doanh nghiệp; thay chính sách thu hồi QC/phê duyệt hiện hành, giữ nguyên bằng chứng lịch sử. Xóa lô được thực hiện bằng lưu trữ có thể khôi phục. Khôi phục tài khoản/email tự động không nằm trong chức năng đặc tả hiện tại.

## Hosting

Danh tính Site và binding D1/R2 nằm trong `.openai/hosting.json`. Giữ nguyên `project_id`; không đưa `.wrangler`, `.env`, token, tệp upload hay dữ liệu local vào Git. Người dùng đã cho phép gửi nguồn lên Sites và xuất bản ngày 06/11/2026, sau lần kiểm duyệt trước đó chặn vì thiếu sự cho phép. Giữ nguyên quyền riêng tư hiện có; trạng thái deployment phải dựa trên kết quả native Sites.

Lần xuất bản đầu đã được native Sites xác nhận thành công và smoke test hosted đạt 19 kiểm tra. Script `tests/hosted.integration.mjs` nhận cấu hình và token truy cập Site qua stdin ẩn, không lưu token ra tệp/argv. Chỉ dùng với Site và dữ liệu QA đã được cho phép.
