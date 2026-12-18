// Member admin (students and DES staff) for the Members Area. Runs only on this computer.
// Usage: node tools/admin.mjs   then open http://localhost:8100
// Students are saved in private/students.json (never pushed). "Publish" rebuilds docs/ and pushes it.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +process.env.ADMIN_PORT || 8100;
const STUDENTS = path.join(ROOT, 'private', 'students.json');
const PAGE = path.join(ROOT, 'tools', 'admin', 'index.html');
const LIVE_URL = 'https://monborey.github.io/des-profiles-lectures/portal/';

// 256 short, easy words: 3 words + 4 digits ≈ 37 bits per password
const WORDS = `able acid acre aged also arch area army atom aunt away axis baby back bake ball band bank barn base bath beam bean bear beef bell belt bend best bike bird blue boat body bold bone book boot born boss both bowl brave brick bridge brown build bulb busy cake calm camp cane card care cart cash cave cell chair chalk chef chip city clay clip cloud coal coat code coin cold cook cool copper corn cow crab crane crop crow cube cup dark data dawn deck deep deer desk dial disk dock door dove draw drum duck dust eagle earth east easy echo edge egg elbow engine fair farm fast fern field film fire fish flag flame flat flower foam fog folk food foot fork fox frog fruit fuel gate gear gift glass glow goat gold golf good grape grass green grid gull hand harp hawk heat hill home hook horse house iron island jade jam jazz jeep jelly juice jump kale kite king kiwi lake lamp land leaf lemon level light lime lion loaf lock loop lotus lucky mango maple mars mask meadow melon metal milk mint moon moss motor mouse music nail nest night north nose oak ocean olive onion orbit owl paint palm panda paper park pearl pen pepper piano pilot pine pipe plant plum pond pool port pump quiet rabbit radio rain ranch reef rice ring river road robot rock roof rose ruby sail salt sand seed shell ship silk silver sky snow sofa solar spark star steel stone storm sugar sun swan table tiger tile tool tower train tree tulip uncle valve violet wagon water wave wheat whale wind wolf wood yard zebra`.split(/\s+/);
if (new Set(WORDS).size < 256) throw new Error('word list too short');

const genPassword = () => {
  const w = new Set(); while (w.size < 3) w.add(WORDS[crypto.randomInt(WORDS.length)]);   // three different words
  return [...w].join('-') + '-' + String(crypto.randomInt(10000)).padStart(4, '0');
};
const stamp = () => crypto.randomBytes(9).toString('base64url');
const today = () => new Date().toISOString().slice(0, 10);

const load = () => fs.existsSync(STUDENTS) ? JSON.parse(fs.readFileSync(STUDENTS, 'utf8')) : { students: [] };
const save = r => { fs.mkdirSync(path.dirname(STUDENTS), { recursive: true }); fs.writeFileSync(STUDENTS, JSON.stringify(r, null, 2)); };
const config = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));

const run = (cmd, args) => new Promise(res => execFile(cmd, args, { cwd: ROOT, maxBuffer: 1 << 24 },
  (err, stdout, stderr) => res({ ok: !err, out: (stdout + stderr).trim() })));

async function gitPending() {
  const r = await run('git', ['status', '--porcelain', '--', 'docs', 'config.json']);
  return r.ok ? r.out.split('\n').filter(Boolean).length : 0;
}

function cleanItems(items, cfg) {
  const ids = new Set(cfg.items.map(i => i.id));
  const list = [...new Set((items || []).filter(i => i === '*' || ids.has(i)))];
  return list.includes('*') ? ['*'] : list;
}

class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

