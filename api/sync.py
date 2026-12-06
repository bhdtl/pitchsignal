import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(__file__))
from _lib import (
    SupabaseStore,
    discover_player_sources,
    get_openrouter_key,
    get_tavily_key,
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

        if not get_openrouter_key() or not get_tavily_key():
            send_json(self, 503, {"error": "Live API keys not configured", "mode": "prototype"})
            return

        store = SupabaseStore()
        existing = store.get_player(player_id) if store.configured else None

        exclude_urls = {str(u).strip() for u in client_urls if u}
        if existing and existing.get("evidence"):
            for ev in existing["evidence"]:
                if ev.get("url"):
                    exclude_urls.add(ev["url"])
        if existing and existing.get("sourceRegistry"):
            for r in existing["sourceRegistry"]:
                if r.get("url"):
                    exclude_urls.add(r["url"])

        existing_total = len(existing.get("sourceRegistry") or []) if existing else len(exclude_urls)

        # Smart Sync:
        # - If profile has thin coverage (<10 sources), automatically run full 5-lane deep expansion
        # - Otherwise run fast 30-day incremental delta check (0 LLM credits if no new interviews)
        is_deep_upgrade = existing_total < 10
        new_sources = discover_player_sources(
            player_name,
            days=None if is_deep_upgrade else 30,
            exclude_urls=set() if is_deep_upgrade else exclude_urls,
        )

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

        dossier, err = synthesize_dossier(
            player_name,
            new_sources,
            existing_dossier=None if is_deep_upgrade else existing,
        )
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
