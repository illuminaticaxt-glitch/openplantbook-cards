/*
 * OpenPlantbook Wiki & Plant Cards für Home Assistant  (v6)
 * =========================================================
 * Zwei Karten in einer Datei (Single-File-JS, KEINE Abhängigkeiten, KEIN Build-Step):
 *  1) custom:openplantbook-wiki-card   → Mini-Wiki mit Suchleiste, Ergebnisliste,
 *     Detailansicht, Verlauf (nur Suchbegriffe), FAVORITEN ⭐, BIBLIOTHEK 🌱,
 *     Sprachwahl, KI-Übersetzung der Pflegehinweise + Volkssnamen, Lokal-zuerst-
 *     Suche gegen die Bibliothek und Cache (schont API + LLM)
 *  2) custom:openplantbook-plant-card  → statische Pflanzenkarte mit Bild;
 *     Klick öffnet ein Modal mit Beschreibung + Pflegehinweisen (± Übersetzung)
 *
 * Voraussetzung: Integration Olen/home-assistant-openplantbook
 * (Services openplantbook.search / openplantbook.get)
 *
 * ── NEU in v6 ──────────────────────────────────────────────────────────
 * • VISUELLER EDITOR – CRASH-FIX (zwei Ursachen, beide bekannt):
 *   (1) _emit() baute die Config bei JEDEM Tastendruck von Grund auf neu
 *       (`const c = {}`) und schickte NIHMER das `type`-Feld mit → jedes
 *       config-changed-Event enthielt eine ungültige Karten-Config → der
 *       HA-Dashboard-Dialog fiel auf YAML zurück / brach ab
 *       ("Backspace → Popup crasht / springt auf YAML").
 *       FIX: _emit() nimmt die AKTUELLE Config als Basis (Object.assign),
 *       überschreibt/löscht Felder einzeln, unbekannte Keys (auch künftige)
 *       bleiben erhalten, `type` ist IMMER im Event. initial_query wird beim
 *       Speichern explizit entfernt (Feature entfiel – s. u.).
 *   (2) HA gibt die Config an den Editor zurück (editor.config = newConfig)
 *       → setConfig() renderte bedingungslos per innerHTML neu → das
 *       fokussierte Eingabefeld verlor bei JEDEM Tastendruck Focus/Cursor
 *       ("glitcht").
 *       FIX: Render-Guard – die eingehende Config wird (stabile Signatur,
 *       Keys sortiert) mit der zuletzt gesendeten verglichen; bei inhaltlicher
 *       Gleichheit wird NICHT gerendert. Nach jedem echten Re-Render werden
 *       Fokus + Selektion (selectionStart/End) wiederhergestellt.
 *       _render()/_emit() laufen in try/catch (console.error) – ein einzelner
 *       Fehler killt das Popup nicht mehr.
 *   (3) [v6.1] `set hass()` machte bei JEDER HA-States-Änderung einen
 *       kompletten Re-Render (HA setzt dem Editor bei jedem Update hass –
 *       in einer laufenden Instanz dauernd!) → Fokus/Cursor wurden aus dem
 *       Feld gekickt ("nur mit Doppelklick ins Feld", Fokusverlust beim
 *       Maus-Wandern, Backspace muss alles markieren).
 *       FIX: hass-Updates rühren das Formular NICHT mehr an; nur das
 *       Agent-Dropdown wird IN PLACE aktualisiert (und nur bei echter
 *       Änderung der Entity-Liste) – Auswahl bleibt erhalten, Eingabefelder
 *       werden nie ersetzt.
 * • ANZEIGENAME FOLGT DER UI-SPRACHE (ohne Reload): Helper
 *   opbLibDisplayName(pid, lang) löst zur RENDER-Zeit auf:
 *   a) Bibliotheks-Eintrag renamed:true → Nutzer-Wahl ist heilig (e.display);
 *   b) sonst names-Cache [pid|lang][0] der AKTUELLEN UI-Sprache;
 *   c) sonst e.display; d) sonst botanischer Name.
 *   Angewendet in: Detailansicht, Bibliotheksliste, lokaler Suchliste und
 *   Favoritenliste. Zusätzlich wird e.display bei Cache-Treffern nachgezogen,
 *   und opbStoreTranslation merged result.names in e.common_names (Dedupe
 *   case-insensitive, Cap 12). – BONUS-FIX: bis v5.2 wurde e.common_names
 *   NIE aus dem LLM-Ergebnis befüllt (nur init/Migration), die Lokal-Suche
 *   durch common_names funktionierte daher nie wirklich.
 * • „NEU ÜBERSETZEN“ (⟳, kleiner blauer Kreis-Pfeil): Kommt eine
 *   Übersetzung aus dem CACHE, erscheint neben dem Übersetzen-Button ein
 *   blauer Kreis-Knopf – erzwingt einen NEUEN Request (ignoriert den Cache,
 *   überschreibt translations+names für pid|lang; busy-State wie gewohnt).
 *   _translate(pid, lang, force) / opbModalTranslate(force) – gleicher
 *   Codepfad für Detailansicht UND Modal (keine Doppel-Logik).
 * • CACHE-LÖSCH-KNOPF 🗑 (Karten-Header neben dem Sprach-Dropdown): löscht
 *   NUR die Daten-Caches searches + translations + names; library /
 *   Favoriten / Verlauf werden NIEMALS angefasst (konsistent zur
 *   cache_days-Philosophie). Zweistufige Inline-Bestätigung („Sicher?“ →
 *   Klick → löschen, Timeout 3 s zurück) – KEIN window.confirm.
 * • initial_query ENTFERNT: keine vorbelegte Startsuche mehr. Bestehende
 *   YAML-Cards mit initial_query: das Feld wird stillschweigend ignoriert
 *   (kein Fehler, keine Suche) und verschwindet beim Speichern im Editor.
 *
 * ── NEU in v4 ──────────────────────────────────────────────────────────
 * • VISUELLER EDITOR: getConfigElement() mit Vanilla-JS-Formular (alle Optionen,
 *   deutsche Hilfetexte, Agent-Dropdown aus allen conversation.*-Entities).
 * • VERLAUF-REDESIGN: Der Verlauf enthält NUR NOCH Suchbegriffe (keine
 *   Pflanzen-Einträge mehr). Neue Config `query_min_len` (Default 3, 0 = aus):
 *   gespeichert wird nur, wenn Länge >= query_min_len UND Suchergebnis count > 0
 *   ("cuc" beim Tippen soll nicht rein). "Verlauf löschen" ist zweistufig
 *   (erster Klick → "Sicher?", zweiter Klick löscht, Timeout zurück) – KEIN
 *   window.confirm (in HA-iFrames unzuverlässig).
 * • BIBLIOTHEK 🌱 (drittes Icon im Header neben ⭐): Volldatensatz-Snapshot
 *   jeder aktiv geöffneten Pflanze (pid, botanischer Name, EDITIERBARER
 *   Anzeigename, Bild, ALLE Care-Texte, ALLE Messwerte, common_names,
 *   Zeitstempel). Pro Eintrag: Öffnen, Umbenennen (Inline-Edit), ⟳ Aktualisieren,
 *   🌿 Favorit, Entfernen; global "⟳ Alle aktualisieren". `library_refresh_days`
 *   (Default 30, 0 = aus) zeigt ein "veraltet"-Badge für ältere Einträge.
 *   Die Detailansicht kann aus dem Snapshot rendern, wenn die HA-Entität fehlt
 *   (Live-Daten haben Vorrang, wenn die Entität existiert).
 * • LOKAL-ZUERST-SUCHE: Die Suche prüft ZUERST die Bibliothek (case-insensitive
 *   Substring gegen Anzeigename, common_names, botanischen Namen); Treffer
 *   erscheinen oben mit 🌱-Badge "aus deiner Bibliothek", danach die API-Ergebnisse
 *   (zusammengeführt, keine Duplikate per pid).
 * • LLM liefert HEIMISCHE NAMEN mit: Die bestehende Übersetzungs-Anfrage liefert
 *   zusätzlich `common_names` (Array) – EIN Request pro Pflanze+Sprache. Erinnert
 *   an den Anzeigename-Default (sofern nicht selbst umbenannt) und ernährt die
 *   Lokal-Suche. Power-User-Config `library_langs` erzeugt Übersetzung + Namen
 *   für weitere Sprachen im Hintergrund (kostet Tokens!).
 * • CACHE-SCHEMA v4 + MIGRATION (gleicher Key "opb_wiki_cache_v2", damit Nutzer-
 *   daten erhalten bleiben): searches, library (ersetzt plants, voller Snapshot),
 *   translations, names, favorites, history. Alte v3-`plants`-Einträge werden als
 *   unvollständiger Snapshot (partial:true) übernommen; alte Pflanzen-Einträge
 *   aus der History werden verworfen, Suchbegriffe bleiben.
 * • Herz 🤍/❤️ nur noch in Suchergebnisliste UND Bibliothek (im Verlauf entfällt
 *   das Herz, dort stehen nur Suchbegriffe).
 *
 * ── NEU in v5 ──────────────────────────────────────────────────────────
 * • TOLERANZ-ZWEISTUFIGE ÜBERSETZUNG (für kleine Modelle wie die 270M-Klasse):
 *   Stufe 1 (Happy Path, wie v4): striktes JSON via conversation/process
 *   ({Care-Felder} + common_names). Nur wenn Stufe 1 scheitert (Parse-Fehler
 *   ODER weder Care-Felder noch common_names), folgt automatisch Stufe 2: EIN
 *   zusätzlicher Request mit einfachem Zeilen-Format ("feldname: übersetzter
 *   Text"), das auch kleinste Modelle erreichen. Toleranter Zeilen-Parser
 *   (Feldname case-insensitiv, Split am ersten ":", common_names per Komma,
 *   Zeilen ohne ":" / Bullshit drumherum werden ignoriert). Teil-Ergebnisse
 *   sind ok: fehlende Felder = Originaltext; auch "nur 2 von 5 Feldern" oder
 *   "nur common_names" werden verwendet und gecacht. Scheitern BEIDE Stufen →
 *   Originaltext + Statusmeldung "Übersetzung fehlgeschlagen" (nie
 *   stillschweigend) + console.warn mit dem Konkreten (Stufe-1- vs.
 *   Stufe-2-Ursache). Die UI bleibt ruhig: derselbe Busy-/Fehler-Text wie v4,
 *   kein "Versuch 2" sichtbar. Der zweite Request läuft wie der erste async
 *   (busy-State) und blockiert die UI nie. Modal, plant-card, species_helper
 *   und der common_names-Hintergrundabruf nutzen denselben zweistufigen Pfad
 *   (keine Doppel-Logik). KOSTEN: Normalfall = 1 Request pro Pflanze+Sprache,
 *   Fehlerfall = max. 2 Requests.
 * • "/no_think" FEST IM ÜBERSETZUNGS-PROMPT (beiden Stufen): Qwen3 & Co. mit
 *   aktiviertem Denk-Modus rutschen bei Übersetzungen in Reasoning-Schleifen
 *   (im Test 7900+ Tokens bis ans Kontext-Limit) – für eine Übersetzung ist
 *   Denken wertlos und gefährdet kleine Kontextfenster. "/no_think" ist für
 *   Nicht-Qwen-Modelle neutraler Text. Bewusst KEIN Config-Schalter: fest
 *   eingebaut. Sampling (temperature ~0.2, repeat_penalty ~1.15,
 *   num_predict ~800) regelt der Nutzer weiterhin SERVERSEITIG – die Karte
 *   sendet KEINE Sampling-Parameter ans Modell.
 * • ANTWORTFORMAT-FIX (conversation/process): Die Standard-Antwort von HA ist
 *   res.response.speech.plain.speech (HA ConversationResult, s. Contributors-
 *   Doku "Conversation API") – v4 las nur speech.text und warf daher selbst
 *   dann "conversation/process lieferte keinen Text", wenn das Modell korrekt
 *   geantwortet hatte (Live-Test-Fehlerbild: Modell generiert, Karte zeigt
 *   Fehler, Stufe 2 feuerte nie, weil sie nur bei Parse-Fehlern greift).
 *   v5 liest ALLE gebräuchlichen Formen (plain.speech, speech.text, speech/
 *   response/res als String) und loggt bei wirklich unbekannter Form die
 *   Rohform (gekürzt) in die Konsole – fremde Agenten sind damit schnell
 *   diagnostizierbar.
 * • VISUELLER EDITOR – URSACHE + FIX: Aktuelle HA-Versionen erkennen
 *   Custom-Editoren über die STATISCHE getConfigElement() (s. Contributors-
 *   Doku "Card editor and picker"); v4 hatte nur die Instanz-Methode und
 *   wurde daher als "Visueller Editor wird nicht unterstützt" eingestuft.
 *   v5 bietet BEIDE (static + Instanz), der Editor-Element bekommt einen
 *   `hass`-Setter (HA setzt ihn laut Doku auf Editoren) – das Agent-Dropdown
 *   füllt sich damit zuverlässig. Die Registrierung warnt jetzt deutlich, wenn
 *   ein ALTES Resource (v3/v4) denselben Kartennamen schon registriert hat –
 *   die häufigste Cache-/Versions-Ursache. Diagnose: Browser-Konsole muss
 *   "OpenPlantbook-Wiki-Cards v6.1 geladen" zeigen bzw.
 *   window.__openplantbookVersion === "6.1" (sonst altes Resource im Spiel →
 *   Resource austauschen + Hardrefresh). AKTUELLE HA-Versionen ohne
 *   Unterstützung für Custom-Editoren zeigen weiterhin nur YAML – dann bleibt
 *   YAML der Weg (alle Optionen sind weiter oben dokumentiert).
 * • KLEINERES: getStubConfig() für den Karten-Picker, Define-Guard gegen
 *   doppelte Registrierung, Konsolen-Diagnose-Marker.
 *
 * ── WICHTIG (Sprache der API-Daten) ────────────────────────────────────
 * Die Services der Integration können NICHT pro Anfrage eine Sprache
 * mitbekommen; die Integration sendet die Sprache der HA-Instanz selbst
 * (Optionspunkt "Send Home Assistant language", Standard an, ab v1.4.0).
 * Pflanzennamen in der SUCHLISTE liefert die Plantbook-API immer auf
 * Englisch; erst die Detailansicht kann lokalisierte Namen zeigen – die
 * Lokalisierung kommt in v4 durch die Bibliothek (editierbarer Anzeigename)
 * und die per LLM erzeugten common_names. Die Sprachwahl hier steuert
 * Oberfläche UND Ziel­sprache der KI-Übersetzung.
 *
 * ── Konfiguration wiki-card (ALLE Optionen) ────────────────────────────
 *   type: custom:openplantbook-wiki-card
 *   title: Pflanzen-Wiki                 (optional, frei wählbarer Kartentitel)
 *   species_helper: input_text.xxx       (optional: externe Pflanze per Klick öffnen;
 *                                        der Wert wird wie ein Suchergebnis-Klick
 *                                        behandelt → landet auch in der Bibliothek)
 *   language: auto                       (optional: auto | ru | de | zh | en | fr | es | pt;
 *                                        nur DEFAULT – die Laufzeit-Auswahl im
 *                                        Dropdown wird in localStorage (opb_wiki_lang)
 *                                        gespeichert und gewinnt immer)
 *   cache_days: 30                       (optional: Daten-Cache in Tagen. Gilt NUR für
 *                                        searches, translations UND names.
 *                                        -1 = nie löschen, 0 = Daten-Cache aus.
 *                                        WICHTIG: Favoriten, Verlauf und die
 *                                        Bibliothek sind NUTZER-DATEN und werden von
 *                                        cache_days – auch bei 0 – NIEMALS gelöscht!)
 *   history_max: 30                      (optional: max. Suchbegriffe im Verlauf;
 *                                        0 oder -1 = unbegrenzt mit Limit 200 + Scroll;
 *                                        Leeren nur per "Verlauf löschen")
 *   query_min_len: 3                     (NEU in v4: Suchbegriffe werden nur in den
 *                                        Verlauf aufgenommen, wenn ihre Länge >= diesem
 *                                        Wert IST UND die Suche count > 0 geliefert hat.
 *                                        0 = Längenprüfung aus. Default 3.)
 *   library_refresh_days: 30             (NEU in v4: Bibliotheks-Einträge, die älter
 *                                        als dieser Wert (Tage) sind, bekommen ein
 *                                        "veraltet"-Badge. 0 = Badge aus.
 *                                        Die Einträge selbst werden NIEMALS automatisch
 *                                        gelöscht – ⟳ Aktualisiert sie manuell oder global.)
 *   library_langs: [de, ru]              (NEU in v4, Power-User: YAML-Liste weiterer
 *                                        Sprachen. Übersetzung + common_names werden
 *                                        dann für JEDE gelistete Sprache im Hintergrund
 *                                        erzeugt/gecacht – pro Sprache ein LLM-Request,
 *                                        das TOKENS KOSTET! Default: nur die aktuelle
 *                                        UI-Sprache. Gültige Codes: ru de zh en fr es pt)
 *   agent: conversation.gemma3fix        (optional: Entity-ID für die KI-Übersetzung.
 *                                        ACHTUNG: MUSS eine Conversation-Agent-Entity
 *                                        sein (Domain conversation, z. B. die
 *                                        "Ollama Conversation"-Entity – NICHT die
 *                                        "Ollama AI Task"-Entity!). conversation/process
 *                                        akzeptiert keine reinen LLM-/AI-Task-Entities.
 *                                        Ohne Angabe antwortet der System-Assistent.)
 *   translate_auto: false                (optional: Care-Texte im Detail-/Modal-View
 *                                        automatisch übersetzen, wenn übersetzbar)
 *
 * Hinweis v6: `initial_query` wurde ENTFERNT (keine vorbelegte Startsuche).
 * Bestehende YAML-Cards mit initial_query: das Feld wird STILL SCHWEIGEND
 * ignoriert (kein Fehler, keine Suche) – im Editor verschwindet es beim
 * Speichern automatisch aus der Config.
 *
 * ── Konfiguration plant-card (statische Pflanzkarte) ───────────────────
 *   type: custom:openplantbook-plant-card
 *   species: monstera deliciosa          (PFICHT: pid exakt wie in den Suche-Ergebnissen)
 *   title: Meine Monstera                (optional; wird als editierbarer
 *                                        Anzeigename-Default der Bibliothek übernommen)
 *   image_height: 160                    (optional, px)
 *   language: auto                       (optional, s. o.)
 *   agent / translate_auto               (optional, wie bei wiki-card; wirkt aufs Modal)
 *   Ein Klick auf die Karte legt einen Bibliotheks-Eintrag an (gleicher Pfad wie
 *   im Wiki) und öffnet das Modal.
 *
 * ── YAML-Beispiele (v6, OHNE initial_query) ───────────────────────────
 * (Alle Optionen sind bis auf type/species optional – Kurz-Erklärungen
 *  stehen in der Optionen-Doku oben im Header.)
 *
 *   # Wiki-Karte mit ALLEN Optionen
 *   type: custom:openplantbook-wiki-card
 *   title: Pflanzen-Wiki
 *   species_helper: input_text.pflanze   # externe Pflanze per Klick öffnen
 *   language: auto                       # Default-Sprache (Laufzeit-Dropdown gewinnt)
 *   cache_days: 30                       # Daten-Cache (searches/translations/names)
 *   history_max: 30                      # max. Suchbegriffe im Verlauf
 *   query_min_len: 3                     # Mindestlänge für Verlauf-Einträge
 *   library_refresh_days: 30             # "veraltet"-Badge ab X Tagen
 *   library_langs: [de, ru]              # Power-User: Namen/Übersetzung in weiteren Sprachen
 *   agent: conversation.gemma3fix        # Conversation-Agent für die KI-Übersetzung
 *   translate_auto: false                # Care-Texte automatisch übersetzen
 *
 *   # Statische Pflanzenkarte (species = PFLICHT, exakt wie in den Suche-Ergebnissen)
 *   type: custom:openplantbook-plant-card
 *   species: monstera deliciosa
 *   title: Meine Monstera                # wird als Anzeigename-Default übernommen
 *   image_height: 160
 *   language: auto
 *   agent: conversation.gemma3fix
 *   translate_auto: true
 *
 * Hinweis: Diese Datei ersetzt openplantbook-wiki-card-v3.js, -v4.js UND -v5.js
 * (GLEICHE Kartennamen!). Alte Resource in den Dashboard-Einstellungen
 * entfernen bzw. ersetzen, sonst registriert die alte Karte die Namen zuerst
 * und die neue Datei läuft ins Leere (doppelte Registrierung – v5 warnt
 * davor in der Konsole).
 *
 * Cache-Schema v4 (localStorage "opb_wiki_cache_v2" – bewusst NICHT neuer Key,
 * damit Favoriten/Verlauf von v3 erhalten bleiben):
 *   { searches:{<query>:{ts,count,results}},                 ← Daten-Cache (cache_days)
 *     library:{<pid>:{ts,botanical,display,renamed,image,care,metrics,
 *                    common_names,partial,live_ts}},          ← Nutzer-Daten (nie gelöscht)
 *     translations:{"<pid>|<lang>":{ts,map}},                 ← Daten-Cache (cache_days)
 *     names:{"<pid>|<lang>":{ts,names:[…]}},                  ← Daten-Cache (cache_days)
 *     favorites:{<pid>:{ts,name,image}},                      ← Nutzer-Daten (nie gelöscht)
 *     history:[{type:"query",value,ts},…] }                   ← Nutzer-Daten (nie gelöscht)
 * Migration beim Laden: alte `plants`-Einträge ({ts,name,image}) → library-Snapshots
 * mit partial:true (fehlende Details holt ⟳ Aktualisieren nach); alte History-Einträge
 * mit type "plant" werden verworfen, Suchbegriffe bleiben.
 */

