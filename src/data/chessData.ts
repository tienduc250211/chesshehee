import { TacticalPuzzle, ChessArticle, TimeControlConfig } from '../types';

export const TIME_CONTROLS: TimeControlConfig[] = [
  {
    key: '1+0',
    label: '1 phút (Bullet)',
    category: 'Bullet',
    baseMinutes: 1,
    incrementSeconds: 0,
    iconName: 'Zap',
  },
  {
    key: '3+0',
    label: '3 phút (Blitz)',
    category: 'Blitz',
    baseMinutes: 3,
    incrementSeconds: 0,
    iconName: 'Flame',
  },
  {
    key: '3+2',
    label: '3 + 2s (Blitz)',
    category: 'Blitz',
    baseMinutes: 3,
    incrementSeconds: 2,
    iconName: 'Flame',
  },
  {
    key: '5+0',
    label: '5 phút (Blitz)',
    category: 'Blitz',
    baseMinutes: 5,
    incrementSeconds: 0,
    iconName: 'Timer',
  },
  {
    key: '10+0',
    label: '10 phút (Rapid)',
    category: 'Rapid',
    baseMinutes: 10,
    incrementSeconds: 0,
    iconName: 'Clock',
  },
  {
    key: '15+10',
    label: '15 + 10s (Rapid)',
    category: 'Rapid',
    baseMinutes: 15,
    incrementSeconds: 10,
    iconName: 'Hourglass',
  },
];

export const INITIAL_PUZZLES: TacticalPuzzle[] = [
  {
    id: 'mate-f7', title: 'Điểm yếu f7', rating: 750, theme: ['Chiếu hết trong 1 nước'],
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    turnToMove: 'w',
    solutionMoves: [{ from: 'h5', to: 'f7', san: 'Qxf7#' }],
    hint: 'Tìm ô mà cả hậu lẫn tượng trắng cùng nhắm tới.',
    explanation: 'Hậu bắt tốt f7. Tượng c4 bảo vệ hậu nên vua đen không thể bắt lại.'
  },
  {
    id: 'mate-f2', title: 'Đến lượt đen', rating: 850, theme: ['Chiếu hết trong 1 nước'],
    fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2',
    turnToMove: 'b',
    solutionMoves: [{ from: 'd8', to: 'h4', san: 'Qh4#' }],
    hint: 'Hai tốt f và g đã rời vị trí. Hãy nhìn đường chéo tới e1.',
    explanation: 'Hậu xuống h4. Trắng không thể chặn đường chiếu, bắt hậu hay chạy vua.'
  },
  {
    id: 'mate-rank', title: 'Hai xe phối hợp', rating: 1150, theme: ['Chiếu hết trong 2 nước'],
    fen: '3r2k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1',
    turnToMove: 'w',
    solutionMoves: [
      { from: 'e2', to: 'e8', san: 'Re8+' },
      { from: 'd8', to: 'e8', san: 'Rxe8' },
      { from: 'e1', to: 'e8', san: 'Rxe8#' }
    ],
    hint: 'Xe nào có thể chiếu trước trên hàng 8?',
    explanation: 'Xe d8 buộc phải bắt xe trắng. Xe còn lại lên e8 chiếu hết vì vua đen bị ba tốt chắn đường.'
  },
  {
    id: 'mate-knight', title: 'Một nước thí hậu', rating: 1450, theme: ['Chiếu thắt', 'Chiếu hết trong 2 nước'],
    fen: '5r1k/6pp/7N/3Q4/8/8/8/6K1 w - - 0 1',
    turnToMove: 'w',
    solutionMoves: [
      { from: 'd5', to: 'g8', san: 'Qg8+' },
      { from: 'f8', to: 'g8', san: 'Rxg8' },
      { from: 'h6', to: 'f7', san: 'Nf7#' }
    ],
    hint: 'Buộc xe đen chặn lối thoát của chính vua mình ở g8.',
    explanation: 'Mã h6 bảo vệ g8 nên chỉ xe mới bắt được hậu. Sau đó mã nhảy tới f7 và vua đen hết đường chạy.'
  }
];

