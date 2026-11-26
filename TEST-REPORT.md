# Kiểm chứng crawler Shoppe 1.1.1

Dựa trên file HTML danh mục người dùng cung cấp ngày 23/10/2026. Đây là kiểm chứng mã và DOM; không phải xác nhận đã chạy trên tài khoản Shopee thật.

- Trích xuất mẫu: 60 ô thẻ, 45 sản phẩm có link, 15 ô chưa tải; không lấy link footer. Kiểm tra tên, giá 95.832, giá 0, ảnh, ID chuỗi và số bán 100k+.
- Phân trang: đọc trang 1/5, link trang tiếp theo; không suy đoán hết trang nếu không đủ bằng chứng.
- Điều phối: lưu trước chuyển, loại trùng, khôi phục checkpoint, từ chối dữ liệu cũ, dừng khi chờ lưu, xử lý lỗi dung lượng, vòng lặp và khởi động lại trình duyệt.
- Kiểm thử tích hợp dùng chính background.js, content.js, adapter.js, runner.js và policy.js trong DOM mô phỏng với API Chrome được mô phỏng. Ba trang thay đổi URL trước rồi mới tải nội dung sau: mở URL trang kế tiếp qua Chrome API mô phỏng hai lần, hoàn tất ba trang, lưu bốn sản phẩm duy nhất. Dừng/Tiếp tục cũng hoàn tất đúng.
- Popup: nút Bắt đầu/Dừng và hiển thị tên sản phẩm bằng văn bản, không thực thi HTML.
- Xuất CSV: BOM, quote, dòng mới, ký tự tiếng Việt, ID dài, bảo vệ công thức. XLSX: ZIP/XML, Unicode, ID chuỗi, giá 0 dạng số; kiểm tra độc lập bằng openpyxl.
- Gói cài: kiểm tra cú pháp tất cả JavaScript, manifest v3 ở gốc ZIP, đủ file tham chiếu, kích thước icon và CRC ZIP.

- Bản 1.0.1: **40/40 kiểm thử đạt** (Node test runner + jsdom).
- Rà soát độc lập phát hiện và đã sửa hai lỗi, mỗi lỗi có test thất bại trước sửa: giữ giá cũ khi cập nhật khoảng giá; chấp nhận một phần DOM cũ là trang mới. Bộ quét hiện yêu cầu ít nhất một ID mới so với trang trước để xác nhận chuyển trang.

## Giới hạn xác minh

Chưa cài trực tiếp trên Chrome của người dùng, chưa crawl toàn bộ danh mục Shopee đang trực tuyến. Môi trường trước đó từ chối thực thi trình duyệt; không bỏ qua giới hạn đó. Kiểm thử không đi qua đăng nhập/CAPTCHA. Cấu trúc DOM Shopee có thể thay đổi; khi không xác nhận được trang hoặc còn ô thiếu, extension báo cần kiểm tra và giữ dữ liệu đã thu thập.

Cài xong cần F5 tab Shopee để content script được nạp. Không có dữ liệu kiểm thử trong kho dữ liệu thật của extension.

Ngày 24/10/2026: đổi tên hiển thị thành crawler Shoppe trong manifest, tooltip và popup; kiểm tra lại cấu trúc gói cài. Không thay đổi logic crawl.

## Sửa lỗi chuyển trang và bổ sung log — 1.0.1

- Báo cáo thực tế: 60 sản phẩm, 1/4 trang đã lưu, trạng thái chờ chuyển sang trang 2. Chưa xác định trực tiếp nguyên nhân trên máy người dùng.
- Tái hiện một trường hợp gây kẹt: trang không phản hồi click tổng hợp lên nút Tiếp. Test thất bại trước sửa; sau sửa, controller mở URL kế tiếp bằng chrome.tabs.update sau khi lưu bền vững và kiểm tra phạm vi danh mục. Hoàn tất ba trang trong tích hợp DOM mô phỏng dù nút Tiếp không phản hồi.
- Test thêm: mở đúng checkpoint trang 2; lỗi Chrome navigation được ghi lại kèm trang đích; lỗi khi chưa nhận kết nối sau 45 giây; log warning, lọc trường chi tiết và giới hạn 300 sự kiện.
- Popup Log: lọc cảnh báo/lỗi mặc định, chuyển sang tất cả, hiển thị mã lỗi và chi tiết bằng textContent; có nút tải JSON. Chưa kiểm chứng hộp thoại tải file trên Chrome thật.
- Bản sửa vẫn chưa được kiểm chứng với Shopee trực tuyến hoặc cài vào Chrome của người dùng.

- Rà soát bản 1.0.1 không phát hiện lỗi chặn bàn giao. Bổ sung test controller với hai documentId: kết nối trang 2, bỏ qua lỗi đến muộn của trang 1; và Dừng trong lúc chờ kiểm tra tab thì không gọi navigation. Tích hợp jsdom vẫn mô phỏng đổi URL trong cùng document, chưa thay thế kiểm chứng vòng đời document thật trên Chrome.

