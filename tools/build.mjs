// Build the GitHub Pages site into ./docs
//   website/            -> docs/            (public company website)
//   site/ + config.json -> docs/portal/     (Members Area)
//
// Members Area access (per-student logins, managed with `node tools/admin.mjs`):
//   locked: true  -> the item is AES-256-GCM encrypted with its own random content key
//                    into docs/portal/vault/<id>.bin. Each student's password (PBKDF2-SHA256)
//                    unlocks only the content keys of the items given to that student
//                    (docs/portal/accounts.json). Nothing readable is published.
//   locked: false -> the item is copied as plain files into docs/portal/open/<id>/
//
// Private files (never pushed): private/students.json (logins), private/keys.json (content keys).
// A content key is replaced when someone who had access to that item loses it.
// Usage: node tools/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'docs');          // public DES website (from ./website)
const OUT = path.join(SITE, 'portal');          // members area
const PRIV = path.join(ROOT, 'private');
const STUDENTS = path.join(PRIV, 'students.json');
const KEYS = path.join(PRIV, 'keys.json');
const ITER = 250000; // PBKDF2 iterations (must match site/app.js, read from accounts.json)
export const LOOKUP_PREFIX = 'des-portal|';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.gif': 'image/gif', '.pdf': 'application/pdf',
  '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

const readJSON = (f, dflt) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : dflt;

function walk(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    if (e.name.startsWith('.')) return [];
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
  });
}

// Files of an item as [{ p, data }]. With "chapter", only the shared assets/ folder, the
// chapter's folder (name starts with the chapter prefix) and a generated index.html are taken.
function itemFiles(it) {
  const src = path.join(ROOT, it.source);
  const all = walk(src);
  if (!it.chapter) {
    if (!all.includes('index.html')) throw new Error(`${it.source}/index.html not found`);
    return all.map(p => ({ p, data: fs.readFileSync(path.join(src, p)) }));
  }
  const files = all.filter(p => p.startsWith('assets/') || p.split('/')[0].startsWith(it.chapter + ' '));
  if (!files.some(p => !p.startsWith('assets/'))) throw new Error(`no folder starting with "${it.chapter} " in ${it.source}`);
  return [...files.map(p => ({ p, data: fs.readFileSync(path.join(src, p)) })),
    { p: 'index.html', data: Buffer.from(chapterIndex(path.join(src, 'index.html'), it)) }];
}

// Chapter start page: the course index.html with only this chapter's section kept.
function chapterIndex(courseIndex, it) {
  const html = fs.readFileSync(courseIndex, 'utf8');
  const parts = html.split(/(?=<h3 class="sec">)/);
  const head = parts[0];
  const sec = parts.slice(1).find(s => s.startsWith(`<h3 class="sec">${it.chapter}`));
  if (!sec) throw new Error(`section ${it.chapter} not found in ${it.source}/index.html`);
  const body = sec.split(/<p class="small muted"|<\/main>/)[0];
  const tail = html.slice(html.search(/<p class="small muted"|<\/main>/));
  const back = '<p style="margin:0 0 18px"><a href="../../index.html" style="color:var(--accent);font-weight:700;text-decoration:none">← All my chapters</a></p>\n  ';
  return head.replace(/(<\/header>\s*)/, `$1${back}`) + body + tail;
}

// bundle = [u32 headerLen][header JSON][file bytes...] ; file = iv12 | ciphertext+tag16
function encryptItem(files, key) {
  let off = 0;
  const header = files.map(f => {
    const e = { p: f.p, o: off, l: f.data.length, t: MIME[path.extname(f.p).toLowerCase()] || 'application/octet-stream' };
    off += f.data.length; return e;
  });
  const hdr = Buffer.from(JSON.stringify(header));
  const len = Buffer.alloc(4); len.writeUInt32BE(hdr.length);
  return seal(key, Buffer.concat([len, hdr, ...files.map(f => f.data)]));
}

function seal(key, plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  return Buffer.concat([iv, c.update(plain), c.final(), c.getAuthTag()]);
}

export const lookupId = username =>
  crypto.createHash('sha256').update(LOOKUP_PREFIX + username.trim().toLowerCase()).digest('hex').slice(0, 32);

