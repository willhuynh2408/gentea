# Triển khai và chuyển dữ liệu GIỮ LÔ

Kiến trúc hiện hành: **Next.js trên Vercel + Turso/libSQL + Vercel Blob private**. Backend không còn cần Cloudflare Workers, D1, R2 hoặc các credentials Cloudflare.

## Chuẩn bị dịch vụ đích

1. Tạo database **libSQL-compatible** trên Turso để giữ đầy đủ cú pháp và SQL trigger SQLite. Lấy URL và token đọc/ghi của database. Với Turso CLI, `turso db create giu-lo` tạo database libSQL khi không thêm cờ `--tursodb`; xem [Turso quickstart](https://docs.turso.tech/quickstart).
2. Trong Vercel → dự án → Storage, tạo/kết nối **Blob store private**. Dùng token `BLOB_READ_WRITE_TOKEN` của store đó; không dùng store public cho hồ sơ.
3. Thêm ba biến server cho môi trường triển khai, không dùng `NEXT_PUBLIC_`:

```dotenv
TURSO_DATABASE_URL=libsql://your-database.turso.io
TURSO_AUTH_TOKEN=<database-token>
BLOB_READ_WRITE_TOKEN=<private-store-token>
GIU_ENVIRONMENT=production
```

Mẫu không chứa secret: [.env.example](.env.example). Trên local, lưu giá trị trong `.env.local`. Các lệnh migration tự đọc `.env` rồi `.env.local`. Không gửi token qua chat hoặc đưa vào Git.

## Cấu hình Vercel

| Cấu hình | Giá trị |
|---|---|
| Root Directory | Thư mục chứa `package.json` và `vercel.json`; chọn `giu-lo` nếu repository chứa thư mục cha |
| Framework | Next.js |
| Build Command | `npm run build` |
| Output Directory | Next.js default / `.next`; bỏ cấu hình `.output` cũ |
| Node.js | 24 được khuyến nghị |
| Storage | Turso/libSQL + Blob private theo ba biến server ở trên |

Sau khi push mã nguồn và lưu biến môi trường, redeploy để nhận cấu hình. Build không tự migrate database, không tạo dữ liệu thử và không cần credentials live.

## Khởi tạo database mới

Chỉ dùng bước này nếu bắt đầu với tổ chức và dữ liệu trống:

```powershell
npm.cmd run db:migrate
```

Migrations trong `drizzle/` được áp dụng theo thứ tự, trong transaction, có ledger/hash để tránh chạy lại hoặc âm thầm đổi migration đã áp dụng. Database libSQL giữ các trigger QC, Release Gate, tồn kho, quyền và lịch sử hiện có.

## Chuyển database đang có dữ liệu

Đây là quy trình sao chép sang đích trống; không ghi đè dữ liệu vận hành.

1. Dừng ghi trên hệ thống nguồn và lấy bản SQLite/export nhất quán kèm đầy đủ tệp hồ sơ. Không lấy riêng file SQLite đang ghi mà bỏ WAL.
2. Giữ bản sao lưu nguồn. Công cụ mở nguồn chỉ đọc và không xóa dữ liệu cũ.
3. Kiểm tra trước khi chuyển, dùng đường dẫn bản snapshot của bạn:

```powershell
npm.cmd run db:inspect -- --source "D:/backups/giu-lo-source.sqlite"
```

4. Đặt URL/token của **database đích** trong môi trường rồi sao chép:

```powershell
npm.cmd run db:migrate -- --source "D:/backups/giu-lo-source.sqlite" --copy
```

Công cụ tạo schema và chép toàn bộ dữ liệu trong một write transaction; tạm bỏ rồi khôi phục trigger để không trừ tồn kho hoặc tạo audit lần nữa. Giữ nguyên rowid, mã đối tượng, mật khẩu băm, token, quan hệ và số gram. Xác minh số dòng, hash nội dung, foreign keys và integrity trước commit. Đích đã có dữ liệu, schema lệch hoặc dữ liệu lỗi sẽ bị từ chối.

Provider bookkeeping được bỏ qua; không coi metadata nội bộ như bản ghi nghiệp vụ. Không chạy ứng dụng cho người dùng ghi vào database đích trước khi migration và xác minh hoàn tất.

## Chuyển hồ sơ sang Blob private

Công cụ hỗ trợ dữ liệu local cũ: SQLite chứa bảng `documents`, metadata `_mf_objects` và thư mục các binary object. Đối với nguồn hosted, cần owner-export tương ứng; script không tự lấy được tệp riêng tư từ tài khoản chưa cấp quyền.

Preflight đọc toàn bộ bản ghi và xác minh tệp tồn tại, kích thước và SHA-256 trước khi upload:

```powershell
npm.cmd run files:migrate -- --database "D:/backups/giu-lo-source.sqlite" --metadata "D:/backups/objects.sqlite" --blobs "D:/backups/blobs" --dry-run
```

Sau khi đặt `BLOB_READ_WRITE_TOKEN` của store đích private:

```powershell
npm.cmd run files:migrate -- --database "D:/backups/giu-lo-source.sqlite" --metadata "D:/backups/objects.sqlite" --blobs "D:/backups/blobs" --copy
```

Storage key giữ nguyên nên liên kết hồ sơ trong database không cần đổi. Upload dùng access private, không random suffix, không ghi đè và không tự retry mù quáng; đọc lại để kiểm tra hash. Nếu bị ngắt, chạy lại để xác minh/bỏ qua tệp đã trùng nội dung và tiếp tục tệp còn thiếu. Nội dung khác tại cùng key làm migration dừng. Các marker hồ sơ thử `__demo__` không bị biến thành file thật.

## Xác minh và cutover

- Kiểm tra tổng số tổ chức, người dùng, lô, mẻ, tồn kho, QC và audit giữa nguồn/đích.
- Đăng nhập bằng tài khoản đã chuyển; tải thử hồ sơ của đúng tổ chức.
- Thử thiếu hồ sơ/QC không đạt/chưa duyệt: tạo mẻ phải bị chặn.
- Tạo mẻ nhiều lô trong tổ chức QA: số gram trừ chính xác, audit và truy xuất đúng; lỗi phải rollback toàn bộ.
- Kiểm tra phê duyệt lại, thay chính sách, giữ/lưu trữ lô, công thức và lịch sử cũ.
- Chỉ chuyển lưu lượng sau khi các bước trên đạt. Nếu cần rollback, đưa lưu lượng về bản nguồn đang giữ nguyên; xử lý các ghi mới ở đích trước khi đổi lại để tránh mất dữ liệu.

Nguồn local đã được rehearsal vào **database libSQL local riêng**: 6.071 bản ghi trong 26 bảng, 58 trigger và 3 view được giữ nguyên; file nguồn không thay đổi. Preflight xác nhận 31 tệp vật lý cho 409 hồ sơ, 378 marker thử không có binary. Rehearsal chuyển 31 tệp sang thư mục đích local kiểm tra bằng cùng giao diện private SDK và xác minh resume; đây không phải upload Blob live.

Người dùng xác nhận đích chưa cấu hình. **Chưa chuyển database/file lên Turso/Blob thật và chưa xác minh deploy Vercel live.**

## Giới hạn và kiểm thử

Vercel Functions giới hạn payload 4,5 MB. Với đường upload API hiện tại, dùng hồ sơ dưới 4 MB để có chỗ cho multipart; tệp lớn hơn cần luồng upload trực tiếp có kiểm soát. Tham khảo [giới hạn Vercel](https://vercel.com/docs/functions/limitations).

`npm test` kiểm tra database/trigger/transaction, runtime, file riêng tư và migration trên libSQL/SQLite local. `node tests/next-runtime.integration.mjs` kiểm tra Next.js SSR, redirect và lỗi cấu hình an toàn khi chưa có storage. Các test có ghi dữ liệu chỉ chạy trên môi trường QA được cho phép.

Tài liệu nền tảng: [Turso SDK](https://docs.turso.tech/sdk/ts/reference), [Vercel Blob private](https://vercel.com/docs/vercel-blob/private-storage).

## Hệ thống nguồn trước chuyển đổi

Site cũ: `https://giu-lo-gentea-2026.fernymallard.chatgpt.site`, quyền riêng tư theo chủ sở hữu. Đây là hệ thống nguồn lịch sử, không tự nhận thay đổi backend Vercel. Không xóa database hoặc tệp cũ trong quá trình chuyển đổi. Định danh cũ trong `.openai/hosting.json` chỉ giữ để đối chiếu nguồn, không được app Next.js sử dụng.