## Nhiều danh mục và nhiều sheet — 1.1.0

- 27 danh mục chính lấy từ `.home-category-list__category-grid` của HTML trang chủ người dùng cung cấp. Chỉ đóng gói tên và URL công khai; không kèm toàn bộ HTML tài khoản.
- Bổ sung kiểm thử URL: giữ bộ lọc, bắt đầu page=0, gộp trùng, từ chối cả yêu cầu khi có link sai.
- Điều phối: hoàn tất danh mục đầu rồi sang mục tiếp; sản phẩm chung nằm trong cả hai nhóm. Bỏ qua lỗi đến muộn của phiên cũ; giữ kho dữ liệu mục đã xong khi dừng ở ranh giới; không chuyển danh mục nếu lưu thất bại.
- Tương thích: phiên 1.0.1 được chuyển sang hàng đợi một mục mà vẫn giữ sản phẩm, trang đã lưu và URL tiếp tục.
- Tích hợp: chạy background/content/adapter/runner thật với API Chrome mô phỏng. Thay hoàn toàn bốn document JSDOM (pagehide, documentId mới) để quét hai danh mục, mỗi danh mục hai trang; mỗi nhóm có ba sản phẩm, trong đó một sản phẩm xuất hiện ở cả hai nhóm. Kiểm tra EXPORT đủ cả hai nhóm; STATUS không gửi toàn bộ sản phẩm.
- Excel nhiều sheet: tên đúng nhóm, ID dài vẫn là văn bản, giá 0 là số, nội dung giống công thức vẫn là văn bản; tên sheet không hợp lệ/trùng/dài được xử lý và relationships trỏ tới file có thật. Danh mục chưa quét tạo sheet chỉ có tiêu đề. openpyxl mở độc lập workbook ba sheet và xác nhận dữ liệu.
- Popup: chọn preset + URL, gộp link trùng, từ chối URL sai; các bài kiểm thử Log và hiển thị text an toàn tiếp tục đạt.
- **53/53 kiểm thử đạt** sau rà soát cuối. Các kiểm thử được chạy bằng Node + jsdom; openpyxl dùng kiểm tra độc lập workbook.

Chưa chạy trực tiếp bản 1.1.0 trên Chrome/Shopee thật; không khẳng định đã crawl hết 27 danh mục trực tuyến. Phiên 1.0.1 hoạt động theo phản hồi của người dùng, phần mở rộng nhiều danh mục được kiểm chứng qua các trường hợp mô phỏng nói trên. Dung lượng dữ liệu lớn vẫn tiêu thụ RAM/ổ đĩa; đăng nhập, CAPTCHA và thay đổi DOM có thể yêu cầu xử lý thủ công.

Rà soát cuối: sửa trường hợp U+FFFE/U+FFFF trong tên danh mục tạo tên sheet trùng/rỗng sau khi xuất XML; regression thất bại trước sửa và đạt sau sửa. Không còn phát hiện chưa xử lý trong phạm vi rà soát mã.

## Sửa chờ tải sản phẩm — 1.1.1

Báo cáo: actualPage=1, expectedPage=1, cardCount=30, missing=30 và lỗi chuyển trang sau 30 giây. Phần log người dùng gửi bị cắt ở trường rows; chưa xác nhận trực tiếp cấu trúc trang đang lỗi.

Phát hiện và tái hiện trong mã: runner chỉ cuộn sau khi có signature từ ID sản phẩm; trang chỉ có placeholder không có link không bao giờ được cuộn, dẫn tới báo nhầm lỗi chuyển trang. Bản sửa tách trường hợp đúng URL/trang nhưng chưa có ID thành giai đoạn tải sản phẩm, cuộn trước và dùng giới hạn 3 phút. Vẫn giữ kiểm tra dữ liệu trang cũ khi có signature. Không đổi selector sản phẩm khi chưa có bằng chứng DOM mới.

- Regression trước sửa thất bại với lỗi 30 giây; sau sửa tải được sản phẩm bằng cuộn và tiếp tục lưu/chuyển trang.
- Tích hợp kiểm tra hai trang có placeholder, chỉ hiện sản phẩm sau 40 giây và thao tác cuộn: hoàn tất đúng cả hai trang.
- Trường hợp placeholder không bao giờ tải: không chuyển trang, lưu warning PRODUCTS_NOT_READY với rows=0, cardsWithoutLink=30 và đúng số trang.
- Adapter phân biệt cardsWithoutLink, cardsWithoutName, cardsWithoutPrice; giữ nguyên kiểm tra thẻ còn thiếu và không báo hoàn tất giả.
- **58/58 kiểm thử đạt** bằng Node/jsdom. Chưa xác minh trực tiếp trên Chrome/Shopee thật.
