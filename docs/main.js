// DES redesign mock-up (v2): header + mega menu, product category tabs, reveal, logos, lightbox.
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  $('#yr').textContent = new Date().getFullYear();

  // customer logos (only on pages that have #logos)
  const logoBox = $('#logos');
  if (logoBox) {
    const logos = [
      ...Array.from({ length: 18 }, (_, i) => [`p23_${String(i + 1).padStart(2, '0')}`, 'Customer logo']),
      ['cust_sika', 'Sika'], ['cust_a1plastic', 'A1 Plastic'],
    ];
    logoBox.innerHTML = logos.map(([f, alt]) => `<div class="rv"><img loading="lazy" src="img/${f}.webp" alt="${alt}"></div>`).join('');
  }

  // header: transparent over the home hero, solid elsewhere; mobile menu
  const nav = $('#nav'), links = $('#links'), hasHero = !!$('.hero');
  const onScroll = () => nav.classList.toggle('solid', !hasHero || scrollY > 40);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  $('#burger').onclick = () => { links.classList.toggle('open'); nav.classList.toggle('menu'); };
  links.addEventListener('click', e => { if (e.target.closest('a')) { links.classList.remove('open'); nav.classList.remove('menu'); $('.mm')?.classList.remove('open'); } });

  // mega menu: hover on desktop (CSS); the caret button toggles it (keyboard, touch, mobile)
  const mm = $('.mm'), mmBtn = $('.mm-btn');
  if (mm) {
    mmBtn.onclick = e => { e.stopPropagation(); const o = mm.classList.toggle('open'); mmBtn.setAttribute('aria-expanded', o); };
    document.addEventListener('click', e => { if (!mm.contains(e.target)) { mm.classList.remove('open'); mmBtn.setAttribute('aria-expanded', false); } });
    addEventListener('keydown', e => { if (e.key === 'Escape') { mm.classList.remove('open'); mmBtn.setAttribute('aria-expanded', false); } });
  }

  // products page: sticky category tabs follow the scroll
  const tabs = $('#catTabs');
  if (tabs) {
    const map = new Map($$('a', tabs).map(a => [a.getAttribute('href').slice(1), a]));
    const obs = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      map.forEach(a => a.classList.remove('on'));
      const a = map.get(e.target.id); a?.classList.add('on'); a?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }), { rootMargin: '-35% 0px -60% 0px' });
    map.forEach((_, id) => { const el = document.getElementById(id); if (el) obs.observe(el); });
  }

  // reveal + count-up (staggered within each parent)
  const count = el => {
    const end = +el.dataset.count, t0 = performance.now();
    const step = t => { const p = Math.min(1, (t - t0) / 1400); el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target, sibs = [...el.parentElement.children].filter(c => c.classList.contains('rv'));
    el.style.transitionDelay = Math.min(sibs.indexOf(el), 8) * 70 + 'ms';
    el.classList.add('in');
    $$('[data-count]', el).forEach(count);
    io.unobserve(el);
  }), { threshold: .12 });
  $$('.rv').forEach(el => io.observe(el));

  // lightbox
  const lb = $('#lb'), lbImg = $('#lbImg'), lbCap = $('#lbCap');
  let list = [], idx = 0;
  const show = () => { lbImg.src = list[idx].src; lbCap.textContent = list[idx].cap + (list.length > 1 ? `  ·  ${idx + 1} / ${list.length}` : ''); $('#lbPrev').hidden = $('#lbNext').hidden = list.length < 2; };
  const open = (items, i = 0) => { list = items; idx = i; show(); lb.hidden = false; document.body.style.overflow = 'hidden'; };
  const close = () => { lb.hidden = true; lbImg.src = ''; document.body.style.overflow = ''; };
  const go = d => { idx = (idx + d + list.length) % list.length; show(); };
  $('#lbX').onclick = close; $('#lbPrev').onclick = () => go(-1); $('#lbNext').onclick = () => go(1);
  lb.addEventListener('click', e => { if (e.target === lb) close(); });
  addEventListener('keydown', e => { if (lb.hidden) return; if (e.key === 'Escape') close(); if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); });
  let tx = 0; lb.addEventListener('touchstart', e => tx = e.touches[0].clientX, { passive: true });
  lb.addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - tx; if (Math.abs(d) > 50) go(d < 0 ? 1 : -1); });

  $$('.zoom').forEach(f => f.addEventListener('click', () => {
    const group = $$('.zoom', f.parentElement);
    open(group.map(g => ({ src: $('img', g).src, cap: $('figcaption', g)?.textContent || $('img', g).alt || '' })), group.indexOf(f));
  }));
  // project cards and product galleries: data-gallery="img names", optional data-caps="cap 1|cap 2|..."
  $$('[data-gallery]').forEach(b => b.addEventListener('click', () => {
    const title = b.dataset.title.replace('&amp;', '&'), caps = (b.dataset.caps || '').split('|');
    open(b.dataset.gallery.split(/\s+/).map((n, i) => ({ src: `img/${n}.webp`, cap: caps[i] ? `${title} — ${caps[i]}` : title })));
  }));
  // projects.html?open=Crane opens that project's photos (used by "See our crane projects")
  const want = new URLSearchParams(location.search).get('open');
  if (want) $(`.proj[data-title="${want}"]`)?.click();
})();
