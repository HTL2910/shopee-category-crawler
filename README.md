# crawler Shoppe · v1.1.1

![Version](https://img.shields.io/badge/version-1.1.1-ee4d2d)
![Manifest](https://img.shields.io/badge/Chrome-Manifest%20V3-4285f4)
![Chrome](https://img.shields.io/badge/Chrome-120%2B-34a853)
![Runtime Deps](https://img.shields.io/badge/runtime%20deps-0-brightgreen)
![Tests](https://img.shields.io/badge/tests-58%20unit%20%26%20DOM-007ec6)

Extension Chrome (Manifest V3) dành cho Shopee Việt Nam (`shopee.vn`): chọn nhiều danh mục hoặc dán danh sách URL, tự động cuộn và chuyển hết các trang của từng danh mục, lưu tiến độ bền vững sau mỗi trang rồi tự chuyển sang danh mục kế tiếp. Xuất một file **Excel `.xlsx`** với mỗi danh mục một sheet riêng, hoặc **CSV** gộp chung có cột danh mục. Không cần Node, Python, tài khoản trung gian hay API key để sử dụng.

---

## Cấu trúc mã nguồn

```text
shopee-category-crawler/
├── extension/                   # Mã nguồn extension (chọn thư mục này khi Load unpacked)
│   ├── manifest.json            # Manifest V3 (Chrome 120+, permissions & content_scripts)
│   ├── background.js            # Service Worker: định tuyến thông điệp kênh SC & sự kiện tabs
│   ├── controller.js            # SCController: hàng đợi xử lý tuần tự, state machine, nhật ký (300 sự kiện)
│   ├── categories.js            # SCCategories: 27 danh mục chính, chuẩn hóa URL, migrate & gom nhóm
│   ├── policy.js                # SCPolicy: kiểm tra phạm vi danh mục/bộ lọc, loại trùng, quyết định chuyển trang
│   ├── content.js               # Content script trên shopee.vn/*: thăm dò HELLO, phát hiện CAPTCHA/login
│   ├── runner.js                # SCRunner: vòng lặp cuộn trang, chờ placeholder/chuyển trang & ổn định DOM
│   ├── adapter.js               # SCAdapter: trích xuất thẻ sản phẩm, giá, đã bán, phân trang & chẩn đoán
│   ├── export.js                # SCExport: tạo file XLSX (ZIP/OOXML không phụ thuộc) và CSV UTF-8 BOM
│   ├── popup.html               # Giao diện popup (tab Thu thập & tab Log)
│   ├── popup.css                # Định kiểu popup
│   ├── popup.js                 # Điều khiển UI, lưu lựa chọn danh mục, tải XLSX/CSV/JSON log
│   └── icons/                   # Biểu tượng extension (16.png, 48.png, 128.png)
├── tests/                       # 58 bài kiểm thử tự động (Node test runner + jsdom)
│   ├── adapter.test.cjs         # 9 test: trích xuất DOM, giá, đã bán, phân trang, chẩn đoán
│   ├── categories.test.cjs      # 2 test: chuẩn hóa URL danh mục & gom nhóm (không cần jsdom)
│   ├── controller.test.cjs      # 18 test: điều phối bền vững, checkpoint, log, chuyển danh mục (không cần jsdom)
│   ├── runner.test.cjs          # 10 test: cuộn tải muộn, placeholder, timeout (không cần jsdom)
│   ├── export.test.cjs          # 8 test: XLSX nhiều sheet, tên sheet hợp lệ, CSV chống công thức
│   ├── popup.test.cjs           # 5 test: chọn preset/URL, tab Log, render an toàn bằng textContent
│   ├── integration.test.cjs     # 3 test: tích hợp background + content + adapter + runner (3 trang)
│   ├── batch-integration.test.cjs # 3 test: tích hợp nhiều danh mục thay toàn bộ document & placeholder
│   └── fixtures/
│       └── category.html        # Mẫu DOM danh mục đã làm sạch để kiểm thử
├── scripts/
│   ├── package.py               # Kiểm tra cú pháp JS, đóng gói ZIP phát hành & xác thực manifest/icon/CRC
│   └── fixture.cjs              # Lọc HTML danh mục thành fixture sạch
├── docs/superpowers/
│   ├── specs/                   # Tài liệu thiết kế v1.0 & mở rộng nhiều danh mục v1.1
│   └── plans/                   # Kế hoạch triển khai theo từng giai đoạn
├── package.json                 # Khai báo script npm test và devDependency jsdom@26.1.0
├── TEST-REPORT.md               # Báo cáo kiểm chứng và giới hạn xác minh (đóng gói thành KIEM-THU.md)
├── PROGRESS.md                  # Nhật ký triển khai qua các phiên bản
└── README.md                    # Tài liệu này (đóng gói thành HUONG-DAN.md)
```

---

## Kiến trúc hệ thống

Toàn bộ phần mở rộng chạy cục bộ trên trình duyệt, không phụ thuộc thư viện bên ngoài lúc chạy. Hai mô-đun dùng chung (`policy.js`, `categories.js`) được nạp theo chuẩn UMD ở nhiều ngữ cảnh khác nhau để đảm bảo quy tắc phạm vi URL và gom nhóm luôn nhất quán.

```mermaid
flowchart TD
    subgraph UI["Giao diện Popup (extension/)"]
        Popup["popup.html / popup.js / popup.css (Quản lý phiên, chọn danh mục & Log)"]
        LocalPref["localStorage (khóa category-selection)"]
        ExportMod["export.js (SCExport: xlsxGroups, csvGroups, ZIP/OOXML)"]
        Popup --> LocalPref
        Popup --> ExportMod
    end

    subgraph Shared["Mô-đun dùng chung (UMD)"]
        Pol["policy.js (SCPolicy: category, scope, firstUrl, mergeRows, fresh, decide)"]
        Cat["categories.js (SCCategories: 27 presets, normalize, migrate, groups)"]
        Cat --> Pol
    end

    subgraph SW["Service Worker MV3 (extension/)"]
        BG["background.js (Router kênh SC, compact state, sự kiện tabs)"]
        Ctrl["controller.js (SCController: hàng đợi tuần tự, checkpoint, log tối đa 300)"]
        BG --> Ctrl
    end

    subgraph CS["Content Script trên shopee.vn/* (document_idle)"]
        Content["content.js (pulse mỗi 1 giây, blocked, lắng nghe SC_CANCEL)"]
        Runner["runner.js (SCRunner.runPage: cuộn, timeout 30s/180s, 3 mẫu ổn định)"]
        Adapter["adapter.js (SCAdapter.scan: trích xuất thẻ SP & bộ phân trang)"]
        Content --> Runner
        Content --> Adapter
    end

    subgraph ChromeAPI["Chrome Extension APIs"]
        StoreLocal["chrome.storage.local (khóa crawl: trạng thái, rows, logs)"]
        StoreSess["chrome.storage.session (khóa browserSession)"]
        TabsAPI["chrome.tabs (get, update, sendMessage, onUpdated, onRemoved)"]
        ShopeeTab["Tab trình duyệt shopee.vn"]
    end

    Popup --> Cat
    Popup --> Pol
    BG --> Cat
    Ctrl --> Pol
    Ctrl --> Cat
    Runner --> Pol
    Popup -->|"START / RESUME / STOP / STATUS / EXPORT / UI_LOG"| BG
    Content -->|"HELLO / PROGRESS / PAGE / ERROR"| BG
    BG -->|"SC_CANCEL (tabs.sendMessage)"| Content
    BG --> StoreLocal
    BG --> StoreSess
    BG --> TabsAPI
    TabsAPI -->|"onUpdated (TAB_URL) / onRemoved (TAB_CLOSED)"| BG
    TabsAPI -->|"tabs.update (checkpointUrl)"| ShopeeTab
    ShopeeTab -->|"DOM .shopee-search-item-result"| Adapter
    ExportMod -->|"Blob download (.xlsx / .csv)"| Popup
```

---

## Luồng thu thập nhiều danh mục & xuất dữ liệu

Mọi bước chuyển trang và chuyển danh mục đều tuân theo nguyên tắc **lưu bền vững vào `chrome.storage.local` trước khi gọi `chrome.tabs.update`**, giúp tránh mất dữ liệu khi dừng giữa chừng, đóng tab hoặc khởi động lại Chrome.

```mermaid
sequenceDiagram
    autonumber
    participant Popup as popup.js
    participant SW as background.js, controller.js
    participant Store as chrome.storage.local
    participant Tabs as chrome.tabs
    participant CS as content.js, runner.js, adapter.js

    Popup->>SW: START (tabId, danh sách categories qua SCCategories.normalize)
    SW->>Store: Ghi trạng thái crawl mới (categoryIndex=0, expectedPage=0, RUN_STARTED)
    SW->>Tabs: tabs.update(tabId, checkpointUrl)
    Note over SW,Tabs: Nếu quá 45 giây không nhận được HELLO sẽ báo NAVIGATION_TIMEOUT

    loop Lặp qua từng danh mục trong hàng đợi (categories)
        loop Lặp từ trang 1 đến trang cuối được xác nhận
            CS->>SW: HELLO (documentId, url) - thăm dò mỗi 1 giây
            SW->>Store: Gán owner = documentId, xóa navigationStartedAt, ghi PAGE_CONNECTED
            SW-->>CS: Trả state (runId, scope, expectedPage, previousSignature)

            Note over CS: SCRunner.runPage cuộn trang và gọi SCAdapter.scan đọc DOM
            opt Đúng trang nhưng chưa có link sản phẩm (placeholder)
                CS->>SW: PROGRESS (cardCount, missing)
                Note over CS: Cuộn kích hoạt lazy-load tối đa 180 giây, nếu vẫn trống báo PRODUCTS_NOT_READY
            end

            CS->>SW: PROGRESS (khi fingerprint đổi, chờ trang mới tối đa 30 giây)
            SW->>Store: SCPolicy.mergeRows (loại trùng shop_id và item_id) rồi lưu cục bộ

            Note over CS: Đạt 3 mẫu liên tiếp ổn định ở đáy trang và missing == 0 (tối đa 180 giây)
            CS->>SW: PAGE (scan hoàn chỉnh)
            SW->>SW: SCPolicy.decide (xác thực trang, fresh signature, atEnd hoặc nextUrl)

            alt Còn trang kế tiếp trong danh mục hiện tại
                SW->>Store: Ghi PAGE_SAVED, tăng expectedPage, lưu checkpointUrl mới
                SW->>Tabs: tabs.update(tabId, nextUrl)
            else Hoàn tất danh mục hiện tại và còn danh mục kế tiếp
                SW->>Store: Lưu trữ rows/pages vào categories[i], tăng categoryIndex, tạo runId mới
                SW->>Tabs: tabs.update(tabId, nextCategory.url)
            else Hoàn tất danh mục cuối cùng
                SW->>Store: Đánh dấu status = completed, ghi RUN_COMPLETED
            end
        end
    end

    opt Dừng và tiếp tục phiên bất kỳ lúc nào
        Popup->>SW: STOP
        SW->>CS: tabs.sendMessage(tabId, SC_CANCEL)
        SW->>Store: Ghi status = paused (giữ nguyên dữ liệu và checkpointUrl)
        Popup->>SW: RESUME (tabId)
        SW->>Store: Tạo runId mới, status = running, ghi RUN_RESUMED
        SW->>Tabs: tabs.update(tabId, checkpointUrl)
    end

    opt Xuất dữ liệu (giữa phiên hoặc khi hoàn tất)
        Popup->>SW: EXPORT
        SW->>Store: Đọc crawl và gom nhóm qua SCCategories.groups
        SW-->>Popup: Trả đầy đủ dữ liệu groups
        Popup->>Popup: SCExport.xlsxGroups hoặc csvGroups tạo Blob tải .xlsx / .csv
    end
```

---

## Cài đặt trên Chrome (Windows / macOS / Linux)

Bạn có thể cài trực tiếp từ thư mục mã nguồn của repository này hoặc đóng gói thành file `.zip` để cài đặt / phân phối.

### Cách 1: Cài trực tiếp từ mã nguồn repo (khuyên dùng khi phát triển)

1. Clone hoặc tải repository này về một thư mục cố định, ví dụ `C:\dev\shopee-category-crawler`.
2. Mở `chrome://extensions`, bật **Developer mode / Chế độ nhà phát triển**.
3. Chọn **Load unpacked / Tải tiện ích đã giải nén**, sau đó trỏ thẳng vào thư mục **`extension/`** bên trong repo (ví dụ `C:\dev\shopee-category-crawler\extension`, nơi có `manifest.json` ngay bên trong). Không chọn thư mục gốc của repo hay thư mục `extension/icons`.
4. Mở lại hoặc **F5 tab Shopee đang mở** để nạp content script. Ghim biểu tượng tiện ích lên thanh công cụ nếu cần.

### Cách 2: Đóng gói và cài từ file phát hành `.zip`

1. Đóng gói file `.zip` từ gốc repository (yêu cầu Python 3, thư viện `Pillow` và `node` trong `PATH`). Cần tạo trước thư mục đích `output/` vì `scripts/package.py` không tự tạo thư mục cha:

   Trên Windows PowerShell (đặt `PYTHONUTF8=1` để đọc đúng UTF-8 tiếng Việt):
   ```powershell
   New-Item -ItemType Directory -Force output | Out-Null
   $env:PYTHONUTF8=1
   python scripts/package.py output/crawler-Shoppe-v1.1.1.zip
   ```

   Trên macOS / Linux / Git Bash:
   ```bash
   mkdir -p output
   python scripts/package.py output/crawler-Shoppe-v1.1.1.zip
   ```
   File ZIP tạo ra đặt toàn bộ tệp chạy (`manifest.json`, `*.js`, `popup.*`, `icons/`) ở gốc ZIP, kèm `HUONG-DAN.md`, `KIEM-THU.md` và bản sao mã nguồn trong `development/`.
2. Giải nén **crawler-Shoppe-v1.1.1.zip** vào một thư mục cố định, ví dụ `C:\dev\Shopee-Crawler`.
3. Mở `chrome://extensions`, bật **Developer mode / Chế độ nhà phát triển** → **Load unpacked / Tải tiện ích đã giải nén** → chọn thư mục có `manifest.json` ngay bên trong. Không chọn file ZIP, thư mục `development` hoặc `icons`.
4. Mở lại hoặc **F5 tab Shopee đang mở** để nạp mã extension.

### Cập nhật từ các bản trước

1. Bấm **Dừng** ở bản cũ. Có thể xuất Excel trước để giữ thêm một bản dữ liệu dự phòng.
2. Nếu cài từ repo: chạy `git pull`. Nếu cài từ bản ZIP: giải nén bản 1.1.1 rồi chép đè các file vào **đúng thư mục extension đã cài**.
3. Vào `chrome://extensions`, bấm **Tải lại / Reload** trên thẻ **crawler Shoppe**, rồi **F5 tab Shopee**.
4. Mở popup → **Tiếp tục** để mở lại checkpoint đã lưu (ví dụ trang 2 nếu trang 1 đã lưu xong). Không bấm **Quét mới** nếu muốn giữ dữ liệu cũ.

> **Lưu ý:** Không gỡ extension khi cập nhật vì thao tác gỡ sẽ xóa toàn bộ dữ liệu đã lưu trong `chrome.storage.local`.

---

## Sử dụng

1. Mở một tab `https://shopee.vn/`, đăng nhập thủ công nếu cần.
2. Mở popup → **Chọn danh mục**. Tick các mục cần quét hoặc bấm **Chọn tất cả** (27 danh mục chính từ cấu trúc trang chủ Shopee trong `extension/categories.js`).
3. Có thể dán thêm URL danh mục vào ô bên dưới, **mỗi dòng một link**. Link có bộ lọc được giữ nguyên bộ lọc. Danh mục chọn sẵn được chạy trước, sau đó đến các URL đã dán. Link trùng cùng danh mục/bộ lọc được gộp; nếu cùng danh mục nhưng bộ lọc khác thì là hai nguồn riêng. Link không hợp lệ được báo để sửa, không bị bỏ qua âm thầm.
4. Bấm **Bắt đầu quét**. Extension chạy từ trang 1 (`page=0`) đến trang cuối được xác nhận của một danh mục, lưu dữ liệu rồi tự mở danh mục kế tiếp. Không cần bấm từng danh mục. Không tự đi vào các danh mục con; muốn quét riêng mục con thì dán URL của mục con đó.
5. Theo dõi tên danh mục đang chạy, số danh mục hoàn tất, trang đã lưu của mục hiện tại và số ô chờ tải. **SP theo danh mục** là tổng các dòng sẽ xuất: sản phẩm xuất hiện ở hai danh mục được tính ở cả hai sheet.
6. **Dừng** giữ toàn bộ dữ liệu và checkpoint; **Tiếp tục** trở lại đúng danh mục/trang đang dở. Đóng popup vẫn chạy; nên giữ tab Shopee hoạt động để tải ổn định. Đóng tab hoặc khởi động lại Chrome cần bấm **Tiếp tục**.
7. **Excel `.xlsx`** xuất một file, mỗi sheet mang tên từng danh mục đã chọn. Có thể xuất giữa phiên; danh mục chưa có dữ liệu có sheet chỉ chứa tiêu đề, không có nghĩa là đã quét xong. Tên sheet dài (> 31 ký tự) được rút gọn, ký tự không hợp lệ được thay thế, tên trùng thêm hậu tố số và tránh tên dành riêng `history`.
8. **CSV** xuất một bảng chung có thêm 2 cột `Tên danh mục` và `URL danh mục`. **Quét mới** thay toàn bộ phiên cũ sau xác nhận, vì vậy nên xuất dữ liệu cần giữ trước.

Nếu không tick mục nào và không dán URL, extension quét danh mục đang mở ở tab hiện tại. Lựa chọn danh mục được nhớ khi đóng popup; thay đổi lựa chọn chỉ áp dụng cho lần **Quét mới**, không làm thay đổi hàng đợi của phiên đang dở.

---

## Tab Log

Chọn **Log** bên cạnh tab **Thu thập**. Mặc định chỉ hiển thị **Cảnh báo & lỗi**; chọn **Tất cả** để xem thêm các sự kiện thông tin như trang đã lưu (`PAGE_SAVED`), yêu cầu chuyển trang (`NAVIGATION_REQUESTED`) và kết nối trang đích (`PAGE_CONNECTED`). Mỗi dòng có thời điểm, mức độ, mã sự kiện, số trang, tên danh mục và thông tin chẩn đoán khi có.

Bấm **Tải log** để xuất file JSON (`crawler-Shoppe-log-<timestamp>.json`) khi cần gửi kiểm tra lỗi. Extension lưu tối đa **300 sự kiện** gần nhất theo phiên; **Quét mới** bắt đầu nhật ký mới, **Tiếp tục** giữ nguyên nhật ký. Nếu lưu trữ bị lỗi, sự kiện lỗi có thể chỉ còn trong bộ nhớ (`volatileLogs`) cho đến khi Service Worker khởi động lại.

---

## Dữ liệu thu thập & định dạng xuất

Mỗi dòng sản phẩm gồm 16 cột chuẩn (CSV gộp nhiều danh mục có thêm 2 cột `Tên danh mục` và `URL danh mục`):

| Cột dữ liệu | Nhãn xuất | Ghi chú |
| --- | --- | --- |
| `shop_id`, `item_id` | Mã shop, Mã sản phẩm | Chuỗi số định danh; dùng làm khóa loại trùng trong từng danh mục |
| `name` | Tên sản phẩm | Lấy từ thuộc tính `alt` ảnh sản phẩm hoặc `aria-label` thẻ |
| `price_text` | Giá hiển thị | Chuỗi giá gốc trên thẻ |
| `price_vnd`, `price_min`, `price_max` | Giá VND, Giá thấp nhất, Giá cao nhất | Kiểu số; giữ nguyên giá `0`; khoảng giá tách `price_min`/`price_max` và để trống `price_vnd` |
| `sold_text`, `sold_number`, `sold_kind` | Đã bán (gốc), Đã bán (quy đổi), Độ chính xác số bán | `100k+` giữ nguyên và đánh dấu `at_least`, `20k` là `approximate`, `8` là `exact` |
| `url`, `image_url` | Link sản phẩm, Link ảnh | Link chuẩn hóa `https://shopee.vn/product/<shop_id>/<item_id>` và ảnh HTTPS |
| `source_url`, `first_page` | Danh mục nguồn, Trang đầu tiên | Giữ nguyên nguồn/trang xuất hiện đầu tiên khi cập nhật bản ghi trùng |
| `collected_at`, `updated_at` | Thu thập lúc, Cập nhật lúc | Mốc thời gian ISO 8601 |

- **Nguyên tắc trích xuất:** Giữ nguyên giá `0`. Trường không đọc được để trống. Chỉ lấy thẻ trong danh sách chính (`.shopee-search-item-result__item`); không lấy link footer, không mở từng trang chi tiết sản phẩm, không suy ra tên shop hoặc đánh giá không có trên thẻ.
- **Loại trùng:** Theo cặp `shop_id + item_id` trong phạm vi từng danh mục; bản ghi gặp lại được cập nhật giá/trạng thái mới nhất nhưng vẫn giữ trang và nguồn đầu tiên. Sản phẩm thuộc hai danh mục khác nhau được giữ ở cả hai sheet.
- **An toàn bảng tính:** File XLSX lưu ID ở kiểu văn bản `inlineStr` nên không mất chữ số và không bị diễn giải thành công thức; giá số lưu kiểu numeric (`0` giữ là `0`); giới hạn tối đa 1.048.575 dòng/sheet và 32.767 ký tự/ô. File CSV có BOM UTF-8; ID thêm dấu nháy đơn đầu (`'`) để tránh Excel tự đổi sang dạng số khoa học; nội dung bắt đầu bằng `=`, `+`, `-`, `@` cũng được bảo vệ. Dùng XLSX nếu cần hiển thị ID sạch nhất.

---

## Khi cần kiểm tra (Xử lý sự cố)

- **0 sản phẩm:** F5 tab sau khi cài hoặc reload extension, kiểm tra đang ở URL danh mục `-cat.…`, chờ Shopee tải xong. Bộ trích xuất dựa trên cấu trúc DOM danh mục Shopee.
- **Đã ở đúng trang nhưng chưa có link sản phẩm:** bản 1.1.1 tự cuộn để kích hoạt tải các ô placeholder trong tối đa 3 phút. Nếu vẫn không đọc được, Log ghi `PRODUCTS_NOT_READY` kèm bộ đếm `cardsWithoutLink` / `cardsWithoutName` / `cardsWithoutPrice`; có thể do trang chưa tải xong hoặc DOM thay đổi. Không đánh dấu hoàn tất và không tự bỏ qua sản phẩm.
- **Ô chờ tải > 0:** extension đợi tối đa 3 phút mỗi trang. Không coi trang hoàn tất nếu còn ô thiếu link/tên/giá. Dữ liệu đã đọc vẫn được lưu; sau khi trang tải lại, bấm **Tiếp tục**.
- **Không chuyển trang:** từ bản 1.0.1 (và kế thừa trên 1.1.x), Service Worker lưu dữ liệu xong mới mở URL trang kế tiếp qua `chrome.tabs.update`. Nếu sau 45 giây chưa nhận được kết nối (`HELLO`) từ trang đích, lần kiểm tra trạng thái tiếp theo ghi lỗi `NAVIGATION_TIMEOUT`; nếu đã kết nối nhưng nội dung vẫn là trang cũ, chờ tối đa 30 giây (`PAGE_TRANSITION_TIMEOUT`). Mở **Log** để xem mã lỗi và bấm **Tiếp tục** để thử lại từ checkpoint.
- **CAPTCHA / đăng nhập / hạn chế truy cập:** xử lý thủ công trên Shopee rồi bấm **Tiếp tục**. Extension không tự vượt xác minh.
- **Đổi danh mục / bộ lọc trong khi chạy:** phiên tự dừng (`SCOPE_CHANGED`) để không trộn dữ liệu. Bấm **Tiếp tục** để quay về nguồn cũ; bấm **Quét mới** để bắt đầu nguồn mới.
- **Lỗi lưu trữ (`STORAGE_FAILED`):** không chuyển trang khi lưu thất bại. Xuất dữ liệu đã lưu trước khi quét mới. Extension yêu cầu `unlimitedStorage` để lưu nhiều danh mục, nhưng lỗi ổ đĩa hoặc bộ nhớ vẫn có thể xảy ra. Dữ liệu được giữ cục bộ, không gửi ra ngoài.
- **Toàn bộ sản phẩm trang sau đều thuộc trang trước (`STALE_PAGE`):** báo chưa xác nhận được trang mới; không tự đánh dấu hoàn tất.
- **Trang không có bộ phân trang phù hợp:** báo cần kiểm tra (`PAGE_VALIDATION_FAILED`), không báo “đã quét hết” và không tự suy đoán tổng số trang.

Danh mục Shopee có thể thay đổi trong lúc quét; kết quả phản ánh các sản phẩm đã quan sát tại thời điểm thu thập, không phải ảnh chụp cố định toàn sàn. Giá chỉ là giá hiển thị trên thẻ lúc quét, có thể khác giá theo biến thể hoặc voucher khi thanh toán.

---

## Quyền truy cập & quyền riêng tư

- **Host permissions:** chỉ khai báo `https://shopee.vn/*` và `https://www.shopee.vn/*`.
- **Permissions:**
  - `storage` & `unlimitedStorage`: lưu tiến độ, dữ liệu nhiều danh mục và nhật ký cục bộ trên máy người dùng (xem [tài liệu Chrome Storage](https://developer.chrome.com/docs/extensions/reference/api/storage#storage_areas)).
  - `tabs`: kiểm tra tab hiện tại, điều hướng trang kế tiếp (`chrome.tabs.update`), hủy luồng trang cũ (`chrome.tabs.sendMessage`) và theo dõi đóng/đổi URL tab phiên.
- **Quyền riêng tư:** không đọc cookie, không gửi dữ liệu ra máy chủ bên ngoài, không chèn script từ CDN. Bản HTML gốc của tài khoản không nằm trong repository hay gói phát hành; fixture trong `tests/fixtures/category.html` chỉ giữ phần danh mục đã lược bỏ script và dữ liệu cá nhân.

---

## Phát triển, Kiểm thử & Đóng gói

Extension viết bằng JavaScript thuần, **không cần bước build**. Yêu cầu **Node.js 20+** cho bộ test và **Python 3 + Pillow** cho script đóng gói.

```bash
# 1. Cài devDependencies (jsdom@26.1.0)
npm ci

# 2. Chạy toàn bộ 58 bài kiểm thử (8 file)
npm test

# 3. Hoặc chạy nhanh 30 bài unit test thuần không cần node_modules
node --test tests/categories.test.cjs tests/controller.test.cjs tests/runner.test.cjs

# 4. Kiểm tra cú pháp toàn bộ file JS của extension (bash / git-bash)
for f in extension/*.js; do node --check "$f"; done

# 5. Đóng gói bản phát hành ZIP (tạo trước thư mục output/)
mkdir -p output
python scripts/package.py output/crawler-Shoppe-v1.1.1.zip
```

Trên Windows PowerShell:

```powershell
# Kiểm tra cú pháp JS
Get-ChildItem extension\*.js | ForEach-Object { node --check $_.FullName }

# Đóng gói bản phát hành ZIP (tạo trước output/ và đặt PYTHONUTF8=1 để tránh lỗi mã hóa UTF-8 trên Windows)
New-Item -ItemType Directory -Force output | Out-Null
$env:PYTHONUTF8=1
python scripts/package.py output/crawler-Shoppe-v1.1.1.zip
```

Xem chi tiết kết quả kiểm chứng và giới hạn xác minh tại [`TEST-REPORT.md`](TEST-REPORT.md) (tệp `KIEM-THU.md` trong gói phát hành ZIP) và nhật ký triển khai tại [`PROGRESS.md`](PROGRESS.md).
