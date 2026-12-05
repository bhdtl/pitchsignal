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
        player_id = str(body.get("playerId") or slugify(player_name)).strip()
        client_urls = body.get("existingUrls") or []

        if not player_name:
            send_json(self, 400, {"error": "playerName is required"})
            return

        if not os.environ.get("OPENROUTER_API_KEY", "").strip() or not os.environ.get("TAVILY_API_KEY", "").strip():
            send_json(self, 503, {"error": "Live API keys not configured", "mode": "prototype"})
            return

        store = SupabaseStore()
        existing = store.get_player(player_id) if store.configured else None

        exclude_urls = {str(u).strip() for u in client_urls if u}
        if existing and existing.get("evidence"):
            for ev in existing["evidence"]:
                if ev.get("url"):
                    exclude_urls.add(ev["url"])

        # Incremental Delta Search (last 30 days only, excluding already indexed URLs)
        new_sources = discover_player_sources(player_name, days=30, exclude_urls=exclude_urls)

        if not new_sources:
            if store.configured and existing:
                store.touch_last_checked(player_id)
            send_json(
                self,
                200,
                {
                    "updated": False,
                    "newSourcesCount": 0,
                    "dossier": existing,
                },
            )
            return

        dossier, err = synthesize_dossier(player_name, new_sources, existing_dossier=existing)
        if err or not dossier:
            send_json(self, 502, {"error": err or "Delta synthesis failed."})
            return

        persisted = False
        if store.configured:
            db_err = store.upsert_dossier(dossier)
            persisted = not db_err
            if persisted:
                store.create_alert(
                    dossier["id"],
                    dossier["name"],
                    dossier["riskLevel"],
                    "DELTA SYNC",
                    {
                        "en": f"Delta check indexed {len(new_sources)} new source(s) and updated the behavioral dossier.",
                        "de": f"Delta-Sync hat {len(new_sources)} neue Quelle(n) indexiert und das Dossier aktualisiert.",
                    },
                )

        send_json(
            self,
            200,
            {
                "updated": True,
                "newSourcesCount": len(new_sources),
                "persisted": persisted,
                "dossier": dossier,
            },
        )
