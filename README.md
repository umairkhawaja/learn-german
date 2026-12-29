# Learn German

An installable, offline German trainer for an A1 to B1 course: about 3,300 words checked
against *Die neue Linie 1* (Klett), 455 everyday chunks, full conjugation and declension
tables, spaced repetition and an A1–B1 grammar reference. Vite + React, no backend required:
all data is bundled and progress is stored on the device (with optional cloud sync, below).

## How you practise

| Section | What it is |
| --- | --- |
| **Practice → Cards** | The landing view. A flashcard deck across nouns, verbs, adjectives and grammar: words due for review first, then new ones with the exam words ahead. A card marked *Again* comes back in the same deck. Deck options: due only, refresh mastered words, word types, English side first. |
| **Practice → Quiz** | One word type at a time: translation, article, plural, Partizip II, haben/sein, comparative, case effect, **listening** and **type it**. Missed words are asked again at the end of the round. |
| **Practice → Chunks** | Whole Redemittel and Nomen-Verb-Verbindungen, learned as units (A2+). |
| **Practice → Drills** | **Case endings** declines article + adjective + noun through any slice of case × gender × article, with a weak-spot grid. **Spot the case** asks for the case of a phrase in a real sentence. **Word order** rebuilds a scrambled sentence. |
| **Words** | The whole bank, searchable in both languages (umlauts optional), by topic and status, including *Exam words*. |
| **Grammar** | The Spickzettel: cases, tenses, word order, prepositions and Stolperfallen. |
| **Notes** | Your own Notion pages, read live (optional, see the proxy setup below). |
| **Progress** | Practice days, mastery by level and word type, sync, backup and reset. |

### When a word counts as mastered

A right answer earns a star only when the word was due, and the waits are 1, 3 and 7 days, so
four stars mean it was still there about two weeks later. A wrong answer costs a star and makes
the word due at once. Mastered words leave practice for good unless you deal a *Refresh mastered*
deck, which offers them again after 16 days or more. Words that are waiting do not block new ones.

## Design rules

`src/config/theme.js` holds the tokens, `src/styles.css` the classes, `src/components/ui.jsx`
the shared components. **Colour means grammar**: blue, pink and green are der, die and das, and
the case colours are the cases. Anything you can press or that shows progress is gold, right is
teal, wrong is red. German words are set in Barlow Semi Condensed so long compounds fit a phone.

## Working on the data

`public/data/*.json` is the dataset and is fetched at runtime, so adding words needs no rebuild.

