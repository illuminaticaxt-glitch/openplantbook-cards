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
   Runs automatically alongside the wiki card (opt-out:
   `inject_translations: false`) or standalone.

Requires the integration
[Olen/home-assistant-openplantbook](https://github.com/Olen/home-assistant-openplantbook).

Single-file JavaScript, no dependencies, no build step, no server, no API key.
See the README for full configuration and YAML examples.
