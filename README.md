# ♟️ Chess Kid by Coach Fungdvie

Ứng dụng web học và luyện tập cờ vua tương tác vui nhộn dành riêng cho trẻ em từ **4–8 tuổi** và **Phụ huynh / Huấn luyện viên**, xây dựng bằng **React + TypeScript + Tailwind CSS + chess.js + react-chessboard**.

## 🚀 Cách khởi chạy trên máy

```bash
npm install
npm run dev
```

Mở trình duyệt tại địa chỉ hiển thị trên terminal (thường là `http://localhost:5173`).

## 🌟 Tính năng nổi bật (Tích hợp đầy đủ Prompt 1 + Prompt 2 + Prompt 3 + Cổng tài khoản Lichess/Chess.com)

0. **Cổng Đăng ký & Đăng nhập bắt buộc bằng Lichess.org hoặc Chess.com**:
   - Trước khi vào web, người dùng bắt buộc tạo tài khoản hoặc đăng nhập bằng tài khoản cờ vua có thật trên **Lichess.org** hoặc **Chess.com**.
   - Hệ thống kiểm tra trực tiếp qua API chính thức của Lichess / Chess.com (tự động chặn username không tồn tại, lấy Elo Rapid/Blitz/Puzzle và Avatar thật của tài khoản).
   - Lưu tiến độ độc lập cho từng tài khoản học sinh và hỗ trợ chuyển đổi/đăng xuất nhiều bé trên cùng thiết bị.

1. **Giao diện thân thiện cho bé 4–8 tuổi**:
   - Tông màu tươi sáng (Xanh dương bầu trời, Vàng nắng, Xanh lá cây tươi, Trắng kem).
   - Quân cờ **Hoạt hình 2D dễ thương** (có thể chuyển đổi qua lại với quân cờ tiêu chuẩn 2D).
   - Chạm vào quân cờ hiển thị **chấm tròn xanh lá** gợi ý nước đi hợp lệ (hỗ trợ cả chạm-chọn trên iPad lẫn kéo-thả).
   - Hiệu ứng **pháo hoa + âm thanh vỗ tay** khi giải đúng; **rung nhẹ + âm thanh vui nhộn** khi đi sai.
   - Tích hợp **Giọng đọc tiếng Việt (`🔊`)** đọc câu lệnh ngắn gọn cho từng bài tập.

2. **Khu vực Luyện tập 4 Cấp độ kết nối trực tiếp Kho Bài Tập Lichess.org & Mini-games**:
   - **Tự động tải kho bài tập thực chiến từ Lichess.org** (lọc mức độ *Siêu dễ / Easiest* dành riêng cho bé 4–8 tuổi), tự động sinh lời dẫn giọng đọc tiếng Việt và gợi ý nước đi thông minh.
   - Cho phép chọn **10 chuyên đề Lichess** (`Chiếu hết 1 nước`, `Chiếu hết 2 nước`, `Ăn quân treo`, `Đòn bắt đôi`, `Đòn ghim`, `Phòng thủ thoát hiểm`...), tải bài mới vô tận và giải **Bài tập Lichess Hôm Nay (Daily Puzzle)**.
   - **Cấp độ 1**: Bài tập Lichess 1 bước + Mini-game **Săn Sao Trên Bàn Cờ** (5 màn) + Mini-game **Cuộc Chiến Quân Tốt**.
   - **Cấp độ 2**: Tìm quân bị treo & Đòn chiến thuật Lichess.
   - **Cấp độ 3**: Thoát chiếu & Phòng thủ quy tắc vàng **A - B - C** (Ăn - Chắn - Chạy).
   - **Cấp độ 4**: Chiếu hết 1–2 nước (**Mate in 1 & Mate in 2** trực tiếp từ Lichess).
   - Trong **Góc HLV**, hỗ trợ **Nhập hàng loạt từ Lichess** hoặc **Lấy 1 bài bất kỳ theo Mã ID / Link Lichess** đưa thẳng lên Bàn cờ trực quan.

3. **Đấu tập với Bạn Gấu AI (3 mức độ mầm non & tiểu học)**:
   - 🍼 **Gấu Con (4–5 tuổi)**: Đi quân ngẫu nhiên, hay để sơ hở nhẹ cho bé bắt quân.
   - 🐼 **Gấu Trúc (5–7 tuổi)**: Biết ăn quân treo nhưng vẫn nhường cơ hội chiến thuật cho bé.
   - 🐻 **Gấu Nâu (6–8 tuổi)**: Biết phối hợp quân & tìm chiếu hết cơ bản.
   - Hỗ trợ nút **Gợi ý nước hay** và **Đi lại 1 bước**.

4. **Bảng thành tích của Bé & Báo cáo cho Phụ huynh**:
   - Chọn **8 Avatar thú cưng đáng yêu**, đặt tên & độ tuổi của bé.
   - Thống kê chi tiết tiến độ theo từng chủ đề, huy hiệu mini-game, kết quả đấu Bạn Gấu và lời khuyên tự động từ **Coach Fungdvie**.

5. **Bảng tin Giải đấu Cờ vua Trẻ Việt Nam**:
   - 4 giải đấu mẫu (Sắp diễn ra, Đang diễn ra, Đã kết thúc) cho các bảng `U5`, `U6`, `U7`, `U8` kèm **Form đăng ký nhanh** cho phụ huynh.

6. **Góc Huấn luyện viên (Admin Dashboard - Mật khẩu mặc định: `1234`)**:
   - **Bàn cờ tự xếp thế cờ trực quan (Visual Board Editor)**: Chọn quân đặt lên bàn cờ hoặc kéo-thả, chọn Trắng/Đen đi trước, sau đó **đi thử trực tiếp 1–3+ nước đáp án trên bàn cờ** để lưu ngay thành bài tập mới cho học sinh.
   - Quản lý thêm/sửa/xóa Giải đấu và xem danh sách phụ huynh đã đăng ký.
   - **Sao lưu & Khôi phục file JSON** (Export / Import toàn bộ bài tập, giải đấu và danh sách đăng ký).