Every entry has a level (`lvl`). Two optional fields come from the cross-check with the official
word lists of *Die neue Linie 1* A1, A2 and B1: `dnl` is the first book that teaches the word, and
`core: 1` marks what those lists print in bold as required exam vocabulary. `lvl` is the earliest
level at which the course or the Goethe lists teach the word. `fr` is how often Germans use the
word, all its forms counted together (Zipf scale: 6 = once per 1,000 words, 3 = once per million).
Cards, Quiz and Words show the most useful words first: `usefulness` in `src/engine/quiz.js` adds
`fr` to a bonus for exam words, course words and earlier levels. After adding words, run
`pip install wordfreq && python3 scripts/add-frequency.py`. The counts come from
[wordfreq](https://github.com/rspeer/wordfreq) by Robyn Speer (data CC BY-SA 4.0). Nouns for people carry the feminine
in `f` instead of a second card. Not in the bank on purpose: English loanwords, words that are the
same in English, country and language names, and one-off compounds. The full list with reasons is
`scripts/data/removed-words.json`, and the validator fails if one of them returns.

```bash
npm run data:check     # also runs automatically before every build
npm test               # spacing, decks, typed answers, every quiz mode
```

It enforces one category per headword (progress is keyed `<category>:<word>`, so a
duplicate is two separate words to the engine), complete example sentences, real
comparatives, correct du/ihr endings, reflexive pronouns present in reflexive
conjugations, and valid level codes.

The one-shot repair scripts that brought the data to that state are kept in
`scripts/` — each reports before it writes and is safe to re-run:

| Script | What it fixed |
| --- | --- |
| `fix-reflexive-verbs.mjs` | 39 reflexive verbs conjugated without their pronoun |
| `fix-verb-conjugations.mjs` | six verbs with wrong endings or a mangled separable prefix |
| `fix-adjectives.mjs` | withdraws blindly generated comparatives; tags non-adjectives |
| `fix-truncated-examples.mjs` | 271 example sentences clipped mid-phrase |
| `fix-phrase-notes.mjs` | English usage notes filed as German examples |
| `dedupe-across-categories.mjs` | 137 headwords living in two or three category files |
| `fix-other-wordclasses.mjs`, `fix-noun-topics.mjs` | topic and word-class buckets |

## Where the drill exercises come from

None of the Drills content is written by hand, so none of it can be made up:

- **Kasus-Drill** questions are computed by `src/engine/kasus.js` from the
  standard declension tables (definite article, ein-word endings, weak / mixed /
  strong adjective endings, the fixed case of each preposition, the standard
  contractions am/im/ins/zum/zur/vom/beim) applied to the nouns in `nouns.json`.
  A noun is only used when every form is certain — n-nouns (der Student),
  mixed nouns (der Name), adjectival nouns (der/die Deutsche) and masculine or
  neuter nouns in -s (der Bus) are left out. `scripts/check-kasus.mjs` holds
  the engine to textbook paradigms (der neue Tisch, einem neuen Tisch, neuer
  Tische, ins neue Buch …) and runs in `npm run data:check`, so a build with a
  wrong ending fails.
- **Echte Sätze** and the "Echte Sätze" half of **Satzbau** come from the
  [Universal Dependencies German PUD treebank](https://github.com/UniversalDependencies/UD_German-PUD)
  — 1,000 real news and Wikipedia sentences with human English translations
  and hand-checked annotation (text and translations CC BY-SA 3.0, © Google).
  The case question's answer is that annotation, kept only where it agrees
  with the article's own form in the declension tables above.
- The rest of **Satzbau** is the app's own German — English example sentences;
  the answer is the sentence as written.

`public/data/satzbau.json` and `public/data/kasus-echt.json` are generated:

```bash
git clone --depth 1 https://github.com/UniversalDependencies/UD_German-PUD /tmp/pud
npm run exercises:build -- /tmp/pud/de_pud-ud-test.conllu
```

Re-run it after changing example sentences so Satzbau picks them up.

## Requirements
- Node.js 18+ and npm.

## Run locally (development)
```bash
npm install
npm run dev        # opens a local dev server with hot reload
```

## Build for production
```bash
npm run build      # outputs static site to ./dist
npm run preview    # serve ./dist locally to test the production build
```

## Deploy (any static host, HTTPS required for PWA)
Upload the contents of `dist/` to any of:
- **Cloudflare Pages** / **Netlify** — drag-and-drop `dist/`, or connect the repo (build cmd `npm run build`, output `dist`).
- **GitHub Pages** — push the repo and serve `dist/` (e.g. via an action or the `gh-pages` branch).
  - `base: "./"` is already set, so assets load correctly under a project subpath
    (`username.github.io/learn-german/`) as well as at a domain root.

## Install on iPhone
1. Open the deployed **https** URL in **Safari**.
2. Tap **Share → Add to Home Screen → Add**.
3. Launch from the home-screen icon: full-screen, offline, with its own storage.

## How it works (architecture)
The app is modular — composition lives in `src/App.jsx`, everything else is split out:
- `src/config/` — the **extension cores**:
  - `levels.js` — the CEFR level registry. **Add a level = one row here** + tag data with its code.
  - `categories.jsx` — the word-type registry. **Add a category = one descriptor** + a `public/data/<key>.json`.
  - `theme.js` — colour/font design tokens.
- `src/engine/` — `progress.js` (persistence + spaced-repetition schedule), `quiz.js` (question building, chunk/session/deck pickers, due counts), `activity.js` (daily tally, streak, goal), `useCloudSync.js`, `useDriveSync.js`.
- `src/components/` — `Header` (with the phone tab bar), the views, the reusable `QuizRunner` and `Flashcard`, shared `ui` components, and `detail` card-backs.
- `public/data/*.json` — the dataset. **Add words here**; tag entries with `lvl:"A2"` etc. (no `lvl` → A1). No rebuild needed — fetched at runtime.
- `src/storage.js` — progress persistence via **IndexedDB** (`idb-keyval`).
- `src/speak.js` — German text-to-speech (Web Speech API).
- `src/backup.js` — export/import progress; uses the iOS **Share sheet** ("Save to Files") with a download fallback.
- `src/driveSync.js` — optional Google Drive sync (see below).
- PWA manifest + service worker are generated by `vite-plugin-pwa` (offline precache, auto-update).

## Notes on iOS storage
iOS may clear an unused PWA's storage after ~7 days. Mitigations are built in:
- IndexedDB + a `navigator.storage.persist()` request on startup.
- Installing to the home screen reduces eviction.
- **Progress → Sync and backup** exports your progress; a "Last backup N days ago" nudge
  appears (amber after a week). Export occasionally and you're safe — restore re-imports it.

## Google Drive sync (cross-device persistence)
Progress can sync to a hidden file in your own Google Drive (`appDataFolder` — not visible
in your normal Drive UI, not shared with anyone). This is implemented in `src/driveSync.js`
using Google Identity Services (OAuth, no client secret needed for static sites) and the
Drive REST API directly via `fetch`.

**One-time setup (you, the developer):**
1. Go to the [Google Cloud Console](https://console.cloud.google.com/) → create a new project
   (or reuse one).
2. **APIs & Services → Library** → enable the **Google Drive API**.
3. **APIs & Services → OAuth consent screen**:
   - User type: **External**.
   - Add your own Google account as a **test user** (or publish the app — `drive.appdata`
     is a non-sensitive scope and usually doesn't require verification, but test mode is fine
     for personal use).
4. **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized JavaScript origins**: add `https://umairkhawaja.github.io`
     (and `http://localhost:5173` for local dev, if desired).
   - No redirect URIs needed (token-client flow, not redirect flow).
   - Copy the generated **Client ID** (`....apps.googleusercontent.com`).
5. Paste it into `src/driveSync.js`:
   ```js
   const CLIENT_ID = "YOUR_CLIENT_ID.apps.googleusercontent.com";
   ```
6. Rebuild and deploy (`npm run build`, push `dist/`).

**Using it (the user):**
- Open **Progress → Sync and backup → Import from Google Drive**, sign in, grant the
  "see, create, and delete its own configuration data" permission (this is the
  `drive.appdata` scope — Drive can't see or touch your other files).
- After connecting, the app auto-syncs in the background: it pulls + merges remote
  progress on load, and pushes local progress when you switch tabs or close the app.
- **Sync now** forces an immediate pull-merge-push. **Disconnect** revokes local
  access (does not delete the Drive file).
- Merge strategy: for each word, whichever side (local vs. Drive) has more total
  attempts wins (ties broken by higher mastery) — so two devices can be used
  interchangeably without losing progress.

## Cloud sync (durable, login-free — the primary channel)
Google Drive sync works but has two rough edges: its OAuth token expires roughly
hourly and can't refresh without a fresh sign-in ("keeps disconnecting"), and
because progress ultimately lives in IndexedDB, iOS's ~7-day PWA storage eviction
can wipe local mastery so mastered words reappear in the deck until you reconnect.

Cloud sync fixes both by storing progress on a **Cloudflare Worker + KV** store,
reached with a **secret key baked into the build** — no login, ever, and it
survives storage eviction. On load the app pulls the cloud snapshot, merges it
with local, and pushes back; it does the same when you leave or return to the app. This is now the
primary sync channel; Drive is kept only to import an old snapshot once.

**One-time setup (developer):**
1. Create the KV namespace:
   ```bash
   npx wrangler kv namespace create PROGRESS_KV
   ```
   Copy the printed `id` into `wrangler.toml` (the `kv_namespaces` block).
2. Set the secret key allowlist (comma-separated; one long random string is fine
   for personal use):
   ```bash
   npx wrangler secret put SYNC_KEYS
   ```
3. Deploy the Worker (uses `wrangler.toml`, which targets `worker/progress-sync.js`):
   ```bash
   npx wrangler deploy
   ```
   The existing Notion proxy deploys separately and is unaffected.
4. In `.env.local` (see `.env.example`) set:
   ```
   VITE_SYNC_URL=https://deutschmeister-progress-sync.<subdomain>.workers.dev
   VITE_SYNC_KEY=<one of the keys you put in SYNC_KEYS>
   ```
   Rebuild and deploy the app (`npm run build`, push `dist/`).

**Using it:** nothing to do — when `VITE_SYNC_URL` + `VITE_SYNC_KEY` are set, the
**Progress → Sync and backup** panel shows the last sync and syncs
automatically. To bring your existing progress over, connect Google Drive once
under the same panel — it imports the latest Drive snapshot and seeds the cloud
store; after that you can ignore Drive.

**Merge strategy** is shared with Drive: per word, whichever side has more total
attempts wins (ties → higher mastery); the force-mastered `skip` flag is sticky.

**Endpoints** (`worker/progress-sync.js`): `GET /progress` and `PUT /progress`,
both gated by the `X-Sync-Key` header. The KV entry is namespaced by a SHA-256
hash of the key, so the raw secret never appears in a key name.

## Updating
After deploying a new build, the service worker auto-updates the installed app on next launch.