const OPB_VERSION = "6.1"; // Diagnose-Marker (window.__openplantbookVersion)
const OPB_DOMAIN = "openplantbook";
const OPB_SEARCH = "openplantbook.search_result";
const OPB_CACHE_KEY = "opb_wiki_cache_v2";
const OPB_LANG_KEY = "opb_wiki_lang";          // persistierte Laufzeit-Sprachwahl
const OPB_LANGS = ["auto", "ru", "de", "zh", "en", "fr", "es", "pt"];
const OPB_HISTORY_LIMIT = 200;                  // visuelle Obergrenze bei history_max 0/-1

// Nur diese Freitext-Felder werden übersetzt (Pflegehinweise).
// Weitere Care-Felder hier ergänzen, wenn die Integration welche liefert.
const OPB_CARE_FIELDS = ["watering", "sunlight", "soil", "pruning", "fertilization"];

// Alle Messwerte/Attribute, die der Bibliotheks-Snapshot vollständig mitschreibt.
const OPB_METRIC_FIELDS = [
  "min_soil_moist", "max_soil_moist", "min_soil_ec", "max_soil_ec",
  "min_temp", "max_temp", "min_env_humid", "max_env_humid",
  "min_light_lux", "max_light_lux",
];

// Ziel­sprache für den LLM-Prompt (englische Namen = robustestes Verständnis).
const OPB_LANG_NAMES = {
  ru: "Russian", de: "German", zh: "Simplified Chinese",
  en: "English", fr: "French", es: "Spanish", pt: "Portuguese",
};

