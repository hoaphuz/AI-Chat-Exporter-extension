/*
 * Adapter dự phòng cho mọi trang khác: xuất vùng nội dung chính
 * (hoặc phần đang bôi đen nếu bật tuỳ chọn).
 */
(() => {
  'use strict';
  const AIX = globalThis.AIX;
  if (!AIX || AIX.genericAdapter) return;

  AIX.genericAdapter = {
    id: 'generic',
    name: () => location.hostname.replace(/^www\./, ''),
    match: () => true,
    root: () => document.querySelector('main, [role="main"], article') || document.body,
    title: () => document.title,
    count: () => 1,
    async extract() {
      return {
        messages: [{ role: 'assistant', node: this.root() }],
        warnings: ['Trang này chưa có bộ trích xuất riêng, đã xuất toàn bộ vùng nội dung chính. Mẹo: bôi đen phần cần xuất rồi bật "Chỉ xuất phần đang bôi đen".']
      };
    }
  };
})();
