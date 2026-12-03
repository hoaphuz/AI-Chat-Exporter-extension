# AI Chat Exporter

<p align="center"><img src="assets/logo/icon.svg" width="96" alt=""></p>

[![CI](https://github.com/hoaphuz/AI-Chat-Exporter-extension/actions/workflows/ci.yml/badge.svg)](https://github.com/hoaphuz/AI-Chat-Exporter-extension/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/hoaphuz/AI-Chat-Exporter-extension?include_prereleases)](https://github.com/hoaphuz/AI-Chat-Exporter-extension/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> **English:** A Chrome & Firefox extension (Manifest V3, plain JavaScript) that exports AI chats from Google AI Mode, ChatGPT and Claude to Markdown, a polished self-contained HTML page, or JSON. Everything runs locally. See [CONTRIBUTING.md](CONTRIBUTING.md) to help out.

Tiện ích trình duyệt (Chrome + Firefox, Manifest V3, JavaScript thuần) để xuất hội thoại AI sang **Markdown**, **HTML trình bày đẹp** hoặc **JSON**.

| Trang | Trạng thái |
|---|---|
| Google AI Mode (`google.com/search?…&udm=50`) | ✅ nhận diện bằng heuristic, không phụ thuộc class |
| ChatGPT (`chatgpt.com`) | ✅ |
| Claude (`claude.ai`) | ✅ |
| Trang bất kỳ | ✅ xuất vùng nội dung chính hoặc phần đang bôi đen |

Giữ đúng: tiêu đề, danh sách lồng nhau, **code block kèm ngôn ngữ**, bảng, trích dẫn, link (tự gỡ link chuyển hướng `google.com/url?q=`), ảnh, **công thức toán** (Markdown dùng `$…$` / `$$…$$`, còn HTML dùng MathML hiển thị được ngay mà không cần thư viện). Với AI Mode còn có thêm danh sách **nguồn tham khảo**.

File HTML xuất ra chỉ là một file duy nhất, không gọi tài nguyên ngoài. File có mục lục câu hỏi, chế độ sáng/tối, nút sao chép code và hỗ trợ in ra PDF.

## Cài đặt để dùng thử

**Cách nhanh:** tải file zip mới nhất ở trang [Releases](https://github.com/hoaphuz/AI-Chat-Exporter-extension/releases), giải nén rồi nạp theo các bước bên dưới.

**Từ mã nguồn:**

```bash
node scripts/build.mjs      # Node 18+, không cần npm install
```

**Chrome / Edge / Brave / Cốc Cốc**
1. Mở `chrome://extensions`, bật **Developer mode**.
2. Chọn **Load unpacked**, rồi chọn thư mục `dist/chrome`.

**Firefox (140+)**
1. Mở `about:debugging#/runtime/this-firefox`.
2. Chọn **Load Temporary Add-on…**, rồi chọn file `dist/firefox/manifest.json`.

> Bạn cũng có thể nạp thẳng thư mục gốc dự án. Chrome sẽ cảnh báo về khoá `browser_specific_settings`, nhưng cảnh báo này vô hại.

## Sử dụng

Mở cuộc trò chuyện, bấm biểu tượng tiện ích (hoặc **Alt+Shift+E**), rồi chọn **Markdown**, **HTML**, **JSON** hoặc **Sao chép**.

Tuỳ chọn:
- **Cuộn để tải toàn bộ tin nhắn cũ**: dùng cho hội thoại rất dài mà trang chỉ tải dần.
- **Chỉ xuất phần đang bôi đen**: dùng được trên mọi trang.
- Bật/tắt YAML front matter (tiện cho Obsidian), danh sách nguồn, nhãn tiếng Việt/English, giao diện HTML sáng/tối/tự động.

## Quyền truy cập

Chỉ dùng `activeTab` + `scripting`. Tiện ích **không** đọc trang nào cho tới khi bạn bấm nút, và không cần quyền "đọc mọi trang web". Mọi xử lý đều chạy cục bộ, không gửi dữ liệu đi đâu cả.

## Cấu trúc

```
manifest.json               # Một manifest cho cả hai trình duyệt
content/                    # Được tiêm vào trang khi bấm nút
  core.js                   # Tiện ích chung: hiển thị/ẩn, code, công thức, URL, cuộn tải thêm
  to-markdown.js            # DOM → Markdown (GFM)
  to-html.js                # DOM → HTML sạch (bỏ class/style, chỉ giữ thẻ ngữ nghĩa)
  adapters/
    google-ai-mode.js
    chatgpt.js
    claude.js
    generic.js              # Dự phòng cho mọi trang
  extract.js                # Chọn adapter, gọi chuyển đổi, trả JSON cho popup
popup/
  popup.html|css|js         # Giao diện
  render.js                 # Dựng file .md / .html / .json
scripts/build.mjs           # Tạo dist/chrome, dist/firefox và file .zip để nộp store
tests/                      # Trang mô phỏng + bộ kiểm thử Playwright
```

Bộ chuyển đổi chạy trên **DOM đang hiển thị**, nên dùng được CSS thật của trang. Phần bị ẩn (khung suy nghĩ đang thu gọn, chữ cho trình đọc màn hình) và các nút bấm, icon sẽ tự bị loại. Thẻ `div` nào là khối hay nội dòng cũng được xác định theo `display` thật, không đoán theo tên thẻ.

## Khi trang đổi giao diện (rất hay xảy ra với Google)

1. Mở trang hội thoại, bấm **Xuất DOM để gỡ lỗi** ở cuối popup. File tải về chứa cấu trúc trang kèm vị trí và màu nền của từng phần tử (`data-aix-rect`, `data-aix-bg`).
2. Sửa object `SEL` ở đầu file adapter tương ứng:
   - **Google AI Mode**: `SEL.container` (vùng hội thoại), `SEL.query` (bong bóng câu hỏi, nếu biết chính xác thì heuristic sẽ không cần nữa), `SEL.skip`.
   - **ChatGPT**: `[data-message-author-role]`.
   - **Claude**: `[data-testid="user-message"]`, `.font-claude-response`.

⚠️ File gỡ lỗi chứa nội dung cuộc trò chuyện, nên chỉ gửi cho người bạn tin tưởng.

### Google AI Mode nhận diện thế nào?

Class của Google bị làm rối và thay đổi liên tục, nên adapter dựa vào **cách hiển thị** thay vì tên class:
- **Vùng hội thoại**: thử các selector trong `SEL.container`. Nếu không có thì lấy cột chính `#center_col` / `[role=main]`.
- **Câu hỏi của bạn**: là các khối căn phải, có nền màu, bo góc ≥ 8px và chỉ chứa chữ. Vùng hội thoại được cắt thành từng lượt hỏi–đáp tại các khối này.
- Nếu không tìm thấy khối câu hỏi nào: câu hỏi lấy từ tham số `q` trên URL, câu trả lời là toàn bộ vùng hội thoại. Popup sẽ hiện cảnh báo.

## Thêm trang mới (Gemini, Perplexity…)

Tạo `content/adapters/ten-trang.js`, thêm vào danh sách `FILES` trong `popup/popup.js` (trước `generic.js`) và vào `CONTENT` trong `tests/run.mjs`:

```js
(() => {
  const AIX = globalThis.AIX;
  if (!AIX || AIX.adapters.some((a) => a.id === 'gemini')) return;
  const SEL = 'user-query, model-response';
  AIX.adapters.push({
    id: 'gemini',
    name: () => 'Gemini',
    match: (l) => l.hostname === 'gemini.google.com',
    skip: '',                                  // selector cần bỏ qua thêm
    title: () => document.title.replace(/\s*-\s*Gemini.*$/, ''),
    count: () => AIX.topLevel(SEL).length,
    async loadAll() { /* tuỳ chọn */ },
    async extract() {
      return {
        messages: AIX.topLevel(SEL).map((el) => ({
          role: el.localName === 'user-query' ? 'user' : 'assistant',
          node: el
        }))
      };
    }
  });
})();
```

Mỗi tin nhắn có thể ở một trong các dạng `{ role, node }`, `{ role, text }` (văn bản thuần) hoặc `{ role, node, range: { after, before } }` (một đoạn nằm giữa hai mốc, như cách AI Mode đang dùng).

## Kiểm thử

```bash
npm i -D playwright && npx playwright install chromium
npm test                 # chạy trích xuất trên tests/fixtures, ghi kết quả + ảnh chụp vào tests/output/
npm run lint:firefox     # kiểm tra bằng công cụ chính thức của Mozilla (sau khi build)
```

Các trang mô phỏng được phục vụ đúng tại `chatgpt.com`, `claude.ai`, `www.google.com`, nên adapter nhận diện y như khi chạy thật. Khi gặp một trang xuất sai, hãy lưu một đoạn DOM thật (đã xoá thông tin riêng tư) vào `tests/fixtures/` rồi thêm một case để lỗi không quay lại.

## Phát hành

- **Chrome Web Store**: nộp file `dist/ai-chat-exporter-chrome-v*.zip`.
- **Firefox (AMO)**: nộp file `dist/ai-chat-exporter-firefox-v*.zip`. ID tiện ích là `ai-chat-exporter@hoaphuz.github.io`; đừng đổi ID này sau khi đã đăng lên AMO. File đã qua `web-ext lint` với 0 lỗi và 0 cảnh báo.

Tạo bản phát hành mới: tăng `version` trong `manifest.json` và `package.json`, rồi đẩy tag `vX.Y.Z`. GitHub Actions sẽ tự build, kiểm thử và đính file zip vào Releases. Chi tiết xem [CONTRIBUTING.md](CONTRIBUTING.md).

## Góp ý và báo lỗi

Mở [issue mới](https://github.com/hoaphuz/AI-Chat-Exporter-extension/issues/new/choose) theo mẫu **"Trang xuất sai"**. Nhớ dùng hội thoại không có thông tin riêng tư khi đính kèm file gỡ lỗi.

## Giới hạn hiện tại

- Ảnh được giữ dưới dạng link. Ảnh do người dùng tải lên ChatGPT/Claude dùng URL có hạn, nên có thể hết hạn sau một thời gian.
- Artifact của Claude và canvas của ChatGPT hiện dưới dạng thẻ bấm nên chưa được xuất. Khung suy nghĩ chỉ được xuất khi đang mở.
- Trên Google AI Mode, trường hợp nhiều lượt hỏi phụ thuộc vào heuristic "bong bóng căn phải". Nếu Google đổi cách hiển thị, hãy thêm selector chính xác vào `SEL.query`.

## Giấy phép

[MIT](LICENSE) © hoaphuz