const opbEntityId = (species) =>
  OPB_DOMAIN + "." + String(species).toLowerCase().trim()
    .replace(/['.]/g, "")
    .replace(/\s+/g, "_");

const opbEsc = (s) => String(s ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;")
  .replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* v6: STABILE Config-Signatur für den Render-Guard des Editors – Keys werden
   sortiert, damit reine Reihenfolge-Unterschiede nicht fälschlich als Änderung
   durchgehen (Backspace-/Focus-Fix, siehe Header "NEU in v6"). */
function opbSig(obj) {
  try {
    return JSON.stringify(obj, (k, v) => {
      if (v && typeof v === "object" && !Array.isArray(v)) {
        return Object.keys(v).sort().reduce((m, kk) => { m[kk] = v[kk]; return m; }, {});
      }
      return v;
    });
  } catch (e) { return ""; }
}

function opbFetch(hass, species) {
  const ent = opbEntityId(species);
  if (!hass.states[ent]) {
    hass.callService(OPB_DOMAIN, "get", { species, include: "care" });
  }
}

/* Hash der Suchergebnis-Entity (Attribute + last_updated): auch wenn zwei
   Suchen zufällig IDENTISCHE Attribute liefern, unterscheidet sich der Hash
   über last_updated → die Karte hängt nicht endlos im Zustand "Suche läuft". */
function opbSearchHash(sr) {
  return sr ? JSON.stringify(sr.attributes || {}) + "|" + (sr.last_updated || "") : null;
}

/* ═══════════════════ I18N (Karten-Oberfläche) ═══════════════════ */
const OPB_I18N = {
  de: {
    placeholder: "Pflanze suchen… (z. B. Monstera)",
    searching: "Suche läuft…",
    found: (n) => n > 0 ? n + " Pflanze" + (n === 1 ? "" : "n") + " gefunden" : "Keine Pflanzen gefunden",
    none: "Keine Pflanzen gefunden",
    hint: "Suchbegriff eingeben, um Pflanzen zu finden.",
    noEntity: "Noch keine Ergebnisse – bitte OpenPlantbook-Integration prüfen.",
    back: "← Zurück zu den Ergebnissen",
    care: "Pflegehinweise",
    loadingFor: (s) => "Lade Daten für „" + s + "“…",
    recent: "Zuletzt gesucht",
    clear: "Verlauf löschen",
    refresh: "Neu suchen",
    fromCache: "aus dem Cache",
    cacheAge: (d) => " · Cache: vor " + d + " " + (d === 1 ? "Tag" : "Tagen"),
    historyEmpty: "Noch kein Verlauf – starte eine Suche.",
    langTitle: "Anzeigesprache der Karte",
    clickHint: "Klick für Pflegeinfos",
    favorites: "⭐ Favoriten",
    favEmpty: "Noch keine Favoriten – tippe auf das Herz 🤍 bei einer Pflanze.",
    translate: "🤖 Übersetzen",
    translating: "Übersetze…",
    translateFail: "Übersetzung fehlgeschlagen – Originaltext",
    translateAuto: "Care-Texte automatisch übersetzen",
    // ── NEU in v6 ──
    forceTranslate: "Neu übersetzen (Cache ignorieren)",
    cacheClear: "Cache löschen (Suchen, Übersetzungen, Namen)",
    min: "Min", max: "Max",
    labels: {
      soil_moist: "Bodenfeuchte", soil_ec: "Leitfähigkeit",
      temp: "Temperatur", env_humid: "Luftfeuchte", light: "Beleuchtung",
    },
    careLabels: {
      watering: "Gießen", sunlight: "Licht", soil: "Boden",
      pruning: "Schnitt", fertilization: "Düngung",
    },
    // ── NEU in v4 ──
    library: "Bibliothek",
    libraryEmpty: "Die Bibliothek ist noch leer. Sobald du eine Pflanze öffnest (Suchergebnis, Detailansicht oder Pflanzkarte), legt sie sich hier als kompletter Datensatz ab – 🌱 samt Pflegehinweisen und Messwerten. 🪴",
    rename: "Umbenennen",
    renameHint: "Klick auf den Namen zum Umbenennen (Enter = speichern, Esc = verwerfen)",
    update: "Aktualisieren",
    updated: "Aktualisiert",
    updateAll: "⟳ Alle aktualisieren",
    staleBadge: "veraltet",
    sure: "Sicher?",
    localBadge: "🌱 aus deiner Bibliothek",
    localOnly: (n) => "Keine API-Treffer – " + n + " aus deiner Bibliothek",
    commonNames: "Gebräuchliche Namen",
    libLangsHint: "library_langs erzeugt Übersetzung + Volkssnamen für weitere Sprachen im Hintergrund – pro Sprache ein LLM-Request (kostet Tokens).",
    remove: "Entfernen",
    ageToday: "heute",
    ageDays: (d) => d === 1 ? "vor 1 Tag" : "vor " + d + " Tagen",
    partialNote: "(unvollständiger Datensatz – ⟳ Aktualisieren holt die Details)",
  },
  ru: {
    placeholder: "Поиск растения… (напр. монстера)",
    searching: "Поиск…",
    found: (n) => n === 1 ? "Найдено 1 растение" : "Найдено " + n + " растений",
    none: "Растения не найдены",
    hint: "Введите запрос, чтобы найти растения.",
    noEntity: "Пока нет результатов – проверьте интеграцию OpenPlantbook.",
    back: "← Назад к результатам",
    care: "Уход",
    loadingFor: (s) => "Загрузка данных «" + s + "»…",
    recent: "Недавний поиск",
    clear: "Очистить историю",
    refresh: "Обновить",
    fromCache: "из кэша",
    cacheAge: (d) => " · кэш: " + d + " " + (d === 1 ? "день" : "дн.") + " назад",
    historyEmpty: "Истории пока нет – выполните поиск.",
    langTitle: "Язык интерфейса карточки",
    clickHint: "Нажмите, чтобы посмотреть уход",
    favorites: "⭐ Избранное",
    favEmpty: "Пока нет избранного – нажмите на сердечко 🤍 у растения.",
    translate: "🤖 Перевести",
    translating: "Перевод…",
    translateFail: "Перевод не удался – оригинал",
    translateAuto: "Переводить уход автоматически",
    // ── НОВОЕ в v6 ──
    forceTranslate: "Перевести заново (кэш игнорировать)",
    cacheClear: "Очистить кэш (поиск, переводы, названия)",
    min: "Мин", max: "Макс",
    labels: {
      soil_moist: "Влажность почвы", soil_ec: "Электропроводность",
      temp: "Температура", env_humid: "Влажность воздуха", light: "Освещение",
    },
    careLabels: {
      watering: "Полив", sunlight: "Свет", soil: "Почва",
      pruning: "Обрезка", fertilization: "Подкормка",
    },
    // ── НОВОЕ в v4 ──
    library: "Библиотека",
    libraryEmpty: "Библиотека пуста. Как только вы откроете растение (результат поиска, детали или карточка растения), оно сохранится здесь целиком – 🌱 вместе с уходом и показателями. 🪴",
    rename: "Переименовать",
    renameHint: "Нажмите на название, чтобы переименовать (Enter = сохранить, Esc = отмена)",
    update: "Обновить",
    updated: "Обновлено",
    updateAll: "⟳ Обновить все",
    staleBadge: "устарело",
    sure: "Точно?",
    localBadge: "🌱 из вашей библиотеки",
    localOnly: (n) => "Нет совпадений в API – " + n + " из вашей библиотеки",
    commonNames: "Общепринятые названия",
    libLangsHint: "library_langs создаёт перевод + народные названия для других языков в фоновом режиме – по одному LLM-запросу на язык (расходует токены).",
    remove: "Удалить",
    ageToday: "сегодня",
    ageDays: (d) => d === 1 ? "1 день назад" : d + " дн. назад",
    partialNote: "(неполные данные – ⟳ Обновить подгрузит детали)",
  },
  zh: {
    placeholder: "搜索植物…（例如：龟背竹）",
    searching: "搜索中…",
    found: (n) => n > 0 ? "找到 " + n + " 种植物" : "未找到植物",
    none: "未找到植物",
    hint: "输入关键词以查找植物。",
    noEntity: "暂无结果 – 请检查 OpenPlantbook 集成。",
    back: "← 返回结果",
    care: "养护指南",
    loadingFor: (s) => "正在加载「" + s + "」的数据…",
    recent: "最近搜索",
    clear: "清空历史",
    refresh: "重新搜索",
    fromCache: "来自缓存",
    cacheAge: (d) => " · 缓存：" + (d === 1 ? "1 天前" : d + " 天前"),
    historyEmpty: "暂无历史 – 开始搜索吧。",
    langTitle: "卡片界面语言",
    clickHint: "点击查看养护信息",
    favorites: "⭐ 收藏",
    favEmpty: "暂无收藏 – 点击植物旁的 🤍 添加。",
    translate: "🤖 翻译",
    translating: "翻译中…",
    translateFail: "翻译失败 – 显示原文",
    translateAuto: "自动翻译养护文本",
    // ── v6 新增 ──
    forceTranslate: "重新翻译（忽略缓存）",
    cacheClear: "清除数据缓存（搜索、翻译、名称）",
    min: "最小", max: "最大",
    labels: {
      soil_moist: "土壤湿度", soil_ec: "电导率",
      temp: "温度", env_humid: "空气湿度", light: "光照",
    },
    careLabels: {
      watering: "浇水", sunlight: "光照", soil: "土壤",
      pruning: "修剪", fertilization: "施肥",
    },
    // ── v4 新增 ──
    library: "图书馆",
    libraryEmpty: "图书馆还是空的。打开任意植物（搜索结果、详情或植物卡片）后，它就会作为完整数据保存在这里 – 🌱 包括养护提示和测量值。🪴",
    rename: "重命名",
    renameHint: "点击名称可重命名（Enter = 保存，Esc = 取消）",
    update: "更新",
    updated: "已更新",
    updateAll: "⟳ 全部更新",
    staleBadge: "已过时",
    sure: "确定？",
    localBadge: "🌱 来自你的图书馆",
    localOnly: (n) => "API 无结果 – 你的图书馆中有 " + n + " 个",
    commonNames: "常用名称",
    libLangsHint: "library_langs 会在后台为其他语言生成翻译 + 俗名 – 每种语言一个 LLM 请求（消耗 Token）。",
    remove: "移除",
    ageToday: "今天",
    ageDays: (d) => d + " 天前",
    partialNote: "（数据不完整 – ⟳ 更新可补充详情）",
  },
  en: {
    placeholder: "Search plant… (e.g. Monstera)",
    searching: "Searching…",
    found: (n) => n > 0 ? n + " plant" + (n === 1 ? "" : "s") + " found" : "No plants found",
    none: "No plants found",
    hint: "Enter a search term to find plants.",
    noEntity: "No results yet – please check the OpenPlantbook integration.",
    back: "← Back to results",
    care: "Care tips",
    loadingFor: (s) => "Loading data for \u201C" + s + "\u201D…",
    recent: "Recently searched",
    clear: "Clear history",
    refresh: "Refresh",
    fromCache: "from cache",
    cacheAge: (d) => " · cache: " + d + " " + (d === 1 ? "day" : "days") + " ago",
    historyEmpty: "No history yet – run a search.",
    langTitle: "Card display language",
    clickHint: "Click for care info",
    favorites: "⭐ Favorites",
    favEmpty: "No favorites yet – tap the heart 🤍 on a plant.",
    translate: "🤖 Translate",
    translating: "Translating…",
    translateFail: "Translation failed – showing original",
    translateAuto: "Auto-translate care texts",
    // ── NEW in v6 ──
    forceTranslate: "Translate again (ignore cache)",
    cacheClear: "Clear data cache (searches, translations, names)",
    min: "Min", max: "Max",
    labels: {
      soil_moist: "Soil moisture", soil_ec: "Soil EC",
      temp: "Temperature", env_humid: "Air humidity", light: "Light",
    },
    careLabels: {
      watering: "Watering", sunlight: "Sunlight", soil: "Soil",
      pruning: "Pruning", fertilization: "Fertilization",
    },
    // ── NEW in v4 ──
    library: "Library",
    libraryEmpty: "The library is still empty. As soon as you open a plant (search result, detail view or plant card), it is saved here as a complete record – 🌱 including care tips and measurements. 🪴",
    rename: "Rename",
    renameHint: "Click the name to rename (Enter = save, Esc = discard)",
    update: "Update",
    updated: "Updated",
    updateAll: "⟳ Update all",
    staleBadge: "outdated",
    sure: "Sure?",
    localBadge: "🌱 from your library",
    localOnly: (n) => "No API matches – " + n + " from your library",
    commonNames: "Common names",
    libLangsHint: "library_langs generates translation + folk names for more languages in the background – one LLM request per language (costs tokens).",
    remove: "Remove",
    ageToday: "today",
    ageDays: (d) => d === 1 ? "1 day ago" : d + " days ago",
    partialNote: "(incomplete record – ⟳ Update fetches the details)",
  },
  fr: {
    placeholder: "Rechercher une plante… (ex. Monstera)",
    searching: "Recherche en cours…",
    found: (n) => n > 0 ? n + " plante" + (n === 1 ? "" : "s") + " trouvée" + (n === 1 ? "" : "s") : "Aucune plante trouvée",
    none: "Aucune plante trouvée",
    hint: "Saisissez un terme pour trouver des plantes.",
    noEntity: "Pas encore de résultats – vérifiez l'intégration OpenPlantbook.",
    back: "← Retour aux résultats",
    care: "Soins",
    loadingFor: (s) => "Chargement des données pour « " + s + " »…",
    recent: "Recherches récentes",
    clear: "Effacer l'historique",
    refresh: "Actualiser",
    fromCache: "du cache",
    cacheAge: (d) => " · cache : " + d + " " + (d === 1 ? "jour" : "jours") + " d"
      + (d === 1 ? "" : "e"),
    historyEmpty: "Pas d'historique – lancez une recherche.",
    langTitle: "Langue d'affichage de la carte",
    clickHint: "Cliquez pour les conseils de soins",
    favorites: "⭐ Favoris",
    favEmpty: "Pas encore de favoris – touchez le cœur 🤍 d'une plante.",
    translate: "🤖 Traduire",
    translating: "Traduction…",
    translateFail: "Échec de la traduction – texte d'origine",
    translateAuto: "Traduire automatiquement les soins",
    // ── NOUVEAU en v6 ──
    forceTranslate: "Traduire à nouveau (ignorer le cache)",
    cacheClear: "Vider le cache de données (recherches, traductions, noms)",
    min: "Min", max: "Max",
    labels: {
      soil_moist: "Humidité du sol", soil_ec: "Conductivité",
      temp: "Température", env_humid: "Humidité de l'air", light: "Éclairage",
    },
    careLabels: {
      watering: "Arrosage", sunlight: "Lumière", soil: "Sol",
      pruning: "Taille", fertilization: "Fertilisation",
    },
    // ── NOUVEAU en v4 ──
    library: "Bibliothèque",
    libraryEmpty: "La bibliothèque est encore vide. Dès que vous ouvrez une plante (résultat de recherche, détail ou carte plante), elle est enregistrée ici comme fiche complète – 🌱 avec les soins et les mesures. 🪴",
    rename: "Renommer",
    renameHint: "Cliquez sur le nom pour renommer (Entrée = enregistrer, Échap = annuler)",
    update: "Mettre à jour",
    updated: "Mis à jour",
    updateAll: "⟳ Tout mettre à jour",
    staleBadge: "périmé",
    sure: "Sûr ?",
    localBadge: "🌱 de votre bibliothèque",
    localOnly: (n) => "Aucun résultat API – " + n + " dans votre bibliothèque",
    commonNames: "Noms communs",
    libLangsHint: "library_langs génère traduction + noms populaires pour d'autres langues en arrière-plan – une requête LLM par langue (coûte des jetons).",
    remove: "Supprimer",
    ageToday: "aujourd'hui",
    ageDays: (d) => d === 1 ? "il y a 1 jour" : "il y a " + d + " jours",
    partialNote: "(fiche incomplète – ⟳ Mise à jour récupère les détails)",
  },
  es: {
    placeholder: "Buscar planta… (p. ej. Monstera)",
    searching: "Buscando…",
    found: (n) => n > 0 ? n + " planta" + (n === 1 ? "" : "s") + " encontrada" + (n === 1 ? "" : "s") : "No se encontraron plantas",
    none: "No se encontraron plantas",
    hint: "Introduce un término para buscar plantas.",
    noEntity: "Aún sin resultados – revisa la integración OpenPlantbook.",
    back: "← Volver a los resultados",
    care: "Cuidados",
    loadingFor: (s) => "Cargando datos de «" + s + "»…",
    recent: "Búsquedas recientes",
    clear: "Borrar historial",
    refresh: "Actualizar",
    fromCache: "del caché",
    cacheAge: (d) => " · caché: hace " + d + " " + (d === 1 ? "día" : "días"),
    historyEmpty: "Sin historial – inicia una búsqueda.",
    langTitle: "Idioma de la tarjeta",
    clickHint: "Clic para ver los cuidados",
    favorites: "⭐ Favoritos",
    favEmpty: "Aún no hay favoritos – toca el corazón 🤍 de una planta.",
    translate: "🤖 Traducir",
    translating: "Traduciendo…",
    translateFail: "Error de traducción – texto original",
    translateAuto: "Traducir automáticamente los cuidados",
    // ── NUEVO en v6 ──
    forceTranslate: "Traducir de nuevo (ignorar la caché)",
    cacheClear: "Borrar caché de datos (búsquedas, traducciones, nombres)",
    min: "Mín", max: "Máx",
    labels: {
      soil_moist: "Humedad del suelo", soil_ec: "Conductividad",
      temp: "Temperatura", env_humid: "Humedad del aire", light: "Iluminación",
    },
    careLabels: {
      watering: "Riego", sunlight: "Luz", soil: "Suelo",
      pruning: "Poda", fertilization: "Fertilización",
    },
    // ── NUEVO en v4 ──
    library: "Biblioteca",
    libraryEmpty: "La biblioteca aún está vacía. En cuanto abras una planta (resultado de búsqueda, detalle o tarjeta), se guardará aquí como registro completo – 🌱 con cuidados y mediciones. 🪴",
    rename: "Renombrar",
    renameHint: "Haz clic en el nombre para renombrar (Enter = guardar, Esc = descartar)",
    update: "Actualizar",
    updated: "Actualizado",
    updateAll: "⟳ Actualizar todo",
    staleBadge: "desactualizado",
    sure: "¿Seguro?",
    localBadge: "🌱 de tu biblioteca",
    localOnly: (n) => "Sin coincidencias en la API – " + n + " de tu biblioteca",
    commonNames: "Nombres comunes",
    libLangsHint: "library_langs genera traducción + nombres populares para más idiomas en segundo plano – una petición LLM por idioma (consume tokens).",
    remove: "Quitar",
    ageToday: "hoy",
    ageDays: (d) => d === 1 ? "hace 1 día" : "hace " + d + " días",
    partialNote: "(registro incompleto – ⟳ Actualizar trae los detalles)",
  },
  pt: {
    placeholder: "Pesquisar planta… (ex.: Monstera)",
    searching: "Pesquisando…",
    found: (n) => n > 0 ? n + " planta" + (n === 1 ? "" : "s") + " encontrada" + (n === 1 ? "" : "s") : "Nenhuma planta encontrada",
    none: "Nenhuma planta encontrada",
    hint: "Digite um termo para encontrar plantas.",
    noEntity: "Ainda sem resultados – verifique a integração OpenPlantbook.",
    back: "← Voltar aos resultados",
    care: "Cuidados",
    loadingFor: (s) => "Carregando dados de «" + s + "»…",
    recent: "Pesquisas recentes",
    clear: "Limpar histórico",
    refresh: "Atualizar",
    fromCache: "do cache",
    cacheAge: (d) => " · cache: há " + d + " " + (d === 1 ? "dia" : "dias"),
    historyEmpty: "Sem histórico – inicie uma pesquisa.",
    langTitle: "Idioma do cartão",
    clickHint: "Clique para ver os cuidados",
    favorites: "⭐ Favoritos",
    favEmpty: "Ainda sem favoritos – toque no coração 🤍 de uma planta.",
    translate: "🤖 Traduzir",
    translating: "Traduzindo…",
    translateFail: "Falha na tradução – texto original",
    translateAuto: "Traduzir automaticamente os cuidados",
    // ── NOVO no v6 ──
    forceTranslate: "Traduzir novamente (ignorar o cache)",
    cacheClear: "Limpar cache de dados (pesquisas, traduções, nomes)",
    min: "Mín", max: "Máx",
    labels: {
      soil_moist: "Umidade do solo", soil_ec: "Condutividade",
      temp: "Temperatura", env_humid: "Umidade do ar", light: "Iluminação",
    },
    careLabels: {
      watering: "Rega", sunlight: "Luz", soil: "Solo",
      pruning: "Poda", fertilization: "Adubação",
    },
    // ── NOVO no v4 ──
    library: "Biblioteca",
    libraryEmpty: "A biblioteca ainda está vazia. Assim que você abrir uma planta (resultado da busca, detalhe ou cartão), ela será salva aqui como registro completo – 🌱 com cuidados e medições. 🪴",
    rename: "Renomear",
    renameHint: "Clique no nome para renomear (Enter = salvar, Esc = descartar)",
    update: "Atualizar",
    updated: "Atualizado",
    updateAll: "⟳ Atualizar tudo",
    staleBadge: "desatualizado",
    sure: "Tem certeza?",
    localBadge: "🌱 da sua biblioteca",
    localOnly: (n) => "Sem resultados na API – " + n + " da sua biblioteca",
    commonNames: "Nomes comuns",
    libLangsHint: "library_langs gera tradução + nomes populares para mais idiomas em segundo plano – uma requisição LLM por idioma (consome tokens).",
    remove: "Remover",
    ageToday: "hoje",
    ageDays: (d) => d === 1 ? "há 1 dia" : "há " + d + " dias",
    partialNote: "(registro incompleto – ⟳ Atualizar traz os detalhes)",
  },
};/* Sprach-Auflösung: auto → bekannte Sprache der HA-Instanz → en */
function opbResolveLang(hass, langCfg) {
  let lang = String(langCfg || "auto").toLowerCase();
  if (lang === "auto") {
    const hl = String((hass && hass.language) || "en").slice(0, 2).toLowerCase();
    lang = OPB_I18N[hl] ? hl : "en";
  }
  return OPB_I18N[lang] ? lang : "en";
}

function opbGetT(hass, langCfg) {
  return OPB_I18N[opbResolveLang(hass, langCfg)];
}

/* Persistierte Laufzeit-Sprachwahl (Dropdown in der Karte).
   Config `language` ist nur der DEFAULT – die gespeicherte Auswahl gewinnt. */
function opbSavedLang() {
  try { return localStorage.getItem(OPB_LANG_KEY); } catch (e) { return null; }
}
function opbSaveLang(l) {
  try { localStorage.setItem(OPB_LANG_KEY, l); } catch (e) {}
}
function opbEffectiveLang(cfg) {
  const saved = opbSavedLang();
  const l = String(saved || (cfg && cfg.language) || "auto").toLowerCase();
  return OPB_LANGS.indexOf(l) >= 0 ? l : "auto";
}
function opbLangLabel(l) {
  if (l === "auto") return "🌐 Auto";
  if (l === "zh") return "中文";
  return l.toUpperCase();
}

/* ═══════════════════ Cache (localStorage) + Migration v3→v4 ═══════════════════ */

/* Migration: wird bei JEDEM Laden ausgeführt (idempotent).
   - alte `plants`-Einträge ({ts,name,image}) → `library` als unvollständiger
     Snapshot (partial:true, ohne Messwerte/Care; ⟳ Aktualisiert das nach)
   - alte History-Einträge mit type "plant" werden verworfen (v4-History
     enthält NUR Suchbegriffe), Suchbegriffe bleiben erhalten. */
function opbMigrate(cache) {
  // plants → library
  if (cache.plants && typeof cache.plants === "object" && !cache.library) {
    cache.library = cache.library || {};
    Object.keys(cache.plants).forEach((pid) => {
      const p = cache.plants[pid] || {};
      if (!cache.library[pid]) {
        cache.library[pid] = {
          ts: p.ts || Date.now(),
          botanical: p.name || pid,
          display: p.name || pid,
          renamed: false,
          image: p.image || null,
          care: {}, metrics: {}, common_names: [],
          partial: true,
        };
      }
    });
    delete cache.plants; // alter Key wird nicht weiterbefüllt
  }
  // library-Einträge absichern (fehlende Felder nachrüsten)
  if (cache.library && typeof cache.library === "object") {
    Object.keys(cache.library).forEach((pid) => {
      const e = cache.library[pid];
      if (!e || typeof e !== "object") { delete cache.library[pid]; return; }
      e.care = (e.care && typeof e.care === "object") ? e.care : {};
      e.metrics = (e.metrics && typeof e.metrics === "object") ? e.metrics : {};
      e.common_names = Array.isArray(e.common_names) ? e.common_names : [];
      if (typeof e.renamed !== "boolean") e.renamed = !!e.renamed;
    });
  }
  // History: nur Suchbegriffe behalten (v3 hatte auch Pflanzen-Einträge)
  if (Array.isArray(cache.history)) {
    cache.history = cache.history.filter(
      (h) => h && typeof h.value === "string" && h.type !== "plant");
  }
}

function opbCacheLoad() {
  try {
    const d = JSON.parse(localStorage.getItem(OPB_CACHE_KEY));
    if (d && typeof d === "object") { opbMigrate(d); return d; }
  } catch (e) {}
  return {};
}

function opbCacheSave(cache) {
  try { localStorage.setItem(OPB_CACHE_KEY, JSON.stringify(cache)); } catch (e) {}
}

function opbCacheDays(config) {
  const n = parseInt(config && config.cache_days, 10);
  return Number.isFinite(n) ? n : 30; // Standard: 30 Tage
}

function opbHistoryMax(config) {
  const n = parseInt(config && config.history_max, 10);
  return Number.isFinite(n) ? n : 30; // Standard: 30 Einträge
}

/* NEU in v4: Mindestlänge für gespeicherte Suchbegriffe (Default 3, 0 = aus) */
function opbQueryMinLen(config) {
  const n = parseInt(config && config.query_min_len, 10);
  if (!Number.isFinite(n)) return 3;
  return n > 0 ? n : 0; // 0 (oder Negatives) = Längenprüfung aus
}

function opbCacheFresh(entry, cacheDays) {
  if (!entry || typeof entry.ts !== "number") return false;
  if (cacheDays < 0) return true;   // -1 = niemals ablaufen
  if (cacheDays <= 0) return false; // 0 = Cache aus
  return (Date.now() - entry.ts) <= cacheDays * 86400000;
}

function opbPruneSection(cache, name, cacheDays) {
  const sec = cache[name];
  if (!sec || typeof sec !== "object") return;
  if (cacheDays <= 0) { cache[name] = {}; return; }
  const now = Date.now(), maxAge = cacheDays * 86400000;
  for (const k of Object.keys(sec)) {
    const e = sec[k];
    if (!e || typeof e.ts !== "number" || now - e.ts > maxAge) delete sec[k];
  }
}

function opbPrune(cache, cacheDays) {
  // ACHTUNG: cache_days gilt NUR für Daten-Caches (searches, translations, names).
  // library, FAVORiten und HISTORY sind Nutzer-Daten und werden von cache_days
  // – auch bei 0 – NIEMALS gelöscht! Die History wird nur durch history_max
  // begrenzt bzw. explizit per "Verlauf löschen" geleert; die Bibliothek nur
  // per Eintrag-✕ (Entfernen).
  if (cacheDays < 0) return; // -1 = nichts löschen (permanent)
  opbPruneSection(cache, "searches", cacheDays);
  opbPruneSection(cache, "translations", cacheDays);
  opbPruneSection(cache, "names", cacheDays); // NEU in v4: Volkssnamen-Cache
}

/* NEU in v4: History enthält NUR noch Suchbegriffe (type "query").
   Dedup + "nach vorne" + history_max (0/-1 = unbegrenzt mit Limit 200 + Scroll). */
function opbHistoryAddQuery(cache, query, config) {
  cache.history = Array.isArray(cache.history) ? cache.history : [];
  cache.history = cache.history.filter(
    (h) => !(h && h.type === "query" && h.value === query));
  cache.history.unshift({ type: "query", value: query, ts: Date.now() });
  const max = opbHistoryMax(config);
  if (max > 0) cache.history = cache.history.slice(0, max);
  else if (cache.history.length > OPB_HISTORY_LIMIT) {
    // 0/-1 = unbegrenzt gespeichert, aber visuelle Obergrenze (Scroll im Container)
    cache.history.length = OPB_HISTORY_LIMIT;
  }
}

/* ---------- Favoriten (Nutzer-Daten, ignoriert cache_days) ---------- */
function opbIsFav(pid) {
  const c = opbCacheLoad();
  return !!(c.favorites && c.favorites[pid]);
}

function opbToggleFav(pid, name, image) {
  if (!pid) return;
  const cache = opbCacheLoad();
  cache.favorites = cache.favorites || {};
  if (cache.favorites[pid]) delete cache.favorites[pid]; // Toggle aus
  else cache.favorites[pid] = { ts: Date.now(), name: name || pid, image: image || null };
  opbCacheSave(cache); // Favoriten werden von opbPrune bewusst NICHT angefasst
}

/* ═══════════════════ Bibliothek 🌱 (Nutzer-Daten, Volldatensatz-Snapshots) ═══════════════════
 * Snapshot je pid: { ts, botanical (fest), display (editierbar), renamed (Marker),
 * image, care:{…}, metrics:{…}, common_names:[…], partial, live_ts }.*
 * Wird von cache_days NIEMALS gelöscht – nur durch ✕ (pro Eintrag). */

function opbLibraryGet(pid) {
  const c = opbCacheLoad();
  return (c.library && c.library[pid]) || null;
}

/* Care-/Messwerte aus einer HA-Entität vollständig in den Snapshot heben */
function opbSnapshotFromAttrs(a) {
  const care = {}, metrics = {};
  OPB_CARE_FIELDS.forEach((k) => {
    const v = a[k];
    if (v !== undefined && v !== null && typeof v !== "object" && String(v).trim()) care[k] = String(v).trim();
  });
  OPB_METRIC_FIELDS.forEach((k) => {
    if (a[k] !== undefined && a[k] !== null) metrics[k] = a[k];
  });
  return { care, metrics, image: a.image_url || null };
}

/* Beim Öffnen einer Pflanze (Suchergebnis-Klick, Detail, Modal, plant-card,
   species_helper) entsteht/aktualisiert sich hier der Bibliotheks-Eintrag.
   Anzeigename-Default: common_name der UI-Sprache (falls gecacht) sonst
   botanisch; Nutzer-Umbenennung (renamed:true) wird NIE überschrieben. */
function opbLibraryUpsert(hass, pid, opts) {
  if (!pid) return;
  opts = opts || {};
  const cache = opbCacheLoad();
  cache.library = cache.library || {};
  let e = cache.library[pid];
  const st = hass.states[opbEntityId(pid)];
  const a = (st && st.attributes) || null;
  const now = Date.now();
  if (!e) {
    e = cache.library[pid] = {
      ts: now, botanical: pid, display: "", renamed: false,
      image: null, care: {}, metrics: {}, common_names: [],
      partial: true, live_ts: null,
    };
  }
  e.ts = now;
  // Live-Daten einarbeiten, wenn die Entität existiert
  if (a) {
    e.partial = false;
    e.live_ts = st.last_updated || null;
    const bot = a.display_pid || a.name;
    if (bot) {
      e.botanical = bot; // botanischer Name ist FEST (immer aus den Daten)
      // Anzeigename-Default nachziehen, solange nicht selbst umbenannt
      const names = ((cache.names || {})[pid + "|" + opbEffectiveLang(hass)] || {}).names;
      if (!e.renamed) e.display = (names && names[0]) || bot;
    }
    if (a.image_url) e.image = a.image_url;
    const snap = opbSnapshotFromAttrs(a);
    if (Object.keys(snap.care).length) e.care = snap.care;
    if (Object.keys(snap.metrics).length) e.metrics = snap.metrics;
  }
  if (opts.hintName && !e.renamed) {
    // Titel einer plant-card = bewusste Nutzer-Wahl → wie Umbenennung behandeln
    e.display = opts.hintName;
    e.renamed = true;
  }
  // Bild auch in Favoriten nachtragen (wie in v3)
  if (e.image && cache.favorites && cache.favorites[pid] && !cache.favorites[pid].image) {
    cache.favorites[pid].image = e.image;
  }
  opbCacheSave(cache);
}

/* Library-Sync beim hass-Update: wenn die Entität existiert und neuer ist als
   der Snapshot (live_ts), werden Care/Messwerte/Bild/botanischer Name
   nachgezogen – Anzeigename (falls umbenannt) und common_names bleiben. */
function opbLibrarySync(hass) {
  const cache = opbCacheLoad();
  if (!cache.library) return false;
  let changed = false;
  Object.keys(cache.library).forEach((pid) => {
    const e = cache.library[pid];
    const st = hass.states[opbEntityId(pid)];
    if (!st || !st.attributes) return;
    const lu = st.last_updated || null;
    if (lu && e.live_ts === lu && !e.partial) return; // Snapshot ist aktuell
    e.live_ts = lu;
    e.ts = Date.now();
    e.partial = false;
    const a = st.attributes;
    if (a.display_pid || a.name) e.botanical = a.display_pid || a.name;
    if (a.image_url) e.image = a.image_url;
    const snap = opbSnapshotFromAttrs(a);
    if (Object.keys(snap.care).length) e.care = snap.care;
    if (Object.keys(snap.metrics).length) e.metrics = snap.metrics;
    // Anzeigename-Default nachziehen (leer = noch nie gesetzt), solange der
    // Nutzer nicht selbst umbenannt hat (renamed-Marker)
    if (!e.renamed && !e.display && e.botanical) e.display = e.botanical;
    changed = true;
  });
  if (changed) opbCacheSave(cache);
  return changed;
}

function opbLibraryRename(pid, newName) {
  newName = String(newName || "").trim();
  if (!pid || !newName) return;
  const cache = opbCacheLoad();
  const e = cache.library && cache.library[pid];
  if (!e) return;
  e.display = newName;
  e.renamed = true; // Marker: LLM-Default überschreibt die Nutzer-Wahl nie wieder
  e.ts = Date.now();
  // Favoriten mitziehen, falls derselbe pid dort liegt
  if (cache.favorites && cache.favorites[pid]) cache.favorites[pid].name = newName;
  opbCacheSave(cache);
}

/* Entfernen aus der Bibliothek; der Favorit wird dann auch dort entfernt */
function opbLibraryRemove(pid) {
  const cache = opbCacheLoad();
  if (cache.library) delete cache.library[pid];
  if (cache.favorites) delete cache.favorites[pid];
  opbCacheSave(cache);
}

/* ⟳ Aktualisieren (pro Eintrag oder global): openplantbook.get triggern;
   der Snapshot wird aktualisiert, sobald die Entität zurückkommt (Sync
   beim nächsten hass-Setzt). */
function opbLibraryRefresh(hass, pids) {
  (pids || []).forEach((pid) => {
    if (!pid) return;
    hass.callService(OPB_DOMAIN, "get", { species: pid, include: "care" });
  });
}

/* LOKAL-ZUERST-SUCHE: case-insensitive Substring gegen Anzeigename,
   common_names und botanischen Namen (pid-Treffer zählen auch). */
function opbLibrarySearch(library, q) {
  const needle = String(q || "").trim().toLowerCase();
  const out = [];
  if (!needle || !library) return out;
  Object.keys(library).forEach((pid) => {
    const e = library[pid];
    if (!e) return;
    const hay = [e.display, e.botanical, pid]
      .concat(Array.isArray(e.common_names) ? e.common_names : [])
      .filter(Boolean)
      .map((s) => String(s).toLowerCase());
    if (hay.some((s) => s.indexOf(needle) >= 0)) out.push(pid);
  });
  return out;
}

/* v6: DYNAMISCHE Namensauflösung zur RENDER-Zeit – der Anzeigename folgt der
   UI-Sprache OHNE Reload (Bugfix: vorher wurde e.display NUR in
   opbStoreTranslation gesetzt, ein Cache-Treffer oder Sprachwechsel zeigte
   daher den alten Namen bis zum Reload). Reihenfolge:
   a) Bibliotheks-Eintrag renamed:true → e.display (Nutzer-Wahl ist heilig)
   b) sonst gecachte names[pid|lang][0] der AKTUELLEN UI-Sprache
   c) sonst e.display (alter Default)   d) sonst botanischer Name/ pid. */
function opbLibDisplayName(pid, lang) {
  const cache = opbCacheLoad();
  const lib = (cache.library || {})[pid];
  const names = ((cache.names || {})[pid + "|" + lang] || {}).names || [];
  if (lib) {
    if (lib.renamed && lib.display) return lib.display;
    if (names.length) return names[0];
    if (lib.display) return lib.display;
    return lib.botanical || pid;
  }
  if (names.length) return names[0];
  return pid;
}

/* v6: e.display bei Cache-Treffern nachziehen (cheap, kein Request), solange
   der Nutzer nicht selbst umbenannt hat (renamed-Marker). */
function opbApplyNamesToLibrary(pid, lang) {
  const cache = opbCacheLoad();
  const e = cache.library && cache.library[pid];
  if (e && !e.renamed) {
    const names = ((cache.names || {})[pid + "|" + lang] || {}).names;
    if (names && names.length) e.display = names[0];
  }
  opbCacheSave(cache);
}

/* v6: Daten-Cache löschen (Knopf 🗑 im Karten-Header). Löscht NUR
   searches + translations + names – library / Favoriten / Verlauf sind
   Nutzer-Daten und werden NIEMALS angefasst (konsistent zur cache_days-
   Philosophie). */
function opbCacheClearData() {
  const cache = opbCacheLoad();
  delete cache.searches;
  delete cache.translations;
  delete cache.names;
  opbCacheSave(cache);
}

/* ═══════════════════ KI: Übersetzung + common_names (conversation/process) ═══════════════════ */
function opbCareTexts(attrs) {
  const out = {};
  OPB_CARE_FIELDS.forEach((k) => {
    const v = attrs && attrs[k];
    if (v === undefined || v === null || typeof v === "object") return;
    const s = String(v).trim();
    if (s) out[k] = s;
  });
  return out;
}

// Robustes JSON-Parsing: ```-Fences weg, erstes { bis letztes }, try/catch oben
function opbParseJsonLoose(txt) {
  let s = String(txt || "").trim();
  s = s.replace(/^```[a-zA-Z]*\s*/, "").replace(/\s*```$/, "");
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("Keine JSON-Objekte in der Antwort gefunden");
  return JSON.parse(s.slice(a, b + 1)); // wirft bei ungültigem JSON → Aufrufer fängt ab
}

/* ---------- Übersetzung: zweistufige Toleranz (v5) ----------
 * Stufe 1 = striktes JSON (Happy Path, wie v4), Stufe 2 = einfaches Zeilen-
 * format für kleine Modelle (270M-Klasse). Beide Prompts tragen "/no_think"
 * FEST (Qwen3-Denk-Schleifen sind für Übersetzungen wertlos und gefährden
 * kleine Kontextfenster; für Nicht-Qwen-Modelle neutraler Text).
 * Kosten: Normalfall 1 Request pro Pflanze+Sprache, Fehlerfall max. 2.
 * Die Karte sendet bewusst KEINE Sampling-Parameter ans Modell – das regelt
 * der Nutzer serverseitig. */

/* Kontext für beide Stufen: Care-Texte, Ziel­sprache, botanischer Name */
function opbTranslateContext(hass, pid, lang) {
  const st = hass.states[opbEntityId(pid)];
  const a = (st && st.attributes) || null;
  return {
    texts: opbCareTexts(a),
    target: OPB_LANG_NAMES[lang] || lang,
    botanical: (a && (a.display_pid || a.name)) || pid,
  };
}

/* letzten Ausweg für wirklich unbekannte Agent-Formen: rekursiv nach
   text-artigen Feldern suchen (speech/text/plain/message/content/output/
   response), längster Treffer gewinnt. Läuft NUR, wenn alle bekannten
   Formen leer waren. */
function opbDeepFindText(obj, depth) {
  if (!obj || depth > 6) return null;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      const f = opbDeepFindText(obj[i], depth + 1);
      if (f) return f;
    }
    return null;
  }
  if (typeof obj !== "object") return null;
  let best = null;
  Object.keys(obj).forEach((key) => {
    const v = obj[key];
    if (typeof v === "string") {
      if (/^(speech|text|plain|message|content|output|response)$/i.test(key)
          && v.trim() && (!best || v.length > best.length)) best = v;
    } else if (v && typeof v === "object") {
      const f = opbDeepFindText(v, depth + 1);
      if (f && (!best || f.length > best.length)) best = f;
    }
  });
  return best;
}

/* EIN conversation/process-Request; Antwortform SO robust wie möglich Treat:
   HA-Standard ist das ConversationResult  res.response.speech.plain.speech
   ("…"); weitere gebräuchliche Formen: speech.text, speech/response/res als
   String. Ohne Text: Wurf + Rohform (gekürzt) in die Konsole, damit fremde
   Agent-Formen sofort diagnostizierbar sind. */
async function opbCallConversation(hass, prompt, lang, opts) {
  const msg = { type: "conversation/process", text: prompt, language: lang };
  if (opts && opts.agent) msg.agent_id = opts.agent; // z. B. conversation.gemma3fix
  const res = await hass.callWS(msg);
  const candidates = [
    res && res.response && res.response.speech && res.response.speech.plain
      && res.response.speech.plain.speech, // HA-Standard (ConversationResult)
    res && res.response && res.response.speech && res.response.speech.text,
    res && res.response && typeof res.response.speech === "string"
      ? res.response.speech : null,
    res && res.response && typeof res.response === "string"
      ? res.response : null,
    res && res.speech && res.speech.plain && res.speech.plain.speech,
    res && res.speech && res.speech.text,
    typeof res === "string" ? res : null,
  ];
  let out = null;
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (typeof c === "string" && c.trim()) { out = c; break; }
  }
  let deep = false;
  if (!out) {
    out = opbDeepFindText(res, 0); // letzter Ausweg: Tiefensuche
    deep = !!out;
    if (deep) {
      let raw = "";
      try { raw = JSON.stringify(res).slice(0, 200); } catch (e) {}
      console.info("[openplantbook] Unübliche Antwortform – Text per Tiefensuche "
        + "gefunden. Rohform:", raw);
    }
  }
  if (!out) {
    let raw = "";
    try { raw = JSON.stringify(res).slice(0, 300); } catch (e) { raw = String(res); }
    // warn (nicht debug): soll IMMER sichtbar sein, damit die echte Form
    // eines fremden Agenten in einem Schritt diagnosefähig ist
    console.warn("[openplantbook] conversation/process – unbekanntes Antwortformat "
      + "(Tiefensuche fand nichts):", raw);
    throw new Error("conversation/process lieferte keinen Text");
  }
  return String(out);
}

