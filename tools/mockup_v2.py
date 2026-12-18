#!/usr/bin/env python3
"""Redesign mock-up (v2): Home + category pages, Products mega menu, light content / dark header.

Builds ./website-v2/ from the content of the current single-page site (./website/index.html),
so the two stay in step while the redesign is reviewed. Nothing here is published.
Usage: python3 tools/mockup_v2.py   then serve website-v2/ (e.g. python3 -m http.server 8001)
"""
import os, re, json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import sys
LIVE = '--live' in sys.argv  # --live: write the real site into website/ (no mock-up ribbon)
SRC = os.path.join(ROOT, 'tools', 'site_onepage_source.html')  # content source (the former one-page site)
OUT = os.path.join(ROOT, 'website' if LIVE else 'website-v2')
src = open(SRC, encoding='utf-8').read()


def section(sid):
    m = re.search(r'<section [^>]*id="%s".*?</section>' % sid, src, re.S)
    if not m:
        raise SystemExit(f'section #{sid} not found')
    return m.group(0)


def between(s, start, end):
    i = s.index(start)
    j = s.index(end, i + len(start))
    return s[i:j]


# ---------------------------------------------------------------- links between pages
PAGE_OF = {'#about': 'about.html', '#services': 'services.html', '#products': 'products.html', '#projects': 'projects.html',
           '#cyclone': 'projects.html#cyclone', '#workshop': 'workshop.html', '#team': 'about.html#team',
           '#customers': 'about.html#customers', '#contact': 'contact.html', '#cranes': 'products.html#cranes',
           '#kcement': 'projects.html#kcement', '#top': 'index.html'}


def relink(html):
    html = html.replace('href="#projects" data-open-proj="Crane"', 'href="projects.html?open=Crane"')
    for a, b in PAGE_OF.items():
        html = html.replace(f'href="{a}"', f'href="{b}"')
    return html


# ---------------------------------------------------------------- shared header / footer
MEGA = [
    ('Cranes', 'products.html#cranes', [('Overhead cranes', '#overhead'), ('Gantry cranes', '#gantry'), ('Jib &amp; light cranes', '#jib')]),
    ('Electrical &amp; Automation', 'products.html#electrical', [('PLC &amp; I/O modules', '#p-plc'), ('HMI touch panels', '#p-hmi'), ('Inverters (VFD)', '#p-vfd'),
        ('Servo motors &amp; drives', '#p-servo'), ('Switchgear', '#p-breaker'), ('Sensors', '#p-sensor'), ('Power supplies', '#p-psu'), ('Control panels', '#p-panel')]),
    ('Mechanical', 'products.html#mechanical', [('Bearings &amp; housings', '#p-bearing'), ('Gear motors &amp; reducers', '#p-gear'), ('Chains &amp; sprockets', '#p-chain'),
        ('Conveyor parts', '#p-conveyor'), ('Pneumatics', '#p-pneu'), ('Pumps, fans &amp; blowers', '#p-pump'), ('Steel materials', '#p-steel'), ('Fasteners', '#p-bolt')]),
    ('Cables &amp; Coding', 'products.html#cables', [('Industrial cables &amp; wires', '#cables'), ('Cable glands &amp; accessories', '#cables'), ('KGK JET inkjet coders', '#coding')]),
]


def mega_html():
    cols = ''
    for title, href, items in MEGA:
        lis = ''.join(f'<li><a href="products.html{h}">{t}</a></li>' for t, h in items)
        cols += f'<div class="mm-col"><a class="mm-h" href="{href}">{title}</a><ul>{lis}</ul></div>'
    promo = ('<a class="mm-promo" href="products.html#coding"><img src="img/prod_kgk_ccs3100.webp" alt="">'
             '<span><small>Featured</small><b>KGK JET CCS3100 inkjet coder</b><em>Request a quote →</em></span></a>')
    return f'<div class="mega" id="mega"><div class="wrap mega-in">{cols}{promo}</div><a class="mm-all" href="products.html">See all products →</a></div>'