// Item ids an account may open. "*" means every locked item of the account's own group
// (role "student" → group "student", role "staff" → group "staff").
export function studentItems(st, items) {
  const locked = items.filter(i => i.locked);
  const ids = new Set(st.items || []), group = st.role || 'student';
  return locked.filter(i => ids.has(i.id) || (ids.has('*') && i.group === group)).map(i => i.id);
}

export function build({ log = console.log } = {}) {
  const cfg = readJSON(path.join(ROOT, 'config.json'));
  const roster = readJSON(STUDENTS, { students: [] });
  const keys = readJSON(KEYS, {});
  const active = roster.students.filter(s => s.active !== false);

  // fresh output: public website at the root, members portal in /portal
  fs.rmSync(SITE, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'website'), SITE, { recursive: true, filter: s => !path.basename(s).startsWith('.') });
  fs.writeFileSync(path.join(SITE, '.nojekyll'), '');
  fs.mkdirSync(path.join(OUT, 'vault'), { recursive: true });
  fs.mkdirSync(path.join(OUT, 'open'), { recursive: true });
  for (const f of ['index.html', 'app.js', 'style.css', 'sw.js']) fs.copyFileSync(path.join(ROOT, 'site', f), path.join(OUT, f));

  const access = new Map(cfg.items.map(i => [i.id, []]));       // item id -> usernames
  for (const st of active) for (const id of studentItems(st, cfg.items)) access.get(id).push(st.username);

  const catalog = { siteTitle: cfg.siteTitle, owner: cfg.owner, groups: cfg.groups, items: [] };
  const contentKeys = {};
  for (const it of cfg.items) {
    const files = itemFiles(it);
    const pub = { id: it.id, title: it.title, desc: it.desc, group: it.group, kind: it.kind, locked: !!it.locked };
    if (it.locked) {
      const users = access.get(it.id);
      const prev = keys[it.id];
      const lostAccess = prev ? prev.users.filter(u => !users.includes(u)) : [];
      if (!prev || lostAccess.length) {
        keys[it.id] = { key: crypto.randomBytes(32).toString('base64'), users };
        if (prev) log(`🔁 ${it.id}: new key (access removed for ${lostAccess.join(', ')})`);
      } else keys[it.id].users = users;
      const key = Buffer.from(keys[it.id].key, 'base64');
      contentKeys[it.id] = keys[it.id].key;
      const data = encryptItem(files, key);
      fs.writeFileSync(path.join(OUT, 'vault', it.id + '.bin'), data);
      pub.size = data.length;
      pub.v = crypto.createHash('sha256').update(data).digest('hex').slice(0, 16);
      log(`🔒 ${it.id}: ${files.length} files encrypted (${(data.length / 1e6).toFixed(2)} MB), ${users.length} account(s)`);
    } else {
      const dest = path.join(OUT, 'open', it.id);
      for (const f of files) { fs.mkdirSync(path.dirname(path.join(dest, f.p)), { recursive: true }); fs.writeFileSync(path.join(dest, f.p), f.data); }
      log(`🔓 ${it.id}: published openly`);
    }
    catalog.items.push(pub);
  }

  // accounts: per student, the content keys of their items, sealed with a key from their password
  const accounts = { iter: ITER, users: {} };
  for (const st of active) {
    const salt = crypto.randomBytes(16);
    const kek = crypto.pbkdf2Sync(st.password, salt, ITER, 32, 'sha256');
    const profile = { u: st.username, n: st.name || st.username, t: st.stamp,
      k: Object.fromEntries(studentItems(st, cfg.items).map(id => [id, contentKeys[id]])) };
    accounts.users[lookupId(st.username)] = {
      s: salt.toString('base64'), t: st.stamp, d: seal(kek, Buffer.from(JSON.stringify(profile))).toString('base64'),
    };
  }

  for (const id of Object.keys(keys)) if (!access.has(id)) delete keys[id];   // items removed from config
  fs.mkdirSync(PRIV, { recursive: true });
  fs.writeFileSync(KEYS, JSON.stringify(keys, null, 2));
  fs.writeFileSync(path.join(OUT, 'catalog.json'), JSON.stringify(catalog, null, 2));
  fs.writeFileSync(path.join(OUT, 'accounts.json'), JSON.stringify(accounts));
  log(`\nDone → ${path.relative(ROOT, SITE)}/ (website) + ${path.relative(ROOT, OUT)}/ (${catalog.items.length} items, ${active.length} active logins)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { build(); } catch (e) { console.error('✗ ' + e.message); process.exit(1); }
}