/* Toleranter Zeilen-Parser (Stufe 2): Feldname case-insensitiv, Split am
   ersten ":" (auch "：" mancher Modelle), common_names per Komma splitten,
   Leere Zeilen / Bullshit drumherum (Listen-Marker, Markdown, Zeilen ohne
   ":") ignorieren. Unbekannte Feldnamen verwerfen wir. */
function opbParseLinesLoose(txt) {
  const map = {};
  const names = [];
  String(txt || "").split(/\r?\n/).forEach((raw) => {
    let s = String(raw || "").trim().replace(/^[-*•>]+\s+/, "");
    if (!s) return;
    let idx = s.indexOf(":");
    if (idx < 0) idx = s.indexOf("："); // Vollkreis-Doppelpunkt
    if (idx < 0) return; // keine Feldzeile → ignorieren
    const field = s.slice(0, idx).replace(/[*_"'`\s]/g, "").toLowerCase();
    const value = s.slice(idx + 1).replace(/[*]/g, "").trim();
    if (!value) return;
    if (field === "common_names" || field === "commonnames") {
      value.split(",").forEach((n) => {
        // v5.2: auch eckige Klammern/Leerzeichen drumherum tolerieren
        const t = n.replace(/^[\s[("'`]+|[\s)\]"'`]+$/g, "").trim();
        if (t) names.push(t);
      });
      return;
    }
    if (OPB_CARE_FIELDS.indexOf(field) >= 0 && !(field in map)) map[field] = value;
  });
  return { map: map, names: names.slice(0, 8) };
}

/* STUFE 1 (Happy Path, wie v4): Care-Texte UND common_names in EINEM
   strikten JSON-Request (conversation/process, synchron über WebSocket –
   ohne Server, ohne API-Key im Frontend). Antwort-JSON:
   { ...übersetzte Care-Felder, common_names:[…] }.
   Bei Parse-Fehler oder leeren Ergebnissen wirft die Funktion (→ Stufe 2).
   Namen/pid werden NIEMALS übersetzt; common_names sind ZUSÄTZLICHE
   gebräuchliche Volkssprache-Namen in der Zielsprache. */
async function opbTranslateCare(hass, pid, lang, opts) {
  const ctx = opbTranslateContext(hass, pid, lang);
  const texts = ctx.texts;
  const prompt =
    "You are helping a home garden app. The plant is \"" + ctx.botanical + "\".\n" +
    "Task 1: Translate the values of this JSON to " + ctx.target + ". The values are " +
    "plant-care notes. Keep the same keys; translate only the string values.\n" +
    "Task 2: Add a key \"common_names\": an array of common vernacular names of " +
    "this plant in " + ctx.target + " (people's everyday names, no scientific name; " +
    "empty array if unsure).\n" +
    "Respond with ONLY a valid JSON object. No markdown, no explanations.\n" +
    JSON.stringify(texts) +
    "\n/no_think"; // Denk-Modus FEST aus (v5, Begründung im Header)
  const out = await opbCallConversation(hass, prompt, lang, opts);
  const parsed = opbParseJsonLoose(out);
  // Nurekannte Care-Felder übernehmen; fehlende Felder bleiben im Original
  const map = {};
  Object.keys(texts).forEach((k) => {
    if (typeof parsed[k] === "string" && parsed[k].trim()) map[k] = parsed[k];
  });
  // common_names-Robustheit (v5.2): Modelle liefern oft einen String statt
  // eines Arrays ("Monstera, Kräuterhaus") oder ein Objekt {names:[…]}
  let namesRaw = parsed.common_names;
  if (typeof namesRaw === "string") namesRaw = namesRaw.split(",");
  else if (namesRaw && !Array.isArray(namesRaw) && typeof namesRaw === "object") {
    namesRaw = Array.isArray(namesRaw.names) ? namesRaw.names : null;
  }
  const names = Array.isArray(namesRaw)
    ? namesRaw.map((s) => String(s).trim()).filter(Boolean).slice(0, 8)
    : [];
  if (!Object.keys(map).length && !names.length) {
    throw new Error("Übersetzung lieferte weder Care-Felder noch common_names");
  }
  return { map: map, names: names };
}

/* STUFE 2 (Toleranz): einfaches Zeilen-Format "feldname: übersetzter Text",
   das auch 270M-Klasse-Modelle erreichen. Läuft NUR, wenn Stufe 1 scheiterte,
   und kostet genau einen zusätzlichen Request. */
async function opbTranslateCareLines(hass, pid, lang, opts) {
  const ctx = opbTranslateContext(hass, pid, lang);
  const fieldRows = OPB_CARE_FIELDS.map((k) => k + ": …").join("\n");
  const originals = Object.keys(ctx.texts)
    .map((k) => k + ": " + ctx.texts[k]).join("\n");
  const prompt =
    "Translate the plant care notes of \"" + ctx.botanical + "\" to " + ctx.target + ".\n" +
    "Answer ONLY with lines in this format (field name, colon, translated text):\n" +
    fieldRows + "\n" +
    "common_names: Name1, Name2\n" +
    "Keep the field names exactly as shown. No explanations, no markdown.\n" +
    (originals ? "\nOriginal notes:\n" + originals + "\n" : "") +
    "/no_think"; // Denk-Modus FEST aus (v5, Begründung im Header)
  const out = await opbCallConversation(hass, prompt, lang, opts);
  const r = opbParseLinesLoose(out);
  if (!Object.keys(r.map).length && !r.names.length) {
    throw new Error("Zeilen-Format lieferte keine Felder (Antwort-Anfang: \""
      + String(out).slice(0, 80).replace(/\s+/g, " ") + "\")");
  }
  return r;
}

/* ZWEISTUFIGER ORCHESTRATOR (v5): Stufe 1 → bei Misserfolg (Parse-Fehler
   ODER keine Felder/Namen) automatisch Stufe 2. Teil-Ergebnisse sind ok:
   fehlende Felder = Originaltext. Scheitern beide Stufen → Wurf mit BEIDEN
   Ursachen; der Aufrufer zeigt dann Originaltext + i18n-Meldung
   "Übersetzung fehlgeschlagen" (nie stillschweigend) und warnt in der
   Konsole. Läuft komplett async (busy-State) – blockiert die UI nie. */
async function opbTranslateCareTolerant(hass, pid, lang, opts) {
  try {
    return await opbTranslateCare(hass, pid, lang, opts);
  } catch (e1) {
    console.info("[openplantbook] Übersetzung Stufe 1 (JSON) fehlgeschlagen – "
      + "Stufe 2 (Zeilenformat) folgt:", e1 && e1.message);
    try {
      return await opbTranslateCareLines(hass, pid, lang, opts);
    } catch (e2) {
      console.warn("[openplantbook] Übersetzung endgültig fehlgeschlagen – "
        + "Stufe 1 (JSON): " + (e1 && e1.message)
        + " | Stufe 2 (Zeilenformat): " + (e2 && e2.message));
      throw new Error("Stufe 1 (JSON): " + (e1 && e1.message)
        + " | Stufe 2 (Zeilenformat): " + (e2 && e2.message));
    }
  }
}

/* Übersetzungs- + Namen-Ergebnis persistieren. translations und names sind
   EIGENE Cache-Sektionen – jede Sprache SEPARAT ("pid|lang"), überschreibt
   nie eine andere Sprache. common_names ernähren die Lokal-Suche und den
   Anzeigename-Default, solange der Nutzer nicht umbenannt hat. */
function opbStoreTranslation(pid, lang, result) {
  const cache = opbCacheLoad();
  const key = pid + "|" + lang;
  const now = Date.now();
  if (result.map && Object.keys(result.map).length) {
    cache.translations = cache.translations || {};
    cache.translations[key] = { ts: now, map: result.map };
  }
  if (result.names && result.names.length) {
    cache.names = cache.names || {};
    cache.names[key] = { ts: now, names: result.names };
    const e = cache.library && cache.library[pid];
    if (e) {
      // v6 BONUS-FIX: common_names wurden NIE aus dem LLM-Ergebnis in den
      // Bibliotheks-Eintrag geschrieben (nur init/Migration) → die Lokal-
      // Suche durch common_names funktionierte nie wirklich. Jetzt mergen:
      // Dedupe case-insensitive, Cap 12 (älteste Einträge fallen raus).
      e.common_names = Array.isArray(e.common_names) ? e.common_names : [];
      const seen = {};
      e.common_names.forEach((s) => { seen[String(s).trim().toLowerCase()] = true; });
      result.names.forEach((nm) => {
        const v = String(nm || "").trim();
        const k = v.toLowerCase();
        if (v && !seen[k]) { seen[k] = true; e.common_names.push(v); }
      });
      if (e.common_names.length > 12) {
        e.common_names = e.common_names.slice(e.common_names.length - 12);
      }
      // Anzeigename-Default nachziehen (renamed:true schützt die Nutzer-Wahl)
      if (!e.renamed) e.display = result.names[0];
    }
  }
  opbCacheSave(cache);
}

/* Hintergrund-Job: common_names (+ Übersetzung) für eine Pflanze erzeugen,
   falls für die Zielsprache noch kein frischer names-Eintrag existiert.
   FEUERT & VERGISST (kein UI-Blocking); Fehler sind harmlos (nur ein Log),
   da die Originaldaten weiter funktionieren (Übersetzung ist Opt-in). */
function opbEnsureNamesBackground(hass, pid, lang, config) {
  const cache = opbCacheLoad();
  const key = pid + "|" + lang;
  const hit = (cache.names || {})[key];
  if (hit && opbCacheFresh(hit, opbCacheDays(config))) return; // schon vorhanden
  opbTranslateCareTolerant(hass, pid, lang, { agent: config && config.agent }) // zweistufig (v5)
    .then((r) => { opbStoreTranslation(pid, lang, r); })
    .catch((e) => {
      // Nie stillschweigend im UI – hier genügt ein Konsolen-Log, da die
      // Originaldaten weiter funktionieren
      console.info("[openplantbook] common_names-Hintergrundabruf für " + key
        + " fehlgeschlagen:", e && e.message);
    });
}

/* ---------- Gemeinsames CSS (Modal + Karten) ---------- */
const OPB_CSS = `
  .opb-loading { padding: 12px; opacity: .7; font-style: italic; }
  .opb-img { width: 100%; max-height: 260px; object-fit: cover;
             border-radius: 10px; margin-bottom: 10px; display: block; }
  .opb-name { font-size: 1.15em; font-weight: 600; }
  .opb-pid { opacity: .6; font-style: italic; margin-bottom: 10px; }
  .opb-table { width: 100%; border-collapse: collapse; margin: 8px 0; font-size: .92em; }
  .opb-table th, .opb-table td { padding: 4px 8px; border-bottom: 1px solid
    rgba(128,128,128,.25); text-align: left; }
  .opb-table th { opacity: .6; font-weight: 500; }
  .opb-care-title { font-weight: 600; margin: 10px 0 4px; }
  .opb-care { margin: 4px 0; line-height: 1.45; font-size: .93em; }
  .opb-tr-btn { border: 1px solid rgba(128,128,128,.4); border-radius: 6px;
    background: transparent; color: inherit; font-size: .8em; padding: 2px 8px;
    cursor: pointer; margin-left: 8px; }
  .opb-tr-btn:hover { border-color: var(--primary-color, #03a9f4); }
  /* v6: "Neu übersetzen" – kleiner BLAUER Kreis mit Pfeil (⟳) */
  .opb-tr-force { border-radius: 50%; width: 26px; height: 26px; padding: 0;
    color: var(--primary-color, #03a9f4); border-color: var(--primary-color, #03a9f4);
    font-weight: bold; line-height: 1; vertical-align: middle; }
  .opb-tr-busy { font-size: .8em; opacity: .7; margin-left: 8px; font-style: italic; }
  .opb-tr-fail { font-size: .85em; color: #e67e22; margin: 4px 0; }
`;

if (!document.getElementById("opb-styles")) {
  const st = document.createElement("style");
  st.id = "opb-styles";
  st.textContent = OPB_CSS + `
    #opb-wiki-overlay { position: fixed; inset: 0; background: rgba(0,0,0,.55);
      z-index: 9999; display: flex; align-items: center; justify-content: center;
      padding: 16px; }
    #opb-wiki-box { background: var(--card-background-color, #1e1e1e);
      color: var(--primary-text-color, #eaeaea); border-radius: 16px;
      max-width: 480px; width: 100%; max-height: 85vh; overflow: auto;
      padding: 20px; position: relative;
      box-shadow: 0 10px 35px rgba(0,0,0,.45); }
    #opb-wiki-close { position: absolute; top: 8px; right: 10px; border: none;
      background: transparent; color: inherit; font-size: 26px; cursor: pointer;
      line-height: 1; opacity: .7; }
    #opb-wiki-close:hover { opacity: 1; }
  `;
  document.head.appendChild(st);
}

/* ---------- Herz-Button (Favoriten-Toggle) ----------
   v4: Herzen gibt es NUR noch in Suchergebnisliste UND Bibliothek
   (im Verlauf entfällt das Herz – dort stehen nur Suchbegriffe). */
function opbFavBtn(pid, name, image, faved) {
  return '<button class="opb-fav" data-fav="' + opbEsc(pid) + '"'
    + ' data-name="' + opbEsc(name || pid) + '"'
    + ' data-image="' + opbEsc(image || "") + '"'
    + ' title="' + (faved ? "★" : "☆") + '">' + (faved ? "❤️" : "🤍") + '</button>';
}

/* ---------- Detail-HTML (Bild + Werte + Pflege + Übersetzen) ----------
   opts: { translations, translating, error, onTranslate }
   snapshot: optionaler Bibliotheks-Snapshot – wird gerendert, wenn die
   HA-Entität fehlt/unknown ist (Snapshot ist die Wahrheit der Bibliothek;
   Live-Daten haben Vorrang, wenn die Entität existiert). */
function opbDetailHtml(hass, species, lang, opts, snapshot) {
  opts = opts || {};
  const t = OPB_I18N[opbResolveLang(hass, lang)];
  const st = hass.states[opbEntityId(species)];
  const a = (st && st.attributes) || null;
  // Live-Daten nur werten, wenn die Entität echte Inhalte liefert
  const hasLive = !!(a && (a.name || a.display_pid
    || OPB_CARE_FIELDS.some((k) => typeof a[k] === "string" && a[k].trim())));
  if (!hasLive && !snapshot) {
    opbFetch(hass, species); // Daten anstoßen, dann beim nächsten hass-Update rendern
    return '<div class="opb-loading">' + opbEsc(t.loadingFor(species)) + '</div>';
  }
  const care = {}, metrics = {};
  let image = null, botanical = species;
  if (hasLive) {
    // Vorrang: Live-Daten (die Entität ist frischer als jeder Snapshot)
    botanical = a.display_pid || a.name || species;
    image = a.image_url || (snapshot && snapshot.image) || null;
    OPB_CARE_FIELDS.forEach((k) => {
      const v = a[k];
      if (typeof v === "string" && v.trim()) care[k] = v.trim();
    });
    OPB_METRIC_FIELDS.forEach((k) => {
      if (a[k] !== undefined && a[k] !== null) metrics[k] = a[k];
    });
    // Lücken (z. B. Care-Felder, die die Entität gerade nicht liefert)
    // mit dem Snapshot auffüllen
    if (!Object.keys(care).length && snapshot && snapshot.care) Object.assign(care, snapshot.care);
  } else {
    // Snapshot-Fallback (Entität fehlt/unknown): alles aus dem Bibliotheks-Eintrag
    botanical = (snapshot && snapshot.botanical) || species;
    image = (snapshot && snapshot.image) || null;
    if (snapshot) {
      Object.assign(care, snapshot.care || {});
      Object.assign(metrics, snapshot.metrics || {});
    }
  }
  // v6: Anzeigename folgt der UI-SPRACHE (dynamisch zur Render-Zeit):
  // renamed:true → Nutzer-Wahl heilig; sonst names-Cache der AKTUELLEN
  // Sprache; sonst e.display; sonst botanisch.
  const langR = opbResolveLang(hass, lang);
  const namesHit = (opbCacheLoad().names || {})[species + "|" + langR];
  const cachedNames = (namesHit && namesHit.names) || [];
  let displayName;
  if (snapshot && snapshot.renamed && snapshot.display) displayName = snapshot.display;
  else if (cachedNames.length) displayName = cachedNames[0];
  else if (snapshot && snapshot.display) displayName = snapshot.display;
  else displayName = botanical;
  let html = "";
  if (image) {
    html += '<img class="opb-img" src="' + opbEsc(encodeURI(image)) + '" alt="' + opbEsc(displayName) + '">';
  }
  html += '<div class="opb-name">' + opbEsc(displayName) + '</div>';
  html += '<div class="opb-pid">' + opbEsc(botanical)
    + (snapshot && snapshot.partial ? " " + opbEsc(t.partialNote) : "") + '</div>';

  const row = (label, min, max, unit) =>
    (min !== undefined && max !== undefined)
      ? '<tr><td>' + opbEsc(label) + '</td><td>' + opbEsc(min) + '</td><td>' + opbEsc(max) + '</td><td>' + opbEsc(unit) + '</td></tr>'
      : "";
  const mrow = (label, minK, maxK, unit) =>
    row(label, metrics[minK], metrics[maxK], unit);
  const rows = [
    mrow(t.labels.soil_moist, "min_soil_moist", "max_soil_moist", "%"),
    mrow(t.labels.soil_ec, "min_soil_ec", "max_soil_ec", "µS/cm"),
    mrow(t.labels.temp, "min_temp", "max_temp", "°C"),
    mrow(t.labels.env_humid, "min_env_humid", "max_env_humid", "%"),
    mrow(t.labels.light, "min_light_lux", "max_light_lux", "lx"),
  ].join("");
  if (rows) {
    html += '<table class="opb-table"><tr><th></th><th>' + opbEsc(t.min) + '</th><th></th><th>' + opbEsc(t.max) + '</th><th></th></tr>' + rows + '</table>';
  }
  // Gebräuchliche Namen (common_names) anzeigen, wenn vorhanden
  const names = cachedNames.length
    ? cachedNames
    : ((snapshot && snapshot.common_names) || []);
  if (names.length) {
    html += '<div class="opb-care"><b>' + opbEsc(t.commonNames) + ':</b> ' + opbEsc(names.join(", ")) + '</div>';
  }
  const trMap = opts.translations || null;
  const careHtml = OPB_CARE_FIELDS
    .filter((k) => care[k])
    .map((k) => {
      const label = t.careLabels[k] || k;
      const txt = (trMap && trMap[k]) || care[k]; // fehlende Übersetzung → Original
      return '<div class="opb-care"><b>' + opbEsc(label) + ':</b> ' + opbEsc(txt) + '</div>';
    })
    .join("");
  if (careHtml || opts.onTranslate || opts.translating) {
    html += '<div class="opb-care-title">' + opbEsc(t.care);
    if (opts.translating) {
      html += ' <span class="opb-tr-busy">⏳ ' + opbEsc(t.translating) + '</span>';
    } else if (opts.onTranslate) {
      html += ' <button class="opb-tr-btn">' + opbEsc(t.translate) + '</button>';
      // v6: ⟳ "Neu übersetzen" – NUR wenn die aktuelle Übersetzung aus dem
      // CACHE stammt (force ignoriert den Cache und requestet neu; gegen
      // verstümmelte/sperrige Cache-Einträge)
      if (opts.force) {
        html += ' <button class="opb-tr-btn opb-tr-force" title="'
          + opbEsc(t.forceTranslate) + '">⟳</button>';
      }
    }
    html += '</div>' + careHtml;
    // Fallback transparent machen: Original + klare Statusmeldung
    if (opts.error) {
      html += '<div class="opb-tr-fail">⚠ ' + opbEsc(t.translateFail) + '</div>';
    }
  }
  return html;
}

/* ---------- Modal (Info-Fenster) ---------- */
let opbModal = null; // { hass, species, lang, config, translations, translating, error }

function opbCloseModal() {
  const el = document.getElementById("opb-wiki-overlay");
  if (el) el.remove();
  opbModal = null;
}

function opbRenderModal() {
  if (!opbModal) return;
  const box = document.getElementById("opb-wiki-box");
  if (!box) return;
  const content = box.querySelector(".opb-modal-content");
  if (!content) return;
  // Snapshot frisch laden: ohne Entität rendert das Modal aus der Bibliothek
  const snapshot = opbLibraryGet(opbModal.species);
  content.innerHTML = opbDetailHtml(opbModal.hass, opbModal.species, opbModal.lang, {
    translations: opbModal.translations,
    translating: opbModal.translating,
    error: opbModal.error,
    force: !!opbModal.transFromCache, // v6: ⟳ nur bei Cache-Herkunft
    onTranslate: opbModal.translating ? null : () => opbModalTranslate(),
  }, snapshot);
  const btn = content.querySelector(".opb-tr-btn:not(.opb-tr-force)");
  if (btn) btn.onclick = () => opbModalTranslate();
  const fbtn = content.querySelector(".opb-tr-force");
  if (fbtn) fbtn.onclick = () => opbModalTranslate(true);
}

/* v6: force=true überspringt den Cache-Lookup komplett ("Neu übersetzen").
   Gleicher Pfad wie die Detailansicht – keine Doppel-Logik. */
function opbModalTranslate(force) {
  if (!opbModal || opbModal.translating) return;
  const hass = opbModal.hass, pid = opbModal.species, lang = opbModal.lang;
  const key = pid + "|" + lang;
  if (!force) {
    const hit = (opbCacheLoad().translations || {})[key];
    if (hit && opbCacheFresh(hit, 30)) { // Default 30 Tage (Modal kennt keine Config)
      opbModal.translations = hit.map;
      opbModal.transFromCache = true; // v6: ⟳-Button erscheint (Cache-Herkunft)
      opbApplyNamesToLibrary(pid, lang); // e.display nachziehen (falls nicht renamed)
      opbModal.error = false;
      opbRenderModal();
      return;
    }
  }
  opbModal.translating = true;
  opbModal.error = false;
  opbRenderModal();
  opbTranslateCareTolerant(hass, pid, lang, { agent: opbModal.config && opbModal.config.agent }) // zweistufig (v5)
    .then((r) => {
      if (!opbModal || opbModal.species !== pid) return;
      opbStoreTranslation(pid, lang, r); // map + common_names (Cache v4)
      opbModal.transFromCache = false; // v6: frisches Ergebnis, kein Cache
      if (Object.keys(r.map).length) opbModal.translations = r.map;
    })
    .catch((e) => {
      console.warn("[openplantbook] Modal-Übersetzung fehlgeschlagen:", e);
      if (opbModal && opbModal.species === pid) opbModal.error = true;
    })
    .finally(() => {
      if (!opbModal || opbModal.species !== pid) return;
      opbModal.translating = false;
      opbRenderModal();
    });
}

function opbOpenModal(hass, species, cfg) {
  opbCloseModal();
  cfg = cfg || {};
  opbModal = {
    hass: hass, species: species,
    lang: opbEffectiveLang(cfg),
    config: cfg,
    translations: {}, translating: false, error: false,
    transFromCache: false, // v6: aktuelle Übersetzung stammt aus dem Cache?
  };
  const overlay = document.createElement("div");
  overlay.id = "opb-wiki-overlay";
  overlay.addEventListener("click", (e) => { if (e.target === overlay) opbCloseModal(); });
  const box = document.createElement("div");
  box.id = "opb-wiki-box";
  box.innerHTML =
    '<button id="opb-wiki-close" title="Schließen / Close">×</button>' +
    '<div class="opb-modal-content"></div>';
  overlay.appendChild(box);
  document.body.appendChild(overlay);
  box.querySelector("#opb-wiki-close").onclick = opbCloseModal;
  opbRenderModal();
  // translate_auto: nur übersetzen, wenn die Daten schon da sind
  if (cfg.translate_auto && hass.states[opbEntityId(species)]) opbModalTranslate();
}

function opbRefreshModal(hass) {
  if (!opbModal) return;
  opbModal.hass = hass;
  opbRenderModal();
}

/* ═══════════════════ Karte 1: Mini-Wiki ═══════════════════ */
class OpenPlantbookWikiCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._query = "";
    this._searching = false;
    this._pendingHash = null;
    this._selected = null;   // aktueller pid in der Detailansicht
    this._lastHelper = "";
    this._timer = null;
    this._built = false;
    this._cached = null;     // Cache-Eintrag für aktuelle Suche
    this._cachedKey = null;
    this._view = "search";   // "search" | "fav" (⭐) | "library" (🌱)
    this._transMap = {};     // "pid|lang" → {feld: übersetzter Text}
    this._trBusy = null;     // key, dessen Übersetzung gerade läuft
    this._trErrKey = null;   // key, dessen Übersetzung fehlgeschlagen ist
    this._trTried = {};      // translate_auto: schon versucht pro pid|lang
    this._clearArmed = false;  // zweistufige Löschbestätigung "Verlauf"
    this._clearTimer = null;   // Timeout zurück auf "Verlauf löschen"
    this._trFromCache = {};    // v6: pid|lang → Übersetzung kam aus dem Cache (⟳)
    this._cacheClearArmed = false; // v6: zweistufige Bestätigung "🗑 Cache löschen"
    this._cacheClearTimer = null;
  }

  setConfig(config) {
    // v6: `initial_query` wird bewusst IGNORIERT (Feature entfernt – keine
    // vorbelegte Startsuche). Bestehende Configs mit dem Feld laufen einfach
    // weiter: Feld ignorieren, kein Fehler, keine Suche.
    this._config = config || {};
  }

  /* Visueller Editor: VANILLA-JS-Formular (keine Lit-/Build-Abhängigkeit),
     HA-Editor-Protokoll: config-Property + setConfig() + config-changed-Event.
     HA übernimmt Speichern/Loaden automatisch.
     v5-FIX: AKTUELLE HA-Versionen erkennen Custom-Editoren über die STATISCHE
     getConfigElement() (Contributors-Doku "Card editor and picker") – v4 hatte
     nur die Instanz-Methode und wurde daher als "kein visueller Editor"
     eingestuft. v5 bietet BEIDE Varianten; hat eine HA-Version beide APIs,
     gilt getConfigElement() – das Formular bleibt wie in v4 (alle Optionen,
     Agent-Dropdown mit conversation.*-Entities + System-Standard + Freitext).
     HA-Versionen, die gar keine Custom-Editoren kennen, bieten weiter nur
     YAML (dann bleibt YAML der Weg – siehe Optionen-Doku im Header). */
  static getConfigElement() {
    return document.createElement("opb-config-form");
  }

  getConfigElement() {
    return OpenPlantbookWikiCard.getConfigElement();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._built) this._build();

    // Bibliothek mit Live-Daten abgleichen (Entität existiert & ist neuer
    // als der Snapshot → Care/Messwerte/Bild/botanischer Name nachziehen)
    opbLibrarySync(hass);

    // Externe Auslöser (species_helper) beobachten → Bibliothek + Modal öffnen
    const helperEnt = this._config.species_helper;
    if (helperEnt && hass.states[helperEnt]) {
      const val = (hass.states[helperEnt].state || "").trim();
      if (val && val !== this._lastHelper) {
        this._lastHelper = val;
        const isNew = !opbLibraryGet(val);
        opbLibraryUpsert(hass, val, {});
        if (isNew) this._namesKick(val); // common_names der UI-Sprache anstoßen
        opbOpenModal(hass, val, this._config);
      } else if (!val) {
        this._lastHelper = "";
      }
    }
    opbRefreshModal(hass);
    this._render();
  }

  getCardSize() { return 4; }

  /* Karten-Picker (v5): Stub-Config für Vorschau/Pick. Ohne Integration
     rendert die Karte einfach ihren "keine Ergebnisse"-Hinweis. */
  static getStubConfig() {
    return {};
  }

  /* common_names (+ Übersetzung) im Hintergrund erzeugen: UI-Sprache immer,
     zusätzlich JEDE Sprache aus library_langs (Power-User). Pro Sprache ein
     LLM-Request – das kostet TOKENS; cache gilt für names/translations. */
  _namesKick(pid) {
    const langs = [opbResolveLang(this._hass, opbEffectiveLang(this._config))];
    const extra = this._config && this._config.library_langs;
    if (Array.isArray(extra)) {
      extra.forEach((l) => {
        l = String(l).toLowerCase();
        if (OPB_LANG_NAMES[l] && langs.indexOf(l) < 0) langs.push(l);
      });
    }
    langs.forEach((l) => opbEnsureNamesBackground(this._hass, pid, l, this._config));
  }

  _build() {
    this._built = true;
    const title = opbEsc(this._config.title || "Pflanzen-Wiki");
    const eff = opbEffectiveLang(this._config);
    const t = opbGetT(this._hass, eff);
    const langOpts = OPB_LANGS.map((l) =>
      '<option value="' + l + '"' + (eff === l ? " selected" : "") + '>' + opbLangLabel(l) + '</option>'
    ).join("");
    this.shadowRoot.innerHTML = `
      <style>
        ${OPB_CSS}
        .card { background: var(--ha-card-background, var(--card-background-color, #fff));
          border-radius: var(--ha-card-border-radius, 12px);
          box-shadow: var(--ha-card-box-shadow, 0 2px 6px rgba(0,0,0,.15));
          padding: 16px; color: var(--primary-text-color, #000); }
        .opb-head { font-size: 1.1em; font-weight: 600; margin-bottom: 10px;
          display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .opb-head-right { display: flex; align-items: center; gap: 6px; }
        .opb-lang { border: 1px solid rgba(128,128,128,.4); border-radius: 6px;
          background: transparent; color: inherit; font-size: .8em; padding: 2px 4px;
          cursor: pointer; }
        .opb-cache-clear { border: 1px solid rgba(128,128,128,.4); border-radius: 6px;
          background: transparent; color: inherit; font-size: .9em; padding: 2px 8px;
          cursor: pointer; line-height: 1; }
        .opb-cache-clear.armed { border-color: #e67e22; color: #e67e22; }
        .opb-favtab { border: 1px solid rgba(128,128,128,.4); border-radius: 6px;
          background: transparent; color: inherit; font-size: .9em; padding: 2px 8px;
          cursor: pointer; line-height: 1; }
        .opb-favtab.active { border-color: var(--primary-color, #03a9f4);
          background: rgba(3,169,244,.12); }
        .opb-search { width: 100%; box-sizing: border-box; padding: 10px 12px;
          border-radius: 8px; border: 1px solid rgba(128,128,128,.4);
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color, #000); font-size: 1em; outline: none; }
        .opb-search:focus { border-color: var(--primary-color, #03a9f4); }
        .opb-status { margin: 8px 2px; opacity: .7; font-size: .9em; min-height: 1.2em;
          display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .opb-refresh { border: 1px solid rgba(128,128,128,.4); border-radius: 6px;
          background: transparent; color: inherit; font-size: .9em; padding: 2px 8px;
          cursor: pointer; white-space: nowrap; }
        .opb-refresh:hover { border-color: var(--primary-color, #03a9f4); }
        .opb-item { padding: 8px 10px; border-radius: 8px; cursor: pointer;
          border-bottom: 1px solid rgba(128,128,128,.2);
          display: flex; align-items: center; gap: 8px; }
        .opb-item:hover { background: rgba(128,128,128,.15); }
        .opb-item-name { flex: 1; min-width: 0; }
        .opb-fav { border: none; background: transparent; cursor: pointer;
          font-size: 1em; padding: 2px 4px; line-height: 1; flex: none; }
        .opb-fav-img { width: 40px; height: 40px; object-fit: cover;
          border-radius: 6px; flex: none; display: block; }
        .opb-fav-ph { width: 40px; height: 40px; display: flex; align-items: center;
          justify-content: center; background: rgba(128,128,128,.12);
          border-radius: 6px; flex: none; }
        .opb-back { margin: 4px 0 8px; cursor: pointer; color: var(--primary-color, #03a9f4);
          background: none; border: none; font-size: .95em; padding: 4px 0; }
        .opb-detail { padding-top: 4px; }
        .opb-results { max-height: 45vh; overflow: auto; }
        .opb-history { max-height: 32vh; overflow: auto; } /* scrollbars bei vielen Einträgen */
        .opb-history-head { display: flex; align-items: center; justify-content: space-between;
          gap: 8px; padding: 6px 10px; font-size: .92em; opacity: .8; }
        .opb-hist-clear { border: 1px solid rgba(128,128,128,.4); border-radius: 6px;
          background: transparent; color: inherit; font-size: .85em; padding: 2px 8px;
          cursor: pointer; }
        .opb-hist-clear.armed { border-color: #e67e22; color: #e67e22; }
        /* ── Bibliothek (v4) ── */
        .opb-lib-badge { font-size: .72em; background: rgba(76,175,80,.18);
          color: #4caf50; border-radius: 10px; padding: 1px 6px; margin-left: 4px;
          white-space: nowrap; }
        .opb-lib-item { padding: 8px 10px; border-radius: 8px; cursor: pointer;
          border-bottom: 1px solid rgba(128,128,128,.2);
          display: flex; align-items: center; gap: 8px; }
        .opb-lib-item:hover { background: rgba(128,128,128,.15); }
        .opb-lib-main { flex: 1; min-width: 0; }
        .opb-lib-name { font-size: 1.05em; font-weight: 600; cursor: text; }
        .opb-lib-bot { opacity: .6; font-size: .85em; }
        .opb-lib-badges { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 2px; }
        .opb-badge { font-size: .72em; opacity: .8; border: 1px solid rgba(128,128,128,.35);
          border-radius: 10px; padding: 0 6px; }
        .opb-badge.stale { color: #e67e22; border-color: #e67e22; }
        .opb-rename-input { font: inherit; width: 95%;
          border: 1px solid var(--primary-color, #03a9f4); border-radius: 4px;
          background: transparent; color: inherit; padding: 2px 4px; }
        .opb-lib-actions { display: flex; align-items: center; gap: 2px; flex: none; }
        .opb-lib-up, .opb-lib-del { border: none; background: transparent;
          cursor: pointer; font-size: .95em; padding: 2px 4px; color: inherit;
          opacity: .8; line-height: 1; }
        .opb-lib-up:hover, .opb-lib-del:hover { opacity: 1; }
      </style>
      <div class="card">
        <div class="opb-head">
          <span>🌿 ${title}</span>
          <span class="opb-head-right">
            <button class="opb-favtab fav" title="${opbEsc(t.favorites)}">⭐</button>
            <button class="opb-favtab lib" title="${opbEsc(t.library)}">${"🌱"}</button>
            <button class="opb-cache-clear" title="${opbEsc(t.cacheClear)}">🗑</button>
            <select class="opb-lang" title="${opbEsc(t.langTitle)}">${langOpts}</select>
          </span>
        </div>
        <input class="opb-search" type="text" placeholder="${opbEsc(t.placeholder)}">
        <div class="opb-status"></div>
        <div class="opb-results"></div>
        <div class="opb-detail" style="display:none"></div>
      </div>`;
    const input = this.shadowRoot.querySelector(".opb-search");
    input.value = this._query;
    input.addEventListener("input", (e) => this._onInput(e));

    // "⭐ Favoriten"-Tab: umschalten zwischen Suche/Verlauf und Favoritenliste
    const favTab = this.shadowRoot.querySelector(".opb-favtab.fav");
    favTab.onclick = () => {
      this._view = this._view === "fav" ? "search" : "fav";
      this._selected = null;
      this._render();
    };

    // "🌱 Bibliothek"-Tab (v4): analog ⭐ – Suchfeld/Status ausgeblendet
    const libTab = this.shadowRoot.querySelector(".opb-favtab.lib");
    libTab.title = t.library + " — " + t.libLangsHint;
    libTab.onclick = () => {
      this._view = this._view === "library" ? "search" : "library";
      this._selected = null;
      this._render();
    };

    // Sprach-Dropdown zur Laufzeit; Auswahl persistiert in localStorage.
    // Config `language` ist nur der Default und wird hier mitgeführt.
    const langSel = this.shadowRoot.querySelector(".opb-lang");
    langSel.onchange = (e) => {
      const v = e.target.value;
      this._config = Object.assign({}, this._config, { language: v });
      opbSaveLang(v);
      this._trTried = {}; // neue Sprache → Übersetzungen neu erlauben
      if (opbModal) {
        opbModal.lang = opbResolveLang(this._hass, v);
        opbModal.translations = {};
        opbModal.error = false;
        opbModal.transFromCache = false; // v6: neue Sprache → kein ⟳-Zustand
        opbRenderModal();
      }
      this._render();
    };

    // v6: initial_query ENTFERNT – keine vorbelegte Startsuche mehr.
    // Alte Configs mit diesem Feld werden ignoriert (siehe setConfig).

    // v6: 🗑 Cache löschen – NUR die Daten-Caches (searches/translations/names),
    // zweistufige Inline-Bestätigung (KEIN window.confirm), wie beim Verlauf.
    const ccBtn = this.shadowRoot.querySelector(".opb-cache-clear");
    ccBtn.onclick = () => {
      if (!this._cacheClearArmed) {
        this._cacheClearArmed = true;
        clearTimeout(this._cacheClearTimer);
        this._cacheClearTimer = setTimeout(() => {
          this._cacheClearArmed = false;
          this._render();
        }, 3000);
        this._render();
        return;
      }
      clearTimeout(this._cacheClearTimer);
      this._cacheClearArmed = false;
      opbCacheClearData();
      // In-Memory-Zustände, der gelöschten Caches zugeordnet, wandern mit weg
      this._cached = null; this._cachedKey = null;
      this._transMap = {}; this._trErrKey = null;
      this._trFromCache = {}; this._trTried = {};
      this._render();
    };
  }

  _onInput(e) {
    this._query = e.target.value;
    this._selected = null;
    this._cached = null;
    this._cachedKey = null;
    clearTimeout(this._timer);
    if (!this._query.trim()) {
      this._searching = false;
      this._render();
      return;
    }
    const sr = this._hass.states[OPB_SEARCH];
    this._pendingHash = opbSearchHash(sr);
    this._searching = true;
    this._render();
    this._timer = setTimeout(() => this._doSearch(this._query), 400);
  }

  _doSearch(q, force) {
    q = String(q || "").trim();
    if (!q) return;
    const key = q.toLowerCase();
    // 1) Cache prüfen → API-Sparung
    if (!force) {
      const cache = opbCacheLoad();
      const entry = (cache.searches || {})[key];
      if (opbCacheFresh(entry, opbCacheDays(this._config))) {
        this._cached = entry;
        this._cachedKey = key;
        this._searching = false;
        this._render();
        return;
      }
    }
    // 2) Suche über die Integration (Antwort kommt als Sensor-State zurück)
    const sr = this._hass.states[OPB_SEARCH];
    this._pendingHash = opbSearchHash(sr);
    this._cached = null;
    this._cachedKey = key;
    this._searching = true;
    this._hass.callService(OPB_DOMAIN, "search", { alias: q });
  }

  _collectResults(sr) {
    const q = this._query.trim();
    if (!q || !sr) return;
    const attrs = sr.attributes || {};
    const results = {};
    Object.keys(attrs).forEach((pid) => { results[pid] = attrs[pid] || pid; });
    const count = parseInt(sr.state, 10) || Object.keys(results).length;
    const entry = { ts: Date.now(), count: count, results: results };
    const cache = opbCacheLoad();
    cache.searches = cache.searches || {};
    cache.searches[q.toLowerCase()] = entry;
    // v4: History bekommt NUR Suchbegriffe – und nur wenn Länge >=
    // query_min_len UND Suchergebnis count > 0 ("cuc"/"cucu" beim Tippen
    // sollen nicht rein; 3 Buchstaben bleibt für kurze Begriffe bestehen).
    const minLen = opbQueryMinLen(this._config);
    if (count > 0 && q.length >= minLen) {
      opbHistoryAddQuery(cache, q, this._config);
    }
    opbPrune(cache, opbCacheDays(this._config));
    opbCacheSave(cache);
    this._cached = entry;
    this._cachedKey = q.toLowerCase();
  }

  /* Ergebnisliste (v4): 1) Bibliotheks-Treffer ZUERST mit 🌱-Badge,
     2) API-Ergebnisse ohne Duplikate per pid. */
  _listHtml(results, localPids, t) {
    const cache = opbCacheLoad();
    const favs = cache.favorites || {};
    const lib = cache.library || {};
    const langR = opbResolveLang(this._hass, opbEffectiveLang(this._config));
    let html = "";
    localPids.forEach((pid) => {
      const e = lib[pid] || {};
      // v6: Anzeigename folgt der UI-Sprache (opbLibDisplayName)
      const name = opbLibDisplayName(pid, langR);
      const img = e.image || "";
      const media = img
        ? '<img class="opb-fav-img" src="' + opbEsc(encodeURI(img)) + '" alt="">'
        : '<span class="opb-fav-ph">🌱</span>';
      html += '<div class="opb-item" data-pid="' + opbEsc(pid) + '" data-name="' + opbEsc(name) + '">'
        + media
        + '<span class="opb-item-name">' + opbEsc(name)
        + ' <span class="opb-lib-badge">' + opbEsc(t.localBadge) + '</span></span>'
        + opbFavBtn(pid, name, img, !!favs[pid]) + '</div>';
    });
    Object.keys(results).forEach((pid) => {
      if (localPids.indexOf(pid) >= 0) return; // kein Duplikat per pid
      const name = results[pid] || pid;
      html += '<div class="opb-item" data-pid="' + opbEsc(pid) + '" data-name="' + opbEsc(name) + '">'
        + '<span class="opb-item-name">🌿 ' + opbEsc(name) + '</span>'
        + opbFavBtn(pid, name, "", !!favs[pid]) + '</div>';
    });
    return html;
  }

  _bindFavButtons(container) {
    const self = this;
    container.querySelectorAll(".opb-fav").forEach((btn) => {
      btn.onclick = (e) => {
        if (e && e.stopPropagation) e.stopPropagation();
        opbToggleFav(btn.dataset.fav, btn.dataset.name, btn.dataset.image || null);
        self._render(); // Herz-Status überall sofort aktuell
      };
    });
  }

  _bindList(container) {
    const self = this;
    container.querySelectorAll(".opb-item").forEach((el) => {
      el.onclick = () => {
        self._selectPlant(el.dataset.pid, el.dataset.name || el.dataset.pid);
      };
    });
    this._bindFavButtons(container);
  }

  _selectPlant(pid, name) {
    this._selected = pid;
    // Bibliotheks-Eintrag entsteht/aktualisiert sich hier (derselbe Pfad wie
    // für plant-card/Modal/species_helper)
    const isNew = !opbLibraryGet(pid);
    opbLibraryUpsert(this._hass, pid, {});
    if (isNew) this._namesKick(pid); // common_names der UI-Sprache anstoßen
    opbFetch(this._hass, pid);
    this._render();
  }

  /* Verlauf (v4): NUR Suchbegriffe, KEIN Herz, zweistufige Löschbestätigung. */
  _historyHtml(t) {
    const cache = opbCacheLoad();
    const items = Array.isArray(cache.history) ? cache.history : [];
    if (!items.length) {
      return '<div class="opb-history"><div class="opb-loading">' + opbEsc(t.historyEmpty) + '</div></div>';
    }
    let html =
      '<div class="opb-history-head"><span>🕐 ' + opbEsc(t.recent) + '</span>' +
      '<button class="opb-hist-clear' + (this._clearArmed ? " armed" : "") + '">'
      + opbEsc(this._clearArmed ? t.sure : t.clear) + '</button></div>' +
      '<div class="opb-history">';
    html += items.map((h) => {
      const label = h.label || h.value;
      return '<div class="opb-item" data-value="' + opbEsc(h.value) + '">🔍 ' + opbEsc(label) + '</div>';
    }).join("");
    html += '</div>';
    return html;
  }

  _bindHistory(container) {
    const self = this;
    container.querySelectorAll(".opb-item").forEach((el) => {
      el.onclick = () => {
        const value = el.dataset.value;
        const input = self.shadowRoot.querySelector(".opb-search");
        input.value = value;
        self._query = value;
        self._selected = null;
        self._doSearch(value);
      };
    });
    const clearBtn = container.querySelector(".opb-hist-clear");
    if (clearBtn) {
      // Zweistufige Inline-Bestätigung (KEIN window.confirm – läuft in
      // HA-iFrames unzuverlässig): 1. Klick → "Sicher?", 2. Klick löscht;
      // Timeout (3 s) zurück auf "Verlauf löschen".
      clearBtn.onclick = () => {
        if (!this._clearArmed) {
          this._clearArmed = true;
          clearTimeout(this._clearTimer);
          this._clearTimer = setTimeout(() => {
            this._clearArmed = false;
            this._render();
          }, 3000);
          this._render();
          return;
        }
        clearTimeout(this._clearTimer);
        this._clearArmed = false;
        const cache = opbCacheLoad();
        cache.history = []; // History leeren (einziger Weg außer history_max)
        opbCacheSave(cache);
        this._render();
      };
    }
  }

  _favoritesHtml(t) {
    const cache = opbCacheLoad();
    const favs = cache.favorites || {};
    const lib = cache.library || {};
    const pids = Object.keys(favs);
    let html = '<div class="opb-history-head"><span>⭐ ' + opbEsc(t.favorites) + '</span></div>';
    if (!pids.length) {
      return html + '<div class="opb-loading">' + opbEsc(t.favEmpty) + '</div>';
    }
    html += '<div class="opb-history">';
    html += pids.map((pid) => {
      const f = favs[pid] || {};
      const st = this._hass.states[opbEntityId(pid)];
      const img = (st && st.attributes.image_url) || f.image || "";
      // v6: Anzeigename folgt der UI-Sprache, wenn ein Library-Eintrag existiert
      const name = lib[pid]
        ? opbLibDisplayName(pid, opbResolveLang(this._hass, opbEffectiveLang(this._config)))
        : (f.name || pid);
      const media = img
        ? '<img class="opb-fav-img" src="' + opbEsc(encodeURI(img)) + '" alt="">'
        : '<span class="opb-fav-ph">🌿</span>';
      return '<div class="opb-item" data-pid="' + opbEsc(pid) + '" data-name="' + opbEsc(name) + '">'
        + media + '<span class="opb-item-name">' + opbEsc(name) + '</span>'
        + opbFavBtn(pid, name, img, true) + '</div>';
    }).join("");
    html += '</div>';
    return html;
  }

  _bindFavorites(container) {
    const self = this;
    container.querySelectorAll(".opb-item").forEach((el) => {
      el.onclick = () => {
        self._selectPlant(el.dataset.pid, el.dataset.name || el.dataset.pid);
      };
    });
    // Herz hier = Favorit entfernen → Eintrag verschwindet sofort
    this._bindFavButtons(container);
  }

  /* Bibliotheksliste (v4): Volldatensatz-Snapshots mit editierbarem
     Anzeigename, botanischer Name (fest), Alter-Badge, ggf. "veraltet"-Badge
     und Aktionen ⟳ / 🤍 / ✕. */
  _libraryHtml(t) {
    const cache = opbCacheLoad();
    const lib = cache.library || {};
    const favs = cache.favorites || {};
    const pids = Object.keys(lib);
    let html = '<div class="opb-history-head"><span>🌱 ' + opbEsc(t.library)
      + (pids.length ? " (" + pids.length + ")" : "") + "</span>"
      + (pids.length ? '<button class="opb-lib-refresh-all">' + opbEsc(t.updateAll) + "</button>" : "")
      + "</div>";
    if (!pids.length) {
      return html + '<div class="opb-loading">' + opbEsc(t.libraryEmpty) + "</div>";
    }
    const rd = parseInt(this._config.library_refresh_days, 10);
    const refreshDays = Number.isFinite(rd) ? rd : 30; // Default: 30 Tage, 0 = aus
    html += '<div class="opb-history">';
    html += pids.map((pid) => {
      const e = lib[pid] || {};
      // v6: Anzeigename folgt der UI-Sprache (opbLibDisplayName)
      const name = opbLibDisplayName(pid, opbResolveLang(this._hass, opbEffectiveLang(this._config)));
      const ageDays = Math.max(0, Math.floor((Date.now() - (e.ts || 0)) / 86400000));
      const stale = refreshDays > 0 && ageDays > refreshDays;
      const img = e.image || "";
      const media = img
        ? '<img class="opb-fav-img" src="' + opbEsc(encodeURI(img)) + '" alt="">'
        : '<span class="opb-fav-ph">🌿</span>';
      return '<div class="opb-lib-item" data-pid="' + opbEsc(pid) + '" title="' + opbEsc(t.clickHint) + '">'
        + media
        + '<div class="opb-lib-main">'
        + '<div class="opb-lib-name" data-rename="' + opbEsc(pid) + '" title="' + opbEsc(t.renameHint) + '">'
        + opbEsc(name) + "</div>"
        + '<div class="opb-lib-bot">' + opbEsc(e.botanical || pid) + "</div>"
        + '<div class="opb-lib-badges">'
        + '<span class="opb-badge">' + opbEsc(ageDays === 0 ? t.ageToday : t.ageDays(ageDays)) + "</span>"
        + (stale ? '<span class="opb-badge stale">⚠ ' + opbEsc(t.staleBadge) + "</span>" : "")
        + (e.partial ? '<span class="opb-badge">' + opbEsc(t.partialNote) + "</span>" : "")
        + "</div></div>"
        + '<span class="opb-lib-actions">'
        + '<button class="opb-lib-up" title="' + opbEsc(t.update) + '">⟳</button>'
        + opbFavBtn(pid, name, img, !!favs[pid])
        + '<button class="opb-lib-del" title="' + opbEsc(t.remove) + '">✕</button>'
        + "</span></div>";
    }).join("");
    html += "</div>";
    return html;
  }

  _bindLibrary(container) {
    const self = this;
    container.querySelectorAll(".opb-lib-item").forEach((el) => {
      el.onclick = (ev) => {
        // Klicks auf Aktionen/Umbenennen öffnen die Detailansicht nicht
        const tgt = ev.target;
        if (tgt.closest && (tgt.closest(".opb-lib-actions") || tgt.closest(".opb-lib-name"))) return;
        self._selectPlant(el.dataset.pid, null);
      };
    });
    // Umbenennen: Klick auf den (editierbaren) Anzeigename → Inline-Input
    container.querySelectorAll(".opb-lib-name").forEach((el) => {
      el.onclick = (ev) => {
        ev.stopPropagation();
        self._startRename(el, el.dataset.rename);
      };
    });
    // ⟳ Aktualisieren (pro Eintrag): openplantbook.get → Sync füllt Snapshot
    container.querySelectorAll(".opb-lib-up").forEach((btn) => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        opbLibraryRefresh(self._hass, [btn.closest(".opb-lib-item").dataset.pid]);
        self._render();
      };
    });
    // ✕ Entfernen (Favorit wird dann auch dort entfernt)
    container.querySelectorAll(".opb-lib-del").forEach((btn) => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        opbLibraryRemove(btn.closest(".opb-lib-item").dataset.pid);
        self._render();
      };
    });
    // Global "⟳ Alle aktualisieren"
    const allBtn = container.querySelector(".opb-lib-refresh-all");
    if (allBtn) {
      allBtn.onclick = () => {
        const lib = opbCacheLoad().library || {};
        opbLibraryRefresh(self._hass, Object.keys(lib));
        self._render();
      };
    }
    this._bindFavButtons(container);
  }

  /* Inline-Umbenennen: Enter/Blur speichert, Esc verwirft. */
  _startRename(nameEl, pid) {
    const self = this;
    const cur = nameEl.textContent || "";
    const input = document.createElement("input");
    input.className = "opb-rename-input";
    input.value = cur;
    nameEl.replaceWith(input);
    input.focus();
    try { input.select(); } catch (e) {}
    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      if (save) {
        const v = input.value.trim();
        if (v && v !== cur) opbLibraryRename(pid, v);
      }
      self._render();
    };
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") { ev.preventDefault(); finish(true); }
      else if (ev.key === "Escape") { ev.preventDefault(); finish(false); }
    });
    input.addEventListener("blur", () => finish(true));
  }

  _cacheAgeTxt(entry, t) {
    if (!entry || typeof entry.ts !== "number") return "";
    const days = Math.floor((Date.now() - entry.ts) / 86400000);
    return " · " + t.fromCache + (days > 0 ? t.cacheAge(days) : "");
  }

  /* Übersetzung (+ common_names) für Detailansicht/Modal starten
     (Cache → sonst LLM; ein Request pro Pflanze+Sprache) */
  /* v6: force=true überspringt den Cache-Lookup ("Neu übersetzen", ⟳-Button)
     und überschreibt translations+names für pid|lang. */
  async _translate(pid, lang, force) {
    const key = pid + "|" + lang;
    if (this._trBusy === key) return;
    if (!force) {
      const cache = opbCacheLoad();
      const hit = (cache.translations || {})[key];
      if (hit && opbCacheFresh(hit, opbCacheDays(this._config))) {
        this._transMap[key] = hit.map;
        this._trErrKey = null;
        this._trFromCache[key] = true; // v6: ⟳ erscheint (Cache-Herkunft)
        opbApplyNamesToLibrary(pid, lang); // e.display nachziehen (falls nicht renamed)
        this._render();
        return;
      }
    }
    this._trBusy = key;
    this._trErrKey = null;
    this._render();
    try {
      const r = await opbTranslateCareTolerant(this._hass, pid, lang, { agent: this._config.agent }); // zweistufig (v5)
      opbStoreTranslation(pid, lang, r); // map + common_names (Cache v4)
      this._transMap[key] = r.map;
      this._trFromCache[key] = false; // v6: frisches Ergebnis, kein Cache
    } catch (e) {
      // Nie stillschweigend: Original bleibt sichtbar + Statusmeldung (i18n)
      console.warn("[openplantbook] Übersetzung fehlgeschlagen:", e);
      this._trErrKey = key;
    }
    this._trBusy = null;
    this._render();
  }

  _render() {
    if (!this._hass || !this._built) return;
    const eff = opbEffectiveLang(this._config);
    const t = opbGetT(this._hass, eff);
    const statusEl = this.shadowRoot.querySelector(".opb-status");
    const resultsEl = this.shadowRoot.querySelector(".opb-results");
    const detailEl = this.shadowRoot.querySelector(".opb-detail");
    const inputEl = this.shadowRoot.querySelector(".opb-search");
    const favTab = this.shadowRoot.querySelector(".opb-favtab.fav");
    const libTab = this.shadowRoot.querySelector(".opb-favtab.lib");
    if (favTab) {
      favTab.title = t.favorites;
      favTab.classList.toggle("active", this._view === "fav");
    }
    if (libTab) {
      libTab.title = t.library + " — " + t.libLangsHint;
      libTab.classList.toggle("active", this._view === "library");
    }
    // v6: 🗑-Knopf-Zustand (zweistufige Bestätigung "Sicher?")
    const ccEl = this.shadowRoot.querySelector(".opb-cache-clear");
    if (ccEl) {
      ccEl.title = this._cacheClearArmed ? t.sure : t.cacheClear;
      ccEl.classList.toggle("armed", this._cacheClearArmed);
    }
    inputEl.placeholder = t.placeholder;
    const sr = this._hass.states[OPB_SEARCH];

    // Suche abgeschlossen? (Attribute haben sich geändert)
    if (this._searching) {
      const hash = opbSearchHash(sr);
      if (hash !== this._pendingHash) {
        this._searching = false;
        this._collectResults(sr);
      }
    }

    if (this._selected) {
      // Detailansicht (kann aus dem Bibliotheks-Snapshot rendern, wenn die
      // Entität fehlt/unknown ist; Live-Daten haben Vorrang, wenn vorhanden)
      const pid = this._selected;
      const key = pid + "|" + eff;
      const st = this._hass.states[opbEntityId(pid)];
      const libSnap = opbLibraryGet(pid);
      // translate_auto (Opt-in, Default aus): einmalig, wenn Daten vorhanden
      if (this._config.translate_auto && st && !this._transMap[key]
          && this._trBusy !== key && !this._trTried[key]) {
        this._trTried[key] = true;
        this._translate(pid, eff);
      }
      resultsEl.style.display = "none";
      statusEl.style.display = "none";
      detailEl.style.display = "block";
      detailEl.innerHTML =
        '<button class="opb-back">' + opbEsc(t.back) + '</button>' +
        opbDetailHtml(this._hass, pid, eff, {
          translations: this._transMap[key] || null,
          translating: this._trBusy === key,
          error: this._trErrKey === key,
          force: !!this._trFromCache[key], // v6: ⟳ nur bei Cache-Herkunft
          onTranslate: () => this._translate(pid, eff),
        }, libSnap);
      detailEl.querySelector(".opb-back").onclick = () => {
        this._selected = null;
        this._render();
      };
      const trBtn = detailEl.querySelector(".opb-tr-btn:not(.opb-tr-force)");
      if (trBtn) trBtn.onclick = () => this._translate(pid, eff);
      // v6: ⟳ "Neu übersetzen" (force – ignoriert den Cache)
      const trF = detailEl.querySelector(".opb-tr-force");
      if (trF) trF.onclick = () => this._translate(pid, eff, true);
      if (!st) opbFetch(this._hass, pid);
      return;
    }

    detailEl.style.display = "none";
    resultsEl.style.display = "block";

    // "⭐ Favoriten"-Tab aktiv → separate Favoritenliste (Bild + Name, Herz)
    if (this._view === "fav") {
      inputEl.style.display = "none";
      statusEl.style.display = "none";
      resultsEl.innerHTML = this._favoritesHtml(t);
      this._bindFavorites(resultsEl);
      return;
    }

    // "🌱 Bibliothek"-Tab aktiv (v4) → Bibliotheksliste
    if (this._view === "library") {
      inputEl.style.display = "none";
      statusEl.style.display = "none";
      resultsEl.innerHTML = this._libraryHtml(t);
      this._bindLibrary(resultsEl);
      return;
    }

    inputEl.style.display = "";
    statusEl.style.display = "";

    const q = this._query.trim();

    // Kein Suchbegriff → Verlauf anzeigen (nur Suchbegriffe, v4)
    if (!q) {
      statusEl.innerHTML = "";
      resultsEl.innerHTML = this._historyHtml(t);
      this._bindHistory(resultsEl);
      return;
    }

    // LOKAL-ZUERST: Bibliothek als Suchindex (Anzeigename, common_names,
    // botanischer Name; case-insensitive Substring)
    const localPids = opbLibrarySearch(opbCacheLoad().library, q);
    const entry = (this._cached && this._cachedKey === q.toLowerCase()) ? this._cached : null;
    const results = entry ? (entry.results || {}) : {};

    statusEl.innerHTML = "";
    if (this._searching) {
      statusEl.innerHTML = "<span>" + opbEsc(t.searching) + "</span>";
    } else if (entry) {
      const count = typeof entry.count === "number" ? entry.count : Object.keys(results).length;
      statusEl.innerHTML =
        "<span>" + opbEsc(count > 0 ? t.found(count)
          : (localPids.length ? t.localOnly(localPids.length) : t.none)) +
        opbEsc(this._cacheAgeTxt(entry, t)) + "</span>" +
        '<button class="opb-refresh" title="' + opbEsc(t.refresh) + '">⟳ ' + opbEsc(t.refresh) + '</button>';
    } else if (localPids.length) {
      statusEl.innerHTML = "<span>" + opbEsc(t.localOnly(localPids.length)) + "</span>";
    }

    if (!entry && !localPids.length) {
      if (this._searching) {
        resultsEl.innerHTML = "";
      } else {
        resultsEl.innerHTML = '<div class="opb-loading">' +
          opbEsc(!sr || sr.state === "unknown" ? t.noEntity : t.hint) + '</div>';
      }
      return;
    }

    resultsEl.innerHTML = this._listHtml(results, localPids, t);
    this._bindList(resultsEl);
    if (!this._searching && entry) {
      const rf = statusEl.querySelector(".opb-refresh");
      if (rf) rf.onclick = () => this._doSearch(q, true);
    }
  }
}
/* Registrierungs-Guard (v5): Wenn ein ALTES Resource (v3/v4) denselben
   Kartennamen schon registriert hat, würde customElements.define werfen –
   und die KARTE LIEFTE WEITER ALTMODELL (häufigste Ursache für "kein
   visueller Editor" / fehlende v4-Features!). Dann laut warnen statt still
   zu sterben: altes Resource in den Dashboard-Einstellungen entfernen. */