NAV = [('index.html', 'Home'), ('services.html', 'Services'), ('products.html', 'Products'), ('projects.html', 'Projects'),
       ('workshop.html', 'Workshop'), ('about.html', 'About'), ('contact.html', 'Contact')]


def header(page):
    links = ''
    for href, name in NAV:
        on = ' class="on" aria-current="page"' if href == page else ''
        if name == 'Products':
            links += (f'<div class="mm"><a href="{href}"{on}>Products</a><button class="mm-btn" aria-expanded="false" aria-controls="mega" aria-label="Show product categories">'
                      f'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg></button>{mega_html()}</div>')
        else:
            links += f'<a href="{href}"{on}>{name}</a>'
    login = ('<a href="portal/index.html" class="btn btn-login"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" '
             'stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>Login</a>')
    return f'''<header class="nav{' solid' if page != 'index.html' else ''}" id="nav">
  <div class="wrap nav-in">
    <a href="index.html" class="brand"><span class="brand-logo"><img src="img/p01_01.webp" alt="DES logo"></span><span><b>Dynamic Engineering Steels</b><small>DES · Cambodia</small></span></a>
    <nav class="links" id="links">{links}{login}</nav>
    <button class="burger" id="burger" aria-label="Menu"><span></span><span></span><span></span></button>
  </div>
</header>'''


FOOT_COLS = '''<div class="f-cols">
      <div><b>Company</b><a href="about.html">About us</a><a href="about.html#team">Team</a><a href="workshop.html">Workshop</a><a href="contact.html">Contact</a></div>
      <div><b>Services</b><a href="services.html">Design</a><a href="services.html">Build</a><a href="services.html">Supply</a><a href="projects.html">Projects</a></div>
      <div><b>Products</b><a href="products.html#cranes">Cranes</a><a href="products.html#electrical">Electrical &amp; Automation</a><a href="products.html#mechanical">Mechanical</a><a href="products.html#cables">Cables</a><a href="products.html#coding">Coding &amp; marking</a></div>
      <div><b>Contact</b><a href="tel:+85560723848">+855 60 723 848</a><a href="mailto:des.engineer.cambo@gmail.com">des.engineer.cambo@gmail.com</a><span>Sangkat Kakab, Khan Pou Senchey, Phnom Penh</span></div>
    </div>'''


def footer():
    return f'''<section class="portal-band">
  <div class="wrap pb-in">
    <div class="pb-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></div>
    <div><h3>Members area</h3><p>Students: PLC lectures. DES staff: SCADA dashboard. Log in with your personal account.</p></div>
    <a href="portal/index.html" class="btn btn-red">Member login</a>
  </div>
</section>
<footer class="foot">
  <div class="wrap">
    {FOOT_COLS}
    <div class="foot-in">
      <span class="brand-logo sm"><img src="img/p01_01.webp" alt=""></span>
      <span>© <span id="yr">2026</span> Dynamic Engineering Steels · All rights reserved</span>
      <a href="portal/index.html">Members login</a>
    </div>
  </div>
</footer>
<div class="lb" id="lb" hidden>
  <button class="lb-x" id="lbX" aria-label="Close">×</button>
  <button class="lb-nav prev" id="lbPrev" aria-label="Previous">‹</button>
  <figure><img id="lbImg" alt=""><figcaption id="lbCap"></figcaption></figure>
  <button class="lb-nav next" id="lbNext" aria-label="Next">›</button>
</div>
<script src="main.js"></script>'''


RIBBON = '' if LIVE else '<div class="mock-ribbon">Redesign mock-up · not published</div>\n'


def page(file, title, desc, body, head_band=None):
    band = ''
    if head_band:
        crumb, h1, lead = head_band
        band = f'''<section class="page-head">
  <div class="shard s1"></div><div class="shard s2"></div>
  <div class="wrap"><nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a><span>/</span><span>{crumb}</span></nav>
    <h1>{h1}</h1><p>{lead}</p></div>
</section>'''
    html = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="icon" href="img/p01_01.webp">
