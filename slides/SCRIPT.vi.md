# Kịch bản thuyết trình (tiếng Việt)

Bản tiếng Việt của [SCRIPT.md](SCRIPT.md), cùng nội dung và cùng người nói cho từng slide. Slide vẫn bằng tiếng Anh, nên các thuật ngữ trên slide (cache, L1, Redis, single-flight, lock, query) được giữ nguyên. Thời lượng khoảng 6:39; giới hạn là 8 phút.

Mỗi slide mở đầu bằng một câu nối với slide trước, và người nói đổi hai lần, sau slide 3 và sau slide 9, mỗi lần có một câu chuyển lời. Slide 6 chiếu log của lần đo, đề bài chấp nhận log thay cho việc chạy trực tiếp.

Cần thay trước khi quay: `[team]` ở slide 1.

| # | Slide | Người nói | Bắt đầu khoảng |
|---|---|---|---|
| 1 | Two cache layers and a lock | Member 1 (23127078) | 0:00 |
| 2 | The question | Member 1 (23127078) | 0:28 |
| 3 | One expiry, 212 identical queries | Member 1 (23127078) | 0:56 |
| 4 | Six configurations, everything else held fixed | Member 2 (23127116) | 1:36 |
| 5 | How one request flows | Member 2 (23127116) | 2:06 |
| 6 | From a fresh clone to the numbers | Member 2 (23127116) | 2:43 |
| 7 | One expiry: 212 queries, or just 1 with a lock | Member 2 (23127116) | 3:05 |
| 8 | Fewer queries, and the worst wait drops from 1 s to 0.2 s | Member 2 (23127116) | 3:30 |
| 9 | Nothing is free, except single-flight | Member 2 (23127116) | 4:04 |
| 10 | L1 only softens a stampede if servers expire at different moments | Member 1 (23127078) | 4:36 |
| 11 | Start with single-flight | Member 1 (23127078) | 5:16 |
| 12 | What would change the result | Member 1 (23127078) | 5:49 |
| 13 | 212 → 4 → 1 | Member 1 (23127078) | 6:17 |

## Đọc liền một mạch

Dùng phần này để tập hoặc thu âm: cùng nội dung, không có tiêu đề. `[n]` đánh dấu chỗ chuyển sang slide n.

**Member 1 (23127078):** `[1]` Xin chào thầy cô và các bạn, chúng em là nhóm *[team]*, và chủ đề của nhóm là C5: cache nhiều tầng và cache stampede. Câu hỏi trên slide này rất đơn giản: khi một giá trị được đọc nhiều trong cache bị hết hạn, có bao nhiêu request rơi thẳng xuống database? Khi không có bảo vệ, con số là 212. Trong vài phút tới, chúng em sẽ cho thấy con số đó đến từ đâu, và hai cách sửa nhỏ đưa nó xuống còn 4, rồi còn 1 như thế nào.

`[2]` Để nói chính xác hơn, đây là câu hỏi gói gọn trong một dòng. Chúng em thay đổi hai công tắc. Thứ nhất, một cache trong bộ nhớ của mỗi server, gọi là L1: bật hoặc tắt. Thứ hai, server làm gì khi Redis bị miss: không làm gì, single-flight, hoặc Redis lock. Với mỗi tổ hợp, chúng em đếm số query database mà một lần hết hạn gây ra, và đo cái giá của cách sửa đó: độ trễ, số lệnh Redis và số phản hồi bị cũ.

`[3]` Trước khi nói đến cách sửa, đây là hình dạng thật của một stampede. Ở giây thứ 12, key trong Redis hết hạn, và mọi request đến trong khoảng một phần năm giây sau đó đều miss và cùng chạy một query mất 200 mili giây. Vùng màu cam leo lên tới 212 query chạy cùng lúc. Chúng được xử lý dần, mỗi lượt 40 cái, vì database chỉ có 40 kết nối, nên query cuối cùng xong lúc 13,25 giây. Đường màu xanh ở dưới cùng là cùng thời điểm đó khi có Redis lock: chỉ một query. Tiếp theo, bạn cùng nhóm của em sẽ trình bày cách chúng em đo con số này.

**Member 2 (23127116):** `[4]` Cảm ơn bạn. Để có những con số so sánh được với nhau, chúng em dựng một lưới 2 nhân 3. Hàng là chỉ có Redis, hoặc có thêm cache L1 đứng trước Redis. Cột là chuyện gì xảy ra khi Redis miss. Ô trên cùng bên trái là baseline, và mỗi bước sang phải hoặc xuống dưới chỉ đổi đúng một công tắc. Mọi thứ trong dải phía dưới giữ nguyên ở mọi lần chạy, và mỗi cấu hình chạy năm lần; chúng em báo cáo giá trị trung vị.

