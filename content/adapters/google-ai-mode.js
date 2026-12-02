/*
 * Adapter: Google AI Mode (google.com/search?udm=50).
 *
 * Google dùng class bị làm rối và đổi liên tục, nên adapter này KHÔNG dựa
 * vào class. Cách làm:
 *   1. Tìm vùng hội thoại: thử các selector đoán trước (SEL.container),
 *      nếu không có thì lấy cột chính của trang.
 *   2. Tìm "bong bóng câu hỏi" của người dùng bằng đặc điểm hiển thị:
 *      căn phải, có nền màu, bo góc, chỉ chứa chữ.
 *   3. Cắt vùng hội thoại thành từng lượt theo các bong bóng đó.
 *   4. Nếu không thấy bong bóng: câu hỏi = tham số q trên URL,
 *      câu trả lời = toàn bộ vùng hội thoại.
 *
 * Khi Google đổi giao diện, thường chỉ cần sửa SEL bên dưới.
 */
(() => {
  'use strict';
  const AIX = globalThis.AIX;
  if (!AIX || AIX.adapters.some((a) => a.id === 'google-ai-mode')) return;

  const SEL = {
    // Vùng chứa hội thoại AI Mode (đoán trước, thử lần lượt)
    container: ['[data-subtree="aimc"]', '[data-container-id="main-col"]', '[data-aix-container]'],
    // Cột chính của trang tìm kiếm (dự phòng)
    main: ['#center_col', '#rcnt', '[role="main"]', 'main'],
    // Bong bóng câu hỏi (nếu biết chính xác thì thêm vào đây — ưu tiên hơn heuristic)
    query: [],
    // Phần tử luôn bỏ qua trong AI Mode
    skip: [
      '[role="dialog"]', '[role="navigation"]', '[role="complementary"]', 'g-snackbar', 'g-popup',
      '[aria-label*="feedback" i]', '[aria-label*="phản hồi" i]'
    ].join(',')
  };

  const params = () => new URLSearchParams(location.search);
  const isVisibleBox = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  function findContainer() {
    for (const s of SEL.container) {
      const list = [...document.querySelectorAll(s)].filter((e) => AIX.isVisible(e) && e.innerText.trim().length > 20);
      if (list.length === 1) return { el: list[0], guessed: true };
      if (list.length > 1) {
        // nhiều khối: lấy tổ tiên chung gần nhất
        let anc = list[0].parentElement;
        while (anc && !list.every((e) => anc.contains(e))) anc = anc.parentElement;
        if (anc) return { el: anc, guessed: true };
      }
    }
    for (const s of SEL.main) {
      const el = document.querySelector(s);
      if (el && AIX.isVisible(el)) return { el, guessed: false };
    }
    return { el: document.body, guessed: false };
  }

  const isTransparent = (c) => !c || c === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(c);

  /** Tìm các bong bóng câu hỏi của người dùng theo đặc điểm hiển thị. */
  function detectQueryBubbles(container) {
    for (const s of SEL.query) {
      const found = [...container.querySelectorAll(s)].filter(AIX.isVisible);
      if (found.length) return found;
    }
    const cRect = container.getBoundingClientRect();
    if (!cRect.width) return [];
    const cands = [];
    for (const el of container.querySelectorAll('div, span, p')) {
      if (el.closest('pre, table, li, a, button, [role="button"]')) continue;
      if (el.querySelector('a, img, pre, table, ul, ol, h1, h2, h3, h4, [role="heading"]')) continue;
      const text = (el.innerText || '').trim();
      if (!text || text.length > 3000) continue;
      const cs = getComputedStyle(el);
      if (isTransparent(cs.backgroundColor) && !cs.backgroundImage.includes('gradient')) continue;
      if (parseFloat(cs.borderTopLeftRadius) < 8) continue;
      if (!isVisibleBox(el)) continue;
      const r = el.getBoundingClientRect();
      const rightGap = cRect.right - r.right;
      const leftGap = r.left - cRect.left;
      const rightAligned = rightGap <= Math.max(48, cRect.width * 0.12) && leftGap >= cRect.width * 0.15;
      if (!rightAligned || r.width > cRect.width * 0.85) continue;
      cands.push(el);
    }
    return cands.filter((el) => !cands.some((o) => o !== el && o.contains(el)));
  }

  /** Các phần tử chỉ chứa đúng câu hỏi q (tiêu đề lặp lại ở đầu trang). */
  function queryEchoes(container, q) {
    const nq = AIX.normText(q);
    if (!nq) return [];
    const hits = [...container.querySelectorAll('div, span, h1, h2, h3, p')].filter(
      (el) => AIX.normText(el.innerText) === nq
    );
    return hits.filter((el) => !hits.some((o) => o !== el && o.contains(el)));
  }

  function collectSources(container) {
    const map = new Map();
    for (const a of container.querySelectorAll('a[href]')) {
      const url = AIX.cleanUrl(a.getAttribute('href'));
      if (!url || url.startsWith('mailto:')) continue;
      let host;
      try { host = new URL(url).hostname; } catch { continue; }
      if (/(^|\.)(google\.[a-z.]+|gstatic\.com|googleusercontent\.com|googleapis\.com)$/.test(host)) continue;
      const key = url.split('#')[0];
      const title = (a.getAttribute('aria-label') || a.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      const prev = map.get(key);
      if (!prev) map.set(key, { url: key, title: title || host, site: host.replace(/^www\./, '') });
      else if (title.length > prev.title.length && title.length < 200) prev.title = title;
    }
    return [...map.values()];
  }

  AIX.adapters.push({
    id: 'google-ai-mode',
    name: () => (params().get('udm') === '50' ? 'Google AI Mode' : 'Google'),
    match: (l) => /^(www\.)?google\.[a-z.]+$/.test(l.hostname) && l.pathname === '/search',
    skip: SEL.skip,
    root: () => findContainer().el,
    title: () => params().get('q') || document.title.replace(/\s*-\s*(Google Search|Tìm trên Google).*$/i, ''),
    count: () => {
      const { el } = findContainer();
      return detectQueryBubbles(el).length || 1;
    },
    async extract() {
      const q = params().get('q') || '';
      const { el: container, guessed } = findContainer();
      const warnings = [];
      if (params().get('udm') !== '50' && !guessed) {
        warnings.push('Trang này có vẻ không phải Google AI Mode (thiếu udm=50), kết quả có thể lẫn kết quả tìm kiếm thường.');
      }
      if (!guessed) {
        warnings.push('Không tìm thấy vùng AI Mode bằng selector có sẵn, đã dùng cột chính của trang.');
      }

      const echoes = queryEchoes(container, q);
      const bubbles = detectQueryBubbles(container);
      const messages = [];

      if (bubbles.length) {
        const firstIsQ = AIX.normText(bubbles[0].innerText) === AIX.normText(q);
        if (!firstIsQ && q) {
          // Câu hỏi đầu tiên không hiện dạng bong bóng → phần trước bong bóng đầu là câu trả lời cho q
          const pre = AIX.toMarkdown(container, { range: { before: bubbles[0] }, skip: SEL.skip, skipEls: echoes });
          if (pre.length > 80) {
            messages.push({ role: 'user', text: q });
            messages.push({ role: 'assistant', node: container, range: { before: bubbles[0] }, skipEls: echoes });
          }
        }
        bubbles.forEach((b, i) => {
          messages.push({ role: 'user', text: b.innerText.trim() });
          messages.push({
            role: 'assistant',
            node: container,
            range: { after: b, before: bubbles[i + 1] || null },
            skipEls: echoes
          });
        });
      } else {
        if (q) messages.push({ role: 'user', text: q });
        messages.push({ role: 'assistant', node: container, skipEls: echoes });
        if (params().get('udm') === '50') {
          warnings.push('Chưa nhận ra được các câu hỏi tiếp theo; nếu hội thoại có nhiều lượt, chúng có thể nằm chung trong một câu trả lời.');
        }
      }
      return { messages, sources: collectSources(container), warnings };
    }
  });
})();