function opbDefine(name, cls) {
  if (window.customElements.get(name)) {
    console.warn("[openplantbook] '" + name + "' ist bereits registriert – "
      + "wahrscheinlich liegt noch ein ALTES Resource (z. B. v3/v4) in den "
      + "Dashboard-Einstellungen daneben. Alte Resource entfernen + "
      + "Hardrefresh (Strg+Shift+R), sonst läuft die alte Karte weiter.");
    return;
  }
  customElements.define(name, cls);
}
opbDefine("openplantbook-wiki-card", OpenPlantbookWikiCard);

/* ═══════════════════ Karte 2: Pflanze mit Klick → Info-Fenster ═══════════════════ */
class OpenPlantbookPlantCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._built = false;
  }

  setConfig(config) {
    if (!config || !config.species) throw new Error("openplantbook-plant-card: 'species' fehlt");
    this._config = config;
    this._built = false;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._built) {
      this._build();
      opbFetch(hass, this._config.species); // Daten schon beim Laden holen (Integration-Cache 24h)
    }
    opbRefreshModal(hass);
    this._render();
  }

  getCardSize() { return 3; }

  /* Karten-Picker (v5): lauffähige Start-Config (species fehlt sonst →
     setConfig() würde werfen und der Picker die Karte aussortieren). */
  static getStubConfig() {
    return { species: "monstera" };
  }

  _build() {
    this._built = true;
    const h = parseInt(this._config.image_height, 10) || 160;
    const t = opbGetT(this._hass, opbEffectiveLang(this._config));
    this.shadowRoot.innerHTML = `
      <style>
        ${OPB_CSS}
        .card { background: var(--ha-card-background, var(--card-background-color, #fff));
          border-radius: var(--ha-card-border-radius, 12px);
          box-shadow: var(--ha-card-box-shadow, 0 2px 6px rgba(0,0,0,.15));
          overflow: hidden; cursor: pointer; color: var(--primary-text-color, #000); }
        .opb-plant-img { width: 100%; object-fit: cover; display: block; }
        .opb-ph { display: flex; align-items: center; justify-content: center;
          font-size: 42px; background: rgba(128,128,128,.12); }
        .opb-plant-body { padding: 10px 14px; }
        .opb-plant-title { font-weight: 600; }
        .opb-plant-pid { opacity: .6; font-style: italic; font-size: .9em; }
      </style>
      <div class="card" title="${opbEsc(t.clickHint)}">
        <div class="opb-plant-media"></div>
        <div class="opb-plant-body">
          <div class="opb-plant-title">${opbEsc(this._config.title || this._config.species)}</div>
          <div class="opb-plant-pid"></div>
        </div>
      </div>`;
    this.shadowRoot.querySelector(".card").onclick = () => {
      // v4: Klick legt einen Bibliotheks-Eintrag an (gleicher Pfad wie im
      // Wiki); der Karten-Titel gilt als Nutzer-Wahl (renamed-Marker).
      const isNew = !opbLibraryGet(this._config.species);
      opbLibraryUpsert(this._hass, this._config.species,
        { hintName: this._config.title || null });
      if (isNew) {
        const lang = opbResolveLang(this._hass, opbEffectiveLang(this._config));
        opbEnsureNamesBackground(this._hass, this._config.species, lang, this._config);
      }
      opbOpenModal(this._hass, this._config.species, this._config);
    };
  }

  _render() {
    if (!this._hass || !this._built) return;
    const ent = opbEntityId(this._config.species);
    const st = this._hass.states[ent];
    const media = this.shadowRoot.querySelector(".opb-plant-media");
    const pidEl = this.shadowRoot.querySelector(".opb-plant-pid");
    const h = parseInt(this._config.image_height, 10) || 160;
    const img = st && st.attributes.image_url;
    if (img) {
      media.innerHTML = '<img class="opb-plant-img" style="height:' + h + 'px" src="' + opbEsc(encodeURI(img)) + '" alt="">';
    } else if (!media.innerHTML) {
      media.innerHTML = '<div class="opb-ph" style="height:' + h + 'px">🌿</div>';
    }
    pidEl.textContent = st && st.attributes.pid ? st.attributes.pid : this._config.species;
  }
}
opbDefine("openplantbook-plant-card", OpenPlantbookPlantCard);

