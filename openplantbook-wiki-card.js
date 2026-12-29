/*
 * OpenPlantbook Wiki & Plant Cards für Home Assistant  (v6.3.0)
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
 * ── NEU in v6.6 ────────────────────────────────────────────────────────
 * • AUTO-WIEDERHERSTELLUNG DER BIBLIOTHEK: Die openplantbook.*-Arten-
 *   Entitäten liegen AUF DEM SERVER (HA) und enthalten die vollständigen
 *   Pflanzendaten (Care-Texte, Messwerte, Bild-URL, common_names) –
 *   unabhängig vom Browser. opbLibrarySeed() füllt damit fehlende
 *   Bibliotheks-Einträge automatisch (bei jedem hass-Update + beim Öffnen
 *   des Bibliothek-Tabs): Ein neuer Browser/ein neues Gerät ist nicht mehr
 *   leer, sobald der Server Daten kennt. Schutz: vorhandene Einträge werden
 *   NIE überschrieben; gelöschte Einträge tragen Tombstones
 *   (library_removed) und erwachen durch Seeden nicht wieder – bewusstes
 *   erneutes Öffnen (upsert) löscht den Tombstone; Export/Import trägt
 *   Tombstones mit (Löschungen wirken damit geräteübergreifend).
 * • FAVORITEN/ÜBERSETZUNGEN bleiben browser-lokal (sie haben keine
 *   serverseitige Referenz) – dafür Export/Import (v6.5).
 *
 * ── NEU in v6.7 ────────────────────────────────────────────────────────
 * • ⟳-„NEU ÜBERSETZEN“ IMMER SICHTBAR + NEUER RAHMEN: Der Knopf erschien
 *   bisher nur, wenn die angezeigte Übersetzung aus dem Cache stammte –
 *   praktisch „erst nach dem zweiten Übersetzen-Klick“ (verwirrend).
 *   Er steht jetzt IMMER neben „🤖 Übersetzen“ (solange Care-Texte da
 *   sind): „Übersetzen“ = Cache zuerst, sonst KI; ⟳ = erzwungene
 *   KI-Neuübersetzung (Cache ignorieren). Design: KEIN Kreis mehr –
 *   rechteckiger Rahmen wie die Knöpfe der Pflanzenkarte, blauer Pfeil
 *   als SVG (identische Ikonenfamilie, ⟳-Zeichen entfällt).
 * • CACHE-BADGE: Kommt die angezeigte Übersetzung aus dem Cache (alle
 *   Sprachen werden pro „pid|lang“ gespeichert!), steht dezenter Hinweis
 *   „✓ aus dem Cache (DE)“ – sichtbar, dass KEIN LLM-Call nötig war.
 *   Cache-first gilt weiterhin ohne Buttondruck (Öffnen, Sprachwechsel).
 * • 🔌 INJECT-KNOPF (Detailansicht + Info-Fenster): Übersetzt die
 *   Pflegehinweise der geöffneten Pflanze in die gewählte Sprache
 *   (Cache → KI) und injiziert sie über den Care-Injector in Olen's
 *   Flower-Cards (plant.*-Entitäten mit care_*-Attributen). Feedback:
 *   welche Entitäten getroffen wurden („✓ DE · Cache → plant.xxx“).
 *   Sprache = Laufzeit-Dropdown. Erscheint automatisch, sobald der
 *   Care-Injector geladen ist (inject_translations: true, Opt-in ab
 *   v6.8.1, Default aus; inject_button: false verbirgt ihn, true
 *   erzwingt ihn).
 * • WATCHDOG FÜR ÜBERSETZUNGEN (120 s): Ein hängender Agent lässt den
 *   Übersetzen-Knopf nicht mehr ewig „⏳“ zeigen – Timeout = sichtbarer
 *   Fehler + erneuter Versuch möglich (⟳ ist ja immer da).
 *
 * ── NEU in v6.8 ─────────────────────────────────────────────────────────
 * • SERVER-CACHE-SYNC (geräteübergreifend, persistent): Mit der optionalen
 *   Mini-Integration `opb_cache` (integration/opb_cache/ im Repo → nach
 *   custom_components/ kopieren + HA-Start + Eintrag „OpenPlantbook Cache“
 *   in den Integrationen) wird der Card-Cache ZUSÄTZLICH auf dem Server
 *   (.storage/opb_cache.json) gespiegelt:
 *   – Beim Start: Pull → Merge (neuerer ts gewinnt) in den localStorage-
 *     Spiegel → eine frische Übersetzung von PC A erscheint auf PC B, ohne
 *     dass dort irgendetwas gedrückt werden muss.
 *   – Jede lokale Änderung (Push, 1,5 s entprellt) landet auf dem Server;
 *     auch der Injector schreibt dorthin (setItem-Hook).
 *   – Periodischer Pull (90 s) + sofortiger Push beim Tab-Wechsel (Firefox
 *     räumt beim Schließen sonst alles weg) + Merge des Verlaufs (Union).
 *   – Ohne Integration: exakt das bisherige Verhalten (nur localStorage),
 *     keine Fehler – die Karte prüft per WS-Ping und schaltet still zurück.
 *   Diagnose: Konsole „Server-Cache aktiv“ + `window.__opbCacheSync`.
 *
 * ── NEU in v6.8.2 ───────────────────────────────────────────────────────
 * • opbFetch KEIN CALL-STURM MEHR (HACS-Review, frenck, non-blocking):
 *   _render()/opbDetailHtml() riefen opbFetch bei JEDEM hass-Update auf;
 *   fehlte die Entität (Rate-Limit / unbekannte Pflanze), wurde
 *   openplantbook.get endlos neu angeworfen. opbFetch prüft jetzt den
 *   Rate-Limit-Cooldown (opbRLActive), registriert Fehler via opbRLError
 *   und versucht pro Pflanze nur einmal (in-flight + 30-s-Abstand).
 *
 * ── NEU in v6.8.1 ───────────────────────────────────────────────────────
 * • CARE-INJECTOR NUR NOCH OPT-IN (HACS-Default-Review): `inject_translations`
 *   ist jetzt Default AUS. Ohne explizites `inject_translations: true` lädt
 *   die Wiki-Karte openplantbook-care-injector.js nicht und installiert
 *   ihn nicht – kein hass.states-Proxy, kein Storage-Patch, keine
 *   Flower-Card-Übersetzung. Nur mit `true` (YAML oder Editor-Checkbox,
 *   jetzt standardmäßig unmarkiert) passiert das, was die README im
 *   Abschnitt „Care-Text-Injector“ beschreibt. Wer das Injector-Script
 *   deaktiviert (true → aus/fehlend), bekommt einen von der Wiki-Karte
 *   installierten Injector sofort wieder deinstalliert (Proxy +
 *   Storage-Hook werden zurückgebaut). Der eigenständige Injector
 *   (Status-Chip-Karte) bleibt eine eigene, explizite Opt-in-Route.
 *
 * ── NEU in v6.7.1 ───────────────────────────────────────────────────────
 * • INJECT-ROBUSTHEIT: Der Care-Injector (v1.2) wird bei JEDEM hass-Update
 *   über ensureInstalled() nachgeprüft und bei Bedarf NEU installiert
 *   (bisher: ein einziger Versuch beim Script-Load – schlug der fehl, oder
 *   tauchte das hass-Objekt aus, blieben die Flower-Cards für die gesamte
 *   Session englisch, auch wenn der 🔌-Knopf intern „Erfolg“ meldete).
 * • INJECT-VERIFIZIERUNG: Nach jedem 🔌-Inject liest die Karte den
 *   Lesepfad rückwärts (hass.states → care_* der Pflanz-Entität – genau so
 *   kommen die Flower-Cards an ihre Texte) und meldet im Feedback
 *   „🌼 Flower-Card-Pfad ✓ aktiv“ oder „⚠ … ✗ inaktiv“ (Diagnose-Details
 *   in der Konsole, F12).
 * • BIBLIOTHEK-SCROLL-FIX: `set hass` löst bei JEDER HA-Zustandsänderung
 *   _render() aus – die Bibliotheksliste wurde dadurch mehrmals pro Sekunde
 *   neu aufgebaut und der Scrollpunkt nach oben gesnappt (v. a. bei häufig
 *   ändernden Sensoren). Neu: Identische Listen werden nicht erneut gesetzt
 *   (kein Rebuild, Scroll bleibt), und bei echten Änderungen wird der
 *   Scrollpunkt nach dem Rebuild restored. Gilt für Bibliothek, Favoriten,
 *   Verlauf und Suchergebnisse.
 *
 * ── NEU in v6.5 ────────────────────────────────────────────────────────
 * • ECHTES REFRESH + FEEDBACK: Der ⟳-Knopf (Plant-Card UND Bibliothek) erzwingt
 *   jetzt `openplantbook.get(cache: false)` – bisher las er nur den 24-h-Cache
 *   der Integration („Knopf tut nichts“, kein Fehler). Dazu Busy-Spinner und
 *   Rate-Limit-Rückmeldung.
 * • RATE-LIMIT-COOLDOWN: OpenPlantbook drosselt kurzfristig (429 „throttled“,
 *   Recovery ~1 min – live getestet 12/2026). Nach einem Rate-Fehler sperrt die
 *   Karte API-Calls für 90 s (Suche, Rolls, Refreshs) und zeigt einen dezenten
 *   Hinweis; die Suche läuft nach Ablauf automatisch erneut. Keine Fehlerwelle
 *   mehr bei Call-Stürmen (Tippen + Zufallsrolls + mehrere Geräte).
 * • 🎲 „NEUE ZUFALLSPFLANZE“-KNOPF: manueller Roll-Trigger in der Plant-Card
 *   (im fixed-Modus = temporärer Roll, der Config-State bleibt erhalten).
 * • RELOAD-ICONS NEU: ⟳-Unicode durch Inline-SVG ersetzt (mdi:refresh,
 *   Apache 2.0 – dieselbe Ikonenfamilie wie HA), blau, mit konsistenten
 *   Proportionen; spinnt während des Ladens.
 * • BIBLIOTHEK EXPORT/IMPORT: Bibliothek + Favoriten + Übersetzungen +
 *   Volkssnamen als JSON-Datei exportieren und auf anderen Geräten/Browsern
 *   importieren (Merge: neuerer Eintrag gewinnt; umbenannte Einträge behalten
 *   ihren Namen). localStorage ist pro Gerät/Origin – Export/Import überbrückt
 *   Browserwechsel, Gerätewechsel und Storage-Resets.
 *
 * ── NEU in v6.4 ────────────────────────────────────────────────────────
 * • CARE-TEXT-INJECTOR FÜR OLEN'S FLOWER-CARDS (inject_translations,
 *   ab v6.8.1 Opt-in, Default aus – vorher Default an): Die Wiki-Karte
 *   lädt openplantbook-care-injector.js (gleiches
 *   HACS-Repo) und übersetzt damit die Pflegehinweise (care_*-Attribute)
 *   von Olen's flower-card / flower-care-card / flower-care-agenda IM
 *   BROWSER – ohne Fork seiner Integration/Karte. Übersetzungsquellen:
 *   dictionary (offline), die GEMEINSAME Wiki-Übersetzung (was hier
 *   übersetzt wird, erscheint in den Flower-Cards – und umgekehrt) und
 *   optional KI (translate_auto). Die Sprache folgt der Wiki-Karte inkl.
 *   Laufzeit-Dropdown. Steckbrief + Betrieb ohne Wiki-Karte: Header der
 *   Injector-Datei bzw. README-Abschnitt „Care-Text-Injector".
 *
 * ── NEU in v6.3 ────────────────────────────────────────────────────────
 * • SPRACH-SEMANTIK FINAL:
 *   – Auto-Option heißt nur noch „🌐 Auto“ (Suffix „(DE)“ entfällt – Karte
 *     UND Editor). Auto bleibt = Systemsprache (navigator → hass → en).
 *   – Inhalt folgt der Sprache OHNE Buttondruck: ein frischer Cache-Treffer
 *     für pid|lang wird zur Render-Zeit SOFORT angewendet (Detailansicht,
 *     Modal). Fehlt die Übersetzung: die Originaldaten der API bleiben als
 *     harter, permanenter Fallback sichtbar (dezenter Hinweis „(noch nicht
 *     übersetzt – Originaldaten)“). Originaldaten werden NIE überschrieben –
 *     die Sprache ist nur ein Layer darüber.
 *   – Suchliste: Anzeigename wird zur Render-Zeit über opbLibDisplayName
 *     aufgelöst (wie Bibliothek/Favoriten); API-Name (EN) nur als Fallback.
 * • FEHLER-TOLERANZ (die Integration bleibt unangetastet – sie wird bei
 *   Updates überschrieben; die Karte macht ihre Fehler harmlos):
 *   – Alias-Mindestlänge 3 (API-Härtegrenze: 1–2 Zeichen → 400): die Suche
 *     sendet NIE kürzere Aliasse (lokale Treffer + Hinweis statt API-Call);
 *     der Random-Modus baut aus dem Buchstaben einen gültigen Alias
 *     (Buchstabe + gewichtetes Folgezeichen-Paar aus GBIF-Daten,
 *     data/alias-continuations.json → OPB_ALIAS_PAIRS).
 *   – Wiki-Suche: 400-ms-Debounce bleibt + Mindestlänge-Guard.
 *   – Jeder Service-Fehler (such/get) wird SICHTBAR (Fehler-Text + Retry-
 *     Knopf) statt Endlos-Zustand („Suche läuft…“/„wählt…“/„Lade Daten…“):
 *     callService wird abgefangen; zusätzlich Watchdog (15 s) für den Fall,
 *     dass die Integration bei ungültigem pid {} zurückgibt (404 → kein
 *     Fehler, aber auch keine Entität – z. B. nur der Gattungsname („diphylleia“,
 *     ohne Artnamen → 404).
 * • ÜBERSETZEN-BUTTONS (Design/Logik/Position UNANGETASTET, nur Bugfixes):
 *   – busy-Flag (_trBusy / opbModal.translating) wird IMMER zurückgesetzt
 *     (try/finally) – kein „Haken“ mehr nach Fehler/Abort; Re-Klick nach
 *     Fehler möglich; Diagnose per console.debug.
 *   – ⟳-„Neu übersetzen“-Kreis: Pfeil vergrößert (30-px-Kreis).
 * • PLANT-CARD:
 *   – Random-Modus mit gültigen Aliassen (s. o.) + Roll-Diagnostik
 *     (console.debug pro Versuch) + sichtbarer Fehler/Retry statt Stillstand.
 *   – Fixed-Modus-Guard: ungültiger species → Watchdog-Fehler + Hinweis +
 *     Retry (gültiges Beispiel: „fuchsia triphylla“).
 *   – NEU (Opt-in): show_care (Default false) – Pflegehinweise unter dem
 *     Bild; respektiert die Sprach-Semantik (frischer Cache sofort, sonst
 *     Originaldaten). Editor-Toggle in allen 7 Sprachen dokumentiert.
 * • TESTS: Harness auf v6.3.0 (Sprachwechsel ohne Button, Alias-Gültigkeit,
 *   Guard-/Error-Pfade, show_care-Render, Zoom-Style-Regression).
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
 * ── NEU in v6.2.1 ──────────────────────────────────────────────────────
 * • Sprach-Dropdown überarbeitet (Style + UX + Flicker-Fix):
 *   – Option „⚙ Config folgen“ ENTFERNT: „🌐 Auto“ erledigt dasselbe –
 *     die Auto-Auswahl löscht die gespeicherte Laufzeit-Wahl, damit
 *     Config (YAML) bzw. System-Sprache wieder wirkt.
 *   – „Auto“ folgt jetzt der SYSTEM-Sprache: navigator.language(s)
 *     (Browser/Betriebssystem, i. d. R. = OS-Sprache) → dann die HA-
 *     Oberflächensprache (hass.language) → en als Notnagel. Vorher galt
 *     nur hass.language, dadurch wirkte „Auto“ wie die UI-Sprache statt
 *     wie die Systemsprache (jetzt klar in Titel/Tooltip/README).
 *   – Priorität: explizite Dropdown-Wahl > `language` (Config/YAML) >
 *     Auto = Systemsprache → HA-UI-Sprache → en.
 *   – Flicker-Fix: Optionen werden NIE neu gebaut, solange das Dropdown
 *     Fokus/offen hat (deferred bis zum focusout); Titel-Attribut nur bei
 *     echter Textänderung (kein Attribut-Churn pro hass-Tick).
 *   – Style: Kopfzeile darf umbrechen (flex-wrap), Select flex:none +
 *     max-width – passt jetzt auch bei hohem Seiten-Zoom ins Fenster;
 *     der lange Options-Text („⚙ Config folgen (XX)“) war die Ursache
 *     für das „Riesen-Feld“ bei nur 2 Zeichen – entfällt mit der Option.
 *
 * ── NEU in v6.2 ────────────────────────────────────────────────────────
 * • BUGFIX „Teilübersetzung bleibt hängen": LLM-Antworten, die NUR Namen
 *   (common_names) lieferten, galten als „fertig" – Care-Texte blieben EN
 *   (auch nach mehrfachem Übersetzen): translations[key] wurde nur bei
 *   NICHT-leerem map gespeichert, names aber IMMER → Ergebnis galt als
 *   fresh, opbEnsureNamesBackground übersprang, Render fiel auf care[k] (EN)
 *   zurück. FIX:
 *   – translations-Einträge können jetzt {ts,map,partial:true,missing:[…]}
 *     sein (KEINE eigene Cache-Sektion – Flag am Eintrag; abwärtskompatibel:
 *     ohne partial-Flag = komplett).
 *   – UI: Care-Bereich zeigt „Übersetzung unvollständig (fehlt: …)".
 *   – Übersetzen-Button UND ⟳-Force brechen einen Partial-Cache nicht weg,
 *     sondern fordern NUR die fehlenden Care-Felder nach (Stufe 2 gezielt,
 *     opbCompleteTranslation).
 *   – opbEnsureNamesBackground überspringt bei names-frisch + translations
 *     fehlend/teil nicht mehr still (Auto-Completion nur wenn translate_auto;
 *     manueller Button immer).
 *   – Migration erkennt alte Defekt-Einträge (names fresh, translations leer/
 *     teil) und macht sie sichtbar/reparierbar (partial/missing).
 *   – Cache-Keys der Übersetzung nutzen NUR die aufgelöste Sprache (nie
 *     "auto") – sonst landete die Übersetzung unter pid|auto und wurde nie
 *     wieder gefunden.
 * • LANGWAHL-UX: Effektive Sprache sichtbar – Dropdown-Option „⚙ Config
 *   folgen (XX)" (gespeicherte Wahl löschen → `language` aus Config/YAML
 *   wirkt wieder), Auto-Option zeigt die Auflösung („🌐 Auto (DE)"), Titel +
 *   Editor erklären die Priorität: gespeicherte Wahl > language (Config) >
 *   auto > Systemsprache (→ en). Sonst unverändert. (V6.2.1: die Option
 *   „⚙ Config folgen“ entfällt – „🌐 Auto“ erledigt dasselbe, s. o.)
 * • KOPIER-BUTTON 📋 (grün, rechteckig, Kleinschrift – gleiche Designsprache
 *   wie der Translate-Button, reines CSS): kopiert EINEN Plaintext-Block
 *   (Anzeigename + botanisch, gewöhnliche Namen, Pflege mit Sprachangabe –
 *   übersetzt wenn vorhanden sonst Original, Optimale Bedingungen min–max,
 *   Bild als URL-Textzeile, Quelle + Datum + Sprache). Wiki-Detailansicht +
 *   Modal. Insecure Context (HA auf http://192.168.x.x): navigator.clipboard-
 *   Prüfung + Fallback verstecktes <textarea> + document.execCommand('copy').
 *   Feedback ~2 s („✓ Kopiert"), Fehler sichtbar. Config: show_copy_button
 *   (Default an). Keine API-Calls.
 * • RANDOM-MODUS (plant-card, ALLES Opt-in, Default "fixed" = bisheriges
 *   Verhalten): plant_mode fixed|daily|interval|every_load, interval_hours
 *   (Default 24), min_roll_minutes (Default 10, every_load), auto_translate
 *   (Default false – ACHTUNG: verbraucht LLM-Tokens), show_translate /
 *   show_lang_selector / show_image_refresh (Default an). Algorithmus:
 *   gewichteter Zufallsbuchstabe (data/letter-frequencies.json, GBIF-
 *   Gattungsstatistik) → openplantbook.search → 0 Treffer: bis zu 3 weitere
 *   Buchstaben → Eintrag wählen (len≤2: ohne History-Check; Index IMMER
 *   < len) → History (letzte ~20 pids, frische bevorzugen) →
 *   Bibliotheks-Upsert. Roll-Stand pro Karten-Config namespaced
 *   (opb_plantcard_state); every_load rollt nur bei echtem (Neu-)Load
 *   (Modul-Flag + min_roll_minutes-Abstand), nie bei hass-Ticks.
 *   Hinweis: Integration cached 24 h, aber jede neue Art = neuer API-Call
 *   → Rate-Limit beachten.
 * • Editor zeigt pro Kartentyp nur dessen Optionen (Karten-Typ aus der
 *   Config); plant-card bekommt einen visuellen Editor (getConfigElement).
 * • Version 6.2.0 (OPB_VERSION + window.__openplantbookVersion), Test-
 *   Harness erweitert (Copy/execCommand-Fallback, Gewichtung, Index-Cap,
 *   History, partial-Migration, Roll-Flow, Sprach-UX, Render-Guard).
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
 *   "OpenPlantbook-Wiki-Cards v6.2.1 geladen" zeigen bzw.
 *   window.__openplantbookVersion === "6.2.1" (sonst altes Resource im Spiel →
 *   Resource austauschen + Hardrefresh). AKTUELLE HA-Versionen ohne
 *   Unterstützung für Custom-Editoren zeigen weiterhin nur YAML – dann bleibt
 *   YAML der Weg (alle Optionen sind weiter oben dokumentiert).
 * • KLEINERES: getStubConfig() für den Karten-Picker, Define-Guard gegen
 *   doppelte Registrierung, Konsolen-Diagnose-Marker.
 *
 * ── WICHTIG (Sprache der API-Daten) ────────────────────────────────────
 * Die Services der Integration können NICHT pro Anfrage eine Sprache
 * mitbekommen; die Integration sendet die Sprache der HA-Instanz selbst
 * (Optionspunkt "Send Home Assistant language", Standard an, ab v1.4.0) –
 * die API-Daten können daher schon in der HA-Sprache vorliegen (EN ist der
 * letzte Fallback, nicht die einzige Quelle). Pflanzennamen in der
 * SUCHLISTE liefert die Plantbook-API standardmäßig auf Englisch; seit v6.3
 * wird der Anzeigename dort zur Render-Zeit über opbLibDisplayName aufgelöst
 * (names-Cache/Bibliothek), wenn für die aktuelle Sprache etwas gecacht ist.
 * Die Lokalisierung kommt durch die Bibliothek (editierbarer Anzeigename)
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
 *                                        nur DEFAULT für den Auto-Modus – eine
 *                                        explizite Laufzeit-Wahl im Dropdown wird
 *                                        in localStorage (opb_wiki_lang) gespeichert
 *                                        und gewinnt immer. „Auto“ = Systemsprache
 *                                        (navigator) → HA-UI-Sprache → en)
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
 *   inject_translations: true            (Opt-in, Default AUS seit v6.8.1 –
 *                                        vorher Default an: Pflegehinweise von
 *                                        Olen's Flower-Cards im selben Dashboard
 *                                        übersetzen, indem hass.states per
 *                                        Proxy und Storage.prototype.setItem/
 *                                        removeItem für das ganze Frontend
 *                                        gepatcht werden – Details im Header
 *                                        der openplantbook-care-injector.js und
 *                                        im README-Abschnitt „Care-Text-Injector")
 *   inject_button: auto                  (NEU in v6.7, Wiki-Karte: 🔌-Knopf in
 *                                        Detailansicht + Info-Fenster – übersetzt
 *                                        die Care-Texte der geöffneten Pflanze
 *                                        (Cache → KI) und injiziert sie in die
 *                                        Flower-Cards. "auto" (Default): sichtbar,
 *                                        sobald der Care-Injector geladen ist;
 *                                        true: immer zeigen; false: verbergen.)
 *
 * Hinweis v6: `initial_query` wurde ENTFERNT (keine vorbelegte Startsuche).
 * Bestehende YAML-Cards mit initial_query: das Feld wird STILL SCHWEIGEND
 * ignoriert (kein Fehler, keine Suche) – im Editor verschwindet es beim
 * Speichern automatisch aus der Config.
 *
 * ── Konfiguration plant-card (statische Pflanzkarte) ───────────────────
 *   type: custom:openplantbook-plant-card
 *   species: diphylleia grayi            (PFICHT: pid exakt wie in den Suche-Ergebnissen)
 *   title: Meine Diphylleia              (optional; wird als editierbarer
 *                                        Anzeigename-Default der Bibliothek übernommen)
 *   image_height: 160                    (optional, px)
 *   language: auto                       (optional, s. o.)
 *   agent / translate_auto               (optional, wie bei wiki-card; wirkt aufs Modal)
 *   show_care: false                   (NEU in v6.3, Opt-in: Pflegehinweise
 *                                        unter dem Bild anzeigen – Cache-
 *                                        Übersetzung sofort, sonst Original)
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
 *   show_copy_button: true               # NEU in v6.2: 📋 Kopieren-Button in
 *                                        Detailansicht + Modal (Plaintext-Block).
 *                                        Default: an
 *
 *   # Pflanzenkarte (species = PFLICHT, exakt wie in den Suche-Ergebnissen)
 *   type: custom:openplantbook-plant-card
 *   species: diphylleia grayi
 *   title: Meine Diphylleia              # wird als Anzeigename-Default übernommen
 *                                        # (im Random-Modus NICHT – der Titel
 *                                        # gehört dann nicht zur gerollten Pflanze)
 *   image_height: 160
 *   language: auto
 *   agent: conversation.gemma3fix
 *   translate_auto: true                 # Modal beim Öffnen automatisch übersetzen
 *
 *   # NEU in v6.2 – Random-Modus (alles Opt-in; Default = bisheriges Verhalten):
 *   plant_mode: fixed                    # fixed | daily | interval | every_load
 *   interval_hours: 24                   # nur bei plant_mode: interval (Default 24)
 *   min_roll_minutes: 10                 # nur bei every_load: Mindestabstand
 *                                        # zweier Rolls (Default 10)
 *   auto_translate: false                # nach jedem Roll Translation der UI-
 *                                        # Sprache auslösen – ACHTUNG: verbraucht
 *                                        # LLM-Tokens (Default false)
 *   show_translate: true                 # 🤖 Übersetzen-Button im Info-Fenster
 *   show_lang_selector: true             # Sprach-Dropdown auf der Karte
 *   show_image_refresh: true             # ⟳-Knopf „Pflanzendaten aktualisieren"
 *   show_copy_button: true               # 📋 Kopieren-Button im Info-Fenster
 *   show_care: false                     # NEU in v6.3: Pflegehinweise unter
 *                                        dem Bild (Opt-in, Default aus)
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
 *     translations:{"<pid>|<lang>":{ts,map,partial?,missing?}},← Daten-Cache (cache_days;
 *                    partial:true + missing:[…] = Teilübersetzung, v6.2)
 *     names:{"<pid>|<lang>":{ts,names:[…]}},                  ← Daten-Cache (cache_days)
 *     favorites:{<pid>:{ts,name,image}},                      ← Nutzer-Daten (nie gelöscht)
 *     history:[{type:"query",value,ts},…],                    ← Nutzer-Daten (nie gelöscht)
 *     roll_history:[pid,…] }                                  ← v6.2: letzte ~20 gerollte
 *                    Pids (Random-Modus; frische werden bevorzugt) }
 * Separater Key "opb_plantcard_state": {<config-sig>:{ts,day?,species,mode}} –
 * Roll-Stand der plant-card PRO KARTEN-CONFIG (v6.2; zwei Karten überschreiben
 * sich nicht).
 * Migration beim Laden: alte `plants`-Einträge ({ts,name,image}) → library-Snapshots
 * mit partial:true (fehlende Details holt ⟳ Aktualisieren nach); alte History-Einträge
 * mit type "plant" werden verworfen, Suchbegriffe bleiben; v6.2: Teil-/Defekt-
 * Übersetzungen werden erkannt und mit partial/missing markiert (s. o.).
 */

