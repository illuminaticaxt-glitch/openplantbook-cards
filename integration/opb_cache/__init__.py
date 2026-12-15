"""opb_cache – Serverseitiger gemeinsamer Cache für die OpenPlantbook-Cards.

Minimale Speicher-Integration (KEINE Entitäten!): Sie stellt einen
WebSocket Key/Value-Store bereit, der in ``.storage/opb_cache.json``
(persistant, atomar geschrieben) liegt. Die OpenPlantbook-Cards (Wiki-Karte
ab v6.8) nutzen ihn als geräteübergreifenden Cache für Übersetzungen,
Bibliothek, Favoriten, Volkssnamen und Suchergebnisse – Daten überleben
also das Löschen des Browser-Caches und sind auf allen Geräten identisch.

WebSocket-API (für alle angemeldeten User):
  opb_cache/ping                          → {ok, version, namespaces}
  opb_cache/get       {namespace, key}    → {value}
  opb_cache/get_namespace {namespace}     → {sections: {name: value}}
  opb_cache/set       {namespace, key, value} → {ok}
  opb_cache/delete    {namespace, key}    → {ok}
  opb_cache/merge_namespace {namespace, sections: {name: {key: entry}}}
        → Merged pro Sektion EINTRAGSWEISE (neuerer ``ts`` gewinnt) → {ok, updated}
  opb_cache/set_section {namespace, section, value}
        → Ersetzt eine ganze Sektion (z. B. das history-Array) → {ok}

Installation: diesen Ordner nach ``<config>/custom_components/opb_cache/``
kopieren und HA neu starten. Ohne diese Integration laufen die Cards
weiter normal (dann nur mit Browser-localStorage – v6.7-Verhalten).
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import tempfile
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant

DOMAIN = "opb_cache"
VERSION = "1.0.0"

MAX_NAMESPACE_BYTES = 8 * 1024 * 1024  # 8 MB pro Namespace
# JSON-Wert für WS-Schemas: typing.Any kann probatio (HA 2026.12) nicht
# isinstance-prüfen → konkretes Typ-Tupel verwenden.
_JSON_TYPES = (dict, list, str, int, float, bool, type(None))
MAX_ENTRIES = 5000                     # Einträge pro Sektion
SAVE_DEBOUNCE_S = 0.4                  # Sammel nacheilende Schreibvorgänge

_LOGGER = logging.getLogger(__name__)


def _entry_ts(value: Any) -> float:
    """Zeitstempel eines Cache-Eintrags ({ts: number} oder rohe Zahl)."""
    if isinstance(value, dict):
        ts = value.get("ts")
        if isinstance(ts, (int, float)):
            return float(ts)
        return -1.0
    if isinstance(value, (int, float)):
        return float(value)
    return -1.0


def _merge_sections(current: dict, sections: dict) -> int:
    """Merged ``sections`` eintragsweise in ``current`` (neuerer ts gewinnt).

    Jede Sektion (library, favorites, translations, names, searches,
    library_removed, …) ist ein Object {key: entry}. Einträge mit höherem
    ``ts`` ersetzen ältere; gleiche Keys ohne/ts-gleich → incoming gewinnt.
    Returns: Anzahl geänderter Einträge.
    """
    updated = 0
    for section, entries in sections.items():
        if not isinstance(section, str) or not isinstance(entries, dict):
            continue
        target = current.get(section)
        if not isinstance(target, dict):
            target = {}
            current[section] = target
        for key, value in entries.items():
            if not isinstance(key, str):
                continue
            if len(target) >= MAX_ENTRIES and key not in target:
                continue
            if key not in target or _entry_ts(value) >= _entry_ts(target[key]):
                target[key] = value
                updated += 1
    return updated


class OpbCacheStore:
    """JSON-Key/Value-Store mit atomarem Speichern (write-tmp + replace)."""

    def __init__(self, hass: HomeAssistant) -> None:
        self._hass = hass
        self._data: dict[str, dict[str, Any]] = {}
        self._save_task: asyncio.TimerHandle | None = None
        self._path = os.path.join(hass.config.path(), ".storage", "opb_cache.json")

    # ── Laden/Speichern ──────────────────────────────────────────────
    def load(self) -> None:
        try:
            with open(self._path, encoding="utf-8") as fh:
                data = json.load(fh)
            if isinstance(data, dict):
                self._data = {
                    str(ns): val for ns, val in data.items() if isinstance(val, dict)
                }
            _LOGGER.info("opb_cache: %d Namespace(s) geladen", len(self._data))
        except FileNotFoundError:
            self._data = {}
        except (OSError, ValueError) as err:
            _LOGGER.warning("opb_cache: %s konnte nicht geladen werden: %s",
                            self._path, err)
            self._data = {}

    def _save_now(self) -> None:
        data = json.dumps(self._data, ensure_ascii=False, separators=(",", ":"))
        if len(data.encode("utf-8")) > MAX_NAMESPACE_BYTES * 4:
            _LOGGER.error("opb_cache: Daten zu groß (%d Bytes) – Speichern abgelehnt",
                          len(data.encode("utf-8")))
            return
        directory = os.path.dirname(self._path)
        os.makedirs(directory, exist_ok=True)
        fd, tmp = tempfile.mkstemp(dir=directory, prefix=".opb_cache_")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                fh.write(data)
            os.replace(tmp, self._path)
        except OSError as err:
            _LOGGER.error("opb_cache: Speichern fehlgeschlagen: %s", err)
            try:
                os.unlink(tmp)
            except OSError:
                pass

    def schedule_save(self) -> None:
        """Save-Debounce – MUSS vom Event-Loop aus gerufen werden (async-Handler),
        niemals aus dem Executor-Thread (dort ist asyncio.get_event_loop() gift)."""
        if self._save_task is not None:
            return  # Timer läuft schon
        self._save_task = self._hass.loop.call_later(SAVE_DEBOUNCE_S, self._save_soon)

    def _save_soon(self) -> None:
        self._save_task = None
        self._hass.async_add_executor_job(self._save_now)

    # ── Operationen (alle unter Lock; Speichern gesammelt) ───────────
    def get_namespace(self, namespace: str) -> dict:
        ns = self._data.get(str(namespace))
        return dict(ns) if isinstance(ns, dict) else {}

    def merge_namespace(self, namespace: str, sections: dict) -> int:
        ns_key = str(namespace)
        ns = self._data.get(ns_key)
        if not isinstance(ns, dict):
            ns = {}
            self._data[ns_key] = ns
        updated = _merge_sections(ns, sections if isinstance(sections, dict) else {})
        return updated

    def set_section(self, namespace: str, section: str, value: Any) -> None:
        ns_key = str(namespace)
        ns = self._data.get(ns_key)
        if not isinstance(ns, dict):
            ns = {}
            self._data[ns_key] = ns
        ns[str(section)] = value

    def get_key(self, namespace: str, key: str) -> Any:
        ns = self._data.get(str(namespace)) or {}
        return ns.get(str(key))

    def set_key(self, namespace: str, key: str, value: Any) -> None:
        ns_key = str(namespace)
        ns = self._data.get(ns_key)
        if not isinstance(ns, dict):
            ns = {}
            self._data[ns_key] = ns
        ns[str(key)] = value

    def delete_key(self, namespace: str, key: str) -> bool:
        ns = self._data.get(str(namespace))
        if not isinstance(ns, dict) or str(key) not in ns:
            return False
        del ns[str(key)]
        return True

    def namespaces(self) -> list:
        return sorted(self._data.keys())


async def _run(store: "OpbCacheStore", op_name: str, *args: Any) -> Any:
    """Sync-Store-Operation IM Executor ausführen (kein Event-Loop-Blocken)."""
    return await store._hass.async_add_executor_job(getattr(store, op_name), *args)


# ── WebSocket-Befehle ─────────────────────────────────────────────────
@websocket_api.websocket_command({vol.Required("type"): "opb_cache/ping"})
@websocket_api.async_response
async def ws_ping(hass: HomeAssistant, connection: websocket_api.ActiveConnection,
                  msg: dict) -> None:
    store: OpbCacheStore = hass.data[DOMAIN]
    connection.send_result(msg["id"], {
        "ok": True, "version": VERSION, "namespaces": store.namespaces(),
    })


@websocket_api.websocket_command({
    vol.Required("type"): "opb_cache/get",
    vol.Required("namespace"): str,
    vol.Required("key"): str,
})
@websocket_api.async_response
async def ws_get(hass: HomeAssistant, connection: websocket_api.ActiveConnection,
                 msg: dict) -> None:
    store: OpbCacheStore = hass.data[DOMAIN]
    value = await _run(store, "get_key", msg["namespace"], msg["key"])
    connection.send_result(msg["id"], {"value": value})


@websocket_api.websocket_command({
    vol.Required("type"): "opb_cache/get_namespace",
    vol.Required("namespace"): str,
})
@websocket_api.async_response
async def ws_get_namespace(hass: HomeAssistant, connection: websocket_api.ActiveConnection,
                           msg: dict) -> None:
    store: OpbCacheStore = hass.data[DOMAIN]
    sections = await _run(store, "get_namespace", msg["namespace"])
    connection.send_result(msg["id"], {"sections": sections})


@websocket_api.websocket_command({
    vol.Required("type"): "opb_cache/set",
    vol.Required("namespace"): str,
    vol.Required("key"): str,
    vol.Required("value"): vol.Any(*_JSON_TYPES),
})
@websocket_api.async_response
async def ws_set(hass: HomeAssistant, connection: websocket_api.ActiveConnection,
                 msg: dict) -> None:
    store: OpbCacheStore = hass.data[DOMAIN]
    await _run(store, "set_key", msg["namespace"], msg["key"], msg["value"])
    store.schedule_save()
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command({
    vol.Required("type"): "opb_cache/delete",
    vol.Required("namespace"): str,
    vol.Required("key"): str,
})
@websocket_api.async_response
async def ws_delete(hass: HomeAssistant, connection: websocket_api.ActiveConnection,
                    msg: dict) -> None:
    store: OpbCacheStore = hass.data[DOMAIN]
    deleted = await _run(store, "delete_key", msg["namespace"], msg["key"])
    store.schedule_save()
    connection.send_result(msg["id"], {"ok": True, "deleted": bool(deleted)})


@websocket_api.websocket_command({
    vol.Required("type"): "opb_cache/merge_namespace",
    vol.Required("namespace"): str,
    vol.Required("sections"): dict,
})
@websocket_api.async_response
async def ws_merge_namespace(hass: HomeAssistant, connection: websocket_api.ActiveConnection,
                             msg: dict) -> None:
    store: OpbCacheStore = hass.data[DOMAIN]
    updated = await _run(store, "merge_namespace", msg["namespace"], msg["sections"])
    store.schedule_save()
    connection.send_result(msg["id"], {"ok": True, "updated": updated})


@websocket_api.websocket_command({
    vol.Required("type"): "opb_cache/set_section",
    vol.Required("namespace"): str,
    vol.Required("section"): str,
    vol.Required("value"): vol.Any(*_JSON_TYPES),
})
@websocket_api.async_response
async def ws_set_section(hass: HomeAssistant, connection: websocket_api.ActiveConnection,
                         msg: dict) -> None:
    store: OpbCacheStore = hass.data[DOMAIN]
    await _run(store, "set_section", msg["namespace"], msg["section"], msg["value"])
    store.schedule_save()
    connection.send_result(msg["id"], {"ok": True})


async def async_setup_storage(hass: HomeAssistant) -> bool:
    """Richtet den Cache-Store idempotent ein (WS-API + .storage-Datei)."""
    if hass.data.get(DOMAIN) is not None:
        return True  # schon eingerichtet (YAML UND/OR Config-Entry)
    store = OpbCacheStore(hass)
    await hass.async_add_executor_job(store.load)
    hass.data[DOMAIN] = store
    for command in (ws_ping, ws_get, ws_get_namespace, ws_set, ws_delete,
                    ws_merge_namespace, ws_set_section):
        websocket_api.async_register_command(hass, command)
    _LOGGER.info("opb_cache v%s bereit (Storage: %s)", VERSION, store._path)
    return True


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    """YAML-Pfad: `opb_cache:` in configuration.yaml (optional)."""
    return await async_setup_storage(hass)


async def async_setup_entry(hass: HomeAssistant, entry) -> bool:
    """UI-Pfad: Config-Entry „OpenPlantbook Cache“ (einfachster Weg)."""
    return await async_setup_storage(hass)


async def async_unload_entry(hass: HomeAssistant, entry) -> bool:
    return True
