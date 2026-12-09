// Build the GitHub Pages site into ./docs
//   locked: true  -> item is AES-256-GCM encrypted into docs/vault/<id>.bin
//                    (password = secrets.json[group]); nothing readable is published
//   locked: false -> item is copied as plain files into docs/open/<id>/
// Usage: node tools/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'docs');          // public DES website (from ./website)
const OUT = path.join(SITE, 'portal');          // password-protected members area
const ITER = 250000; // PBKDF2 iterations (must match site/app.js)

const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
const secretsFile = path.join(ROOT, 'secrets.json');
if (!fs.existsSync(secretsFile)) {
  console.error('Missing secrets.json — create it like: {"customer":"pass1","student":"pass2"}');
  process.exit(1);
}
const secrets = JSON.parse(fs.readFileSync(secretsFile, 'utf8'));

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.gif': 'image/gif', '.pdf': 'application/pdf',
  '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

function walk(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    if (e.name.startsWith('.')) return [];
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
  });
}

// bundle = [u32 headerLen][header JSON][file bytes...] ; file = salt16 | iv12 | ciphertext+tag16
function encryptItem(srcDir, password) {
  const files = walk(srcDir);
  const blobs = files.map(f => fs.readFileSync(path.join(srcDir, f)));
  let off = 0;
  const header = files.map((p, i) => {
    const e = { p, o: off, l: blobs[i].length, t: MIME[path.extname(p).toLowerCase()] || 'application/octet-stream' };
    off += blobs[i].length; return e;
  });
  const hdr = Buffer.from(JSON.stringify(header));
  const len = Buffer.alloc(4); len.writeUInt32BE(hdr.length);
  const plain = Buffer.concat([len, hdr, ...blobs]);
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(password, salt, ITER, 32, 'sha256');
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(plain), c.final(), c.getAuthTag()]);
  return { data: Buffer.concat([salt, iv, ct]), count: files.length };
}

// fresh output: public website at the root, members portal in /portal
fs.rmSync(SITE, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'website'), SITE, { recursive: true, filter: s => !path.basename(s).startsWith('.') });
fs.writeFileSync(path.join(SITE, '.nojekyll'), '');
fs.mkdirSync(path.join(OUT, 'vault'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'open'), { recursive: true });
for (const f of ['index.html', 'app.js', 'style.css', 'sw.js']) fs.copyFileSync(path.join(ROOT, 'site', f), path.join(OUT, f));

const catalog = { siteTitle: cfg.siteTitle, owner: cfg.owner, groups: cfg.groups, iter: ITER, items: [] };
for (const it of cfg.items) {
  const src = path.join(ROOT, it.source);
  if (!fs.existsSync(path.join(src, 'index.html'))) {
    console.error(`✗ ${it.id}: ${it.source}/index.html not found (for PDFs run tools/render_profiles.py first)`);
    process.exit(1);
  }
  const pub = { id: it.id, title: it.title, desc: it.desc, group: it.group, kind: it.kind, locked: !!it.locked };
  if (it.locked) {
    const pw = secrets[it.group];
    if (!pw) { console.error(`✗ ${it.id}: no password for group "${it.group}" in secrets.json`); process.exit(1); }
    const { data, count } = encryptItem(src, pw);
    fs.writeFileSync(path.join(OUT, 'vault', it.id + '.bin'), data);
    pub.size = data.length;
    console.log(`🔒 ${it.id}: ${count} files encrypted (${(data.length / 1e6).toFixed(1)} MB)`);
  } else {
    fs.cpSync(src, path.join(OUT, 'open', it.id), { recursive: true, filter: s => !path.basename(s).startsWith('.') });
    console.log(`🔓 ${it.id}: published openly`);
  }
  catalog.items.push(pub);
}
fs.writeFileSync(path.join(OUT, 'catalog.json'), JSON.stringify(catalog, null, 2));
console.log(`\nDone → ${path.relative(ROOT, SITE)}/ (website) + ${path.relative(ROOT, OUT)}/ (${catalog.items.length} items)`);