const OPB_VERSION = "6.8.2"; // Diagnose-Marker (window.__openplantbookVersion)
const OPB_DOMAIN = "openplantbook";
const OPB_SEARCH = "openplantbook.search_result";
const OPB_CACHE_KEY = "opb_wiki_cache_v2";
const OPB_LANG_KEY = "opb_wiki_lang";          // persistierte Laufzeit-Sprachwahl
const OPB_LANGS = ["auto", "ru", "de", "zh", "en", "fr", "es", "pt"];
const OPB_HISTORY_LIMIT = 200;                  // visuelle Obergrenze bei history_max 0/-1
const OPB_ALIAS_MIN_LEN = 3;                    // v6.3: API lehnt Aliasse < 3 Zeichen mit 400 ab
const OPB_FETCH_TIMEOUT_MS = 15000;             // v6.3: Watchdog für ausbleibende Plant-Entität

/* v6.5: RATE-LIMIT-COOLDOWN – OpenPlantbook drosselt kurzfristig (HTTP 429,
   Body „throttled“, Retry-After ~1 min; live verifiziert 12/2026: nach ~60 s
   wieder nutzbar). Ein Call-Sturm (Such-Debounce beim Tippen + Zufallsrolls
   + mehrere Geräte) sättigt den Throttle → Fehlerwelle. Der Guard sperrt
   nach einem Rate-Fehler alle API-Calls für die Cooldown-Dauer; die Suche
   stößt nach Ablauf automatisch erneut an. */
const OPB_RL_COOLDOWN_MS = 90000;
let opbRLUntil = 0;
function opbRLActive() { return Date.now() < opbRLUntil; }
function opbRLIsRateErr(err) {
  const m = String((err && (err.message !== undefined ? err.message : err)) || err || "").toLowerCase();
  return m.indexOf("rate limit") >= 0 || m.indexOf("429") >= 0
    || m.indexOf("throttl") >= 0 || m.indexOf("too many") >= 0;
}
/* Registriert einen Fehler: war es ein Rate-Limit → Cooldown scharf. */
function opbRLError(err) {
  if (!opbRLIsRateErr(err)) return false;
  opbRLUntil = Date.now() + OPB_RL_COOLDOWN_MS;
  return true;
}

/* v6.5: Icons als Inline-SVG (Material Design Icons, Apache 2.0 – die HA
   nutzt dieselbe Ikonenfamilie): mdi:refresh (Reload-Kreis) und eine
   handgebaute Würfel-Fläche (mdi:dice-d6-Nachbau) für den Zufalls-Button.
   Blau = #2196f3 (Material Blue, auch im Dark-Theme gut lesbar). */
const OPB_BLUE = "#2196f3";
const OPB_SVG_REFRESH = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">'
  + '<path fill="' + OPB_BLUE + '" d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8'
  + 's3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6'
  + 's2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/></svg>';
const OPB_SVG_DICE = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">'
  + '<rect x="3.5" y="3.5" width="17" height="17" rx="3.5" fill="none" stroke="' + OPB_BLUE + '" stroke-width="2"/>'
  + '<circle cx="8" cy="8" r="1.7" fill="' + OPB_BLUE + '"/><circle cx="16" cy="8" r="1.7" fill="' + OPB_BLUE + '"/>'
  + '<circle cx="8" cy="12" r="1.7" fill="' + OPB_BLUE + '"/><circle cx="16" cy="12" r="1.7" fill="' + OPB_BLUE + '"/>'
  + '<circle cx="8" cy="16" r="1.7" fill="' + OPB_BLUE + '"/><circle cx="16" cy="16" r="1.7" fill="' + OPB_BLUE + '"/>'
  + '</svg>';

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

/* ═══ v6.4: Care-Text-Injector (für Olen's Flower-Cards) ═══════════════
 * Lädt openplantbook-care-injector.js aus DEMSELBEN Ordner (gleiches
 * HACS-Repo) und installiert ihn auf das hass-Objekt: Übersetzt die
 * care_*-Attribute von Pflanzen-Entitäten beim LESEN, sodass Olen's
 * flower-card / flower-care-card / flower-care-agenda übersetzte
 * Pflegehinweise zeigen – ohne Fork. OPT-IN (v6.8.1, Default AUS): Nur
 * mit `inject_translations: true` wird geladen/installiert (vorher:
 * Default an, Opt-out). Schlägt das Laden fehl (z. B. altes Repo ohne
 * Injector-Datei), läuft die Wiki-Karte normal weiter + Konsolen-Warnung. */
const OPB_INJECT_SRC = (function () {
  try {
    if (typeof document !== "undefined" && document.currentScript
        && document.currentScript.src) return document.currentScript.src;
  } catch (e) { /* currentScript nur beim klassischen Laden gesetzt */ }
  try {
    const s = document.querySelector('script[src*="openplantbook-wiki-card"]');
    if (s && s.src) return s.src;
  } catch (e) { /* egal */ }
  return "";
})();
const opbInjectState = { loading: false, failed: false, enabled: false, wikiInstalled: false, enabledCards: new Set() };

function opbInjectOpts(cfg) {
  return {
    language: (cfg && cfg.language) || "auto",
    agent: (cfg && cfg.agent) || "",
    ai: !!(cfg && cfg.translate_auto),
  };
}

/* Bei JEDEM hass-Setz-Aufruf (günstig – setOptions ist ein No-op ohne
   echte Änderung): Injector einmalig laden + installieren und Optionen
   (Sprache/Agent/KI) nachziehen. Die Sprach-Auflösung inkl. Laufzeit-
   Dropdown-Wahl macht der Injector selbst (gemeinsames localStorage
   opb_wiki_lang) – der Sprachwechsel wirkt damit ohne Neuladen. */
function opbInjectMaybe(card, hass) {
  const cfg = (card && card._config) || {};
  // v6.8.1: OPT-IN, Default AUS – nur explizites `true` aktiviert den
  // Injector. Ohne `true` wird nichts geladen/installiert (kein
  // hass.states-Proxy, kein Storage-Patch). Deinstalliert wird erst,
  // wenn KEINE Wiki-Karte mehr aktiviert ist (enabledCards) – eine
  // zweite Karte ohne Opt-in darf die Installation einer Karte mit
  // `true` nicht wieder rückgängig machen.
  if (card) {
    if (cfg.inject_translations === true) opbInjectState.enabledCards.add(card);
    else opbInjectState.enabledCards.delete(card);
  }
  opbInjectState.enabled = opbInjectState.enabledCards.size > 0;
  if (!opbInjectState.enabled) {
    if (opbInjectState.wikiInstalled) {
      opbInjectState.wikiInstalled = false;
      try {
        const injOff = window.__openplantbookCareInjector;
        if (injOff && typeof injOff.uninstall === "function") injOff.uninstall();
      } catch (e) { /* Deinstallation ist Komfort – der nächste hass-Update versucht es erneut */ }
    }
    return;
  }
  if (!card || cfg.inject_translations !== true) return; // andere Karte aktiviert, diese nicht
  const inj = window.__openplantbookCareInjector;
  if (inj) {
    // v6.7.1: Bei JEDEM hass-Update nachprüfen – (re-)installieren, falls der
    // Proxy fehlt/verdrängt wurde (bisher: EIN Versuch beim Script-Load;
    // schlug der fehl – oder tauchte das hass-Objekt aus –, blieb der
    // Injector für die ganze Session inaktiv und die Flower-Cards blieben
    // englisch, obwohl der 🔌-Knopf intern "Erfolg" meldete).
    try {
      const opts = opbInjectOpts(cfg);
      let r = null;
      if (typeof inj.ensureInstalled === "function") {
        r = inj.ensureInstalled(hass, opts);
      } else {
        inj.setOptions(opts);
        if (typeof inj.install === "function") r = { ok: inj.install(hass, opts) };
      }
      if (r && r.ok === false) {
        console.debug("[openplantbook] Care-Inject (Re-)Installation fehlgeschlagen ("
          + (r.reason || "?") + ") – Flower-Cards bleiben im Originalton.");
      } else if (r && r.ok !== false) {
        opbInjectState.wikiInstalled = true; // v6.8.1: Deaktivierung muss wieder deinstallieren koennen
      }
    } catch (e) { /* Injector läuft; Option-Update ist nur Komfort */ }
    return;
  }
  if (opbInjectState.loading || opbInjectState.failed || !OPB_INJECT_SRC) return;
  let url;
  try {
    url = new URL("openplantbook-care-injector.js", OPB_INJECT_SRC).href;
    if (url.indexOf("?") < 0) url += "?v=" + OPB_VERSION;
  } catch (e) { opbInjectState.failed = true; return; }
  opbInjectState.loading = true;
  const s = document.createElement("script");
  s.src = url;
  s.async = true;
  s.onload = function () {
    opbInjectState.loading = false;
    // v6.8.1: Zwischen Load-Start und onload deaktiviert? Dann nicht installieren.
    if (!opbInjectState.enabled) return;
    try {
      const i2 = window.__openplantbookCareInjector;
      if (i2) {
        if (typeof i2.ensureInstalled === "function") i2.ensureInstalled(hass, opbInjectOpts(cfg));
        else i2.install(hass, opbInjectOpts(cfg));
        opbInjectState.wikiInstalled = true;
      }
    } catch (e) {
      console.warn("[openplantbook] Care-Inject-Installation fehlgeschlagen:", e);
    }
  };
  s.onerror = function () {
    opbInjectState.loading = false;
    opbInjectState.failed = true;
    console.warn("[openplantbook] Care-Inject-Datei nicht gefunden (" + url
      + ") – inject_translations bleibt inaktiv, die Wiki-Karte arbeitet normal"
      + " weiter. Beide Dateien gehören zum selben HACS-Repo; Repo aktualisieren"
      + " + Hardrefresh (Strg+Shift+R), falls es schon auf v6.4 steht.");
  };
  try { document.head.appendChild(s); }
  catch (e) { opbInjectState.loading = false; opbInjectState.failed = true; }
}

/* ═══ v6.7: 🔌 Inject (gemeinsame Logik für Detailansicht + Modal) ═══════
 * Übersetzt die Care-Texte von pid|lang (Cache zuerst, sonst KI) und
 * schreibt sie in den GEMEINSAMEN Cache – der Care-Injector
 * (openplantbook-care-injector.js) holt sie über seinen setItem-Hook ab
 * und übersetzt damit die care_*-Attribute der Pflanzen-Entitäten
 * (plant.*) in Olen's Flower-Cards. Feedback: welche Entitäten von der
 * Art getroffen werden (z. B. plant.geldbaum_mama → "crassula ovata"). */
const OPB_TR_TIMEOUT_MS = 120000;   // v6.7: Watchdog für LLM-Aufrufe (2 min)
const OPB_INJECT_MSG_MS = 15000;    // v6.7: Inject-Feedback automatisch ausblenden

function opbWithTimeout(p, ms, why) {
  if (!(ms > 0)) return p;
  let timer = null;
  return Promise.race([
    p,
    new Promise(function (_, reject) {
      timer = setTimeout(function () {
        const e = new Error("Zeitüberschreitung (" + (why || "LLM") + ")");
        e.code = "timeout";
        reject(e);
      }, ms);
    }),
  ]).finally(function () { if (timer) clearTimeout(timer); });
}

/* Pflanzen-Entitäten (Injector-Domains, Default: [plant]) treffen auf
   `pid`: Care-Attribute vorhanden UND species_original/species/
   display_pid/pid passt (case-insensitive) – wie plant.geldbaum_mama
   (species_original = "crassula ovata"). */
function opbInjectFindEntities(hass, pid) {
  const out = [];
  if (!hass || !hass.states) return out;
  let domains = ["plant"];
  try {
    const inj = window.__openplantbookCareInjector;
    const s = inj && typeof inj.stats === "function" ? inj.stats() : null;
    if (s && Array.isArray(s.domains) && s.domains.length) domains = s.domains;
  } catch (e) { /* Default-Domains */ }
  /* v6.7: Normalisierung – Bindestrich/Unterstrich/Leerzeichen gleichwertig
     und case-insensitiv (die plant-Integration liefert mal "crassula ovata",
     mal "Crassula ovata", teils auch mit Bindestrich). */
  const norm = function (s) {
    return String(s || "").trim().toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ");
  };
  const want = norm(pid);
  if (!want) return out;
  Object.keys(hass.states).forEach(function (eid) {
    if (domains.indexOf(eid.split(".")[0]) < 0) return;
    const a = (hass.states[eid] && hass.states[eid].attributes) || {};
    const hasCare = OPB_CARE_FIELDS.some(function (k) {
      return typeof a["care_" + k] === "string" && a["care_" + k].trim();
    });
    if (!hasCare) return;
    const cands = [a.species_original, a.species, a.display_pid, a.pid];
    for (let i = 0; i < cands.length; i++) {
      if (typeof cands[i] === "string" && norm(cands[i]) === want) { out.push(eid); return; }
    }
  });
  return out;
}

/* Kern-Flow des 🔌-Knopfs: 1) Übersetzung sicherstellen (kompletter
   Cache-Treffer → sofort; Teil-Cache → fehlende Felder nachfordern; sonst
   KI-Zweistufung mit Watchdog), 2) Injector anstoßen. Wirft bei Fehler –
   e.code: "no-injector" | "timeout" | "translate". */
async function opbInjectCare(hass, pid, lang, opts) {
  opts = opts || {};
  const inj = window.__openplantbookCareInjector;
  if (!inj) {
    const e0 = new Error("Care-Injector nicht geladen");
    e0.code = "no-injector";
    throw e0;
  }
  const entities = opbInjectFindEntities(hass, pid);
  const key = pid + "|" + lang;
  const cache = opbCacheLoad();
  const hit = (cache.translations || {})[key];
  const fresh = !!(hit && opbCacheFresh(hit,
    opts.cacheDays === undefined ? 30 : opts.cacheDays));
  let src = "ki";
  let r = null;
  if (fresh && !hit.partial) {
    src = "cache";
    r = { map: hit.map || {} };
  } else if (fresh && hit.partial) {
    r = await opbWithTimeout(
      opbCompleteTranslation(hass, pid, lang, { agent: opts.agent }),
      OPB_TR_TIMEOUT_MS, "inject");
    src = "cache+ki";
  } else {
    r = await opbWithTimeout(
      opbTranslateCareTolerant(hass, pid, lang, { agent: opts.agent }),
      OPB_TR_TIMEOUT_MS, "inject");
    opbStoreTranslation(pid, lang, r, Object.keys(opbCareSourceTexts(hass, pid)));
  }
  if (!r || !r.map || !Object.keys(r.map).length) {
    const e1 = new Error("Übersetzung lieferte keine Care-Felder");
    e1.code = "translate";
    throw e1;
  }
  // Injector sofort anstoßen (setItem-Hook greift i. d. R. schon beim
  // Cache-Write; refreshNow ist die explizite Absicherung + Event für
  // Fremd-Abnehmer der status-chip-Karte).
  try {
    if (typeof inj.refreshNow === "function") inj.refreshNow();
  } catch (e) { /* Polling fängt auf */ }
  try {
    window.dispatchEvent(new CustomEvent("opb-care-translated", { detail: {} }));
  } catch (e) { /* egal */ }
  return { ok: true, lang: lang, src: src, entities: entities, map: r.map };
}

/* Feedback-Text aus dem Inject-Ergebnis (i18n). */
function opbInjectDoneText(t, res) {
  if (!res.entities || !res.entities.length) return t.injectSavedNoEnt;
  return t.injectDone(String(res.lang || "").toUpperCase(),
    res.entities.join(", "), res.src === "cache");
}

/* Fehler-Text aus dem geworfenen Fehler (i18n). */
function opbInjectFailText(t, e) {
  if (e && e.code === "no-injector") return t.injectNoInjector;
  if (e && e.code === "timeout") return t.trTimeout;
  return t.injectFail;
}

/* v6.7.1: Lese-Pfad-VERIFIZIERUNG nach dem Inject: Liefert hass.states die
   Pflanz-Entität wirklich als übersetzten Klon (Proxy aktiv)? Genau so
   kommen Olen's Flower-Cards an ihre Care-Texte (stateObj.attributes.care_*).
   Rückgabe: {installed, proxyActive, pathOk, entities, detail} – reine
   Diagnose, ändert nichts. */
function opbInjectVerifyPath(hass, res) {
  const out = { installed: false, proxyActive: false, pathOk: false, entities: 0, detail: "" };
  try {
    const inj = window.__openplantbookCareInjector;
    const st = inj && typeof inj.stats === "function" ? inj.stats() : null;
    if (st) {
      out.installed = !!st.installed;
      out.proxyActive = !!st.proxyActive;
      if (st.installError) out.detail = "installError: " + st.installError;
    }
    out.entities = res && res.entities ? res.entities.length : 0;
    const eid = res && res.entities && res.entities[0];
    if (eid && res.map) {
      const f = Object.keys(res.map)[0];
      const state = hass && hass.states ? hass.states[eid] : null;
      const actual = state && state.attributes ? state.attributes["care_" + f] : null;
      out.pathOk = !!(actual && res.map[f]
        && String(actual).trim() === String(res.map[f]).trim());
    }
  } catch (e) { out.detail = String((e && e.message) || e); }
  return out;
}

/* ═══ v6.8: Server-Cache-Sync (optionale Integration `opb_cache`) ═══════
 * localStorage bleibt der schnelle OFFLINE-SPIEGEL; die `opb_cache`-
 * Integration (mini, WS-API, .storage/opb_cache.json) macht den Cache
 * SERVERSEITIG persistent + geräteübergreifend. Ohne Integration: alles
 * bleibt exakt wie bisher (mode "off", keine Fehler).
 *
 * Datenfluss:
 *   set hass → opbSyncMaybe → Ping opb_cache/ping
 *     ✓ → mode "active": Pull (get_namespace) → Merge in localStorage
 *         (pro Eintrag: neuerer `ts` gewinnt; Verlauf = Union) → Re-Render
 *         → Push aller lokalen Object-Sektionen (merge_namespace, 1,5 s
 *         entprellt) + history/roll_history per set_section.
 *     ✗ → mode "off": Retry-Ping alle 60 s (HA ggf. neu gestartet).
 *   Jede opbCacheSave + fremde Writes (Injector via setItem-Hook)
 *   → entprellter Push. visibilitychange→hidden: sofortiger Flush-Push.
 *   Periodischer Pull alle 90 s hält mehrere Geräte konsistent.
 * Diagnose: window.__opbCacheSync (stats/pullNow/pushNow). */
const OPB_SYNC_NS = "opb_wiki";
/* Sektionen mit {key: {ts,…}}-Struktur → serverseitiger Eintrags-Merge */
const OPB_SYNC_SECTIONS = ["library", "library_removed", "favorites",
  "translations", "names", "searches"];
const opbSync = {
  mode: "off",            // "off" (Integration fehlt) | "active"
  hassRef: null,          // aktuelles hass-Objekt (für Push-Timer)
  cards: [],              // registrierte Karten (für Re-Render nach Pull)
  installed: false,       // Initialisierung erfolgreich
  initRunning: false,
  lastFail: 0,            // Cooldown gegen Ping-Spam ohne Integration
  retryTimer: null,
  pullTimer: null,
  pushTimer: null,
  suppressPush: false,    // während Pull-Merge: kein Push-Echo
  setItemPatched: false,
  lastPull: 0, lastPush: 0, pushes: 0, pulls: 0, errors: 0,
  lastError: "",
};

function opbSyncWs(hass, type, extra) {
  return hass.connection.sendMessagePromise(
    Object.assign({ type: type }, extra || {}));
}

/* Zeitstempel eines Cache-Eintrags ({ts} Objekt oder rohe Zahl –
   library_removed-Tombstones sind Zahlen). */
function opbSyncTs(v) {
  if (v && typeof v === "object" && typeof v.ts === "number") return v.ts;
  if (typeof v === "number") return v;
  return -1;
}

/* Objekt-Sektion mergen: incoming ist neuer/nicht da → übernehmen. */
function opbSyncMergeObj(target, incoming) {
  let changed = false;
  if (!incoming || typeof incoming !== "object") return false;
  Object.keys(incoming).forEach((k) => {
    const inc = incoming[k];
    const cur = target[k];
    if (cur === undefined || opbSyncTs(inc) >= opbSyncTs(cur)) {
      target[k] = inc;
      changed = true;
    }
  });
  return changed;
}

/* Verlauf (Array {value, ts}) als UNION mergen – neuerer ts pro Wert. */
function opbSyncMergeHistory(localHist, incomingHist) {
  const byVal = {};
  const push = (h) => {
    if (!h || typeof h !== "object" || !h.value) return;
    const k = String(h.value).toLowerCase();
    const cur = byVal[k];
    if (!cur || (h.ts || 0) >= (cur.ts || 0)) byVal[k] = h;
  };
  (Array.isArray(localHist) ? localHist : []).forEach(push);
  (Array.isArray(incomingHist) ? incomingHist : []).forEach(push);
  const merged = Object.keys(byVal).map((k) => byVal[k])
    .sort((a, b) => (b.ts || 0) - (a.ts || 0))
    .slice(0, OPB_HISTORY_LIMIT);
  const before = JSON.stringify(Array.isArray(localHist) ? localHist : []);
  const after = JSON.stringify(merged);
  return { history: merged, changed: before !== after };
}

/* Pull: Server-Sektionen in den lokalen Cache mergen (kein Push-Echo). */
async function opbSyncPull(hass) {
  const res = await opbSyncWs(hass, "opb_cache/get_namespace", { namespace: OPB_SYNC_NS });
  const sections = (res && res.sections) || {};
  const cache = opbCacheLoad();
  let changed = false;
  OPB_SYNC_SECTIONS.forEach((sec) => {
    if (sections[sec] && typeof sections[sec] === "object") {
      if (!cache[sec] || typeof cache[sec] !== "object") cache[sec] = {};
      if (opbSyncMergeObj(cache[sec], sections[sec])) changed = true;
    }
  });
  if (sections.history !== undefined) {
    const h = opbSyncMergeHistory(cache.history, sections.history);
    cache.history = h.history;
    if (h.changed) changed = true;
  }
  if (Array.isArray(sections.roll_history) && sections.roll_history.length
      && (!Array.isArray(cache.roll_history) || !cache.roll_history.length)) {
    cache.roll_history = sections.roll_history.slice(0, 20);
    changed = true;
  }
  if (changed) {
    opbSync.suppressPush = true;
    try { opbCacheSave(cache); } finally { opbSync.suppressPush = false; }
  }
  opbSync.lastPull = Date.now();
  opbSync.pulls++;
  return changed;
}

/* Push: alle Object-Sektionen (Eintrags-Merge serverseitig) + history/roll. */
async function opbSyncPush(hass) {
  const cache = opbCacheLoad();
  const sections = {};
  OPB_SYNC_SECTIONS.forEach((sec) => {
    if (cache[sec] && typeof cache[sec] === "object" && !Array.isArray(cache[sec])) {
      sections[sec] = cache[sec];
    }
  });
  await opbSyncWs(hass, "opb_cache/merge_namespace", { namespace: OPB_SYNC_NS, sections: sections });
  await opbSyncWs(hass, "opb_cache/set_section", { namespace: OPB_SYNC_NS, section: "history", value: cache.history || [] });
  if (Array.isArray(cache.roll_history)) {
    await opbSyncWs(hass, "opb_cache/set_section", { namespace: OPB_SYNC_NS, section: "roll_history", value: cache.roll_history.slice(0, 20) });
  }
  opbSync.lastPush = Date.now();
  opbSync.pushes++;
}

function opbSyncSchedulePush() {
  if (opbSync.mode !== "active" || !opbSync.hassRef) return;
  if (opbSync.suppressPush) return;
  if (opbSync.pushTimer) clearTimeout(opbSync.pushTimer);
  opbSync.pushTimer = setTimeout(() => {
    opbSync.pushTimer = null;
    opbSyncPush(opbSync.hassRef).catch((e) => {
      opbSync.errors++;
      opbSync.lastError = String((e && e.message) || e);
      console.debug("[openplantbook] Server-Cache-Push fehlgeschlagen:", e);
    });
  }, 1500);
}

/* Sofort-Flush (Tab wird verborgen/Geschlossen – Firefox räumt localStorage
   beim Schließen auf; der Server muss die Daten deshalb schon haben). */
function opbSyncFlushNow() {
  if (opbSync.mode !== "active" || !opbSync.hassRef) return;
  if (opbSync.pushTimer) { clearTimeout(opbSync.pushTimer); opbSync.pushTimer = null; }
  opbSyncPush(opbSync.hassRef).catch(() => { opbSync.errors++; });
}

function opbSyncRenderCards() {
  opbSync.cards.forEach((c) => {
    try { if (c && typeof c._render === "function") c._render(); } catch (e) { /* egal */ }
  });
}

/* Initialisierung + Ping-Test. Bei Erfolg: Pull, Timers, Hook, sofort-Push
   (Migration: lokaler Bestand landet auf dem Server). */
async function opbSyncInit(hass) {
  opbSync.hassRef = hass;
  let ping = null;
  try { ping = await opbSyncWs(hass, "opb_cache/ping"); } catch (e) { ping = null; }
  if (!ping || ping.ok !== true) {
    opbSync.lastFail = Date.now();
    if (opbSync.mode === "active") { opbSync.mode = "off"; }
    if (!opbSync.retryTimer) {
      opbSync.retryTimer = setInterval(() => {
        opbSyncInit(opbSync.hassRef).catch(() => {});
      }, 60000);
    }
    return false;
  }
  if (opbSync.retryTimer) { clearInterval(opbSync.retryTimer); opbSync.retryTimer = null; }
  const first = opbSync.mode !== "active";
  opbSync.mode = "active";
  opbSync.installed = true;
  if (first) {
    console.info("[openplantbook] Server-Cache aktiv (opb_cache) – Übersetzungen, Bibliothek, Favoriten & Suchcache werden geräteübergreifend geteilt.");
    var visFlush = function () {
      if (document.visibilityState === "hidden") opbSyncFlushNow();
    };
    document.addEventListener("visibilitychange", visFlush); // Standard-Pfad
    window.addEventListener("pagehide", visFlush);           // Firefox/Safari-Randfall
    if (!opbSync.setItemPatched && typeof Storage !== "undefined" && Storage.prototype) {
      const origSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k) {
        const r = origSet.apply(this, arguments);
        if (k === OPB_CACHE_KEY) opbSyncSchedulePush();
        return r;
      };
      opbSync.setItemPatched = true;
    }
    if (!opbSync.pullTimer) {
      opbSync.pullTimer = setInterval(() => {
        if (opbSync.mode !== "active" || !opbSync.hassRef) return;
        opbSyncPull(opbSync.hassRef).then((changed) => {
          if (changed) opbSyncRenderCards();
        }).catch((e) => { opbSync.errors++; opbSync.lastError = String((e && e.message) || e); });
      }, 90000);
    }
  }
  let changed = false;
  try { changed = await opbSyncPull(hass); } catch (e) {
    opbSync.errors++; opbSync.lastError = String((e && e.message) || e);
  }
  if (changed) opbSyncRenderCards();
  try { await opbSyncPush(hass); } catch (e) {
    opbSync.errors++; opbSync.lastError = String((e && e.message) || e);
  }
  return true;
}

