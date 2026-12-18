// Members Area: student login, list of the student's lectures, decrypt-and-open in the browser.
// accounts.json holds, per student, the content keys of their lectures sealed with a key from
// their password (PBKDF2-SHA256 + AES-GCM). vault/<id>.bin is each lecture sealed with its content key.
(async () => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const base = new URL('./', location.href);
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const toast = msg => { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); };
  const SESSION = 'des-portal-session';

  const swOK = 'serviceWorker' in navigator && 'caches' in window && window.isSecureContext;
  const swReady = swOK ? navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready) : null;

  const get = async f => (await fetch(f, { cache: 'no-cache' })).json();
  const [cat, acc] = await Promise.all([get('catalog.json'), get('accounts.json').catch(() => ({ users: {} }))]);
  document.title = cat.siteTitle;
  $('siteTitle').textContent = cat.siteTitle;
  $('owner').textContent = cat.owner ? 'Presented by ' + cat.owner : '';
  const focus = new URLSearchParams(location.hash.slice(1)).get('item');

  const lookupId = async u => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('des-portal|' + u.trim().toLowerCase())))]
    .map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);

  // ---------- session ----------
  let session = null;
  try { session = JSON.parse(localStorage.getItem(SESSION)); } catch {}
  if (session) {
    const entry = acc.users[session.lk];
    if (!entry || entry.t !== session.t) { await logout(true); toast('Your login changed. Please log in again.'); }
  }

  async function clearVault() {
    if (!('caches' in window)) return;
    for (const k of await caches.keys()) if (k.startsWith('vault-')) await caches.delete(k);
  }
  async function logout(quiet) {
    session = null; localStorage.removeItem(SESSION); await clearVault();
    if (!quiet) { toast('Logged out'); render(); }
  }

  async function login(username, pw) {
    const lk = await lookupId(username), entry = acc.users[lk];
    // derive a key even for unknown usernames so both cases take the same time
    const salt = entry ? b64(entry.s) : crypto.getRandomValues(new Uint8Array(16));
    const km = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']);
    const kek = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: acc.iter || 250000, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    if (!entry) throw new Error('BADPW');
    let profile;
    try { profile = JSON.parse(dec.decode(await open(kek, b64(entry.d)))); } catch { throw new Error('BADPW'); }
    await clearVault();
    session = { lk, t: entry.t, u: profile.u, n: profile.n, k: profile.k };
    localStorage.setItem(SESSION, JSON.stringify(session));
  }

  const open = (key, buf) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12)).then(b => new Uint8Array(b));

  // ---------- views ----------
  const metaKey = id => new URL(`v/${encodeURIComponent(id)}/__meta`, base).href;
  async function readyHere(it) {
    if (!swOK || !(await caches.has('vault-' + it.id))) return false;
    const m = await (await caches.open('vault-' + it.id)).match(metaKey(it.id));
    return !!m && (await m.text()) === it.v;   // stale after a republish → fetch again
  }

  function loginView(main) {
    main.insertAdjacentHTML('beforeend', `
      <form class="login" id="loginForm">
        <h2>Member login</h2>
        <p class="muted">Students and DES staff: log in with the username and password DES gave you.</p>
        <label for="lu">Username</label><input id="lu" autocomplete="username" autocapitalize="none" spellcheck="false" required>
        <label for="lp">Password</label><input id="lp" type="password" autocomplete="current-password" required>
        <p class="err" id="lerr"></p>
        <div class="progress" id="lprog" hidden><div class="spin"></div></div>
        <button class="primary" id="lgo">Log in</button>
        <p class="muted small">Forgot your password? Ask DES for a new one.</p>
      </form>`);
    $('loginForm').onsubmit = async e => {
      e.preventDefault();
      $('lgo').disabled = true; $('lerr').textContent = ''; $('lprog').hidden = false;
      try { await login($('lu').value, $('lp').value); render(); }
      catch (err) {
        $('lerr').textContent = err.message === 'BADPW' ? 'Wrong username or password.' : 'Error: ' + err.message;
        $('lgo').disabled = false; $('lprog').hidden = true; $('lp').select();
      }
    };
    $('lu').focus();
  }

  async function render() {
    const main = $('main'); main.innerHTML = '';
    $('who').innerHTML = session ? `<span>👤 ${esc(session.n)}</span><button class="ghost" id="logout">Log out</button>` : '';
    if (session) $('logout').onclick = () => logout();
    if (!swOK) main.insertAdjacentHTML('beforeend', '<div class="warn">Lectures need HTTPS or http://localhost (they can’t open from a file:// link).</div>');

    const openItems = cat.items.filter(i => !i.locked);
    const mine = session ? cat.items.filter(i => i.locked && session.k[i.id]) : [];
    if (!session) loginView(main);
    else if (!mine.length) main.insertAdjacentHTML('beforeend', '<p class="warn">Nothing is assigned to your login yet. Ask DES.</p>');

    const shown = [...mine, ...openItems];
    for (const [g, info] of Object.entries(cat.groups)) {
      const list = shown.filter(i => i.group === g);
      if (!list.length) continue;
      main.insertAdjacentHTML('beforeend', `<h2 class="sec">${esc(info.label)}</h2><p class="muted sec-sub">${esc(session ? 'Assigned to you' : info.audience)}</p>`);
      const wrap = document.createElement('div'); wrap.className = 'list'; main.appendChild(wrap);
      for (const it of list) {
        const ready = it.locked && await readyHere(it);
        const badge = !it.locked ? '<span class="badge open">🔓 Open</span>'
          : ready ? '<span class="badge ready">✓ Saved on this device</span>' : '<span class="badge locked">🔑 Assigned to you</span>';
        const card = document.createElement('div'); card.className = 'card' + (focus === it.id ? ' focus' : '');
        card.innerHTML = `
          <div class="row">${badge}<span class="kind">${esc({ slides: 'Presentation', dashboard: 'Dashboard' }[it.kind] || it.kind)}</span></div>
          <h3>${esc(it.title)}</h3><p>${esc(it.desc)}</p>
          <div class="progress" hidden><div></div></div>
          <div class="actions"><button class="primary">Open</button></div>`;
        card.querySelector('button').onclick = () => openItem(it, ready, card);
        wrap.appendChild(card);
      }
    }
  }

  async function openItem(it, ready, card) {
    if (!it.locked) return location.href = `open/${encodeURIComponent(it.id)}/index.html`;
    if (!swOK) return toast('Open this site over HTTPS or localhost');
    if (ready) return location.href = `v/${encodeURIComponent(it.id)}/index.html`;
    const btn = card.querySelector('button'), prog = card.querySelector('.progress'), bar = prog.firstElementChild;
    btn.disabled = true; prog.hidden = false; bar.style.width = '0';
    try {
      const buf = await download(`vault/${encodeURIComponent(it.id)}.bin`, it.size, p => bar.style.width = (p * 90) + '%');
      const key = await crypto.subtle.importKey('raw', b64(session.k[it.id]), 'AES-GCM', false, ['decrypt']);
      let plain;
      try { plain = await open(key, buf); } catch { await logout(true); render(); return toast('Your access changed. Please log in again.'); }
      const hl = new DataView(plain.buffer).getUint32(0);
      const header = JSON.parse(dec.decode(plain.subarray(4, 4 + hl))), start = 4 + hl;
      const cache = await caches.open('vault-' + it.id);
      await Promise.all(header.map(h => cache.put(
        new URL(`v/${encodeURIComponent(it.id)}/` + h.p.replace(/[%#?]/g, encodeURIComponent), base).href,
        new Response(plain.slice(start + h.o, start + h.o + h.l), { headers: { 'Content-Type': h.t } }))));
      await cache.put(metaKey(it.id), new Response(it.v));
      bar.style.width = '100%';
      await swReady;
      location.href = `v/${encodeURIComponent(it.id)}/index.html`;
    } catch (err) {
      toast('Error: ' + err.message); btn.disabled = false; prog.hidden = true;
    }
  }

  async function download(url, total, onp) {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error('Could not download (' + res.status + ')');
    const reader = res.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; if (total) onp(got / total); }
    const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }

  await render();
  addEventListener('hashchange', () => location.reload());
})();
