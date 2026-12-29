# Changelog

OpenPlantbook Wiki & Plant Cards – v5.2 → v6 → … → v6.7.0 → v6.7.1 → v6.8.0 → v6.8.1 → v6.8.2

## ✨ v6.8.2 (opbFetch: kein Call-Sturm mehr bei fehlender Entität – HACS-Review, frenck)

### 🔁 Detailansicht rief `openplantbook.get` bei jedem hass-Update erneut auf
- **Ursache:** `_render()` und `opbDetailHtml()` stießen `opbFetch` bei jedem
  hass-Update an. Existierte die Entität nicht (Rate-Limit / unbekannte
  Pflanze), wurde `openplantbook.get` unbegrenzt oft neu angeworfen –
  `opbFetch` kannte weder den Rate-Limit-Cooldown noch eine
  Fehlerspeicherung.
- **Fix:** `opbFetch` prüft jetzt `opbRLActive()` (Cooldown → kein Call),
  registriert Fehler via `opbRLError()` (schärft den Cooldown bei
  429/throttled) und versucht pro Pflanze nur einmal: in-flight-Guard +
  30-s-Mindestabstand statt eines Calls pro hass-Tick.
- **Tests:** Neuer Harness `tests/test-v682-fetch.html` (Dedupe in-flight +
  30-s-Fenster, Rate-Limit → Cooldown + kein weiterer Call, Entität da →
  kein Call). Bestehend grün: v6.8.1-Harness 13/13 u. a. Version
  `OPB_VERSION` → 6.8.2.

## ✨ v6.8.1 (Care-Injector nur noch Opt-in – HACS-Default-Review)

