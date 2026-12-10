# けいさん れんしゅう — App luyện tính nhẩm lớp 2 (Nhật)

App web (HTML/CSS/JS thuần, không cần cài đặt), cùng kiểu với app `kanji` và `piano`.
Bám theo chương trình toán **lớp 2 trường Nhật**: cộng trừ có nhớ, 2–3 chữ số, 筆算 (đặt tính dọc),
**九九 (bảng cửu chương)**, cộng thêm phép chia (lớp 3) được khoá sẵn để học trước.
Chạy trên iPad / iPhone / máy tính, có thể "Thêm vào màn hình chính" và dùng offline.

## Tính năng

| | Chức năng | Mô tả |
|---|---|---|
| 📅 | きょうの れんしゅう | 1 nút cho mỗi ngày: câu bé hay sai + だん 九九 đang học + vài bài cộng trừ (mặc định 10 câu) |
| ➕ | たしざん・ひきざん | 6 mức: trong 10 → くりあがり/くりさがり (có nhớ trong 20) → なん十・なん百 → 2 chữ số với 1 chữ số → 2 với 2 → 3 chữ số. Chọn cộng / trừ / trộn |
| ✏️ | ・ひっさん | Mức 2–3 chữ số có thể làm **đặt tính dọc**: nhập từ hàng đơn vị sang trái giống viết tay. Chạm ô nhỏ phía trên để ghi nhớ “1” (khi cộng) hoặc “10” (khi trừ có mượn), chạm vào chữ số để gạch đi |
| ✖️ | 九九 | Mỗi だん có bảng đọc kèm cách đọc (にさん が ろく…), nút 🔊 đọc to, chế độ che đáp án để tự nhẩm. Luyện theo **じゅん (xuôi) / ぎゃく (ngược) / バラバラ (lộn xộn)** |
| 🌸 | ・ごうかく テスト | Giống 九九カード ở trường: đúng hết 9 câu trong thời gian quy định thì được dấu **合格**. Mỗi だん có 3 dấu, tổng 27 dấu. App gợi ý thứ tự trường dạy: 5→2→3→4→6→7→8→9→1 |
| 🔢 | ・九九 ひょう | Bảng 9×9 tô màu theo mức thuộc: vàng = đang luyện, xanh = đã làm được, xanh đậm = đúng 3 lần liên tiếp và nhanh dưới 3 giây, chấm đỏ = hay sai |
| 🧮 | まぜた しき | Phép tính **kết hợp ＋ − × ÷** theo thứ tự tính (計算のじゅんじょ): trong ( ) trước → × ÷ trước ＋ − → cùng loại thì từ trái sang phải. 6 khoá theo lớp: ＋− 3 số (lớp 1–2), có ( ) (lớp 2), × với ＋− (lớp 3–4), ＋−×÷ (lớp 4), ( ) với ×÷ (lớp 4), 4 số. Mục **じぶんで つくる** cho tự chọn phép tính, có/không ngoặc, 3 hay 4 số, số nhỏ hay 2 chữ số. Bấm 💡 để thấy chỗ phải tính trước. Làm sai thì app hiện **từng bước giải**. Nút **🖨 プリント** tạo phiếu 20 bài để in (trang 2 là đáp án kèm cách giải). Đề luôn chia hết, không ra số âm |
| 🔍 | □を もとめよう | Tìm số trong ô □ (suy ngược): `□ + 7 = 15`, `3 × □ = 24`, `36 ÷ □ = 9`, đến `(□ + 2) × 3 = 21`. 6 mức. 💡 cho xem phép tính ngược cần làm. Làm sai thì app hiện cách tìm từng bước kèm bước **たしかめ** (thử lại). Khi bé đã thử mục này, きょうの れんしゅう có thêm 1 câu □ mỗi ngày |
| 🧩 | 10を つくろう | Câu đố tạo số 10 (切符の数字遊び): dùng hết 3–4 thẻ số với ＋ − × ÷ ( ) để ra 10. 4 mức (3 số → 4 số chỉ cần ＋− → cần × ÷ → khó, ít lời giải). App chấp nhận **mọi cách đúng**. 💡 gợi ý bước đầu, 👀 xem một đáp án. Mỗi lượt 5 câu |
| 🚀 | Gợi ý lên mức | Ở たしざん・ひきざん, まぜた しき, □, 10を つくろう: khi bé làm tốt 2 lượt liên tiếp (≥90% đúng và đủ nhanh; với câu đố là giải được ≥4/5), màn kết quả mời bé thử mức tiếp theo. Bé có thể không nhận. Tắt được trong せってい |
| 💯 | 100ます けいさん | Bài luyện tốc độ kinh điển ở Nhật, gồm 25ます (5×5) và 100ます (10×10), với phép cộng / trừ / nhân. Bé làm hết mới chấm, đúng thì khoanh ○, sai thì đánh ✓ đỏ kèm đáp án. Kỷ lục chỉ tính khi đúng hết |
| ⏱️ | 1ぷん チャレンジ | Làm được bao nhiêu câu trong 1 phút. **So với chính mình hôm trước** và với kỷ lục riêng, không so với bạn khác |
| ➗ | わりざん | Chia hết, và chia có dư (あまり). **Tự mở khi bé có đủ 9 dấu バラバラ**, hoặc bố mẹ mở sớm trong せってい |
| 🔁 | にがて | Câu sai tự vào đây. Bé đúng 2 lần liên tiếp thì câu đó rời khỏi danh sách |
| 🏆 | がんばり きろく | Sao ⭐, chuỗi ngày 🔥 (nghỉ 1 ngày không mất chuỗi), lịch 4 tuần, thẻ dấu 九九, kỷ lục, biểu đồ 14 ngày của 1ぷん チャレンジ |
| ⚙️ | せってい | Số câu mỗi lượt, mục tiêu mỗi ngày, độ khó thời gian bài kiểm tra 九九, tự chấm, âm thanh, đọc 九九 bằng **tiếng Nhật hoặc tiếng Việt**, mở sớm phép chia, xoá dữ liệu |

