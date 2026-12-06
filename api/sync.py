import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(__file__))
from _lib import (
    SupabaseStore,
    discover_player_sources,
    fetch_live_entity_bio,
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
        existing_ev = existing.get("evidence") or [] if existing else []
        missing_de_quotes = any(
            ev.get("quoteTranslated") and not ev.get("quoteTranslatedDe")
            for ev in existing_ev
        )
        is_non_standard_name = len(player_name.split()) < 2 or len(player_name.split()) >= 3

        # Live Bio & Current-Season verification on sync (catches transfers, promotions, and clean names)
        bio_context = fetch_live_entity_bio(player_name, role="player")
        search_name = bio_context.get("resolvedName") or player_name

        # Smart Sync:
        # - Upgrade fully if coverage is thin, name needs cleanup, or DE translations are missing
        # - Otherwise run fast 30-day incremental delta check
        is_deep_upgrade = existing_total < 10 or is_non_standard_name or missing_de_quotes
        new_sources = discover_player_sources(
            search_name,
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
            bio_context=bio_context,
        )
        if err or not dossier:
            send_json(self, 502, {"error": err or "Delta synthesis failed."})
            return

        persisted = False
        replaced_id = None
        if store.configured:
            db_err = store.upsert_dossier(dossier)
            persisted = not db_err
            if persisted:
                if player_id and player_id != dossier["id"]:
                    store.delete_player(player_id)
                    replaced_id = player_id
                store.create_alert(
                    dossier["id"],
                    dossier["name"],
                    dossier["riskLevel"],
                    "UPDATE",
                    {
                        "en": f"Added {len(new_sources)} new source(s) and updated the scouting report.",
                        "de": f"{len(new_sources)} neue Quellen ergänzt und den Report aktualisiert.",
                    },
                )

        send_json(
            self,
            200,
            {
                "updated": True,
                "newSourcesCount": len(new_sources),
                "persisted": persisted,
                "replacedId": replaced_id,
                "dossier": dossier,
            },
        )