`[5]` Cả sáu cấu hình chạy trên cùng một hệ thống, nên đây là đường đi của một request. Bộ sinh tải gửi 1000 request mỗi giây, chia lần lượt cho bốn server Node. Mỗi server trước tiên kiểm tra bản sao L1 của riêng nó, bản sao này sống 5 giây. Nếu miss, server hỏi Redis, nơi cả bốn server dùng chung, và cũng là nơi đặt lock. Chỉ khi Redis cũng miss thì server mới query PostgreSQL, rồi ghi kết quả ngược lại vào Redis. Mũi tên màu cam đó chính là nơi stampede xảy ra.

`[6]` Và đây là cách chúng em chạy thí nghiệm. Ai cũng có thể chạy lại chỉ với ba lệnh. Đây là log từ lần đo của chúng em: mỗi dòng là một lần chạy 20 giây, và db là số query database. Có thể thấy ngay 212, rồi 4, rồi 1. Tổng cộng ba mươi lần chạy, không có lỗi nào.

`[7]` Vậy ba mươi lần chạy đó cho thấy điều gì? Đây là kết quả chính. Chỉ với Redis, một lần hết hạn gửi trung vị 212 query xuống database, dao động từ 207 đến 219 qua năm lần chạy. Với single-flight, đúng 4: mỗi server một query. Với Redis lock, đúng 1. Các thanh dùng chung một thang đo, nên 4 và 1 gần như không nhìn thấy.

`[8]` Đó mới là hàng chỉ có Redis. Đây là cả sáu cấu hình. Baseline, màu cam, có 212 query và trường hợp chậm nhất là một giây. Single-flight và lock đều kéo request chậm nhất xuống còn khoảng thời gian của một query, từ 220 đến 250 mili giây. Hãy để ý hàng có L1 nhưng không có bảo vệ: 55 query, chứ không phải 212; chúng em sẽ quay lại điểm này. Hàng tốt nhất, màu xanh, là L1 cộng single-flight: 1 query, 217 mili giây và 118 lệnh Redis. Nhưng hãy nhìn cột cuối: các phản hồi bị cũ.

`[9]` Điều đó dẫn đến phần chi phí, vì cách sửa nào cũng có giá của nó. Lock thêm khoảng 28 mili giây và 1.200 lệnh Redis, vì các request đang chờ liên tục hỏi lại Redis. L1 trả về dữ liệu cũ: 14 phần trăm phản hồi vẫn là phiên bản cũ, trong gần 5 giây sau khi cập nhật. Và chỉ riêng L1 thì không chặn được stampede: vẫn có một request phải chờ hơn một giây. Em xin nhường lại cho bạn cùng nhóm để giải thích vì sao L1 vẫn giúp được phần nào.

**Member 1 (23127078):** `[10]` Cảm ơn bạn. Vậy nếu chỉ riêng L1 không chặn được stampede, vì sao nó vẫn giảm 212 query xuống còn 55? Chỉ với Redis, cả bốn server cùng miss ở giây thứ 12, mỗi server khoảng 53 query. Khi có L1, chỉ cache của server 2 hết hạn đúng lúc Redis đang trống, nên chỉ server 2 bị stampede, còn các server khác không gửi query nào, vì server 2 đã nạp lại Redis trước khi cache của chúng hết hạn. Điểm cần lưu ý: nếu mọi server khởi động cùng lúc, cache của chúng sẽ hết hạn cùng lúc, và chỉ riêng L1 thì không giúp được gì. Bản build đầu tiên của chúng em gặp đúng lỗi đó; chúng em đã ghi lại trong AI log.

`[11]` Gộp các con số và chi phí lại, đây là khuyến nghị của chúng em. Luôn thêm single-flight: nó loại bỏ 98 phần trăm stampede mà không tốn chi phí nào đo được. Thêm L1 nếu dữ liệu được phép cũ vài giây. Chỉ thêm Redis lock khi số server nhân với chi phí query thật sự gây hại: với 4 server, nó chỉ bớt được 3 query, đổi lại 28 mili giây. Còn với query rẻ, hoặc key không được đọc nhiều, thì bỏ qua tất cả những thứ này.

`[12]` Trước khi áp dụng khuyến nghị đó, đây là những gì có thể làm thay đổi kết quả. Mọi thứ chạy trên một laptop. Query chậm của chúng em là một lệnh sleep, không phải công việc database thật. Chúng em chỉ thử một key, một mức tải và một chi phí query, giả định các cache lệch pha nhau, và chưa thử trường hợp server đang giữ lock bị sập. Ngoài ra baseline dao động vài query mỗi lần chạy, nên khi chạy lại hãy mong đợi khoảng 210, không phải đúng 212.