Cách hoạt động trong lúc làm bài:
- Câu sai được hiện đáp án và **cho làm lại ở cuối lượt**.
- Với 九九, app hiện cách đọc và đọc to.
- Phím số lớn, bé dùng ngón tay trên iPad thoải mái. Trên máy tính có thể gõ bàn phím (số, Backspace, Enter).

Tiến độ lưu trong trình duyệt (localStorage, khoá `keisan-app-v1`) của từng máy.

## Chạy thử trên máy tính

```bash
cd keisan
python -m http.server 8000
```
Mở http://localhost:8000

## Đưa lên GitHub Pages (khi đã kiểm tra xong)

1. Tạo repo `keisan` trên GitHub, rồi trong thư mục này:
   ```bash
   git init
   git add .
   git commit -m "Keisan app"
   git branch -M main
   git remote add origin https://github.com/yuginhc/keisan.git
   git push -u origin main
   ```
2. **Settings → Pages → Source: Deploy from a branch → `main` / `(root)` → Save**
3. Sau 1–2 phút app có ở `https://yuginhc.github.io/keisan/`
4. Trên iPad: Safari → Chia sẻ ⬆︎ → "Thêm vào MH chính". Luôn mở app bằng icon.

> ⚠️ Mỗi lần sửa code, hãy tăng số phiên bản `CACHE = 'keisan-v1'` trong `sw.js` (ví dụ lên `keisan-v2`).
> Nếu không, iPad sẽ tiếp tục dùng bản cũ đã lưu offline.

## Cấu trúc

```
index.html          khung trang
css/style.css       giao diện (tối ưu cho iPad, cả màn dọc và ngang)
js/app.js           toàn bộ logic: sinh đề, chấm, 九九, 100ます, lưu tiến độ
sw.js, manifest.json  dùng offline + cài lên màn hình chính
icons/              icon ＋−×÷
```

Muốn chỉnh độ khó, sửa các hàm trong `GEN` (đầu file `js/app.js`). Thời gian bài kiểm tra 九九 nằm ở `LIMITS`.