<link rel="stylesheet" href="style.css">
<link rel="stylesheet" href="v2.css">
</head>
<body class="v2">
{RIBBON}{header(file)}
{band}
<main class="light">
{body}
</main>
{footer()}
</body>
</html>
'''
    open(os.path.join(OUT, file), 'w', encoding='utf-8').write(relink(html))


# ---------------------------------------------------------------- pieces from the current site
hero = section('top')
about = section('about')
services = section('services')
products = section('products')
projects = section('projects')
cyclone = section('cyclone')
workshop = section('workshop')
team = section('team')
customers = section('customers')
contact = section('contact')

# products: split into category blocks, then re-order Cranes → Electrical → Mechanical → Cables → Coding
featured = between(products, '<div class="prod-feat rv">', '\n    <div class="crane-block rv" id="cranes">')
cranes = between(products, '<div class="crane-block rv" id="cranes">', '\n    <div class="prod-block rv">\n      <div class="pb-title"><div><h3>Industrial cables')
cables = between(products, '<div class="prod-block rv">\n      <div class="pb-title"><div><h3>Industrial cables', '\n    <div class="prod-cols">')
cols = between(products, '<div class="prod-cols">', '\n    <p class="prod-note rv">')
note = between(products, '<p class="prod-note rv">', '\n  </div>\n</section>')
blocks = cols.split('<div class="prod-block rv">')[1:]          # [electrical, mechanical + closing </div> of .prod-cols]
electrical = '<div class="prod-block rv" id="electrical">' + blocks[0].rstrip()
mechanical = ('<div class="prod-block rv" id="mechanical">' + blocks[1].rstrip())
if mechanical.endswith('</div>'):
    mechanical = mechanical[: -len('</div>')]                    # drop the .prod-cols wrapper's end tag
cranes = cranes.replace('<div class="cg-head"><div><h4>Overhead cranes', '<div class="cg-head" id="overhead"><div><h4>Overhead cranes') \
               .replace('<div class="cg-head"><div><h4>Gantry cranes', '<div class="cg-head" id="gantry"><div><h4>Gantry cranes') \
               .replace('<div class="cg-head"><div><h4>Jib &amp; light cranes', '<div class="cg-head" id="jib"><div><h4>Jib &amp; light cranes')
cables = cables.replace('<div class="prod-block rv">', '<div class="prod-block rv" id="cables">', 1)
PCAT = r'<div class="pcat rv"><figure class="pc-img"><img loading="lazy" src="img/prod_([a-z]+)\.webp"'
PCAT_ID = r'<div class="pcat rv" id="p-\1"><figure class="pc-img"><img loading="lazy" src="img/prod_\1.webp"'
electrical = re.sub(PCAT, PCAT_ID, electrical)                  # anchors for the mega menu
mechanical = re.sub(PCAT, PCAT_ID, mechanical)
coding = ('<div class="prod-block rv" id="coding"><div class="pb-title"><div><h3><span class="dot red"></span>Coding &amp; marking</h3>'
          '<p>Date, batch and barcode printing on the production line.</p></div></div>' + featured.replace('<div class="prod-feat rv">', '<div class="prod-feat">', 1) + '</div>')

tabs = '''<nav class="cat-tabs" id="catTabs" aria-label="Product categories"><div class="wrap">
  <a href="#cranes">Cranes</a><a href="#electrical">Electrical &amp; Automation</a><a href="#mechanical">Mechanical</a><a href="#cables">Industrial cables</a><a href="#coding">Coding &amp; marking</a>
</div></nav>'''

products_page = f'''{tabs}
<section class="sec cat-page">
  <div class="wrap">
    {cranes}
    {electrical}
    {mechanical}
    {cables}
    {coding}
    {note}
  </div>
