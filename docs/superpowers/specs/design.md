# Thiết kế Shopee Category Crawler

Ngày: 23/10/2026. Trạng thái: người dùng đã duyệt và cho triển khai.

## Mục tiêu và phạm vi đã chọn

Extension Chrome trên Windows, giao diện tiếng Việt. Người dùng đã chọn quét danh mục và yêu cầu tự chuyển trang để thu thập hết các trang. Điểm bắt đầu mẫu: https://shopee.vn/Computer-Accessories-cat.11035954.

Phương án đã cân nhắc: (1) đọc các thẻ sản phẩm trong danh mục, nhanh và có mẫu HTML thực tế; (2) lần lượt mở từng trang sản phẩm để lấy mô tả, biến thể và shop, chậm hơn và cần mẫu khác. Người dùng chọn (1). Không mở trang chi tiết trong bản này.

## Bằng chứng từ mẫu được cung cấp

File HTML có thẻ `.shopee-search-item-result__item`, link dạng `-i.SHOP_ID.ITEM_ID`, ảnh sản phẩm và tên trong alt, giá có nhãn `promotion price`, số đã bán dạng `100k+ sold`. Có 45 link sản phẩm trong các thẻ danh sách, cùng các link khác ở chân trang phải loại ra. Dữ liệu JSON-LD không được dùng để trộn thêm sản phẩm ngoài danh sách hiện tại.

Bộ `.shopee-mini-page-controller` hiển thị trang 1/5. Link `.shopee-mini-page-controller__next-btn` có `aria-disabled="false"` và `href="/Computer-Accessories-cat.11035954?page=1"`. Chỉ số URL bắt đầu từ 0, số hiển thị bắt đầu từ 1. Không cố định tổng số trang là 5: đọc lại từ giao diện.

## Luồng sử dụng

1. Cài bằng Load unpacked; manifest.json ở gốc thư mục giải nén. Mở danh mục Shopee, chọn bộ lọc/sắp xếp mong muốn.
2. Mở extension, bấm Bắt đầu. Mặc định bắt đầu từ trang 1 và đi tới trang cuối để đáp ứng yêu cầu lấy hết các trang, giữ bộ lọc/sắp xếp của URL hiện tại. Tiếp tục phiên cũ thì quay lại trang checkpoint.
3. Tự cuộn từng đoạn để các thẻ tải đầy đủ, thu thập rồi lưu sản phẩm trước khi chuyển trang.
4. Bấm đúng nút Tiếp trong bộ phân trang; chờ số trang/URL đổi và danh sách sản phẩm mới ổn định trước khi quét. Giữ nguyên bộ lọc và sắp xếp.
5. Hoàn tất khi đã quét trang cuối theo số trang và trạng thái nút Tiếp. Nếu thiếu bằng chứng trang cuối, báo Cần kiểm tra, không báo đã quét hết.
6. Xuất XLSX hoặc CSV bất kỳ lúc nào. Có Dừng, Tiếp tục, Quét mới; Quét mới cần xác nhận nếu xóa dữ liệu đang giữ.

## Dữ liệu xuất

Một dòng cho một cặp shop_id + item_id: tên, giá hiển thị gốc, giá VND dạng số khi đọc chắc chắn, số đã bán gốc, số bán quy đổi và cờ xấp xỉ/ngưỡng dưới, URL ảnh chính, URL sản phẩm, mã sản phẩm, mã shop, URL danh mục nguồn, trang xuất hiện đầu tiên, thời điểm thu thập/cập nhật.

Giá 0 được giữ là 0; không đồng nhất với thiếu giá. `100k+` giữ nguyên chuỗi và đánh dấu tối thiểu/xấp xỉ, không coi là số bán chính xác. Giá có khoảng lưu riêng hai đầu nếu đọc được, không tự chọn một giá. Thiếu trường để trống và thống kê số dòng thiếu. Không suy luận tên shop/đánh giá từ tên sản phẩm; các trường không có trên thẻ nằm ngoài bản đầu.

Loại trùng theo shop_id + item_id trên toàn phiên. Khi gặp lại, bổ sung trường thiếu và cập nhật dữ liệu đọc được ở lượt mới; giữ nguồn/trang đầu tiên và thời điểm cập nhật. Số đếm sản phẩm chỉ tính bản ghi duy nhất.

