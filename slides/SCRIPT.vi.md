# Kịch bản thuyết trình (tiếng Việt)

Bản tiếng Việt của [SCRIPT.md](SCRIPT.md), cùng nội dung và cùng người nói cho từng slide. Slide vẫn bằng tiếng Anh, nên các thuật ngữ trên slide (cache, L1, Redis, single-flight, lock, query) được giữ nguyên. Thời lượng khoảng 5½ phút, kể cả khoảng 20 giây demo terminal ở slide 6; giới hạn là 8 phút.

Cần thay trước khi quay: `[team]` ở slide 1.

| # | Slide | Người nói | Bắt đầu khoảng |
|---|---|---|---|
| 1 | Two cache layers and a lock | Member 1 (23127078) | 0:00 |
| 2 | The question | Member 1 (23127078) | 0:21 |
| 3 | One expiry, 212 identical queries | Member 1 (23127078) | 0:43 |
| 4 | Six configurations, everything else held fixed | Member 2 (23127116) | 1:15 |
| 5 | How one request flows | Member 2 (23127116) | 1:42 |
| 6 | From a fresh clone to the numbers | Member 2 (23127116) | 2:13 |
| 7 | One expiry: 212 queries, or just 1 with a lock | Member 2 (23127116) | 2:46 |
| 8 | Fewer queries, and the worst wait drops from 1 s to 0.2 s | Member 2 (23127116) | 3:06 |
| 9 | Nothing is free, except single-flight | Member 2 (23127116) | 3:31 |
| 10 | L1 only softens a stampede if servers expire at different moments | Member 1 (23127078) | 3:54 |
| 11 | Start with single-flight | Member 1 (23127078) | 4:29 |
| 12 | What would change the result | Member 1 (23127078) | 4:56 |
| 13 | 212 → 4 → 1 | Member 1 (23127078) | 5:21 |

## 1. Two cache layers and a lock

**Member 1 (23127078)**

Xin chào thầy cô và các bạn, chúng em là nhóm *[team]*. Chủ đề của nhóm là C5: cache nhiều tầng và cache stampede. Khi một giá trị được rất nhiều người đọc trong cache bị hết hạn, có bao nhiêu request rơi thẳng xuống database, và mỗi cách khắc phục tốn những gì? Trả lời ngắn gọn: 212 query khi không có bảo vệ, 4 với single-flight, và 1 với Redis lock.

## 2. The question

**Member 1 (23127078)**

Câu hỏi của chúng em gói gọn trong một dòng. Chúng em thay đổi hai công tắc: một cache trong bộ nhớ của mỗi server, gọi là L1, bật hoặc tắt; và chuyện gì xảy ra khi Redis bị miss: không làm gì, single-flight, hoặc Redis lock. Chúng em đo số query database mà một lần hết hạn gây ra, và cái giá phải trả: độ trễ, số lệnh Redis và số phản hồi bị cũ.

## 3. One expiry, 212 identical queries

**Member 1 (23127078)**

Đây là một cache stampede được đo thật. Ở giây thứ 12, key trong Redis hết hạn, và mọi request đến trong khoảng một phần năm giây sau đó đều miss và cùng chạy một query mất 200 mili giây. Vùng màu cam leo lên tới 212 query chạy cùng lúc. Chúng được xử lý dần, mỗi lượt 40 cái, vì database chỉ có 40 kết nối, nên query cuối cùng xong lúc 13,25 giây. Đường màu xanh ở dưới cùng là cùng thời điểm đó khi có Redis lock: chỉ một query.

## 4. Six configurations, everything else held fixed

**Member 2 (23127116)**

Thí nghiệm của chúng em là một lưới 2 nhân 3. Hàng: chỉ có Redis, hoặc có thêm một cache L1 trong bộ nhớ đứng trước Redis. Cột: chuyện gì xảy ra khi Redis miss. Ô trên cùng bên trái là baseline, và mỗi bước sang phải hoặc xuống dưới chỉ đổi đúng một công tắc. Mọi thứ trong dải phía dưới đều giữ nguyên ở mọi lần chạy. Mỗi cấu hình chạy năm lần, và chúng em báo cáo giá trị trung vị.

## 5. How one request flows

**Member 2 (23127116)**

Đây là đường đi của một request. Bộ sinh tải gửi 1000 request mỗi giây, chia lần lượt cho bốn server Node. Đầu tiên, mỗi server kiểm tra bản sao L1 của riêng nó, bản sao này sống 5 giây. Nếu miss, server hỏi Redis, nơi cả bốn server dùng chung; lock cũng nằm ở đó. Chỉ khi Redis cũng miss thì server mới query PostgreSQL, rồi tự ghi kết quả ngược lại vào Redis. Stampede xảy ra trên mũi tên màu cam đó.