</section>'''


def strip_head(sec_html):
    """Remove a section's own heading block (the page band shows the title instead)."""
    return re.sub(r'\n    <div class="sec-head rv">.*?</div>\n', '\n', sec_html, count=1, flags=re.S)


# ---------------------------------------------------------------- home page
ico = lambda p: f'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">{p}</svg>'
tiles = [
    ('services.html', 'img/p16_12.webp', 'Services', 'Design, fabrication, installation, commissioning and maintenance.'),
    ('products.html', 'img/prod_panel.webp', 'Products', 'Cranes, electrical &amp; automation, mechanical parts, cables and coders.'),
    ('projects.html', 'img/kc_3d.webp', 'Projects', 'Production lines, cranes, pipelines, automation and more.'),
    ('workshop.html', 'img/pressbrake_160t.webp', 'Workshop', 'Laser and plasma cutting, 160 t press brake, machining and coating.'),
    ('about.html', 'img/p19_01.webp', 'About us', 'Our team, organization, partners and customers.'),
    ('portal/index.html', 'img/p20_07.webp', 'Members area', 'PLC lectures for students and the SCADA dashboard for DES staff.'),
]
tile_html = ''.join(f'<a class="tile rv" href="{h}"><div class="t-img"><img loading="lazy" src="{i}" alt=""></div><div class="t-body"><h3>{t}</h3><p>{d}</p><span class="more">Open →</span></div></a>' for h, i, t, d in tiles)

crane_svg = re.search(r'<svg class="cr-svg".*?</svg>', cranes, re.S).group(0)
pcats = [
    ('products.html#cranes', f'<div class="pc-art">{crane_svg}</div>', 'Cranes', 'Overhead, gantry, jib &amp; light cranes'),
    ('products.html#electrical', '<img loading="lazy" src="img/prod_plc.webp" alt="">', 'Electrical &amp; Automation', 'PLC, HMI, VFD, switchgear, sensors, panels'),
    ('products.html#mechanical', '<img loading="lazy" src="img/prod_gear.webp" alt="">', 'Mechanical', 'Bearings, gear motors, conveyors, pneumatics'),
    ('products.html#cables', '<img loading="lazy" src="img/prod_hk_control.webp" alt="">', 'Industrial cables', 'HELUKABEL® cables, wires and glands'),
    ('products.html#coding', '<img loading="lazy" src="img/prod_kgk_ccs3100.webp" alt="" class="contain">', 'Coding &amp; marking', 'KGK JET industrial inkjet coders'),
]
pcat_html = ''.join(f'<a class="hp-cat rv" href="{h}"><div class="hp-img">{art}</div><b>{t}</b><small>{d}</small></a>' for h, art, t, d in pcats)

kc_track = re.search(r'<ol class="kc-track".*?</ol>', projects, re.S).group(0)
stats = re.search(r'<div class="stats">.*?</div>\n\n', about, re.S).group(0)

home = f'''{hero.replace('<a href="#about" class="scroll-cue"', '<a href="#explore" class="scroll-cue"')}
<section class="sec" id="explore">
  <div class="wrap">
    <div class="sec-head rv"><div class="kicker">Explore DES</div><h2>What are you looking for?</h2><p>Engineering services, products for sale, or our latest work. Pick a category.</p></div>
    <div class="tiles">{tile_html}</div>
  </div>
</section>
<section class="sec alt">
  <div class="wrap">
    <div class="row-head rv"><div><div class="kicker">Trading Service Division</div><h2>Products for sale</h2></div><a class="see-all" href="products.html">See all products »</a></div>
    <div class="hp-cats">{pcat_html}</div>
  </div>
