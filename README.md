# DES · Company website + Members Area

A GitHub Pages site with two parts:

- **Public company website** (`/`): Dynamic Engineering Steels: about, services, projects,
  workshop, team, customers and contact. Anyone can see it.
- **Members Area** (`/portal/`): the **Login** button. Company profile slides for **customers** and
  lectures / TP for **students**. Every item can be **🔒 Locked** (AES-256 encrypted, password
  needed) or **🔓 Unlocked** (open to anyone with the link).

## Folder layout

| Path | What | Pushed to GitHub? |
|---|---|---|
| `[1]…[6]…/` | Your original lectures and PDFs | **No** (private) |
| `secrets.json` | Passwords: `customer` (profiles) and `student` (lectures) | **No** |
| `profiles/` | Designed company profile slides (HTML) | **No** |
| `build/` | Photos extracted from the PDFs | **No** |
| `config.json` | List of items, with `locked: true/false` | Yes |
| `website/` | Public DES website: `index.html`, `style.css`, `main.js`, `img/` | Yes (public) |
| `site/`, `tools/` | Members Area code and build scripts | Yes |
| `docs/` | **The published website** (built output) | Yes |

## Everyday use

### Edit the public website
Edit `website/index.html` (text), `website/style.css` (look) or add photos to `website/img/`.
Then run `node tools/build.mjs` and push. Everything in `website/` is public.

### Lock or unlock an item
1. In `config.json`, set `"locked": true` or `"locked": false` for the item.
2. Rebuild: `node tools/build.mjs`
3. Commit and push `docs/` and `config.json`.

### Share with a customer or student
Open the Members Area (`/portal/`), click **Copy share link** on the item, and send that link.
If the item is locked, send the password **separately** (for example by Telegram).
The share link shows only that one item, not your whole list.

### Change a password
1. Edit `secrets.json`.
2. Run `node tools/build.mjs`, then push.

Old passwords stop working for new visitors. People who already unlocked an item on their
device keep that copy until they click **Lock again** or clear their browser data.
After a rebuild, the dashboard asks for the password again.

### Edit the designed company profiles
The three profiles are hand-built HTML slides in `profiles/<id>/index.html`. They share one
"Bold Industrial" theme in `profiles/_shared/` (`deck.css` holds the look, `deck.js` the controls).
M3 uses the same theme with `class="theme-m3"` on `<body>`.

- **Change text:** edit `profiles/<id>/index.html` directly.
- **Change or add a photo:** write it as `img/des/<file>`, `img/m3/<file>` or `img/dxm/<file>`.
  Use a file name from `build/img/des-services/`, `m3-trading/` or `des-x-m3/`, then run
  `.venv/bin/python tools/collect_profile_images.py`.
  This copies only the photos used, as small WebP files, and fixes the file extensions in the HTML.
- **Preview:** `cd profiles && python3 -m http.server 8001`, then open http://localhost:8001/des-services/
- **Publish:** `node tools/build.mjs`

Slide controls: `→`/`Space` next, `←` back, `F` full screen, `G` grid of all slides, click a photo to
zoom (click again for full size), and swipe on phones.

`profiles/` is git-ignored because it contains your photos, names and contacts. Keep your own
backup of it.

### Add a new company profile PDF
1. Put the PDF in a folder, e.g. `[7]Profile_Company_X/X.pdf`, and add it to `config.json`.
2. `.venv/bin/python tools/extract_images.py <id>` pulls its photos into `build/img/<id>/`.
3. Copy an existing `profiles/<deck>/index.html` as a starting point, then run the collect and build steps above.
   (For a quick version without redesigning, `tools/render_profiles.py` turns the PDF pages into simple image slides.)

### Add a new lecture or TP (e.g. `[2]Machine_learning_Lectures`)
1. The folder needs an `index.html` as its start page.
2. Add an item to `config.json` with `"group": "student"`, `"kind": "lecture"` (or `"tp"`),
   and `"source": "[2]Machine_learning_Lectures"`.
3. `node tools/build.mjs`

Also add new private folders to `.gitignore` (the `[1]`–`[6]` folders are already listed).

## Preview locally
```bash
node tools/build.mjs
cd docs && python3 -m http.server 8000
# website:      http://localhost:8000
# members area: http://localhost:8000/portal/
```
Locked items only open over `http://localhost` or HTTPS (GitHub Pages), not from a `file://` link.

## Publish
```bash
node tools/build.mjs
git add -A && git commit -m "update" && git push
```
Live at https://monborey.github.io/des-profiles-lectures/ (Pages: `main` / `/docs`), about a minute after pushing.

## How the lock works
- `tools/build.mjs` packs each locked item into a single file `docs/portal/vault/<id>.bin`.
  It is encrypted with AES-256-GCM, using a key made from the group password with PBKDF2-SHA256
  (250,000 rounds). Nothing readable from a locked item is pushed to GitHub.
- In the browser, the correct password decrypts the item into this browser's storage.
  A service worker (`sw.js`) then serves it at `portal/v/<id>/…`.
- The lock is only as strong as the password. Use long passwords.
- Anyone you give the password to can save or copy what they see.