/* Bei JEDEM set hass aufrufen (billig): hass-Referenz aktuell halten,
   Karten für Re-Renders registrieren, Init once + Retry-Cooldown. */
function opbSyncMaybe(card, hass) {
  if (!hass || !hass.connection
      || typeof hass.connection.sendMessagePromise !== "function") return;
  opbSync.hassRef = hass;
  if (card && opbSync.cards.indexOf(card) < 0) {
    if (opbSync.cards.length > 8) opbSync.cards.length = 0; // Deckel
    opbSync.cards.push(card);
  }
  if (opbSync.installed || opbSync.initRunning) return;
  if (opbSync.mode === "off" && Date.now() - opbSync.lastFail < 60000) return; // Cooldown
  opbSync.initRunning = true;
  opbSyncInit(hass).catch(() => {}).then(() => { opbSync.initRunning = false; });
}

window.__opbCacheSync = {
  stats: function () {
    return { mode: opbSync.mode, pulls: opbSync.pulls, pushes: opbSync.pushes,
      errors: opbSync.errors, lastError: opbSync.lastError,
      lastPull: opbSync.lastPull, lastPush: opbSync.lastPush, ns: OPB_SYNC_NS };
  },
  pullNow: function () { return opbSync.mode === "active" && opbSync.hassRef
    ? opbSyncPull(opbSync.hassRef).then((c) => { if (c) opbSyncRenderCards(); return c; }) : false; },
  pushNow: function () { return opbSync.mode === "active" && opbSync.hassRef
    ? opbSyncPush(opbSync.hassRef) : false; },
  _test: { mergeObj: opbSyncMergeObj, mergeHistory: opbSyncMergeHistory, ts: opbSyncTs,
    state: opbSync, init: opbSyncInit, pull: opbSyncPull, push: opbSyncPush, schedulePush: opbSyncSchedulePush },
}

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

/* v6.3 (B3): get-Service-Aufruf mit Fehler-Abfang. Die Integration wirft bei
   Rate-Limit/Auth/Race (Z.543 KeyError) – eine unbehandelte Reject-Promise
   ergibt den HA-Toast + Endlos-Zustand. `onError(err)` ist optional (Karten
   mit eigener Fehler-UI).
   v6.8.2 (HACS-Review, frenck): _render() + opbDetailHtml() rufen opbFetch
   bei JEDEM hass-Update auf – ohne Guard wurde openplantbook.get bei
   fehlender Entität (Rate-Limit / unbekannte Pflanze) endlos neu
   angeworfen. Jetzt: (1) Rate-Limit-Cooldown (opbRLActive) wird
   respektiert, (2) Fehler werden via opbRLError registriert (schärft den
   Cooldown), (3) ein Versuch pro Pflanze: in-flight + 30-s-Abstand, statt
   eines Calls pro hass-Tick. */
const OPB_FETCH_RETRY_MS = 30000; // v6.8.2: Mindestabstand zwischen zwei opbFetch-Versuchen pro Pflanze
const opbFetchPending = new Set(); // species mit laufendem get-Aufruf
const opbFetchLast = {}; // species -> Zeitstempel des letzten Versuchs
function opbFetch(hass, species, onError) {
  const ent = opbEntityId(species);
  if (hass.states[ent]) return;
  if (opbRLActive()) return; // Rate-Limit-Cooldown: kein Call-Sturm
  if (opbFetchPending.has(species)) return;
  if (Date.now() - (opbFetchLast[species] || 0) < OPB_FETCH_RETRY_MS) return;
  opbFetchLast[species] = Date.now();
  opbFetchPending.add(species);
  let p;
  try {
    p = hass.callService(OPB_DOMAIN, "get", { species, include: "care" });
  } catch (e) {
    opbFetchPending.delete(species);
    console.info("[openplantbook] openplantbook.get nicht aufrufbar ("
      + species + "):", e && e.message);
    opbRLError(e);
    if (onError) onError(e);
    return;
  }
  if (p && typeof p.then === "function") {
    p.then(() => { opbFetchPending.delete(species); }, (err) => {
      opbFetchPending.delete(species);
      console.info("[openplantbook] openplantbook.get fehlgeschlagen ("
        + species + "):", err && (err.message || err));
      opbRLError(err);
      if (onError) onError(err);
    });
  } else {
    opbFetchPending.delete(species);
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
    placeholder: "Pflanze suchen… (z. B. Diphylleia)",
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
    libraryEmpty: "Die Bibliothek ist noch leer. Sobald du eine Pflanze öffnest (Suchergebnis, Detailansicht oder Pflanzkarte), legt sie sich hier als kompletter Datensatz ab – 🌱 samt Pflegehinweisen und Messwerten. Bereits auf dem Server vorhandene Pflanzen (OpenPlantbook-Entitäten) werden automatisch übernommen. 🪴",
    rename: "Umbenennen",
    renameHint: "Klick auf den Namen zum Umbenennen (Enter = speichern, Esc = verwerfen)",
    update: "Aktualisieren",
    updated: "Aktualisiert",
    updateAll: "Alle aktualisieren",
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
    // ── NEU in v6.2 ──
    copy: "📋 Kopieren",
    copied: "✓ Kopiert",
    copyFail: "⚠ Kopieren fehlgeschlagen",
    translatePartial: (f) => "Übersetzung unvollständig (fehlt: " + f.join(", ") + ")",
    langPriority: "Priorität: Dropdown-Wahl > language (Config/YAML) > Auto = Systemsprache (Browser/OS → HA-Oberfläche → en)",
    picking: "🎲 Zufallspflanze wird gewählt…",
    plantRefresh: "Pflanzendaten aktualisieren",
    rateLimited: "⏳ API-Pause (Rate-Limit) – automatischer neuer Versuch in Kürze…",
    randomPlant: "Neue Zufallspflanze würfeln",
    exportLib: "Export",
    importLib: "Import",
    importDone: (n) => "✓ " + n + " Einträge importiert",
    importFail: "⚠ Import fehlgeschlagen – keine gültige Export-Datei",
    optimal: "Optimale Bedingungen",
    fetched: "abgerufen",
    langWord: "Sprache",
    imgWord: "Bild",
    source: "Quelle",
    // ── NEU in v6.3 ──
    shortQuery: "Suche braucht mindestens 3 Zeichen (API-Grenze) – lokale Treffer werden angezeigt.",
    searchFail: "Suche fehlgeschlagen",
    retry: "Erneut versuchen",
    loadFail: "Pflanzendaten konnten nicht geladen werden",
    loadFailHint: "Der Name muss exakt wie in den Suchergebnissen sein (z. B. „fuchsia triphylla“).",
    notTranslated: "(noch nicht übersetzt – Originaldaten)",
    rollFail: "Zufallspflanze konnte nicht geladen werden",
    // ── NEU in v6.7 (Inject + Cache-Badge + Watchdog) ──
    inject: "🔌 Injecten",
    injectTitle: "Pflegehinweise in der gewählten Sprache übersetzen (Cache zuerst, sonst KI) und in die Flower-Cards injizieren",
    injectBusy: "🔌 Injecte…",
    injectDone: (l, ents, viaCache) => "✓ " + l + (viaCache ? " · Cache" : " · KI") + " → " + ents,
    injectSavedNoEnt: "✓ Übersetzung gespeichert – keine Flower-Card-Entität dieser Art gefunden.",
    injectFail: "⚠ Inject fehlgeschlagen – Originaltext bleibt sichtbar.",
    injectPathOk: "🌼 Flower-Card-Pfad ✓ aktiv",
    injectPathBad: "⚠ Flower-Card-Pfad ✗ inaktiv – Injector/Proxy blockiert (Details: Konsole F12).",
    injectNoInjector: "⚠ Care-Inject nicht installiert – openplantbook-care-injector.js fehlt (inject_translations: true? Hardrefresh?)",
    trTimeout: "⚠ Zeitüberschreitung – der Übersetzungs-Agent hat nicht geantwortet.",
    cacheBadge: (l) => "✓ aus dem Cache (" + l + ")",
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
    libraryEmpty: "Библиотека пуста. Как только вы откроете растение (результат поиска, детали или карточка растения), оно сохранится здесь целиком – 🌱 вместе с уходом и показателями. Растения, уже присутствующие на сервере (сущности OpenPlantbook), переносятся автоматически. 🪴",
    rename: "Переименовать",
    renameHint: "Нажмите на название, чтобы переименовать (Enter = сохранить, Esc = отмена)",
    update: "Обновить",
    updated: "Обновлено",
    updateAll: "Обновить все",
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
    // ── НОВОЕ в v6.2 ──
    copy: "📋 Копировать",
    copied: "✓ Скопировано",
    copyFail: "⚠ Не удалось скопировать",
    translatePartial: (f) => "Перевод неполный (не хватает: " + f.join(", ") + ")",
    langPriority: "Приоритет: выбор в меню > language (конфиг/YAML) > Auto = язык системы (браузер/ОС → интерфейс HA → en)",
    picking: "🎲 Выбираем случайное растение…",
    plantRefresh: "Обновить данные растения",
    rateLimited: "⏳ Пауза API (лимит запросов) – автоматический повтор скоро…",
    randomPlant: "Выбрать новое случайное растение",
    exportLib: "Экспорт",
    importLib: "Импорт",
    importDone: (n) => "✓ Импортировано записей: " + n,
    importFail: "⚠ Импорт не удался – неверный файл",
    optimal: "Оптимальные условия",
    fetched: "загружено",
    langWord: "Язык",
    imgWord: "Изображение",
    source: "Источник",
    // ── НОВОЕ в v6.3 ──
    shortQuery: "Поиск требует минимум 3 символа (ограничение API) – локальные совпадения показаны.",
    searchFail: "Поиск не выполнен",
    retry: "Повторить",
    loadFail: "Не удалось загрузить данные растения",
    loadFailHint: "Название должно точно совпадать с результатами поиска (например, «fuchsia triphylla»).",
    notTranslated: "(ещё не переведено – оригинальные данные)",
    rollFail: "Не удалось загрузить случайное растение",
    // ── NEU in v6.7 ──
    inject: "🔌 Инжект",
    injectTitle: "Перевести описания ухода на выбранный язык (сначала кэш, иначе ИИ) и внедрить в Flower-карты",
    injectBusy: "🔌 Инжект…",
    injectDone: (l, ents, viaCache) => "✓ " + l + (viaCache ? " · кэш" : " · ИИ") + " → " + ents,
    injectSavedNoEnt: "✓ Перевод сохранён – сущность Flower-карты этого вида не найдена.",
    injectFail: "⚠ Инжект не выполнен – оригинальный текст остаётся видимым.",
    injectPathOk: "🌼 Путь Flower-Card ✓ активен",
    injectPathBad: "⚠ Путь Flower-Card ✗ неактивен – Injector/Proxy блокирует (подробнее: консоль F12).",
    injectNoInjector: "⚠ Care-Inject не установлен – нет openplantbook-care-injector.js (inject_translations: true? жёсткое обновление?)",
    trTimeout: "⚠ Тайм-аут – агент перевода не ответил.",
    cacheBadge: (l) => "✓ из кэша (" + l + ")",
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
    libraryEmpty: "图书馆还是空的。打开任意植物（搜索结果、详情或植物卡片）后，它就会作为完整数据保存在这里 – 🌱 包括养护提示和测量值。服务器上已有的植物（OpenPlantbook 实体）会自动收录。🪴",
    rename: "重命名",
    renameHint: "点击名称可重命名（Enter = 保存，Esc = 取消）",
    update: "更新",
    updated: "已更新",
    updateAll: "全部更新",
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
    // ── v6.2 新增 ──
    copy: "📋 复制",
    copied: "✓ 已复制",
    copyFail: "⚠ 复制失败",
    translatePartial: (f) => "翻译不完整（缺少：" + f.join(", ") + "）",
    langPriority: "优先级：下拉菜单选择 > language（配置/YAML）> Auto = 系统语言（浏览器/操作系统 → HA 界面 → en）",
    picking: "🎲 正在选择随机植物…",
    plantRefresh: "刷新植物数据",
    rateLimited: "⏳ API 暂停（请求频率限制）——稍后自动重试…",
    randomPlant: "随机抽取新植物",
    exportLib: "导出",
    importLib: "导入",
    importDone: (n) => "✓ 已导入 " + n + " 条记录",
    importFail: "⚠ 导入失败——文件无效",
    optimal: "最佳条件",
    fetched: "获取于",
    langWord: "语言",
    imgWord: "图片",
    source: "来源",
    // ── v6.3 新增 ──
    shortQuery: "搜索至少需要 3 个字符（API 限制）——已显示本地匹配结果。",
    searchFail: "搜索失败",
    retry: "重试",
    loadFail: "无法加载植物数据",
    loadFailHint: "名称必须与搜索结果完全一致（例如 fuchsia triphylla）。",
    notTranslated: "（尚未翻译 – 显示原始数据）",
    rollFail: "无法加载随机植物",
    // ── NEU in v6.7 ──
    inject: "🔌 注入",
    injectTitle: "将护理说明翻译为所选语言（优先缓存，否则 AI）并注入到 Flower 卡片",
    injectBusy: "🔌 注入中…",
    injectDone: (l, ents, viaCache) => "✓ " + l + (viaCache ? " · 缓存" : " · AI") + " → " + ents,
    injectSavedNoEnt: "✓ 翻译已保存 – 未找到该物种的 Flower 卡片实体。",
    injectFail: "⚠ 注入失败 – 仍显示原文。",
    injectPathOk: "🌼 Flower 卡片路径 ✓ 活跃",
    injectPathBad: "⚠ Flower 卡片路径 ✗ 不活跃 – Injector/Proxy 受阻（详情：控制台 F12）。",
    injectNoInjector: "⚠ Care-Inject 未安装 – 缺少 openplantbook-care-injector.js（inject_translations: true？强制刷新？）",
    trTimeout: "⚠ 超时 – 翻译代理未响应。",
    cacheBadge: (l) => "✓ 来自缓存（" + l + "）",
  },
  en: {
    placeholder: "Search plant… (e.g. Diphylleia)",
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
    libraryEmpty: "The library is still empty. As soon as you open a plant (search result, detail view or plant card), it is saved here as a complete record – 🌱 including care tips and measurements. Plants already fetched on your server (OpenPlantbook entities) are picked up automatically. 🪴",
    rename: "Rename",
    renameHint: "Click the name to rename (Enter = save, Esc = discard)",
    update: "Update",
    updated: "Updated",
    updateAll: "Update all",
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
    // ── NEW in v6.2 ──
    copy: "📋 Copy",
    copied: "✓ Copied",
    copyFail: "⚠ Copy failed",
    translatePartial: (f) => "Translation incomplete (missing: " + f.join(", ") + ")",
    langPriority: "Priority: dropdown choice > language (config/YAML) > Auto = system language (browser/OS → HA UI → en)",
    picking: "🎲 Picking a random plant…",
    plantRefresh: "Refresh plant data",
    rateLimited: "⏳ API pause (rate limit) – automatic retry shortly…",
    randomPlant: "Roll a new random plant",
    exportLib: "Export",
    importLib: "Import",
    importDone: (n) => "✓ Imported " + n + " entries",
    importFail: "⚠ Import failed – not a valid export file",
    optimal: "Optimal conditions",
    fetched: "fetched",
    langWord: "Language",
    imgWord: "Image",
    source: "Source",
    // ── NEW in v6.3 ──
    shortQuery: "Search needs at least 3 characters (API limit) – showing local matches.",
    searchFail: "Search failed",
    retry: "Try again",
    loadFail: "Could not load plant data",
    loadFailHint: "The name must match the search results exactly (e.g. 'fuchsia triphylla').",
    notTranslated: "(not yet translated – original data)",
    rollFail: "Could not load the random plant",
    // ── NEW in v6.7 ──
    inject: "🔌 Inject",
    injectTitle: "Translate the care notes into the selected language (cache first, else AI) and inject them into the flower cards",
    injectBusy: "🔌 Injecting…",
    injectDone: (l, ents, viaCache) => "✓ " + l + (viaCache ? " · cache" : " · AI") + " → " + ents,
    injectSavedNoEnt: "✓ Translation saved – no flower-card entity of this species found.",
    injectFail: "⚠ Inject failed – original text remains visible.",
    injectPathOk: "🌼 Flower-Card path ✓ active",
    injectPathBad: "⚠ Flower-Card path ✗ inactive – injector/proxy blocked (details: console F12).",
    injectNoInjector: "⚠ Care-Inject not installed – openplantbook-care-injector.js missing (inject_translations: true? hard refresh?)",
    trTimeout: "⚠ Timeout – the translation agent did not respond.",
    cacheBadge: (l) => "✓ from cache (" + l + ")",
  },
  fr: {
    placeholder: "Rechercher une plante… (ex. Diphylleia)",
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
    libraryEmpty: "La bibliothèque est encore vide. Dès que vous ouvrez une plante (résultat de recherche, détail ou carte plante), elle est enregistrée ici comme fiche complète – 🌱 avec les soins et les mesures. Les plantes déjà présentes sur le serveur (entités OpenPlantbook) sont reprises automatiquement. 🪴",
    rename: "Renommer",
    renameHint: "Cliquez sur le nom pour renommer (Entrée = enregistrer, Échap = annuler)",
    update: "Mettre à jour",
    updated: "Mis à jour",
    updateAll: "Tout mettre à jour",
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
    // ── NOUVEAU en v6.2 ──
    copy: "📋 Copier",
    copied: "✓ Copié",
    copyFail: "⚠ Échec de la copie",
    translatePartial: (f) => "Traduction incomplète (manquant : " + f.join(", ") + ")",
    langPriority: "Priorité : choix du menu > language (config/YAML) > Auto = langue du système (navigateur/OS → interface HA → en)",
    picking: "🎲 Choix d'une plante au hasard…",
    plantRefresh: "Actualiser les données de la plante",
    rateLimited: "⏳ Pause API (limite de débit) – nouvel essai automatique dans un instant…",
    randomPlant: "Tirer une nouvelle plante au hasard",
    exportLib: "Export",
    importLib: "Import",
    importDone: (n) => "✓ " + n + " entrées importées",
    importFail: "⚠ Échec de l'import – fichier non valide",
    optimal: "Conditions optimales",
    fetched: "récupéré",
    langWord: "Langue",
    imgWord: "Image",
    source: "Source",
    // ── NOUVEAU en v6.3 ──
    shortQuery: "La recherche nécessite au moins 3 caractères (limite de l'API) – correspondances locales affichées.",
    searchFail: "Échec de la recherche",
    retry: "Réessayer",
    loadFail: "Impossible de charger les données de la plante",
    loadFailHint: "Le nom doit correspondre exactement aux résultats de recherche (p. ex. « fuchsia triphylla »).",
    notTranslated: "(non encore traduit – données d'origine)",
    rollFail: "Impossible de charger la plante aléatoire",
    // ── NOUVEAU v6.7 ──
    inject: "🔌 Injecter",
    injectTitle: "Traduire les conseils de soins dans la langue choisie (cache d'abord, sinon IA) et les injecter dans les Flower-Cards",
    injectBusy: "🔌 Injection…",
    injectDone: (l, ents, viaCache) => "✓ " + l + (viaCache ? " · cache" : " · IA") + " → " + ents,
    injectSavedNoEnt: "✓ Traduction enregistrée – aucune entité Flower-Card de cette espèce trouvée.",
    injectFail: "⚠ Échec de l'injection – le texte original reste visible.",
    injectPathOk: "🌼 Chemin Flower-Card ✓ actif",
    injectPathBad: "⚠ Chemin Flower-Card ✗ inactif – injector/proxy bloqué (détails : console F12).",
    injectNoInjector: "⚠ Care-Inject non installé – openplantbook-care-injector.js manquant (inject_translations : true ? rafraîchissement forcé ?)",
    trTimeout: "⚠ Délai dépassé – l'agent de traduction n'a pas répondu.",
    cacheBadge: (l) => "✓ du cache (" + l + ")",
  },
  es: {
    placeholder: "Buscar planta… (p. ej. Diphylleia)",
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
    libraryEmpty: "La biblioteca aún está vacía. En cuanto abras una planta (resultado de búsqueda, detalle o tarjeta), se guardará aquí como registro completo – 🌱 con cuidados y mediciones. Las plantas ya presentes en el servidor (entidades de OpenPlantbook) se incorporan automáticamente. 🪴",
    rename: "Renombrar",
    renameHint: "Haz clic en el nombre para renombrar (Enter = guardar, Esc = descartar)",
    update: "Actualizar",
    updated: "Actualizado",
    updateAll: "Actualizar todo",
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
    // ── NUEVO en v6.2 ──
    copy: "📋 Copiar",
    copied: "✓ Copiado",
    copyFail: "⚠ Error al copiar",
    translatePartial: (f) => "Traducción incompleta (falta: " + f.join(", ") + ")",
    langPriority: "Prioridad: elección del menú > language (config/YAML) > Auto = idioma del sistema (navegador/SO → interfaz HA → en)",
    picking: "🎲 Eligiendo una planta al azar…",
    plantRefresh: "Actualizar datos de la planta",
    rateLimited: "⏳ Pausa de la API (límite de solicitudes) – nuevo intento automático en breve…",
    randomPlant: "Sortear una nueva planta al azar",
    exportLib: "Exportar",
    importLib: "Importar",
    importDone: (n) => "✓ " + n + " entradas importadas",
    importFail: "⚠ Error al importar – archivo no válido",
    optimal: "Condiciones óptimas",
    fetched: "obtenido",
    langWord: "Idioma",
    imgWord: "Imagen",
    source: "Fuente",
    // ── NUEVO en v6.3 ──
    shortQuery: "La búsqueda necesita al menos 3 caracteres (límite de la API) – se muestran coincidencias locales.",
    searchFail: "Búsqueda fallida",
    retry: "Reintentar",
    loadFail: "No se pudieron cargar los datos de la planta",
    loadFailHint: "El nombre debe coincidir exactamente con los resultados de búsqueda (p. ej. «fuchsia triphylla»).",
    notTranslated: "(aún sin traducir – datos originales)",
    rollFail: "No se pudo cargar la planta aleatoria",
    // ── NUEVO en v6.7 ──
    inject: "🔌 Inyectar",
    injectTitle: "Traducir los consejos de cuidado al idioma elegido (caché primero, si no IA) e inyectarlos en las Flower-Cards",
    injectBusy: "🔌 Inyectando…",
    injectDone: (l, ents, viaCache) => "✓ " + l + (viaCache ? " · caché" : " · IA") + " → " + ents,
    injectSavedNoEnt: "✓ Traducción guardada – no se encontró ninguna entidad Flower-Card de esta especie.",
    injectFail: "⚠ Error al inyectar – el texto original sigue visible.",
    injectPathOk: "🌼 Ruta Flower-Card ✓ activa",
    injectPathBad: "⚠ Ruta Flower-Card ✗ inactiva – injector/proxy bloqueado (detalles: consola F12).",
    injectNoInjector: "⚠ Care-Inject no instalado – falta openplantbook-care-injector.js (¿inject_translations: true? ¿refresco forzado?)",
    trTimeout: "⚠ Tiempo de espera agotado – el agente de traducción no respondió.",
    cacheBadge: (l) => "✓ de la caché (" + l + ")",
  },
  pt: {
    placeholder: "Pesquisar planta… (ex.: Diphylleia)",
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
    libraryEmpty: "A biblioteca ainda está vazia. Assim que você abrir uma planta (resultado da busca, detalhe ou cartão), ela será salva aqui como registro completo – 🌱 com cuidados e medições. As plantas já presentes no servidor (entidades do OpenPlantbook) são incorporadas automaticamente. 🪴",
    rename: "Renomear",
    renameHint: "Clique no nome para renomear (Enter = salvar, Esc = descartar)",
    update: "Atualizar",
    updated: "Atualizado",
    updateAll: "Atualizar tudo",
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
    // ── NOVO no v6.2 ──
    copy: "📋 Copiar",
    copied: "✓ Copiado",
    copyFail: "⚠ Falha ao copiar",
    translatePartial: (f) => "Tradução incompleta (faltando: " + f.join(", ") + ")",
    langPriority: "Prioridade: escolha no menu > language (config/YAML) > Auto = idioma do sistema (navegador/SO → interface HA → en)",
    picking: "🎲 Escolhendo uma planta aleatória…",
    plantRefresh: "Atualizar dados da planta",
    rateLimited: "⏳ Pausa da API (limite de solicitações) – nova tentativa automática em breve…",
    randomPlant: "Sortear uma nova planta aleatória",
    exportLib: "Exportar",
    importLib: "Importar",
    importDone: (n) => "✓ " + n + " entradas importadas",
    importFail: "⚠ Falha ao importar – arquivo inválido",
    optimal: "Condições ideais",
    fetched: "obtido",
    langWord: "Idioma",
    imgWord: "Imagem",
    source: "Fonte",
    // ── NOVO no v6.3 ──
    shortQuery: "A pesquisa exige pelo menos 3 caracteres (limite da API) – correspondências locais exibidas.",
    searchFail: "Pesquisa falhou",
    retry: "Tentar novamente",
    loadFail: "Não foi possível carregar os dados da planta",
    loadFailHint: "O nome deve corresponder exatamente aos resultados da pesquisa (ex.: 'fuchsia triphylla').",
    notTranslated: "(ainda não traduzido – dados originais)",
    rollFail: "Não foi possível carregar a planta aleatória",
    // ── NOVO em v6.7 ──
    inject: "🔌 Injetar",
    injectTitle: "Traduzir as dicas de cuidado para o idioma escolhido (cache primeiro, senão IA) e injetá-las nas Flower-Cards",
    injectBusy: "🔌 Injetando…",
    injectDone: (l, ents, viaCache) => "✓ " + l + (viaCache ? " · cache" : " · IA") + " → " + ents,
    injectSavedNoEnt: "✓ Tradução salva – nenhuma entidade Flower-Card desta espécie encontrada.",
    injectFail: "⚠ Falha ao injetar – o texto original permanece visível.",
    injectPathOk: "🌼 Caminho Flower-Card ✓ ativo",
    injectPathBad: "⚠ Caminho Flower-Card ✗ inativo – injector/proxy bloqueado (detalhes: console F12).",
    injectNoInjector: "⚠ Care-Inject não instalado – openplantbook-care-injector.js ausente (inject_translations: true? recarregar?)",
    trTimeout: "⚠ Tempo esgotado – o agente de tradução não respondeu.",
    cacheBadge: (l) => "✓ do cache (" + l + ")",
  },
};
/* Sprach-Auflösung. v6.2.1: "auto" = SYSTEM-Sprache – zuerst die
   Browser-/Betriebssystem-Sprache (navigator.language(s); i. d. R. = OS-
   Sprache), dann die HA-Oberflächensprache (hass.language), zuletzt en als
   Notnagel. (Vor v6.2.1 galt nur hass.language – dadurch wirkte „Auto“ wie
   die UI-Sprache statt wie die Systemsprache.) */
