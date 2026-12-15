"""Config-Flow für opb_cache: ein Klick, ein Eintrag – keine Pflichtfelder."""
from __future__ import annotations

from homeassistant.config_entries import ConfigFlow
from homeassistant.data_entry_flow import FlowResult

DOMAIN = "opb_cache"


class OpbCacheConfigFlow(ConfigFlow, domain=DOMAIN):
    """Erstellt sofort einen (einzigen) Cache-Storage-Eintrag."""

    VERSION = 1

    async def async_step_user(self, user_input=None) -> FlowResult:
        """Ohne Formular: Ein Klick in der UI legt den Eintrag an."""
        return self.async_create_entry(title="OpenPlantbook Cache", data={})
