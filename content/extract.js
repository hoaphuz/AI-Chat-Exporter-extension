/*
 * Điểm vào: popup gọi AIX.detect(), AIX.extract(opts), AIX.debugSnapshot()
 * qua scripting.executeScript. Kết quả trả về là dữ liệu thuần (JSON).
 */
(() => {
  'use strict';
  const AIX = globalThis.AIX;
  if (!AIX || AIX.extract) return;

  const pickAdapter = () => AIX.adapters.find((a) => a.match(location)) || AIX.genericAdapter;
  const hasSelection = () => {
    const s = getSelection();
    return !!(s && s.rangeCount && !s.isCollapsed && s.toString().trim());
  };
  const escHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function plainMessage(text) {
    const t = text.replace(/\r\n?/g, '\n').trim();
    return {
      markdown: t.split('\n').map((l) => AIX.escapeMd(l)).join('  \n').replace(/ {2}\n {2}\n/g, '\n\n'),
      html: t.split(/\n{2,}/).map((p) => `<p class="pw">${escHtml(p)}</p>`).join('')
    };
  }

  function selectionHost() {
    const sel = getSelection();
    const host = document.createElement('div');
    host.setAttribute('data-aix-selection', '');
    host.style.cssText = 'position:fixed;left:-100000px;top:0;width:900px;';
    for (let i = 0; i < sel.rangeCount; i++) host.appendChild(sel.getRangeAt(i).cloneContents());
    document.body.appendChild(host);
    return host;
  }

  AIX.detect = () => {
    const a = pickAdapter();
    let count = 0;
    try { count = a.count ? a.count() : 0; } catch { /* bỏ qua */ }
    return {
      id: a.id,
      name: a.name(),
      title: (a.title && a.title()) || document.title,
      url: location.href,
      count,
      hasSelection: hasSelection()
    };
  };

  AIX.extract = async (opts = {}) => {
    opts = opts || {};
    const a = pickAdapter();
    const warnings = [];
    let raw;
    let host = null;
    if (opts.selectionOnly) {
      if (!hasSelection()) throw new Error('Bạn chưa bôi đen nội dung nào trên trang.');
      host = selectionHost();
      raw = { messages: [{ role: 'assistant', node: host }] };
    } else {
      if (opts.loadAll && a.loadAll) await a.loadAll();
      raw = await a.extract(opts);
    }

    const messages = [];
    try {
      for (const m of raw.messages) {
        let out;
        if (m.text != null) {
          out = plainMessage(m.text);
        } else {
          const o = {
            adapter: a,
            skip: host ? '' : a.skip,
            range: m.range,
            skipEls: m.skipEls,
            headingOffset: AIX.headingOffsetFor(m.node, 3),
            keepDataImages: opts.keepDataImages
          };
          out = { markdown: AIX.toMarkdown(m.node, o), html: AIX.toHTML(m.node, o) };
        }
        if (!out.markdown.trim() && !/<(img|math)\b/.test(out.html)) continue;
        const prev = messages[messages.length - 1];
        // ChatGPT/Claude đôi khi tách một câu trả lời thành nhiều khối → gộp lại
        if (prev && prev.role === 'assistant' && m.role === 'assistant') {
          prev.markdown += '\n\n' + out.markdown;
          prev.html += out.html;
          continue;
        }
        messages.push({ role: m.role, markdown: out.markdown, html: out.html });
      }
    } finally {
      if (host) host.remove();
    }

    let title = (a.title && a.title()) || '';
    if (!title) {
      const firstUser = messages.find((m) => m.role === 'user');
      title = firstUser ? firstUser.markdown.replace(/[\\*_`#>]/g, '').split('\n')[0].slice(0, 80) : document.title;
    }

    return {
      version: 1,
      source: { id: host ? 'selection' : a.id, name: a.name() },
      title: title.trim() || 'Hội thoại',
      url: location.href,
      exportedAt: new Date().toISOString(),
      model: raw.model || '',
      messages,
      sources: raw.sources || [],
      warnings: warnings.concat(raw.warnings || [])
    };
  };

  /**
   * Ảnh chụp DOM (đã bỏ script/style) kèm vị trí và màu nền của phần tử,
   * dùng để chỉnh selector khi trang đổi giao diện.
   */
  AIX.debugSnapshot = () => {
    const a = pickAdapter();
    const root = (a.root && a.root()) || document.body;
    const clone = root.cloneNode(true);
    const live = root.querySelectorAll('*');
    const cl = clone.querySelectorAll('*');
    for (let i = 0; i < live.length && i < cl.length; i++) {
      const r = live[i].getBoundingClientRect();
      if (!r.width && !r.height) continue;
      cl[i].setAttribute('data-aix-rect', `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`);
      const cs = getComputedStyle(live[i]);
      if (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)') cl[i].setAttribute('data-aix-bg', cs.backgroundColor);
      if (cs.display !== 'block' && cs.display !== 'inline') cl[i].setAttribute('data-aix-display', cs.display);
    }
    clone.querySelectorAll('script, style, noscript, iframe, link, meta').forEach((n) => n.remove());
    clone.querySelectorAll('svg').forEach((s) => s.replaceChildren());
    clone.querySelectorAll('img').forEach((i) => {
      if ((i.getAttribute('src') || '').startsWith('data:')) i.setAttribute('src', 'data:,');
    });
    const header = `<!doctype html><meta charset="utf-8">\n<!-- AI Chat Exporter debug | adapter: ${a.id} | url: ${location.href.replace(/--/g, '')} | ${new Date().toISOString()} -->\n`;
    return header + clone.outerHTML;
  };
})();
