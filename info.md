# OpenPlantbook Cards

<p align="center">
  <img src="logo.png" alt="OpenPlantbook Cards" width="96">
</p>

Two Lovelace cards for the [OpenPlantbook](https://open.plantbook.io/) plant database:

1. **OpenPlantbook Wiki Card** – mini wiki with search bar, detail view, history,
   favorites ⭐, a personal plant **library 🌱** (full offline snapshots with
   local-first search), KI translation of care texts + common names via your
   Home Assistant conversation agent, and a visual editor.
2. **OpenPlantbook Plant Card** – static plant card; click opens a modal with
   care tips (± translation). Optional `show_care` renders care hints right
   under the image.
   v6.3 highlights: content follows the language switch without pressing
   translate (cached translations apply instantly, original API data stays
   the hard fallback), the random mode rolls valid 3-character API aliases,
   service errors are visible with a retry button, and a 🌐-Auto dropdown
   without the resolved-language suffix.
3. **Care Text Injector** (v6.4) – translates Olen's Flower Card care hints
   (`care_*` attributes of the plant entities) in the browser at read time —
   without forking his integration or card. Shares the wiki translation cache
   (AI translations flow in both directions), optional offline dictionary.
   **Opt-in since v6.8.1:** only with `inject_translations: true` alongside
   a wiki card (default off), or standalone.

**v6.5 highlights:** the ⟳ refresh now bypasses the integration's 24-h cache
(`cache: false`, busy spinner — before it looked like a no-op), the plant card
gets a 🎲 manual "random plant" button, API rate limits (HTTP 429) trigger a
90-s cooldown with a subtle hint instead of an error wave, the library +
favorites + translations can be exported/imported as JSON across devices,
and the new blue SVG icons follow the HA Material Design Icons family.

**v6.8.1 highlights:** the care text injector is now explicit opt-in
(`inject_translations: true`, default off) — no more silent `hass.states`
Proxy / `Storage.prototype` patch when a wiki card is on a dashboard; see the
README Care Text Injector section. Install via HACS by searching for
"OpenPlantbook Cards".

**v6.8.0 highlights:** optional companion integration `opb_cache` (in this repo
under `integration/opb_cache/`) moves the card cache to your HA server
(`.storage/opb_cache.json`): translations, library, favorites and search
results sync across all devices/browsers – no more repeated LLM runs after a
browser restart, no lost favorites in wipe-on-close browsers. Pull on load +
every 90 s, debounced push on every change, entry-wise timestamp merge. Without
the integration the card behaves exactly as before (localStorage only).

**v6.7.1 highlights:** the care injector now re-checks its installation on
every hass update (self-healing `ensureInstalled`) – if the one-shot install
at script load ever failed, the Flower-Cards stayed English for the whole
session; after every 🔌 inject the card verifies the read path and reports
"🌼 Flower-Card path ✓ active" (or ✗ with console details). The library /
favorites / history lists keep their scroll position instead of snapping
back to the top on frequent HA state updates.

**v6.7 highlights:** the ⟳ "translate again" button is now ALWAYS visible
(rectangular frame like the plant-card buttons, blue arrow SVG – it used to
appear only after a cache-origin translation, which felt like a dead first
click) plus a subtle "✓ from cache (DE)" badge proving no LLM call was needed.
New 🔌 "Inject" button (detail view + modal, injector v1.1): translates the
opened plant's care texts into the selected language (cache first, else AI)
and injects them into Olen's Flower Cards immediately – with feedback naming
the entities it hit (e.g. "✓ DE · cache → plant.geldbaum_mama"). A 120 s
translation watchdog replaces endless ⏳ states when the agent hangs.

**v6.6 highlight:** the library now auto-restores from the server-side
`openplantbook.*` entities – a new browser/device is no longer empty as long as
your server knows the plants (care texts, measurements, image and common names
are included). Deleted entries carry tombstones so seeding never revives them,
and export/import carries those too. Favorites and AI translations stay
browser-local (use Export/Import for a full move).

Requires the integration
[Olen/home-assistant-openplantbook](https://github.com/Olen/home-assistant-openplantbook).

Single-file JavaScript, no dependencies, no build step, no server, no API key.
See the README for full configuration and YAML examples.
