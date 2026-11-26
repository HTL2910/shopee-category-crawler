# crawler Shoppe · v1.1.1

Extension Chrome cho Shopee Việt Nam: chọn nhiều danh mục, tự cuộn và chuyển hết các trang của từng danh mục, sau đó chuyển sang danh mục kế tiếp. Xuất một file Excel với mỗi danh mục một sheet; hoặc CSV chung có cột danh mục. Không cần Node, Python, tài khoản tool hoặc API key để sử dụng.

## Cài trên Chrome Windows

1. Giải nén **crawler-Shoppe-v1.1.1.zip** vào một thư mục cố định, ví dụ `C:\dev\Shopee-Crawler`.
2. Mở `chrome://extensions`, bật **Developer mode / Chế độ nhà phát triển**.
3. Chọn **Load unpacked / Tải tiện ích đã giải nén**, chọn thư mục có `manifest.json` ngay bên trong. Không chọn file ZIP, thư mục `development` hoặc `icons`.
4. Mở lại hoặc **F5 tab Shopee đang mở** để nạp mã extension. Ghim biểu tượng nếu cần.

## Cập nhật từ các bản trước

1. Bấm **Dừng** ở bản cũ. Có thể xuất Excel trước để giữ thêm một bản dữ liệu.
2. Giải nén bản 1.1.1 rồi chép đè các file vào **đúng thư mục extension đã cài**.
3. Vào `chrome://extensions`, bấm **Tải lại / Reload** trên thẻ crawler Shoppe, rồi F5 tab Shopee.
4. Mở popup → **Tiếp tục** để mở checkpoint đã lưu (trang 2 nếu trang 1 đã lưu xong). Không bấm Quét mới nếu muốn giữ dữ liệu.

Không gỡ extension khi cập nhật vì thao tác gỡ sẽ xóa dữ liệu đã lưu.

## Sử dụng

1. Mở một tab `https://shopee.vn/`, đăng nhập thủ công nếu cần.
2. Mở popup → **Chọn danh mục**. Tick các mục cần quét hoặc bấm **Chọn tất cả** (27 danh mục chính từ HTML bạn cung cấp).
3. Có thể dán thêm URL danh mục vào ô bên dưới, **mỗi dòng một link**. Link có bộ lọc được giữ nguyên bộ lọc. Danh mục chọn sẵn được chạy trước, sau đó các URL đã dán. Link trùng cùng danh mục/bộ lọc được gộp; nếu cùng danh mục nhưng bộ lọc khác thì là hai nguồn riêng. Link không hợp lệ được báo để sửa, không bị bỏ qua âm thầm.
4. Bấm **Bắt đầu quét**. Extension chạy từ trang 1 đến trang cuối được xác nhận của một danh mục, lưu dữ liệu rồi tự mở danh mục kế tiếp. Không cần bấm từng danh mục. Không tự đi vào các danh mục con; muốn quét riêng mục con thì dán URL của nó.
5. Theo dõi tên danh mục đang chạy, số danh mục hoàn tất, trang đã lưu của mục hiện tại và ô chờ tải. **SP theo danh mục** là tổng các dòng sẽ xuất: sản phẩm xuất hiện ở hai danh mục được tính ở cả hai sheet.
6. **Dừng** giữ toàn bộ dữ liệu và checkpoint; **Tiếp tục** trở lại đúng danh mục/trang đang dở. Đóng popup vẫn chạy; nên giữ tab Shopee hoạt động để tải ổn định. Đóng tab hoặc khởi động lại Chrome cần bấm Tiếp tục.
7. **Excel .xlsx** xuất một file, sheet mang tên từng danh mục đã chọn. Có thể xuất giữa phiên; danh mục chưa có dữ liệu có sheet chỉ chứa tiêu đề, không có nghĩa là đã quét xong. Tên sheet dài được rút gọn, ký tự không hợp lệ được thay thế, tên trùng thêm số.
8. **CSV** xuất một bảng chung có cột Tên danh mục và URL danh mục. **Quét mới** thay toàn bộ phiên cũ sau xác nhận, vì vậy nên xuất dữ liệu cần giữ trước.

Nếu không tick mục nào và không dán URL, extension quét danh mục đang mở như bản cũ. Lựa chọn danh mục được nhớ khi đóng popup; thay đổi lựa chọn chỉ áp dụng cho lần Quét mới, không thay hàng đợi của phiên đang dở.

## Tab Log

Chọn **Log** bên cạnh tab Quét. Mặc định chỉ hiển thị **Cảnh báo & lỗi**; chọn **Tất cả** để xem trang đã lưu, yêu cầu chuyển trang và kết nối trang đích. Mỗi dòng có thời điểm, mức độ, mã sự kiện, số trang, tên danh mục và thông tin chẩn đoán khi có.

Bấm **Tải log** để xuất JSON khi cần gửi kiểm tra lỗi. Lưu tối đa 300 sự kiện gần nhất theo phiên; Quét mới bắt đầu nhật ký mới, Tiếp tục giữ nhật ký. Nếu lưu trữ bị lỗi, sự kiện lỗi có thể chỉ còn trong bộ nhớ cho đến khi worker khởi động lại.

