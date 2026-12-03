#!/usr/bin/env node
/*
 * Kiểm thử trích xuất trên các trang mô phỏng (tests/fixtures).
 *   npm i -D playwright && npx playwright install chromium
 *   node tests/run.mjs
 * Kết quả xuất (md/html/json + ảnh chụp) nằm ở tests/output/.
 * Các trang mô phỏng được "phục vụ" tại đúng tên miền thật (chatgpt.com, claude.ai,
 * www.google.com) để adapter nhận diện như khi chạy thật.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'tests', 'output');
mkdirSync(OUT, { recursive: true });

// PLAYWRIGHT_DIR: thư mục chứa node_modules cài Playwright ở ngoài dự án
// (hữu ích khi dự án nằm trên ổ đồng bộ như Google Drive).
let chromium;
const loaders = [() => import('playwright'), () => import('playwright-core')];
if (process.env.PLAYWRIGHT_DIR) {
  const req = createRequire(join(process.env.PLAYWRIGHT_DIR, 'index.js'));
  loaders.unshift(() => req('playwright'), () => req('playwright-core'));
}
for (const load of loaders) {
  try {
    ({ chromium } = await load());
    break;
  } catch { /* thử cách tiếp theo */ }
}
if (!chromium) {
  console.error('Playwright is required: npm i -D playwright && npx playwright install chromium (or set PLAYWRIGHT_DIR)');
  process.exit(1);
}

const CONTENT = [
  'content/core.js', 'content/to-markdown.js', 'content/to-html.js',
  'content/adapters/google-ai-mode.js', 'content/adapters/chatgpt.js',
  'content/adapters/claude.js', 'content/adapters/generic.js', 'content/extract.js'
];

const CASES = [
  {
    name: 'chatgpt',
    url: 'https://chatgpt.com/c/test-123',
    roles: ['user', 'assistant', 'user', 'assistant'],
    has: [
      '```python\nimport math', '$x^2 - 5x + 6 = 0$', '$$\n\\Delta = b^2 - 4ac = 1\n$$',
      '| Nghiệm | Giá trị | Ghi chú |', 'nhỏ hơn \\| dùng `min`', '- `x1 = 2`', '  - Kiểm tra',
      '> Mẹo: tổng hai nghiệm', '[Wikipedia](https://vi.wikipedia.org/wiki/', 'snake_case_name_ok', '\\*dấu sao\\*',
      'phương trình x^2 - 5x + 6 = 0  \nvà viết code', '### Lời giải', 'nhé.\n\nCảm ơn!', '\\<script>'
    ],
    not: ['Copy code', 'You said', 'ChatGPT said', 'Thought for', 'Edit\n'],
    model: 'gpt-5'
  },
  {
    name: 'claude',
    url: 'https://claude.ai/chat/abc-def',
    roles: ['user', 'assistant', 'user', 'assistant'],
    has: ['gọn gàng:\n\n```javascript\nfunction debounce', '### Cách hoạt động', '1. Mỗi lần gọi', '````markdown\n```js', '`` ``` ``'],
    not: ['Nội dung suy nghĩ', 'Copy', 'Hiện', '\njavascript\n']
  },
  {
    name: 'google-ai-mode',
    url: 'https://www.google.com/search?q=c%C3%A1ch+pha+c%C3%A0+ph%C3%AA+phin&udm=50',
    roles: ['user', 'assistant', 'user', 'assistant'],
    has: [
      '**cà phê xay vừa**', '### Các bước thực hiện', '1. **Tráng phin**', '[example-coffee.vn](https://www.example-coffee.vn/pha-phin)',
      '| Thành phần | Lượng |', '[VnExpress](https://vnexpress.net/ca-phe-sua-da)', '*vặn chặt*'
    ],
    not: ['thumb_up', 'Chia sẻ', 'Gửi', 'Hỏi bất kỳ', 'google.com/url', 'Thêm kết quả'],
    sources: 2
  }
];

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
let failed = 0;

for (const c of CASES) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const html = readFileSync(join(ROOT, 'tests', 'fixtures', `${c.name}.html`), 'utf8');
  await page.route('**/*', (route) =>
    route.request().url() === c.url
      ? route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html })
      : route.fulfill({ status: 404, body: '' })
  );
  await page.goto(c.url);
  for (const f of CONTENT) await page.addScriptTag({ path: join(ROOT, f) });
  await page.addScriptTag({ path: join(ROOT, 'popup/render.js') });

  const res = await page.evaluate(async () => {
    const conv = await globalThis.AIX.extract({});
    const R = globalThis.AIXRender;
    const o = { lang: 'vi', theme: 'auto', frontMatter: true, includeSources: true };
    return { conv, md: R.markdown(conv, o), html: R.html(conv, o), name: R.filename(conv), detect: globalThis.AIX.detect() };
  });

  writeFileSync(join(OUT, `${c.name}.md`), res.md);
  writeFileSync(join(OUT, `${c.name}.html`), res.html);
  writeFileSync(join(OUT, `${c.name}.json`), JSON.stringify(res.conv, null, 2));

  const errs = [];
  const roles = res.conv.messages.map((m) => m.role);
  if (JSON.stringify(roles) !== JSON.stringify(c.roles)) errs.push(`roles = ${JSON.stringify(roles)}`);
  for (const s of c.has) if (!res.md.includes(s)) errs.push(`missing: ${JSON.stringify(s)}`);
  for (const s of c.not) if (res.md.includes(s)) errs.push(`must not contain: ${JSON.stringify(s)}`);
  if (c.model && res.conv.model !== c.model) errs.push(`model = ${res.conv.model}`);
  if (c.sources != null && res.conv.sources.length !== c.sources) errs.push(`sources = ${res.conv.sources.length}`);
  if ((res.html.match(/<script/gi) || []).length !== 1) errs.push('HTML contains an unexpected <script> (only the export file\'s own script is allowed)');

  const view = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await view.setContent(res.html);
  await view.screenshot({ path: join(OUT, `${c.name}.png`), fullPage: true });
  await view.close();
  await page.close();

  if (errs.length) {
    failed++;
    console.log(`✘ ${c.name}\n  - ${errs.join('\n  - ')}`);
  } else {
    console.log(`✔ ${c.name}: ${roles.length} messages · "${res.conv.title}" · ${res.name}`);
  }
}

await browser.close();
process.exit(failed ? 1 : 0);
