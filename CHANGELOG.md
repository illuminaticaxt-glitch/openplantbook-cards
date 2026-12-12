# Changelog

OpenPlantbook Wiki & Plant Cards – v5.2 → v6 → v6.1

## 🔧 v6.1 (Follow-up: Editor-Focus bleibt endlich drin)
- **Ursache 3 des „wackeligen“ Einstellungs-Menüs gefunden:** `set hass()`
  im Editor-Element machte bei JEDER HA-States-Änderung einen kompletten
  Re-Render (`innerHTML` neu) – HA setzt dem Editor bei jedem Update `hass`
  (in einer laufenden Instanz dauernd). Ergebnis: Fokus/Cursor wurden aus dem
  aktiven Feld gekickt → nur Doppelklicks ins Feld, Fokusverlust beim
  Maus-Wandern, Backspace musste alles markieren.
- **Fix:** hass-Updates rühren das Formular nicht mehr an. Nur das
  Agent-Dropdown wird *in place* aktualisiert (Selection erhalten, Felder
  werden nie ersetzt) – und auch das nur, wenn sich die conversation.*-
  Entity-Liste wirklich geändert hat (`_agentSig()`-Vergleich).
- Nebenbei: `_render`-Einzugsbereich des Editors sauber eingerückt
  (Folge des v6-try/catch-Umbaus), Agent-Options-Markup als geteilte Helper
  (`_agentOptsHtml`) gegen Doppel-Logik.
- Versionsmarker jetzt `"6.1"` (Konsole: „OpenPlantbook-Wiki-Cards v6.1
  geladen“) – so siehst du sofort, dass das neue Resource lädt.

## 🔧 Fixes

### Visueller Editor (KRITISCH – zwei Ursachen)
- **Ursache 1 (Crash/YAML-Fallback):** `_emit()` baute die Config bei jedem
  Tastendruck von Grund auf neu (`const c = {}`) und schickte nie das
  `type`-Feld mit → jedes `config-changed`-Event enthielt eine ungültige
  Karten-Config → der HA-Dashboard-Dialog fiel auf YAML zurück / brach ab.
  **Fix:** `_emit()` nimmt die aktuelle Config als Basis (`Object.assign`),
  überschreibt/löscht Felder einzeln, unbekannte Keys bleiben erhalten,
  `type` ist immer im Event (Fallback-Setzung, falls eingehende Config
  keines hatte).
- **Ursache 2 („glitcht“):** HA gibt die Config an den Editor zurück →
  `setConfig()` renderte bedingungslos neu → Fokus/Cursor verloren.
  **Fix:** Render-Guard (stabile, keysortierte Signatur der zuletzt
  gesendeten Config; bei inhaltlicher Gleichheit wird nicht gerendert) +
  Wiederherstellung von Fokus und Selektion nach jedem echten Re-Render.
- **Robustheit:** `_render()`/`_emit()` laufen in try/catch mit
  `console.error` – ein künftig Einzelfehler killt das Popup nicht mehr.

### Anzeigename folgt der UI-Sprache (ohne Reload)
- Vorher: `e.display` wurde nur bei laufendem Übersetzungs-REQUEST gesetzt;
  Sprachwechsel oder Cache-Treffer zeigten den alten Namen bis zum Reload.
  **Fix:** Helper `opbLibDisplayName(pid, lang)` löst zur Render-Zeit auf:
  a) `renamed:true` → Nutzer-Wahl ist heilig, b) sonst names-Cache der
  AKTUELLEN UI-Sprache, c) sonst `e.display`, d) sonst botanisch.
  Angewendet in Detailansicht, Bibliotheksliste, lokaler Suchliste und
  Favoritenliste. `e.display` wird bei Cache-Treffern nachgezogen.

### common_names-Bonusbug
- `e.common_names` wurde NIE aus dem LLM-Ergebnis befüllt (nur init/
  Migration) → die Lokal-Suche durch common_names funktionierte nie.
  **Fix:** `opbStoreTranslation` merged `result.names` in `e.common_names`
  (Dedupe case-insensitive, Cap 12).

## ✨ Neu

- **„Neu übersetzen“ (⟳, kleiner blauer Kreis-Pfeil):** erscheint neben dem
  Übersetzen-Button, wenn die aktuelle Übersetzung aus dem CACHE kam –
  erzwingt einen neuen Request (Cache ignorieren), überschreibt
  translations+names für `pid|lang`. Gilt für Detailansicht UND Modal
  (gleicher Codepfad). Tooltip i18n: „Neu übersetzen (Cache ignorieren)“.
- **Cache-Löschen 🗑** (Karten-Header neben dem Sprach-Dropdown): löscht NUR
  die Daten-Caches `searches` + `translations` + `names`; Bibliothek /
  Favoriten / Verlauf werden nie angefasst. Zweistufige Inline-Bestätigung
  („Sicher?“), kein `window.confirm`.
- **i18n:** neue Keys `forceTranslate` + `cacheClear` in allen 7 Sprachen.

## 🗑 Entfernt

- **`initial_query`:** keine vorbelegte Startsuche mehr – entfernt aus
  Config-Handling, Editor-Formular, Doku und YAML-Beispielen.
  Bestehende Cards mit `initial_query`: Feld wird stillschweigend ignoriert
  (kein Fehler, keine Suche) und beim Speichern im Editor entfernt.
  `species_helper` bleibt unverändert.

## 📦 Sonstiges

- Versionsmarker: `window.__openplantbookVersion === "6.0"`, Konsolen-Log
  „OpenPlantbook-Wiki-Cards v6 geladen“.
- Cache-Key unverändert (`opb_wiki_cache_v2`) → Favoriten/Verlauf/
  Bibliothek bleiben beim Update erhalten, keine Migration nötig.
- Keine neuen Abhängigkeiten, kein Server, kein API-Key im Frontend;
  die Karte sendet weiterhin KEINE Sampling-Parameter ans Modell.
- Update-Weg: alte Resource (v3/v4/v5) in den Dashboard-Einstellungen
  ersetzen + Hardrefresh (sonst registriert die alte Datei die Kartennamen
  zuerst – v6 warnt davor in der Konsole).
- Harness: test-v6-standalone.html → **27/27 OK** (v6) bzw. **32/32 OK**
  (v6.1, inkl. neuer Tests: hass-Updates rendert nicht neu, Fokus übersteht
  hass-Updates, Agent-Dropdown in place, Feld bei Agent-Update nicht ersetzt).