async function api(method, parts, body) {
  const roster = load(), cfg = config();
  const find = u => { const s = roster.students.find(s => s.username === u); if (!s) throw new HttpError(404, 'Student not found'); return s; };

  if (method === 'GET' && parts[0] === 'state') {
    return { students: roster.students, items: cfg.items.filter(i => i.locked).map(({ id, title, group }) => ({ id, title, group })),
      groups: cfg.groups, unpublished: roster.unpublished || false, liveUrl: LIVE_URL, localUrl: 'http://localhost:8000/portal/' };
  }
  if (method === 'POST' && parts[0] === 'students' && parts.length === 1) {
    const username = String(body.username || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) throw new HttpError(400, 'Username: 3–32 characters, letters, numbers, dot, dash or underscore.');
    if (roster.students.some(s => s.username === username)) throw new HttpError(409, `"${username}" already exists.`);
    const role = body.role === 'staff' ? 'staff' : 'student';
    const st = { username, role, name: String(body.name || '').trim() || username, password: genPassword(), stamp: stamp(),
      items: cleanItems(body.items, cfg), active: true, created: today(), note: String(body.note || '').trim() };
    roster.students.push(st); roster.unpublished = true; save(roster);
    return { student: st };
  }
  if (parts[0] === 'students' && parts[1]) {
    const st = find(decodeURIComponent(parts[1]));
    if (method === 'PUT') {
      if ('name' in body) st.name = String(body.name).trim() || st.username;
      if ('note' in body) st.note = String(body.note).trim();
      if ('items' in body) st.items = cleanItems(body.items, cfg);
      if ('active' in body) st.active = !!body.active;
      if ('role' in body) st.role = body.role === 'staff' ? 'staff' : 'student';
    } else if (method === 'POST' && parts[2] === 'reset') {
      st.password = genPassword(); st.stamp = stamp();
    } else if (method === 'DELETE') {
      roster.students = roster.students.filter(s => s !== st);
    } else throw new HttpError(404, 'Unknown action');
    roster.unpublished = true; save(roster);
    return { student: st };
  }
  if (method === 'POST' && parts[0] === 'publish') {
    const log = [];
    build({ log: m => log.push(m) });
    const pending = await gitPending();
    if (body.localOnly) return { ok: true, log: log.join('\n') + '\n\nBuilt locally. Preview at http://localhost:8000/portal/ (not published).' };
    if (pending) {
      const add = await run('git', ['add', '--', 'docs', 'config.json']);
      const commit = add.ok && await run('git', ['commit', '-m', 'Update Members Area student access']);
      if (!add.ok || !commit.ok) return { ok: false, log: log.join('\n') + '\n\n' + (add.ok ? commit.out : add.out) };
      const push = await run('git', ['push', 'origin', 'HEAD']);
      log.push('', push.out);
      if (!push.ok) return { ok: false, log: log.join('\n') + '\n\nPush failed. Your changes are committed locally; try Publish again.' };
    } else log.push('', 'Nothing changed on the website.');
    roster.unpublished = false; save(roster);
    return { ok: true, log: log.join('\n') + '\n\nPublished. Live in about a minute at ' + LIVE_URL };
  }
  throw new HttpError(404, 'Not found');
}

const okHost = h => [`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(h);
http.createServer(async (req, res) => {
  // local only: refuse other host names (DNS rebinding) and cross-site requests
  if (!okHost(req.headers.host)) { res.writeHead(403).end('Forbidden'); return; }
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname === '/' || url.pathname === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY' });
      return res.end(fs.readFileSync(PAGE));
    }
    if (!url.pathname.startsWith('/api/')) throw new HttpError(404, 'Not found');
    if (req.method !== 'GET') {
      const origin = req.headers.origin;
      if (!origin || !okHost(new URL(origin).host)) throw new HttpError(403, 'Forbidden');
    }
    let raw = ''; for await (const c of req) raw += c;
    const body = raw ? JSON.parse(raw) : {};
    const out = await api(req.method, url.pathname.slice(5).split('/').filter(Boolean), body);
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(out));
  } catch (e) {
    res.writeHead(e.code || 500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: e.message }));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Member admin → http://localhost:${PORT}  (Ctrl+C to stop)`));
