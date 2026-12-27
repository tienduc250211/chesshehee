# chesshehee

Một bàn cờ nhỏ của Tiến Đức để chơi cùng bạn bè, giải đố và tập khai cuộc.

- Ngồi cạnh nhau thì đi cờ ngay trên bàn ở sảnh. Trên điện thoại, chọn **Hai người chơi chung máy**. Ván này tự lưu trong trình duyệt và tính kết quả từ phía Trắng.
- Chơi từ xa thì chọn **Rủ bạn**, chọn thời gian rồi gửi mã phòng. Cả hai cần truy cập được cùng máy chủ. Địa chỉ localhost chỉ dùng trên máy đang chạy ứng dụng.
- Chọn **Ghép trận** để tìm người cùng thể thức. Nếu muốn tập một mình, chọn **Chơi với máy** hoặc **Đố vui**.
- Vào **Thêm → Khai cuộc** rồi chọn **Tập luyện với máy** để chơi tiếp từ thế cờ đã chọn.

## Chạy trên máy

Dùng Node.js 24 LTS và npm. Phiên bản Node tối thiểu là 22.13 do máy chủ sử dụng `node:sqlite`. Không cần khóa Gemini.

```sh
npm ci
npm run dev
```

Mở http://localhost:3000. Để thử hai người trên một máy, hãy mở hai cửa sổ độc lập, chẳng hạn cửa sổ thường và cửa sổ ẩn danh. Tạo phòng ở cửa sổ thứ nhất rồi nhập mã vào cửa sổ thứ hai. Link mời sẽ điền sẵn mã phòng.

## Kiểm tra và triển khai

```sh
npm run lint
npm test
npm run build
npm start
```

Lệnh lint kiểm tra kiểu TypeScript. Lệnh build tạo giao diện trong `dist/` và máy chủ trong `dist-server/`. Chạy npm start từ thư mục gốc với các gói phụ thuộc đã cài. Cần cả hai thư mục cho đấu online. Chỉ dùng npm run preview để xem giao diện tĩnh.

Có thể sao chép `.env.example` thành `.env`. Biến PORT mặc định là 3000. Máy chủ dùng `~/.chesshehee.sqlite` cho cài đặt mới và tiếp tục dùng `~/.openchess.sqlite` nếu có dữ liệu cũ. Biến CHESS_DB cho phép chọn vị trí khác. Máy chủ kiểm tra quyền ghi trước khi mở cổng. Khi triển khai, đặt tệp này trên ổ đĩa bền vững, ngoài thư mục phục vụ web và cấp quyền ghi cho tiến trình Node. Dùng HTTPS, chuyển tiếp WebSocket tại `/ws` và chạy một tiến trình máy chủ. Triển khai đồng thời frontend và backend vì định dạng đồng bộ đã thay đổi.

## Cách hoạt động

- Máy chủ xử lý nước đi, thời gian, đầu hàng, hòa và chat tại `server/game.ts`. Đồng hồ vẫn chạy trong lúc mất kết nối hoặc khởi động lại máy chủ.
- `server/rooms.ts` lưu phòng vào SQLite. Phòng chờ hết hạn sau 15 phút. Phòng kết thúc được giữ một giờ để đồng bộ. Hàng đợi ghép trận lưu trong RAM tối đa hai phút.
- Trình duyệt gửi lệnh qua HTTP và nhận trạng thái mới qua WebSocket. Khi mất WebSocket, ứng dụng chuyển sang hỏi trạng thái định kỳ. Tải lại cùng tab để vào lại phòng.
- Mỗi phiên khách dùng khóa ngẫu nhiên trong sessionStorage. Máy chủ chỉ lưu mã băm để xác định ghế. Ai có khóa sẽ có quyền của phiên đó. Không chia sẻ khóa. Người có mã phòng có thể xem bàn cờ khi cả hai ghế đã có người.
- Máy chơi cờ dùng Minimax và cắt tỉa alpha-beta. Máy và chức năng phân tích chạy trong Web Worker. Điểm phân tích ước lượng bằng cách so sánh các nước hợp lệ ở độ sâu một lượt, có thể bỏ qua chiến thuật dài.
- Vào Lịch Sử để phân tích hoặc mở chi tiết và tải PGN cho các ván mới. Ván cũ chỉ có FEN không đủ dữ liệu để dựng lại biên bản.