## Dữ liệu

Tên; giá hiển thị; giá VND dạng số; giá thấp/cao khi là khoảng; số đã bán gốc và quy đổi; mức chính xác; link sản phẩm; link ảnh chính; mã shop/mã sản phẩm; nguồn danh mục; trang xuất hiện đầu; thời điểm thu thập/cập nhật.

Giữ nguyên giá 0. Trường không đọc được để trống. `100k+` giữ nguyên và được đánh dấu `at_least` (tối thiểu), `20k` là `approximate`, `8` là `exact` theo số hiển thị. Chỉ lấy thẻ trong danh sách chính; không lấy link footer, không mở từng sản phẩm, không suy ra tên shop hoặc đánh giá không có trên thẻ.

Loại trùng bằng mã shop + mã sản phẩm; bản ghi gặp lại được cập nhật và giữ trang/nguồn đầu tiên. Excel dùng ô văn bản cho ID nên không mất chữ số. CSV có BOM UTF-8; ID có dấu nháy đơn đầu để tránh Excel tự đổi thành số; nội dung có thể thành công thức cũng được bảo vệ. Dùng XLSX nếu cần hiển thị ID sạch nhất.

## Khi cần kiểm tra

- **0 sản phẩm:** F5 tab sau cài, kiểm tra đang ở URL danh mục `-cat.…`; chờ Shopee tải xong. Bản đầu dựa trên HTML danh mục bạn cung cấp.
- **Đã ở đúng trang nhưng chưa có link sản phẩm:** bản 1.1.1 cuộn để kích hoạt tải các ô trống trong tối đa 3 phút. Nếu vẫn không đọc được, Log ghi `PRODUCTS_NOT_READY` kèm số ô không có link/tên/giá; có thể do trang chưa tải hoặc DOM thay đổi. Không đánh dấu hoàn tất và không tự bỏ qua sản phẩm.
- **Ô chờ tải > 0:** extension đợi tối đa 3 phút mỗi trang. Không coi trang hoàn tất nếu còn ô thiếu link/tên/giá. Dữ liệu đọc được vẫn lưu; sau khi trang tải lại, bấm Tiếp tục.
- **Không chuyển trang:** bản 1.1.0 lưu dữ liệu rồi mở URL trang kế tiếp qua Chrome. Nếu sau 45 giây chưa nhận được kết nối từ trang đích, lần kiểm tra trạng thái tiếp theo ghi lỗi; nếu đã kết nối nhưng nội dung vẫn là trang cũ, chờ tối đa 30 giây. Mở **Log** để xem mã lỗi và bấm **Tiếp tục** để thử lại checkpoint.
- **CAPTCHA/đăng nhập/hạn chế truy cập:** xử lý thủ công trên Shopee rồi bấm Tiếp tục. Extension không tự vượt xác minh.
- **Đổi danh mục/bộ lọc trong khi chạy:** phiên dừng để không trộn dữ liệu. Tiếp tục quay về nguồn cũ; Quét mới bắt đầu nguồn mới.
- **Lỗi lưu trữ:** không chuyển trang khi lưu thất bại. Xuất dữ liệu đã lưu trước khi quét mới. Bản 1.1.0 yêu cầu unlimitedStorage để lưu nhiều danh mục; lỗi ổ đĩa hoặc bộ nhớ vẫn có thể xảy ra. Dữ liệu được giữ cục bộ, không gửi ra ngoài.
- **Toàn bộ sản phẩm trang sau đều thuộc trang trước:** báo chưa xác nhận được trang mới; không tự đánh dấu hoàn tất.
- **Trang không có bộ phân trang phù hợp:** báo cần kiểm tra, không báo “đã quét hết”. Không tự suy đoán tổng trang.

Danh mục có thể thay đổi trong lúc quét; kết quả là các sản phẩm đã quan sát, không phải ảnh chụp cố định của toàn sàn. Giá chỉ là giá trên thẻ tại thời điểm quét, có thể khác giá theo biến thể/voucher khi mua.

## Quyền và mã nguồn

Chỉ khai báo host Shopee Việt Nam; `storage` để lưu cục bộ, `tabs` để điều khiển và theo dõi tab của phiên; `unlimitedStorage` để lưu dữ liệu nhiều danh mục. Xem tài liệu Chrome: https://developer.chrome.com/docs/extensions/reference/api/storage#storage_areas. Không đọc cookie, không gửi dữ liệu tới server, không chèn script từ CDN. File `development/` chứa mã nguồn, test, thiết kế và kế hoạch. Bản HTML gốc của tài khoản không được đóng gói; fixture chỉ giữ phần danh mục cần kiểm thử.

Để phát triển: vào `development`, chạy `npm ci`, `npm test`. Node 20+ phù hợp với bộ test. Extension không cần bước build. Xem `KIEM-THU.md` về kiểm chứng và giới hạn.