export const CHESS_NEWS: ChessArticle[] = [
  {
    id: 'art-01',
    title: 'Chiến Lược Khai Cuộc: 5 Nguyên Tắc Vàng Của Đại Kiện Tướng',
    category: 'Khai cuộc',
    author: 'GM Nguyễn Ngọc Trường Sơn',
    publishDate: '15/03/2026',
    readTime: '6 phút',
    summary: 'Phân tích cách chiếm trung tâm, phát triển quân nhẹ nhịp nhàng và đảm bảo an toàn cho Vua trước nước thứ 10.',
    content: `Trong cờ vua hiện đại, việc nhớ máy móc hàng chục nước đi khai cuộc (opening theory) không mang lại hiệu quả bền vững bằng việc thấu hiểu bản chất chiến lược. Dưới đây là 5 nguyên tắc cốt lõi:
    
1. **Kiểm soát các ô trung tâm (e4, d4, e5, d5):** Chiếm lĩnh trung tâm bằng tốt hoặc tạo hỏa lực quân nhẹ nhắm vào trung tâm.
2. **Phát triển Mã trước Tượng:** Mã có tầm di chuyển ngắn hơn nên cần xác định vị trí sớm, thường là c3/f3 (với Trắng) hoặc c6/f6 (với Đen).
3. **Không di chuyển cùng một quân nhiều lần ở khai cuộc:** Mỗi nhịp (tempo) đều quý giá. Di chuyển một quân nhiều lần mà không tạo mối đe dọa trực tiếp sẽ tạo thời cơ cho đối thủ vượt trội về phát triển quân.
4. **Nhập thành sớm để bảo vệ Vua:** Đưa Vua vào nơi an toàn sau bức tường tốt và kích hoạt Xe tham gia cuộc chiến trung tâm.
5. **Liên kết các quân Xe:** Di chuyển Hậu hợp lý để hai Xe nhìn thấy nhau trên hàng ngang đầu tiên, chính thức kết thúc giai đoạn khai cuộc.`,
    coverImage: 'https://images.unsplash.com/photo-1529699211952-734e80c4d42b?auto=format&fit=crop&w=800&q=80',
    tags: ['Khai cuộc', 'Chiến lược', 'Căn bản']
  },
  {
    id: 'art-02',
    title: 'Tích Hợp Stockfish Engine Vào Web Hiện Đại: WebAssembly vs Cloud API',
    category: 'Phân tích ván đấu',
    author: 'Ban Kỹ Thuật chesshehee',
    publishDate: '12/03/2026',
    readTime: '9 phút',
    summary: 'So sánh ưu nhược điểm giữa việc chạy Stockfish Wasm trực tiếp trên trình duyệt bằng Web Worker và dựng Server-side UCI Cluster.',
    content: `Để cung cấp khả năng phân tích ván đấu và chơi với máy theo chuẩn FIDE, việc lựa chọn kiến trúc tích hợp Stockfish là bài toán kỹ thuật trọng tâm:

- **Stockfish Wasm (Client-side Web Worker):**
  - *Ưu điểm:* Tiết kiệm 100% chi phí CPU server. Trình duyệt client chạy trực tiếp mã biên dịch C++ qua WebAssembly, tận dụng đa luồng (Web Workers & SharedArrayBuffer) của máy người dùng.
  - *Nhược điểm:* Giới hạn trên thiết bị di động yếu, có thể gây nóng máy hoặc giật lag giao diện nếu không đặt trong Worker riêng biệt.
  - *Sử dụng lý tưởng:* Chơi với AI cấp độ 1-10, phân tích nước đi tức thời (Instant Evaluation Bar).

- **Stockfish Server-side UCI Cluster:**
  - *Ưu điểm:* Đồng nhất hiệu năng, kiểm soát hoàn toàn bộ nhớ RAM và depth, phù hợp cho hệ thống phát hiện gian lận (Anti-cheat detection) và tạo báo cáo trận đấu chi tiết sau ván.
  - *Nhược điểm:* Đòi hỏi hạ tầng Cloud có khả năng auto-scale mạnh mẽ (Kubernetes worker pods).`,
    coverImage: 'https://images.unsplash.com/photo-1560174038-da43ac74f01b?auto=format&fit=crop&w=800&q=80',
    tags: ['Stockfish', 'WebAssembly', 'Kiến trúc']
  },
  {
    id: 'art-03',
    title: 'Nghệ Thuật Cờ Tàn: Nguyên Lý Ô Tương Ứng và Tam Giác Hóa',
    category: 'Chiến thuật',
    author: 'WGM Phạm Lê Thảo Nguyên',
    publishDate: '08/03/2026',
    readTime: '7 phút',
    summary: 'Khám phá kỹ thuật điều Vua để ép đối phương vào thế Zugzwang trong tàn cuộc Tốt kinh điển.',
    content: `Nếu khai cuộc quyết định sự khởi đầu, trung cuộc là chiến trường ác liệt, thì cờ tàn chính là nơi biến ưu thế thành điểm số trọn vẹn. 
    
Quy tắc hình vuông của Tốt (Rule of the Square) và kỹ thuật đối vua (Opposition) là hai vũ khí tối thượng mà bất kỳ kỳ thủ nào từ Elo 1500+ cũng phải nắm vững để không bao giờ đánh mất nửa điểm đáng tiếc trong những thế cờ tưởng chừng đơn giản.`,
    coverImage: 'https://images.unsplash.com/photo-1580541832626-2a7131ee809f?auto=format&fit=crop&w=800&q=80',
    tags: ['Cờ tàn', 'Endgame', 'Zugzwang']
  }
];
