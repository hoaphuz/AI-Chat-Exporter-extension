#!/usr/bin/env node
/*
 * Kiểm tra phiên bản trong manifest.json và package.json khớp nhau.
 *   node scripts/check-version.mjs          # chỉ so manifest và package
 *   node scripts/check-version.mjs v0.2.0   # so thêm với tên tag khi phát hành
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8')).version;
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
const tag = process.argv[2] ? process.argv[2].replace(/^refs\/tags\//, '').replace(/^v/, '') : null;

const errors = [];
if (manifest !== pkg) errors.push(`manifest.json (${manifest}) differs from package.json (${pkg})`);
if (tag && tag !== manifest) errors.push(`tag v${tag} differs from the version in manifest.json (${manifest})`);

if (errors.length) {
  console.error('✘ ' + errors.join('\n✘ '));
  process.exit(1);
}
console.log(`✔ Version ${manifest}${tag ? ` matches tag v${tag}` : ''}`);
