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

## Giới hạn

Chưa có đăng nhập tài khoản đa thiết bị. Đóng tab có thể làm mất quyền điều khiển ghế. Hồ sơ, bạn bè, Elo và lịch sử cá nhân vẫn nằm trên trình duyệt. Điểm do trình duyệt cung cấp chỉ phù hợp chơi giao hữu. Bảng xếp hạng có dữ liệu mẫu. Hệ thống chưa phù hợp cho giải đấu tính điểm chính thức.