</section>
<section class="sec">
  <div class="wrap">
    <div class="hp-latest rv">
      <a class="hl-img" href="projects.html#kcement"><img loading="lazy" src="img/kc_fab.webp" alt="Welding drum lifters for the K-Cement sand dryer"></a>
      <div class="hl-body"><div class="kicker">Latest project</div><h2>Sand drying line for <span class="hl">K-Cement Cambodia</span></h2>
        <p>A 5 t/h wet-sand drying line: two rotary dryers, conveyors, a 4-deck screen and cyclone dust collection. Design and review are done; the dryer drums are in fabrication now.</p>
        {kc_track}
        <a class="btn btn-red" href="projects.html#kcement">Read the project update</a></div>
    </div>
    {stats}
  </div>
</section>
<section class="sec alt">
  <div class="wrap"><div class="row-head rv"><div><div class="kicker">Trusted by</div><h2>Our customers</h2></div><a class="see-all" href="about.html#customers">Partners &amp; customers »</a></div>
    <div class="logos" id="logos"></div></div>
</section>
<section class="cta-band">
  <div class="wrap cta-in rv"><div><h2>Have a project or need a part?</h2><p>Tell us what you need. We reply with a design proposal or a quote.</p></div>
    <div class="cta"><a class="btn btn-red" href="contact.html">Contact us</a><a class="btn btn-ghost" href="products.html">Browse products</a></div></div>
</section>'''
home = home.replace('href="#contact" class="btn btn-red">Request a quote', 'href="contact.html" class="btn btn-red">Request a quote')

# ---------------------------------------------------------------- write pages
os.makedirs(OUT, exist_ok=True)
for name, target in () if LIVE else (('img', '../website/img'), ('files', '../website/files'), ('portal', '../docs/portal')):
    link = os.path.join(OUT, name)
    if not os.path.lexists(link):
        os.symlink(target, link)

page('index.html', 'Dynamic Engineering Steels (DES) — Engineering Solutions in Cambodia',
     'Design, fabrication, installation, maintenance and supply in Phnom Penh, Cambodia.', home)
page('services.html', 'Services · DES', 'Design, build and supply services by DES.',
     strip_head(services).replace('class="sec alt"', 'class="sec"', 1),
     ('Services', 'Design · Build · Supply', 'Structural, mechanical, electrical and automation, handled by one team from the first drawing to maintenance.'))
page('products.html', 'Products for sale · DES', 'Cranes, electrical and automation equipment, mechanical parts, industrial cables and inkjet coders.',
     products_page,
     ('Products', 'Products for sale', 'Trading Service Division: cranes, electrical &amp; automation, mechanical equipment, industrial cables and coding equipment. Every product: request a quote.'))
page('projects.html', 'Projects · DES', 'Project references by DES.',
     strip_head(projects) + '\n' + cyclone,
     ('Projects', 'Project references', 'Six solution areas, our latest project update, and a featured cyclone separator design.'))
page('workshop.html', 'Workshop · DES', 'In-house manufacturing facilities.',
     strip_head(workshop).replace('class="sec alt"', 'class="sec"', 1),
     ('Workshop', 'Manufacturing facilities', 'Cutting, forming, machining and finishing under one roof, including our new 160 t × 3.2 m press brake.'))
page('about.html', 'About · DES', 'About Dynamic Engineering Steels.',
     strip_head(about) + '\n' + team + '\n' + customers,
     ('About us', 'A team of dynamic, collaborative and passionate engineers', 'Our vision, mission and values, the people behind DES, and the partners and customers we work with.'))
page('contact.html', 'Contact · DES', 'Contact Dynamic Engineering Steels.',
     strip_head(contact),
     ('Contact', 'Let’s build it together', 'Tell us about your project. We’ll get back to you quickly.'))
import shutil
if not LIVE:
    shutil.copyfile(os.path.join(ROOT, 'website', 'style.css'), os.path.join(OUT, 'style.css'))
shutil.copyfile(os.path.join(ROOT, 'tools', 'mockup_v2.css'), os.path.join(OUT, 'v2.css'))
shutil.copyfile(os.path.join(ROOT, 'tools', 'mockup_v2.js'), os.path.join(OUT, 'main.js'))
print('pages written to', os.path.relpath(OUT, ROOT))