function opbSystemLang() {
  try {
    const cands = (navigator.languages && navigator.languages.length)
      ? Array.prototype.slice.call(navigator.languages)
      : [navigator.language];
    for (let i = 0; i < cands.length; i++) {
      const l = String(cands[i] || "").slice(0, 2).toLowerCase();
      if (l !== "auto" && OPB_LANGS.indexOf(l) >= 0) return l;
    }
  } catch (e) { /* navigator fehlt (Test/SSR) → Fallback über hass.language */ }
  return null;
}
function opbResolveLang(hass, langCfg) {
  let lang = String(langCfg || "auto").toLowerCase();
  if (lang === "auto") {
    lang = opbSystemLang()
      || String((hass && hass.language) || "en").slice(0, 2).toLowerCase();
  }
  return (lang !== "auto" && OPB_LANGS.indexOf(lang) >= 0) ? lang : "en";
}

function opbGetT(hass, langCfg) {
  return OPB_I18N[opbResolveLang(hass, langCfg)];
}

/* Persistierte Laufzeit-Sprachwahl (Dropdown in der Karte).
   Config `language` ist nur der DEFAULT für den Auto-Modus – eine explizite
   Dropdown-Wahl gewinnt immer. Priorität (dokumentiert in README + Editor),
   v6.2.1:
     1) explizite Wahl im Dropdown (localStorage opb_wiki_lang)
     2) `language` aus der Config (YAML/Editor), wenn nicht "auto"
     3) "auto" = SYSTEM-Sprache: Browser/OS (navigator.language) →
        HA-Oberflächensprache (hass.language) → en als Notnagel
   Die Option „🌐 Auto“ (v6.3: ohne Suffix „(XX)“) LÖSCHT bei Auswahl die
   gespeicherte Wahl (opbClearSavedLang) – dadurch wirken (2)/(3) wieder.
   (Die frühere Option „⚙ Config folgen“ entfällt in v6.2.1 – genau das
   leistet „Auto“.) */
function opbSavedLang() {
  try { return localStorage.getItem(OPB_LANG_KEY); } catch (e) { return null; }
}
function opbSaveLang(l) {
  try { localStorage.setItem(OPB_LANG_KEY, l); } catch (e) {}
}
/* v6.2: gespeicherte Laufzeit-Wahl löschen – v6.2.1 macht das die
   „Auto“-Option (ersetzt das entfernte „⚙ Config folgen“) */
function opbClearSavedLang() {
  try { localStorage.removeItem(OPB_LANG_KEY); } catch (e) {}
}
function opbEffectiveLang(cfg) {
  const saved = opbSavedLang();
  // v6.2.1: gespeichertes "auto" (Alt-Wahl aus dem v6.2.0-Dropdown) = keine
  // explizite Wahl → Config-Wert bzw. Auto-Kette (System) gilt
  const l = String((saved && saved !== "auto" ? saved : (cfg && cfg.language))
    || "auto").toLowerCase();
  return OPB_LANGS.indexOf(l) >= 0 ? l : "auto";
}
/* v6.2: nur gültige Sprach-Codes (Dropdown-Select-Zustand) */
function opbSavedLangValid() {
  const l = String(opbSavedLang() || "").toLowerCase();
  return (l && l !== "auto" && OPB_LANGS.indexOf(l) >= 0) ? l : null;
}
/* v6.3: Label der Sprach-Optionen. „Auto“ heißt NUR noch „🌐 Auto“ – das
   Suffix „(DE)“ entfällt (User-Wunsch: „kann einfach weg. Auto reicht.“).
   Die aufgelöste Sprache bleibt über Titel/Tooltip (langPriority) und die
   Doku nachvollziehbar. `hass` bleibt als Parameter erhalten (Aufrufer
   changes-frei; Editor rendert ohne hass-Property). */
function opbLangLabel(l, hass) {
  if (l === "auto") return "🌐 Auto";
  if (l === "zh") return "中文";
  return l.toUpperCase();
}

/* v6.2.1: Options-Markup für ALLE Sprach-Dropdowns (Wiki-Karte UND plant-card
   – keine Doppel-Logik). Erste Option „🌐 Auto“ = Systemsprache folgen
   (via `language` aus der Config/YAML, wenn gesetzt); sie ist markiert,
   solange KEINE explizite Wahl gespeichert ist. Die früheren Optionen
   „⚙ Config folgen (XX)“ und das Suffix „(XX)“ am Auto-Label wurden
   ENTFERNT (v6.3) – das Löschen der gespeicherten Wahl erledigt die
   Auto-Option weiterhin. */
function opbLangSelectHtml(hass, cfg) {
  const saved = opbSavedLangValid();
  let html = "";
  OPB_LANGS.forEach((l) => {
    const sel = (l === "auto") ? !saved : (saved === l);
    html += '<option value="' + l + '"' + (sel ? " selected" : "") + ">"
      + opbEsc(opbLangLabel(l, hass)) + "</option>";
  });
  return html;
}
/* v6.2.1: Sprach-Dropdown IM PLACE aktualisieren (Wiki- + Plant-Karte):
   – Titel-Attribut nur bei echter Textänderung (kein Churn pro hass-Tick)
   – Optionen nur bei ECHTER Änderung neu bauen – und NIE, solange das
     Dropdown Fokus/offen hat (sonst „flackert“ das offene Menü bzw. springt
     der Auswahl-Wert zurück). Ausstehende Updates werden beim focusout
     (oder beim nächsten Render) nachgezogen. */
function opbLangSelSync(sel, hass, cfg, t, focused) {
  if (!sel) return;
  const title = (t && t.langTitle) ? (t.langTitle + " — " + t.langPriority) : "";
  if (title && sel.title !== title) sel.title = title;
  const sig = [opbSavedLangValid() || "", String((cfg && cfg.language) || ""),
    opbResolveLang(hass, "auto"), opbEffectiveLang(cfg)].join("|");
  if (sel._opbSig === sig) { sel._opbPendSig = ""; return; }
  if (focused) { sel._opbPendSig = sig; return; } // Dropdown offen/fokussiert → deferren
  sel.innerHTML = opbLangSelectHtml(hass, cfg);
  sel._opbSig = sig;
  sel._opbPendSig = "";
}

/* ═══════════════════ Cache (localStorage) + Migration v3→v4 ═══════════════════ */

/* Migration: wird bei JEDEM Laden ausgeführt (idempotent).
   - alte `plants`-Einträge ({ts,name,image}) → `library` als unvollständiger
     Snapshot (partial:true, ohne Messwerte/Care; ⟳ Aktualisiert das nach)
   - alte History-Einträge mit type "plant" werden verworfen (v4-History
     enthält NUR Suchbegriffe), Suchbegriffe bleiben erhalten.
   - v6.2: translations/names-Teil-Einträge erkennen + reparieren
     (opbMigrateTranslations, s. dort). */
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
  // v6.6: Tombstone-Sektion (Auto-Seed-Guard) absichern
  if (!cache.library_removed || typeof cache.library_removed !== "object") {
    cache.library_removed = {};
  }
  // History: nur Suchbegriffe behalten (v3 hatte auch Pflanzen-Einträge)
  if (Array.isArray(cache.history)) {
    cache.history = cache.history.filter(
      (h) => h && typeof h.value === "string" && h.type !== "plant");
  }
  // v6.2: Teil-/Defekt-Übersetzungen erkennen und reparieren
  opbMigrateTranslations(cache);
}

/* v6.2: Migration der translations/names-Sektionen (idempotent, bei JEDEM
   opbCacheLoad). Hintergrund – der „Teilübersetzung"-Bug: LLM-Antworten, die
   nur common_names lieferten, hinterließen einen names-Cache-Eintrag aber
   KEINE translations → UI zeigte übersetzte Namen + Original-Care-Texte, und
   der Background-Job übersprang (names frisch). Drei Schritte:
   (1) Teil-Einträge markieren: map deckt nicht alle Care-Felder des
       Bibliotheks-Snapshots ab → partial:true + missing:[…] (erst dadurch
       zeigen UI-Hinweis und gezielter Nach-Forder-Knopf).
   (2) Legacy-Müll verwerfen: leere map ohne partial-Flag (entstand nie
       bewusst – neue leere Partial-Einträge tragen IMMER partial:true).
   (3) Defektzustand sichtbar machen: names-Eintrag vorhanden, translations
       fehlt → Partial-Eintrag (map:{}, partial:true, missing:[alle Care-
       Felder des Snapshots]) anlegen. Ohne Care-Felder im Snapshot bleibt
       unverändert (nichts reparierbar, nichts erfunden). Bestehende
       translations-Einträge werden NIE überschrieben. */