`[13]` Tóm lại: một lần hết hạn tốn 212 query khi không có bảo vệ, 4 với single-flight, và 1 với lock. Vì vậy hãy bắt đầu với single-flight, thêm L1 nếu chấp nhận được dữ liệu cũ vài giây, và chỉ dùng lock khi hệ thống đủ lớn. Mọi thứ đều nằm trong repository của chúng em, và chỉ một lệnh là chạy lại được. Chúng em cảm ơn thầy cô và các bạn đã lắng nghe.

## Từng slide

## 1. Two cache layers and a lock

**Member 1 (23127078)** · bắt đầu khoảng 0:00

Xin chào thầy cô và các bạn, chúng em là nhóm *[team]*, và chủ đề của nhóm là C5: cache nhiều tầng và cache stampede. Câu hỏi trên slide này rất đơn giản: khi một giá trị được đọc nhiều trong cache bị hết hạn, có bao nhiêu request rơi thẳng xuống database? Khi không có bảo vệ, con số là 212. Trong vài phút tới, chúng em sẽ cho thấy con số đó đến từ đâu, và hai cách sửa nhỏ đưa nó xuống còn 4, rồi còn 1 như thế nào.

## 2. The question

**Member 1 (23127078)** · bắt đầu khoảng 0:28

Để nói chính xác hơn, đây là câu hỏi gói gọn trong một dòng. Chúng em thay đổi hai công tắc. Thứ nhất, một cache trong bộ nhớ của mỗi server, gọi là L1: bật hoặc tắt. Thứ hai, server làm gì khi Redis bị miss: không làm gì, single-flight, hoặc Redis lock. Với mỗi tổ hợp, chúng em đếm số query database mà một lần hết hạn gây ra, và đo cái giá của cách sửa đó: độ trễ, số lệnh Redis và số phản hồi bị cũ.

## 3. One expiry, 212 identical queries

**Member 1 (23127078)** · bắt đầu khoảng 0:56

Trước khi nói đến cách sửa, đây là hình dạng thật của một stampede. Ở giây thứ 12, key trong Redis hết hạn, và mọi request đến trong khoảng một phần năm giây sau đó đều miss và cùng chạy một query mất 200 mili giây. Vùng màu cam leo lên tới 212 query chạy cùng lúc. Chúng được xử lý dần, mỗi lượt 40 cái, vì database chỉ có 40 kết nối, nên query cuối cùng xong lúc 13,25 giây. Đường màu xanh ở dưới cùng là cùng thời điểm đó khi có Redis lock: chỉ một query. Tiếp theo, bạn cùng nhóm của em sẽ trình bày cách chúng em đo con số này.

## 4. Six configurations, everything else held fixed

**Member 2 (23127116)** · bắt đầu khoảng 1:36

Cảm ơn bạn. Để có những con số so sánh được với nhau, chúng em dựng một lưới 2 nhân 3. Hàng là chỉ có Redis, hoặc có thêm cache L1 đứng trước Redis. Cột là chuyện gì xảy ra khi Redis miss. Ô trên cùng bên trái là baseline, và mỗi bước sang phải hoặc xuống dưới chỉ đổi đúng một công tắc. Mọi thứ trong dải phía dưới giữ nguyên ở mọi lần chạy, và mỗi cấu hình chạy năm lần; chúng em báo cáo giá trị trung vị.

## 5. How one request flows

**Member 2 (23127116)** · bắt đầu khoảng 2:06

Cả sáu cấu hình chạy trên cùng một hệ thống, nên đây là đường đi của một request. Bộ sinh tải gửi 1000 request mỗi giây, chia lần lượt cho bốn server Node. Mỗi server trước tiên kiểm tra bản sao L1 của riêng nó, bản sao này sống 5 giây. Nếu miss, server hỏi Redis, nơi cả bốn server dùng chung, và cũng là nơi đặt lock. Chỉ khi Redis cũng miss thì server mới query PostgreSQL, rồi ghi kết quả ngược lại vào Redis. Mũi tên màu cam đó chính là nơi stampede xảy ra.

## 6. From a fresh clone to the numbers

**Member 2 (23127116)** · bắt đầu khoảng 2:43

Và đây là cách chúng em chạy thí nghiệm. Ai cũng có thể chạy lại chỉ với ba lệnh. Đây là log từ lần đo của chúng em: mỗi dòng là một lần chạy 20 giây, và db là số query database. Có thể thấy ngay 212, rồi 4, rồi 1. Tổng cộng ba mươi lần chạy, không có lỗi nào.

## 7. One expiry: 212 queries, or just 1 with a lock

**Member 2 (23127116)** · bắt đầu khoảng 3:05