/* ═══════════════════ Visueller Editor (getConfigElement) ═══════════════════
 * VANILLA-JS-Formular ohne Lit-/Build-Abhängigkeiten. HA-Editor-Protokoll:
 *  - config-Property (HA weist die Konfiguration zu)
 *  - setConfig(config) (gleicher Pfad)
 *  - dispatcht "config-changed" mit detail:{config} (bubbles+composed)
 * HA übernimmt Speichern/Loaden automatisch. Deutsche Hilfetexte je Feld. */
class OpbConfigForm extends HTMLElement {
  constructor() {
    super();
    this._config = {};
    this._rendered = false;
    this._lastEmittedSig = null; // v6: Signatur der zuletzt gesendeten Config
  }

  get config() { return this._config || {}; }

  set config(c) { this.setConfig(c); }

  /* v5: HA setzt `hass` laut Doku auch auf das Editor-Element. Damit füllt
     das Agent-Dropdown die conversation.*-Entities zuverlässig.
     v6.1 WICHTIG: Bei hass-Updates wird NIE mehr komplett gerendert! HA
     setzt dem Editor bei JEDER States-Änderung hass neu (in einer laufenden
     Instanz dauernd!) – ein innerHTML-Re-Render kickte Fokus/Cursor aus dem
     Feld (Symptome: „nur mit Doppelklick ins Feld“, Fokusverlust beim
     Maus-Wandern, Backspace muss alles markieren). Stattdessen wird nur das
     Agent-Dropdown IN PLACE aktualisiert – und auch das nur, wenn sich die
     Entity-Liste wirklich geändert hat. */
  set hass(h) {
    this._hass = h;
    if (!this._rendered) return; // noch nicht gerendert → setConfig/connectedCallback
    try {
      if (this._agentSig() !== this._lastAgentSig) this._updateAgentOptions();
    } catch (e) {
      console.error("[openplantbook] Editor: Agent-Dropdown-Update fehlgeschlagen:", e);
    }
  }