function opbMigrateTranslations(cache) {
  const lib = (cache.library && typeof cache.library === "object") ? cache.library : {};
  const careFieldsOf = (pid) => {
    const care = (lib[pid] && lib[pid].care) || null;
    if (!care) return [];
    return OPB_CARE_FIELDS.filter((k) => {
      const v = care[k];
      return v !== undefined && v !== null && typeof v !== "object" && String(v).trim();
    });
  };
  if (cache.translations && typeof cache.translations === "object") {
    Object.keys(cache.translations).forEach((key) => {
      const e = cache.translations[key];
      if (!e || typeof e !== "object") { delete cache.translations[key]; return; }
      const map = (e.map && typeof e.map === "object") ? e.map : {};
      if (!Object.keys(map).length && e.partial !== true) {
        delete cache.translations[key]; // (2) Legacy-Müll
        return;
      }
      const expected = careFieldsOf(String(key).split("|")[0]);
      if (!expected.length) return; // (1) ohne Snapshot-Care nicht reparierbar
      const missing = expected.filter((k) => !(typeof map[k] === "string" && String(map[k]).trim()));
      if (missing.length) { e.partial = true; e.missing = missing; }
      else { delete e.partial; delete e.missing; }
    });
  }
  if (cache.names && typeof cache.names === "object") {
    cache.translations = cache.translations || {};
    Object.keys(cache.names).forEach((key) => {
      if (cache.translations[key]) return; // bestehende Einträge bleiben
      const expected = careFieldsOf(String(key).split("|")[0]);
      if (!expected.length) return;
      const n = cache.names[key] || {};
      cache.translations[key] = {
        ts: (typeof n.ts === "number" ? n.ts : Date.now()),
        map: {}, partial: true, missing: expected,
      };
    });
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
  opbSyncSchedulePush(); // v6.8: Server-Push (entprellt; No-op ohne opb_cache)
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
  // v6.6: bewusstes Öffnen (Klick/Suche/Helper) = gewollter Wiedergefund →
  // Tombstone lösen, damit Seed/Sync den Eintrag nicht weiter blockiert
  if (cache.library_removed && cache.library_removed[pid]) delete cache.library_removed[pid];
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

/* ═══ v6.6: AUTO-WIEDERHERSTELLUNG DER BIBLIOTHEK AUS SERVER-ENTITÄTEN ═══
 * Bibliothek/Favoriten liegen im Browser-localStorage – pro Gerät UND pro
 * Origin. Die openplantbook.*-Arten-Entitäten liegen dagegen AUF DEM SERVER
 * (HA) und enthalten die vollständigen Pflanzendaten (Care-Texte, Messwerte,
 * Bild-URL, common_names) – unabhängig vom Browser. Diese Funktion seet
 * daraus die lokale Bibliothek: fehlende Einträge werden automatisch angelegt
 * (bei jedem hass-Update der Wiki-Karte + beim Öffnen des Bibliothek-Tabs).
 * Schutzebenen:
 *  • Vorhandene Einträge werden NIE überschrieben (nur Lücken füllen; die
 *    Pflege bestehender Einträge übernimmt der Sync direkt danach).
 *  • Nutzer-gelöschte Einträge tragen einen Tombstone (library_removed)
 *    und werden durch Seeden NICHT wiedererweckt; bewusstes erneutes
 *    Öffnen (upsert) löscht den Tombstone.
 */
function opbLibrarySeed(hass, cache) {
  if (!hass || !hass.states) return false;
  const own = !cache;
  if (own) cache = opbCacheLoad();
  if (!cache.library || typeof cache.library !== "object") cache.library = {};
  const removed = (cache.library_removed && typeof cache.library_removed === "object")
    ? cache.library_removed : (cache.library_removed = {});
  let lang = "auto";
  try { lang = String(opbEffectiveLang(hass) || "auto").toLowerCase(); } catch (e) { /* auto */ }
  let changed = false;
  Object.keys(hass.states).forEach((eid) => {
    if (eid.indexOf(OPB_DOMAIN + ".") !== 0) return;
    if (eid === OPB_DOMAIN + ".search_result") return; // Such-Cache, keine Art
    const st = hass.states[eid];
    const a = st && st.attributes;
    const pid = a && typeof a.pid === "string" ? a.pid.trim() : "";
    if (!pid) return;                  // keine Arten-Entität (kein pid-Attribut)
    if (cache.library[pid]) return;    // vorhanden → Sync hält ihn aktuell
    if (removed[pid]) return;          // Nutzer hat ihn bewusst gelöscht
    const snap = opbSnapshotFromAttrs(a);
    const cnAll = Array.isArray(a.common_names) ? a.common_names : [];
    const cnStrings = [];
    cnAll.forEach((n) => {
      const s = (n && typeof n === "object") ? String(n.name || "").trim() : String(n || "").trim();
      if (!s) return;
      const k = s.toLowerCase();
      if (!cnStrings.some((x) => x.toLowerCase() === k)) cnStrings.push(s);
    });
    const cnMatch = cnAll.filter((n) => n && typeof n === "object"
      && String(n.language_code || "").toLowerCase().split("-")[0] === lang)[0];
    const bot = String(a.display_pid || a.name || pid).trim() || pid;
    cache.library[pid] = {
      ts: Date.parse(st.last_updated || "") || Date.now(),
      botanical: bot,
      display: (cnMatch && String(cnMatch.name || "").trim()) || bot,
      renamed: false,
      image: a.image_url || null,
      care: snap.care, metrics: snap.metrics,
      common_names: cnStrings.slice(-12), // Cap wie bei opbStoreTranslation
      partial: Object.keys(snap.care).length === 0,
      live_ts: st.last_updated || null,
    };
    changed = true;
  });
  if (changed) opbCacheSave(cache);
  return changed;
}

/* Library-Sync beim hass-Update: erst Seed aus den Server-Entitäten (v6.6:
   Lücken auf jedem Gerät füllen), dann bestehende Einträge mit Live-Daten
   abgleichen – wenn die Entität existiert und neuer ist als der Snapshot
   (live_ts), werden Care/Messwerte/Bild/botanischer Name nachgezogen;
   Anzeigename (falls umbenannt) und common_names bleiben. */
function opbLibrarySync(hass) {
  const cache = opbCacheLoad();
  if (!cache.library || typeof cache.library !== "object") cache.library = {};
  let changed = opbLibrarySeed(hass, cache);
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

/* Entfernen aus der Bibliothek; der Favorit wird dann auch dort entfernt.
   v6.6: Tombstone (library_removed) – das Auto-Seed aus den Server-Entitäten
   weckt einen bewusst gelöschten Eintrag NICHT wieder; bewusstes erneutes
   Öffnen (upsert) löscht den Tombstone. Cap: die 300 newest Marker. */
function opbLibraryRemove(pid) {
  const cache = opbCacheLoad();
  if (cache.library) delete cache.library[pid];
  if (cache.favorites) delete cache.favorites[pid];
  const removed = (cache.library_removed && typeof cache.library_removed === "object")
    ? cache.library_removed : (cache.library_removed = {});
  removed[pid] = Date.now();
  const keys = Object.keys(removed);
  if (keys.length > 300) {
    keys.sort((x, y) => (removed[x] || 0) - (removed[y] || 0));
    keys.slice(0, keys.length - 300).forEach((k) => { delete removed[k]; });
  }
  opbCacheSave(cache);
}

/* ═══ v6.5: Bibliotheks-Export/Import (geräteübergreifende DatenÜbernahme) ═══
 * Bibliothek/Favoriten/Übersetzungen/Volkssnamen liegen im Browser-localStorage
 * – pro Origin UND Gerät. Export lädt sie als JSON-Datei herunter, Import
 * führt eine Datei wieder zusammen. Merge-Regeln: neuerer Eintrag (ts) gewinnt;
 * umbenannte Bibliothekseinträge behalten ihren Anzeigename (Nutzer-Namensgebung
 * ist heilig); Favoriten = Vereinigung (bestehender gewinnt). Verlauf und
 * Such-Cache sind Gerätelokal und werden NICHT exportiert. */
function opbExportLibrary(hass, card) { // card nur für Komfort/Zukunft – Payload kommt allein aus dem Cache
  const cache = opbCacheLoad();
  const payload = {
    kind: "openplantbook-cards-export",
    version: OPB_VERSION,
    ts: Date.now(),
    library: cache.library || {},
    favorites: cache.favorites || {},
    translations: cache.translations || {},
    names: cache.names || {},
    library_removed: cache.library_removed || {}, // v6.6: Lösch-Marker mitnehmen
  };
  try {
    const blob = new Blob([JSON.stringify(payload, null, 1)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "openplantbook-bibliothek-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch (e) {
    console.warn("[openplantbook] Export fehlgeschlagen:", e);
  }
}

function opbPickImportFile(card) {
  try {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = () => {
      const f = input.files && input.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        const hass = card._hass || {};
        const t = card._hass
          ? opbGetT(card._hass, opbEffectiveLang(card._config)) : null;
        let msg;
        try {
          const n = opbMergeImport(JSON.parse(String(reader.result)));
          msg = t ? t.importDone(n) : ("✓ " + n);
        } catch (e) {
          console.warn("[openplantbook] Import fehlgeschlagen:", e);
          msg = t ? t.importFail : "⚠ Import fehlgeschlagen";
        }
        card._libStatus = msg;
        card._render();
        setTimeout(() => { card._libStatus = null; card._render(); }, 5000);
      };
      reader.readAsText(f);
    };
    input.click();
  } catch (e) {
    console.warn("[openplantbook] Import-Dialog fehlgeschlagen:", e);
  }
}

function opbMergeImport(payload) {
  if (!payload || typeof payload !== "object"
      || payload.kind !== "openplantbook-cards-export") {
    throw new Error("Keine OpenPlantbook-Export-Datei");
  }
  const cache = opbCacheLoad();
  let merged = 0;
  // Bibliothek: neuerer ts gewinnt; umbenannten Anzeigename behalten
  const lib = (cache.library && typeof cache.library === "object")
    ? cache.library : (cache.library = {});
  Object.keys(payload.library || {}).forEach((pid) => {
    const inc = payload.library[pid];
    if (!inc || typeof inc !== "object") return;
    const cur = lib[pid];
    if (!cur || typeof cur !== "object") { lib[pid] = inc; merged++; return; }
    if ((inc.ts || 0) > (cur.ts || 0)) {
      const keepDisplay = (cur.renamed === true && inc.renamed !== true)
        ? cur.display : undefined;
      lib[pid] = Object.assign({}, cur, inc);
      if (keepDisplay !== undefined) lib[pid].display = keepDisplay;
      merged++;
    }
  });
  // Favoriten: Vereinigung (bestehender Eintrag gewinnt)
  const favs = (cache.favorites && typeof cache.favorites === "object")
    ? cache.favorites : (cache.favorites = {});
  Object.keys(payload.favorites || {}).forEach((pid) => {
    if (!favs[pid] && payload.favorites[pid]) { favs[pid] = payload.favorites[pid]; merged++; }
  });
  // v6.6: Tombstones (library_removed): Vereinigung, neuerer ts gewinnt –
  // Löschungen wirken damit auch geräteübergreifend (kein Wiedererwachen
  // durch Auto-Seed auf anderen Browsern/Geräten)
  const rem = (cache.library_removed && typeof cache.library_removed === "object")
    ? cache.library_removed : (cache.library_removed = {});
  Object.keys(payload.library_removed || {}).forEach((pid) => {
    const rts = (payload.library_removed || {})[pid] || 0;
    if (!rem[pid] || rts > (rem[pid] || 0)) { rem[pid] = rts; merged++; }
  });
  // Übersetzungen + Volkssnamen: pro Key neuerer ts gewinnt
  ["translations", "names"].forEach((sec) => {
    const inc = payload[sec];
    if (!inc || typeof inc !== "object") return;
    const cur = (cache[sec] && typeof cache[sec] === "object")
      ? cache[sec] : (cache[sec] = {});
    Object.keys(inc).forEach((k) => {
      const e = inc[k];
      if (!e || typeof e !== "object") return;
      if (!cur[k] || (e.ts || 0) > (cur[k].ts || 0)) { cur[k] = e; merged++; }
    });
  });
  opbCacheSave(cache);
  return merged;
}

/* ⟳ Aktualisieren (pro Eintrag oder global): openplantbook.get triggern;
   der Snapshot wird aktualisiert, sobald die Entität zurückkommt (Sync
   beim nächsten hass-Setzt). v6.5: force=true umgeht den 24-h-Cache der
   Integration (manueller Refresh soll TRUE nachladen – bisher las er nur
   Cache und tat scheinbar nichts); RL-Cooldown überspringt den Call. */
function opbLibraryRefresh(hass, pids, force) {
  if (opbRLActive()) {
    console.info("[openplantbook] Refresh übersprungen – Rate-Limit-Cooldown aktiv");
    return;
  }
  (pids || []).forEach((pid) => {
    if (!pid) return;
    const payload = { species: pid, include: "care" };
    if (force) payload.cache = false;
    hass.callService(OPB_DOMAIN, "get", payload);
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
/* v6.2: Care-Quelltexte – bevorzugt die Live-Entität, sonst der
   Bibliotheks-Snapshot. Grund: Detailansicht/Modal können auch OHNE Entität
   rendern (Snapshot-Fallback); ohne Fallback wären Prompts/Übersetzung in
   dem Fall leer. Nutzt opbStoreTranslation-`expected` UND die Prompts. */
function opbCareSourceTexts(hass, pid) {
  const st = hass && hass.states[opbEntityId(pid)];
  const a = (st && st.attributes) || null;
  let texts = opbCareTexts(a);
  if (!Object.keys(texts).length) {
    const lib = opbLibraryGet(pid);
    if (lib && lib.care && typeof lib.care === "object") {
      texts = {};
      OPB_CARE_FIELDS.forEach((k) => {
        const v = lib.care[k];
        if (v !== undefined && v !== null && typeof v !== "object" && String(v).trim()) {
          texts[k] = String(v).trim();
        }
      });
    }
  }
  return texts;
}

function opbTranslateContext(hass, pid, lang) {
  const st = hass.states[opbEntityId(pid)];
  const a = (st && st.attributes) || null;
  const lib = opbLibraryGet(pid) || null;
  return {
    texts: opbCareSourceTexts(hass, pid), // v6.2: Live ODER Snapshot-Fallback
    target: OPB_LANG_NAMES[lang] || lang,
    botanical: (a && (a.display_pid || a.name)) || (lib && lib.botanical) || pid,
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
  // eines Arrays ("Diphylleia, Skelettenblume") oder ein Objekt {names:[…]}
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
async function opbTranslateCareLines(hass, pid, lang, opts, onlyFields) {
  const ctx = opbTranslateContext(hass, pid, lang);
  // v6.2: onlyFields = gezielter Nach-Forder-Knopf für Teil-Übersetzungen
  // (nur die fehlenden Care-Felder erfragen; vorhandene bleiben erhalten –
  // "statt alles zu verwerfen"). Ohne Angabe: alle Felder (bisheriges Ver-
  // halten von Stufe 2).
  let fields = OPB_CARE_FIELDS.slice();
  if (Array.isArray(onlyFields) && onlyFields.length) {
    fields = onlyFields.filter((k) => OPB_CARE_FIELDS.indexOf(k) >= 0);
  }
  if (!fields.length) fields = OPB_CARE_FIELDS.slice();
  const fieldRows = fields.map((k) => k + ": …").join("\n");
  const originals = Object.keys(ctx.texts)
    .filter((k) => fields.indexOf(k) >= 0)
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
   Anzeigename-Default, solange der Nutzer nicht umbenannt hat.
   v6.2 – complete vs. partial: `expected` (vom Aufrufer übergebene Liste der
   Care-Felder, die übersetzbar sind) entscheidet:
   • map deckt alle expected ab   → kompletter Eintrag {ts,map}
   • map deckt (noch) nicht ab    → {ts,map,partial:true,missing:[…]} – die
     UI zeigt „Übersetzung unvollständig (fehlt: …)" und der Button fordert
     NUR die fehlenden Felder nach (Stufe 2 gezielt, opbCompleteTranslation),
     statt alles zu verwerfen. Auch reine Namen-Antworten (leere map) werden
     so als Partial-Eintrag sichtbar – der bisherige Hauptbug ("nur Namen"
     galt als fertig) kann sich so nie wieder einschleichen.
   Bewusst KEINE eigene Cache-Sektion: Prune, Migration und Cache-Treffer
   arbeiten weiterhin pro Sektion; der Flag sitzt am Eintrag und ist
   abwärtskompatibel (Einträge ohne partial-Flag = komplett). */
function opbStoreTranslation(pid, lang, result, expected) {
  const cache = opbCacheLoad();
  const key = pid + "|" + lang;
  const now = Date.now();
  result = result || {};
  const map = (result.map && typeof result.map === "object") ? result.map : {};
  const hasMap = Object.keys(map).length > 0;
  const exp = Array.isArray(expected)
    ? expected.filter((k) => OPB_CARE_FIELDS.indexOf(k) >= 0)
    : [];
  const missing = exp.filter((k) => !(typeof map[k] === "string" && String(map[k]).trim()));
  if (hasMap || exp.length) {
    cache.translations = cache.translations || {};
    const entry = { ts: now, map: map };
    if (exp.length && missing.length) { entry.partial = true; entry.missing = missing; }
    cache.translations[key] = entry;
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

/* v6.2: GEZIELTER NACH-FORDER-LAUF (Stufe 2): fehlende Care-Felder einer
   TEIL-Übersetzung nachfragen – vorhandene Fields bleiben erhalten
   ("statt alles zu verwerfen"). common_names aus der Antwort wandern normal
   in den names-Cache + Bibliothek. Gibt {map, names, missing} zurück, wobei
   missing die (nunmehr verbleibenden) Lücken ist. Ohne Lücken wird GAR
   NICHTS gerollt (kein Request). */
async function opbCompleteTranslation(hass, pid, lang, opts) {
  const cache = opbCacheLoad();
  const key = pid + "|" + lang;
  const hit = (cache.translations || {})[key] || null;
  const baseMap = (hit && hit.map && typeof hit.map === "object") ? hit.map : {};
  const texts = opbCareSourceTexts(hass, pid);
  const expected = Object.keys(texts);
  const missing = expected.filter((k) =>
    !(typeof baseMap[k] === "string" && String(baseMap[k]).trim()));
  if (!missing.length) {
    // Nichts fehlt → (bereits) komplett; kein Request nötig
    return { map: baseMap, names: [], missing: [] };
  }
  const r = await opbTranslateCareLines(hass, pid, lang, opts, missing);
  const map = Object.assign({}, baseMap);
  OPB_CARE_FIELDS.forEach((k) => {
    if (missing.indexOf(k) >= 0 && typeof r.map[k] === "string" && r.map[k].trim()) {
      map[k] = r.map[k];
    }
  });
  const names = Array.isArray(r.names) ? r.names : [];
  opbStoreTranslation(pid, lang, { map: map, names: names }, expected);
  const stillMissing = expected.filter((k) =>
    !(typeof map[k] === "string" && String(map[k]).trim()));
  return { map: map, names: names, missing: stillMissing };
}

/* Hintergrund-Job: common_names (+ Übersetzung) für eine Pflanze erzeugen.
   FEUERT & VERGISST (kein UI-Blocking); Fehler sind harmlos (nur ein Log),
   da die Originaldaten weiter funktionieren (Übersetzung ist Opt-in).
   v6.2 – NICHT mehr still überspringen, wenn names zwar frisch sind, die
   Care-Übersetzung fehlt/teil ist (der Teilübersetzungs-Bug):
   • names frisch + translations komplett  → fertig, überspringen
   • names frisch + translations fehlend/teil:
       translate_auto an  → Auto-Completion (gezielt, wenn Partial-Eintrag da)
       translate_auto aus → Konsolen-Hinweis; manuell holt 🤖 Übersetzen die
       fehlenden Felder IMMER gezielt nach
   • names nicht frisch (oder Übersetzung alt) → voller Durchlauf wie bisher */
function opbEnsureNamesBackground(hass, pid, lang, config) {
  const cache = opbCacheLoad();
  const key = pid + "|" + lang;
  const days = opbCacheDays(config);
  const namesHit = (cache.names || {})[key];
  const namesFresh = !!(namesHit && opbCacheFresh(namesHit, days));
  const trHit = (cache.translations || {})[key];
  const trFresh = !!(trHit && opbCacheFresh(trHit, days));
  const trComplete = !!(trFresh && trHit && trHit.partial !== true);
  if (namesFresh && trComplete) return; // wirklich fertig
  if (namesFresh && !trComplete) {
    if (!(config && config.translate_auto)) {
      console.info("[openplantbook] Für " + key + " fehlen Care-Übersetzungen – "
        + "🤖 Übersetzen holt sie gezielt nach (Auto-Completion nur mit translate_auto).");
      return;
    }
    opbCompleteTranslation(hass, pid, lang, { agent: config && config.agent })
      .catch((e) => {
        console.info("[openplantbook] Care-Completion (Hintergrund) für " + key
          + " fehlgeschlagen:", e && e.message);
      });
    return;
  }
  // names nicht frisch (oder Übersetzung alt) → voller Durchlauf wie bisher
  const expected = Object.keys(opbCareSourceTexts(hass, pid));
  opbTranslateCareTolerant(hass, pid, lang, { agent: config && config.agent }) // zweistufig (v5)
    .then((r) => { opbStoreTranslation(pid, lang, r, expected); })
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
  /* v6.7: "Neu übersetzen" – KEIN Kreis mehr: rechteckiger Rahmen wie die
     Knöpfe der Pflanzenkarte (6px, grauer Rand + Blau bei Hover), blauer
     Pfeil als SVG (OPB_SVG_REFRESH). (v6–v6.6: blauer 30-px-Kreis mit ⟳.) */
  .opb-tr-force { border-radius: 6px; padding: 2px 6px; line-height: 1;
    display: inline-flex; align-items: center; vertical-align: middle; }
  .opb-tr-force:hover { border-color: #2196f3; }
  .opb-tr-force svg { display: block; }
  .opb-tr-busy { font-size: .8em; opacity: .7; margin-left: 8px; font-style: italic; }
  .opb-tr-fail { font-size: .85em; color: #e67e22; margin: 4px 0; }
  /* v6.7: Inject-Feedback (Erfolg) – dezentes Grün wie der Kopieren-Knopf */
  .opb-tr-ok { font-size: .85em; color: #4caf50; margin: 4px 0; }
  /* v6.3 (A3): dezenter Hinweis, wenn kein Translation-Layer aktiv ist –
     die Originaldaten der API bleiben der harte, permanente Fallback */
  .opb-tr-note { font-size: .8em; opacity: .65; font-style: italic; margin: 2px 0; }
  /* v6.3 (B3): sichtbarer Such-Service-Fehler (+ Retry statt Endlos-Zustand) */
  .opb-search-err { color: #e67e22; font-size: .9em; }
  /* v6.2: Hinweis bei TEIL-Übersetzung (fehlende Care-Felder) */
  .opb-tr-partial { font-size: .85em; color: #e67e22; margin: 4px 0; }
  /* v6.2: Kopieren-Button – grün, rechteckig, Kleinschrift (gleiche
     Designsprache wie .opb-tr-btn, reines CSS ohne Icon-Dateien) */
  .opb-copy-btn { border: 1px solid rgba(76,175,80,.55); border-radius: 6px;
    background: transparent; color: #4caf50; font-size: .8em; padding: 2px 8px;
    cursor: pointer; margin-left: 8px; }
  .opb-copy-btn:hover { border-color: #4caf50; background: rgba(76,175,80,.12); }
  .opb-copy-btn.ok { border-color: #4caf50; background: rgba(76,175,80,.2); }
  .opb-copy-btn.err { border-color: #e67e22; color: #e67e22; }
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

/* ---------- Daten-Auflösung für Detailansicht UND Kopier-Block ----------
   v6.2: gemeinsame Helper – die Kopie nutzt EXAKT dieselbe Priorität wie
   das Rendering (Live-Entität vor Bibliotheks-Snapshot), damit beide nie
   auseinanderlaufen. */
function opbResolvePlantView(hass, species, snapshot) {
  if (snapshot === undefined) snapshot = opbLibraryGet(species);
  const st = hass.states[opbEntityId(species)];
  const a = (st && st.attributes) || null;
  const hasLive = !!(a && (a.name || a.display_pid
    || OPB_CARE_FIELDS.some((k) => typeof a[k] === "string" && a[k].trim())));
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
  } else if (snapshot) {
    // Snapshot-Fallback (Entität fehlt/unknown): alles aus dem Bibliotheks-Eintrag
    botanical = snapshot.botanical || species;
    image = snapshot.image || null;
    Object.assign(care, snapshot.care || {});
    Object.assign(metrics, snapshot.metrics || {});
  }
  return { care: care, metrics: metrics, image: image, botanical: botanical, hasLive: hasLive };
}

/* Anzeigename zur Render-Zeit (Logik wie v6, hier nur ausgegliedert, damit
   Detailansicht UND Kopier-Block dieselben Regeln nutzen):
   renamed:true → Nutzer-Wahl heilig; sonst names-Cache der UI-Sprache;
   sonst e.display; sonst botanisch. */
function opbDisplayNameFor(hass, species, lang, snapshot, botanical) {
  const langR = opbResolveLang(hass, lang);
  const namesHit = (opbCacheLoad().names || {})[species + "|" + langR];
  const cachedNames = (namesHit && namesHit.names) || [];
  if (snapshot && snapshot.renamed && snapshot.display) return snapshot.display;
  if (cachedNames.length) return cachedNames[0];
  if (snapshot && snapshot.display) return snapshot.display;
  return botanical || species;
}

/* v6.2: PLAINTEXT-BLOCK für den Kopier-Button (UTF-8, pastebar in jeden
   Texteditor/Notiz-Chat). Pflege-Texte werden übersetzt, wenn vorhanden,
   sonst im Original gelassen; das Bild steht NUR als URL-Textzeile im Block
   (kein Binär-Clipboard – Secure-Context-Problem). Labels + Sprache folgen
   der UI-Sprache; KEINE API-Calls (liest nur Cache/Entitäts-States). */
function opbBuildPlantText(hass, species, lang, trMap) {
  const langR = opbResolveLang(hass, lang);
  const t = OPB_I18N[langR];
  const snapshot = opbLibraryGet(species) || null;
  const view = opbResolvePlantView(hass, species, snapshot);
  const displayName = opbDisplayNameFor(hass, species, lang, snapshot, view.botanical);
  const lines = [];
  lines.push("🌿 " + displayName + " (" + view.botanical + ")");
  // Gewöhnliche Namen (names-Cache der Sprache, sonst Snapshot)
  const namesHit = (opbCacheLoad().names || {})[species + "|" + langR];
  let names = (namesHit && namesHit.names) || [];
  if (!names.length && snapshot) names = snapshot.common_names || [];
  if (names.length) lines.push(t.commonNames + ": " + names.join(", "));
  // Pflege (Sprache: XX) – je Care-Feld übersetzt, wenn vorhanden, sonst Original
  const careFields = OPB_CARE_FIELDS.filter((k) => view.care[k]);
  if (careFields.length) {
    lines.push(t.care + " (" + t.langWord + ": " + langR.toUpperCase() + "):");
    careFields.forEach((k) => {
      const label = t.careLabels[k] || k;
      const txt = (trMap && trMap[k]) || view.care[k];
      lines.push("- " + label + ": " + String(txt).trim());
    });
  }
  // Optimale Bedingungen – je Messwert min–max mit Einheit
  const metricLines = [];
  const mrow = (label, minK, maxK, unit) => {
    const mn = view.metrics[minK], mx = view.metrics[maxK];
    if (mn !== undefined && mn !== null && mx !== undefined && mx !== null) {
      metricLines.push("- " + label + ": " + mn + "–" + mx + " " + unit);
    }
  };
  mrow(t.labels.soil_moist, "min_soil_moist", "max_soil_moist", "%");
  mrow(t.labels.soil_ec, "min_soil_ec", "max_soil_ec", "µS/cm");
  mrow(t.labels.temp, "min_temp", "max_temp", "°C");
  mrow(t.labels.env_humid, "min_env_humid", "max_env_humid", "%");
  mrow(t.labels.light, "min_light_lux", "max_light_lux", "lx");
  if (metricLines.length) {
    lines.push(t.optimal + ":");
    lines.push.apply(lines, metricLines);
  }
  if (view.image) lines.push(t.imgWord + ": " + view.image);
  const d = new Date();
  const iso = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")
    + "-" + String(d.getDate()).padStart(2, "0");
  lines.push(t.source + ": OpenPlantbook (open.plantbook.io), " + t.fetched + " " + iso
    + ", " + t.langWord + " " + langR.toUpperCase());
  return lines.join("\n");
}

/* v6.2: Clipboard – HA läuft oft auf http://192.168.x.x = INSECURE CONTEXT
   → navigator.clipboard fehlt dann (oder writeText wirft). Deshalb:
   1) moderner Weg NUR in Secure Contexts, 2) Fallback = verstecktes
   <textarea> + document.execCommand('copy'). Gibt true/false zurück – der
   Aufrufer zeigt das Ergebnis IMMER sichtbar (~2 s), nie stillschweigend. */
async function opbCopyToClipboard(text) {
  try {
    if (window.isSecureContext && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {
    console.info("[openplantbook] navigator.clipboard nicht verfügbar – Fallback:",
      e && e.message);
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = String(text);
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "0";
    ta.style.left = "-9999px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    if (ta.setSelectionRange) ta.setSelectionRange(0, ta.value.length);
    const okk = document.execCommand("copy");
    document.body.removeChild(ta);
    return !!okk;
  } catch (e) {
    console.warn("[openplantbook] Copy-Fallback (execCommand) fehlgeschlagen:", e);
    return false;
  }
}

/* v6.2: Kopier-Button verdrahten: Feedback ~2 s ("✓ Kopiert" bzw. sichtbarer
   Fehler), danach Original-Label zurück. getText() liefert den Plaintext-
   Block (leer/wirft → Fehlerpfad, nie stillschweigend). */
function opbBindCopyButton(btn, getText, t) {
  if (!btn) return;
  const original = btn.textContent;
  let timer = null;
  btn.onclick = async () => {
    clearTimeout(timer);
    let text = "";
    try { text = getText(); } catch (e) { text = ""; }
    const okk = text ? await opbCopyToClipboard(text) : false;
    btn.textContent = okk ? t.copied : t.copyFail;
    btn.classList.toggle("ok", okk);
    btn.classList.toggle("err", !okk);
    if (!okk) {
      console.warn("[openplantbook] Kopieren fehlgeschlagen – Clipboard nicht "
        + "verfügbar (Insecure Context? Fallback ebenfalls fehlgeschlagen)");
    }
    timer = setTimeout(() => {
      btn.textContent = original;
      btn.classList.remove("ok");
      btn.classList.remove("err");
    }, 2000);
  };
}

/* ---------- Detail-HTML (Bild + Werte + Pflege + Übersetzen + Kopieren) ----------
   opts: { translations, translating, error, onTranslate, force, partialMissing,
           showTranslate, showCopy, onCopy }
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
  // v6.2: Daten-Auflösung geteilt mit dem Kopier-Block (opbResolvePlantView)
  const view = opbResolvePlantView(hass, species, snapshot);
  const care = view.care;
  const metrics = view.metrics;
  const image = view.image;
  const botanical = view.botanical;
  // v6: Anzeigename folgt der UI-SPRACHE (dynamisch zur Render-Zeit)
  const langR = opbResolveLang(hass, lang);
  const displayName = opbDisplayNameFor(hass, species, lang, snapshot, botanical);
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
  const namesHit = (opbCacheLoad().names || {})[species + "|" + langR];
  const cachedNames = (namesHit && namesHit.names) || [];
  const names = cachedNames.length
    ? cachedNames
    : ((snapshot && snapshot.common_names) || []);
  if (names.length) {
    html += '<div class="opb-care"><b>' + opbEsc(t.commonNames) + ':</b> ' + opbEsc(names.join(", ")) + '</div>';
  }
  const trMap = opts.translations || null;
  // v6.3: "hat überhaupt eine Übersetzung?" – leeres {} zählt als NEIN
  const hasTr = !!(trMap && Object.keys(trMap).length);
  const careHtml = OPB_CARE_FIELDS
    .filter((k) => care[k])
    .map((k) => {
      const label = t.careLabels[k] || k;
      const txt = (trMap && trMap[k]) || care[k]; // fehlende Übersetzung → Original
      return '<div class="opb-care"><b>' + opbEsc(label) + ':</b> ' + opbEsc(txt) + '</div>';
    })
    .join("");
  // v6.2: showTranslate/showCopy aus der Karten-Config (Default: an)
  const showTranslate = opts.showTranslate !== false;
  const showCopy = opts.showCopy !== false;
  if (careHtml || opts.onTranslate || opts.translating || opts.onCopy) {
    html += '<div class="opb-care-title">' + opbEsc(t.care);
    if (opts.translating) {
      html += ' <span class="opb-tr-busy">⏳ ' + opbEsc(t.translating) + '</span>';
    } else if (opts.onTranslate && showTranslate) {
      html += ' <button class="opb-tr-btn">' + opbEsc(t.translate) + '</button>';
      // v6.7: ⟳ "Neu übersetzen" IMMER sichtbar (nicht mehr nur bei
      // Cache-Herkunft – das wirkte wie ein "toter" erster Klick). Rahmen
      // rechteckig wie die Knöpfe der Pflanzenkarte, blauer Pfeil-SVG.
      // ⟳ = erzwungene KI-Neuübersetzung (Cache ignorieren).
      html += ' <button class="opb-tr-btn opb-tr-force" title="'
        + opbEsc(t.forceTranslate) + '">' + OPB_SVG_REFRESH + '</button>';
    }
    // v6.7: 🔌 Inject in die Flower-Cards (Care-Texte übersetzen + über den
    // Care-Injector in die plant.*-Entitäten spiegeln). Der Aufrufer setzt
    // onInject nur, wenn der Injector geladen ist (oder inject_button:true).
    if (opts.injecting) {
      html += ' <span class="opb-tr-busy">' + opbEsc(t.injectBusy) + '</span>';
    } else if (opts.onInject) {
      html += ' <button class="opb-tr-btn opb-inject-btn" title="'
        + opbEsc(t.injectTitle) + '">' + opbEsc(t.inject) + '</button>';
    }
    // v6.2: 📋 Kopieren – neben Übersetzen/⟳ (Wiki-Detailansicht UND Modal)
    if (opts.onCopy && showCopy) {
      html += ' <button class="opb-copy-btn">' + opbEsc(t.copy) + '</button>';
    }
    html += '</div>' + careHtml;
    // v6.3 (A3): dezenter Hinweis, wenn für die aktuelle Sprache KEINE
    // Übersetzung angewendet wird – die Originaldaten der API bleiben der
    // harte, permanente Fallback ("Grunddaten für erneutes Übersetzen sind da")
    if (careHtml && !hasTr) {
      html += '<div class="opb-tr-note">' + opbEsc(t.notTranslated) + "</div>";
    }
    // v6.7: Cache-Badge – sichtbarer Beweis, dass die Übersetzung aus dem
    // Cache kam (KEIN LLM-Call). Alle Sprachen liegen pro "pid|lang" im
    // Cache; frische Treffer werden beim Öffnen/Sprachwechsel SOFORT angewendet.
    if (careHtml && hasTr && opts.transFromCache) {
      html += '<div class="opb-tr-note">' + opbEsc(t.cacheBadge(langR.toUpperCase())) + "</div>";
    }
    // v6.2: TEIL-Übersetzung sichtbar machen (fehlende Care-Felder benennen)
    if (opts.partialMissing && opts.partialMissing.length) {
      const missLabels = opts.partialMissing.map((k) => t.careLabels[k] || k);
      html += '<div class="opb-tr-partial">⚠ ' + opbEsc(t.translatePartial(missLabels)) + '</div>';
    }
    // Fallback transparent machen: Original + klare Statusmeldung
    if (opts.error) {
      const errTxt = opts.errorCode === "timeout" ? t.trTimeout : t.translateFail;
      html += '<div class="opb-tr-fail">⚠ ' + opbEsc(errTxt) + '</div>';
    }
    // v6.7: Inject-Feedback (✓ getroffene Entitäten / ⚠ Fehler) – läuft
    // nach OPB_INJECT_MSG_MS automatisch aus (Aufrufer rendert neu).
    if (opts.injectMsg && Date.now() - (opts.injectMsg.ts || 0) < OPB_INJECT_MSG_MS) {
      html += '<div class="' + (opts.injectMsg.ok ? "opb-tr-ok" : "opb-tr-fail")
        + '">' + opbEsc(opts.injectMsg.text) + "</div>";
      // v6.7.1: Verifikation des Lese-Pfads (übersetzt der Proxy wirklich?)
      if (opts.injectMsg.sub) {
        html += '<div class="opb-tr-note"'
          + (opts.injectMsg.ok ? "" : ' style="color:#e67e22;opacity:1"') + '>'
          + opbEsc(opts.injectMsg.sub) + "</div>";
      }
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
  const t = OPB_I18N[opbResolveLang(opbModal.hass, opbModal.lang)];
  // v6.2: Partial-Info aus dem Cache (UI-Hinweis + gezielter Nach-Forder-Knopf)
  const trKey = opbModal.species + "|" + opbModal.lang;
  const trEntry = (opbCacheLoad().translations || {})[trKey];
  const partialMissing = (trEntry && trEntry.partial && Array.isArray(trEntry.missing))
    ? trEntry.missing : [];
  const cfg = opbModal.config || {};
  // v6.3 (A3): frischer Cache-Treffer der Modal-Sprache OHNE Buttondruck
  // anwenden (Sprachwechsel folgt sofort); leere/haltlose Treffer lassen den
  // Partial-Hinweis arbeiten. EN-Original bleibt der harte Fallback.
  if (!opbModal.translating
      && (!opbModal.translations || !Object.keys(opbModal.translations).length)) {
    const hit = (opbCacheLoad().translations || {})[trKey];
    if (hit && opbCacheFresh(hit, 30) && hit.map && Object.keys(hit.map).length) {
      opbModal.translations = hit.map;
      opbModal.transFromCache = true; // ⟳ erscheint (Cache-Herkunft)
    }
  }
  content.innerHTML = opbDetailHtml(opbModal.hass, opbModal.species, opbModal.lang, {
    translations: opbModal.translations,
    translating: opbModal.translating,
    error: opbModal.error,
    errorCode: opbModal.errorCode || null, // v6.7: "timeout" → Sondermeldung
    // v6.7: ⟳ ist immer sichtbar; transFromCache steuert nur das Cache-Badge
    transFromCache: !!opbModal.transFromCache,
    partialMissing: partialMissing,
    // v6.7: 🔌 Inject (Flower-Cards) – sichtbar, wenn Injector geladen ist
    // (Config inject_button: false = verborgen; true = erzwingen)
    injecting: !!opbModal.injectBusy,
    injectMsg: opbModal.injectMsg,
    onInject: (window.__openplantbookCareInjector || cfg.inject_button === true)
      ? () => opbModalInject() : null,
    // v6.2: Button-Sichtbarkeit aus der Karten-Config (Default: an)
    showTranslate: cfg.show_translate !== false,
    showCopy: cfg.show_copy_button !== false,
    onTranslate: opbModal.translating ? null : () => opbModalTranslate(),
    onCopy: () => opbBuildPlantText(opbModal.hass, opbModal.species, opbModal.lang,
      opbModal.translations),
  }, snapshot);
  const btn = content.querySelector(".opb-tr-btn:not(.opb-tr-force)");
  if (btn) btn.onclick = () => opbModalTranslate();
  const fbtn = content.querySelector(".opb-tr-force");
  if (fbtn) fbtn.onclick = () => opbModalTranslate(true);
  // v6.7: 🔌 Inject-Knopf (Modal)
  const ibtn = content.querySelector(".opb-inject-btn");
  if (ibtn) ibtn.onclick = () => opbModalInject();
  // v6.2: 📋 Kopieren (Plaintext-Block; Fallback für Insecure Context)
  const cbtn = content.querySelector(".opb-copy-btn");
  if (cbtn) {
    opbBindCopyButton(cbtn,
      () => opbBuildPlantText(opbModal.hass, opbModal.species, opbModal.lang,
        opbModal.translations), t);
  }
}

/* v6: force=true überspringt den Cache-Lookup komplett ("Neu übersetzen").
   Gleicher Pfad wie die Detailansicht – keine Doppel-Logik.
   v6.2: TEIL-Cache-Eintrag (partial) – sowohl der Übersetzen-Button ALS AUCH
   ⟳-Force verwerfen nicht alles, sondern fordern NUR die fehlenden Care-
   Felder nach (Stufe 2 gezielt; vorhandene Übersetzungen bleiben erhalten). */
function opbModalTranslate(force) {
  if (!opbModal || opbModal.translating) {
    console.debug("[openplantbook] Modal-Übersetzung ignoriert (läuft bereits / kein Modal).");
    return;
  }
  const hass = opbModal.hass, pid = opbModal.species, lang = opbModal.lang;
  const key = pid + "|" + lang;
  const hit = (opbCacheLoad().translations || {})[key];
  const fresh = !!(hit && opbCacheFresh(hit, 30)); // Default 30 Tage (Modal kennt keine Config)
  const partial = !!(fresh && hit.partial);
  if (!force && fresh && !partial) {
    opbModal.translations = hit.map || {};
    opbModal.transFromCache = true; // v6.7: Cache-Badge (⟳ ist immer sichtbar)
    opbApplyNamesToLibrary(pid, lang); // e.display nachziehen (falls nicht renamed)
    opbModal.error = false;
    opbModal.errorCode = null;
    opbRenderModal();
    return;
  }
  opbModal.translating = true;
  opbModal.error = false;
  opbModal.errorCode = null; // v6.7
  console.debug("[openplantbook] Modal-Übersetzung start: " + pid + "|" + lang
    + (force ? " (force)" : "") + (partial ? " (partial)" : ""));
  // v6.3 (C2): Render-Fehler dürfen den busy-State nie hängen lassen
  try { opbRenderModal(); } catch (e) {
    console.debug("[openplantbook] Modal-Render-Fehler vor Übersetzung:", e);
  }
  const agent = opbModal.config && opbModal.config.agent;
  const task = partial
    ? opbWithTimeout(opbCompleteTranslation(hass, pid, lang, { agent: agent }),
        OPB_TR_TIMEOUT_MS, "modal")
    : opbWithTimeout(
        opbTranslateCareTolerant(hass, pid, lang, { agent: agent }), // zweistufig (v5)
        OPB_TR_TIMEOUT_MS, "modal")
        .then((r) => {
          opbStoreTranslation(pid, lang, r, Object.keys(opbCareSourceTexts(hass, pid)));
          return r;
        });
  task.then((r) => {
      if (!opbModal || opbModal.species !== pid) return;
      opbModal.transFromCache = partial; // v6.2: Teile stammen evtl. aus dem Cache
      if (r && r.map && Object.keys(r.map).length) opbModal.translations = r.map;
    })
    .catch((e) => {
      console.warn("[openplantbook] Modal-Übersetzung fehlgeschlagen:", e);
      if (opbModal && opbModal.species === pid) {
        opbModal.error = true;
        opbModal.errorCode = (e && e.code === "timeout") ? "timeout" : null; // v6.7
      }
    })
    .finally(() => {
      // v6.3 (C2): busy-Flag IMMER zurücksetzen – Re-Klick nach Fehler möglich
      if (!opbModal || opbModal.species !== pid) return;
      opbModal.translating = false;
      try { opbRenderModal(); } catch (e) {
        console.debug("[openplantbook] Modal-Render-Fehler nach Übersetzung:", e);
      }
    });
}

/* v6.7: 🔌 Inject (Modal): Übersetzt die Care-Texte der geöffneten Pflanze
   in die Modal-Sprache (Cache → KI) und injiziert sie über den Care-
   Injector in die Flower-Cards (plant.*-Entitäten mit care_*-Attributen).
   Sprache = Laufzeit-Dropdown. Feedback: getroffene Entitäten. */
function opbModalInject() {
  if (!opbModal) return;
  if (opbModal.injectBusy || opbModal.translating) {
    console.debug("[openplantbook] Modal-Inject ignoriert (Inject/Übersetzung läuft).");
    return;
  }
  const hass = opbModal.hass, pid = opbModal.species, lang = opbModal.lang;
  const t = OPB_I18N[opbResolveLang(hass, lang)] || OPB_I18N.en;
  opbModal.injectBusy = true;
  opbModal.injectMsg = null;
  try { opbRenderModal(); } catch (e) { /* Render-Fehler ≠ Inject-Fehler */ }
  opbInjectCare(hass, pid, lang, {
    agent: opbModal.config && opbModal.config.agent,
  }).then((res) => {
    if (!opbModal || opbModal.species !== pid) return;
    opbModal.injectBusy = false;
    const ver = opbInjectVerifyPath(hass, res);
    console.debug("[openplantbook] Inject-Verify: " + pid + "|" + lang, ver);
    opbModal.injectMsg = { ok: true, ts: Date.now(), text: opbInjectDoneText(t, res),
      sub: res.entities.length ? (ver.pathOk ? t.injectPathOk : t.injectPathBad) : "" };
    opbModal.transFromCache = res.src === "cache"; // Badge nachziehen
    if (res.map && Object.keys(res.map).length) opbModal.translations = res.map;
    opbRenderModal();
    opbScheduleModalInjectClear(pid);
  }).catch((e) => {
    console.warn("[openplantbook] Modal-Inject fehlgeschlagen:", e);
    if (!opbModal || opbModal.species !== pid) return;
    opbModal.injectBusy = false;
    opbModal.injectMsg = { ok: false, ts: Date.now(), text: opbInjectFailText(t, e) };
    opbRenderModal();
    opbScheduleModalInjectClear(pid);
  });
}

let opbInjectMsgTimer = null; // v6.7: Modal-Feedback automatisch ausblenden
function opbScheduleModalInjectClear(pid) {
  if (opbInjectMsgTimer) clearTimeout(opbInjectMsgTimer);
  opbInjectMsgTimer = setTimeout(() => {
    opbInjectMsgTimer = null;
    if (opbModal && opbModal.species === pid && opbModal.injectMsg) {
      opbModal.injectMsg = null;
      try { opbRenderModal(); } catch (e) { /* egal */ }
    }
  }, OPB_INJECT_MSG_MS + 500);
}

function opbOpenModal(hass, species, cfg) {
  opbCloseModal();
  cfg = cfg || {};
  opbModal = {
    hass: hass, species: species,
    // v6.2: AUFGELÖSTE Sprache – Cache-Keys ("pid|lang") dürfen nie "auto"
    // enthalten, sonst finden Übersetzungen/Namen nie wieder zusammen
    lang: opbResolveLang(hass, opbEffectiveLang(cfg)),
    config: cfg,
    translations: {}, translating: false, error: false,
    errorCode: null, // v6.7: "timeout" → sichtbare Zeitüberschreitungs-Meldung
    transFromCache: false, // v6: aktuelle Übersetzung stammt aus dem Cache?
    injectBusy: false, injectMsg: null, // v6.7: 🔌 Inject-Status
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
    this._trFromCache = {};    // v6.7: pid|lang → Übersetzung kam aus dem Cache (Badge)
    this._injectBusy = null;   // v6.7: key, dessen 🔌-Inject gerade läuft
    this._injectMsg = null;    // v6.7: Inject-Feedback {key, ok, text, ts}
    this._injectMsgTimer = null;
    this._trErrCode = null;    // v6.7: "timeout" → sichtbare Zeitüberschreitungs-Meldung
    this._cacheClearArmed = false; // v6: zweistufige Bestätigung "🗑 Cache löschen"
    this._cacheClearTimer = null;
    this._langOptsSig = null;    // v6.2: Dropdown-Optionen nur bei echter Änderung neu bauen
    this._searchErr = null;   // v6.3: Fehler der letzten Suche (sichtbar + Retry)
    this._rlMsg = false;      // v6.5: Rate-Limit-Hinweis aktiv (dezent, blau)
    this._rlTimer = null;     // v6.5: Auto-Retry nach Cooldown-Ablauf
    this._libStatus = null;   // v6.5: Kurz-Meldung nach Bibliotheks-Import
    this._shortQuery = false; // v6.3: Query < OPB_ALIAS_MIN_LEN → kein API-Call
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
    opbInjectMaybe(this, hass); // v6.4: Care-Text-Injector für Flower-Cards
    opbSyncMaybe(this, hass); // v6.8: Server-Cache-Sync (opb_cache)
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
    this.shadowRoot.innerHTML = `
      <style>
        ${OPB_CSS}
        .card { background: var(--ha-card-background, var(--card-background-color, #fff));
          border-radius: var(--ha-card-border-radius, 12px);
          box-shadow: var(--ha-card-box-shadow, 0 2px 6px rgba(0,0,0,.15));
          padding: 16px; color: var(--primary-text-color, #000); }
        .opb-head { font-size: 1.1em; font-weight: 600; margin-bottom: 10px;
          display: flex; align-items: center; justify-content: space-between; gap: 8px;
          flex-wrap: wrap; }
        .opb-head-right { display: flex; align-items: center; gap: 6px;
          flex-wrap: wrap; justify-content: flex-end; min-width: 0; }
        .opb-lang { border: 1px solid rgba(128,128,128,.4); border-radius: 6px;
          background: transparent; color: inherit; font-size: .8em; padding: 2px 4px;
          cursor: pointer; flex: none; max-width: 100%; }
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
          cursor: pointer; white-space: nowrap; display: inline-flex; align-items: center;
          gap: 4px; }
        .opb-refresh svg { display: block; flex: none; }
        /* v6.5: Rate-Limit-Hinweis – dezent blau (kein Fehler-Orange) */
        .opb-rl-hint { color: #2196f3; font-size: .9em; }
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
          opacity: .8; line-height: 1; display: inline-flex; align-items: center; }
        .opb-lib-up:hover, .opb-lib-del:hover { opacity: 1; }
        .opb-lib-up svg { display: block; }
        .opb-lib-refresh-all { display: inline-flex; align-items: center; gap: 4px; }
        .opb-lib-refresh-all svg { display: block; flex: none; }
        /* v6.5: Export/Import-Knöpfe + Import-Statusmeldung */
        .opb-lib-head-actions { display: inline-flex; gap: 4px; }
        .opb-lib-export, .opb-lib-import { border: 1px solid rgba(128,128,128,.4);
          border-radius: 6px; background: transparent; color: inherit; font-size: .85em;
          padding: 2px 7px; cursor: pointer; white-space: nowrap; opacity: .85; }
        .opb-lib-export:hover, .opb-lib-import:hover { opacity: 1; border-color: #2196f3; }
        .opb-lib-status { color: #2196f3; font-size: .85em; padding: 2px 10px; }
      </style>
      <div class="card">
        <div class="opb-head">
          <span>🌿 ${title}</span>
          <span class="opb-head-right">
            <button class="opb-favtab fav" title="${opbEsc(t.favorites)}">⭐</button>
            <button class="opb-favtab lib" title="${opbEsc(t.library)}">${"🌱"}</button>
            <button class="opb-cache-clear" title="${opbEsc(t.cacheClear)}">🗑</button>
            <select class="opb-lang" title="${opbEsc(t.langTitle)}">${opbLangSelectHtml(this._hass, this._config)}</select>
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
      // v6.6: Beim Wechsel IN die Bibliothek einmal aus den Server-Entitäten
      // nachsehen (falls der letzte hass-Push die Entitäten noch nicht kannte)
      if (this._view !== "library" && this._hass) opbLibrarySeed(this._hass);
      this._view = this._view === "library" ? "search" : "library";
      this._selected = null;
      this._render();
    };

    // Sprach-Dropdown zur Laufzeit; die Wahl persistiert in localStorage
    // (opb_wiki_lang). Die Config `language` (YAML) bleibt UNBERÜHRT – sie
    // ist der DEFAULT für den Auto-Modus.
    // v6.2.1: „🌐 Auto“ = Systemsprache folgen UND gespeicherte Wahl löschen
    // (ersetzt die entfernte Option „⚙ Config folgen“); eine explizite
    // Sprachwahl gewinnt, bis wieder „Auto“ gewählt wird.
    const langSel = this.shadowRoot.querySelector(".opb-lang");
    langSel.onchange = (e) => {
      const v = e.target.value;
      if (v === "auto") {
        opbClearSavedLang(); // → Config-Wert bzw. System-Sprache wirkt wieder
      } else {
        opbSaveLang(v);
      }
      this._trTried = {}; // ggf. andere effektive Sprache → Übersetzungen neu erlauben
      this._injectMsg = null; // v6.7: altes Inject-Feedback (andere Sprache) stirbt
      if (opbModal) {
        opbModal.lang = opbResolveLang(this._hass, opbEffectiveLang(this._config));
        opbModal.translations = {};
        opbModal.error = false;
        opbModal.errorCode = null; // v6.7
        opbModal.transFromCache = false; // v6: neue Sprache → kein ⟳-Zustand
        opbModal.injectMsg = null; // v6.7
        opbRenderModal();
      }
      this._render();
    };
    // v6.2.1: Nach dem Schließen des Dropdowns ein ausstehendes Options-
    // Update nachziehen (während Fokus/offen deferred – Anti-Flicker)
    langSel.addEventListener("focusout", () => {
      setTimeout(() => this._render(), 0);
    });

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
      this._injectBusy = null; this._injectMsg = null; this._trErrCode = null; // v6.7
      this._searchErr = null; this._shortQuery = false; // v6.3
      this._render();
    };
  }

  _onInput(e) {
    this._query = e.target.value;
    this._selected = null;
    this._cached = null;
    this._cachedKey = null;
    this._searchErr = null; // v6.3: alter Fehler stirbt mit neuer Eingabe
    this._rlMsg = false; // v6.5: Rate-Limit-Hinweis stirbt mit neuer Eingabe
    if (this._rlTimer) { clearTimeout(this._rlTimer); this._rlTimer = null; }
    clearTimeout(this._timer);
    if (!this._query.trim()) {
      this._searching = false;
      this._shortQuery = false;
      this._render();
      return;
    }
    // v6.3 (B2): Debounce (~400 ms) bleibt; der Mindestlängen-Guard (3 Zeichen
    // gegen API-400) sitzt bewusst in _doSearch – dorthin gehört die Suche.
    this._render();
    this._timer = setTimeout(() => this._doSearch(this._query), 400);
  }

  _doSearch(q, force) {
    q = String(q || "").trim();
    if (!q) return;
    const key = q.toLowerCase();
    this._searchErr = null; // v6.3: alter Fehler stirbt mit neuem Suchversuch
    // 1) Cache prüfen → API-Sparung
    if (!force) {
      const cache = opbCacheLoad();
      const entry = (cache.searches || {})[key];
      if (opbCacheFresh(entry, opbCacheDays(this._config))) {
        this._cached = entry;
        this._cachedKey = key;
        this._shortQuery = false;
        this._searching = false;
        this._render();
        return;
      }
    }
    // v6.3 (B1/B2): API-Grenze – Aliasse < 3 Zeichen lehnt die API mit 400 ab.
    // Kurze Queries werden NIE gesendet; lokale Treffer + Hinweis bleiben.
    if (q.length < OPB_ALIAS_MIN_LEN) {
      this._shortQuery = true;
      this._cached = null;
      this._cachedKey = null;
      this._searching = false;
      this._render();
      return;
    }
    this._shortQuery = false;
    // v6.5: Rate-Limit-Cooldown aktiv → KEIN API-Call (würde nur 429 liefern).
    // Dezenten Hinweis zeigen + nach Ablauf automatisch erneut suchen.
    if (opbRLActive()) {
      this._searching = false;
      this._rlMsg = true;
      this._rlRetry();
      this._render();
      return;
    }
    this._rlMsg = false;
    // 2) Suche über die Integration (Antwort kommt als Sensor-State zurück)
    const sr = this._hass.states[OPB_SEARCH];
    this._pendingHash = opbSearchHash(sr);
    this._cached = null;
    this._cachedKey = key;
    this._searching = true;
    this._render();
    // v6.3 (B3): Service-Fehler sichtbar + Retry – niemals Endlos-"Suche läuft…"
    // (400/TypeError/Rate-Limit aus der Integration landen hier als Rejection).
    const self = this;
    let p;
    try {
      p = this._hass.callService(OPB_DOMAIN, "search", { alias: q });
    } catch (e) {
      console.warn("[openplantbook] Suche konnte nicht gestartet werden:", e);
      self._searching = false;
      if (opbRLError(e)) { // v6.5: Rate-Limit → Cooldown scharf + Auto-Retry
        self._rlMsg = true;
        self._rlRetry();
      } else {
        self._searchErr = (e && e.message) || String(e);
      }
      self._render();
      return;
    }
    if (p && p.catch) {
      p.catch((err) => {
        console.warn("[openplantbook] Suche fehlgeschlagen (Alias „" + q + "“):",
          (err && (err.message || err)) || err);
        if (self._cachedKey !== key) return; // bereits ein neuerer Suchlauf aktiv
        self._searching = false;
        if (opbRLError(err)) { // v6.5: Rate-Limit → Cooldown scharf + Auto-Retry
          self._rlMsg = true;
          self._rlRetry();
        } else {
          self._searchErr = (err && err.message) || String(err);
        }
        self._render();
      });
    }
  }

  /* v6.5: Suche automatisch wiederholen, sobald der Rate-Limit-Cooldown abgelaufen
     ist (dezent: kein orange-farbener Fehler-Block, sondern blauer Hinweis +
     timergestützter Retry). */
  _rlRetry() {
    if (this._rlTimer) clearTimeout(this._rlTimer);
    const wait = Math.max(1000, opbRLUntil - Date.now() + 500);
    this._rlTimer = setTimeout(() => {
      this._rlTimer = null;
      if (opbRLActive()) { this._rlRetry(); return; }
      this._doSearch(this._query);
    }, wait);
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
      // v6.3 (C1): Anzeigename zur Render-Zeit über opbLibDisplayName auflösen
      // (names-Cache/Bibliothek der UI-Sprache – wie in Bibliothek/Favoriten);
      // API-Name (EN) bleibt der Fallback, solange nichts für die pid hinterlegt ist
      const resolved = opbLibDisplayName(pid, langR);
      const name = (resolved && resolved !== pid) ? resolved : (results[pid] || pid);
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

  /* v6.7.1: Ersetzt den Ergebnislisten-HTML OHE den Scrollpunkt zu verlieren
     – und Überspringt den Rebuild, wenn sich der Inhalt NICHT geändert hat.
     Hintergrund: `set hass` löst bei jeder HA-Zustandsänderung _render() aus;
     bei häufig ändernden Sensoren wurde die Bibliotheksliste dadurch mehrmals
     pro Sekunde neu aufgebaut und der Scroll sprang nach oben zurück. */
  _setResultsHtml(html) {
    const el = this.shadowRoot.querySelector(".opb-results");
    if (!el) return;
    if (el.__opbHtml === html) return; // unverändert → kein Rebuild, Scroll bleibt
    // v6.7.1: Scrollpositionen VOR dem Rebuild sichern – der eigentliche
    // Scroller ist oft das INNERE .opb-history-Container-Element
    // (Bibliothek/Favoriten/Verlauf), nicht .opb-results selbst.
    const inner = el.querySelector(".opb-history");
    const outerTop = el.scrollTop || 0;
    const innerTop = inner ? (inner.scrollTop || 0) : 0;
    el.innerHTML = html;
    el.__opbHtml = html;
    const inner2 = el.querySelector(".opb-history");
    if (innerTop > 0 && inner2) {
      const maxInner = Math.max(0, inner2.scrollHeight - inner2.clientHeight);
      inner2.scrollTop = Math.min(innerTop, maxInner);
    }
    if (outerTop > 0) {
      const maxOuter = Math.max(0, el.scrollHeight - el.clientHeight);
      el.scrollTop = Math.min(outerTop, maxOuter);
    }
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
      + '<span class="opb-lib-head-actions">'
      + '<button class="opb-lib-export" title="' + opbEsc(t.exportLib) + '">⬇ ' + opbEsc(t.exportLib) + "</button>"
      + '<button class="opb-lib-import" title="' + opbEsc(t.importLib) + '">⬆ ' + opbEsc(t.importLib) + "</button>"
      + "</span>"
      + (pids.length ? '<button class="opb-lib-refresh-all">' + OPB_SVG_REFRESH + "<span>" + opbEsc(t.updateAll) + "</span></button>" : "")
      + "</div>";
    if (this._libStatus) {
      html += '<div class="opb-lib-status">' + opbEsc(this._libStatus) + "</div>";
    }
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
        + '<button class="opb-lib-up" title="' + opbEsc(t.update) + '">' + OPB_SVG_REFRESH + "</button>"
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
    // v6.5: force=true → erzwungener Neuladefetch (cache: false)
    container.querySelectorAll(".opb-lib-up").forEach((btn) => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        opbLibraryRefresh(self._hass, [btn.closest(".opb-lib-item").dataset.pid], true);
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
    // Global "⟳ Alle aktualisieren" (v6.5: force=true)
    const allBtn = container.querySelector(".opb-lib-refresh-all");
    if (allBtn) {
      allBtn.onclick = () => {
        const lib = opbCacheLoad().library || {};
        opbLibraryRefresh(self._hass, Object.keys(lib), true);
        self._render();
      };
    }
    // v6.5: Export/Import – geräteübergreifende Datenübernahme
    const expBtn = container.querySelector(".opb-lib-export");
    if (expBtn) expBtn.onclick = () => opbExportLibrary(self._hass, self);
    const impBtn = container.querySelector(".opb-lib-import");
    if (impBtn) impBtn.onclick = () => opbPickImportFile(self);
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
    if (this._trBusy === key) {
      // v6.3 (C2): Doppelklick während eines Laufs ist harmlos – Diagnose bleibt
      console.debug("[openplantbook] Übersetzung für " + key + " läuft bereits – Klick ignoriert.");
      return;
    }
    const cache = opbCacheLoad();
    const hit = (cache.translations || {})[key];
    const fresh = !!(hit && opbCacheFresh(hit, opbCacheDays(this._config)));
    if (!force && fresh && !hit.partial) {
      // Kompletter, frischer Cache-Treffer → ohne Request anzeigen
      this._transMap[key] = hit.map || {};
      this._trErrKey = null;
      this._trErrCode = null;
      this._trFromCache[key] = true; // v6.7: Cache-Badge (⟳ ist immer sichtbar)
      opbApplyNamesToLibrary(pid, lang); // e.display nachziehen (falls nicht renamed)
      this._render();
      return;
    }
    this._trBusy = key;
    this._trErrKey = null;
    this._trErrCode = null; // v6.7
    console.debug("[openplantbook] Übersetzung start: " + key
      + (force ? " (force)" : "") + (fresh && hit.partial ? " (partial)" : ""));
    // v6.3 (C2): Render-Fehler dürfen das busy-Flag NIEMALS hängen lassen –
    // der Reset passiert im finally; Re-Klick nach Fehler/Abort ist möglich.
    try { this._render(); } catch (e) {
      console.debug("[openplantbook] Render-Fehler vor Übersetzungsstart:", e);
    }
    try {
      let r;
      if (fresh && hit.partial) {
        // v6.2: TEIL-Übersetzung im Cache → Übersetzen-Button UND ⟳-Force
        // brechen nicht alles weg, sondern fordern NUR die fehlenden Care-
        // Felder nach (Stufe 2 gezielt; Vorhandenes bleibt erhalten)
        r = await opbWithTimeout(
          opbCompleteTranslation(this._hass, pid, lang, { agent: this._config.agent }),
          OPB_TR_TIMEOUT_MS, "wiki");
        this._trFromCache[key] = true; // Teile stammen aus dem Cache
      } else {
        r = await opbWithTimeout(
          opbTranslateCareTolerant(this._hass, pid, lang, { agent: this._config.agent }), // zweistufig (v5)
          OPB_TR_TIMEOUT_MS, "wiki");
        // v6.2: expected-Felder mitgeben → LLM liefert nur Namen = partial
        // (statt "fertig") → UI-Hinweis + gezielter Nach-Forder
        opbStoreTranslation(pid, lang, r, Object.keys(opbCareSourceTexts(this._hass, pid)));
        this._trFromCache[key] = false; // v6.7: frisches Ergebnis (kein Cache)
      }
      this._transMap[key] = (r && r.map) || {};
      console.debug("[openplantbook] Übersetzung fertig: " + key);
    } catch (e) {
      // Nie stillschweigend: Original bleibt sichtbar + Statusmeldung (i18n)
      console.warn("[openplantbook] Übersetzung fehlgeschlagen:", e);
      this._trErrKey = key;
      this._trErrCode = (e && e.code === "timeout") ? "timeout" : null; // v6.7
    } finally {
      // v6.3 (C2): busy-Flag IMMER zurücksetzen (nur wenn es noch diesem Lauf
      // gehört) – kein "Haken" mehr, Re-Klick nach Fehler ist immer möglich.
      if (this._trBusy === key) this._trBusy = null;
      try { this._render(); } catch (e) {
        console.debug("[openplantbook] Render-Fehler nach Übersetzung:", e);
      }
    }
  }

  /* v6.7: 🔌 Inject (Detailansicht): Care-Texte in die UI-Sprache übersetzen
     (Cache → KI) und über den Care-Injector in die Flower-Cards
     (plant.*-Entitäten mit care_*-Attributen) spiegeln. Feedback: welche
     Entitäten getroffen wurden (z. B. plant.geldbaum_mama). */
  async _injectNow(pid, lang) {
    const key = pid + "|" + lang;
    if (this._injectBusy === key || this._trBusy === key) {
      console.debug("[openplantbook] Inject ignoriert (läuft bereits): " + key);
      return;
    }
    const t = opbGetT(this._hass, opbEffectiveLang(this._config));
    this._injectBusy = key;
    this._injectMsg = null;
    try { this._render(); } catch (e) { /* Render-Fehler ≠ Inject-Fehler */ }
    try {
      const res = await opbInjectCare(this._hass, pid, lang, {
        agent: this._config.agent,
        cacheDays: opbCacheDays(this._config),
      });
      if (this._injectBusy !== key) return; // zwischenzeitlich beendet?
      const ver = opbInjectVerifyPath(this._hass, res);
      console.debug("[openplantbook] Inject-Verify: " + key, ver);
      this._injectMsg = { key: key, ok: true, ts: Date.now(),
        text: opbInjectDoneText(t, res),
        sub: res.entities.length ? (ver.pathOk ? t.injectPathOk : t.injectPathBad) : "" };
      this._trFromCache[key] = res.src === "cache"; // Badge nachziehen
      if (res.map && Object.keys(res.map).length) this._transMap[key] = res.map;
      console.info("[openplantbook] Inject fertig: " + key
        + " → " + (res.entities.join(", ") || "(keine Flower-Card-Entität)"));
    } catch (e) {
      console.warn("[openplantbook] Inject fehlgeschlagen (" + key + "):", e);
      this._injectMsg = { key: key, ok: false, ts: Date.now(),
        text: opbInjectFailText(t, e) };
    } finally {
      if (this._injectBusy === key) this._injectBusy = null;
      try { this._render(); } catch (e2) {
        console.debug("[openplantbook] Render-Fehler nach Inject:", e2);
      }
      this._scheduleInjectMsgClear();
    }
  }

  /* v6.7: Inject-Feedback nach ~15 s automatisch ausblenden */
  _scheduleInjectMsgClear() {
    const self = this;
    if (this._injectMsgTimer) clearTimeout(this._injectMsgTimer);
    this._injectMsgTimer = setTimeout(() => {
      self._injectMsgTimer = null;
      self._injectMsg = null;
      try { self._render(); } catch (e) { /* egal */ }
    }, OPB_INJECT_MSG_MS + 500);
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
    // v6.2.1: Sprach-Dropdown: Titel erklärt die Priorität; Optionen nur bei
    // ECHTER Änderung neu gebaut – NIE, solange das Dropdown Fokus/offen hat
    // (Anti-Flicker; deferred bis focusout, dann nachgezogen)
    const langSelEl = this.shadowRoot.querySelector(".opb-lang");
    if (langSelEl) {
      opbLangSelSync(langSelEl, this._hass, this._config, t,
        this.shadowRoot.activeElement === langSelEl);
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
      // v6.2: Cache-Keys NUR mit AUFGELÖSTER Sprache ("auto" nie als Key –
      // sonst landen Übersetzungen unter pid|auto und werden nie gefunden)
      const langR = opbResolveLang(this._hass, eff);
      const key = pid + "|" + langR;
      const st = this._hass.states[opbEntityId(pid)];
      const libSnap = opbLibraryGet(pid);
      // translate_auto (Opt-in, Default aus): einmalig, wenn Daten vorhanden
      if (this._config.translate_auto && st && !this._transMap[key]
          && this._trBusy !== key && !this._trTried[key]) {
        this._trTried[key] = true;
        this._translate(pid, langR);
      }
      // v6.2: Partial-Hinweis aus dem Cache (fehlende Care-Felder)
      const trEntry = (opbCacheLoad().translations || {})[key];
      const partialMissing = (trEntry && trEntry.partial && Array.isArray(trEntry.missing))
        ? trEntry.missing : [];
      // v6.3 (A3): frischer Cache-Treffer der UI-Sprache SOFORT anwenden – der
      // Sprachwechsel braucht keinen Buttondruck; EN-Original bleibt der harte
      // permanente Fallback. ⟳-Status (Cache-Herkunft) wird mitgezogen.
      let shownMap = this._transMap[key] || null;
      if (!shownMap && trEntry && opbCacheFresh(trEntry, opbCacheDays(this._config))
          && trEntry.map && Object.keys(trEntry.map).length) {
        shownMap = trEntry.map;
        this._trFromCache[key] = true;
      }
      resultsEl.style.display = "none";
      statusEl.style.display = "none";
      detailEl.style.display = "block";
      detailEl.innerHTML =
        '<button class="opb-back">' + opbEsc(t.back) + '</button>' +
        opbDetailHtml(this._hass, pid, eff, {
          translations: shownMap,
          translating: this._trBusy === key,
          error: this._trErrKey === key,
          errorCode: this._trErrCode, // v6.7: "timeout" → Sondermeldung
          // v6.7: ⟳ ist immer sichtbar; transFromCache steuert nur das Badge
          transFromCache: !!this._trFromCache[key],
          partialMissing: partialMissing,
          // v6.7: 🔌 Inject in die Flower-Cards (Auto: wenn Injector geladen;
          // inject_button: true/false erzwingt/verbirgt den Knopf)
          injecting: this._injectBusy === key,
          injectMsg: (this._injectMsg && this._injectMsg.key === key)
            ? this._injectMsg : null,
          onInject: (this._config.inject_button === true
              || (this._config.inject_button !== false
                  && !!window.__openplantbookCareInjector))
            ? () => this._injectNow(pid, langR) : null,
          showCopy: this._config.show_copy_button !== false, // v6.2 (Default an)
          onTranslate: () => this._translate(pid, langR),
          onCopy: () => opbBuildPlantText(this._hass, pid, langR, this._transMap[key] || {}),
        }, libSnap);
      detailEl.querySelector(".opb-back").onclick = () => {
        this._selected = null;
        this._render();
      };
      const trBtn = detailEl.querySelector(".opb-tr-btn:not(.opb-tr-force)");
      if (trBtn) trBtn.onclick = () => this._translate(pid, langR);
      // v6.7: ⟳ "Neu übersetzen" (force – ignoriert den Cache) – immer sichtbar
      const trF = detailEl.querySelector(".opb-tr-force");
      if (trF) trF.onclick = () => this._translate(pid, langR, true);
      // v6.7: 🔌 Inject-Knopf (Detailansicht)
      const ijBtn = detailEl.querySelector(".opb-inject-btn");
      if (ijBtn) ijBtn.onclick = () => this._injectNow(pid, langR);
      // v6.2: 📋 Kopieren (Plaintext-Block; Fallback für Insecure Context)
      const cpBtn = detailEl.querySelector(".opb-copy-btn");
      if (cpBtn) {
        opbBindCopyButton(cpBtn,
          () => opbBuildPlantText(this._hass, pid, langR, this._transMap[key] || {}), t);
      }
      if (!st) opbFetch(this._hass, pid);
      return;
    }

    detailEl.style.display = "none";
    resultsEl.style.display = "block";

    // "⭐ Favoriten"-Tab aktiv → separate Favoritenliste (Bild + Name, Herz)
    if (this._view === "fav") {
      inputEl.style.display = "none";
      statusEl.style.display = "none";
      this._setResultsHtml(this._favoritesHtml(t)); // v6.7.1: Scroll-Schutz
      this._bindFavorites(resultsEl);
      return;
    }

    // "🌱 Bibliothek"-Tab aktiv (v4) → Bibliotheksliste
    if (this._view === "library") {
      inputEl.style.display = "none";
      statusEl.style.display = "none";
      this._setResultsHtml(this._libraryHtml(t)); // v6.7.1: Scroll-Schutz
      this._bindLibrary(resultsEl);
      return;
    }

    inputEl.style.display = "";
    statusEl.style.display = "";

    const q = this._query.trim();

    // Kein Suchbegriff → Verlauf anzeigen (nur Suchbegriffe, v4)
    if (!q) {
      statusEl.innerHTML = "";
      this._setResultsHtml(this._historyHtml(t)); // v6.7.1: Scroll-Schutz
      this._bindHistory(resultsEl);
      return;
    }

    // LOKAL-ZUERST: Bibliothek als Suchindex (Anzeigename, common_names,
    // botanischer Name; case-insensitive Substring)
    const localPids = opbLibrarySearch(opbCacheLoad().library, q);
    const entry = (this._cached && this._cachedKey === q.toLowerCase()) ? this._cached : null;
    const results = entry ? (entry.results || {}) : {};

    statusEl.innerHTML = "";
    if (this._rlMsg) {
      // v6.5: Rate-Limit-Pause – dezent (blau), Auto-Retry läuft im Hintergrund
      statusEl.innerHTML = '<span class="opb-rl-hint">⏳ ' + opbEsc(t.rateLimited) + "</span>";
    } else if (this._searchErr) {
      // v6.3 (B3): Service-Fehler sichtbar + Retry – kein Endlos-"Suche läuft…"
      statusEl.innerHTML = '<span class="opb-search-err">⚠ ' + opbEsc(t.searchFail)
        + "</span>" + '<button class="opb-refresh">' + OPB_SVG_REFRESH
        + '<span>' + opbEsc(t.retry) + "</span></button>";
      const rb = statusEl.querySelector(".opb-refresh");
      if (rb) rb.onclick = () => this._doSearch(this._query, true);
    } else if (this._searching) {
      statusEl.innerHTML = "<span>" + opbEsc(t.searching) + "</span>";
    } else if (this._shortQuery) {
      // v6.3 (B1): Query < 3 Zeichen → API lehnt ab (400); lokale Treffer stehen
      statusEl.innerHTML = "<span>" + opbEsc(t.shortQuery) + "</span>";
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
      if (this._searching || this._searchErr || this._shortQuery) {
        this._setResultsHtml(""); // v6.7.1: Scroll-Schutz
      } else {
        this._setResultsHtml('<div class="opb-loading">' +
          opbEsc(!sr || sr.state === "unknown" ? t.noEntity : t.hint) + '</div>');
      }
      return;
    }

    this._setResultsHtml(this._listHtml(results, localPids, t)); // v6.7.1: Scroll-Schutz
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

/* ═══════════════════ v6.2: Random-Modus (plant-card) ═══════════════════
 * Buchstabengewichte aus data/letter-frequencies.json (im Repo; Quelle: GBIF
 * Species API – 3800 von 72827 Plantae-Gattungen, Erstbuchstaben botanischer
 * Gattungsnamen). Top: C/P/S/A, Schlusslichter: Q/Y/X/Z – so landet die
 * Zufallsbuchstaben-Wahl dort, wo die meisten Gattungen starten (mehr
 * Trefferchance). ALLE Random-Optionen sind OPT-IN: plant_mode default
 * "fixed" = exakt das bisherige Verhalten (kein Roll, keine State-Writes).
 * v6.3: Die API verlangt Aliasse >= 3 Zeichen – der Roll baut aus dem
 * Buchstaben einen gültigen Alias (Buchstabe + 2 gewichtete Folgezeichen,
 * s. data/alias-continuations.json / OPB_ALIAS_PAIRS unten). */

/* Gewichte in % (Summe ≈ 99.99; Rundung fällt auf den letzten Buchstaben). */
const OPB_LETTER_WEIGHTS = {
  A: 8.63, B: 4.63, C: 12.47, D: 5.53, E: 5.03, F: 1.55, G: 4.32, H: 5.61,
  I: 0.92, J: 0.84, K: 1.39, L: 5.05, M: 5.26, N: 3.29, O: 2.50, P: 11.45,
  Q: 0.05, R: 3.53, S: 8.71, T: 5.71, U: 0.45, V: 1.05, W: 1.03, X: 0.39,
  Y: 0.18, Z: 0.42,
};
const OPB_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K",
  "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z"];

/* v6.3: GÜLTIGE Random-Aliasse – die API lehnt Aliasse unter 3 Zeichen mit
   400 ab (verifiziert über das öffentliche OpenAPI-Schema /api/schema/
   "minimum 3 characters" + Live-Logs). Aufbau: gezogener Buchstabe + 2
   gewichtete Folgezeichen aus echten GBIF-Gattungsnamen
   (data/alias-continuations.json, Sample 9139 – gleiche Quelle wie
   OPB_LETTER_WEIGHTS). Fallback: globale Top-Paare, zuletzt "ae" – das
   Ergebnis ist IMMER >= OPB_ALIAS_MIN_LEN und nur [a-z]. `rng` injizierbar
   (Tests). */
const OPB_ALIAS_PAIRS = {
  A: [["nt", 35], ["cr", 35], ["na", 28], ["nd", 24], ["st", 22]],
  B: [["ra", 45], ["ry", 30], ["ar", 29], ["or", 14], ["ot", 14]],
  C: [["al", 98], ["ha", 75], ["hl", 60], ["or", 48], ["ar", 43]],
  D: [["ic", 59], ["ip", 47], ["is", 35], ["en", 28], ["ia", 22]],
  E: [["pi", 36], ["ry", 28], ["ri", 27], ["ch", 23], ["nd", 21]],
  F: [["la", 9], ["er", 9], ["or", 9], ["is", 7], ["al", 7]],
  G: [["lo", 40], ["on", 31], ["ym", 29], ["ra", 24], ["al", 20]],
  H: [["et", 39], ["el", 37], ["al", 33], ["yd", 32], ["yp", 31]],
  I: [["so", 17], ["ri", 7], ["sc", 6], ["ch", 5], ["sa", 5]],
  J: [["un", 8], ["on", 5], ["an", 5], ["ur", 4], ["oh", 3]],
  K: [["in", 8], ["al", 7], ["er", 7], ["ol", 6], ["le", 5]],
  L: [["ep", 85], ["eu", 25], ["op", 16], ["ei", 14], ["in", 14]],
  M: [["ic", 55], ["on", 42], ["ac", 40], ["ar", 35], ["es", 26]],
  N: [["eo", 87], ["ot", 23], ["em", 22], ["an", 13], ["eu", 10]],
  O: [["rt", 23], ["rc", 16], ["ph", 14], ["xy", 11], ["do", 11]],
  P: [["se", 134], ["la", 67], ["hy", 64], ["ol", 59], ["le", 53]],
  Q: [["ue", 5], ["ua", 2], ["ui", 1], ["in", 1]],
  R: [["ho", 52], ["hi", 29], ["ha", 27], ["hy", 21], ["ei", 11]],
  S: [["ch", 100], ["te", 76], ["ar", 37], ["ph", 34], ["tr", 33]],
  T: [["ri", 128], ["et", 41], ["ra", 30], ["ha", 20], ["he", 16]],
  U: [["ro", 7], ["le", 5], ["ng", 4], ["nc", 4], ["ni", 3]],
  V: [["er", 12], ["an", 12], ["al", 10], ["it", 7], ["ol", 5]],
  W: [["ar", 12], ["il", 10], ["al", 6], ["et", 5], ["ol", 5]],
  X: [["er", 6], ["en", 6], ["an", 6], ["yl", 5], ["ip", 3]],
  Y: [["am", 4], ["ps", 3], ["ar", 1], ["an", 1], ["ol", 1]],
  Z: [["yg", 13], ["el", 4], ["os", 4], ["an", 4], ["oo", 4]],
};
const OPB_ALIAS_GLOBAL = [["ar", 264], ["al", 240], ["ri", 216], ["ol", 189], ["er", 178]];

function opbBuildRollAlias(letter, rng) {
  // v6.3: IMMER gültig – >= OPB_ALIAS_MIN_LEN Zeichen, nur [a-z], beginnt mit
  // dem gezogenen Buchstaben (pathologisch leere Eingabe → Basis "P", damit
  // selbst der Fallback die API-Mindestlänge erfüllt).
  const L = String(letter || "").trim().toUpperCase().slice(0, 1) || "P";
  let pairs = (OPB_ALIAS_PAIRS && OPB_ALIAS_PAIRS[L]) || null;
  if (!pairs || !pairs.length) pairs = OPB_ALIAS_GLOBAL;
  let total = 0;
  for (let i = 0; i < pairs.length; i++) total += (pairs[i][1] || 0);
  let pick = pairs[0] ? String(pairs[0][0]) : "ar";
  if (total > 0) {
    const r = (typeof rng === "function" ? rng() : Math.random()) * total;
    let acc = 0;
    for (let i = 0; i < pairs.length; i++) {
      acc += (pairs[i][1] || 0);
      if (r < acc) { pick = String(pairs[i][0]); break; }
    }
  }
  let alias = (L + pick).toLowerCase().replace(/[^a-z]/g, "");
  // Harte Garantie: Mindestlänge + nur [a-z] (API-seitige Validierung)
  if (alias.length < OPB_ALIAS_MIN_LEN) alias = (L + "ae").toLowerCase();
  return alias;
}

/* Modul-Flag für every_load: sig → Zeitstempel des letzten Rolls in DIESER
 * Seiten-Session (gegen Mehrfach-Rolls bei engem Takt/Element-Neubau). */
const OPB_PLANT_ROLLS = {};

/* Roll-Stand PRO KARTEN-CONFIG: {<config-sig>:{ts,day?,species,mode}} */
const OPB_PLANT_STATE_KEY = "opb_plantcard_state";

/* Gewichteter Buchstabe: kumulative Schwellen, Zufall aus [0,100).
 * `rng` injizierbar (Tests). */
function opbPickWeightedLetter(rng) {
  const r = (typeof rng === "function" ? rng() : Math.random()) * 100;
  let acc = 0;
  for (let i = 0; i < OPB_LETTERS.length; i++) {
    acc += OPB_LETTER_WEIGHTS[OPB_LETTERS[i]];
    if (r < acc) return OPB_LETTERS[i];
  }
  return OPB_LETTERS[OPB_LETTERS.length - 1];
}

/* Zufalls-Index 0..n-1 – NIEMALS n oder darüber (Math.random < 1; zusätzlich
 * geklammert, damit nie eine erfundene große Zahl entsteht). */
function opbRandInt(n, rng) {
  if (!(n > 0)) return 0;
  const r = (typeof rng === "function" ? rng() : Math.random());
  const i = Math.floor(r * n);
  return Math.min(n - 1, Math.max(0, i));
}

/* Ziel-Pflanze aus einem Suchergebnis ({pid:name,…}) wählen:
 * – len<=2 → Eintrag nehmen (History übersprungen)
 * – sonst frische Pids (nicht in History) bevorzugen – so wächst die eigene
 *   Bibliothek; wenn ALLE in der History → Wiederholung erlauben
 * – Index IMMER < len (Cap) */
function opbPickFromResults(results, historyPids, rng) {
  const pids = Object.keys(results || {});
  if (!pids.length) return null;
  if (pids.length <= 2) return pids[opbRandInt(pids.length, rng)];
  const hist = Array.isArray(historyPids) ? historyPids : [];
  const fresh = pids.filter((p) => hist.indexOf(p) < 0);
  const pool = fresh.length ? fresh : pids;
  return pool[opbRandInt(pool.length, rng)];
}

function opbPlantStateLoad() {
  try {
    const d = JSON.parse(localStorage.getItem(OPB_PLANT_STATE_KEY));
    return (d && typeof d === "object") ? d : {};
  } catch (e) { return {}; }
}
function opbPlantStateGet(sig) { return opbPlantStateLoad()[sig] || null; }
function opbPlantStateSet(sig, state) {
  try {
    const all = opbPlantStateLoad();
    all[sig] = state;
    localStorage.setItem(OPB_PLANT_STATE_KEY, JSON.stringify(all));
  } catch (e) {}
}
function opbPlantMode(cfg) {
  const m = String((cfg && cfg.plant_mode) || "fixed").toLowerCase();
  return ["fixed", "daily", "interval", "every_load"].indexOf(m) >= 0 ? m : "fixed";
}
function opbIntervalHours(cfg) {
  const n = parseFloat(cfg && cfg.interval_hours);
  return (Number.isFinite(n) && n > 0) ? n : 24; // Default 24
}
function opbMinRollMinutes(cfg) {
  const n = parseInt(cfg && cfg.min_roll_minutes, 10);
  return (Number.isFinite(n) && n >= 0) ? n : 10; // Default ~10
}
function opbLocalDayKey(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")
    + "-" + String(d.getDate()).padStart(2, "0");
}

/* Roll fällig? – state = {ts,day?,species,mode} aus opb_plantcard_state */
function opbPlantNeedRoll(mode, cfg, state, now, sig) {
  if (mode === "daily") {
    if (!state || typeof state.ts !== "number") return true;
    return state.day !== opbLocalDayKey(new Date(now));
  }
  if (mode === "interval") {
    if (!state || typeof state.ts !== "number") return true;
    return (now - state.ts) >= opbIntervalHours(cfg) * 3600000;
  }
  if (mode === "every_load") {
    const gap = opbMinRollMinutes(cfg) * 60000;
    const last = OPB_PLANT_ROLLS[sig] || 0;
    if (now - last < gap) return false; // Session-Flag: gerade (kürzlich) gerollt
    if (!state || typeof state.ts !== "number") return true;
    return (now - state.ts) >= gap;
  }
  return false; // fixed: nie
}

/* ═══════════════════ Karte 2: Pflanze mit Klick → Info-Fenster ═══════════════════ */
class OpenPlantbookPlantCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._built = false;
    this._species = null;      // tatsächliche Pflanze (fixed: Config, Random: gerollt)
    this._roll = null;         // aktiver Roll {sig, letter, attempts}
    this._rollPendingHash = null;
    this._rollTimer = null;
    this._triedAuto = {};      // auto_translate: pid|lang schon ausgelöst
    this._dataErr = null;      // v6.3: get-Fehler/Timeout (Watchdog) – sichtbar + Retry
    this._rollErr = null;      // v6.3: Random-Modus Service-Fehler – sichtbar + Retry
    this._fetchDeadline = null; // v6.3: Watchdog-Zeitstempel (fetch-Start + 15 s)
  }

  setConfig(config) {
    if (!config || !config.species) throw new Error("openplantbook-plant-card: 'species' fehlt");
    this._config = config;
    this._built = false;
    this._species = null;
    if (this._rollTimer) { clearTimeout(this._rollTimer); this._rollTimer = null; }
    this._roll = null;
  }

  /* v6.2: visueller Editor auch für die plant-card (HA erkennt statische
     getConfigElement(); das Formular zweigt am config.type zweigeteilt) */
  static getConfigElement() { return document.createElement("opb-config-form"); }
  getConfigElement() { return OpenPlantbookPlantCard.getConfigElement(); }

  set hass(hass) {
    this._hass = hass;
    opbInjectMaybe(this, hass); // v6.4: Care-Text-Injector für Flower-Cards
    opbSyncMaybe(this, hass); // v6.8: Server-Cache-Sync (opb_cache)
    if (!this._built) {
      this._build();
      // v6.3 (B3/D2): gesicherter Fetch – Fehler UND Timeout (404 → die
      // Integration gibt {} ohne Fehler zurück) werden sichtbar, statt
      // ewig "Lade Daten…"/leerer Platzhalter zu hängen
      this._fetchGuarded(hass, this._config.species);
      // v6.2: Random-Modus – NUR bei echtem (Neu-)Load, nie bei hass-Ticks!
      this._decideRoll(hass);
    }
    this._watchFetch(hass); // v6.3: Watchdog für die Plant-Entität
    this._rollTick(hass);
    this._maybeAutoTranslate(hass);
    opbRefreshModal(hass);
    this._render();
  }

  getCardSize() { return 3; }

  /* Karten-Picker (v5): lauffähige Start-Config (species fehlt sonst →
     setConfig() würde werfen und der Picker die Karte aussortieren). */
  static getStubConfig() {
    // v6.3: gültiger pid als Testpflanze – nur der Gattungsname (z. B.
    // "diphylleia") → 404; detail braucht den vollen Namen (live verifiziert:
    // "diphylleia grayi"/"fuchsia triphylla" funktionieren)
    return { species: "fuchsia triphylla" };
  }

  /* Signatur DERSER KARTEN-CONFIG → State-Namespace (zwei Plant-Cards
     überschreiben sich nicht; identische Configs teilen sich den Roll-Stand
     bewusst – z. B. „Pflanze des Tages" auf zwei Karten). */
  _plantSig() { return opbSig(this._config || {}); }

  _decideRoll(hass) {
    const cfg = this._config || {};
    const mode = opbPlantMode(cfg);
    if (mode === "fixed") { this._species = cfg.species; return; } // kein Roll, keine State-Writes
    const sig = this._plantSig();
    const state = opbPlantStateGet(sig);
    const now = Date.now();
    if (state && state.species && !opbPlantNeedRoll(mode, cfg, state, now, sig)) {
      this._species = state.species;
      this._fetchGuarded(hass, this._species); // v6.3: gesichert (+ Watchdog)
      return;
    }
    this._species = cfg.species || null; // Übergabe, bis der Roll fertig ist
    this._startRoll(hass, sig, 0);
  }

  _startRoll(hass, sig, attempt) {
    if (this._rollTimer) { clearTimeout(this._rollTimer); this._rollTimer = null; }
    const letter = opbPickWeightedLetter();
    // v6.3 (B1/D1): GÜLTIGER Alias – API-Minimum sind 3 Zeichen (Buchstabe +
    // 2 gewichtete Folgezeichen aus GBIF-Daten). Einzelbuchstabe → 400 und
    // Endlos-"Zufallspflanze wird gewählt…" war genau dieser Bug.
    const alias = opbBuildRollAlias(letter);
    this._roll = { sig: sig, letter: letter, alias: alias, attempts: (attempt || 0) + 1 };
    this._rollErr = null;
    this._rollPendingHash = opbSearchHash(hass.states[OPB_SEARCH]);
    OPB_PLANT_ROLLS[sig] = Date.now(); // Modul-Flag (every_load-Cooldown)
    // v6.3: Roll-Diagnostik sichtbar machen (pro Versuch in console.debug)
    console.debug("[openplantbook] Roll-Versuch " + this._roll.attempts
      + ": Buchstabe " + letter + " → Alias „" + alias + "“");
    // v6.3 (B3): Service-Fehler → sichtbarer Fehler + Retry, keine stille
    // Auto-Schleife (jeder Fehlversuch würde sonst wieder toasts/400-produzieren)
    const self = this;
    let p;
    try {
      p = hass.callService(OPB_DOMAIN, "search", { alias: alias });
    } catch (e) {
      console.warn("[openplantbook] Random-Modus: Suche nicht startbar (Alias „"
        + alias + "“):", e);
      self._roll = null;
      // v6.5: Rate-Limit-Fehler → eigener Hinweis statt generischem Roll-Fehler
      self._rollErr = opbRLError(e)
        ? opbGetT(self._hass, opbEffectiveLang(self._config)).rateLimited : true;
      self._render();
      return;
    }
    if (p && p.catch) {
      p.catch((err) => {
        console.warn("[openplantbook] Random-Modus: Suche fehlgeschlagen (Alias „"
          + alias + "“):", (err && (err.message || err)) || err);
        if (!self._roll || self._roll.alias !== alias) return; // schon abgelöst
        if (self._rollTimer) { clearTimeout(self._rollTimer); self._rollTimer = null; }
        self._roll = null;
        // v6.5: Rate-Limit-Fehler → eigener Hinweis (Cooldown ist scharf)
        self._rollErr = opbRLError(err)
          ? opbGetT(self._hass, opbEffectiveLang(self._config)).rateLimited : true;
        self._render();
      });
    }
    // Timeout: liefert die Suche nichts (Entity fehlt/träge), nächster Buchstabe
    this._rollTimer = setTimeout(() => this._rollTimeout(hass), 12000);
    this._render();
  }

  _rollTimeout(hass) {
    const r = this._roll;
    if (!r) return;
    if (r.attempts < 4) this._startRoll(hass, r.sig, r.attempts); // bis zu 3 weitere Versuche
    else this._rollFail(hass);
  }

  _rollFail(hass) {
    if (this._rollTimer) { clearTimeout(this._rollTimer); this._rollTimer = null; }
    console.warn("[openplantbook] Random-Modus: keine Treffer nach "
      + "Buchstaben-Versuchen – Fallback auf config species.");
    this._roll = null;
    this._species = (this._config || {}).species || null;
    this._fetchGuarded(hass, this._species); // v6.3: gesichert (+ Watchdog)
    this._render();
  }

  _rollTick(hass) {
    const r = this._roll;
    if (!r) return;
    const sr = hass.states[OPB_SEARCH];
    if (opbSearchHash(sr) === this._rollPendingHash) return; // noch nichts Neues
    if (this._rollTimer) { clearTimeout(this._rollTimer); this._rollTimer = null; }
    const attrs = (sr && sr.attributes) || {};
    const pids = Object.keys(attrs);
    if (!pids.length) {
      if (r.attempts < 4) { this._startRoll(hass, r.sig, r.attempts); return; }
      this._rollFail(hass);
      return;
    }
    // History: frische Pids bevorzugen (Bibliotheksaufbau)
    const cache = opbCacheLoad();
    const hist = Array.isArray(cache.roll_history) ? cache.roll_history : [];
    const pid = opbPickFromResults(attrs, hist);
    this._applyRoll(hass, r.sig, pid);
  }

  /* v6.3 (B3/D2): gesicherter get-Call – Service-Fehler (Rate-Limit, Auth,
     Race-Guard der Integration) werden hier abgefangen und als SICHTBARER
     Fehler + Retry-Button gerendert (nie Endlos-Zustand). */
  /* v6.5: force=true (manueller Refresh/Retry) umgeht den 24-h-Cache der
     Integration (cache: false) – vorher las der ⟳-Knopf nur gecachte Daten
     und wirkte wie ein No-Op („Knopf tut nichts“, kein Fehler).
     Returns: die Promise des Service-Calls (fürs Busy-Feedback). */
  _fetchGuarded(hass, sp, force) {
    if (!sp) return;
    if (this._fetchDeadline === null) {
      this._fetchDeadline = Date.now() + OPB_FETCH_TIMEOUT_MS;
    }
    const self = this;
    const payload = { species: sp, include: "care" };
    if (force) payload.cache = false;
    let p;
    try {
      p = hass.callService(OPB_DOMAIN, "get", payload);
    } catch (e) {
      console.info("[openplantbook] openplantbook.get nicht startbar (" + sp + "):", e);
      self._dataErr = opbRLError(e)
        ? opbGetT(self._hass, opbEffectiveLang(self._config)).rateLimited : true;
      self._fetchDeadline = null;
      self._render();
      return;
    }
    if (p && p.catch) {
      p.catch((err) => {
        console.info("[openplantbook] openplantbook.get fehlgeschlagen (" + sp + "):",
          (err && (err.message || err)) || err);
        self._dataErr = opbRLError(err)
          ? opbGetT(self._hass, opbEffectiveLang(self._config)).rateLimited : true;
        self._fetchDeadline = null;
        self._render();
      });
    }
    return p;
  }

  /* v6.3 (B3/D2): Watchdog – liefert die Integration bei ungültigem pid {} ohne
     Fehler zurück (404, z. B. "diphylleia" statt "diphylleia grayi"), entsteht
     KEINE Entität und die Karte würde ewig warten. Nach OPB_FETCH_TIMEOUT_MS
     ohne Entität (und ohne Bibliotheks-Snapshot) → sichtbarer Fehler + Retry. */
  _watchFetch(hass) {
    const sp = this._species || (this._config && this._config.species);
    if (!sp || this._roll) return; // während eines Rolls meldet _rollErr
    if (hass.states[opbEntityId(sp)]) {
      this._dataErr = null;       // Daten sind da → Fehler weg
      this._fetchDeadline = null;
      return;
    }
    if (opbLibraryGet(sp)) return; // Snapshot vorhanden → Modal renderbar
    if (this._fetchDeadline !== null && Date.now() >= this._fetchDeadline) {
      this._dataErr = true;
      this._fetchDeadline = null;
    }
  }

  /* v6.3: Retry-Knopf – Fehlerzustand räumen; Random-Modus ohne Art würfelt
     neu, sonst wird die Art erneut (gesichert) geladen. */
  _retryLoad() {
    const cfg = this._config || {};
    // v6.5: Rate-Limit-Cooldown aktiv → Hinweis statt nutzlosem 429-Call
    if (opbRLActive()) {
      this._dataErr = opbGetT(this._hass, opbEffectiveLang(cfg)).rateLimited;
      this._render();
      return;
    }
    const hadRollErr = !!this._rollErr;
    this._rollErr = null;
    this._dataErr = null;
    this._fetchDeadline = null;
    // Roll-Fehler (oder Random-Modus ohne Species) → NEUER Wurf; Daten-Fehler
    // einer bekannten Pflanze → erneuter (gesicherter) Abruf
    if (hadRollErr || (!this._species && opbPlantMode(cfg) !== "fixed")) {
      this._startRoll(this._hass, this._plantSig(), 0);
      this._render();
      return;
    }
    const sp = this._species || cfg.species;
    // v6.5: manueller Retry = erzwungener Neuladefetch (cache: false)
    if (sp) this._fetchGuarded(this._hass, sp, true);
    this._render();
  }

  _applyRoll(hass, sig, pid) {
    this._roll = null;
    this._species = pid;
    // State pro Karten-Config namespaced (daily/interval/every_load)
    const state = { ts: Date.now(), species: pid, mode: opbPlantMode(this._config) };
    if (state.mode === "daily") state.day = opbLocalDayKey(new Date());
    // v6.5: im fixed-Modus bleibt der manuelle Wurf (🎲) temporär – kein
    // State-Write, damit der nächste Load die konfigurierte Art zeigt.
    if (state.mode !== "fixed") opbPlantStateSet(sig, state);
    // Roll-History: letzte ~20 pids
    const cache = opbCacheLoad();
    cache.roll_history = Array.isArray(cache.roll_history) ? cache.roll_history : [];
    cache.roll_history = cache.roll_history.filter((p) => p !== pid);
    cache.roll_history.unshift(pid);
    if (cache.roll_history.length > 20) cache.roll_history.length = 20;
    opbCacheSave(cache);
    // Bibliotheksaufbau + Daten holen. KEIN hintName: der Karten-Titel gehört
    // im Random-Modus nicht zur gerollten Pflanze. Übersetzung nur via
    // auto_translate (Token-Sparung) – siehe _maybeAutoTranslate.
    opbLibraryUpsert(hass, pid, {});
    this._fetchGuarded(hass, pid); // v6.3: gesichert (+ Watchdog)
    this._render();
  }

  /* auto_translate (Opt-in, Default aus): nach dem Roll einmalig Translation
     der UI-Sprache auslösen – sobald die Entität da ist (sonst wäre der
     Prompt leer). Verbraucht LLM-Tokens. */
  _maybeAutoTranslate(hass) {
    const cfg = this._config || {};
    if (!cfg.auto_translate || !this._species || this._roll) return;
    if (!hass.states[opbEntityId(this._species)]) return; // auf Entität warten
    const lang = opbResolveLang(hass, opbEffectiveLang(cfg));
    const key = this._species + "|" + lang;
    if (this._triedAuto[key]) return;
    this._triedAuto[key] = true;
    opbEnsureNamesBackground(hass, this._species, lang,
      { agent: cfg.agent, translate_auto: true });
  }

  _build() {
    this._built = true;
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
        .opb-plant-top { display: flex; align-items: center; gap: 6px; }
        .opb-plant-title { font-weight: 600; flex: 1; min-width: 0; }
        .opb-plant-lang { border: 1px solid rgba(128,128,128,.4); border-radius: 6px;
          background: transparent; color: inherit; font-size: .8em; padding: 2px 4px;
          cursor: pointer; flex: none; max-width: 100%; }
        .opb-plant-refresh { border: 1px solid rgba(128,128,128,.4); border-radius: 6px;
          background: transparent; color: inherit; padding: 3px 6px; cursor: pointer;
          line-height: 1; flex: none; display: inline-flex; align-items: center;
          opacity: .9; }
        .opb-plant-refresh:hover, .opb-plant-random:hover { opacity: 1; border-color: #2196f3; }
        .opb-plant-refresh svg { display: block; }
        .opb-plant-refresh.busy svg { animation: opbSpin 1s linear infinite; }
        @keyframes opbSpin { to { transform: rotate(360deg); } }
        .opb-plant-random { border: 1px solid rgba(128,128,128,.4); border-radius: 6px;
          background: transparent; padding: 3px 6px; cursor: pointer; line-height: 1;
          flex: none; display: inline-flex; align-items: center; opacity: .9; }
        .opb-plant-random svg { display: block; }
        .opb-plant-pid { opacity: .6; font-style: italic; font-size: .9em; margin-top: 2px; }
        /* v6.3: Lade-Fehler sichtbar + Retry (nie Endlos-Zustand) */
        .opb-plant-err { color: #e67e22; font-size: .9em; }
        .opb-plant-retry { border: 1px solid rgba(128,128,128,.4); border-radius: 6px;
          background: transparent; color: inherit; font-size: .8em; padding: 1px 8px;
          cursor: pointer; margin-left: 6px; display: inline-flex; align-items: center;
          gap: 4px; }
        .opb-plant-retry svg { display: block; }
        /* v6.3 (D3): show_care – Pflegehinweise unter dem Bild (Opt-in) */
        .opb-plant-care { margin-top: 8px; border-top: 1px solid rgba(128,128,128,.25);
          padding-top: 6px; font-size: .92em; }
      </style>
      <div class="card" title="${opbEsc(t.clickHint)}">
        <div class="opb-plant-media"></div>
        <div class="opb-plant-body">
          <div class="opb-plant-top">
            <div class="opb-plant-title"></div>
            <select class="opb-plant-lang"></select>
            <button class="opb-plant-random" title="${opbEsc(t.randomPlant)}">${OPB_SVG_DICE}</button>
            <button class="opb-plant-refresh" title="${opbEsc(t.plantRefresh)}">${OPB_SVG_REFRESH}</button>
          </div>
          <div class="opb-plant-pid"></div>
          <div class="opb-plant-care" style="display:none"></div>
        </div>
      </div>`;
    const self = this;
    // Klick → Modal (gerollte ODER fixe Pflanze). Steuerelemente öffnen kein
    // Modal (Button/Select abfangen).
    this.shadowRoot.querySelector(".card").onclick = (ev) => {
      const tgt = ev.target;
      if (tgt && tgt.closest && tgt.closest("select, button")) return;
      const sp = self._species || self._config.species;
      const isNew = !opbLibraryGet(sp);
      // fixed: Karten-Titel = Nutzer-Wahl (renamed-Marker). Random: NICHT –
      // der Titel gehört nicht zur gerollten Pflanze.
      const hintName = opbPlantMode(self._config) === "fixed"
        ? (self._config.title || null) : null;
      opbLibraryUpsert(self._hass, sp, { hintName: hintName });
      if (isNew) {
        const lang = opbResolveLang(self._hass, opbEffectiveLang(self._config));
        opbEnsureNamesBackground(self._hass, sp, lang, self._config);
      }
      opbOpenModal(self._hass, sp, self._config);
    };
    // v6.2: Sprach-Dropdown auf der Karte (show_lang_selector) – gleiches
    // Verhalten wie im Wiki. v6.2.1: „🌐 Auto“ löscht die gespeicherte Wahl
    // (→ Config-Wert bzw. System-Sprache), eine explizite Wahl gewinnt.
    const langSel = self.shadowRoot.querySelector(".opb-plant-lang");
    langSel.onchange = (e) => {
      const v = e.target.value;
      if (v === "auto") {
        opbClearSavedLang();
      } else {
        opbSaveLang(v);
      }
      if (opbModal) {
        opbModal.lang = opbResolveLang(self._hass, opbEffectiveLang(self._config));
        opbModal.translations = {};
        opbModal.error = false;
        opbModal.transFromCache = false;
        opbRenderModal();
      }
      self._render();
    };
    // v6.2.1: ausstehendes Options-Update nach dem Schließen nachziehen
    langSel.addEventListener("focusout", () => {
      setTimeout(() => self._render(), 0);
    });
    // v6.2: ⟳ Pflanzendaten aktualisieren (show_image_refresh) – erzwingt
    // openplantbook.get für die angezeigte Pflanze
    // v6.5: erzwingt jetzt ZUSÄTZLICH cache: false (echter Neuladefetch statt
    // 24-h-Cache-Treffer) + Busy-Spinner + Rate-Limit-Abfrage
    const rfBtn = this.shadowRoot.querySelector(".opb-plant-refresh");
    rfBtn.onclick = (ev) => {
      ev.stopPropagation();
      const sp = self._species || self._config.species;
      if (!sp || !self._hass) return;
      // v6.5: Cooldown aktiv → kein nutzloser 429-Call, blauer Hinweis
      if (opbRLActive()) {
        self._dataErr = opbGetT(self._hass, opbEffectiveLang(self._config)).rateLimited;
        self._render();
        return;
      }
      // v6.3: manueller Refresh räumt den Fehlerzustand und nutzt den
      // gesicherten Fetch (Watchdog + sichtbarer Fehler bei Rejection)
      self._dataErr = null;
      self._fetchDeadline = null;
      rfBtn.classList.add("busy");
      const done = () => rfBtn.classList.remove("busy");
      let p;
      try { p = self._fetchGuarded(self._hass, sp, true); } catch (e) { p = null; }
      if (p && typeof p.then === "function") p.then(done, done);
      else done();
      self._render();
    };
    // v6.5: 🎲 manueller „Neue Zufallspflanze“-Trigger – startet einen neuen
    // Roll (sucht → wählt → lädt). Im fixed-Modus bleibt der Wurf temporär
    // (_applyRoll schreibt den State dann nicht).
    const rndBtn = this.shadowRoot.querySelector(".opb-plant-random");
    if (rndBtn) {
      rndBtn.onclick = (ev) => {
        ev.stopPropagation();
        if (!self._hass) return;
        if (opbRLActive()) {
          self._dataErr = opbGetT(self._hass, opbEffectiveLang(self._config)).rateLimited;
          self._render();
          return;
        }
        if (self._rollTimer) { clearTimeout(self._rollTimer); self._rollTimer = null; }
        self._rollErr = null;
        self._dataErr = null;
        self._fetchDeadline = null;
        self._startRoll(self._hass, self._plantSig(), 0);
        self._render();
      };
    }
  }

  _render() {
    if (!this._hass || !this._built) return;
    const cfg = this._config || {};
    const t = opbGetT(this._hass, opbEffectiveLang(cfg));
    const sp = this._species || cfg.species;
    const ent = opbEntityId(sp);
    const st = this._hass.states[ent];
    const media = this.shadowRoot.querySelector(".opb-plant-media");
    const pidEl = this.shadowRoot.querySelector(".opb-plant-pid");
    const titleEl = this.shadowRoot.querySelector(".opb-plant-title");
    const h = parseInt(cfg.image_height, 10) || 160;
    const img = st && st.attributes.image_url;
    if (img) {
      media.innerHTML = '<img class="opb-plant-img" style="height:' + h + 'px" src="' + opbEsc(encodeURI(img)) + '" alt="">';
    } else if (!media.innerHTML) {
      media.innerHTML = '<div class="opb-ph" style="height:' + h + 'px">🌿</div>';
    }
    if (titleEl) titleEl.textContent = cfg.title || sp || "";
    if (pidEl) {
      if (this._roll) {
        // Während eines Rolls: Statusmeldung statt pid (i18n)
        pidEl.textContent = t.picking;
      } else if (this._dataErr || this._rollErr) {
        // v6.3 (B3/D2): Fehler SICHTBAR + Retry – statt Endlos-Zustand
        // v6.5: _dataErr/_rollErr dürfen auch ein STRING sein (Rate-Limit-
        // Hinweis) – dann wird der String angezeigt, sonst der feste Text
        const msg = typeof this._rollErr === "string" ? this._rollErr
          : typeof this._dataErr === "string" ? this._dataErr
          : (this._rollErr ? t.rollFail : t.loadFail);
        pidEl.innerHTML = '<span class="opb-plant-err">⚠ ' + opbEsc(msg) + "</span>"
          + '<button class="opb-plant-retry">' + OPB_SVG_REFRESH
          + "<span>" + opbEsc(t.retry) + "</span></button>"
          + (this._rollErr ? "" : '<div style="font-size:.85em;opacity:.75">'
            + opbEsc(t.loadFailHint) + "</div>");
        const rb = pidEl.querySelector(".opb-plant-retry");
        if (rb) rb.onclick = (ev) => { ev.stopPropagation(); this._retryLoad(); };
      } else {
        pidEl.textContent = (st && st.attributes.pid) ? st.attributes.pid : (sp || "");
      }
    }
    // v6.3 (D3): show_care (Opt-in, Default false) – Pflegehinweise unter dem
    // Bild. Sprach-Semantik wie A3: frischer Cache-Treffer der UI-Sprache wird
    // sofort angewendet, sonst bleiben die Originaldaten (harter Fallback).
    const careEl = this.shadowRoot.querySelector(".opb-plant-care");
    if (careEl) {
      if (cfg.show_care === true && sp) {
        const view = opbResolvePlantView(this._hass, sp, opbLibraryGet(sp));
        const langR = opbResolveLang(this._hass, opbEffectiveLang(cfg));
        const trEntry = (opbCacheLoad().translations || {})[sp + "|" + langR];
        const trMap = (trEntry && opbCacheFresh(trEntry, opbCacheDays(cfg))
          && trEntry.map) || null;
        const rows = OPB_CARE_FIELDS.filter((k) => view.care[k]).map((k) => {
          const label = t.careLabels[k] || k;
          const txt = (trMap && trMap[k]) || view.care[k]; // fehlt → Original
          return '<div class="opb-care"><b>' + opbEsc(label) + ":</b> " + opbEsc(txt) + "</div>";
        }).join("");
        careEl.innerHTML = rows
          ? '<div class="opb-care-title">' + opbEsc(t.care) + "</div>" + rows
          : "";
        careEl.style.display = rows ? "" : "none";
      } else {
        careEl.style.display = "none";
      }
    }
    // v6.2.1: Sprach-Dropdown (Optionen nur bei echter Änderung – nie, solange offen)
    const langSel = this.shadowRoot.querySelector(".opb-plant-lang");
    if (langSel) {
      langSel.style.display = cfg.show_lang_selector === false ? "none" : "";
      opbLangSelSync(langSel, this._hass, cfg, t,
        this.shadowRoot.activeElement === langSel);
    }
    const rfBtn = this.shadowRoot.querySelector(".opb-plant-refresh");
    if (rfBtn) {
      rfBtn.style.display = cfg.show_image_refresh === false ? "none" : "";
      rfBtn.title = t.plantRefresh;
    }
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
      // v6.2: Formular-Inhalt hängt am Kartentyp – pro Typ nur dessen Optionen
      this._isPlantForm = c.type === "custom:openplantbook-plant-card";
      const agentOpts = this._agentOptsHtml(c);
      const ents = this._conversationEntities();
      const agentInList = !c.agent || ents.some((e) => e.id === c.agent);
      const unknownAgent = agentInList ? "" : String(c.agent);
      // v6.1: Signatur merken – hass-Updates aktualisieren NUR das Dropdown
      // in place (nie ein Full-Re-Render, sonst Fokusverlust beim Tippen)
      this._lastAgentSig = this._agentSig();
      const langOpts = OPB_LANGS.map((l) =>
        '<option value="' + l + '"' + (String(c.language || "auto") === l ? " selected" : "") + ">"
        + opbLangLabel(l, this._hass) + "</option>").join("");
      // v6.2: Sprach-Priorität sichtbar machen (UI-Rätsel „Config stand auf
      // auto, UI zeigte RU"): gespeicherte Wahl warnen + Priorität erklären
      const saved = opbSavedLangValid();
      const X = {
        num: (v) => (v === undefined || v === null ? "" : v),
        langOpts: langOpts,
        agentOpts: agentOpts,
        agentInList: agentInList,
        unknownAgent: unknownAgent,
        savedWarn: saved
          ? '<div style="font-size:.9em;color:#e67e22">⚠ Im Browser ist <b>'
            + saved.toUpperCase() + '</b> gespeichert (Laufzeit-Wahl aus dem Dropdown '
            + 'in der Karte). Die hier gewählte Sprache gilt wieder, sobald in der '
            + 'Karte „🌐 Auto“ gewählt wird (das löscht die gespeicherte Wahl).</div>'
          : "",
        langNote: '<small style="opacity:.7">Nur der DEFAULT (für „Auto“). Priorität: '
          + 'Laufzeit-Wahl im Dropdown (Browser) &gt; language (hier) &gt; '
          + 'Auto = Systemsprache (Browser/OS → HA-Oberfläche → en). Gespeicherte '
          + 'Wahl löschen: in der Karte „🌐 Auto“ wählen.</small>',
      };
      this.innerHTML = this._isPlantForm ? this._plantFormHtml(c, X) : this._wikiFormHtml(c, X);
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
      // v6.2: plant_mode steuert, welche Zusatzfelder sichtbar sind
      const modeSel = this.querySelector(".cfg-plantmode");
      if (modeSel) {
        const sync = () => {
          const rowI = this.querySelector(".cfg-interval-row");
          const rowM = this.querySelector(".cfg-minroll-row");
          if (rowI) rowI.style.display = modeSel.value === "interval" ? "block" : "none";
          if (rowM) rowM.style.display = modeSel.value === "every_load" ? "block" : "none";
        };
        modeSel.addEventListener("change", sync);
        sync();
      }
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

  /* v6.2: Formular-Inhalt der WIKI-Karte (nur Wiki-Optionen) */
  _wikiFormHtml(c, X) {
    const num = X.num;
    return `
        <div class="opb-cfg" style="display:flex;flex-direction:column;gap:12px;padding:4px 0;color:inherit">
          <label>Titel<br>
            <input class="cfg-title" type="text" style="width:100%" value="${opbEsc(c.title || "")}">
            <small style="opacity:.7">Frei wählbarer Titel der Karte.</small></label>
          <label>Arten-Helfer (species_helper)<br>
            <input class="cfg-helper" type="text" style="width:100%" value="${opbEsc(c.species_helper || "")}">
            <small style="opacity:.7">z. B. input_text.pflanze – eine externe Pflanze per Klick öffnen.
            Der Wert landet zusätzlich in der Bibliothek.</small></label>
          <label>Anzeigesprache (language)<br>
            <select class="cfg-lang" style="width:100%">${X.langOpts}</select>
            ${X.savedWarn}${X.langNote}</label>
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
          <label style="display:flex;align-items:center;gap:8px">
            <input class="cfg-inject" type="checkbox" ${c.inject_translations === true ? "checked" : ""}>
            Flower-Card-Care-Texte übersetzen (inject_translations, Opt-in, Default aus)</label>
          <small style="opacity:.7">Nur mit Haken: lädt openplantbook-care-injector.js und
            übersetzt die Pflegehinweise von Olen's flower-card &amp; Co. im selben
            Dashboard (hass.states-Proxy + Storage-Hook für das ganze Frontend,
            gemeinsamer Übersetzungs-Cache + optional KI über translate_auto).
            Die Datei liegt im selben Repo (HACS-Update genügt).</small>
          <label style="display:flex;align-items:center;gap:8px">
            <input class="cfg-showc" type="checkbox" ${c.show_copy_button !== false ? "checked" : ""}>
            Kopieren-Button anzeigen (show_copy_button)</label>
          <label>Übersetzungs-Agent (agent)<br>
            <select class="cfg-agent" style="width:100%">${X.agentOpts}</select>
            <span class="cfg-agentfree-row" style="display:${(!X.agentInList && c.agent) || c.agent === "__free__" ? "" : "none"}">
              <input class="cfg-agentfree" type="text" style="width:100%;margin-top:4px"
                value="${opbEsc(X.unknownAgent)}" placeholder="conversation.mein_agent">
            </span>
            <small style="opacity:.7">ACHTUNG: MUSS eine Conversation-Agent-Entity sein
            (Domain conversation, z. B. conversation.gemma3fix / die "Ollama Conversation"-Entity).
            conversation/process akzeptiert KEINE reinen LLM-/AI-Task-Entities
            (NICHT die "Ollama AI Task"!). Leer = System-Standard-Assistent.
            Ein unbekannter Wert wird als Freitext angezeigt.</small></label>
        </div>`;
  }

  /* v6.2: Formular-Inhalt der PFLANZEN-KARTE (nur Plant-Optionen) */
  _plantFormHtml(c, X) {
    const num = X.num;
    const mode = opbPlantMode(c);
    const sel = (v) => (v ? " selected" : "");
    return `
        <div class="opb-cfg" style="display:flex;flex-direction:column;gap:12px;padding:4px 0;color:inherit">
          <label>Art (species – PFLICHT)<br>
            <input class="cfg-species" type="text" style="width:100%" value="${opbEsc(c.species || "")}" placeholder="diphylleia grayi">
            <small style="opacity:.7">pid exakt wie in den Suchergebnissen. Im Random-Modus
            (plant_mode) dient species nur als Fallback und als Namensraum-Zuordnung
            (State pro Karten-Config).</small></label>
          <label>Titel<br>
            <input class="cfg-title" type="text" style="width:100%" value="${opbEsc(c.title || "")}">
            <small style="opacity:.7">Anzeigename-Default. Im fixed-Modus gilt der Titel wie
            eine Umbenennung (renamed); im Random-Modus wird er NICHT auf die gerollte
            Pflanze angewendet.</small></label>
          <label>Bildhöhe in Pixel (image_height)<br>
            <input class="cfg-imheight" type="number" style="width:100%" value="${num(c.image_height)}" placeholder="160"></label>
          <label>Anzeigesprache (language)<br>
            <select class="cfg-lang" style="width:100%">${X.langOpts}</select>
            ${X.savedWarn}${X.langNote}</label>
          <label>Modus (plant_mode)<br>
            <select class="cfg-plantmode" style="width:100%">
              <option value="fixed"${sel(mode === "fixed")}>fixed – feste Pflanze (species)</option>
              <option value="daily"${sel(mode === "daily")}>daily – Pflanze des Tages</option>
              <option value="interval"${sel(mode === "interval")}>interval – alle X Stunden</option>
              <option value="every_load"${sel(mode === "every_load")}>every_load – bei jedem (Neu-)Load</option>
            </select>
            <small style="opacity:.7">Random-Modus: gewichteter Zufallsbuchstabe (GBIF-
            Gattungsstatistik aus data/letter-frequencies.json) → Suche → Eintrag wählen
            → Bibliotheksaufbau. Hinweis API: die Integration cached 24 h, aber JEDE neue
            Art = neuer API-Call → Rate-Limit beachten. fixed = bisheriges Verhalten (Default).</small></label>
          <span class="cfg-interval-row" style="display:${mode === "interval" ? "block" : "none"}">
            <label>Intervall in Stunden (interval_hours)<br>
              <input class="cfg-interval" type="number" style="width:100%" value="${num(c.interval_hours)}" placeholder="24">
              <small style="opacity:.7">Nur bei plant_mode: interval. Default 24.</small></label></span>
          <span class="cfg-minroll-row" style="display:${mode === "every_load" ? "block" : "none"}">
            <label>Mindestabstand in Minuten (min_roll_minutes)<br>
              <input class="cfg-minroll" type="number" style="width:100%" value="${num(c.min_roll_minutes)}" placeholder="10">
              <small style="opacity:.7">Nur bei plant_mode: every_load. Verhindert Mehrfach-
              Rolls bei engem Takt / Element-Neubau. Default 10.</small></label></span>
          <label style="display:flex;align-items:center;gap:8px">
            <input class="cfg-autotrans" type="checkbox" ${c.auto_translate ? "checked" : ""}>
            Nach jedem Roll übersetzen (auto_translate)</label>
          <small style="opacity:.7;display:block;margin-top:-8px">ACHTUNG: verbraucht LLM-Tokens
            (Hintergrund-Übersetzung der UI-Sprache nach jedem Roll).</small>
          <label style="display:flex;align-items:center;gap:8px">
            <input class="cfg-modaltr" type="checkbox" ${c.translate_auto ? "checked" : ""}>
            Im Info-Fenster automatisch übersetzen (translate_auto)</label>
          <label style="display:flex;align-items:center;gap:8px">
            <input class="cfg-showtr" type="checkbox" ${c.show_translate !== false ? "checked" : ""}>
            Übersetzen-Button im Info-Fenster anzeigen (show_translate)</label>
          <label style="display:flex;align-items:center;gap:8px">
            <input class="cfg-showl" type="checkbox" ${c.show_lang_selector !== false ? "checked" : ""}>
            Sprachwahl auf der Karte anzeigen (show_lang_selector)</label>
          <label style="display:flex;align-items:center;gap:8px">
            <input class="cfg-showr" type="checkbox" ${c.show_image_refresh !== false ? "checked" : ""}>
            ⟳-Knopf „Pflanzendaten aktualisieren" anzeigen (show_image_refresh)</label>
          <label style="display:flex;align-items:center;gap:8px">
            <input class="cfg-showc" type="checkbox" ${c.show_copy_button !== false ? "checked" : ""}>
            Kopieren-Button im Info-Fenster anzeigen (show_copy_button)</label>
          <label style="display:flex;align-items:center;gap:8px">
            <input class="cfg-showcare" type="checkbox" ${c.show_care ? "checked" : ""}>
            Pflegehinweise unter dem Bild anzeigen (show_care)</label>
          <label>Übersetzungs-Agent (agent)<br>
            <select class="cfg-agent" style="width:100%">${X.agentOpts}</select>
            <span class="cfg-agentfree-row" style="display:${(!X.agentInList && c.agent) || c.agent === "__free__" ? "" : "none"}">
              <input class="cfg-agentfree" type="text" style="width:100%;margin-top:4px"
                value="${opbEsc(X.unknownAgent)}" placeholder="conversation.mein_agent">
            </span>
            <small style="opacity:.7">ACHTUNG: MUSS eine Conversation-Agent-Entity sein
            (Domain conversation, z. B. conversation.gemma3fix / die "Ollama Conversation"-Entity).
            conversation/process akzeptiert KEINE reinen LLM-/AI-Task-Entities
            (NICHT die "Ollama AI Task"!). Leer = System-Standard-Assistent.
            Ein unbekannter Wert wird als Freitext angezeigt.</small></label>
        </div>`;
  }

  /* Felder sammeln → config-changed dispatchen (HA speichert dann).
     v6 CRASH-FIX (Ursache 1): Basis ist die AKTUELLE Config
     (Object.assign({}, this._config)) – dadurch bleiben `type` und unbekannte
     Keys (auch künftige) IMMER erhalten; Formularfelder überschreiben/
     löschen einzeln; leere Felder entfernen den Key. try/catch schützt
     den Dialog.
     v6.2: zweigeteilt nach Kartentyp – die plant-card emittiert ihre eigenen
     Keys (species, plant_mode, …), die wiki-card ihre (cache_days, …).
     Fremdfelder der jeweils anderen Karte bleiben via Basis erhalten; alle
     neuen Keys überleben den Reload (YAML↔UI-Round-Trip). */
  _emit() {
    try {
      const c = Object.assign({}, this._config); // WICHTIG: Basis = aktuelle Config
      const g = (sel) => this.querySelector(sel);
      const setOrDel = (key, val) => {
        if (val !== "" && val !== null && val !== undefined) c[key] = val;
        else delete c[key]; // Feld geleert (z. B. Backspace) → Key raus
      };
      if (this._isPlantForm) {
        // ── plant-card ──
        setOrDel("species", g(".cfg-species").value.trim());
        setOrDel("title", g(".cfg-title").value.trim());
        const ih = parseInt(g(".cfg-imheight").value, 10);
        if (Number.isFinite(ih) && ih > 0) c.image_height = ih;
        else delete c.image_height;
        c.language = g(".cfg-lang").value;
        const mode = g(".cfg-plantmode").value;
        c.plant_mode = mode;
        if (mode === "interval") {
          const v = parseFloat(g(".cfg-interval").value);
          if (Number.isFinite(v) && v > 0) c.interval_hours = v;
          else delete c.interval_hours;
        } else {
          delete c.interval_hours; // nur bei plant_mode=interval
        }
        if (mode === "every_load") {
          const v = parseInt(g(".cfg-minroll").value, 10);
          if (Number.isFinite(v) && v >= 0) c.min_roll_minutes = v;
          else delete c.min_roll_minutes;
        } else {
          delete c.min_roll_minutes; // nur bei plant_mode=every_load
        }
        c.auto_translate = !!g(".cfg-autotrans").checked;
        c.translate_auto = !!g(".cfg-modaltr").checked;
        c.show_translate = !!g(".cfg-showtr").checked;
        c.show_lang_selector = !!g(".cfg-showl").checked;
        c.show_image_refresh = !!g(".cfg-showr").checked;
        c.show_copy_button = !!g(".cfg-showc").checked;
        c.show_care = !!g(".cfg-showcare").checked; // v6.3 (Opt-in, Default false)
      } else {
        // ── wiki-card ──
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
        c.inject_translations = !!g(".cfg-inject").checked;
        c.show_copy_button = !!g(".cfg-showc").checked;
      }
      // agent: Auswahl (leer = System-Default) oder Freitext
      let agent = g(".cfg-agent").value;
      if (agent === "__free__") agent = g(".cfg-agentfree").value.trim();
      setOrDel("agent", agent);
      // v6: initial_query ist entfernt – beim Speichern aus der Config räumen
      delete c.initial_query;
      // v6 CRASH-FIX: `type` muss IMMER im Event sein, sonst bekommt der
      // HA-Dashboard-Dialog eine ungültige Karten-Config (YAML-Fallback).
      if (!c.type) {
        c.type = this._isPlantForm
          ? "custom:openplantbook-plant-card"
          : "custom:openplantbook-wiki-card";
      }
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
    description: "Pflanzenkarte – Klick öffnet ein Info-Fenster mit Pflegehinweisen (± Übersetzung) + Kopieren-Button und legt einen Bibliotheks-Eintrag an; optional Random-Modus (Pflanze des Tages / Intervall / jeder Load)" },
);
/* ── Test-Hooks (werden NUR von tests/test-*.html genutzt – keine weiteren
  Nebenwirkungen, keine Datenwege: reine Durchgriffe auf interne Funktionen) ── */
window.__opbTestHooks = {
  mergeImport: opbMergeImport,
  exportLib: opbExportLibrary,
  seed: opbLibrarySeed,
  sync: opbLibrarySync,
  remove: opbLibraryRemove,
  upsert: opbLibraryUpsert,
  cacheLoad: opbCacheLoad,
  cacheSave: opbCacheSave,
  // v6.7: Inject-Bausteine für den Test-Harness
  withTimeout: opbWithTimeout,
  injectCare: opbInjectCare,
  injectFindEntities: opbInjectFindEntities,
  injectDoneText: opbInjectDoneText,
  injectFailText: opbInjectFailText,
  injectVerifyPath: opbInjectVerifyPath, // v6.7.1
  detailHtml: opbDetailHtml,
  fetch: opbFetch, // v6.8.2: Dedupe-/Cooldown-Test
  rlActive: opbRLActive,
  rlUntil: function () { return opbRLUntil; },
  rlIsRateErr: opbRLIsRateErr,
  rlBlock: function (ms) { opbRLUntil = Date.now() + (ms || 90000); },
};

/* Diagnose-Marker (v6.8.2): In der Browser-Konsole `window.__openplantbookVersion`
   prüfen – muss "6.8.2" sein. Steht dort undefined/6.8.1/6.8.0/6.7.x/6.6/6.5/6.4/6.3/6.2/6.1/6.0/5.2
   (oder fehlt der Log "v6.8.2 geladen"), dann lädt HA noch ein ALTES Resource
   bzw. der Browser-Cache liefert eines → Resource austauschen + Hardrefresh.
   Server-Cache-Status: `window.__opbCacheSync.stats()` → mode "active" =
   opb_cache-Integration greift (geräteübergreifender Cache). */
window.__openplantbookVersion = OPB_VERSION;
console.info("%c OpenPlantbook-Wiki-Cards v6.8.2 geladen ", "color:#4caf50;font-weight:bold");
