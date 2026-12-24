// Builds the static Abdulsalamarts site into dist/.
//
// The gallery media lives in media-encoded/ as base64 text files
// (for example media-encoded/work/p00.webp.b64). Large videos are
// split into numbered parts (v03.mp4.b64.1, v03.mp4.b64.2, ...) that
// this script joins back together in order. It decodes each piece to
// its original binary file under assets/, then copies index.html
// alongside it, so the deployed site is plain static files.
//
// To update a piece of media, replace its .b64 file (or its numbered
// parts) with the base64 encoding of the new binary file and push.
// To add a piece, add a new .b64 file in the matching folder and
// reference it from index.html.

import { readdirSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const encodedDir = join(root, 'media-encoded');

// Output locations: dist/ is what Cloudflare Pages serves for this
// project. The root and public/ copies keep the same files reachable
// if the Pages output directory setting is ever changed.
const assetRoots = [join(root, 'dist', 'assets'), join(root, 'assets'), join(root, 'public', 'assets')];
const indexTargets = [join(root, 'dist', 'index.html'), join(root, 'public', 'index.html')];

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.b64(\.\d+)?$/.test(entry.name)) out.push(full);
  }
  return out;
}

rmSync(join(root, 'dist'), { recursive: true, force: true });

// Group whole .b64 files and numbered .b64.N parts by output path.
const groups = new Map();
for (const file of walk(encodedDir)) {
  const rel = relative(encodedDir, file);
  const match = rel.match(/^(.*\.b64)(?:\.(\d+))?$/);
  const outRel = match[1].replace(/\.b64$/, '');
  const part = match[2] ? Number(match[2]) : 0;
  if (!groups.has(outRel)) groups.set(outRel, []);
  groups.get(outRel).push({ part, file });
}

let count = 0;
for (const [rel, parts] of groups) {
  parts.sort((a, b) => a.part - b.part);
  const text = parts.map((p) => readFileSync(p.file, 'utf8')).join('');
  const data = Buffer.from(text.replace(/\s+/g, ''), 'base64');
  for (const base of assetRoots) {
    const dest = join(base, rel);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, data);
  }
  count += 1;
}

for (const dest of indexTargets) {
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(join(root, 'index.html'), dest);
}

console.log(`Decoded ${count} media files and copied index.html to dist/.`);