  setConfig(c) {
    const incoming = Object.assign({}, c || {});
    this._config = incoming;
    // v6 RENDER-GUARD ("glitch"-Fix, Ursache 2): HA gibt die gerade gesendete
    // Config an den Editor zurück (editor.config = newConfig). Ist die
    // eingehende Config inhaltlich GLEICH der zuletzt gesendeten → NICHTS
    // neu rendern, sonst verliert das fokussierte Eingabefeld bei JEDEM
    // Tastendruck Focus/Cursor. Bei echter Änderung (erstes Laden, externes
    // Editieren) wird voll gerendert.
    if (this._rendered && opbSig(incoming) === this._lastEmittedSig) return;
    this._lastEmittedSig = null;
    this._rendered = false;
    this._render();
  }

  connectedCallback() {
    if (!this._rendered) this._render();
  }

  /* v6.1: Signatur der Agent-Entity-Liste – Basis für das In-Place-Update
     bei hass-Updates OHNE Full-Re-Render (Fokus bleibt im Feld) */
  _agentSig() {
    return this._conversationEntities().map((e) => e.id).sort().join("|");
  }

  /* v6.1: Options-Markup des Agent-Dropdowns (geteilt zwischen Erst-Render
     und In-Place-Aktualisierung – keine Doppel-Logik) */
  _agentOptsHtml(c) {
    const ents = this._conversationEntities();
    const agentInList = !c.agent || ents.some((e) => e.id === c.agent);
    let opts = '<option value=""' + (!c.agent ? " selected" : "")
      + ">(System-Standard-Assistent)</option>";
    ents.forEach((e) => {
      opts += '<option value="' + opbEsc(e.id) + '"' + (c.agent === e.id ? " selected" : "")
        + ">" + opbEsc(e.name) + " (" + opbEsc(e.id) + ")</option>";
    });
    opts += '<option value="__free__"' + (!agentInList && c.agent ? " selected" : "")
      + ">Freier Text…</option>";
    return opts;
  }

