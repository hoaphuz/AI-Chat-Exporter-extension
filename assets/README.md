# Bộ biểu tượng

![Xem trước](preview.png)

| Thư mục | Nội dung |
|---|---|
| `logo/icon.svg` | Biểu tượng gốc (từ 32px trở lên) |
| `logo/icon-small.svg` | Bản đơn giản hoá cho 16–19px (bỏ dòng chữ để không bị nhoè) |
| `logo/icon-mono.svg` | Bản một màu, dùng `currentColor` (README, website, chế độ tương phản cao) |
| `logo/icon-*.png` | PNG 16 → 512px |
| `ui/*.svg` | 14 biểu tượng giao diện 24px, nét 2px, dùng `currentColor` |
| `store/social-preview-1280x640.png` | Ảnh xem trước của repo GitHub |
| `store/promo-small-440x280.png` | Ô quảng cáo nhỏ trên Chrome Web Store |
| `store/promo-marquee-1400x560.png` | Ảnh banner lớn trên Chrome Web Store |

Màu chủ đạo: xanh dương `#3b6cf6` → tím `#7c3aed`, điểm nhấn xanh lá `#10b981` (mũi tên tải về).

Biểu tượng trong `icons/` (16/32/48/128) được tiện ích dùng trực tiếp. Sau khi sửa SVG, chạy lại `cd assets && python3 ../scripts/render-icons.py` (cần Playwright cho Python) để xuất lại toàn bộ PNG.

Ảnh xem trước repo: vào **Settings → General → Social preview → Edit**, rồi tải lên `store/social-preview-1280x640.png`.
