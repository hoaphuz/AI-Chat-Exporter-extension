#!/usr/bin/env node
/*
 * Đóng gói tiện ích cho Chrome và Firefox — không cần cài thư viện nào.
 *   node scripts/build.mjs
 * Kết quả:
 *   dist/chrome/   (thư mục để "Load unpacked")
 *   dist/firefox/  (thư mục để "Load Temporary Add-on")
 *   dist/ai-chat-exporter-chrome-v<version>.zip   (nộp Chrome Web Store)
 *   dist/ai-chat-exporter-firefox-v<version>.zip  (nộp addons.mozilla.org)
 */
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const INCLUDE = ['manifest.json', 'popup', 'content', 'icons'];

const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8'));

const TARGETS = {
  chrome(m) {
    delete m.browser_specific_settings; // Chrome không dùng khoá này
    return m;
  },
  firefox(m) {
    return m;
  }
};

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

// ---- Bộ ghi ZIP tối giản (deflate) ----
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function makeZip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const data = f.data;
    const comp = zlib.deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6); // UTF-8
    lh.writeUInt16LE(8, 8); // deflate
    lh.writeUInt16LE(dosTime, 10);
    lh.writeUInt16LE(dosDate, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(name.length, 26);
    lh.writeUInt16LE(0, 28);
    parts.push(lh, name, comp);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(dosTime, 12);
    ch.writeUInt16LE(dosDate, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(offset, 42);
    central.push(ch, name);
    offset += 30 + name.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cd, end]);
}

rmSync(DIST, { recursive: true, force: true });
for (const [target, transform] of Object.entries(TARGETS)) {
  const out = join(DIST, target);
  mkdirSync(out, { recursive: true });
  for (const item of INCLUDE) cpSync(join(ROOT, item), join(out, item), { recursive: true });
  const m = transform(structuredClone(manifest));
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(m, null, 2) + '\n');

  const files = walk(out)
    .sort()
    .map((p) => ({ name: relative(out, p).split(sep).join('/'), data: readFileSync(p) }));
  const zipPath = join(DIST, `ai-chat-exporter-${target}-v${m.version}.zip`);
  writeFileSync(zipPath, makeZip(files));
  console.log(`✔ ${target}: ${files.length} files → ${relative(ROOT, zipPath)}`);
}
