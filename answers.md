# Báo cáo bài tập: Tách phần lịch ra file riêng (`server/bookings.js`)

## 1. Bảng liệt kê đường API và trường hợp chưa có test (trước khi bổ sung)

| Đường API | Đã có test trước đó | Trường hợp chưa có test / còn thiếu | Đã chọn viết test giữ hành vi? |
|---|---|---|---|
| `GET /api/health` | Trả `200 {ok: true}` | Không có thiếu sót đáng kể | Không cần |
| `GET /api/rooms` | `GET /api/rooms?date=...` trả kèm `bookedSlots` | Gọi `GET /api/rooms` **không có** `?date` (trả danh sách phòng không có trường `bookedSlots`) | **Có (Test #6)** |
| `GET /api/bookings` | Lọc theo `?owner=Nam` | Gọi `GET /api/bookings` **không có** `?owner` phải trả đủ lịch của mọi người (cả `Nam` và `Hà`), sắp xếp tăng dần theo `date, start_time, id`; đồng thời `?owner=Nam` chỉ trả lịch của `Nam` | **Có (Test #1)** |
| `POST /api/bookings` | Đặt đơn, trùng giờ, nối tiếp, lặp tuần `weeks=1`, trùng một phần (`skipConflicts` false/true), JSON lỗi, tiêu đề rỗng/khoảng trắng, ngày không tồn tại, phòng không tồn tại | 1) Lặp tuần khi **tất cả các tuần đều trùng** (`availableDates.length === 0`, kể cả khi `skipConflicts: true`) -> `409`<br>2) `weeks > 12`, số thập phân (`2.5`), hoặc chuỗi (`'3'`) -> `400`<br>3) `owner` chỉ gồm khoảng trắng | **Có (Test #2)** |
| `PATCH` / `POST /api/bookings/:id/cancel` | `PATCH` với `scope: 'single'` và `scope: 'following'`, `404`, `409` lịch quá khứ/đang diễn ra, JSON lỗi | 1) Gọi bằng phương thức **`POST`** với **body rỗng** (mặc định `scope = 'single'`)<br>2) Hủy lại lịch tương lai **đã ở trạng thái `cancelled`** (idempotent, trả `200` với `cancelledIds: []`)<br>3) `scope: 'following'` khi **toàn bộ các buổi còn `booked`** từ mốc đó trở đi đều đã bắt đầu/đã qua -> `409`<br>4) `scope: 'following'` trên lịch đơn (`seriesId = null`) | **Có (Test #3, #4)** |
| `PATCH /api/bookings/:id/reschedule` | `404`, `400` giờ sai, `409` lịch đã hủy / đã qua / trùng lịch khác, `200` đổi giờ thành công | 1) Body **JSON lỗi** -> `400 {error: 'Dữ liệu không hợp lệ'}`<br>2) Sai phương thức (`POST`) -> `404`<br>3) Đổi giờ sang khung giờ vừa có lịch **đã hủy** được phép (`200`), đồng thời kiểm tra dữ liệu thực sự cập nhật khi đọc lại từ `GET /api/bookings` và `GET /api/rooms?date=...` | **Có (Test #5)** |
| `/api/*` không tồn tại | Chưa có test | Trả `404 {error: 'Không tìm thấy'}` | **Có (Test #6)** |

---

## 2. Các hành vi lạ ghi nhận (giữ nguyên, không sửa trong commit refactor)

1. **`POST /api/bookings` cho phép đặt lịch trong quá khứ:** Handler không kiểm tra `isBookingNotStarted` khi tạo mới (các test có sẵn cũng dựa vào hành vi này để tạo dữ liệu quá khứ khi test hủy/đổi giờ).
2. **`POST /api/bookings` không `.trim()` trước khi lưu DB:** `isFilled` kiểm tra `value.trim() !== ''`, nhưng giá trị lưu vào cột `owner` và `title` vẫn giữ nguyên khoảng trắng đầu/cuối.
3. **Hủy lại lịch đã `cancelled` hành xử khác nhau giữa tương lai và quá khứ:** Ở nhánh `single`, code kiểm tra `!isBookingNotStarted(existing, current)` trước khi kiểm tra `existing.status === 'booked'`, nên hủy lại lịch tương lai đã hủy trả `200` (`cancelledIds: []`), còn hủy lại lịch quá khứ đã hủy trả `409`.
4. **Giá trị `scope` lạ ở `/cancel` không báo lỗi `400`:** Nếu gửi `{scope: 'all'}` hoặc giá trị khác `'following'`, server âm thầm dùng mặc định `'single'`.

---

## 3. So sánh số test trước và sau refactor

| Giai đoạn | Commit | Số suite | Tổng số test | Pass | Fail | Ghi chú |
|---|---|---:|---:|---:|---:|---|
| Baseline ban đầu (`starter-booking-app`) | `1cdb715` | 3 | 27 | 27 | 0 | `booking.api.test.js` (14), `date.test.js` (7), `safety.api.test.js` (6) |
| Sau khi bổ sung test giữ hành vi (trước refactor) | `512a3e0` | 4 | **33** | **33** | 0 | Thêm `tests/bookings-characterization.api.test.js` (+6 test) |
| Sau khi tách sang `server/bookings.js` | `3d664ed` | 4 | **33** | **33** | 0 | **Không sửa bất kỳ file test nào** |

Xem đầy đủ kết quả chạy lệnh tại [evidence/test-after-refactor.txt](evidence/test-after-refactor.txt).

---

## 4. Danh sách file thay đổi trong commit refactor (`3d664ed`)

Lệnh kiểm tra: `git diff --name-status 512a3e0 3d664ed` (lưu tại [evidence/refactor-changed-files.txt](evidence/refactor-changed-files.txt)):

| Trạng thái | Đường dẫn file | Thay đổi |
|---|---|---|
| `A` (Added) | `server/bookings.js` | Chứa toàn bộ xử lý API lịch: `GET /api/bookings`, `POST /api/bookings`, `PATCH/POST /api/bookings/:id/cancel`, `PATCH /api/bookings/:id/reschedule` |
| `M` (Modified) | `server/index.js` | Gỡ 203 dòng logic lịch, gọi `handleBookingsRequest(request, response, url, send)` từ `./bookings.js` |

Xác nhận: Không có file nào trong thư mục `tests/` bị chỉnh sửa ở commit refactor. Lịch sử commit đầy đủ lưu tại [evidence/git-log-stat.txt](evidence/git-log-stat.txt).

---

## 5. Kiểm tra trực tiếp trên web (`http://localhost:5191`)

| Kịch bản kiểm tra | Trạng thái | Ghi chú |
|---|---|---|
| 1. Đặt một lịch đơn | Chờ xác nhận trên trình duyệt | Server đã build (`npm run build`) và chạy tại `http://localhost:5191`, chưa tự động kết nối được Chrome do chưa bật `chrome://inspect/#remote-debugging` |
| 2. Hủy một lịch đơn (có bước xác nhận tiếng Việt, giữ thẻ `Đã hủy` khi tải lại) | Chờ xác nhận trên trình duyệt | Cần mở web hoặc bật remote debugging để chạy và chụp ảnh vào `evidence/` |
| 3. Đặt & hủy một chuỗi lặp hàng tuần (`Từ lịch này trở đi`) | Chờ xác nhận trên trình duyệt | Cần mở web hoặc bật remote debugging để chạy và chụp ảnh vào `evidence/` |
