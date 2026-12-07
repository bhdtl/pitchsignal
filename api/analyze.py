import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(__file__))
from _lib import (
    SupabaseStore,
    discover_player_sources,
    fetch_live_entity_bio,
    get_current_season_label,
    get_openrouter_key,
    get_tavily_key,
    legacy_slugify,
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
        batch_mode = bool(body.get("batchMode", False))
        club_hint = str(body.get("clubHint") or "").strip()
        league_hint = str(body.get("leagueHint") or "").strip()
        position_hint = str(body.get("positionHint") or "").strip()

        if len(player_name) < 2:
            send_json(self, 400, {"error": "Please enter a valid player name."})
            return

        openrouter_key = get_openrouter_key()
        tavily_key = get_tavily_key()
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

        requested_id = slugify(player_name)
        store = SupabaseStore()

        # 1. Serve cached fresh dossier from Supabase (exact ID or unambiguous full-name match)
        if store.configured and not force_refresh:
            cached = store.find_player_by_name(player_name)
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

        # 2. Live Entity Resolution + Current-Season Bio (skipped in batchMode when verified clubHint is supplied)
        if batch_mode and club_hint:
            today_str, season_str = get_current_season_label()
            bio_context = {
                "resolvedName": player_name,
                "todayDate": today_str,
                "currentSeason": season_str,
                "bioSources": [
                    {
                        "title": f"Verified {season_str} Roster Entry",
                        "url": "",
                        "published_date": today_str,
                        "content": f"{player_name} plays for {club_hint} in the {league_hint or 'Bundesliga'} during the {season_str} season.{f' Position: {position_hint}.' if position_hint else ''}",
                    }
                ],
            }
            search_name = player_name
        else:
            bio_context = fetch_live_entity_bio(player_name, role="player")
            search_name = bio_context.get("resolvedName") or player_name

        # Check cache again if short input (e.g. "wirtz") resolved to full name ("Florian Wirtz")
        resolved_id = slugify(search_name)
        if store.configured and not force_refresh and resolved_id != requested_id:
            cached_resolved = store.get_player(resolved_id)
            if cached_resolved and cached_resolved.get("freshness") == "fresh":
                send_json(
                    self,
                    200,
                    {
                        "cached": True,
                        "persisted": True,
                        "dossier": cached_resolved,
                    },
                )
                return

        # 3. Automated Multi-Source Discovery (YouTube + Press) using canonical full name
        discovered = discover_player_sources(search_name, batch_mode=batch_mode)
        if not discovered and search_name.lower() != player_name.lower():
            discovered = discover_player_sources(player_name, batch_mode=batch_mode)
        # Disambiguated football fallback for generic names (e.g. "Paul Will" where "Paul" + "will" collide in English)
        if not discovered:
            fb_parts = ["Fußball", "Bundesliga", "football"]
            if club_hint:
                fb_parts.insert(0, f'"{club_hint}"')
            fallback_hint = " OR ".join(fb_parts)
            discovered = discover_player_sources(search_name, batch_mode=batch_mode, context_hint=fallback_hint)
        if not discovered:
            send_json(
                self,
                404,
                {
                    "code": "NO_SOURCES_FOUND",
                    "playerName": search_name,
                    "error": f"No public interviews or press sources found for '{search_name}'. Check spelling or add a custom interview link.",
                },
            )
            return

        # 4. OpenRouter Structured Behavioral Synthesis with Live Bio + Season Anchor
        dossier, err = synthesize_dossier(player_name, discovered, bio_context=bio_context)
        if err or not dossier:
            send_json(self, 502, {"error": err or "Behavioral synthesis failed."})
            return

        # 5. Persist to Supabase & automatically clean up old shorthand IDs (e.g. "wirtz" -> "florian-wirtz")
        db_err = None
        replaced_id = None
        if store.configured:
            db_err = store.upsert_dossier(dossier)
            if not db_err:
                candidates_to_clean = []
                for cid in (requested_id, legacy_slugify(player_name), legacy_slugify(dossier["name"]), slugify(dossier["name"].split()[-1])):
                    if cid and cid != dossier["id"] and cid not in candidates_to_clean:
                        candidates_to_clean.append(cid)
                for old_id in candidates_to_clean:
                    old_row = store.get_player(old_id)
                    if old_row and (
                        old_id in (requested_id, legacy_slugify(player_name), legacy_slugify(dossier["name"]))
                        or len((old_row.get("name") or "").strip().split()) == 1
                    ):
                        store.delete_player(old_id)
                        replaced_id = old_id
                if dossier.get("riskLevel") == "high":
                    store.create_alert(
                        dossier["id"],
                        dossier["name"],
                        "high",
                        "REPORT",
                        {
                            "en": f"Elevated media & impulsivity risk flagged ({dossier['traits']['volatility']}/100).",
                            "de": f"Erhöhtes Medien- und Impulsivitätsrisiko erkannt ({dossier['traits']['volatility']}/100).",
                        },
                    )

        send_json(
            self,
            200,
            {
                "cached": False,
                "persisted": bool(store.configured and not db_err),
                "dbWarning": db_err,
                "replacedId": replaced_id,
                "discoveredCount": len(discovered),
                "dossier": dossier,
            },
        )
