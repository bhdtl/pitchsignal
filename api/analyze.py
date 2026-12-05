import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(__file__))
from _lib import (
    SupabaseStore,
    discover_player_sources,
    read_json_body,
    send_json,
    slugify,
    synthesize_dossier,
)


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = read_json_body(self)
        player_name = str(body.get("playerName") or "").strip()
        force_refresh = bool(body.get("forceRefresh", False))

        if len(player_name) < 2:
            send_json(self, 400, {"error": "Please enter a valid player name."})
            return

        openrouter_key = os.environ.get("OPENROUTER_API_KEY", "").strip()
        tavily_key = os.environ.get("TAVILY_API_KEY", "").strip()
        if not openrouter_key or not tavily_key:
            send_json(
                self,
                503,
                {
                    "error": "Live pipeline keys missing (OPENROUTER_API_KEY and/or TAVILY_API_KEY).",
                    "mode": "prototype",
                },
            )
            return

        player_id = slugify(player_name)
        store = SupabaseStore()

        # 1. Serve cached fresh dossier from Supabase if available
        if store.configured and not force_refresh:
            cached = store.get_player(player_id)
            if cached and cached.get("freshness") == "fresh":
                send_json(
                    self,
                    200,
                    {
                        "cached": True,
                        "persisted": True,
                        "dossier": cached,
                    },
                )
                return

        # 2. Automated Multi-Source Discovery (YouTube + Press)
        discovered = discover_player_sources(player_name)
        if not discovered:
            send_json(
                self,
                404,
                {
                    "error": f"No public interviews or press sources found for '{player_name}'. Check spelling or try adding a custom source.",
                },
            )
            return

        # 3. OpenRouter Structured Behavioral Synthesis
        dossier, err = synthesize_dossier(player_name, discovered)
        if err or not dossier:
            send_json(self, 502, {"error": err or "Behavioral synthesis failed."})
            return

        # 4. Persist to Supabase (if configured)
        db_err = None
        if store.configured:
            db_err = store.upsert_dossier(dossier)
            if not db_err and dossier.get("riskLevel") == "high":
                store.create_alert(
                    dossier["id"],
                    dossier["name"],
                    "high",
                    "NEW SCAN",
                    {
                        "en": f"Initial behavioral scan flagged elevated media/volatility risk ({dossier['traits']['volatility']}/100).",
                        "de": f"Erst-Scan meldet erhöhtes Medien-/Impulsivitätsrisiko ({dossier['traits']['volatility']}/100).",
                    },
                )

        send_json(
            self,
            200,
            {
                "cached": False,
                "persisted": bool(store.configured and not db_err),
                "dbWarning": db_err,
                "discoveredCount": len(discovered),
                "dossier": dossier,
            },
        )