XLSX dùng kiểu số cho giá đọc chắc chắn, kiểu chuỗi cho ID và văn bản, hỗ trợ tiếng Việt. CSV UTF-8 BOM, quote đúng ký tự phân cách và dòng mới; chống công thức từ nội dung trang. Không có dữ liệu mẫu trộn vào dữ liệu thực.

## Trạng thái, giới hạn và lỗi

Đề xuất triển khai: Manifest V3; content script đọc DOM/click/cuộn; service worker điều phối và lưu dữ liệu cục bộ; popup hiển thị tiến độ. Chỉ một phiên chạy và một tab được điều khiển. Quyền chỉ cho shopee.vn cùng storage, scripting và tabs nếu cần cho điều phối. Không đọc cookie hoặc gửi dữ liệu lên server.

Lưu dữ liệu và checkpoint mỗi trang trước chuyển trang, có run ID để bỏ kết quả trễ sau Dừng/Quét mới. Đóng popup không dừng. Bấm Dừng chặn thao tác kế tiếp và giữ dữ liệu; thao tác điều hướng đã xảy ra không thể hoàn tác. Đóng tab/Chrome giữ checkpoint nhưng cần người dùng Tiếp tục sau khi mở lại.

Mỗi trang cuộn và đợi DOM ổn định. Dùng cả số thẻ và tập ID sản phẩm để phát hiện tải thêm; không kết luận đầy đủ chỉ vì hết chiều cao cuộn một lần. Có thời gian chờ hữu hạn và hiển thị lỗi tải thay vì treo. Trường hợp thẻ khung chưa có link/giá sẽ được đợi thêm và báo số thiếu nếu hết thời gian.

Chống vòng lặp bằng tập trang đã hoàn tất và chữ ký danh sách. Chuyển trang mà số trang/danh sách không đổi: chờ rồi thử lại hữu hạn, sau đó giữ tiến độ và báo lỗi. Điều hướng ra danh mục hoặc đổi bộ lọc ngoài extension sẽ dừng phiên để không trộn tập dữ liệu khác.

Đăng nhập, CAPTCHA hoặc trang báo hạn chế cần người dùng xử lý rồi bấm Tiếp tục; không tự vượt xác minh. Danh mục thay đổi trong lúc quét có thể làm sản phẩm xuất hiện/mất đi; kết quả phản ánh những trang đã quan sát, không cam kết ảnh chụp nhất quán toàn sàn.

Thời gian chờ, khoảng cuộn, cấu trúc lưu trữ và thư viện XLSX để người triển khai quyết định và ghi rõ trong hướng dẫn. Không tự đặt giới hạn chỉ quét 5 trang hoặc chỉ 100 sản phẩm; lỗi dung lượng phải thông báo và giữ dữ liệu đã lưu.

## Kiểm chứng và bàn giao

Kiểm thử bộ trích xuất trên HTML đính kèm: chỉ lấy danh sách chính, bỏ link footer, tên/giá/ảnh/số bán đúng; ID chuỗi, giá 0, nhãn số bán xấp xỉ và sản phẩm trùng. Dùng bản fixture đã bỏ script, dữ liệu tài khoản và thông tin không cần thiết.

Mô phỏng nhiều trang để kiểm tra lần lượt 1→2→3→cuối, chuyển chậm, lặp trang, dữ liệu tải muộn, Dừng trong lúc chờ, khôi phục checkpoint, lưu thất bại và xuất XLSX/CSV. Kiểm tra cấu trúc ZIP và manifest. Thử Chrome thực nếu môi trường cho phép; báo rõ nếu chỉ xác minh bằng DOM mô phỏng, không tuyên bố đã quét hết Shopee thật.

Bàn giao ZIP cài Chrome, mã nguồn, hướng dẫn tiếng Việt và báo cáo kiểm thử. Hướng dẫn cài ngắn: giải nén → chrome://extensions → Developer mode → Load unpacked → chọn thư mục có manifest.json.

## Rà soát thiết kế

Đã được một lượt rà soát độc lập về khả năng lập kế hoạch triển khai: không còn câu hỏi quan trọng chưa được xác định. Mặc định bắt đầu từ trang 1 là lựa chọn của người triển khai để đáp ứng yêu cầu quét hết.
