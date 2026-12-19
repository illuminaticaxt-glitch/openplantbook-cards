/* ═══════════════════════════════════════════════════════════════════════════
 * OpenPlantbook Care-Text-Injector – v1.2.0
 * ═══════════════════════════════════════════════════════════════════════════
 * ── NEU in v1.2 ──────────────────────────────────────────────────────────
 * • ROBUSTHEIT (Wiki-Karte v6.7.1 ruft sie bei JEDEM hass-Update auf):
 *   – ensureInstalled(hass, opts): installiert (erneut), falls der Proxy
 *     fehlt – z. B. weil die Erstinstallation fehlschlug, das Frontend das
 *     hass-Objekt austauschte oder die Injector-Datei später kam. Bisher
 *     gab es nur EINEN Installationsversuch (beim Script-Load) – schlug
 *     der fehl, blieb der Injector für die ganze Sessioninaktiv.
 *   – stats().proxyActive / stats().installError: Diagnose, WARUM die
 *     Flower-Cards nicht übersetzen (Proxy inaktiv? Fehlergrund?).
 *   – Die Wiki-Karte verifiziert nach jedem 🔌-Inject den Lesepfad
 *     rück und meldet im Feedback, ob der Proxy tatsächlich übersetzt.
 *
 * ── NEU in v1.1 ──────────────────────────────────────────────────────────
 * • 🔌 INJECT-KNOPF DER WIKI-KARTE (ab v6.7): Die Wiki-Karte hat in
 *   Detailansicht + Info-Fenster einen „🔌 Injecten“-Knopf. Er übersetzt
 *   die Pflegehinweise der geöffneten Pflanze in die gewählte Sprache
 *   (Cache zuerst, sonst KI), schreibt sie in den gemeinsamen Cache und
 *   stößt diese Datei über das neue refreshNow() an – die Flower-Cards
 *   zeigen die Übersetzung danach SOFORT (kein Warten auf den Poll).
 * • refreshNow() ist Teil der öffentlichen API
 *   (window.__openplantbookCareInjector.refreshNow()).
 * Übersetzt die Pflegehinweise (care_*-Attribute) von Pflanzen-Entitäten
 * IM BROWSER – damit Olen's Flower-Cards (flower-card, flower-care-card,
 * flower-care-agenda aus homeassistant-plant) die Pflegehinweise in der
 * gewählten Sprache zeigen, OHNE dass seine Integration oder Karte
 * angefasst/geforket wird.
 *
 * ── Warum das nötig ist ───────────────────────────────────────────────────
 * Die Pflanzen-Integration (Olen/homeassistant-plant) holt statische
 * Pflegehinweise pro Art von OpenPlantbook (API: GET /plant/detail/<pid>/
 * ?include=care) und persistiert sie im Config-Entry; sie erscheinen dann
 * als State-Attribute (care_watering, care_sunlight, care_soil,
 * care_pruning, care_fertilization) der Pflanzen-Entität. Die
 * OpenPlantbook-API selbst übersetzt per `lang`-Parameter NUR die
 * Volkssnamen (alias) – Care-Texte werden von der API/DB nie übersetzt
 * (verifiziert am öffentlichen OpenAPI-Schema open.plantbook.io/api/schema/,
 * Stand 12/2026). Es gibt weder in der Integration noch in der Karte noch
 * in der API einen Weg, die Sprache der Pflegehinweise zu wechseln.
 *
 * ── Wie es funktioniert ───────────────────────────────────────────────────
 * Der Injector umbaut `hass.states` zur Laufzeit in einen Proxy
 * (Übersetzung beim LESEN): Liest eine Karte einen Pflanzen-State, werden
 * die care_*-Attribute durch Übersetzungen ersetzt – sofern für einen Text
 * eine Übersetzung existiert in (Priorität):
 *   1) `dictionary` – exakte Zuordnung Original→Übersetzung (offline,
 *      deterministisch, für Community-Start-Pakete teilbar),
 *   2) dem GEMEINSAMEN Übersetzungs-Cache der Wiki-Karte (localStorage
 *      `opb_wiki_cache_v2` → `translations["<pid>|<lang>"].map`) – was in
 *      der Wiki-Karte übersetzt wurde, landet so automatisch auch in den
 *      Flower-Cards (und umgekehrt, s. 3),
 *   3) KI-Übersetzung via `conversation/process` (wenn `ai: true`) –
 *      Ergebnisse werden in denselben gemeinsamen Cache zurückgeschrieben
 *      (dieselbe Struktur, `partial`/`missing`-kompatibel zur Wiki-Karte,
 *      migrationssicher).
 *
 * Der originale State wird NIE verändert – nur ein flacher Klon mit
 * übersetzten care_*-Attributen returned wird (zwischengespeichert pro
 * Entität + last_updated + Cache-Epoch → referenzstabil). Alles andere
 * (Entitäten-Historie, Logbuch, Spracherkennung, Automations, die den
 * echten State lesen) bleibt unangetastet.
 *
 * ── Installation ──────────────────────────────────────────────────────────
 * A) ÜBER DIE WIKI-KARTE (Opt-in, Default AUS seit Wiki-Karte v6.8.1):
 *    Option `inject_translations: true` in der Wiki-Karte
 *    (openplantbook-wiki-card.js). Ohne explizites `true` lädt die
 *    Wiki-Karte diese Datei NICHT und installiert sie nicht – der
 *    hass.states-Proxy und der Storage-Hook kommen dann nicht zustande.
 *    Die Wiki-Karte lädt diese Datei aus ihrem eigenen Ordner
 *    (gleiches HACS-Repo) und installiert sie. Sprache/Agent/translate_auto
 *    folgen der Wiki-Karte inkl. Laufzeit-Sprachdropdown.
 *
 * B) STELLENDEIL (Dashboards OHNE Wiki-Karte):
 *    1. Einstellungen → Dashboards → Ressourcen:
 *       /hacsfiles/openplantbook-cards/openplantbook-care-injector.js
 *       (Typ: JavaScript/Script, wie üblich)
 *    2. Eine Karte aufs Dashboard legen (rendert kleinen Status-Chip):
 *       type: custom:openplantbook-care-injector
 *       language: auto            (optional: auto | ru | de | zh | en | fr | es | pt …)
 *       agent: conversation.xxx   (optional: Conversation-Agent für die KI)
 *       ai: false                 (optional: Care-Texte per Agent übersetzen)
 *       domains: [plant]          (optional: zu übersetzende Entitäts-Domains)
 *       show_status: true         (optional: Status-Chip an/aus – Default an)
 *       poll_seconds: 30          (optional: Cache-Polling; 0 = aus. Der
 *                                  setItem-Hook wirkt parallel in Echtzeit.)
 *       dictionary:               (optional: Exakt-Treffer, offline)
 *         "Drought-resistant; water when soil is dry.": "Trockenheitsverträglich; gießen, wenn die Erde trocken ist."
 *
 * ── Sprach-Priorität (wie die Wiki-Karte v6.3+) ───────────────────────────
 *   1) Laufzeit-Wahl aus dem Wiki-Karten-Dropdown (localStorage
 *      `opb_wiki_lang`)
 *   2) `language`-Option (≠ "auto")
 *   3) "auto" = Systemsprache: navigator.language → hass.language → en
 *
 * ── Diagnose ──────────────────────────────────────────────────────────────
 * Konsole: `window.__openplantbookCareInjector.stats()` – und
 * `window.__openplantbookCareInjector.uninstall()` macht alles rückgängig.
 * Lade-Marker: "OpenPlantbook-Care-Inject v1.0.0 geladen" (Konsole).
 *
 * ── Grenzen (bewusst) ─────────────────────────────────────────────────────
 * • Nur Frontend: Karten, die Care-Texte aus den State-Attributen lesen,
 *   sehen die Übersetzung; der echte Entitäts-State bleibt Englisch (kein
 *   Nebeneffekt auf Automations etc.).
 * • `state_changed`-Event-Payloads werden NICHT umgeschrieben – die
 *   Flower-Card-Familie liest ihre Care-Texte über `hass.states[...]`
 *   (attributes.ts / care/model.ts) → abgedeckt.
 * • Karten, die Care-Texte in eigene interne State-Objekte kopieren OHNE
 *   hass.states zu lesen, sind nicht abgedeckt.
 * • `openplantbook.*`-Species-Entitäten (Rohdaten der OPB-Integration)
 *   werden NICHT übersetzt (Default domains: [plant]) – sie sind die Quelle
 *   für die Wiki-Karte, die selbst übersetzt.
 * ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  const OPB_INJECT_VERSION = "1.2.0";
  const OPB_CACHE_KEY = "opb_wiki_cache_v2";        // GEMEINSAM mit der Wiki-Karte
  const OPB_LANG_KEY = "opb_wiki_lang";             // gemeinsame Laufzeit-Sprachwahl
  const OPB_COOLDOWN_KEY = "opb_inject_cooldown_v1"; // Injector-intern (KI-Fehler-Cooldown)
  const CARE_FIELDS = ["watering", "sunlight", "soil", "pruning", "fertilization"];
  const LANGS = ["ru", "de", "zh", "en", "fr", "es", "pt"];
  const LANG_NAMES = {
    ru: "Russian", de: "German", zh: "Simplified Chinese",
    en: "English", fr: "French", es: "Spanish", pt: "Portuguese",
  };
  // Karten, die Care-Texte über hass.states lesen → nach KI-Ergebnis anstoßen
  const FLOWER_TAGS = ["flower-card", "flower-care-card", "flower-care-agenda"];
  const ENTITY_RE = /^[a-z_][a-z0-9_]*\.[a-z0-9_]+$/;
  const AI_COOLDOWN_MS = 15 * 60 * 1000;   // KI-Versuch pro key+lang nach Fehlschlag
  const LANG_MEMO_MS = 2000;               // Sprach-Auflösung memoisieren (Read-Pfad!)

  /* ─────────────────────────── Zustand ─────────────────────────── */
  let installedHass = null;      // das hass-Objekt, auf dem installiert wurde
  let realStates = null;         // aktueller (echter) states-Ziel-Objekt
  let proxyRef = null;           // der Proxy, den hass.states liefert
  let origDescriptor = null;     // Original-Deskriptor für uninstall()
  let storagePatched = false;
  let origSetItem = null;
  let origRemoveItem = null;
  let injectorSetItem = null;
  let pollTimer = null;
  let translationEpoch = 0;      // bump → Klon-Cache ungültig
  let cacheRaw = null;           // letzter gesehener localStorage-Rohstring
  let installError = null;       // v1.2: Grund der (letzten) Installationsstörung
  let statesGetFn = null;        // v1.2: Referenz auf den aktiven states-Getter
  let memTranslations = new Map(); // "pid|lang" → Entry (exakte Keys)
  let memLower = new Map();        // "pid|lang" (klein) → Entry (Fallback-Lookup)
  let langMemo = null;
  let cloneCache = new Map();      // entity_id → {lu, epoch, clone}
  let cooldowns = null;            // gecachte Cooldown-Tabelle
  const aiInFlight = new Map();    // key → Promise (Deduplizierung)
  const aiTried = new Map();       // key → {status:"ok"|"fail", ts}
  const warned = new Set();
  const statsData = {
    entitiesSeen: new Set(),  // Pflanzen-Entitäten mit Care-Feldern
    translated: new Set(),    // davon mit Übersetzung
    aiPending: 0, aiDone: 0, aiFailed: 0,
  };

  let options = {
    language: "auto",
    agent: "",
    ai: false,
    domains: ["plant"],
    dictionary: null,
    poll_seconds: 30,
  };

  /* ─────────────────────────── Hilfsfunktionen ─────────────────── */
  function safeGet(k) {
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }
  function safeSet(k, v) {
    try { localStorage.setItem(k, v); return true; } catch (e) { return false; }
  }
  function warnOnce(id, msg) {
    if (warned.has(id)) return;
    warned.add(id);
    console.warn("[openplantbook-inject] " + msg);
  }
  function langName(l) { return LANG_NAMES[l] || String(l).toUpperCase(); }

  /* Sprach-Auflösung – exakt die Priorität der Wiki-Karte (v6.3):
     gespeicherte Dropdown-Wahl > Config-`language` > System (navigator →
     hass.language → en). Memoisiert (Read-Pfad!), Memo-Inputs inkl.
     localStorage-Wahl, damit ein Sprachwechsel im Dropdown sofort wirkt. */
  function resolveLang() {
    const saved = safeGet(OPB_LANG_KEY);
    const hassLang = installedHass && installedHass.language
      ? String(installedHass.language) : null;
    if (langMemo && Date.now() - langMemo.ts < LANG_MEMO_MS
        && langMemo.saved === saved && langMemo.cfg === options.language
        && langMemo.hassLang === hassLang) {
      return langMemo.lang;
    }
    let lang = "auto";
    const sv = String(saved || "").toLowerCase();
    const cfg = String(options.language || "auto").toLowerCase();
    const valid = (l) => !!l && l !== "auto"
      && (LANGS.indexOf(l) >= 0 || /^[a-z]{2}$/.test(l));
    if (valid(sv)) lang = sv;                    // 1) Laufzeit-Wahl (Wiki-Dropdown)
    else if (valid(cfg)) lang = cfg;             // 2) Config-Option
    if (lang === "auto") {                       // 3) Systemsprache
      let nav = "";
      try {
        nav = String((navigator && (navigator.language
          || (navigator.languages && navigator.languages[0]))) || "");
      } catch (e) { /* navigator fehlt (Test-Umgebung) */ }
      nav = nav.slice(0, 2).toLowerCase();
      const hl = hassLang ? hassLang.slice(0, 2).toLowerCase() : "";
      lang = (LANGS.indexOf(nav) >= 0) ? nav : ((LANGS.indexOf(hl) >= 0) ? hl : "en");
    }
    langMemo = { ts: Date.now(), lang: lang, saved: saved,
                 cfg: options.language, hassLang: hassLang };
    return lang;
  }

  /* ─────────────── Cache (gemeinsame Wiki-Sektion) ─────────────── */
  function parseCache() {
    const exact = new Map();
    const lower = new Map();
    const raw = safeGet(OPB_CACHE_KEY);
    if (!raw) return { raw: raw, exact: exact, lower: lower };
    try {
      const obj = JSON.parse(raw);
      const tr = obj && obj.translations;
      if (tr && typeof tr === "object" && !Array.isArray(tr)) {
        Object.keys(tr).forEach((k) => {
          const e = tr[k];
          if (e && typeof e === "object" && e.map && typeof e.map === "object") {
            exact.set(k, e);
            lower.set(String(k).toLowerCase(), e);
          }
        });
      }
    } catch (e) { /* defekter Cache → als leer behandeln */ }
    return { raw: raw, exact: exact, lower: lower };
  }

  function mapsEqual(a, b) {
    if (a.size !== b.size) return false;
    let same = true;
    a.forEach((v, k) => { if (!b.has(k) || b.get(k) !== v) same = false; });
    return same;
  }

  /* Rohstring-Vergleich (billig); nur bei echter Änderung parsen + mappen.
     Returns: true wenn sich die Übersetzungs-Sektion GEÄNDERT hat. */
  function refreshFromStorage() {
    const raw = safeGet(OPB_CACHE_KEY);
    if (raw === cacheRaw) return false;
    cacheRaw = raw;
    const parsed = parseCache();
    const changed = !mapsEqual(memTranslations, parsed.exact);
    memTranslations = parsed.exact;
    memLower = parsed.lower;
    return changed;
  }

  /* Ein Cache-Write (eigener oder der Wiki-Karte) → Epoch-Bump → Klon-Cache
     leer → Karten anstoßen. Idempotent: gleicher Inhalt → kein Bump. */
  function onCacheWrite() {
    if (!refreshFromStorage()) return;
    translationEpoch++;
    cloneCache.clear();
    nudge();
  }

  /* Ergebnis speichern: frisch lesen + MERGEN (nie fremde Sektionen oder
     andere Sprachen anfassen), Format wie die Wiki-Karte ({ts, map}
     vollständig, sonst {ts, map, partial:true, missing:[…]}) → die
     Wiki-Karten-Migration (opbMigrateTranslations) bleibt happy. */
  function saveTranslations(key, newMap, expected) {
    let obj = {};
    const raw = safeGet(OPB_CACHE_KEY);
    try {
      const p = raw ? JSON.parse(raw) : null;
      if (p && typeof p === "object" && !Array.isArray(p)) obj = p;
    } catch (e) { obj = {}; }
    if (!obj.translations || typeof obj.translations !== "object"
        || Array.isArray(obj.translations)) {
      obj.translations = {};
    }
    const existing = obj.translations[key];
    const exMap = (existing && typeof existing === "object" && existing.map
        && typeof existing.map === "object") ? existing.map : {};
    const merged = Object.assign({}, exMap);
    Object.keys(newMap || {}).forEach((f) => {
      if (typeof newMap[f] === "string" && newMap[f].trim()) merged[f] = newMap[f];
    });
    const entry = { ts: Date.now(), map: merged };
    if (expected && expected.length) {
      const missing = expected.filter((f) =>
        !(typeof merged[f] === "string" && String(merged[f]).trim()));
      if (missing.length) { entry.partial = true; entry.missing = missing; }
    }
    obj.translations[key] = entry;
    safeSet(OPB_CACHE_KEY, JSON.stringify(obj));
    onCacheWrite(); // Hook greift i. d. R. schon → hier idempotent nachziehen
  }

  /* ─────────────── Storage-Hook + Polling ─────────────── */
  /* setItem/removeItem auf `opb_wiki_cache_v2` abfangen → Übersetzungen der
     Wiki-Karte appearen IN DERSELBEN Tab-Session sofort in den Flower-Cards
     (storage-Events feuern nur cross-Tab!). Passthrough, sonst nichts. */
  function patchStorage() {
    if (storagePatched) return;
    try {
      if (typeof window === "undefined" || !window.Storage
          || !window.Storage.prototype) return;
      const proto = window.Storage.prototype;
      if (injectorSetItem && proto.setItem === injectorSetItem) return; // schon
      origSetItem = proto.setItem;
      origRemoveItem = proto.removeItem;
      proto.setItem = function (k) {
        const r = origSetItem.apply(this, arguments);
        if (k === OPB_CACHE_KEY) onCacheWrite();
        return r;
      };
      proto.removeItem = function (k) {
        const r = origRemoveItem.apply(this, arguments);
        if (k === OPB_CACHE_KEY) onCacheWrite();
        return r;
      };
      injectorSetItem = proto.setItem;
      storagePatched = true;
    } catch (e) {
      warnOnce("storage", "Storage-Hook nicht möglich – Polling bleibt aktiv.");
    }
  }

  function startPolling() {
    stopPolling();
    const sec = Number(options.poll_seconds);
    if (!(sec > 0)) return;
    pollTimer = setInterval(onCacheWrite, sec * 1000);
  }
  function stopPolling() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  /* ─────────────── Karten anstoßen (Re-Render) ─────────────── */
  /* Karten, die Care-Texte über hass.states lesen, zum Neu-Render anstoßen
     (Lit: requestUpdate) + eigenes Event für weitere Karten. */
  function nudge() {
    try {
      if (typeof document !== "undefined" && document.querySelectorAll) {
        FLOWER_TAGS.forEach((tag) => {
          document.querySelectorAll(tag).forEach((el) => {
            if (typeof el.requestUpdate === "function") {
              try { el.requestUpdate(); } catch (e) { /* fremde Karte */ }
            }
          });
        });
      }
      if (typeof window !== "undefined" && window.dispatchEvent
          && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("opb-care-translated", { detail: {} }));
      }
    } catch (e) { /* Nudge ist nur Komfort */ }
  }

  /* ─────────────── Übersetzungsnachschlagung ─────────────── */
  /* Kandidaten-Keys für den Cache-Lookup: die Plant-Integration übergibt die
     Art an openplantbook.get (species_original = konfigurierte species,
     species = Anzeigewert, display_pid). Wiki-Cache-Keys = OPB-pid. */
  function speciesKeys(st) {
    const a = (st && st.attributes) || {};
    const out = [];
    [a.species_original, a.species, a.display_pid].forEach((v) => {
      if (typeof v !== "string" || !v.trim()) return;
      const t = v.trim();
      if (out.indexOf(t) < 0) out.push(t);
      const l = t.toLowerCase();
      if (out.indexOf(l) < 0) out.push(l);
    });
    return out;
  }

  function dictionaryLookup(orig) {
    const d = options.dictionary;
    if (!d || typeof d !== "object" || Array.isArray(d)) return null;
    const t = String(orig).trim();
    if (typeof d[t] === "string") return d[t];
    const lt = t.toLowerCase();
    const keys = Object.keys(d);
    for (let i = 0; i < keys.length; i++) {
      if (String(keys[i]).trim().toLowerCase() === lt
          && typeof d[keys[i]] === "string") {
        return d[keys[i]];
      }
    }
    return null;
  }

  function cacheLookup(keys, field, lang) {
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i] + "|" + lang;
      const e = memTranslations.get(k) || memLower.get(k.toLowerCase());
      const v = e && e.map ? e.map[field] : null;
      if (typeof v === "string" && v.trim()) return v;
    }
    return null;
  }

  /* ─────────────── KI-Übersetzung (conversation/process) ─────────────── */
  /* Kompakte Version des zweistufigen Toleranz-Ansatzes der Wiki-Karte
     (Stufe 1 striktes JSON → Stufe 2 Zeilenformat; "/no_think" fest im
     Prompt; KEINE Sampling-Parameter ans Modell). */
  function parseJsonLoose(txt) {
    let s = String(txt || "").trim();
    s = s.replace(/^```[a-zA-Z]*\s*/, "").replace(/\s*```$/, "");
    const a = s.indexOf("{"), b = s.lastIndexOf("}");
    if (a < 0 || b <= a) throw new Error("Keine JSON-Objekte in der Antwort");
    return JSON.parse(s.slice(a, b + 1));
  }
  function pickFields(parsed, fields) {
    const out = {};
    if (!parsed || typeof parsed !== "object") return out;
    (fields || []).forEach((f) => {
      const v = parsed[f];
      if (typeof v === "string" && v.trim()) out[f] = v.trim();
    });
    return out;
  }
  function parseLinesLoose(txt, fields) {
    const map = {};
    const known = {};
    (fields || []).forEach((f) => { known[f] = true; });
    String(txt || "").split(/\r?\n/).forEach((raw) => {
      let s = String(raw || "").trim().replace(/^[-*•>]+\s+/, "");
      if (!s) return;
      let idx = s.indexOf(":");
      if (idx < 0) idx = s.indexOf("：");
      if (idx < 0) return;
      const field = s.slice(0, idx).replace(/[*_"'`\s]/g, "").toLowerCase();
      const value = s.slice(idx + 1).replace(/[*]/g, "").trim();
      if (!value || !known[field] || (field in map)) return;
      map[field] = value;
    });
    return map;
  }
  function deepFindText(obj, depth) {
    if (!obj || depth > 6) return null;
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) {
        const f = deepFindText(obj[i], depth + 1);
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
        const f = deepFindText(v, depth + 1);
        if (f) return f;
      }
    });
    return best;
  }
  async function callConversation(hass, prompt, lang) {
    const msg = { type: "conversation/process", text: prompt, language: lang };
    if (options.agent) msg.agent_id = options.agent;
    const res = await hass.callWS(msg);
    const cands = [
      res && res.response && res.response.speech && res.response.speech.plain
        && res.response.speech.plain.speech,
      res && res.response && res.response.speech && res.response.speech.text,
      res && res.response && typeof res.response.speech === "string"
        ? res.response.speech : null,
      res && res.response && typeof res.response === "string" ? res.response : null,
      res && res.speech && res.speech.plain && res.speech.plain.speech,
      res && res.speech && res.speech.text,
      typeof res === "string" ? res : null,
    ];
    for (let i = 0; i < cands.length; i++) {
      if (typeof cands[i] === "string" && cands[i].trim()) return cands[i];
    }
    const deep = deepFindText(res, 0);
    if (deep) return deep;
    throw new Error("conversation/process lieferte keinen Text");
  }

  /* Ein Versuch (beide Stufen) pro key+lang; schreibt bei Erfolg in den
     gemeinsamen Cache. Fehler → Cooldown (15 min) + Warnung, nie still. */
  async function runAi(key, texts, lang, fields, botanical) {
    const hass = installedHass;
    if (!hass || typeof hass.callWS !== "function") {
      throw new Error("callWS nicht verfügbar");
    }
    const target = langName(lang);
    let map = null;
    try {
      const p1 =
        "You are helping a home garden app. The plant is \"" + botanical + "\".\n" +
        "Task: Translate the values of this JSON to " + target + ". The values are " +
        "plant-care notes. Keep the same keys; translate only the string values.\n" +
        "Respond with ONLY a valid JSON object. No markdown, no explanations.\n" +
        JSON.stringify(texts) +
        "\n/no_think";
      map = pickFields(parseJsonLoose(await callConversation(hass, p1, lang)), fields);
    } catch (e) { map = null; }
    if (!map || !Object.keys(map).length) {
      const rows = (fields || []).map((f) => f + ": …").join("\n");
      const originals = (fields || []).map((f) => f + ": " + texts[f]).join("\n");
      const p2 =
        "Translate the plant care notes of \"" + botanical + "\" to " + target + ".\n" +
        "Answer ONLY with lines in this format (field name, colon, translated text):\n" +
        rows + "\n" +
        "Keep the field names exactly as shown. No explanations, no markdown.\n" +
        (originals ? "\nOriginal notes:\n" + originals + "\n" : "") +
        "/no_think";
      map = parseLinesLoose(await callConversation(hass, p2, lang), fields);
    }
    if (!map || !Object.keys(map).length) {
      throw new Error("Übersetzung lieferte keine Care-Felder");
    }
    saveTranslations(key, map, fields);
    return map;
  }

  function cooldownGet(key) {
    if (cooldowns === null) {
      try {
        const raw = safeGet(OPB_COOLDOWN_KEY);
        cooldowns = raw ? JSON.parse(raw) : {};
        if (!cooldowns || typeof cooldowns !== "object") cooldowns = {};
      } catch (e) { cooldowns = {}; }
    }
    const t = cooldowns[key];
    return typeof t === "number" ? t : null;
  }
  function cooldownSet(key, ts) {
    if (cooldowns === null) cooldownGet(key);
    cooldowns[key] = ts;
    try { localStorage.setItem(OPB_COOLDOWN_KEY, JSON.stringify(cooldowns)); }
    catch (e) { /* egal */ }
  }

  function scheduleAi(keys, texts, lang, fields, botanical) {
    if (lang === "en") return; // Quelle ist Englisch → en→en lohnt nicht
    const key = String(keys[0] || botanical).trim().toLowerCase() + "|" + lang;
    if (aiInFlight.has(key)) return;
    const t = aiTried.get(key);
    if (t && t.status === "ok") return;
    if (t && t.status === "fail") {
      const cs = cooldownGet(key);
      if (cs && Date.now() - cs < AI_COOLDOWN_MS) return;
    }
    statsData.aiPending++;
    const p = runAi(key, texts, lang, fields, botanical)
      .then(() => {
        aiTried.set(key, { status: "ok", ts: Date.now() });
        statsData.aiDone++;
        console.info("[openplantbook-inject] KI-Übersetzung fertig: " + key
          + " (" + Object.keys(texts).length + " Felder)");
      })
      .catch((e) => {
        aiTried.set(key, { status: "fail", ts: Date.now() });
        cooldownSet(key, Date.now());
        statsData.aiFailed++;
        console.warn("[openplantbook-inject] KI-Übersetzung fehlgeschlagen ("
          + key + "): " + (e && e.message) + " – neuer Versuch in 15 min.");
      })
      .then(() => {
        aiInFlight.delete(key);
        statsData.aiPending--;
        onCacheWrite(); // falls der setItem-Hook nicht gegriffen hat
      });
    aiInFlight.set(key, p);
  }

  /* ─────────────── Übersetzungs-Klon ─────────────── */
  function buildTranslation(st) {
    const lang = resolveLang();
    const attrs = st.attributes || {};
    const keys = speciesKeys(st);
    const out = {};      // care_x → übersetzt
    const missing = [];  // Felder ohne Übersetzung (→ KI-Kandidaten)
    const texts = {};    // Feld → Original (für den KI-Prompt)
    CARE_FIELDS.forEach((f) => {
      const attr = "care_" + f;
      const orig = attrs[attr];
      if (typeof orig !== "string" || !orig.trim()) return;
      let tr = dictionaryLookup(orig);
      if (!tr) tr = cacheLookup(keys, f, lang);
      if (tr && tr !== orig) out[attr] = tr;
      else if (!tr) { missing.push(f); texts[f] = orig.trim(); }
      /* tr === orig: schon Ziel-Sprache → nichts zu tun */
    });
    const clone = Object.keys(out).length
      ? Object.assign({}, st, { attributes: Object.assign({}, attrs, out) })
      : null;
    if (missing.length && options.ai && lang !== "en") {
      const botanical = String(attrs.species || attrs.species_original
        || st.entity_id || "").trim();
      scheduleAi(keys, texts, lang, missing, botanical);
    }
    return {
      clone: clone,
      lang: lang,
      hasCare: (Object.keys(texts).length + Object.keys(out).length) > 0,
    };
  }

  function translateIfEligible(st, id) {
    try {
      if (!st || typeof st !== "object" || !st.attributes) return st;
      const eid = String(st.entity_id || id || "");
      if (id && eid && eid !== String(id)) return st;   // Sanity
      const domain = eid.split(".")[0];
      if (options.domains.indexOf(domain) < 0) return st;
      const hit = cloneCache.get(eid);
      if (hit && hit.lu === st.last_updated && hit.epoch === translationEpoch
          && hit.lang === resolveLang()) {
        if (hit.clone) statsData.translated.add(eid);
        return hit.clone || st;
      }
      const res = buildTranslation(st);
      /* Sprach-Wechsel (z. B. Wiki-Dropdown) ungültigt Klons ebenfalls –
       der Build hat die aufgelöste Sprache geliefert (res.lang). */
      const entry = { lu: st.last_updated, epoch: translationEpoch,
                      lang: res.lang, clone: res.hasCare ? res.clone : null };
      if (!res.hasCare) {
        cloneCache.set(eid, entry);
        return st;
      }
      statsData.entitiesSeen.add(eid);
      cloneCache.set(eid, entry);
      if (res.clone) statsData.translated.add(eid);
      return res.clone || st;
    } catch (e) {
      return st; // Übersetzung darf NIE die Karte brechen
    }
  }

  /* ─────────────── Proxy um hass.states ─────────────── */
  function makeProxy(target) {
    return new Proxy(target, {
      get(t, prop, receiver) {
        if (typeof prop === "string") {
          if (prop === "get" && typeof t.get === "function") {
            return function (id) {
              return translateIfEligible(t.get.apply(t, [id]), id);
            };
          }
          if (ENTITY_RE.test(prop)) {
            return translateIfEligible(t[prop], prop);
          }
        }
        return Reflect.get(t, prop, receiver);
      },
      has(t, prop) { return Reflect.has(t, prop); },
      ownKeys(t) { return Reflect.ownKeys(t); },
      getOwnPropertyDescriptor(t, prop) {
        return Reflect.getOwnPropertyDescriptor(t, prop);
      },
      set(t, prop, value) { return Reflect.set(t, prop, value); },
      deleteProperty(t, prop) { return Reflect.deleteProperty(t, prop); },
    });
  }

  /* Stellt `states` zurück – mit dem AKTUELL gültigen Ziel-Objekt
     (realStates), nicht dem von install()-Zeit: hat das Frontend
     hass.states zwischenzeitlich ersetzt, liefert der Restore das
     ersetzte Objekt zurück (und nicht das alte). */
  function restoreDescriptor(hass) {
    try {
      const enumerable = origDescriptor ? origDescriptor.enumerable !== false : true;
      Object.defineProperty(hass, "states", {
        configurable: true,
        enumerable: enumerable,
        value: realStates,
        writable: true,
      });
    } catch (e) {
      try { hass.states = realStates; } catch (e2) { /* egal */ }
    }
  }

  function mergeOptions(opts) {
    if (!opts || typeof opts !== "object") return;
    if (typeof opts.language === "string") options.language = opts.language.toLowerCase();
    const agent = opts.agent || opts.assistant;
    if (typeof agent === "string") options.agent = agent.trim();
    if (typeof opts.ai === "boolean") options.ai = opts.ai;
    if (Array.isArray(opts.domains) && opts.domains.length) {
      options.domains = opts.domains.map((d) => String(d));
    }
    if (opts.dictionary === null) options.dictionary = null;
    else if (opts.dictionary && typeof opts.dictionary === "object") {
      options.dictionary = opts.dictionary;
    }
    if (opts.poll_seconds !== undefined) {
      const n = parseInt(opts.poll_seconds, 10);
      options.poll_seconds = Number.isFinite(n) && n >= 0 ? n : 30;
    }
  }

  /* ─────────────── Öffentliche API ─────────────── */
  /* v1.2: Ist der states-Getter auf `installedHass` wirklich UNSERER?
     (Das Frontend kann das hass-Objekt austauschen oder describeProperty-
     Zugriffe später überschreiben – dann wäre der Proxy zwar "da", aber
     unwirksam. Der Wiki-Karten-🔌-Knopf meldet das im Feedback. */
  function proxyActive() {
    if (!installedHass || !proxyRef || !statesGetFn) return false;
    try {
      const d = Object.getOwnPropertyDescriptor(installedHass, "states");
      return !!(d && typeof d.get === "function" && d.get === statesGetFn);
    } catch (e) { return false; }
  }

  function install(hass, opts) {
    if (!hass || typeof hass !== "object") return false;
    mergeOptions(opts);
    if (typeof Proxy !== "function") {
      installError = "proxy-unavailable";
      warnOnce("proxy", "Proxy nicht verfügbar – Injector inaktiv.");
      return false;
    }
    // v1.2: Nur "schon installiert", wenn der Proxy TATSÄCHLICH aktiv ist –
    // vorher reichte installedHass===hass && proxyRef (einmaliger Versuch,
    // dann für die ganze Session festgefahren).
    if (installedHass === hass && proxyActive()) return true;
    if (!hass.states) {
      installError = "no-states";
      warnOnce("nostates", "hass.states fehlt noch – Installation später erneut versuchen.");
      return false;
    }
    if (installedHass && installedHass !== hass) restoreDescriptor(installedHass);
    realStates = hass.states;
    origDescriptor = Object.getOwnPropertyDescriptor(hass, "states") || null;
    proxyRef = makeProxy(realStates);
    try {
      const getter = function () { return proxyRef; };
      statesGetFn = getter;
      Object.defineProperty(hass, "states", {
        configurable: true,
        enumerable: origDescriptor ? origDescriptor.enumerable !== false : true,
        get: getter,
        set: function (v) {
          if (v === proxyRef) return;
          realStates = v;
          proxyRef = makeProxy(v);
        },
      });
    } catch (e) {
      try {
        hass.states = proxyRef;
      } catch (e2) {
        installError = "wrap-failed";
        warnOnce("wrap", "hass.states ließ sich nicht umbauen – Injector inaktiv.");
        return false;
      }
    }
    installError = null;
    installedHass = hass;
    cloneCache.clear();
    aiTried.clear();
    translationEpoch++;
    refreshFromStorage();
    patchStorage();
    startPolling();
    console.info("[openplantbook-inject] aktiv – Sprache: " + resolveLang()
      + ", Domains: " + options.domains.join(", ")
      + ", KI: " + (options.ai
        ? ("an" + (options.agent ? " (" + options.agent + ")" : " (System-Assistent)"))
        : "aus")
      + ", Wörterbuch: " + (options.dictionary
        ? Object.keys(options.dictionary).length + " Einträge" : "leer"));
    return true;
  }

  function setOptions(opts) {
    const sig = (o) => JSON.stringify({
      l: o.language, a: o.ai, d: o.domains, ag: o.agent, p: o.poll_seconds,
      dic: o.dictionary ? Object.keys(o.dictionary).length : 0,
    });
    const before = sig(options);
    mergeOptions(opts);
    if (before !== sig(options)) {
      translationEpoch++;
      cloneCache.clear();
      startPolling();
      nudge();
    }
  }

  function uninstall() {
    if (installedHass) restoreDescriptor(installedHass);
    installError = null;
    statesGetFn = null;
    stopPolling();
    try {
      if (storagePatched && origSetItem) {
        window.Storage.prototype.setItem = origSetItem;
        window.Storage.prototype.removeItem = origRemoveItem;
        storagePatched = false;
        injectorSetItem = null;
      }
    } catch (e) { /* egal */ }
    installedHass = null; realStates = null; proxyRef = null;
    origDescriptor = null;
    cloneCache.clear(); aiInFlight.clear(); aiTried.clear();
    console.info("[openplantbook-inject] deaktiviert.");
  }

  /* v1.2: Idempotente Installation – die Wiki-Karte ruft das bei JEDEM
     hass-Update auf (opbInjectMaybe): installiert (neu), falls der Proxy
     fehlt/verdrängt wurde oder ein anderes hass-Objekt vorliegt; sonst nur
     Options-Update. Liefert {ok, already, reason} für die Diagnose. */
  function ensureInstalled(hass, opts) {
    mergeOptions(opts);
    if (!hass || typeof hass !== "object") {
      return { ok: false, already: false, reason: "no-hass" };
    }
    if (!hass.states) {
      return { ok: false, already: false, reason: "no-states" };
    }
    if (installedHass === hass && proxyActive()) {
      return { ok: true, already: true, reason: null };
    }
    const ok = install(hass, {});
    return { ok: !!ok, already: false, reason: ok ? null : (installError || "unknown") };
  }

  function stats() {
    return {
      version: OPB_INJECT_VERSION,
      installed: !!installedHass,
      proxyActive: proxyActive(),   // v1.2:states-Getter wirklich unser?
      installError: installError,   // v1.2: Fehlergrund der letzten Installation
      lang: resolveLang(),
      domains: options.domains.slice(),
      ai: options.ai,
      agent: options.agent || "(System-Standard)",
      entitiesSeen: statsData.entitiesSeen.size,
      translated: statsData.translated.size,
      aiPending: statsData.aiPending,
      aiDone: statsData.aiDone,
      aiFailed: statsData.aiFailed,
    };
  }

  /* ─────────────── Stehendeil-Karte (Status-Chip) ─────────────── */
  if (typeof HTMLElement !== "undefined") {
    class OpenPlantbookCareInjectorCard extends HTMLElement {
      constructor() { super(); this._lastHtml = ""; this._onTr = null; this._iv = null; }
      setConfig(c) { this._cfg = c || {}; }
      getConfig() { return this._cfg; }
      static getStubConfig() { return { type: "custom:openplantbook-care-injector" }; }
      set hass(h) {
        this._hass = h;
        install(h, {
          language: this._cfg.language,
          agent: this._cfg.agent || this._cfg.assistant,
          ai: this._cfg.ai,
          domains: this._cfg.domains,
          dictionary: this._cfg.dictionary,
          poll_seconds: this._cfg.poll_seconds,
        });
        this._render();
      }
      connectedCallback() {
        this._onTr = () => this._render();
        window.addEventListener("opb-care-translated", this._onTr);
        this._iv = setInterval(() => this._render(), 10000);
      }
      disconnectedCallback() {
        if (this._onTr) window.removeEventListener("opb-care-translated", this._onTr);
        if (this._iv) clearInterval(this._iv);
      }
      _render() {
        if (!this._hass) return;
        if (this._cfg.show_status === false) {
          if (this.innerHTML) this.innerHTML = "";
          return;
        }
        const s = stats();
        const ki = s.ai
          ? ("KI: " + s.aiDone + " ✓" + (s.aiPending ? " · " + s.aiPending + " läuft" : "")
             + (s.aiFailed ? " · " + s.aiFailed + " ✗" : ""))
          : "KI: aus";
        const html = '<div style="font:12px/1.5 system-ui,sans-serif;opacity:.6;'
          + 'display:flex;gap:6px;flex-wrap:wrap;align-items:center" title="'
          + 'OpenPlantbook Care-Text-Injector v' + OPB_INJECT_VERSION
          + ' – übersetzt care_*-Attribute von Pflanzen-Entitäten beim Lesen '
          + '(nur Frontend). Details: window.__openplantbookCareInjector.stats()">'
          + '<span>🌐 Care-Inject v' + OPB_INJECT_VERSION + '</span>'
          + '<span>· ' + s.lang.toUpperCase() + '</span>'
          + '<span>· ' + s.translated + '/' + s.entitiesSeen + ' Pflanzen übersetzt</span>'
          + '<span>· ' + ki + '</span>'
          + '</div>';
        if (html !== this._lastHtml) { this._lastHtml = html; this.innerHTML = html; }
      }
      getCardSize() { return 1; }
    }
    if (window.customElements && !customElements.get("openplantbook-care-injector")) {
      customElements.define("openplantbook-care-injector", OpenPlantbookCareInjectorCard);
    }
    window.customCards = window.customCards || [];
    if (!window.customCards.some((c) => c && c.type === "openplantbook-care-injector")) {
      window.customCards.push({
        type: "openplantbook-care-injector",
        name: "OpenPlantbook Care-Inject",
        preview: false,
        description: "Übersetzt die Pflegehinweise (care_*-Attribute) der OpenPlant-Flower-Cards im Browser – ohne Fork von Olen's Integration/Karte. Nutzt den Übersetzungs-Cache der Wiki-Karte + optional KI.",
      });
    }
  }

  /* ─────────────── Expose + Marker ─────────────── */
  window.__openplantbookCareInjector = {
    version: OPB_INJECT_VERSION,
    install: install,
    /* v1.2: idempotent – installiert (erneut) nur, wenn nötig */
    ensureInstalled: ensureInstalled,
    setOptions: setOptions,
    uninstall: uninstall,
    stats: stats,
    /* v1.1: Expliziter Refresh (Wiki-Karten-🔌-Knopf): Cache neu lesen,
       Klon-Cache leeren, Karten anstoßen – wirkt sofort, ohne Poll. */
    refreshNow: function () {
      refreshFromStorage();
      translationEpoch++;
      cloneCache.clear();
      nudge();
      return stats();
    },
    /* interne Bausteine – für Tests/Diagnose (stabil, aber ohne Garantie) */
    _test: {
      resolveLang: resolveLang,
      speciesKeys: speciesKeys,
      cacheLookup: cacheLookup,
      dictionaryLookup: dictionaryLookup,
      buildTranslation: buildTranslation,
      translateIfEligible: translateIfEligible,
      parseLinesLoose: parseLinesLoose,
      parseJsonLoose: parseJsonLoose,
      pickFields: pickFields,
      saveTranslations: saveTranslations,
      refreshFromStorage: refreshFromStorage,
      setOptionsRaw: mergeOptions,
      getOptions: function () { return options; },
      resetForTest: function () {
        translationEpoch++;
        cloneCache.clear();
        aiInFlight.clear();
        aiTried.clear();
        statsData.entitiesSeen.clear();
        statsData.translated.clear();
        statsData.aiPending = 0; statsData.aiDone = 0; statsData.aiFailed = 0;
      },
    },
  };
  console.info("%c OpenPlantbook-Care-Inject v" + OPB_INJECT_VERSION + " geladen ",
    "color:#4caf50;font-weight:bold");
})();
