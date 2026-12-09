// Dashboard: lists items, unlocks encrypted ones in the browser, opens them.
(async () => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const base = new URL('./', location.href);
  const toast = msg => { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2200); };

  const swOK = 'serviceWorker' in navigator && 'caches' in window && window.isSecureContext;
  const swReady = swOK ? navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready) : null;

  const cat = await (await fetch('catalog.json', { cache: 'no-cache' })).json();
  document.title = cat.siteTitle;
  $('siteTitle').textContent = cat.siteTitle;
  $('owner').textContent = cat.owner ? 'Presented by ' + cat.owner : '';

  const focus = new URLSearchParams(location.hash.slice(1)).get('item');
  const items = focus ? cat.items.filter(i => i.id === focus) : cat.items;
  if (focus) $('allLink').hidden = false;

  const metaKey = id => new URL(`v/${encodeURIComponent(id)}/__meta`, base).href;
  async function unlockedHere(it) {
    if (!swOK || !(await caches.has('vault-' + it.id))) return false;
    const m = await (await caches.open('vault-' + it.id)).match(metaKey(it.id));
    return !!m && (await m.text()) === String(it.size);   // stale after a rebuild → ask again
  }

  async function render() {
    const main = $('main'); main.innerHTML = '';
    if (!swOK) main.insertAdjacentHTML('beforeend', '<div class="warn">Locked items need HTTPS or http://localhost (they can’t open from a file:// link). Use GitHub Pages or run a local server.</div>');
    if (!items.length) { main.insertAdjacentHTML('beforeend', '<p class="warn">This item does not exist.</p>'); return; }
    for (const [g, info] of Object.entries(cat.groups)) {
      const list = items.filter(i => i.group === g);
      if (!list.length) continue;
      main.insertAdjacentHTML('beforeend', `<h2 class="sec">${esc(info.label)}</h2><p class="muted sec-sub">${esc(info.audience)}</p>`);
      const wrap = document.createElement('div'); wrap.className = 'list'; main.appendChild(wrap);
      for (const it of list) {
        const ready = it.locked && await unlockedHere(it);
        const badge = !it.locked ? '<span class="badge open">🔓 Open</span>'
          : ready ? '<span class="badge ready">🔑 Unlocked on this device</span>' : '<span class="badge locked">🔒 Locked</span>';
        const card = document.createElement('div'); card.className = 'card';
        card.innerHTML = `
          <div class="row">${badge}<span class="kind">${esc(it.kind === 'slides' ? 'Presentation' : it.kind)}</span></div>
          <h3>${esc(it.title)}</h3><p>${esc(it.desc)}</p>
          <div class="actions">
            <button class="primary" data-a="open">${it.locked && !ready ? 'Unlock' : 'Open'}</button>
            <button class="ghost" data-a="share" title="Copy a link that shows only this item">Copy share link</button>
            ${ready ? '<button class="ghost" data-a="relock" title="Remove the decrypted copy from this browser">Lock again</button>' : ''}
          </div>`;
        card.onclick = e => {
          const a = e.target.dataset?.a; if (!a) return;
          if (a === 'open') open(it, ready);
          if (a === 'share') share(it);
          if (a === 'relock') relock(it);
        };
        wrap.appendChild(card);
      }
    }
  }

  function share(it) {
    const link = new URL(`index.html#item=${encodeURIComponent(it.id)}`, base).href;
    navigator.clipboard?.writeText(link).then(() => toast('Link copied — send it with the password'), () => prompt('Copy this link:', link));
  }
  async function relock(it) { await caches.delete('vault-' + it.id); toast('Locked again on this device'); render(); }

  function open(it, ready) {
    if (!it.locked) return location.href = `open/${encodeURIComponent(it.id)}/index.html`;
    if (!swOK) return toast('Open this site over HTTPS or localhost to unlock');
    if (ready) return location.href = `v/${encodeURIComponent(it.id)}/index.html`;
    ask(it);
  }

  // ---------- password dialog + decryption ----------
  let current = null;
  function ask(it) {
    current = it;
    $('dlgTitle').textContent = 'Unlock: ' + it.title;
    $('dlgSub').textContent = `Enter the ${cat.groups[it.group]?.audience.replace(/^For /, '') || ''} password.`;
    $('err').textContent = ''; $('pw').value = ''; $('prog').hidden = true; $('go').disabled = false;
    $('dlg').showModal(); $('pw').focus();
  }
  $('cancel').onclick = () => $('dlg').close();
  $('pwForm').onsubmit = async e => {
    e.preventDefault();
    const it = current, pw = $('pw').value;
    $('go').disabled = true; $('err').textContent = ''; $('prog').hidden = false;
    const bar = $('prog').firstElementChild; bar.style.width = '0';
    try {
      const buf = await download(`vault/${encodeURIComponent(it.id)}.bin`, it.size, p => bar.style.width = (p * 90) + '%');
      const files = await decrypt(buf, pw, cat.iter);
      const cache = await caches.open('vault-' + it.id);
      await Promise.all(files.map(f => cache.put(
        new URL(`v/${encodeURIComponent(it.id)}/` + f.p.replace(/[%#?]/g, encodeURIComponent), base).href,
        new Response(f.data, { headers: { 'Content-Type': f.t } }))));
      await cache.put(metaKey(it.id), new Response(String(it.size)));
      bar.style.width = '100%';
      await swReady;
      location.href = `v/${encodeURIComponent(it.id)}/index.html`;
    } catch (err) {
      $('err').textContent = err.message === 'BADPW' ? 'Wrong password. Try again.' : 'Error: ' + err.message;
      $('go').disabled = false; $('prog').hidden = true; $('pw').select();
    }
  };

  async function download(url, total, onp) {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error('Could not download (' + res.status + ')');
    const reader = res.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; if (total) onp(got / total); }
    const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }

  async function decrypt(buf, pw, iter) {
    const salt = buf.slice(0, 16), iv = buf.slice(16, 28), ct = buf.slice(28);
    const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    let plain;
    try { plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct)); }
    catch { throw new Error('BADPW'); }
    const hl = new DataView(plain.buffer).getUint32(0);
    const header = JSON.parse(new TextDecoder().decode(plain.subarray(4, 4 + hl)));
    const start = 4 + hl;
    return header.map(h => ({ p: h.p, t: h.t, data: plain.slice(start + h.o, start + h.o + h.l) }));
  }

  await render();
  if (focus && items[0]?.locked && !(await unlockedHere(items[0]))) ask(items[0]);
  addEventListener('hashchange', () => location.reload());
})();