Vậy ba mươi lần chạy đó cho thấy điều gì? Đây là kết quả chính. Chỉ với Redis, một lần hết hạn gửi trung vị 212 query xuống database, dao động từ 207 đến 219 qua năm lần chạy. Với single-flight, đúng 4: mỗi server một query. Với Redis lock, đúng 1. Các thanh dùng chung một thang đo, nên 4 và 1 gần như không nhìn thấy.

## 8. Fewer queries, and the worst wait drops from 1 s to 0.2 s

**Member 2 (23127116)** · bắt đầu khoảng 3:30

Đó mới là hàng chỉ có Redis. Đây là cả sáu cấu hình. Baseline, màu cam, có 212 query và trường hợp chậm nhất là một giây. Single-flight và lock đều kéo request chậm nhất xuống còn khoảng thời gian của một query, từ 220 đến 250 mili giây. Hãy để ý hàng có L1 nhưng không có bảo vệ: 55 query, chứ không phải 212; chúng em sẽ quay lại điểm này. Hàng tốt nhất, màu xanh, là L1 cộng single-flight: 1 query, 217 mili giây và 118 lệnh Redis. Nhưng hãy nhìn cột cuối: các phản hồi bị cũ.

## 9. Nothing is free, except single-flight

**Member 2 (23127116)** · bắt đầu khoảng 4:04

Điều đó dẫn đến phần chi phí, vì cách sửa nào cũng có giá của nó. Lock thêm khoảng 28 mili giây và 1.200 lệnh Redis, vì các request đang chờ liên tục hỏi lại Redis. L1 trả về dữ liệu cũ: 14 phần trăm phản hồi vẫn là phiên bản cũ, trong gần 5 giây sau khi cập nhật. Và chỉ riêng L1 thì không chặn được stampede: vẫn có một request phải chờ hơn một giây. Em xin nhường lại cho bạn cùng nhóm để giải thích vì sao L1 vẫn giúp được phần nào.

## 10. L1 only softens a stampede if servers expire at different moments

**Member 1 (23127078)** · bắt đầu khoảng 4:36

Cảm ơn bạn. Vậy nếu chỉ riêng L1 không chặn được stampede, vì sao nó vẫn giảm 212 query xuống còn 55? Chỉ với Redis, cả bốn server cùng miss ở giây thứ 12, mỗi server khoảng 53 query. Khi có L1, chỉ cache của server 2 hết hạn đúng lúc Redis đang trống, nên chỉ server 2 bị stampede, còn các server khác không gửi query nào, vì server 2 đã nạp lại Redis trước khi cache của chúng hết hạn. Điểm cần lưu ý: nếu mọi server khởi động cùng lúc, cache của chúng sẽ hết hạn cùng lúc, và chỉ riêng L1 thì không giúp được gì. Bản build đầu tiên của chúng em gặp đúng lỗi đó; chúng em đã ghi lại trong AI log.

## 11. Start with single-flight

**Member 1 (23127078)** · bắt đầu khoảng 5:16

Gộp các con số và chi phí lại, đây là khuyến nghị của chúng em. Luôn thêm single-flight: nó loại bỏ 98 phần trăm stampede mà không tốn chi phí nào đo được. Thêm L1 nếu dữ liệu được phép cũ vài giây. Chỉ thêm Redis lock khi số server nhân với chi phí query thật sự gây hại: với 4 server, nó chỉ bớt được 3 query, đổi lại 28 mili giây. Còn với query rẻ, hoặc key không được đọc nhiều, thì bỏ qua tất cả những thứ này.

## 12. What would change the result

**Member 1 (23127078)** · bắt đầu khoảng 5:49

Trước khi áp dụng khuyến nghị đó, đây là những gì có thể làm thay đổi kết quả. Mọi thứ chạy trên một laptop. Query chậm của chúng em là một lệnh sleep, không phải công việc database thật. Chúng em chỉ thử một key, một mức tải và một chi phí query, giả định các cache lệch pha nhau, và chưa thử trường hợp server đang giữ lock bị sập. Ngoài ra baseline dao động vài query mỗi lần chạy, nên khi chạy lại hãy mong đợi khoảng 210, không phải đúng 212.

## 13. 212 → 4 → 1

**Member 1 (23127078)** · bắt đầu khoảng 6:17

Tóm lại: một lần hết hạn tốn 212 query khi không có bảo vệ, 4 với single-flight, và 1 với lock. Vì vậy hãy bắt đầu với single-flight, thêm L1 nếu chấp nhận được dữ liệu cũ vài giây, và chỉ dùng lock khi hệ thống đủ lớn. Mọi thứ đều nằm trong repository của chúng em, và chỉ một lệnh là chạy lại được. Chúng em cảm ơn thầy cô và các bạn đã lắng nghe.