## Tài khoản và chơi với bạn

1. Mỗi người tạo tài khoản bằng tên người dùng (3–24 ký tự gồm chữ cái không dấu, số hoặc dấu gạch dưới) và mật khẩu (10–128 ký tự). Biệt danh không bắt buộc. Dùng tên người dùng để tìm nhau.
2. Vào **Bạn bè**, gửi lời mời rồi chờ người kia đồng ý.
3. Chọn thời gian và bấm **Mời chơi**. Khi người kia đồng ý, họ vào trận. Người gửi bấm **Vào bàn đang mở**.
4. Nếu cả hai đăng nhập và mỗi bên đã có lượt đi, kết quả được ghi vào **Xếp hạng**. Elo bắt đầu ở 1.200 cho từng thể thức. Điểm và bạn bè đi theo tài khoản. Cài đặt và lịch sử PGN nằm trên trình duyệt.

Mỗi lời mời chơi có hiệu lực năm phút. Chưa có khôi phục mật khẩu qua email.

## Chạy trên máy chủ cho bạn bè

[Triển khai chesshehee trên Render](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2Ftienduc250211%2Fchesshehee)

Cấu hình `render.yaml` triển khai giao diện, API và WebSocket trên cùng một địa chỉ HTTPS. Cấu hình dùng một máy chủ Starter và ổ đĩa 1 GB để giữ tài khoản, xếp hạng và phòng chơi. Hãy xem chi phí trong Render trước khi xác nhận. Khi dịch vụ báo Live, mở địa chỉ `onrender.com` mà Render cấp và thử tạo phòng bằng hai cửa sổ trình duyệt.

Dùng một dịch vụ hỗ trợ Docker, HTTPS, WebSocket tại đường dẫn /ws và ổ đĩa bền vững. Gắn ổ đĩa vào /data và chọn cổng 3000. Dùng một bản chạy duy nhất để mọi người vào cùng phòng và cùng cơ sở dữ liệu. Sau khi triển khai, gửi URL HTTPS của dịch vụ cho bạn bè.

Nếu mở được trang nhưng không chơi online được, hãy kiểm tra trên chính địa chỉ đang mở:

1. `GET /api/health` cần trả HTTP 200 với JSON có `status: "ok"`. HTML hoặc HTTP 404 thường cho thấy URL đang phục vụ frontend tĩnh hoặc thiếu định tuyến đến API. HTTP 5xx cho thấy cần xem log của máy chủ.
2. Khi vào sảnh, mở Network trong trình duyệt và kiểm tra `/ws`. Kết nối bình thường bắt đầu bằng HTTP 101 rồi nhận `{"ready":true}`. Nếu proxy chặn WebSocket nhưng API HTTP vẫn dùng được, trò chơi đồng bộ bằng HTTP và có thể chậm hơn.
3. Nếu đăng nhập mất sau khi làm mới trang, kiểm tra phản hồi đăng nhập có đặt cookie `chesshehee_session` và các yêu cầu tiếp theo gửi cookie trên cùng địa chỉ. Proxy HTTPS cần truyền `X-Forwarded-Proto: https` và giữ đúng host. Đừng chia sẻ giá trị cookie.
4. Dùng `npm run build && npm start` để chạy cả ứng dụng. Nếu Vercel chỉ chạy Vite và phục vụ `dist/`, tính năng tài khoản, bạn bè, Elo và phòng online cần triển khai thêm máy chủ Node với SQLite lưu lâu dài. Build frontend thành công chỉ xác nhận được phần giao diện.

Có thể chạy container trên một máy chủ bạn quản lý bằng các lệnh sau, rồi cấu hình HTTPS ở proxy phía trước ứng dụng.

    docker build -t chesshehee .
    docker run -d --name chesshehee --restart unless-stopped -p 127.0.0.1:3000:3000 -v chesshehee-data:/data chesshehee

Sao lưu tệp SQLite trên ổ dữ liệu để giữ tài khoản, bạn bè, bảng xếp hạng và phòng.
