# Cấp tài khoản GIỮ LÔ Business

Người dùng đăng nhập bằng tài khoản đã được cấp tại `/login`. Quản trị viên của tổ chức dùng trang thành viên để thêm tài khoản và phân quyền trong tổ chức hiện tại.

## Tạo tổ chức và quản trị viên đầu tiên

Người vận hành có quyền ghi vào cơ sở dữ liệu thực hiện bước này sau khi xác minh tổ chức, người nhận quyền và cơ sở dữ liệu đích. Dùng cơ sở dữ liệu đã áp dụng migration và nạp `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` từ kho bí mật của môi trường đích.

Trong thư mục `giu-lo`, truyền mật khẩu ban đầu dài 12–128 ký tự từ trình quản lý mật khẩu qua stdin. Ví dụ dưới đây dùng `password-manager-command` làm tên lệnh đại diện.

```text
password-manager-command | node scripts/provision-organization.mjs --organization "Tên tổ chức" --name "Họ tên quản trị viên" --email "name@company.vn"
```

Lệnh tạo tổ chức, tài khoản quản trị và sự kiện `ORGANIZATION_PROVISIONED` trong cùng giao dịch. Kết quả chỉ in ID tổ chức và ID tài khoản. Sự kiện lưu tên tài khoản hệ điều hành đã chạy lệnh trong `provisioned_by` và gắn với tài khoản mới. Chuyển mật khẩu ban đầu cho người nhận qua kênh bảo mật của tổ chức. Người dùng có thể đổi mật khẩu sau khi đăng nhập.

## Kiểm thử HTTP với dữ liệu riêng

`npm run test:auth`, `npm run test:completion` và `node --test tests/production-isolation.integration.mjs` dùng cơ sở dữ liệu QA riêng đã áp dụng migration. Đặt `TEST_DATABASE_URL` trỏ đến cùng cơ sở dữ liệu mà ứng dụng QA đang sử dụng. Với cơ sở dữ liệu từ xa, nạp `TEST_DATABASE_AUTH_TOKEN` bằng kho bí mật QA. Các suite tạo tổ chức QA thông qua kết nối cơ sở dữ liệu và đăng nhập qua API thông thường.

`node tests/hosted.integration.mjs` nhận `qaAccount` gồm `email` và `password` trong JSON qua stdin, cùng cấu hình máy chủ đã dùng trước đây. Dùng một tổ chức QA được tạo riêng và còn trống vì suite ghi dữ liệu kiểm thử. Suite xác minh đăng ký công khai bị từ chối và tiếp tục kiểm tra nghiệp vụ bằng tài khoản đã được cấp.
