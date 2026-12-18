# DES · Company website + Members Area

A GitHub Pages site with two parts:

- **Public company website** (`/`): Dynamic Engineering Steels: about, services, projects,
  workshop, team, customers and contact. Anyone can see it.
- **Members Area** (`/portal/`): the **Login** button. Lectures / TP for **students**. Each student logs in
  with their **own username and password** and sees only the lectures you gave them. Items can be
  **🔒 Locked** (AES-256 encrypted) or **🔓 Unlocked** (open to anyone with the link).

## Folder layout

| Path | What | Pushed to GitHub? |
|---|---|---|
| `[1]…[6]…/` | Your original lectures and PDFs | **No** (private) |
| `private/` | Student logins (`students.json`) and lecture keys (`keys.json`) | **No** |
| `build/` | Photos extracted from the PDFs | **No** |
| `config.json` | List of items, with `locked: true/false` | Yes |
| `website/` | Public DES website: `index.html`, `style.css`, `main.js`, `img/` | Yes (public) |
| `site/`, `tools/` | Members Area code, build script, student admin (`tools/admin.mjs`) | Yes |
| `docs/` | **The published website** (built output) | Yes |

## Everyday use

### Edit the public website
Edit `website/index.html` (text), `website/style.css` (look) or add photos to `website/img/`.
Then run `node tools/build.mjs` and push. Everything in `website/` is public.

### Manage students and DES staff (admin)
```bash
node tools/admin.mjs        # then open http://localhost:8100
```
- **+ Add account**: choose **Student** or **DES staff**, enter the name, pick the items
  (or *All student lectures* / *All staff items*, which also covers items added later). A password is
  generated and a **Login card** is shown: copy it and send it to the student (e.g. by Telegram).
- **Edit / New password / Disable / Remove** a student at any time.
- Click **Publish** to rebuild and push. Changes reach students about a minute later.
- Removing or disabling a student gives their lectures new keys, so their saved copy stops working.

The admin runs only on this Mac. Back up the `private/` folder: it is the only copy of the logins.

### SCADA Dashboard (DES staff)
`[8]SCADA_Dashboard/` (private, like the lectures) is a simulated SCADA for the dryer + cyclone line:
`index.html` (screen) and `sim.js` (process model). It is the `scada-dust-line` item in `config.json`,
group `staff`, so only staff accounts see it. All values are simulated.

### Lock or unlock an item
1. In `config.json`, set `"locked": true` or `"locked": false` for the item.
2. Rebuild: `node tools/build.mjs` (or Publish in the admin), then push.

### Add a new lecture or TP (e.g. `[2]Machine_learning_Lectures`)
1. The folder needs an `index.html` as its start page.
2. Add an item to `config.json` with `"group": "student"`, `"kind": "lecture"` (or `"tp"`),
   and `"source": "[2]Machine_learning_Lectures"`. To publish one chapter of a course, add
   `"chapter": "[02]"`: only `assets/` and the folder starting with `[02]` are packed, with its own start page.
3. Give it to students in the admin (students with *All student lectures* get it automatically), then Publish.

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
- `tools/build.mjs` packs each locked item into one file `docs/portal/vault/<id>.bin`, encrypted with
  AES-256-GCM and its own random key (kept in `private/keys.json`).
- `docs/portal/accounts.json` holds, for each student, the keys of *their* lectures, encrypted with a key
  made from their password (PBKDF2-SHA256, 250,000 rounds). Usernames are stored only as hashes.
- In the browser, the right username and password unlock those keys; the lecture is decrypted into this
  browser's storage and a service worker (`sw.js`) serves it at `portal/v/<id>/…`. **Log out** clears it.
- A lecture's key changes when someone loses access to it, so removed students can't open new versions.
- A login is only as strong as its password, and anyone you give access to can copy what they see.
