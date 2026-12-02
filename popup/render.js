/*
 * Dựng file xuất (Markdown / HTML / JSON) từ dữ liệu hội thoại.
 * Chạy trong popup của tiện ích. Không phụ thuộc thư viện ngoài.
 */
(() => {
  'use strict';

  const LABELS = {
    vi: {
      you: 'Bạn', exportedFrom: 'Xuất từ', sources: 'Nguồn tham khảo', toc: 'Câu hỏi',
      messages: 'tin nhắn', model: 'Mô hình', original: 'Trang gốc', copy: 'Sao chép',
      copied: 'Đã chép ✓', theme: 'Đổi sáng/tối', themeShort: 'Sáng / Tối', print: 'In / PDF', top: 'Lên đầu', locale: 'vi-VN'
    },
    en: {
      you: 'You', exportedFrom: 'Exported from', sources: 'Sources', toc: 'Questions',
      messages: 'messages', model: 'Model', original: 'Original page', copy: 'Copy',
      copied: 'Copied ✓', theme: 'Toggle theme', themeShort: 'Light / Dark', print: 'Print / PDF', top: 'Top', locale: 'en-US'
    }
  };

  const BRAND = {
    chatgpt: { color: '#10a37f', mark: 'G' },
    claude: { color: '#d97757', mark: 'C' },
    'google-ai-mode': { color: '#4285f4', mark: 'G' },
    selection: { color: '#7c3aed', mark: '✦' },
    generic: { color: '#6b7280', mark: '✦' }
  };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const yaml = (s) => JSON.stringify(String(s == null ? '' : s));
  const mdUrl = (u) => u.replace(/[()<> ]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  const L = (o) => LABELS[(o && o.lang) || 'vi'] || LABELS.vi;
  const fmtDate = (iso, lab) => {
    try {
      return new Date(iso).toLocaleString(lab.locale, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return iso;
    }
  };
  const textOf = (html) => {
    const d = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    return (d.body.textContent || '').replace(/\s+/g, ' ').trim();
  };
  const roleName = (m, conv, lab) => (m.role === 'user' ? lab.you : conv.source.name);

  function filename(conv) {
    const d = new Date(conv.exportedAt);
    const pad = (n) => String(n).padStart(2, '0');
    const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const title = String(conv.title || 'hoi-thoai')
      .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80)
      .replace(/^[.\s~]+|[.\s]+$/g, '');
    const src = String(conv.source.name || '').replace(/[^\w-]+/g, '-');
    return `${title || 'hoi-thoai'} - ${src} - ${date}`;
  }

  // ---------------- Markdown ----------------
  function markdown(conv, o = {}) {
    const lab = L(o);
    const out = [];
    if (o.frontMatter !== false) {
      out.push([
        '---',
        `title: ${yaml(conv.title)}`,
        `source: ${yaml(conv.source.name)}`,
        `url: ${yaml(conv.url)}`,
        conv.model ? `model: ${yaml(conv.model)}` : null,
        `exported_at: ${yaml(conv.exportedAt)}`,
        `messages: ${conv.messages.length}`,
        '---'
      ].filter(Boolean).join('\n'));
    }
    out.push(`# ${String(conv.title).replace(/\s+/g, ' ')}`);
    const meta = [`${lab.exportedFrom} **${conv.source.name}**`, `[${lab.original}](${mdUrl(conv.url)})`, fmtDate(conv.exportedAt, lab)];
    if (conv.model) meta.push(`${lab.model}: \`${conv.model}\``);
    out.push('> ' + meta.join(' · '));

    conv.messages.forEach((m, i) => {
      if (m.role === 'user' && i > 0) out.push('---');
      out.push(`## ${m.role === 'user' ? '🧑' : '🤖'} ${roleName(m, conv, lab)}`);
      out.push(m.markdown);
    });

    if (o.includeSources !== false && conv.sources && conv.sources.length) {
      out.push('---');
      out.push(`## 🔗 ${lab.sources}`);
      out.push(conv.sources.map((s, i) => `${i + 1}. [${s.title.replace(/[[\]]/g, '')}](${mdUrl(s.url)})${s.site ? ` — ${s.site}` : ''}`).join('\n'));
    }
    return out.join('\n\n') + '\n';
  }

  // ---------------- JSON ----------------
  function json(conv) {
    return JSON.stringify(conv, null, 2);
  }

  // ---------------- HTML ----------------
  const LIGHT = `
    --bg:#f6f7f9; --card:#ffffff; --text:#1f2328; --muted:#5f6b7a; --border:#e3e6eb;
    --user-bg:#eef3ff; --user-border:#d6e2ff; --code-bg:#0f172a; --code-text:#e2e8f0;
    --inline-code:#eef0f3; --link:#0b63ce; --quote:#d0d7de; --row:#f8fafc; --shadow:0 1px 2px rgba(16,24,40,.05),0 1px 3px rgba(16,24,40,.06);`;
  const DARK = `
    --bg:#0d1117; --card:#151b23; --text:#e6edf3; --muted:#8d98a5; --border:#2a313c;
    --user-bg:#1a2333; --user-border:#27354d; --code-bg:#0a0e14; --code-text:#e2e8f0;
    --inline-code:#262d38; --link:#6cb6ff; --quote:#3d444d; --row:#1a2029; --shadow:none;`;

  const CSS = (accent) => `
:root{${LIGHT} --accent:${accent}; color-scheme:light}
:root[data-theme="dark"]{${DARK} color-scheme:dark}
@media (prefers-color-scheme:dark){:root[data-theme="auto"]{${DARK} color-scheme:dark}}
*{box-sizing:border-box}
html{scroll-behavior:smooth;scroll-padding-top:16px}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.7 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
a{color:var(--link);text-decoration:none}a:hover{text-decoration:underline}
.layout{display:grid;grid-template-columns:minmax(0,1fr);max-width:1180px;margin:0 auto;padding:32px 20px 80px;gap:32px}
@media (min-width:1100px){.layout{grid-template-columns:260px minmax(0,1fr)}}
aside.toc{display:none}
@media (min-width:1100px){aside.toc{display:block;position:sticky;top:24px;align-self:start;max-height:calc(100vh - 48px);overflow:auto;font-size:13.5px}}
.toc h2{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:4px 0 10px}
.toc ol{list-style:none;margin:0;padding:0;counter-reset:q}
.toc li{counter-increment:q}
.toc a{display:flex;gap:8px;padding:6px 10px;border-radius:8px;color:var(--text);line-height:1.45}
.toc a::before{content:counter(q);color:var(--muted);font-variant-numeric:tabular-nums;min-width:1.4em}
.toc a:hover{background:var(--card);text-decoration:none;box-shadow:var(--shadow)}
main{min-width:0;max-width:860px;width:100%;justify-self:center}
header.doc{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:24px 28px;margin-bottom:28px;box-shadow:var(--shadow);position:relative;overflow:hidden}
header.doc::before{content:"";position:absolute;inset:0 0 auto 0;height:4px;background:var(--accent)}
header.doc h1{margin:0 0 10px;padding-right:130px;font-size:26px;line-height:1.3;letter-spacing:-.01em}
.meta{display:flex;flex-wrap:wrap;gap:8px;font-size:13px;color:var(--muted)}
.chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--border);border-radius:999px;padding:3px 10px;background:var(--bg)}
.chip .dot{width:8px;height:8px;border-radius:50%;background:var(--accent)}
.tools{position:absolute;top:18px;right:18px;display:flex;gap:6px}
.tools button{font:inherit;font-size:12px;border:1px solid var(--border);background:var(--bg);color:var(--muted);border-radius:8px;padding:4px 10px;cursor:pointer}
.tools button:hover{color:var(--text)}
.msg{display:flex;gap:14px;margin:0 0 22px}
.avatar{flex:0 0 34px;height:34px;border-radius:10px;display:grid;place-items:center;font-weight:700;font-size:14px;color:#fff;background:var(--accent);margin-top:2px}
.msg.user .avatar{background:#64748b}
.body{min-width:0;flex:1}
.who{font-size:13px;font-weight:600;color:var(--muted);margin:4px 0 6px;display:flex;align-items:center;gap:8px}
.who a{opacity:0;font-weight:400}.msg:hover .who a{opacity:.7}
.msg.user .content{background:var(--user-bg);border:1px solid var(--user-border);border-radius:4px 14px 14px 14px;padding:12px 16px}
.msg.assistant .content{background:var(--card);border:1px solid var(--border);border-radius:4px 14px 14px 14px;padding:18px 22px;box-shadow:var(--shadow)}
.content>:first-child,.content :is(h1,h2,h3,h4,h5,h6,p):first-child{margin-top:0}.content>:last-child{margin-bottom:0}
.content p{margin:0 0 .85em}
.content h1,.content h2,.content h3,.content h4,.content h5,.content h6{line-height:1.35;margin:1.4em 0 .5em}
.content h3{font-size:1.2em}.content h4{font-size:1.07em}.content h5,.content h6{font-size:1em}
.content ul,.content ol{padding-left:1.5em;margin:0 0 .9em}
.content li{margin:.25em 0}.content li>p{margin:.2em 0}
.content li::marker{color:var(--muted)}
.content blockquote{margin:0 0 1em;padding:.2em 1em;border-left:4px solid var(--quote);color:var(--muted)}
.content hr{border:0;border-top:1px solid var(--border);margin:1.5em 0}
.content img{max-width:100%;height:auto;border-radius:10px;border:1px solid var(--border)}
.content code{font:.88em/1.5 ui-monospace,SFMono-Regular,"JetBrains Mono",Menlo,Consolas,monospace;background:var(--inline-code);padding:.15em .4em;border-radius:6px}
.content pre{position:relative;background:var(--code-bg);color:var(--code-text);border-radius:12px;padding:38px 16px 14px;overflow:auto;margin:0 0 1em;font-size:14px}
.content pre code{background:none;padding:0;font-size:inherit;color:inherit;white-space:pre}
.content pre::before{content:attr(data-lang);position:absolute;top:9px;left:16px;font:600 11px/1 system-ui,sans-serif;text-transform:uppercase;letter-spacing:.06em;color:#94a3b8}
.content pre .copy{position:absolute;top:6px;right:8px;font:12px system-ui,sans-serif;background:rgba(255,255,255,.08);color:#cbd5e1;border:1px solid rgba(255,255,255,.12);border-radius:6px;padding:3px 9px;cursor:pointer}
.content pre .copy:hover{background:rgba(255,255,255,.16)}
.table-wrap{overflow-x:auto;margin:0 0 1em;border:1px solid var(--border);border-radius:10px}
.content table{border-collapse:collapse;width:100%;font-size:.94em}
.content th,.content td{padding:8px 12px;border-bottom:1px solid var(--border);text-align:left;vertical-align:top}
.content th{background:var(--row);font-weight:600}
.content tbody tr:nth-child(even) td{background:var(--row)}
.content tr:last-child td{border-bottom:0}
.math-display{overflow-x:auto;margin:.6em 0 1em;text-align:center}
.math-display math{font-size:1.1em}
.pw{white-space:pre-wrap}
.content details{border:1px solid var(--border);border-radius:10px;padding:8px 14px;margin:0 0 1em}
.content summary{cursor:pointer;font-weight:600}
section.sources{margin-top:36px;background:var(--card);border:1px solid var(--border);border-radius:16px;padding:20px 24px;box-shadow:var(--shadow)}
section.sources h2{font-size:17px;margin:0 0 12px}
section.sources ol{margin:0;padding-left:1.4em;font-size:14.5px}
section.sources li{margin:.35em 0}
section.sources .site{color:var(--muted);font-size:12.5px;margin-left:6px}
footer.doc{text-align:center;color:var(--muted);font-size:12.5px;margin-top:40px}
@media print{
  :root,:root[data-theme]{${LIGHT}}
  body{background:#fff;font-size:12pt}
  .layout{display:block;padding:0}aside.toc,.tools,.copy,.who a{display:none!important}
  header.doc,.msg.assistant .content,section.sources{box-shadow:none}
  .msg{break-inside:auto}.content pre,.content table,.content img{break-inside:avoid}
  .content pre{white-space:pre-wrap}.content pre code{white-space:pre-wrap}
  a{color:inherit;text-decoration:underline}
}`;

  const SCRIPT = (lab) => `
(function(){
  var root=document.documentElement;
  function copyText(t){
    if(navigator.clipboard&&navigator.clipboard.writeText){return navigator.clipboard.writeText(t)}
    var ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();
    try{document.execCommand('copy')}finally{ta.remove()}return Promise.resolve();
  }
  document.querySelectorAll('.content pre').forEach(function(pre){
    var b=document.createElement('button');b.className='copy';b.type='button';b.textContent=${JSON.stringify(lab.copy)};
    b.addEventListener('click',function(){
      var c=pre.querySelector('code');
      copyText((c||pre).innerText).then(function(){b.textContent=${JSON.stringify(lab.copied)};setTimeout(function(){b.textContent=${JSON.stringify(lab.copy)}},1500)});
    });
    pre.appendChild(b);
  });
  var t=document.getElementById('toggle-theme');
  if(t)t.addEventListener('click',function(){
    var cur=root.getAttribute('data-theme');
    var dark=cur==='dark'||(cur==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);
    root.setAttribute('data-theme',dark?'light':'dark');
  });
  var p=document.getElementById('print');if(p)p.addEventListener('click',function(){window.print()});
})();`;

  function html(conv, o = {}) {
    const lab = L(o);
    const brand = BRAND[conv.source.id] || BRAND.generic;
    const theme = ['light', 'dark', 'auto'].includes(o.theme) ? o.theme : 'auto';
    const userInitial = (lab.you[0] || 'U').toUpperCase();

    const toc = [];
    const body = conv.messages.map((m, i) => {
      const id = `m${i + 1}`;
      const name = roleName(m, conv, lab);
      if (m.role === 'user') {
        const t = textOf(m.html) || m.markdown;
        toc.push(`<li><a href="#${id}">${esc(t.length > 90 ? t.slice(0, 88) + '…' : t)}</a></li>`);
      }
      return `<article class="msg ${m.role === 'user' ? 'user' : 'assistant'}" id="${id}">
  <div class="avatar" aria-hidden="true">${esc(m.role === 'user' ? userInitial : brand.mark)}</div>
  <div class="body">
    <div class="who">${esc(name)} <a href="#${id}" title="Link">#</a></div>
    <div class="content">${m.html}</div>
  </div>
</article>`;
    }).join('\n');

    const userCount = conv.messages.filter((m) => m.role === 'user').length;
    const chips = [
      `<span class="chip"><span class="dot"></span>${esc(conv.source.name)}</span>`,
      `<span class="chip">${conv.messages.length} ${esc(lab.messages)}</span>`,
      `<span class="chip">${esc(fmtDate(conv.exportedAt, lab))}</span>`,
      conv.model ? `<span class="chip">${esc(lab.model)}: ${esc(conv.model)}</span>` : '',
      `<a class="chip" href="${esc(conv.url)}" target="_blank" rel="noopener noreferrer">↗ ${esc(lab.original)}</a>`
    ].join('');

    const sources = o.includeSources !== false && conv.sources && conv.sources.length
      ? `<section class="sources"><h2>🔗 ${esc(lab.sources)}</h2><ol>${conv.sources
          .map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>${s.site ? `<span class="site">${esc(s.site)}</span>` : ''}</li>`)
          .join('')}</ol></section>`
      : '';

    return `<!DOCTYPE html>
<html lang="${o.lang === 'en' ? 'en' : 'vi'}" data-theme="${theme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="AI Chat Exporter">
<title>${esc(conv.title)} — ${esc(conv.source.name)}</title>
<style>${CSS(brand.color)}</style>
</head>
<body>
<div class="layout">
  <aside class="toc">${userCount > 1 ? `<h2>${esc(lab.toc)}</h2><ol>${toc.join('')}</ol>` : ''}</aside>
  <main>
    <header class="doc">
      <div class="tools"><button type="button" id="toggle-theme" title="${esc(lab.theme)}">${esc(lab.themeShort)}</button><button type="button" id="print">${esc(lab.print)}</button></div>
      <h1>${esc(conv.title)}</h1>
      <div class="meta">${chips}</div>
    </header>
${body}
${sources}
    <footer class="doc">${esc(lab.exportedFrom)} ${esc(conv.source.name)} · AI Chat Exporter</footer>
  </main>
</div>
<script>${SCRIPT(lab)}</script>
</body>
</html>
`;
  }

  globalThis.AIXRender = { markdown, html, json, filename, LABELS };
})();
