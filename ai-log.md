# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào |
|---|---|---|---|
| 1 | `[Nâng cao] Tách phần lịch ra file riêng ... làm giúp tôi bài này đúng với yêu cầu mà đề bài đưa ra` | Khởi tạo git baseline (`1cdb715`), rà soát toàn bộ các đường API trong `server/index.js` so với 27 test có sẵn, liệt kê các trường hợp chưa có test và 4 hành vi lạ cần giữ nguyên. | Đọc bảng rà soát trong `answers.md` và đối chiếu trực tiếp với `server/index.js`, `tests/booking.api.test.js`, `tests/safety.api.test.js`. |
| 2 | (Tiếp tục trong cùng phiên) Viết ít nhất 3 test giữ hành vi hiện tại và commit trước khi refactor | Viết thêm 6 test giữ hành vi trong `tests/bookings-characterization.api.test.js`, chạy `npm test` đạt 33/33 pass và commit riêng (`512a3e0`) trước khi sửa code server. | Chạy `npm test` và kiểm tra `git show --stat 512a3e0` xác nhận chỉ thêm 1 file test. |
| 3 | (Tiếp tục trong cùng phiên) Tách các đường về lịch sang `server/bookings.js`, không sửa file test | Tạo `server/bookings.js` chứa 4 nhánh xử lý `/api/bookings*`, rút gọn `server/index.js` (-203/+3 dòng), chạy lại `npm test` vẫn đạt 33/33 pass và commit riêng (`3d664ed`). | Kiểm tra `git diff --name-status 512a3e0 3d664ed` xác nhận chỉ đổi `server/bookings.js` và `server/index.js`, không đụng file test nào; lưu log vào `evidence/`. |
| 4 | (Tiếp tục trong cùng phiên) Build và mở web để kiểm tra đặt lịch, hủy một lịch, hủy một chuỗi lặp | Cài phụ thuộc (`npm ci`), build `dist/` (`npm run build`), khởi chạy server tại `http://localhost:5191`, gọi browser subagent nhưng không kết nối được Chrome vì chưa bật remote debugging (`DevToolsActivePort`). | Kiểm tra thông báo lỗi kết nối Chrome và ghi nhận rõ trạng thái chờ kiểm tra trình duyệt trong `answers.md`. |

## 2. Một chỗ agent làm lệch hoặc làm thiếu

- Lệch gì: Bước kiểm thử trực tiếp trên trình duyệt web (đặt lịch, hủy một lịch, hủy một chuỗi lặp và chụp ảnh vào `evidence/`) chưa tự hoàn thành được.
- Phát hiện bằng cách nào: Khi browser subagent kết nối tới Chrome, hệ thống báo lỗi `Could not find DevToolsActivePort for chrome at C:\Users\phuch\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`.
- Đã xử lý và kiểm lại ra sao: Đã build sẵn frontend, giữ server chạy tại `http://localhost:5191`, lưu đủ bằng chứng chạy lệnh (`evidence/test-after-refactor.txt`, `evidence/git-log-stat.txt`, `evidence/refactor-changed-files.txt`), và hướng dẫn bật `chrome://inspect/#remote-debugging` (hoặc tự mở `http://localhost:5191` để chụp ảnh bỏ vào `evidence/`) trước khi đẩy lên GitHub.
