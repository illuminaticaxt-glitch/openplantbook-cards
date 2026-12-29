# 🌿 OpenPlantbook Cards for Home Assistant

<p align="center">
  <img src="logo.png" alt="OpenPlantbook Cards — a leaf growing out of an open book" width="128">
</p>

Two polished Lovelace cards for the [OpenPlantbook](https://open.plantbook.io/) plant database —
a **mini wiki** with search, detail view, history, favorites and a personal plant
**library 🌱** with local-first search and optional AI translation, plus a
**plant card** that opens a care modal on click — since v6.2 optionally with a
**random plant mode** (plant of the day / interval / every load) and a 📋
**copy button** that pastes the whole plant as one plaintext block.

Single-file JavaScript · no dependencies · no build step · no server · no API key
in the frontend · works fully offline with cached data.

Since v6.4 a **care text injector** translates the care hints of Olen's
[Flower Card](https://github.com/Olen/homeassistant-plant) in the browser —
without forking his integration or card, using the wiki's shared translation
cache and optionally AI. It is **explicitly opt-in** since v6.8.1
(`inject_translations: true`, default off — see the Care Text Injector
section below).

---

## ✨ Features

### 1. `custom:openplantbook-wiki-card` — Mini-Wiki
- 🔍 **Search bar** with live results from the OpenPlantbook integration
- 📄 **Detail view**: image, metrics table (soil moisture/EC, temperature, air
  humidity, light), all care texts
- 🕐 **History** of search terms only (two-stage inline delete confirmation,
  no `window.confirm`)
- ⭐ **Favorites** with heart toggles in search results and library
- 🌱 **Library**: full data snapshots of every plant you open (botanical name,
  editable display name, image, ALL care texts, ALL measurements, common
  names, timestamp). Stale badges via `library_refresh_days`, per-entry and
  global ⟳ refresh, rename with inline edit. The library is NEVER deleted
  automatically — it is user data.
- 🔎 **Local-first search**: the library is searched FIRST (case-insensitive
  substring over display name, common names, botanical name); local hits show
  up on top with a 🌱 badge, merged with API results without pid duplicates
- 🔌 **Inject button (v6.7)** in detail view + info modal: translates the care
  texts of the opened plant into the currently selected language (cache first,
  else AI) and injects them into Olen's Flower Cards (`plant.*` entities with
  `care_*` attributes) — with feedback naming the entities it hit
  ("✓ DE · cache → plant.geldbaum_mama"). Visible automatically once the care
  injector is loaded (`inject_button: true|false` overrides)
- ⏱ **Translation watchdog (v6.7):** a hanging agent can no longer leave the
  ⏳ state forever — after 120 s a visible timeout error appears and retrying
  stays possible (⟳ is always there)
- 📜 **Scroll-stable lists (v6.7.1):** the library/favorites/history/search
  list keeps its scroll position — re-renders triggered by frequent HA state
  changes no longer snap the list back to the top (identical content is not
  rebuilt at all; real changes restore the scroll offset)
- 🩺 **Inject verification (v6.7.1):** after every 🔌 inject the card reads the
  path back (`hass.states` → `care_*` of the plant entity — exactly how Olen's
  Flower-Cards get their texts) and reports „🌼 Flower-Card-Pfad ✓ aktiv“ or
  „⚠ … ✗ inaktiv“ (details in the browser console, F12)
- 🤖 **AI translation** of care texts + `common_names` (vernacular names) via
  your Home Assistant conversation agent (Ollama, OpenAI, etc. — anything that
  answers `conversation/process`):
  - two-stage tolerance for small models (strict JSON → line format fallback)
  - `/no_think` hard-wired in both prompts (no reasoning loops on Qwen3 & co.)
  - translation caching per plant+language (ALL languages live side by side in
    the cache), ⟳ "translate again" force button — **always visible** since
    v6.7 (rectangular frame like the plant-card buttons, blue arrow SVG; it
    used to appear only after a cache-origin translation, which felt like a
    dead first click)
  - **cache badge (v6.7):** a subtle "✓ from cache (DE)" note proves the shown
    translation came from the cache — no LLM call was needed. Cached
    translations apply instantly on open and on language switch (no button
    press); ⟳ only forces a fresh AI translation when YOU want one
  - **partial-safe (v6.2):** if the model only returns common names (no care
    texts), the entry is marked `partial` and the care area shows "Translation
    incomplete (missing: …)" — the translate button (and ⟳) then request ONLY
    the missing fields instead of discarding everything
  - `translate_auto` opt-in
- 🌐 **UI language**: `auto | ru | de | zh | en | fr | es | pt`, runtime
  dropdown, persisted in the browser. The plant display name follows the UI
  language without reload (renamed entries stay sacred).
  **Language priority (v6.2.1): explicit dropdown choice > `language`
  (config/YAML) > `auto` = SYSTEM language (browser/OS via
  `navigator.language` → HA UI language → en).** Since v6.3 the option is
  simply labelled "🌐 Auto" (no resolved-language suffix; the tooltip still
  explains the priority); choosing "🌐 Auto" deletes the stored runtime
  choice so the config value — then the system language — takes effect again.
  The editor warns when a runtime choice is stored in the browser.
  **Content follows the language switch without pressing Translate (v6.3):**
  a fresh cache hit for `pid|language` is applied at render time (detail
  view, modal, `show_care`). Missing translations fall back to the ORIGINAL
  API data as a hard, permanent fallback — marked by a subtle
  "(not yet translated – original data)" note.
- 📋 **Copy button (v6.2)**: copies the plant as ONE plaintext block (UTF-8,
  pasteable into any text editor/note chat): display name (botanical), common
  names, care texts with language note (translated when available, otherwise
  original), optimal conditions (min–max + unit per measurement), image as a
  URL text line, source + date + language. Works in insecure contexts
  (`http://192.168.x.x`) via a `document.execCommand('copy')` fallback with
  visible feedback ("✓ Copied"). No API calls. Config: `show_copy_button`
  (default on).
- 🗑 **Data-cache clear button** (searches, translations, names — user data
  untouched), two-stage confirmation
- 🎛 **Visual editor** (config form with German help texts, agent dropdown
  filled from all `conversation.*` entities)
- ⚡ **Caching** in browser localStorage (search results, translations, names)
  — saves API calls and LLM tokens
- 💾 **Library export/import (v6.5)**: library + favorites + translations +
  common names as one JSON file — export from one device/browser, import on
  another (merge: the newer entry wins; renamed entries keep their display
  name). localStorage is per device/origin; this bridges browser switches,
  device changes and storage resets.
- 🔄 **Refresh-all (v6.5)**: the library view reloads every entry on demand
  (SVG ⟳ icons, `cache: false` — a real refetch, not the integration's 24-h
  cache); each entry also has its own ⟳.
- ⏳ **Rate-limit cooldown (v6.5)**: after an HTTP 429 ("throttled", the API
  recovers after ~1 min) the card blocks API calls for 90 s and shows a
  subtle blue hint instead of an error wave; the search retries automatically
  when the cooldown expires.
- 🌱 **Automatic library restore (v6.6)**: the library used to be browser-local
  (localStorage) — empty on every new browser/device. Now the card fills
  missing library entries automatically from the `openplantbook.*` species
  entities **on your HA server** (they carry the full plant data: care texts,
  measurements, image URL, common names). Runs on every hass update and when
  opening the library tab. Existing entries are never overwritten; deleted
  entries carry a tombstone (`library_removed`) so seeding never revives them
  (deliberately reopening clears it; export/import carries tombstones).
  Favorites and AI translations stay browser-local (they have no server-side
  anchor) — use Export/Import for those.

### 2. `custom:openplantbook-plant-card` — Plant card
- Image + title, click opens a modal with description and care tips
  (± AI translation, same code path as the wiki card) plus the 📋 copy button
- Clicking also creates a library entry; in `fixed` mode the card title
  becomes the editable display-name default
- 🎲 **Random mode (v6.2, opt-in):** `plant_mode: daily | interval |
  every_load` rolls a plant using weighted random letters (botanical genus
  letter statistics from the GBIF dataset, `data/letter-frequencies.json`)
  via the existing search path — with roll history (last ~20 pids, fresh
  entries preferred), a library entry per roll and state namespaced per card
  config (two plant cards never overwrite each other). `fixed` (default) =
  the previous behavior: no roll, no state writes.
  **Note:** `auto_translate` consumes LLM tokens, and every new species =
  one new API call (the integration caches 24 h) — mind the rate limit.
  Since v6.3 every roll uses a **valid 3-character alias** (letter + weighted
  continuation pair from GBIF genus data) — the API minimum is 3 characters.
- 🎲 **Manual random button (v6.5):** a dice icon next to ⟳ triggers a fresh
  roll on demand — in `fixed` mode the roll is temporary, so the next load
  shows the configured species again (no state write).
- 🔁 **Refresh that really refreshes (v6.5):** ⟳ now calls
  `openplantbook.get` with `cache: false` (before it could only read the
  integration's 24-h cache → it looked like a no-op), with a busy spinner
  while loading; the retry button after an error forces a fresh load too.
- 🩺 **Care hints on the card (v6.3, opt-in):** `show_care` renders the care
  texts right under the image — translated from cache when available for the
  current UI language, otherwise the original API data (hard fallback).
- ⚠️ **Visible errors + retry (v6.3):** any service failure (search/get) or
  a plant entity that never arrives (e.g. invalid species → 404 → the
  integration returns `{}` without error) now shows an error message with a
  retry button instead of an endless "loading/picking…" state.

### 3. `openplantbook-care-injector.js` — Care Text Injector for Olen's Flower Cards (v6.4)

Olen's [Plant Monitor](https://github.com/Olen/homeassistant-plant) Flower Cards
(`flower-card`, `flower-care-card`, `flower-care-agenda`) render their care hints
from the plant entity's `care_*` state attributes. Those texts come from the
OpenPlantbook API and are always English: the API's `lang` parameter translates
only the common name (`alias`), never the care texts, and public plants cannot
be edited upstream (`plant/update` clones them into your own profile). There is
no way — in card, integration or API — to change the language of the care hints.

The injector translates those attributes **in the browser, at read time** — no
fork of Olen's integration or card, no backend changes:

- **Shared translation cache:** everything you translate in the wiki card (AI
  or manual) shows up in the Flower Cards immediately — and vice versa (AI
  translations triggered by the injector land in the wiki cache and show up in
  the wiki card).
- **AI translation (optional):** `conversation/process` with the same two-stage
  tolerance as the wiki card (`/no_think`, JSON → line-format fallback,
  `partial`/`missing`-compatible cache entries, 15 min failure cooldown).
- **Offline dictionary:** exact-match overrides (`dictionary`) — shareable as
  community starter packs.
- **Zero side effects:** the original entity state stays English (automations,
  history, logbook untouched); only readers of `care_*` via `hass.states` see
  the translation — which is exactly how Olen's Flower Card family reads it.
- **Live language:** follows the wiki card's language choice (incl. runtime
  dropdown) without reload; `uninstall()` undoes everything.
- **Self-healing install (v1.2):** the wiki card re-checks `ensureInstalled()`
  on EVERY hass update — if the one-shot install at script load ever failed
  (or the frontend swapped the hass object), the proxy is re-installed
  automatically instead of staying dead for the whole session.
  `stats()` reports `proxyActive` / `installError` for diagnosis.
- **🔌 Explicit inject button (v1.1, with wiki card v6.7):** the wiki card's
  detail view + modal get a "🔌 Inject" button — it translates the opened
  plant's care texts (cache → AI), writes them to the shared cache and calls
  the injector's new `refreshNow()`, so the Flower Cards update IMMEDIATELY
  (no waiting for the 30 s poll). Language = the runtime dropdown choice.

It does **not** activate on its own. With a wiki card on the dashboard it only
activates when you explicitly opt in with `inject_translations: true` (opt-in,
default off since v6.8.1; previously it was on by default). It can also run
standalone without any wiki card — see the configuration section below.

**What enabling it changes in the browser (why it is opt-in):** installing
the injector replaces the shared frontend `hass.states` property with a
getter that returns a `Proxy`, so every card and dialog in that browser
sees rewritten `care_*` attributes on read, and it patches
`Storage.prototype.setItem` / `removeItem` for the whole frontend to notice
wiki-card cache writes live. The original entity state is never changed and
`uninstall()` (or switching `inject_translations` back off) restores both.
Only enable it if you actually want Flower Cards on the dashboard to show
translated care hints.

---

## 📦 Prerequisites

1. **Integration:** [Olen/home-assistant-openplantbook](https://github.com/Olen/home-assistant-openplantbook)
   — provides the services `openplantbook.search` / `openplantbook.get` and the
   entities (`openplantbook.search_result`, `openplantbook.<plant>`).
   The integration queries the [OpenPlantbook API](https://open.plantbook.io/)
   (plant database + images). Note: the integration sends your Home Assistant
   language with requests (option "Send Home Assistant language", default on,
   integration v1.4.0+); search-result names come back in English — the cards
   localize via the library display name and AI-generated common names.
2. **Optional — for AI translation:** any Home Assistant **conversation agent**
   (e.g. an Ollama conversation entity). Without one, everything except
   translation works normally. The cards NEVER send sampling parameters to the
   model — that stays under your server-side control.

---

## 🚀 Installation

### Via HACS (recommended — default catalog)
1. Open **HACS** and search for **"OpenPlantbook Cards"** (Frontend).
2. Download / install **OpenPlantbook Cards** and pick the latest release.
3. Restart Home Assistant (or hard-refresh the frontend).
   Newer HACS versions register the Lovelace resource automatically; otherwise
   add it manually under *Settings → Dashboards → ⋮ → Resources*:
   URL `/hacsfiles/openplantbook-cards/openplantbook-wiki-card.js`,
   type **JavaScript Module**.

### Via HACS as a custom repository (alternative)
If you cannot find it in the default catalog (e.g. on an older HACS
install), add it manually instead:
1. HACS → ⋮ → **Custom repositories** → add
   `https://github.com/illuminaticaxt-glitch/openplantbook-cards` with category
   **Dashboard** → Add.
2. Install **OpenPlantbook Cards**.
3. Restart Home Assistant (or hard-refresh the frontend).

### Manual
1. Download `openplantbook-wiki-card.js`.
2. *Settings → Dashboards → ⋮ → Resources → Add Resource*:
   URL `/local/community/openplantbook-cards/openplantbook-wiki-card.js`
   (or your own path), type **JavaScript Module**.
3. Hard-refresh (Strg+Shift+R).

> ⚠️ If you previously installed an older version as a raw resource, REMOVE the
> old resource first — identical card names can only be registered once. The
> card warns loudly in the browser console when an old resource is still around.

### Verify the loaded version
Browser console: `window.__openplantbookVersion` must show the current version
(e.g. `"6.8.2"`), and the console must print
`OpenPlantbook-Wiki-Cards v6.8.2 geladen` (injector: `🌐 Care-Inject v1.2.0` in
the console / `window.__openplantbookCareInjector.version`).

---

## ⚙️ Configuration

### Wiki card — all options (all optional except `type`)

```yaml
type: custom:openplantbook-wiki-card
title: Pflanzen-Wiki
species_helper: input_text.pflanze
language: auto
cache_days: 30
history_max: 30
query_min_len: 3
library_refresh_days: 30
library_langs: [de, ru]
agent: conversation.gemma3fix
translate_auto: false
inject_translations: true  # opt-in (default: off) — see table below
inject_button: auto
show_copy_button: true
```

| Option | Default | Description |
|---|---|---|
| `title` | `Pflanzen-Wiki` | Free card title |
| `species_helper` | – | e.g. `input_text.pflanze` — open an external plant on click (value is treated like a search-result click → also lands in the library) |
| `language` | `auto` | `auto \| ru \| de \| zh \| en \| fr \| es \| pt`. Only the DEFAULT for auto mode. Priority (v6.2.1): **dropdown choice > `language` (here) > `auto` = system language (browser/OS → HA UI → en)**. The dropdown choice is stored in the browser (`opb_wiki_lang`); choosing "🌐 Auto" in the card dropdown deletes it so this value (then the system language) takes effect |
| `cache_days` | `30` | Data cache in days. Applies ONLY to searches, translations and names. `-1` = never expire, `0` = data cache off. Favorites, history and library are USER DATA and are never deleted by `cache_days` |
| `history_max` | `30` | Max search terms in history. `0`/`-1` = unlimited (visual limit 200 + scroll) |
| `query_min_len` | `3` | Search terms enter history only if at least this long AND the search returned `count > 0`. `0` = no length check |
| `library_refresh_days` | `30` | Library entries older than this get a ⚠ "stale" badge. `0` = badge off. Entries are never deleted automatically |
| `library_langs` | – | Power users: YAML list of extra languages. Translation + common names are generated for EACH listed language in the background — one LLM request per language (costs tokens!). Valid: `ru de zh en fr es pt` |
| `agent` | system assistant | MUST be a conversation agent entity (domain `conversation`, e.g. an "Ollama Conversation" entity — NOT an "AI Task" entity!). `conversation/process` accepts no plain LLM/AI-task entities |
| `translate_auto` | `false` | Auto-translate care texts in detail/modal view when translatable |
| `inject_translations` | `false` | Opt-in since v6.8.1 (default off; previously on by default): only with `true` does the wiki card load and install the care text injector, translating Olen's Flower Card care hints on the same dashboard (shared `hass.states` Proxy + `Storage.prototype` patch — see the Care Text Injector section). Uses the shared translation cache + optionally AI via `translate_auto` — details: header of `openplantbook-care-injector.js` and the section below |
| `inject_button` | `auto` | 🆕 v6.7: the 🔌 button in detail view + modal (translate care texts of the opened plant and inject them into the Flower Cards). `auto`: shown whenever the care injector is loaded (needs `inject_translations: true` or the standalone injector card); `true`: always shown; `false`: hidden |
| `show_copy_button` | `true` | Show the 📋 copy button in detail view/modal (copies one plaintext block; `execCommand` fallback for insecure contexts) |

> **Removed in v6:** `initial_query` (prefilled start search). Existing cards
> with `initial_query` keep working: the field is silently ignored (no error,
> no search) and disappears when saved via the visual editor.

### Plant card

```yaml
type: custom:openplantbook-plant-card
species: diphylleia grayi
title: Meine Diphylleia
image_height: 160
language: auto
agent: conversation.gemma3fix
translate_auto: true
# v6.2 random mode (all opt-in, defaults = previous behavior):
plant_mode: fixed          # fixed | daily | interval | every_load
interval_hours: 24        # only with plant_mode: interval
min_roll_minutes: 10      # only with plant_mode: every_load
auto_translate: false     # translate after each roll – consumes LLM tokens!
show_translate: true
show_lang_selector: true
show_image_refresh: true
show_copy_button: true
show_care: false          # v6.3: care hints under the image (opt-in)
```

| Option | Default | Description |
|---|---|---|
| `species` | **required** | pid exactly as in the search results. In random mode it serves only as fallback and as config identity |
| `title` | species | Display-name default. In `fixed` mode it counts as a user choice (→ `renamed` marker); in random mode it is NOT applied to the rolled plant |
| `image_height` | `160` | Image height in px |
| `language` / `agent` / `translate_auto` | – | As in the wiki card; affects the modal |
| `plant_mode` | `fixed` | `fixed` = previous behavior (no roll, no state writes) · `daily` = re-roll on calendar-day change · `interval` = re-roll after X hours · `every_load` = roll only on a real (re)load (module flag + `min_roll_minutes` gap — never on every hass tick). The rolled plant lands in the library; roll history (last ~20 pids) prefers fresh species |
| `interval_hours` | `24` | Only with `plant_mode: interval` |
| `min_roll_minutes` | `10` | Only with `plant_mode: every_load`; minimum gap between two rolls |
| `auto_translate` | `false` | Trigger a translation of the UI language after each roll — **consumes LLM tokens** |
| `show_translate` | `true` | 🤖 translate button visible in the modal |
| `show_lang_selector` | `true` | Language dropdown on the card |
| `show_image_refresh` | `true` | ⟳ "refresh plant data" button on the card |
| `show_copy_button` | `true` | 📋 copy button visible in the modal |
| `show_care` | `false` | 🌱 v6.3 (opt-in): render care hints under the image — care texts in the current UI language (translated from cache when available, otherwise the original API data). i18n in all 7 languages + editor toggle |

> **API note:** the integration caches results for 24 h, but every NEW species
> triggered by a roll = one new API call — mind the OpenPlantbook rate limit
> when using aggressive random modes (`every_load`, short intervals).

### Care text injector (standalone)

Without a wiki card on the dashboard (or to cover dashboards that have none),
add the injector as a resource
(`/hacsfiles/openplantbook-cards/openplantbook-care-injector.js`) and place one
card per dashboard — it renders only a small status chip:

```yaml
type: custom:openplantbook-care-injector
language: auto                 # auto | ru | de | zh | en | fr | es | pt …
agent: conversation.gemma3fix  # optional: conversation agent for AI
ai: false                      # translate missing care texts in the background
domains: [plant]               # entity domains whose care_* attributes get translated
show_status: true              # small status chip on/off
poll_seconds: 30               # cache polling (0 = off; the setItem hook works live)
dictionary:                    # optional exact overrides (offline)
  "Drought-resistant; water when soil is dry.": "Trockenheitsverträglich; gießen, wenn die Erde trocken ist."
```

| Option | Default | Description |
|---|---|---|
| `language` | `auto` | Same priority as the wiki card: saved dropdown choice (`opb_wiki_lang`) > this value > system language |
| `agent` | system assistant | Conversation agent entity for AI translation (must be domain `conversation`) |
| `ai` | `false` | Background-translate missing care texts via `conversation/process` (**costs tokens**) — results land in the shared wiki cache |
| `domains` | `[plant]` | Only entities of these domains are intercepted |
| `show_status` | `true` | Small status chip (language, translated plants, AI status) |
| `poll_seconds` | `30` | Cache re-check interval; `0` = off (the `localStorage` write hook still propagates wiki translations live) |
| `dictionary` | – | Exact original → translation map (case-insensitive fallback); applied before cache/AI |

Diagnostics: `window.__openplantbookCareInjector.stats()` in the browser console;
`window.__openplantbookCareInjector.uninstall()` undoes everything.

---

## 💾 Data, caching & privacy

### Browser storage (always)

The card keeps a fast local mirror in the browser's localStorage:

| Key | Content |
|---|---|
| `opb_wiki_cache_v2` | `searches` + `translations` + `names` (data caches, expire via `cache_days` / 🗑 button) **and** `library` + `favorites` + `history` (user data, never auto-deleted) + `roll_history` (v6.2: last ~20 rolled pids, random mode) |
| `opb_wiki_lang` | Persisted runtime language selection (deleted by choosing "🌐 Auto" in the card dropdown) |
| `opb_plantcard_state` | v6.2: roll state of the plant card PER card config (`opb_plantcard_state`, namespaced by config signature — two cards never overwrite each other) |

### ☁️ Server cache (v6.8+, optional but recommended)

The local mirror is per browser — browsers that wipe data on close (private
mode, strict settings) lose everything, and a translation done on PC A never
shows up on PC B. With the tiny companion integration **`opb_cache`** the cache
also lives **on your HA server** (`.storage/opb_cache.json`) and is shared
cross-device:

- Pull on load + every 90 s: fresh translations/library/favorites/search
  results appear everywhere automatically — **no button press, no repeated
  LLM runs** (⟳ stays the only way to force a fresh AI translation).
- Every local change pushes to the server (debounced; plus an immediate flush
  when the tab is hidden/closed — important for wipe-on-close browsers).
- Merge is entry-wise, newer timestamp wins (both directions); search history
  merges as a union. Your existing browser data migrates to the server
  automatically on first run.
- **Install:** copy `integration/opb_cache/` from this repo into
  `<config>/custom_components/opb_cache/`, restart HA, then
  Settings → Devices & Services → Add Integration → **OpenPlantbook Cache**
  (one click, no form). Or add `opb_cache:` to `configuration.yaml`.
- Without the integration nothing changes (pure localStorage mode, no errors).
- Diagnostics: console prints `Server-Cache aktiv` and
  `window.__opbCacheSync.stats()` reports `mode`, pulls/pushes/errors.

No API key, no telemetry, no third party. The only outbound calls are the
standard Home Assistant ones: `openplantbook.search`/`get` via the integration,
optionally `conversation/process` for translations through YOUR agent — and
with `opb_cache` installed, the WebSocket cache API to YOUR server.

Cache migration between versions is automatic and lossless (user data survives
updates; cache key unchanged since v2 schema).

---

## 🛠 Troubleshooting

| Problem | Fix |
|---|---|
| Translations/favorites differ between PCs or vanish after a browser restart | Install the `opb_cache` integration (see „Server cache“ above) — the card then syncs everything through your HA server. Status: `window.__opbCacheSync.stats()` → `mode: "active"` |
| „🔌 Inject“ says Flower-Card-Pfad ✗ inaktiv | The care injector's states-proxy isn't active on this page — check the console (`[openplantbook-inject]` lines) and hard-refresh; v6.7.1+ re-installs it automatically on every hass update |
| Card doesn't render / editor missing | Old resource still registered → remove old resource in dashboard settings, hard-refresh. Console must show the current version log |
| `window.__openplantbookVersion` shows an old value | Browser cache or duplicate resource → swap resource + Strg+Shift+R |
| Console warns *"bereits registriert"* | Two resources with the same card name — remove the old one |
| Translation fails | Check the agent: must be a `conversation.*` entity. The console logs the concrete failure cause (stage 1 JSON vs stage 2 line format) |
| Care area says "Translation incomplete (missing: …)" | The model only delivered part of the fields. Click 🤖 Translate again: ONLY the missing fields are requested (existing ones are kept, no full re-translation). Old broken entries from ≤ v6.1 are recognized and repaired by the migration on load |
| Search finds nothing | Verify the integration (entity `openplantbook.search_result` exists, integration configured) |
| Card says "Could not load plant data" (v6.3 error + retry) | The species/pid is invalid — the API 404s and the integration returns `{}` without error. Use the pid EXACTLY as in the search results (e.g. `diphylleia grayi`, not just the genus name `diphylleia`), then press ⟳/Retry. The 15 s watchdog turns a silent hang into this visible error |
| Search hint "needs at least 3 characters" (v6.3) | The API rejects aliases shorter than 3 characters (HTTP 400). The card no longer sends them — local library results are shown instead |
| Library empty on a new browser/device (fixed in v6.6) | The library is per-browser (localStorage). Since v6.6 the card auto-restores entries from the server-side `openplantbook.*` entities — but only while those exist (they are created on fetch and removed when the integration's ~24-h cache expires). Favorites/AI translations are not restored — use the library's Export (⬇)/Import (⬆) for a full move |

---

## 🧪 Development & testing

The card is dependency-free vanilla JS (custom elements, shadow DOM, no Lit,
no build). The repo ships four test harnesses:

```
tests/test-v6-standalone.html   frozen v6.3.0 snapshot + full suite — 200/200 OK
tests/test-care-injector.html   care-text injector — 32/32
tests/test-v65-ui.html          v6.5 UI (icons, real refresh, random button,
                                rate-limit cooldown, export/import) — 27/27
tests/test-v66-library.html     v6.6 auto library restore (entity seeding,
                                tombstones, export/import merge) — 24/24
tests/test-v681-optin.html      v6.8.1 care-injector opt-in (default off,
                                explicit true installs, disable uninstalls,
                                multi-card) — 13/13
tests/test-v682-fetch.html      v6.8.2 opbFetch dedupe + rate-limit
                                cooldown (one attempt per plant) — see changelog
```

Open them in any browser (headless Edge with `--virtual-time-budget` works
too) — they embed the card code (v6.5 harness loads the live
`openplantbook-wiki-card.js`), stub the Home Assistant API (`hass`,
`callWS`, `callService`) and seed the cache, then write the results into
`<pre id="results">` (v6.5: `<div id="out">`). v6.3.0 suite: **200/200 OK** — editor
round-trip, focus stability, display-name language switching, common-names
search, force translation, cache clearing, `initial_query` removal, plus
v6.2: copy block + `execCommand` fallback, letter-weighting function, index
cap, roll history, partial migration, partial-flow acceptance test (RU names
+ EN care → one click → fully RU, exactly one request), roll flow (daily/
fixed/zero-hit fallback, namespaced state), v6.2.1: language priority
(dropdown choice > config/YAML > `auto` = system language via
`navigator.language`), anti-flicker select sync, plant-card editor
round-trip, the render-guard round-trip and the v6.2.1 zoom/style
regression checks — plus v6.3: language switch without translate button,
search minimum-length guard, visible service errors with retry, translate
busy-flag reset, random-alias validity (GBIF-derived continuations),
show_care rendering + editor toggle and the plant-card watchdog/retry.

---

## 📜 Changelog

See [CHANGELOG.md](CHANGELOG.md).

## 🙏 Credits

- Plant data & images: [OpenPlantbook](https://open.plantbook.io/) API
- Home Assistant integration: [Olen/home-assistant-openplantbook](https://github.com/Olen/home-assistant-openplantbook)
- Injection target (left untouched by design): [Olen/homeassistant-plant](https://github.com/Olen/homeassistant-plant) Flower Cards
- Card UI translations: ru, de, zh, en, fr, es, pt built in

## 📄 License

[MIT](LICENSE) — the logo (`logo.png`, `social-preview.png`) is part of this repo
and carries the same MIT license.
