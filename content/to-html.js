/*
 * Chuyển DOM thật của trang sang HTML "sạch": chỉ giữ thẻ ngữ nghĩa,
 * bỏ toàn bộ class/style/thuộc tính của trang gốc. Kết quả an toàn để
 * nhúng vào file HTML xuất ra.
 */
(() => {
  'use strict';
  const AIX = globalThis.AIX;
  if (!AIX || AIX.toHTML) return;

  const SIMPLE = {
    p: 'p', strong: 'strong', b: 'strong', em: 'em', i: 'em', cite: 'em', u: 'u',
    s: 'del', del: 'del', strike: 'del', ins: 'ins', mark: 'mark', sup: 'sup', sub: 'sub',
    kbd: 'kbd', samp: 'code', small: 'small', abbr: 'abbr', q: 'q',
    blockquote: 'blockquote', ul: 'ul', li: 'li', dl: 'dl', dt: 'dt', dd: 'dd',
    figure: 'figure', figcaption: 'figcaption', details: 'details', summary: 'summary'
  };
  const BLOCKISH = 'div,p,ul,ol,pre,table,blockquote,h1,h2,h3,h4,h5,h6,hr,figure,details,dl';
  const MATH_ATTR_BAD = /^(on|href|src|style|xlink|xmlns:xlink|class|id)/i;

  function kids(node, ctx, out) {
    for (let c = node.firstChild; c; c = c.nextSibling) convert(c, ctx, out);
  }

  function convert(node, ctx, out) {
    const d = ctx.doc;
    if (node.nodeType === 3) {
      if (ctx.range && AIX.rangeState(node, ctx.range) === 'out') return;
      const t = node.nodeValue;
      if (!t) return;
      if (t.trim() && t.includes('\n') && AIX.isPreWhitespace(node.parentElement)) {
        const s = d.createElement('span');
        s.className = 'pw';
        s.textContent = t;
        out.appendChild(s);
      } else {
        out.appendChild(d.createTextNode(t));
      }
      return;
    }
    if (node.nodeType === 11) return kids(node, ctx, out);
    if (node.nodeType !== 1) return;
    const el = node;
    if (ctx.range) {
      const st = AIX.rangeState(el, ctx.range);
      if (st === 'out') return;
      if (st === 'in') ctx = { ...ctx, range: null };
    }
    if (ctx.skipEls && ctx.skipEls.has(el)) return;
    if (AIX.isMath(el) && AIX.isVisible(el)) return void out.appendChild(mathHtml(el, ctx));
    if (el.matches(ctx.skip) || !AIX.isVisible(el) || AIX.isIconFont(el)) return;

    const tag = el.localName;
    let hLevel = 0;
    if (/^h[1-6]$/.test(tag)) hLevel = +tag[1];
    else if (el.getAttribute('role') === 'heading') hLevel = +el.getAttribute('aria-level') || 3;
    if (hLevel) {
      const h = d.createElement('h' + Math.min(6, hLevel + (ctx.headingOffset || 0)));
      kids(el, ctx, h);
      if (h.textContent.trim()) out.appendChild(h);
      return;
    }

    switch (tag) {
      case 'br': out.appendChild(d.createElement('br')); return;
      case 'hr': out.appendChild(d.createElement('hr')); return;
      case 'pre': {
        const { lang, text } = AIX.codeInfo(el, ctx);
        const pre = d.createElement('pre');
        const code = d.createElement('code');
        if (lang) {
          code.className = 'language-' + lang;
          pre.setAttribute('data-lang', lang);
        }
        code.textContent = text;
        pre.appendChild(code);
        out.appendChild(pre);
        return;
      }
      case 'code': {
        if (!el.textContent.trim()) return;
        const c = d.createElement('code');
        c.textContent = el.textContent;
        out.appendChild(c);
        return;
      }
      case 'a': {
        const href = AIX.cleanUrl(el.getAttribute('href'));
        if (!href) return kids(el, ctx, out);
        const a = d.createElement('a');
        a.setAttribute('href', href);
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
        kids(el, ctx, a);
        if (a.textContent.trim() || a.querySelector('img')) out.appendChild(a);
        return;
      }
      case 'img': {
        const src = AIX.imageSrc(el, ctx);
        if (!src) return;
        const i = d.createElement('img');
        i.setAttribute('src', src);
        i.setAttribute('alt', el.getAttribute('alt') || '');
        i.setAttribute('loading', 'lazy');
        out.appendChild(i);
        return;
      }
      case 'ol': {
        const o = d.createElement('ol');
        const st = el.getAttribute('start');
        if (st && /^\d+$/.test(st)) o.setAttribute('start', st);
        kids(el, ctx, o);
        out.appendChild(o);
        return;
      }
      case 'table': return tableHtml(el, ctx, out);
    }

    const mapped = SIMPLE[tag];
    if (mapped) {
      const e = d.createElement(mapped);
      if (tag === 'details' && el.open) e.setAttribute('open', '');
      kids(el, ctx, e);
      out.appendChild(e);
      return;
    }
    if (AIX.isBlock(el)) {
      const div = d.createElement('div');
      kids(el, ctx, div);
      out.appendChild(div);
    } else {
      kids(el, ctx, out);
    }
  }

  function tableHtml(el, ctx, out) {
    const d = ctx.doc;
    const t = d.createElement('table');
    const thead = d.createElement('thead');
    const tbody = d.createElement('tbody');
    const hasThead = !!el.tHead;
    [...el.rows].forEach((row, idx) => {
      if (!AIX.isVisible(row)) return;
      const tr = d.createElement('tr');
      for (const cell of row.cells) {
        const c = d.createElement(cell.localName === 'th' ? 'th' : 'td');
        for (const a of ['colspan', 'rowspan']) {
          const v = cell.getAttribute(a);
          if (v && /^\d+$/.test(v)) c.setAttribute(a, v);
        }
        kids(cell, ctx, c);
        tr.appendChild(c);
      }
      const inHead = row.parentElement.localName === 'thead' ||
        (!hasThead && idx === 0 && [...row.cells].every((c) => c.localName === 'th'));
      (inHead ? thead : tbody).appendChild(tr);
    });
    if (thead.rows.length) t.appendChild(thead);
    t.appendChild(tbody);
    const wrapEl = d.createElement('div');
    wrapEl.className = 'table-wrap';
    wrapEl.appendChild(t);
    out.appendChild(wrapEl);
  }

  function scrubMath(node) {
    const all = [node, ...node.querySelectorAll('*')];
    for (const e of all) for (const a of [...e.attributes]) if (MATH_ATTR_BAD.test(a.name)) e.removeAttribute(a.name);
  }

  function mathHtml(el, ctx) {
    const d = ctx.doc;
    const tex = AIX.getTex(el);
    const display = AIX.isDisplayMath(el);
    const m = el.localName === 'math' ? el : el.querySelector('math');
    const w = d.createElement(display ? 'div' : 'span');
    w.className = display ? 'math math-display' : 'math';
    if (tex) w.setAttribute('data-tex', tex);
    if (m) {
      const node = d.importNode(m, true);
      scrubMath(node);
      if (display) node.setAttribute('display', 'block');
      w.appendChild(node);
    } else if (tex) {
      const c = d.createElement('code');
      c.className = 'tex';
      c.textContent = display ? `$$${tex}$$` : `$${tex}$`;
      w.appendChild(c);
    } else {
      w.textContent = el.textContent;
    }
    return w;
  }

  /** Dọn dẹp: bỏ phần tử rỗng, gỡ các lớp div lồng nhau, div chỉ chứa inline → p. */
  function cleanup(root) {
    const els = [...root.querySelectorAll('div, p, span, strong, em, del, li, ul, ol, blockquote, a')].reverse();
    for (const el of els) {
      if (!el.parentNode) continue;
      const empty = !el.textContent.trim() && !el.querySelector('img, hr, br, math, pre, table');
      if (empty && !(el.localName === 'span' && el.className === 'pw')) {
        el.remove();
        continue;
      }
      if (el.localName !== 'div' || el.className) continue;
      const onlyChild = el.children.length === 1 &&
        [...el.childNodes].every((n) => n.nodeType === 1 || !n.textContent.trim());
      if (onlyChild) {
        el.replaceWith(el.firstElementChild);
      } else if (!el.querySelector(BLOCKISH)) {
        const p = el.ownerDocument.createElement('p');
        while (el.firstChild) p.appendChild(el.firstChild);
        el.replaceWith(p);
      }
    }
    // Gỡ <p> lồng trong <p> (do div→p) — giữ phần tử con
    for (const p of [...root.querySelectorAll('p p')]) {
      p.replaceWith(...p.childNodes);
    }
  }

  AIX.toHTML = (root, opts = {}) => {
    const doc = document.implementation.createHTMLDocument('');
    const ctx = {
      doc,
      skip: AIX.SKIP_SELECTOR + (opts.skip ? ',' + opts.skip : ''),
      skipEls: new Set([...(opts.skipEls || []), ...AIX.codeLabelEls(root)]),
      range: opts.range || null,
      headingOffset: opts.headingOffset || 0,
      adapter: opts.adapter,
      keepDataImages: !!opts.keepDataImages
    };
    const out = doc.createElement('div');
    convert(root, ctx, out);
    cleanup(out);
    return out.innerHTML.trim();
  };
})();