## 6. From a fresh clone to the numbers

**Member 2 (23127116)**

Ai cũng có thể chạy lại thí nghiệm này chỉ với ba lệnh. *[Chuyển sang terminal và cho thấy npm run measure đang chạy trong vài giây.]* Mỗi dòng là một lần chạy 20 giây, và db là số query database: 212, rồi 4, rồi 1. Ba mươi lần chạy, không có lỗi nào.

## 7. One expiry: 212 queries, or just 1 with a lock

**Member 2 (23127116)**

Đây là kết quả chính. Chỉ với Redis, một lần hết hạn gửi trung vị 212 query xuống database, dao động từ 207 đến 219 qua năm lần chạy. Single-flight: đúng 4, mỗi server một query. Redis lock: đúng 1. Các thanh dùng chung một thang đo, nên 4 và 1 gần như không nhìn thấy.

## 8. Fewer queries, and the worst wait drops from 1 s to 0.2 s

**Member 2 (23127116)**

Đây là cả sáu cấu hình. Baseline, màu cam: 212 query và trường hợp chậm nhất là một giây. Single-flight và lock đều kéo request chậm nhất xuống còn khoảng thời gian của một query, từ 220 đến 250 mili giây. Hàng tốt nhất, màu xanh, là L1 cộng single-flight: 1 query, 217 mili giây, và 118 lệnh Redis. Cái giá của nó nằm ở cột cuối: các phản hồi bị cũ.

## 9. Nothing is free, except single-flight

**Member 2 (23127116)**

Mỗi cách khắc phục đều có giá của nó. Lock thêm khoảng 28 mili giây và 1.200 lệnh Redis, vì các request đang chờ liên tục hỏi lại Redis. L1 trả về dữ liệu cũ: 14 phần trăm phản hồi vẫn là phiên bản cũ, trong gần 5 giây sau khi cập nhật. Và chỉ riêng L1 thì không chặn được stampede: vẫn có một request phải chờ hơn một giây.

## 10. L1 only softens a stampede if servers expire at different moments

**Member 1 (23127078)**

Vậy vì sao L1 lại giúp được? Chỉ với Redis, cả bốn server cùng miss ở giây thứ 12, mỗi server khoảng 53 query. Khi có L1, chỉ cache của server 2 hết hạn đúng lúc Redis đang trống, nên chỉ server 2 bị stampede: 55 query, còn các server khác không gửi query nào, vì server 2 đã nạp lại Redis trước khi cache của chúng hết hạn. Điểm cần lưu ý: nếu mọi server khởi động cùng lúc, cache của chúng sẽ hết hạn cùng lúc, và chỉ riêng L1 thì không giúp được gì. Bản build đầu tiên của chúng em gặp đúng lỗi đó; chúng em đã ghi lại trong AI log.

## 11. Start with single-flight

**Member 1 (23127078)**

Khuyến nghị của chúng em. Luôn thêm single-flight: nó loại bỏ 98 phần trăm stampede mà không tốn chi phí nào đo được. Thêm L1 nếu dữ liệu được phép cũ vài giây. Chỉ thêm Redis lock khi số server nhân với chi phí query thật sự gây hại: với 4 server, nó bớt được 3 query, đổi lại 28 mili giây. Còn với query rẻ, hoặc key không được đọc nhiều, thì bỏ qua tất cả những thứ này.

## 12. What would change the result

**Member 1 (23127078)**

Những gì có thể làm thay đổi kết quả. Mọi thứ chạy trên một laptop. Query chậm của chúng em là một lệnh sleep, không phải công việc database thật. Chúng em chỉ thử một key, một mức tải và một chi phí query, giả định các cache lệch pha nhau, và chưa thử trường hợp server đang giữ lock bị sập. Ngoài ra baseline dao động vài query mỗi lần chạy, nên khi chạy lại hãy mong đợi khoảng 210, không phải đúng 212.

## 13. 212 → 4 → 1

**Member 1 (23127078)**

Tóm lại: 212, 4, 1. Single-flight trước tiên, L1 nếu chấp nhận được dữ liệu cũ vài giây, và lock chỉ khi hệ thống đủ lớn. Mọi thứ đều nằm trong repository của chúng em, và chỉ một lệnh là chạy lại được. Chúng em cảm ơn thầy cô và các bạn đã lắng nghe.