  /* v6.1: Agent-Dropdown IN PLACE aktualisieren: Auswahl bleibt erhalten,
     das Eingabefeld wird NICHT ersetzt → Fokus/Cursor werden nie geklaut.
     Läuft nur, wenn sich die Entity-Liste wirklich geändert hat. */
  _updateAgentOptions() {
    const sel = this.querySelector(".cfg-agent");
    if (!sel) return;
    const c = this._config || {};
    const prev = sel.value;
    sel.innerHTML = this._agentOptsHtml(c);
    this._lastAgentSig = this._agentSig();
    const values = Array.prototype.map.call(sel.options, (o) => o.value);
    const agent = String(c.agent || "");
    // Auswahl erhalten, sofern möglich; unbekannter agent → "Freier Text…"
    if (values.indexOf(prev) >= 0) sel.value = prev;
    else if (prev === "__free__" && values.indexOf("__free__") >= 0) sel.value = "__free__";
    const row = this.querySelector(".cfg-agentfree-row");
    const free = this.querySelector(".cfg-agentfree");
    if (row && free) {
      if (agent && values.indexOf(agent) < 0) {
        // Agent existiert nicht mehr → Freitext sichtbar machen
        free.value = agent;
        sel.value = "__free__";
        row.style.display = "";
      } else if (sel.value === "__free__") {
        row.style.display = "";
      } else {
        row.style.display = "none";
      }
    }
  }

  /* Alle in hass.states erkannten Entities der Domain conversation
     (z. B. conversation.gemma3fix – ein Ollama-Conversation-Agent) */
  _conversationEntities() {
    let hass = this._hass || null; // v5: vom HA-Editor gesetzte hass-Property
    if (!hass) {
      try {
        const ha = document.querySelector("home-assistant");
        hass = ha && ha.hass;
      } catch (e) {}
    }
    const states = (hass && hass.states) || {};
    return Object.keys(states)
      .filter((k) => k.startsWith("conversation."))
      .map((id) => ({
        id: id,
        name: (states[id].attributes && states[id].attributes.friendly_name) || id,
      }));
  }

  _render() {
    // v6: Robustheit – ein Fehler im Editor darf den gesamten HA-Dialog nicht
    // mehr killen (console.error statt Crash, das Popup lebt weiter).
    try {
      // v6 "glitch"-Fix: Fokus + Selektion VOR dem Re-Render sichern
      let focusSel = null, selStart = 0, selEnd = 0;
      const act = document.activeElement;
      if (act && this.contains(act) && act !== this) {
        focusSel = act.className
          ? "." + String(act.className).trim().split(/\s+/).join(".")
          : null;
        try {
          if (typeof act.selectionStart === "number") {
            selStart = act.selectionStart;
            selEnd = act.selectionEnd;
          }
        } catch (e) {}
      }
      this._rendered = true;
      const c = this._config || {};
      const ents = this._conversationEntities();
      const agentInList = !c.agent || ents.some((e) => e.id === c.agent);
      const unknownAgent = agentInList ? "" : String(c.agent);
      const agentOpts = this._agentOptsHtml(c);
      // v6.1: Signatur merken – hass-Updates aktualisieren NUR das Dropdown
      // in place (nie ein Full-Re-Render, sonst Fokusverlust beim Tippen)
      this._lastAgentSig = this._agentSig();
      const langOpts = OPB_LANGS.map((l) =>
        '<option value="' + l + '"' + (String(c.language || "auto") === l ? " selected" : "") + ">"
        + opbLangLabel(l) + "</option>").join("");
      const num = (v) => (v === undefined || v === null ? "" : v);
      this.innerHTML = `
        <div class="opb-cfg" style="display:flex;flex-direction:column;gap:12px;padding:4px 0;color:inherit">
          <label>Titel<br>
            <input class="cfg-title" type="text" style="width:100%" value="${opbEsc(c.title || "")}">
            <small style="opacity:.7">Frei wählbarer Titel der Karte.</small></label>
          <label>Arten-Helfer (species_helper)<br>
            <input class="cfg-helper" type="text" style="width:100%" value="${opbEsc(c.species_helper || "")}">
            <small style="opacity:.7">z. B. input_text.pflanze – eine externe Pflanze per Klick öffnen.
            Der Wert landet zusätzlich in der Bibliothek.</small></label>
          <label>Anzeigesprache (language)<br>
            <select class="cfg-lang" style="width:100%">${langOpts}</select>
            <small style="opacity:.7">Nur der DEFAULT – die Auswahl im Dropdown zur Laufzeit
            gewinnt und wird im Browser gespeichert.</small></label>
          <label>Daten-Cache in Tagen (cache_days)<br>
            <input class="cfg-cache" type="number" style="width:100%" value="${num(c.cache_days)}" placeholder="30">
            <small style="opacity:.7">Gilt NUR für Suchcache, Übersetzungen und common_names.
            -1 = nie löschen, 0 = Daten-Cache aus.
            Favoriten, Verlauf und Bibliothek sind Nutzer-Daten und werden von hier
            NIEMALS gelöscht!</small></label>
          <label>Max. Verlauf-Einträge (history_max)<br>
            <input class="cfg-histmax" type="number" style="width:100%" value="${num(c.history_max)}" placeholder="30">
            <small style="opacity:.7">0 oder -1 = unbegrenzt (visuelles Limit 200 + Scroll).</small></label>
          <label>Mindestlänge Suchbegriff (query_min_len)<br>
            <input class="cfg-minlen" type="number" style="width:100%" value="${num(c.query_min_len)}" placeholder="3">
            <small style="opacity:.7">Suchbegriffe wandern nur in den Verlauf, wenn sie mindestens
            so lang sind UND die Suche Ergebnisse (count &gt; 0) lieferte. 0 = Längenprüfung aus.</small></label>
          <label>Bibliothek: "veraltet"-Badge ab Tagen (library_refresh_days)<br>
            <input class="cfg-libdays" type="number" style="width:100%" value="${num(c.library_refresh_days)}" placeholder="30">
            <small style="opacity:.7">Einträge älter als dieser Wert bekommen ein ⚠-Badge.
            0 = Badge aus. Einträge werden niemals automatisch gelöscht.</small></label>
          <label>Weitere Sprachen für Namen/Übersetzung (library_langs)<br>
            <input class="cfg-liblangs" type="text" style="width:100%" value="${opbEsc(Array.isArray(c.library_langs) ? c.library_langs.join(", ") : "")}" placeholder="z. B. de, ru">
            <small style="opacity:.7">Power-User: Übersetzung + common_names werden zusätzlich für
            JEDE gelistete Sprache im Hintergrund erzeugt – pro Sprache ein LLM-Request,
            das TOKENS kostet. Default: nur die aktuelle UI-Sprache.
            Gültig: ru de zh en fr es pt.</small></label>
          <label style="display:flex;align-items:center;gap:8px">
            <input class="cfg-trauto" type="checkbox" ${c.translate_auto ? "checked" : ""}>
            Pflegehinweise automatisch übersetzen (translate_auto)</label>
          <label>Übersetzungs-Agent (agent)<br>
            <select class="cfg-agent" style="width:100%">${agentOpts}</select>
            <span class="cfg-agentfree-row" style="display:${(!agentInList && c.agent) || c.agent === "__free__" ? "" : "none"}">
              <input class="cfg-agentfree" type="text" style="width:100%;margin-top:4px"
                value="${opbEsc(unknownAgent)}" placeholder="conversation.mein_agent">
            </span>
            <small style="opacity:.7">ACHTUNG: MUSS eine Conversation-Agent-Entity sein
            (Domain conversation, z. B. conversation.gemma3fix / die "Ollama Conversation"-Entity).
            conversation/process akzeptiert KEINE reinen LLM-/AI-Task-Entities
            (NICHT die "Ollama AI Task"!). Leer = System-Standard-Assistent.
            Ein unbekannter Wert wird als Freitext angezeigt.</small></label>
        </div>`;
      const self = this;
      const emit = () => self._emit();
      this.querySelectorAll("input, select").forEach((el) => {
        el.addEventListener("input", emit);
        el.addEventListener("change", emit);
      });
      // "Freier Text…" blendet das Freitextfeld ein
      const agentSel = this.querySelector(".cfg-agent");
      agentSel.addEventListener("change", () => {
        const row = this.querySelector(".cfg-agentfree-row");
        const free = this.querySelector(".cfg-agentfree");
        if (agentSel.value === "__free__") {
          row.style.display = "";
          if (!free.value) free.focus();
        } else {
          row.style.display = "none";
        }
      });
      // v6: Fokus + Selektion WIEDERHERSTELLEN (nach echtem Re-Render)
      if (focusSel) {
        const el = this.querySelector(focusSel);
        if (el) {
          el.focus();
          try { el.setSelectionRange(selStart, selEnd); } catch (e) {}
        }
      }
    } catch (e) {
      console.error("[openplantbook] Editor _render() fehlgeschlagen:", e);
    }
  }

  /* Felder sammeln → config-changed dispatchen (HA speichert dann).
     v6 CRASH-FIX (Ursache 1): Basis ist die AKTUELLE Config
     (Object.assign({}, this._config)) – dadurch bleiben `type` und unbekannte
     Keys (auch künftige) IMMER erhalten; Formularfelder überschreiben/
     löschen einzeln; leere Felder entfernen den Key. try/catch schützt
     den Dialog. */
  _emit() {
    try {
      const c = Object.assign({}, this._config); // WICHTIG: Basis = aktuelle Config
      const g = (sel) => this.querySelector(sel);
      const setOrDel = (key, val) => {
        if (val !== "" && val !== null && val !== undefined) c[key] = val;
        else delete c[key]; // Feld geleert (z. B. Backspace) → Key raus
      };
      setOrDel("title", g(".cfg-title").value.trim());
      setOrDel("species_helper", g(".cfg-helper").value.trim());
      c.language = g(".cfg-lang").value;
      const n = (sel) => {
        const v = parseInt(g(sel).value, 10);
        return Number.isFinite(v) ? v : undefined;
      };
      setOrDel("cache_days", n(".cfg-cache"));
      setOrDel("history_max", n(".cfg-histmax"));
      setOrDel("query_min_len", n(".cfg-minlen"));
      setOrDel("library_refresh_days", n(".cfg-libdays"));
      // library_langs: Komma-/Leerzeichen-Liste → YAML-Liste [de, ru]
      const raw = g(".cfg-liblangs").value.trim();
      if (raw) {
        const uniq = [];
        raw.split(/[,\s]+/).map((s) => s.toLowerCase()).forEach((s) => {
          if (OPB_LANG_NAMES[s] && uniq.indexOf(s) < 0) uniq.push(s);
        });
        if (uniq.length) c.library_langs = uniq;
        else delete c.library_langs;
      } else {
        delete c.library_langs;
      }
      c.translate_auto = !!g(".cfg-trauto").checked;
      // agent: Auswahl (leer = System-Default) oder Freitext
      let agent = g(".cfg-agent").value;
      if (agent === "__free__") agent = g(".cfg-agentfree").value.trim();
      setOrDel("agent", agent);
      // v6: initial_query ist entfernt – beim Speichern aus der Config räumen
      delete c.initial_query;
      // v6 CRASH-FIX: `type` muss IMMER im Event sein, sonst bekommt der
      // HA-Dashboard-Dialog eine ungültige Karten-Config (YAML-Fallback).
      if (!c.type) c.type = "custom:openplantbook-wiki-card";
      this._config = c;
      // v6 Render-Guard: Signatur der gesendeten Config merken – kommt sie
      // unverändert von HA zurück, wird NICHT neu gerendert (Focus bleibt).
      this._lastEmittedSig = opbSig(c);
      this.dispatchEvent(new CustomEvent("config-changed", {
        detail: { config: Object.assign({}, c) },
        bubbles: true,
        composed: true,
      }));
    } catch (e) {
      console.error("[openplantbook] Editor _emit() fehlgeschlagen:", e);
    }
  }
}
opbDefine("opb-config-form", OpbConfigForm);

/* ---------- Registry für den Karten-Picker ---------- */
window.customCards = window.customCards || [];
window.customCards.push(
  { type: "openplantbook-wiki-card", name: "OpenPlantbook Wiki", preview: true,
    description: "Mini-Wiki: Suchen, Details, Verlauf, Favoriten, Bibliothek 🌱 (Lokal-Suche), KI-Übersetzung + Volkssnamen" },
  { type: "openplantbook-plant-card", name: "OpenPlantbook Pflanze",
    description: "Pflanzenkarte – Klick öffnet ein Info-Fenster mit Pflegehinweisen (± Übersetzung) und legt einen Bibliotheks-Eintrag an" },
);
/* Diagnose-Marker (v6): In der Browser-Konsole `window.__openplantbookVersion`
   prüfen – muss "6.1" sein. Steht dort undefined/6.0/5.2 (oder fehlt der
   Log "v6.1 geladen"), dann lädt HA noch ein ALTES Resource bzw. der Browser-Cache
   liefert eines → Resource austauschen + Hardrefresh. */
window.__openplantbookVersion = OPB_VERSION;
console.info("%c OpenPlantbook-Wiki-Cards v6.1 geladen ", "color:#4caf50;font-weight:bold");