### 🔌 `inject_translations` ist jetzt Default AUS (vorher: an)
- **Änderung:** Ohne explizites `inject_translations: true` lädt die Wiki-Karte
  `openplantbook-care-injector.js` nicht und installiert ihn nicht. Es gibt
  dann weder den `hass.states`-Proxy noch den `Storage.prototype`-Patch
  für das ganze Frontend – genau die stille, globale Änderung, die der
  HACS-Reviewer (frenck, PR hacs/default#16291) beanstandet hatte.
- **Aktivierung:** `inject_translations: true` in YAML oder die
  Editor-Checkbox (jetzt standardmäßig unmarkiert). Bestehende Configs mit
  `true` funktionieren unverändert; Configs ohne den Schalter (früher
  implizit an) schalten ihn jetzt aus – bitte bei Bedarf `true` setzen.
- **Deaktivieren:** Schaltet man von `true` zurück, deinstalliert die Karte
  einen von ihr installierten Injector sofort wieder (`uninstall()` – Proxy
  und Storage-Hook werden zurückgebaut). Der eigenständige Injector
  (Status-Chip-Karte) bleibt eine eigene, explizite Route.
- **Knöpfe/Meldungen:** Der 🔌-Knopf in `auto` erscheint weiterhin nur, wenn
  der Injector geladen ist (also mit Opt-in oder Standalone-Karte); die
  „kein Injector“-Meldung verweist jetzt auf `inject_translations: true`
  statt auf `false` (alle 7 Sprachen).
- **Doku:** README erklärt weiterhin ausführlich, was der Injector tut
  (inkl. Proxy + Storage-Patch); die HACS-Installation führt jetzt zuerst
  über die Suche nach „OpenPlantbook Cards“ im Default-Katalog, der Weg
  über Custom Repositories ist die Alternative.
- **Tests:** Neuer Harness `tests/test-v681-optin.html` (Default aus,
  explizites `true` installiert + übersetzt, Deaktivierung deinstalliert);
  v6.7/v6.7.1-Harnesses setzen den Schalter jetzt explizit. Version
  `OPB_VERSION` → 6.8.1.

## ✨ v6.8.0 (Server-Cache: geräteübergreifend, persistent, ohne Browser-Raum)

### ☁️ Der Cache wohnt jetzt auf dem HA-Server (optional, empfohlen)
- **Problem:** Übersetzungen, Bibliothek, Favoriten & Suchcache lagen nur im
  Browser-localStorage – pro Gerät UND pro Origin, und Browser mit
  „Beim Schließen löschen“ (z. B. Firefox-Privat-Modus/Strikteinstellung)
  warfen bei jedem Session-Ende alles weg. PC A übersetzt → PC B sieht nichts.
- **Neu: Mini-Integration `opb_cache`** (`integration/opb_cache/` im Repo):
  kein Entities, kein Polling – nur eine WebSocket-Key/Value-API
  (`opb_cache/ping|get|get_namespace|set|delete|merge_namespace|set_section`),
  persistiert in `.storage/opb_cache.json` (atomar, ts-basierter Merge
  serverseitig – neuerer Eintrag gewinnt).
- **Installation:** Ordner nach `<config>/custom_components/opb_cache/`
  kopieren → HA neu starten → Einstellungen → Geräte & Dienste →
  Integration hinzufügen → „OpenPlantbook Cache“ (ein Klick, kein Formular).
  Oder YAML: `opb_cache:` in der configuration.yaml.
- **Karte ab v6.8:** Prüft bei jedem `hass`-Update per Ping. Ohne Integration:
  exakt das bisherige Verhalten (nur localStorage, keine Fehler). Mit
  Integration (`mode: "active"`, Diagnose `window.__opbCacheSync.stats()`):
  1. **Pull** beim Start + alle 90 s → frische Übersetzungen/Bibliothek/
     Favoriten eines anderen PCs erscheinen automatisch – ohne Buttondruck,
     ohne erneuten LLM-Lauf (⟳ bleibt der einzige Weg, KI neu zu fragen).
  2. **Push** jeder lokalen Änderung (1,5 s entprellt; auch Injector-Writes
     über den setItem-Hook) + **Sofort-Flush** beim Tab-Wechsel/Schließen
     (wichtig für Browser, die localStorage räumen).
  3. **Migration:** Der vorhandene Browser-Bestand landet automatisch auf
     dem Server.
- **Merge-Regeln:** pro Eintrag neuerer `ts` gewinnt (library, favorites,
  translations, names, searches, Tombstones); Suchverlauf = Union beider
  Geräte; Konflikte auflösbar (neuerer Zeitstempel gewinnt in beide
  Richtungen, getestet).
- **Tests:** neuer Harness `tests/test-v68-sync.html` (22/22: Fake-Server mit
  echtem Merge-Verhalten, Migration, Frisch-Browser-Pull, Konflikt in beide
  Richtungen, Union-History, Tombstones, Debounce-Push, setItem-Hook,
  Karten-E2E über `set hass`, visibilitychange-Flush). Bestehend grün:
  v6.7-UI 44/44 · v6.7.1 25/25 · v6.5-UI 27/27 · Bibliothek 24/24 ·
  Injector 32/32.

## ✨ v6.7.1 (Inject-Robustheit + Verifikation, Bibliotheks-Scroll-Fix)

### 🔌 Inject: warum die Flower-Cards englisch blieben – und dass es jetzt geht
- **Ursache:** Der Care-Injector wurde nur EINMALig installiert (beim
  Script-Load der Wiki-Karte). Schlug dieser eine Versuch fehl – oder tauchte
  das `hass`-Objekt des Frontends aus –, blieb der Injector für die gesamte
  Session inaktiv: Die `plant.*`-Entitäten wurden nie übersetzt, und die
  Flower-Cards (die ihre Care-Texte über `hass.states` lesen) blieben Englisch
  – obwohl der 🔌-Knopf intern „Erfolg“ meldete (Cache war ja geschrieben).
- **Fix (Injector v1.2.0 + Wiki-Karte):** Die Karte prüft bei JEDEM `hass`-
  Update über `ensureInstalled()` nach und installiert bei Bedarf NEU
  (auch bei hass-Objekt-Wechsel). `stats().proxyActive`/`installError`
  liefern Diagnosedaten.
- **Verifikation im Feedback:** Nach jedem 🔌-Inject liest die Karte den
  Lesepfad rückwärts (`hass.states` → `care_*` der Pflanz-Entität) und meldet
  zusätzlich: „🌼 Flower-Card-Pfad ✓ aktiv“ oder „⚠ Flower-Card-Pfad ✗
  inaktiv“ (Details in der Konsole, F12). Damit ist sofort sichtbar, ob die
  Flower-Cards wirklich übersetzt bekommen.

### 🌱 Bibliotheks-Scroll: kein Zurückspringen mehr
- **Ursache:** `set hass` löst bei JEDER HA-Zustandsänderung `_render()` aus –
  bei häufig ändernden Sensoren wurde die Bibliotheksliste dadurch mehrmals pro
  Sekunde per `innerHTML` neu aufgebaut; der eigentliche Scroll-Container
  (`.opb-history`) wurde dabei destroyt → die Liste sprang nach oben zurück
  (mal hielt es, mal nicht – je nach Timing der State-Updates).
- **Fix:** Neue `_setResultsHtml()`: (1) Identische Listen werden gar nicht
  erst neu gesetzt (kein Rebuild → Scroll bleibt unberührt); (2) bei echten
  Änderungen werden die Scrollpositionen (äußerer Container + inneres
  `.opb-history`-Element) gesichert und nach dem Rebuild wiederhergestellt.
  Gilt für Bibliothek, Favoriten, Verlauf und Suchergebnisse.

### 🧪 Tests
- Neuer Harness `tests/test-v671-fixes.html`: **25/25** (ensureInstalled
  idempotent + bei hass-Wechsel, Proxy-Übersetzung an der echten Geldbaum-
  Shape, stats-Diagnose, Verifikation pos./neg., Self-Healing über `set hass`,
  Scroll-Erhalt identisch + bei Rebuild). Bestehend grün: v6.7 UI 44/44 ·
  v6.5 UI 27/27 · Bibliothek 24/24 · Injector 32/32.

## ✨ v6.7.0 (⟳ immer sichtbar, Cache-Badge, 🔌 Inject-Knopf, Übersetzungs-Watchdog)

### 🔁 ⟳-„Neu übersetzen“–Button: immer sichtbar + neuer Rahmen
- **Bug-Symptom:** Der blaue ⟳-Knopf erschien erst, wenn man bereits übersetzt
  hatte UND erneut „Übersetzen“ geklickt hatte (2×) – der erste Klick wirkte
  tot. Ursache: Die Sichtbarkeit war an den „Cache-Herkunftswinkel“ gekoppelt
  (⟳ nur, wenn die angezeigte Übersetzung aus dem Cache kam – nach einer
  frischen KI-Übersetzung also nicht). **Fix:** ⟳ steht jetzt IMMER neben
  „🤖 Übersetzen“, solange Care-Texte da sind. Semantik:
  „Übersetzen“ = Cache zuerst, sonst KI · ⟳ = erzwungene KI-Neuübersetzung
  (Cache ignorieren).
- **Design:** Kein Kreis mehr – rechteckiger Rahmen wie die Knöpfe der
  Pflanzenkarte (6 px, grauer Rand, Blau bei Hover), blauer Pfeil als SVG
  (identische Ikonenfamilie, ⟳-Zeichen entfällt).

### ✓ Cache-Badge – sichtbarer Beweis, dass der Cache arbeitet
- Alle Sprachen werden pro „pid|lang“ im Cache gespeichert (Übersetzungen +
  Volkssnamen). Kommt die angezeigte Übersetzung aus dem Cache, steht jetzt
  dezenter Hinweis „✓ aus dem Cache (DE)“. Cache-first gilt weiterhin ohne
  Buttondruck: beim Öffnen UND beim Sprachwechsel wird die Übersetzung der
  gewählten Sprache sofort geladen – ein erneuter LLM-Lauf ist nur noch über
  ⟳ (bewusst erzwungen) möglich.

### 🔌 Inject-Knopf für Olen's Flower-Cards (Injector v1.1)
- **Warum „Inject“ vorher wirkungslos war:** Der Care-Injector übersetzt nur,
  wenn für die Pflanze eine Übersetzung im gemeinsamen Cache existiert
  (oder `ai: true` + passender Agent). Ohne beides bleibt Englisch – und ein
  sichtbares Feedback gab es nie.
- **Neu:** In Detailansicht + Info-Fenster der Wiki-Karte (Pflanzenkarte
  inklusive) erscheint der Knopf „🔌 Injecten“, sobald der Injector geladen
  ist (`inject_button: true|false` erzwingt/verbirgt). Ein Klick:
  1. Übersetzt die Care-Texte der geöffneten Pflanze in die gewählte Sprache
     (Cache zuerst → sonst KI über den konfigurierten Agenten),
  2. schreibt sie in den gemeinsamen Cache,
  3. ruft `refreshNow()` des Injectors → die Flower-Cards
     (flower-card / flower-care-card / flower-care-agenda) zeigen die
     Übersetzung sofort (kein Warten auf den 30-s-Poll),
  4. meldet das Ergebnis: „✓ DE · Cache → plant.geldbaum_mama“ bzw.
     „✓ Übersetzung gespeichert – keine Flower-Card-Entität dieser Art
     gefunden“ / Fehler (+ Ursache in der Konsole).
- **Sprachwahl:** Der Knopf injiziert in die Sprache des Laufzeit-Dropdowns
  (DE-Auswahl im Karten-Toolbar ⇒ Deutsch).
- **Entitäts-Matching:** `plant.*`-Entitäten mit `care_*`-Attributen, deren
  `species_original`/`species`/`display_pid`/`pid` zur Pflanze passen
  (case-insensitiv, Bindestrich/Unterstrich/Leerzeichen gleichwertig –
  z. B. Geldbaum Mama → „crassula ovata“).
- Injector v1.1.0: `refreshNow()` Teil der öffentlichen API.

### ⏱ Übersetzungs-Watchdog (120 s)
- Jeder LLM-Aufruf (Übersetzen, ⟳, Inject, Teil-Nachforderung, Modal) läuft
  mit Timeout: Ein hängender Agent zeigt nach 120 s einen sichtbaren Fehler
  („⚠ Zeitüberschreitung – der Übersetzungs-Agent hat nicht geantwortet.“)
  statt ewigem „⏳“ – Re-Klick bleibt möglich.

### 🧪 Tests
- Neuer Harness `tests/test-v67-ui.html`: **44/44** (⟳-Sichtbarkeit/Rahmen,
  Cache-Badge, Inject-Buttons, Entitäts-Matching mit echter Geldbaum-Mama-
  Shape, Cache-/KI-/Partial-Pfade, Watchdog, Fehler-Pfade, Ende-zu-Ende-UI
  mit Klick auf 🔌). Bestehend grün: v6.5 UI 27/27 · Bibliothek 24/24 ·
  Injector 32/32.

## ✨ v6.6.0 (Bibliothek-Auto-Wiederherstellung aus Server-Entitäten)

### 🌱 Die Bibliothek ist auf neuem Browser/Gerät nicht mehr leer
- **Ursache:** Bibliothek + Favoriten lagen ausschließlich im Browser-localStorage –
  strikt pro Gerät UND pro Origin. Neuer Browser (oder anderer Rechner) = leere
  Bibliothek, auch wenn der Server alle Pflanzen kennt. (v6.5 bot Export/Import
  als manuelle Brücke.)
- **Neu: `opbLibrarySeed()`** – die Karte füllt fehlende Bibliotheks-Einträge jetzt
  automatisch aus den `openplantbook.*`-Arten-Entitäten AUF DEM HA-Server: Diese
  Entitäten enthalten die vollständigen Pflanzendaten (5 Care-Texte, Messwerte,
  Bild-URL, common_names), werden bei jedem Fetch erzeugt und existieren
  browserunabhängig. Seeding läuft bei jedem `hass`-Update und beim Öffnen des
  Bibliothek-Tabs.
- **Anzeigename** = common_name der UI-Sprache, falls die Entität welche liefert
  (z. B. „Aloe Vera“ bei `de`), sonst der botanische Name. **Zeitstempel** =
  `last_updated` der Entität (konsistente Merge-Semantik über Geräte hinweg).
- **Schutz:** Vorhandene Einträge werden NIE überschrieben (nur Lücken füllen;
  die Pflege besteht Einträge bleibt Sache des Syncs). Umbenannte Einträge
  behalten ihren Namen. Gelöschte Einträge erhalten einen **Tombstone**
  (`library_removed`, Cap 300) und werden durch Seeding NICHT wiedererweckt –
  bewusstes erneutes Öffnen (upsert) löscht den Tombstone.
- **Geräteübergreifend:** Export trägt die Tombstones jetzt mit; Import merget
  sie (neuerer ts gewinnt) – Löschungen erwachen auf anderen Browsern nicht mehr.
- **Grenzen (ehrlich):** Arten-Entitäten existieren nur, solange der Cache der
  Integration die Pflanze kennt (sie werden beim Ablaufen entfernt); Favoriten und
  KI-Übersetzungen bleiben browser-lokal (keine serverseitige Referenz) – dafür
  Export/Import.
- **Tests:** Neuer Harness `tests/test-v66-library.html`: **24/24** (Fixture = echte
  Server-Entitäts-Shape, Seed, Tombstones, Cap, Export/Import-Merge,
  Karten-Integration). Alle übrigen Harnesse bleiben grün: v6.5 UI 27/27 ·
  Injector 32/32 · v6.3-Standalone 200/200.

## ✨ v6.5.0 (Echter Refresh, 🎲 Zufalls-Knopf, Rate-Limit-Cooldown, Export/Import)

### 🔁 Echter Refresh-Button (⟳)
- Der ⟳-Knopf erzwingt jetzt `cache: false` beim `openplantbook.get` –
  bisher las er nur den 24-h-Cache der Integration und wirkte wie ein
  No-Op („Knopf tut nichts“, kein Fehler). Busy-Spinner (Icon rotiert)
  während des Ladens; der Retry-Knopf im Fehlerzustand erzwingt ebenso
  einen Neuladefetch.

### 🎲 „Neue Zufallspflanze“-Knopf
- Neuer Würfel-Button neben ⟳ in der Plant-Card: startet manuell einen
  Roll (Suche → Auswahl → Laden). Im `fixed`-Modus bleibt der Wurf
  temporär – der nächste Load zeigt wieder die konfigurierte Art
  (kein State-Write).

### ⏳ Rate-Limit-Cooldown
- OpenPlantbook drosselt kurzfristig (HTTP 429 „throttled“, Recovery
  ~1 min – live verifiziert 12/2026). Nach einem Rate-Fehler sperrt die
  Karte API-Calls (Suche, Rolls, Refreshs) für 90 s und zeigt einen
  dezenten blauen Hinweis statt einer Fehlerwelle; die Suche läuft nach
  Ablauf automatisch erneut. Keine Endlos-Fehler mehr bei Call-Stürmen
  (Tippen + Zufallsrolls + mehrere Geräte).

### 🔵 Neues Icon-Design
- ⟳-Unicode durch Inline-SVG ersetzt (`mdi:refresh`, Material Design
  Icons, Apache 2.0 – dieselbe Ikonenfamilie wie HA), blau (#2196f3),
  konsistente Proportionen; handgebaute Würfel-Fläche für den 🎲-Knopf.
  Beide Buttons mit Hover-Rand in Blau, ⟳ spinnt während des Ladens.

### 💾 Bibliotheks-Export/Import
- Bibliothek + Favoriten + Übersetzungen + Volkssnamen als JSON-Datei
  exportieren und auf anderen Geräten/Browsern importieren (Merge: neuerer
  Eintrag gewinnt; umbenannte Einträge behalten ihren Anzeigamen).
  localStorage ist pro Gerät/Origin – Export/Import überbrückt
  Browserwechsel, Gerätewechsel und Storage-Resets. In der Bibliotheks-
  Ansicht: Export-/Import-Knöpfe + „Alle aktualisieren“ (SVG-⟳, erzwingt
  `cache: false`); jeder Eintrag hat ein eigenes ⟳.

### 🌸 Beispiel-Pflanze: Monstera → Diphylleia grayi
- Alle Beispiele (README, Code-Doku, Such-/Editor-Platzhalter, Test-
  Fixtures) nutzen jetzt `diphylleia grayi` („Skelettenblume“) statt
  `monstera deliciosa`. Hintergrund: Monstera hat sich als Beispiel
  als untauglich erwiesen – der blinde pid `monstera` existiert nicht
  (404 → die Integration crasht mit `KeyError`), und die Care-Texte von
  `monstera deliciosa` enthalten Tippfehler („dead andyellowish leaves“).
  `diphylleia grayi` ist komplett funktionsfähig (live verifiziert:
  detail + care + image OK); der Gattungsname allein (`diphylleia`) → 404
  wie erwartet, der volle pid funktioniert.

### 🧪 Tests
- Neuer UI-Harness `tests/test-v65-ui.html`: **27/27** (SVG-Icons, echtes
  `cache:false`-Refresh, 🎲-Trigger, Rate-Limit-Cooldown, fixed-Modus-
  temporärer Roll, Export-Payload, Import-Merge/Rename-Schutz/Invalid-File).
- `tests/test-care-injector.html`: **32/32** · `tests/test-v6-standalone.html`
  (eingefrorener v6.3.0-Snapshot): **200/200 OK** — alle grün.

## ✨ v6.4.0 (Care-Text-Injector für Olen's Flower-Cards)

### 🌐 Care-Text-Injector (`openplantbook-care-injector.js`, NEU)
- **Übersetzt die Pflegehinweise von Olen's Flower-Cards** (`flower-card`,
  `flower-care-card`, `flower-care-agenda` aus homeassistant-plant) **im
  Browser**: die `care_*`-Attribute der Pflanzen-Entitäten werden beim LESEN
  übersetzt. Kein Fork seiner Integration/Karte, keine Eingriffe ins Backend –
  der originale Entitäts-State bleibt Englisch (Automations, Historie und
  Logbuch bleiben unberührt).
- **Hintergrund:** Die OpenPlantbook-API übersetzt per `lang`-Parameter nur die
  Volkssnamen (`alias`) – Care-Texte kommen immer in DB-Sprache (i. d. R.
  Englisch), und öffentliche Pflanzen sind upstream nicht editierbar
  (`plant/update` klont sie ins eigene Profil). Ein Sprachwechsel der
  Pflegehinweise ist also weder in der Karte, noch in der Integration, noch in
  der API möglich – deshalb Injection auf State-Ebene.
- **Gemeinsamer Übersetzungs-Cache:** Was in der Wiki-Karte übersetzt wird
  (KI/Cache), erscheint sofort in den Flower-Cards – und umgekehrt: KI-
  Übersetzungen des Injectors landen in derselben Cache-Sektion
  (`opb_wiki_cache_v2` → `translations`, `partial`/`missing`-kompatibel zur
  Wiki-Karten-Migration). propagation in Echtzeit über `setItem`-Hook +
  30-s-Polling als Fallback.
- **KI-Übersetzung (optional):** `conversation/process` mit dem zweistufigen
  Toleranz-Ansatz der Wiki-Karte (Stufe 1 JSON → Stufe 2 Zeilenformat,
  `/no_think` fest im Prompt, keine Sampling-Parameter), In-Flight-
  Deduplizierung + 15-Minuten-Cooldown bei Fehlern.
- **Offline-Wörterbuch:** `dictionary` (Exakt-Treffer mit case-insensitivem
  Fallback) – als Community-Startpaket teilbar.
- **Sprache:** folgt der Wiki-Karte mit derselben Priorität (gespeicherte
  Dropdown-Wahl `opb_wiki_lang` > Config `language` > System) – Sprachwechsel
  wirken ohne Neuladen (Klon-Cache wird bei Sprachwechsel invalidiert).
- **Integration in die Wiki-Karte:** Neue Option `inject_translations`
  (Default an; Opt-out per YAML/Editor-Checkbox) – die Wiki-Karte lädt die
  Injector-Datei aus dem eigenen Repo-Ordner (Wiki- UND Plant-Karte) und
  installiert sie. Stellenbetrieb ohne Wiki-Karte: Resource einbinden +
  `type: custom:openplantbook-care-injector` (kleiner Status-Chip, optional
  `show_status: false`).
- **Robustheit:** Passthrough-Proxy (nicht übersetzbare States → originales
  Objekt, referenzstabil), jede Übersetzung in try/catch (kann nie die Karte
  brechen), `hass.states`-Ersetzung durch das Frontend wird abgefangen,
  `window.__openplantbookCareInjector.uninstall()` macht alles rückgängig.
  Verifiziert mit einem 28-Test-Fall-Harness (Headless-Browser): Passthrough,
  Wörterbuch, Cache-Pfad, Hook-Propagation, KI-Pfad (partial/missing),
  Re-Render-Nudge, Sprach-Priorität, States-Ersetzung, Uninstall.

## ✨ v6.3.0 (Sprach-Semantik final, Fehler-Toleranz, show_care, Translate-Fixes)

### 🌐 Sprach-Semantik final
- **„🌐 Auto“ ohne Suffix:** Die Auto-Option heißt nur noch „🌐 Auto“ – das
  aufgelöste Suffix „(DE)“ entfällt (Karte UND Editor). Auto bleibt =
  Systemsprache: `navigator.language(s)` → `hass.language` → `en`.
- **Inhalt folgt dem Sprachwechsel OHNE Buttondruck:** Liegt für `pid|Sprache`
  ein frischer Cache-Treffer, wird er zur Render-Zeit SOFORT angewendet
  (Detailansicht, Modal, show_care). Fehlt die Übersetzung, bleiben die
  Originaldaten der API als harter, permanenter Fallback sichtbar
  („Grunddaten für eine erneute Übersetzung sind trotzdem da“) – dezent
  ergänzt um den Hinweis „(noch nicht übersetzt – Originaldaten)“.
- **Suchliste lokalisiert:** Anzeigename der Suchergebnisse wird zur
  Render-Zeit über `opbLibDisplayName` aufgelöst (names-Cache/Bibliothek der
  UI-Sprache); API-Name (EN) bleibt Fallback.

### 🛡 Fehler-Toleranz in der Karte (Integration bleibt unangetastet)
- **Mindestlänge 3 für Suchaliasse:** Die API lehnt Aliasse < 3 Zeichen mit
  400 ab – Suchanfragen unter 3 Zeichen werden nie mehr gesendet (lokale
  Treffer + Hinweis statt API-Fehlerwelle); Debounce (400 ms) bleibt.
- **Random-Modus mit gültigen Aliassen:** Der Wurf baut aus dem gezogenen
  Buchstaben einen gültigen 3-Zeichen-Alias (Buchstabe + gewichtetes
  Folgezeichen-Paar aus echten GBIF-Gattungsdaten –
  `data/alias-continuations.json`, inline als `OPB_ALIAS_PAIRS`; Fallback:
  globale Top-Paare). Roll-Diagnostik pro Versuch via `console.debug`.
- **Service-Fehler sichtbar + Retry:** Jeder `callService`-Fehler (such/get –
  z. B. Rate-Limit, Auth, Integrationsfehler) wird abgefangen und in der
  Karte sichtbar (Fehler-Text + Retry-Knopf) statt als Endlos-Zustand.
  Zusätzlich Watchdog (15 s): kommt die Pflanzen-Entität nicht (z. B. 404 bei
  ungültigem pid – die Integration liefert dann `{}` OHNE Fehler), erscheint
  ein Fehler mit Hinweis („Name exakt wie in den Suchergebnissen“,
  z. B. „fuchsia triphylla“ statt „monstera“).

### 🔧 Übersetzen/Fixes (Design+Logik+Position des Übersetzen-Buttons bleiben)
- **„Haken“ bei Übersetzen/⟳ behoben:** Das busy-Flag (`_trBusy` /
  `opbModal.translating`) wird bedingungslos im `finally` zurückgesetzt –
  nach Fehler/Abort ist ein Re-Klick immer möglich; Diagnose via
  `console.debug`. Betrifft Wiki-Detail UND Plant-Card-Modal (geteilter Pfad).
- **⟳-Kreis vergrößert:** Pfeil im blauen „Neu übersetzen“-Kreis deutlich
  größer (30-px-Kreis, 1.15em-Pfeil) – beide Karten.

### 🌱 Plant-Card
- **NEU `show_care` (Opt-in, Default `false`):** Pflegehinweise unter dem
  Bild – Sprach-Semantik wie oben (frische Cache-Übersetzung sofort, sonst
  Originaldaten), i18n in allen 7 Sprachen, Editor-Toggle.
- **Fixed-Modus-Guard + Random-Fehlerpfade** wie unter „Fehler-Toleranz“;
  Testpflanze/Stub: „fuchsia triphylla“ (der ungültige blinde `monstera`-Stub
  → 404 entfällt).

### 🧪 Tests & Style
- Harness `tests/test-v6-standalone.html` auf v6.3.0 erweitert (Sprachwechsel
  ohne Button, Mindestlänge-/Error-Pfade, Busy-Reset, Alias-Gültigkeit über
  26 Buchstaben × 200 Ziehungen, show_care, Watchdog) – **200/200 OK**.
- Zoom-/Style-Fix aus v6.2.1 als Regressionstests verankert (flex-wrap,
  flex:none, max-width).

### ℹ️ Kompatibilität
- Cache-Schema unverändert (nur additive Keys), hacs.json unberührt,
  Single-File-Architektur ohne neue Dependencies.

## 🐛 v6.2.1 (Sprach-Dropdown: Style, „Auto“ = Systemsprache, Flicker-Fix)

- **„⚙ Config folgen“ entfernt:** Die Option war überflüssig – „🌐 Auto“
  erledigt dasselbe: Die Auto-Auswahl löscht die gespeicherte Laufzeit-Wahl
  (localStorage `opb_wiki_lang`), damit `language` aus der Config/YAML bzw.
  die System-Sprache wieder wirkt.
- **„Auto“ = Systemsprache:** Vorher folgte „Auto“ nur der HA-Oberflächensprache
  (`hass.language`) – dadurch wirkte es auf den ersten Blick wie die UI-Sprache
  statt der Systemsprache. Neu: `navigator.language(s)` (Browser/Betriebssystem)
  → `hass.language` → `en`. Die Auflösung bleibt im Label sichtbar
  („🌐 Auto (RU)“); Titel/Tooltip, Editor und README erklären die Priorität:
  **explizite Dropdown-Wahl > `language` (Config/YAML) > Auto = Systemsprache
  → HA-UI → en**.
- **Flicker-Fix:** Die Dropdown-Optionen werden nie mehr neu gebaut, solange
  das Menü Fokus/offen hat (ausstehende Updates werden bis zum `focusout`
  deferred); das Titel-Attribut ändert sich nur bei echtem Textwechsel (kein
  Attribut-Churn pro hass-Tick). Betrifft beide Karten (Wiki + Plant-Card).
- **Style-Fix:** Kopfzeile darf umbrechen (`flex-wrap`), Sprach-Select
  `flex: none` + `max-width` – kein Überstehen bei hohem Seiten-Zoom mehr;
  das „Riesen-Feld“ bei 2-Zeichen-Auswahl kam vom langen Options-Text
  („⚙ Config folgen (XX)“) und entfällt mit der Option.
- **Kompatibilität:** Gespeicherte Laufzeit-Wahl bleibt erhalten; ein
  gespeichertes „auto“ (Alt-Wahl aus v6.2.0) gilt ab jetzt wieder als
  „keine explizite Wahl“ (Config/System wirkt). Cache/Migration unverändert.

## ✨ v6.2 (Teilübersetzungs-Fix + Sprach-UX + Kopier-Button + Random-Modus)

### 🔧 BUGFIX „Teilübersetzung bleibt hängen“ (Hauptbug)
- **Ursache:** LLM-Antworten, die NUR `common_names` lieferten (ohne Care-
  felder), galten trotzdem als „fertig“: `opbStoreTranslation` cachete
  `translations[key]` nur bei nicht-leerem `result.map`, `names` aber IMMER
  → das Ergebnis galt als fresh, `opbEnsureNamesBackground` übersprang (names
  frisch), das Render fiel auf `care[k]` (EN) zurück – auch nach mehrfachem
  Übersetzen.
- **Fix:** Translationseinträge können jetzt `{ts,map,partial:true,missing:[…]}`
  sein (KEINE eigene Cache-Sektion – das Flag sitzt am Eintrag; abwärtskompatibel:
  ohne Flag = komplett). Die Care-UI zeigt „Übersetzung unvollständig (fehlt: …)“.
  Übersetzen-Button UND ⟳-Force verwerfen einen Partial-Cache nicht, sondern
  fordern NUR die fehlenden Care-Felder nach (Stufe 2 gezielt,
  `opbCompleteTranslation`). `opbEnsureNamesBackground` überspringt bei
  names-frisch + fehlender/teilweiser Übersetzung nicht mehr still (Auto-
  Completion nur wenn `translate_auto`; manueller Button immer). Die Migration
  erkennt alte Defekt-Einträge (names frisch, translations leer/teil) beim
  Laden und macht sie sichtbar/reparierbar. Cache-Keys der Übersetzung nutzen
  nur die aufgelöste Sprache (nie „auto“). Der Render-Guard blockiert das
  Speichern von Übersetzungen NIEMALS (Round-Trip getestet).

### 🌐 Sprachwahl-UX („Config stand auf auto, UI zeigte RU“)
- Die effektive Sprache ist jetzt sichtbar: Dropdown-Option „⚙ Config folgen (XX)“
  (löscht die gespeicherte Laufzeit-Wahl → `language` aus Config/YAML wirkt
  wieder), „🌐 Auto (XX)“ zeigt die Auflösung. Titel des Dropdowns + Editor
  erklären die Priorität: **gespeicherte Wahl > language (Config) > auto >
  Systemsprache (→ en)**.
- Der Editor warnt, wenn im Browser eine Laufzeit-Wahl gespeichert ist.
  Sonst unverändert.

### 📋 Kopier-Button (grün, rechteckig, Kleinschrift)
- Neben dem Übersetzen-Button in Wiki-Detailansicht UND Modal (gleiche
  Designsprache wie der Translate-Button, reines CSS, keine Icon-Dateien).
  Kopiert EINEN Plaintext-Block (UTF-8, pastebar in jeden Texteditor/Notiz-
  Chat): Anzeigename (botanischer Name), gewöhnliche Namen, Pflege mit
  Sprachangabe (übersetzt wenn vorhanden, sonst Original), Optimale
  Bedingungen (min–max + Einheit je Messwert), Bild als URL-Textzeile,
  Quelle + Datum + Sprache.
- **Insecure Context** (HA auf `http://192.168.x.x`): `navigator.clipboard`-
  Prüfung + Fallback über verstecktes `<textarea>` +
  `document.execCommand('copy')`. Feedback ~2 s („✓ Kopiert“), Fehler werden
  sichtbar (nie stillschweigend). Keine API-Calls (liest Cache/Entitäts-States).
- Config: `show_copy_button` (Default `true`).

### 🎲 Random-Modus für `openplantbook-plant-card` (alles Opt-in)
- Neue Config-Keys: `plant_mode` (`fixed`|`daily`|`interval`|`every_load`,
  Default `fixed` = bisheriges Verhalten), `interval_hours` (Default 24),
  `min_roll_minutes` (Default 10, nur every_load), `auto_translate` (Default
  `false` – **verbraucht LLM-Tokens**), `show_translate`,
  `show_lang_selector`, `show_image_refresh` (alle Default `true`).
- Algorithmus: gewichteter Zufallsbuchstabe (`data/letter-frequencies.json` –
  GBIF-Gattungsstatistik, 3800 von 72827 Plantae-Gattungen; Top: C/P/S/A) →
  Suche über den bestehenden Such-Pfad → 0 Treffer: bis zu 3 weitere
  Buchstaben-Versuche → Eintrag wählen (len≤2: History übersprungen; Index
  IMMER < len) → History (letzte ~20 pids in `roll_history`, frische werden
  bevorzugt – so wächst die eigene Bibliothek) → `opbLibraryUpsert`.
- Roll-Timing/State: `daily` rollt bei Kalendertags-Wechsel, `interval` nach
  X Stunden, `every_load` NUR bei echtem (Neu-)Load (Modul-Flag +
  `min_roll_minutes`-Abstand – nie bei jedem hass-Tick). State pro
  Karten-Config namespaced (`opb_plantcard_state`) – zwei Plant-Cards
  überschreiben sich nicht. `fixed`: kein Roll, keine State-Writes.
- **API-Hinweis:** Die Integration cached 24 h, aber jede neue Art = neuer
  API-Call → Rate-Limit beachten (Editor-Hinweis).
- Plant-Karte hat jetzt einen eigenen visuellen Editor (getConfigElement);
  der Editor zeigt pro Kartentyp nur dessen Optionen. Alle neuen Keys
  überleben den Reload (YAML↔UI-Round-Trip).

### 📦 Sonstiges
- Version 6.2.0 (`OPB_VERSION` + `window.__openplantbookVersion`).
- Cache-Änderungen → idempotente Migration (bestehende v2-Daten laufen
  weiter; Cache-Key unverändert).
- Alle neuen Strings i18n in allen 7 Sprachen (`copy`, `copied`, `copyFail`,
  `translatePartial`, `followConfig`, `langPriority`, `picking`,
  `plantRefresh`, `optimal`, `fetched`, `langWord`, `imgWord`, `source`).
- Harness `tests/test-v6-standalone.html` erweitert → **130/130 OK** (u. a.
  Copy + execCommand-Fallback, Gewichtungsfunktion, Index-Cap, Roll-History,
  partial-Migration, Partial-Flow-Akzeptanztest, Roll-Flow, Sprach-UX,
  Plant-Editor-Round-Trip, Render-Guard).
- Keine neuen Dependencies, kein Build-Step (eine JS-Datei).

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
