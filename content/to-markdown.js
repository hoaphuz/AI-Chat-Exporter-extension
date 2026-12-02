/*
 * Chuyển DOM thật của trang (đang hiển thị) sang Markdown (GFM).
 * Làm việc trên DOM sống để dùng được CSS thật: phần tử nào ẩn, nào là khối.
 */
(() => {
  'use strict';
  const AIX = globalThis.AIX;
  if (!AIX || AIX.toMarkdown) return;
  const HB = AIX.HB;
  const PH = AIX.PH;

  const escapeText = (s) =>
    s
      .replace(/\\/g, '\\\\')
      .replace(/([*`<])/g, '\\$1')
      .replace(/_/g, (m, off, str) => (/\w/.test(str[off - 1] || '') && /\w/.test(str[off + 1] || '') ? '_' : '\\_'));
  AIX.escapeMd = escapeText;

  const block = (s) => {
    s = s.trim();
    return s ? `\n\n${s}\n\n` : '';
  };
  const tidyInner = (s) => s.replace(/[ \t]+(?=\n)/g, '').replace(/\n{3,}/g, '\n\n').trim();
  const wrap = (inner, mark) => {
    const m = inner.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!m[2].trim() || m[2].includes('\n\n')) return inner;
    return m[1] + mark + m[2] + mark + m[3];
  };
  const protect = (ctx, text) => `\n\n${PH}${ctx.store.push(text) - 1}${PH}\n\n`;

  function children(node, ctx) {
    let out = '';
    for (let c = node.firstChild; c; c = c.nextSibling) out += convert(c, ctx);
    return out;
  }

  function textNode(node, ctx) {
    if (ctx.range && AIX.rangeState(node, ctx.range) === 'out') return '';
    const raw = node.nodeValue;
    if (!raw) return '';
    if (!raw.trim()) return ' ';
    if (AIX.isPreWhitespace(node.parentElement)) return escapeText(raw).replace(/\r?\n/g, HB);
    return escapeText(raw.replace(/\s+/g, ' '));
  }

  function convert(node, ctx) {
    if (node.nodeType === 3) return textNode(node, ctx);
    if (node.nodeType === 11) return children(node, ctx);
    if (node.nodeType !== 1) return '';
    const el = node;
    if (ctx.range) {
      const st = AIX.rangeState(el, ctx.range);
      if (st === 'out') return '';
      if (st === 'in') ctx = { ...ctx, range: null };
    }
    if (ctx.skipEls && ctx.skipEls.has(el)) return '';
    if (AIX.isMath(el) && AIX.isVisible(el)) return mathMd(el, ctx);
    if (el.matches(ctx.skip) || !AIX.isVisible(el) || AIX.isIconFont(el)) return '';

    const tag = el.localName;
    if (/^h[1-6]$/.test(tag)) return heading(el, ctx, +tag[1]);
    if (el.getAttribute('role') === 'heading') return heading(el, ctx, +el.getAttribute('aria-level') || 3);

    switch (tag) {
      case 'br': return HB;
      case 'hr': return '\n\n---\n\n';
      case 'p': return block(children(el, ctx));
      case 'strong': case 'b': return wrap(children(el, ctx), '**');
      case 'em': case 'i': case 'cite': return wrap(children(el, ctx), '*');
      case 'del': case 's': case 'strike': return wrap(children(el, ctx), '~~');
      case 'code': case 'kbd': case 'samp': return inlineCode(el);
      case 'sup': case 'sub': {
        const t = children(el, ctx).trim();
        return t ? `<${tag}>${t}</${tag}>` : '';
      }
      case 'a': return link(el, ctx);
      case 'img': return image(el, ctx);
      case 'pre': return codeBlock(el, ctx);
      case 'ul': return list(el, ctx, false);
      case 'ol': return list(el, ctx, true);
      case 'blockquote': return quote(el, ctx);
      case 'table': return table(el, ctx);
      case 'details': return details(el, ctx);
      default: {
        const inner = children(el, ctx);
        return AIX.isBlock(el) ? block(inner) : inner;
      }
    }
  }

  function heading(el, ctx, n) {
    const lvl = Math.min(6, n + (ctx.headingOffset || 0));
    let t = children(el, ctx).replace(new RegExp(HB, 'g'), ' ').replace(/\s+/g, ' ').trim();
    t = t.replace(/^\*\*(.+)\*\*$/, '$1');
    return t ? `\n\n${'#'.repeat(lvl)} ${t}\n\n` : '';
  }

  function inlineCode(el) {
    const t = el.textContent.replace(/\n/g, ' ');
    if (!t.trim()) return '';
    const runs = t.match(/`+/g);
    const f = '`'.repeat(runs ? Math.max(...runs.map((r) => r.length)) + 1 : 1);
    const pad = /^`|`$/.test(t) ? ' ' : '';
    return f + pad + t + pad + f;
  }

  function link(el, ctx) {
    const href = AIX.cleanUrl(el.getAttribute('href'));
    const inner = children(el, ctx).replace(new RegExp(`[\\n${HB}]+`, 'g'), ' ').replace(/\s+/g, ' ').trim();
    if (!href) return inner;
    if (!inner) return '';
    if (inner === href || inner === href.replace(/^https?:\/\//, '')) return `<${href}>`;
    return `[${inner}](${AIX.mdUrl(href)})`;
  }

  function image(el, ctx) {
    const src = AIX.imageSrc(el, ctx);
    if (!src) return '';
    const alt = (el.getAttribute('alt') || '').replace(/[[\]\n]/g, ' ').trim();
    return `![${alt}](${AIX.mdUrl(src)})`;
  }

  function codeBlock(el, ctx) {
    const { lang, text } = AIX.codeInfo(el, ctx);
    const runs = text.match(/`{3,}/g);
    const f = '`'.repeat(runs ? Math.max(...runs.map((r) => r.length)) + 1 : 3);
    return protect(ctx, `${f}${lang}\n${text}\n${f}`);
  }

  function mathMd(el, ctx) {
    const tex = AIX.getTex(el);
    if (!tex) return escapeText(el.textContent.replace(/\s+/g, ' '));
    if (AIX.isDisplayMath(el)) return protect(ctx, `$$\n${tex.trim()}\n$$`);
    return `$${tex.trim()}$`;
  }

  function list(el, ctx, ordered) {
    let i = ordered ? parseInt(el.getAttribute('start'), 10) || 1 : 0;
    const items = [];
    for (const li of el.children) {
      if (li.localName !== 'li') {
        const s = tidyInner(convert(li, ctx));
        if (s) items.push(s);
        continue;
      }
      let liCtx = ctx;
      if (ctx.range) {
        const st = AIX.rangeState(li, ctx.range);
        if (st === 'out') continue;
        if (st === 'in') liCtx = { ...ctx, range: null };
      }
      if (!AIX.isVisible(li)) continue;
      const marker = ordered ? `${i++}. ` : '- ';
      let body = tidyInner(children(li, liCtx));
      const cb = li.querySelector(':scope > input[type="checkbox"], :scope > p > input[type="checkbox"]');
      if (cb) body = (cb.checked ? '[x] ' : '[ ] ') + body;
      body = body.replace(/\n\n(?=\s*(?:[-*+]|\d+\.) )/g, '\n');
      const indent = ' '.repeat(marker.length);
      body = body.split('\n').map((l, j) => (j === 0 || !l ? l : indent + l)).join('\n');
      items.push(marker + body);
    }
    return items.length ? `\n\n${items.join('\n')}\n\n` : '';
  }

  function quote(el, ctx) {
    const inner = tidyInner(children(el, ctx));
    if (!inner) return '';
    return '\n\n' + inner.split('\n').map((l) => (l ? '> ' + l : '>')).join('\n') + '\n\n';
  }

  function table(el, ctx) {
    const rows = [...el.rows].filter((r) => AIX.isVisible(r));
    if (!rows.length) return '';
    const cell = (c) =>
      tidyInner(children(c, ctx))
        .replace(new RegExp(`${PH}(\\d+)${PH}`, 'g'), (m, i) => '`' + ctx.store[+i].split('\n').slice(1, -1).join(' ') + '`')
        .replace(new RegExp(HB, 'g'), '<br>')
        .replace(/\n+/g, '<br>')
        .replace(/\|/g, '\\|');
    const grid = rows.map((r) => [...r.cells].map(cell));
    const width = Math.max(...grid.map((r) => r.length));
    grid.forEach((r) => { while (r.length < width) r.push(''); });
    const line = (r) => `| ${r.join(' | ')} |`;
    const [head, ...body] = grid;
    return `\n\n${[line(head), line(head.map(() => '---')), ...body.map(line)].join('\n')}\n\n`;
  }

  function details(el, ctx) {
    const sum = el.querySelector(':scope > summary');
    const head = sum ? children(sum, ctx).trim() : '';
    let body = '';
    for (const c of el.childNodes) if (c !== sum) body += convert(c, ctx);
    return block((head ? `**${head}**\n\n` : '') + body);
  }

  /**
   * @param {Node} root
   * @param {{skip?:string, skipEls?:Element[], range?:{after?:Element,before?:Element},
   *          headingOffset?:number, adapter?:object, keepDataImages?:boolean}} opts
   */
  AIX.toMarkdown = (root, opts = {}) => {
    const ctx = {
      skip: AIX.SKIP_SELECTOR + (opts.skip ? ',' + opts.skip : ''),
      skipEls: new Set([...(opts.skipEls || []), ...AIX.codeLabelEls(root)]),
      range: opts.range || null,
      headingOffset: opts.headingOffset || 0,
      adapter: opts.adapter,
      keepDataImages: !!opts.keepDataImages,
      store: []
    };
    let out = convert(root, ctx);
    out = out
      .replace(/[ \t]+$/gm, '')
      .replace(/^ (?=\S)/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    out = out
      .replace(new RegExp(`${HB}{2,}`, 'g'), '\n\n')
      .replace(new RegExp(`(^|\\n)${HB}+`, 'g'), '$1')
      .replace(new RegExp(`${HB}+(?=\\n|$)`, 'g'), '')
      .replace(new RegExp(HB, 'g'), '  \n');
    out = out.replace(new RegExp(`^(.*?)${PH}(\\d+)${PH}.*$`, 'gm'), (m, prefix, i) => {
      const cont = prefix.replace(/[^>\s]/g, ' ');
      return ctx.store[+i].split('\n').map((l, j) => ((j ? cont : prefix) + l).replace(/[ \t]+$/, '')).join('\n');
    });
    return out;
  };
})();
