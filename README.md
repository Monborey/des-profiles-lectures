# DES · Company Profiles & Lectures dashboard

A GitHub Pages dashboard for sharing company profile presentations with **customers** and
lectures / TP with **students**. Every item can be **🔒 Locked** (AES-256 encrypted, password
needed) or **🔓 Unlocked** (open to anyone with the link).

## Folder layout

| Path | What | Pushed to GitHub? |
|---|---|---|
| `[1]…[6]…/` | Your original lectures and PDFs | **No** (private) |
| `secrets.json` | Passwords: `customer` (profiles) and `student` (lectures) | **No** |
| `build/decks/` | Profile PDFs converted to HTML slides | **No** |
| `config.json` | List of items, with `locked: true/false` | Yes |
| `site/`, `tools/` | Dashboard code and build scripts | Yes |
| `docs/` | **The published website** (built output) | Yes |

## Everyday use

### Lock or unlock an item
1. In `config.json`, set `"locked": true` or `"locked": false` for the item.
2. Rebuild: `node tools/build.mjs`
3. Commit and push `docs/` and `config.json`.

### Share with a customer or student
Open the dashboard, click **Copy share link** on the item, and send that link.
If the item is locked, send the password **separately** (for example by Telegram).
The share link shows only that one item, not your whole list.

### Change a password
1. Edit `secrets.json`.
2. Run `node tools/build.mjs`, then push.

Old passwords stop working for new visitors. People who already unlocked an item on their
device keep that copy until they click **Lock again** or clear their browser data.
After a rebuild, the dashboard asks for the password again.

### Add a new company profile PDF
1. Put the PDF in a folder, e.g. `[7]Profile_Company_X/X.pdf`.
2. Add an item to `config.json` with `"kind": "slides"`, `"pdf": "<path>"` and
   `"source": "build/decks/<id>"`.
3. `.venv/bin/python tools/render_profiles.py <id>`, then `node tools/build.mjs`.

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
# open http://localhost:8000
```
Locked items only open over `http://localhost` or HTTPS (GitHub Pages), not from a `file://` link.

## Publish to GitHub Pages (later)
```bash
git init && git add . && git commit -m "Dashboard"
gh repo create <name> --public --source . --push      # or create the repo on github.com
```
Then go to repo **Settings → Pages → Deploy from a branch → `main` / `/docs`**.

## How the lock works
- `tools/build.mjs` packs each locked item into a single file `docs/vault/<id>.bin`.
  It is encrypted with AES-256-GCM, using a key made from the group password with PBKDF2-SHA256
  (250,000 rounds). Nothing readable from a locked item is pushed to GitHub.
- In the browser, the correct password decrypts the item into this browser's storage.
  A service worker (`sw.js`) then serves it at `v/<id>/…`.
- The lock is only as strong as the password. Use long passwords.
- Anyone you give the password to can save or copy what they see.
