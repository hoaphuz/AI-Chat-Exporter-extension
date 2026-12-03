#!/usr/bin/env node
/*
 * Cài playwright-core cho bộ kiểm thử mà không cần tải Chromium.
 *   node scripts/setup-playwright.mjs [thư-mục-cài]
 * Cài vào thư mục ngoài dự án (mặc định: <tmp>/aix-playwright) rồi chép
 * node_modules vào dự án. Cách này chạy được cả khi dự án nằm trên ổ đồng bộ
 * như Google Drive, nơi `npm install` trực tiếp bị lỗi TAR_ENTRY_ERROR.
 * Sau đó chạy test bằng trình duyệt có sẵn:
 *   CHROMIUM_PATH=<đường dẫn chrome/msedge> node tests/run.mjs
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = resolve(process.argv[2] || join(tmpdir(), 'aix-playwright'));
const dest = join(ROOT, 'node_modules');

// Dùng npm đi kèm node đang chạy, để chạy được với Node portable không có trong PATH
const npmCli = [
  join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  join(dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js')
].find(existsSync);
const npm = (args) =>
  npmCli
    ? execFileSync(process.execPath, [npmCli, ...args], { stdio: 'inherit' })
    : execFileSync('npm', args, { stdio: 'inherit', shell: true });

console.log(`Installing playwright-core into ${target}`);
mkdirSync(target, { recursive: true });
npm(['install', '--prefix', target, '--no-fund', '--no-audit', 'playwright-core']);

console.log(`Copying node_modules into ${dest}`);
rmSync(dest, { recursive: true, force: true });
if (existsSync(dest)) {
  console.error(`✘ Could not remove ${dest} (synced drive still busy?). Delete it and run again.`);
  process.exit(1);
}
cpSync(join(target, 'node_modules'), dest, { recursive: true });

console.log('✔ Done. Run the tests with an installed browser, e.g. (PowerShell):');
console.log('  $env:CHROMIUM_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"; node tests/run.mjs');
