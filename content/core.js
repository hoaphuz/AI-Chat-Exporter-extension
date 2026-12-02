/*
 * AI Chat Exporter — tiện ích dùng chung.
 * Chạy trong content script (isolated world). Mọi file content gắn vào
 * namespace globalThis.AIX và có guard để tiêm lại nhiều lần không lỗi.
 */
(() => {
  'use strict';
  const AIX = (globalThis.AIX = globalThis.AIX || {});
  AIX.adapters = AIX.adapters || [];
  if (AIX.coreReady) return;
  AIX.coreReady = true;

  /** Ký tự giữ chỗ cho xuống dòng cứng (Markdown "  \n"). */
  AIX.HB = '';
  /** Ký tự đánh dấu khối được bảo vệ (code block, công thức hiển thị). */
  AIX.PH = '';

  /** Những phần tử không bao giờ xuất (nút bấm, biểu tượng, ô nhập...). */
  AIX.SKIP_SELECTOR = [
    'script', 'style', 'noscript', 'template', 'svg', 'canvas', 'button',
    'input', 'textarea', 'select', 'iframe', 'object', 'embed', 'video', 'audio',
    '[role="button"]', '[role="toolbar"]', '[role="menu"]', '[role="menubar"]',
    '[role="tooltip"]', '[role="progressbar"]', '[role="search"]',
    '[aria-hidden="true"]', '[hidden]', '[contenteditable="true"]',
    '.sr-only', '.visually-hidden',
    '[class*="material-icons"]', '[class*="material-symbols"]', '[class*="google-symbols"]',
    '[data-aix-ignore]'
  ].join(',');

  const BLOCK_TAGS = new Set([
    'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DD', 'DETAILS', 'DIALOG', 'DL', 'DT',
    'FIELDSET', 'FIGCAPTION', 'FIGURE', 'FOOTER', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'HEADER', 'HR', 'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE', 'SECTION', 'SUMMARY',
    'TABLE', 'UL'
  ]);
  const INLINE_TAGS = new Set([
    'A', 'ABBR', 'B', 'BDI', 'BDO', 'BR', 'CITE', 'CODE', 'DATA', 'DEL', 'DFN', 'EM', 'I',
    'IMG', 'INS', 'KBD', 'LABEL', 'MARK', 'Q', 'S', 'SAMP', 'SMALL', 'STRONG', 'SUB',
    'SUP', 'TIME', 'U', 'VAR', 'WBR'
  ]);

  AIX.sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  AIX.isVisible = (el) => {
    if (!el || el.nodeType !== 1) return true;
    const cs = getComputedStyle(el);
    if (cs.display === 'contents') return true; // không có box nhưng con vẫn hiển thị
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (typeof el.checkVisibility === 'function') {
      return el.checkVisibility({ checkVisibilityCSS: true });
    }
    return true;
  };

  /** Phần tử có tạo khối (xuống dòng) không — dựa vào CSS thật của trang. */
  AIX.isBlock = (el) => {
    if (BLOCK_TAGS.has(el.tagName)) return true;
    if (INLINE_TAGS.has(el.tagName)) return false;
    const d = getComputedStyle(el).display;
    if (!d || d === 'contents' || d === 'none') return false;
    return !d.startsWith('inline') && !d.startsWith('ruby');
  };

  /** Văn bản trong phần tử có giữ nguyên xuống dòng không (white-space: pre-wrap...). */
  AIX.isPreWhitespace = (el) => {
    if (!el) return false;
    const cs = getComputedStyle(el);
    return /^(pre|pre-wrap|pre-line|break-spaces)$/.test(cs.whiteSpace) ||
      /^(preserve|preserve-breaks|break-spaces)$/.test(cs.whiteSpaceCollapse || '');
  };

  /** Biểu tượng dạng font ligature (vd. <span>content_copy</span>). */
  AIX.isIconFont = (el) => {
    if (el.childElementCount) return false;
    const t = el.textContent.trim();
    if (!t || t.length > 40 || !/^[a-z0-9_]+$/.test(t)) return false;
    return /icons|symbols/i.test(getComputedStyle(el).fontFamily || '');
  };

  /** Chuẩn hoá URL: gỡ redirect của Google, chỉ cho http(s)/mailto. */
  AIX.cleanUrl = (href) => {
    if (!href) return null;
    try {
      const u = new URL(href, location.href);
      if (/^(www\.)?google\.[a-z.]+$/.test(u.hostname) && u.pathname === '/url') {
        const t = u.searchParams.get('q') || u.searchParams.get('url');
        if (t) return AIX.cleanUrl(t);
      }
      if (!/^(https?|mailto):$/.test(u.protocol)) return null;
      return u.href;
    } catch {
      return null;
    }
  };

  /** Escape ký tự đặc biệt trong URL Markdown. */
  AIX.mdUrl = (u) => u.replace(/[()<> ]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

  /** Nguồn ảnh có thể xuất được (bỏ icon nhỏ, blob:). */
  AIX.imageSrc = (img, ctx) => {
    const src = img.currentSrc || img.src || '';
    const r = img.getBoundingClientRect();
    if (r.width && r.width < 28 && r.height < 28) return null; // favicon, icon
    if (/^https?:/i.test(src)) return src;
    if (/^data:image\//i.test(src) && ctx && ctx.keepDataImages && src.length < 2e6) return src;
    return null;
  };

  // ---------- Công thức toán ----------
  const MATH_SEL = '.katex-display, .katex, math, mjx-container, [data-math], [data-latex]';
  AIX.isMath = (el) => el.matches(MATH_SEL);
  AIX.getTex = (el) => {
    const attr = el.getAttribute('data-math') || el.getAttribute('data-latex') || el.getAttribute('data-tex');
    if (attr) return attr;
    const ann = el.querySelector('annotation[encoding="application/x-tex"]');
    if (ann) return ann.textContent;
    if (el.localName === 'math' && el.getAttribute('alttext')) return el.getAttribute('alttext');
    return null;
  };
  AIX.isDisplayMath = (el) =>
    el.matches('.katex-display, .math-display, .math-block, mjx-container[display="true"]') ||
    el.getAttribute('display') === 'block' ||
    (!el.matches('.katex, math') && el.hasAttribute('data-math') && AIX.isBlock(el));

  // ---------- Code block ----------
  /** Văn bản "của riêng" phần tử, bỏ qua nút bấm / svg / code. */
  AIX.ownText = (el) => {
    let s = '';
    const walk = (n) => {
      for (let c = n.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) s += c.nodeValue;
        else if (c.nodeType === 1 && !c.matches('button,svg,[role="button"],code,pre')) walk(c);
      }
    };
    walk(el);
    return s.replace(/\s+/g, ' ').trim();
  };

  const LANG_RE = /^[A-Za-z][\w+#.\-]{0,19}$/;
  const NOT_LANG_RE = /^(copy|copied|edit|run|code|sao|chép)$/i;

  /** Tìm phần tử nhãn ngôn ngữ (ChatGPT, Claude hiển thị "python"... phía trên code). */
  AIX.findCodeLabel = (pre) => {
    const cands = [...pre.querySelectorAll(':scope > div, :scope > div > div')].filter((d) => !d.querySelector('code, pre'));
    if (pre.previousElementSibling) cands.push(pre.previousElementSibling);
    const p = pre.parentElement;
    if (p && p.firstElementChild && p.firstElementChild !== pre && /^(div|span)$/.test(p.firstElementChild.localName)) {
      cands.push(p.firstElementChild);
    }
    for (const c of cands) {
      if (c.contains(pre)) continue;
      const t = AIX.ownText(c);
      if (LANG_RE.test(t) && !NOT_LANG_RE.test(t)) return { el: c, text: t };
    }
    return null;
  };
  AIX.guessCodeLang = (pre) => {
    const l = AIX.findCodeLabel(pre);
    return l ? l.text.toLowerCase() : '';
  };

  /** Các nhãn ngôn ngữ nằm ngoài <pre> — bỏ qua khi xuất để không bị lặp chữ "python". */
  AIX.codeLabelEls = (root) => {
    const out = [];
    if (!root || !root.querySelectorAll) return out;
    for (const pre of root.querySelectorAll('pre')) {
      const l = AIX.findCodeLabel(pre);
      if (l && !pre.contains(l.el)) out.push(l.el);
    }
    return out;
  };

  AIX.codeInfo = (pre, ctx) => {
    const code = pre.localName === 'code' ? pre : pre.querySelector('code');
    const cls = `${code ? code.className : ''} ${pre.className}`;
    const m = typeof cls === 'string' && cls.match(/(?:language|lang)-([\w+#.\-]+)/);
    let lang = m ? m[1] : '';
    if (!lang) lang = pre.getAttribute('data-language') || (code && code.getAttribute('data-language')) || '';
    if (!lang && ctx && ctx.adapter && ctx.adapter.codeLang) lang = ctx.adapter.codeLang(pre) || '';
    if (!lang) lang = AIX.guessCodeLang(pre);
    let text;
    const src = code || pre;
    if (src.querySelector('.cm-line')) {
      text = [...src.querySelectorAll('.cm-line')].map((l) => l.textContent).join('\n');
    } else {
      text = src.innerText || src.textContent || '';
    }
    text = text.replace(/ /g, ' ').replace(/\n+$/, '');
    lang = lang.toLowerCase().replace(/[^\w+#.\-]/g, '');
    if (lang === 'plaintext' || lang === 'text') lang = '';
    return { lang, text };
  };

  // ---------- Vùng (range) giữa hai mốc ----------
  /**
   * Xác định node nằm trong, ngoài, hay cắt ngang vùng {after, before}.
   * Dùng để tách một container thành nhiều lượt hội thoại.
   */
  AIX.rangeState = (node, range) => {
    if (!range) return 'in';
    const { after, before } = range;
    if (after && (node === after || after.contains(node))) return 'out';
    if (before && (node === before || before.contains(node))) return 'out';
    if ((after && node.contains(after)) || (before && node.contains(before))) return 'partial';
    if (after && !(after.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)) return 'out';
    if (before && !(before.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_PRECEDING)) return 'out';
    return 'in';
  };

  /** Chỉ giữ các phần tử ngoài cùng (không nằm trong phần tử khớp khác). */
  AIX.topLevel = (selector) =>
    [...document.querySelectorAll(selector)].filter((el) => !(el.parentElement && el.parentElement.closest(selector)));

  /**
   * Độ lệch tiêu đề để tiêu đề lớn nhất trong tin nhắn thành cấp `base`
   * (vì mỗi tin nhắn đã nằm dưới tiêu đề "## Bạn / ## ChatGPT").
   */
  AIX.headingOffsetFor = (root, base = 3) => {
    if (!root || !root.querySelectorAll) return 0;
    let min = 7;
    for (const h of root.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]')) {
      const lvl = /^h[1-6]$/i.test(h.tagName) ? +h.tagName[1] : +h.getAttribute('aria-level') || 3;
      if (lvl < min) min = lvl;
    }
    return min === 7 ? 0 : Math.max(0, base - min);
  };

  AIX.normText = (s) => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();

  // ---------- Tải hết tin nhắn cũ bằng cách cuộn lên ----------
  AIX.findScroller = (el) => {
    let n = el && el.parentElement;
    while (n && n !== document.body) {
      const cs = getComputedStyle(n);
      if (/(auto|scroll|overlay)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 10) return n;
      n = n.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  };

  AIX.loadAllByScrollingUp = async (getCount, anchorEl, { maxRounds = 60, wait = 800 } = {}) => {
    const sc = AIX.findScroller(anchorEl);
    const startBottom = sc.scrollHeight - sc.scrollTop;
    let stable = 0;
    let lastCount = getCount();
    let lastH = sc.scrollHeight;
    for (let i = 0; i < maxRounds && stable < 3; i++) {
      sc.scrollTop = 0;
      await AIX.sleep(wait);
      const c = getCount();
      const h = sc.scrollHeight;
      stable = c === lastCount && h === lastH ? stable + 1 : 0;
      lastCount = c;
      lastH = h;
    }
    sc.scrollTop = Math.max(0, sc.scrollHeight - startBottom);
  };
})();
