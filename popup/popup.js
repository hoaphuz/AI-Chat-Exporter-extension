/* Popup: tiêm content script vào tab hiện tại, lấy dữ liệu, dựng file và tải về. */
(() => {
  'use strict';
  const api = globalThis.browser || globalThis.chrome;
  const R = globalThis.AIXRender;

  const FILES = [
    'content/core.js',
    'content/to-markdown.js',
    'content/to-html.js',
    'content/adapters/google-ai-mode.js',
    'content/adapters/chatgpt.js',
    'content/adapters/claude.js',
    'content/adapters/generic.js',
    'content/extract.js'
  ];
  const DEFAULTS = {
    loadAll: false, selectionOnly: false, frontMatter: true, includeSources: true,
    saveAs: false, lang: 'vi', theme: 'auto'
  };
  const KEYS = Object.keys(DEFAULTS);
  const $ = (id) => document.getElementById(id);
  let tab = null;

  // ---------- Tuỳ chọn ----------
  async function loadOpts() {
    let saved = {};
    try { saved = (await api.storage.local.get('opts')).opts || {}; } catch { /* bỏ qua */ }
    const o = { ...DEFAULTS, ...saved };
    for (const k of KEYS) {
      const el = $(k);
      if (el.type === 'checkbox') el.checked = !!o[k];
      else el.value = o[k];
    }
  }
  function readOpts() {
    const o = {};
    for (const k of KEYS) {
      const el = $(k);
      o[k] = el.type === 'checkbox' ? el.checked : el.value;
    }
    return o;
  }
  function saveOpts() {
    api.storage.local.set({ opts: readOpts() }).catch(() => {});
  }

  // ---------- Trạng thái ----------
  function status(msg, kind = '', warnings = []) {
    const el = $('status');
    el.className = kind;
    el.textContent = msg;
    for (const w of warnings) {
      const s = document.createElement('span');
      s.className = 'warn';
      s.textContent = '⚠ ' + w;
      el.appendChild(s);
    }
  }
  function setBusy(b) {
    document.querySelectorAll('button').forEach((x) => { x.disabled = b; });
  }

  // ---------- Giao tiếp với trang ----------
  async function run(fnName, arg) {
    await api.scripting.executeScript({ target: { tabId: tab.id }, files: FILES });
    const results = await api.scripting.executeScript({
      target: { tabId: tab.id },
      func: (name, a) => {
        const fail = (e) => ({ ok: false, error: String((e && e.message) || e) });
        try {
          return Promise.resolve(globalThis.AIX[name](a)).then((data) => ({ ok: true, data }), fail);
        } catch (e) {
          return fail(e);
        }
      },
      args: [fnName, arg == null ? null : arg]
    });
    const r = results && results[0] && results[0].result;
    if (!r) throw new Error('Không nhận được kết quả từ trang. Hãy tải lại trang rồi thử lại.');
    if (!r.ok) throw new Error(r.error);
    return r.data;
  }

  // ---------- Tải file ----------
  async function download(content, filename, mime, saveAs) {
    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    try {
      if (!api.downloads) throw new Error('no downloads api');
      await api.downloads.download({ url, filename, saveAs: !!saveAs, conflictAction: 'uniquify' });
    } catch (e) {
      if (saveAs && /cancel/i.test(String(e && e.message))) throw new Error('Đã huỷ lưu file.');
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
  }

  // ---------- Hành động ----------
  async function doExport(fmt) {
    const o = readOpts();
    setBusy(true);
    status(o.loadAll ? 'Đang cuộn để tải toàn bộ tin nhắn…' : 'Đang trích xuất…', 'busy');
    try {
      const conv = await run('extract', { loadAll: o.loadAll, selectionOnly: o.selectionOnly });
      if (!conv.messages.length) throw new Error('Không tìm thấy tin nhắn nào để xuất.');
      const base = R.filename(conv);
      if (fmt === 'md') await download(R.markdown(conv, o), base + '.md', 'text/markdown', o.saveAs);
      else if (fmt === 'html') await download(R.html(conv, o), base + '.html', 'text/html', o.saveAs);
      else if (fmt === 'json') await download(R.json(conv), base + '.json', 'application/json', o.saveAs);
      else if (fmt === 'copy') await copy(R.markdown(conv, o));
      const n = conv.messages.length;
      status(fmt === 'copy' ? `Đã sao chép ${n} tin nhắn vào clipboard.` : `Đã xuất ${n} tin nhắn.`, 'ok', conv.warnings || []);
    } catch (e) {
      status(e.message || String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function doDebug() {
    setBusy(true);
    try {
      const html = await run('debugSnapshot');
      let host = 'page';
      try { host = new URL(tab.url).hostname; } catch { /* bỏ qua */ }
      await download(html, `debug-${host}-${Date.now()}.html`, 'text/html', false);
      status('Đã lưu file gỡ lỗi. File chứa nội dung trang, chỉ chia sẻ với người bạn tin tưởng.', 'ok');
    } catch (e) {
      status(e.message || String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function init() {
    await loadOpts();
    KEYS.forEach((k) => $(k).addEventListener('change', saveOpts));
    document.querySelectorAll('[data-fmt]').forEach((b) => b.addEventListener('click', () => doExport(b.dataset.fmt)));
    $('debug').addEventListener('click', doDebug);

    [tab] = await api.tabs.query({ active: true, currentWindow: true });
    try {
      const info = await run('detect');
      $('site').textContent = info.id === 'generic' ? `Trang chung: ${info.name}` : `Đã nhận diện: ${info.name}`;
      $('info').hidden = false;
      $('title').textContent = info.title || '(chưa có tiêu đề)';
      $('meta').textContent = info.id === 'generic' ? 'Không có bộ trích xuất riêng' : `Khoảng ${info.count} khối tin nhắn`;
      if (info.hasSelection) $('meta').textContent += ' · có vùng đang bôi đen';
    } catch (e) {
      $('site').textContent = 'Không thể chạy trên trang này';
      status('Trình duyệt không cho tiện ích truy cập trang này (trang hệ thống, cửa hàng tiện ích, hoặc trang PDF).\n' + (e.message || ''), 'error');
      document.querySelectorAll('button').forEach((x) => { x.disabled = true; });
    }
  }

  init();
})();
