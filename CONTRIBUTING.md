# Đóng góp

Cảm ơn bạn quan tâm tới AI Chat Exporter! Dự án viết bằng JavaScript thuần, không có bước biên dịch.

## Chạy dự án

```bash
git clone https://github.com/hoaphuz/AI-Chat-Exporter-extension.git
cd AI-Chat-Exporter-extension
node scripts/build.mjs
```

Sau đó nạp `dist/chrome` (Chrome: **Load unpacked**) hoặc `dist/firefox/manifest.json` (Firefox: `about:debugging` → **Load Temporary Add-on**). Khi sửa code, chạy lại build rồi bấm **Reload** tiện ích.

## Kiểm thử

```bash
npm install --no-save playwright && npx playwright install chromium
node tests/run.mjs
npx --yes web-ext@8 lint --source-dir dist/firefox
```

CI trên GitHub chạy các bước này cho mọi pull request.

## Sửa lỗi "trang xuất sai"

1. Lấy file gỡ lỗi (nút **Xuất DOM để gỡ lỗi** trong popup) trên một hội thoại **không riêng tư**.
2. Sửa object `SEL` ở đầu file trong `content/adapters/`.
3. Thêm một trang mô phỏng rút gọn vào `tests/fixtures/` và một case trong `tests/run.mjs` để lỗi không quay lại.

## Thêm trang mới

Xem mục "Thêm trang mới" trong [README](README.md#thêm-trang-mới-gemini-perplexity). Nhớ thêm file adapter vào `FILES` trong `popup/popup.js` (trước `generic.js`) và vào `CONTENT` trong `tests/run.mjs`.

## Phát hành phiên bản mới

1. Tăng `version` trong **cả** `manifest.json` và `package.json`.
2. Commit, sau đó tạo và đẩy tag:
   ```bash
   git tag v0.2.0
   git push origin v0.2.0
   ```
3. Workflow **Release** sẽ build, kiểm thử và tạo GitHub Release kèm hai file zip để nộp lên Chrome Web Store và AMO.

## Quy ước

- Không thêm thư viện ngoài vào phần chạy trong trình duyệt nếu không thật cần thiết.
- Chỉ xin thêm quyền (`permissions`) khi bắt buộc.
- Không bao giờ commit nội dung hội thoại thật.
