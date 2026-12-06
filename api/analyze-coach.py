import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(__file__))
from _coach_lib import CoachStore, discover_coach_sources, synthesize_coach_dossier
from _lib import (
    fetch_live_entity_bio,
    get_current_season_label,
    get_openrouter_key,
    get_tavily_key,
    legacy_slugify,
    read_json_body,
    send_json,
    slugify,
)


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = read_json_body(self)
        coach_name = str(body.get("coachName") or "").strip()
        force_refresh = bool(body.get("forceRefresh", False))
        batch_mode = bool(body.get("batchMode", False))
        club_hint = str(body.get("clubHint") or "").strip()
        league_hint = str(body.get("leagueHint") or "").strip()

        if len(coach_name) < 2:
            send_json(self, 400, {"error": "Please enter a valid coach name."})
            return

        if not get_openrouter_key() or not get_tavily_key():
            send_json(self, 503, {"error": "Live API keys are missing."})
            return

        requested_id = slugify(coach_name)
        store = CoachStore()

        # 1. Serve cached fresh coach profile (exact ID or unambiguous full-name match)
        if store.configured and not force_refresh:
            cached = store.find_coach_by_name(coach_name)
            if cached and cached.get("freshness") == "fresh":
                send_json(
                    self,
                    200,
                    {
                        "cached": True,
                        "persisted": True,
                        "coach": cached,
                    },
                )
                return

        # 2. Live Entity Resolution + Current-Season Bio (skipped in batchMode when verified clubHint is supplied)
        if batch_mode and club_hint:
            today_str, season_str = get_current_season_label()
            bio_context = {
                "resolvedName": coach_name,
                "todayDate": today_str,
                "currentSeason": season_str,
                "bioSources": [
                    {
                        "title": f"Verified {season_str} Coach Assignment",
                        "url": "",
                        "published_date": today_str,
                        "content": f"{coach_name} is the current head coach of {club_hint} in the {league_hint or 'Bundesliga'} during the {season_str} season.",
                    }
                ],
            }
            search_name = coach_name
        else:
            bio_context = fetch_live_entity_bio(coach_name, role="coach")
            search_name = bio_context.get("resolvedName") or coach_name

        # Re-check cache after resolving shorthand (e.g. "lampard" -> "Frank Lampard")
        resolved_id = slugify(search_name)
        if store.configured and not force_refresh and resolved_id != requested_id:
            cached_resolved = store.get_coach(resolved_id)
            if cached_resolved and cached_resolved.get("freshness") == "fresh":
                send_json(
                    self,
                    200,
                    {
                        "cached": True,
                        "persisted": True,
                        "coach": cached_resolved,
                    },
                )
                return

        # 3. 5-Lane Press Conference & Leadership Discovery using canonical full name
        discovered = discover_coach_sources(search_name, batch_mode=batch_mode)
        if not discovered and search_name.lower() != coach_name.lower():
            discovered = discover_coach_sources(coach_name, batch_mode=batch_mode)
        if not discovered:
            send_json(
                self,
                404,
                {
                    "error": f"No press conferences or leadership interviews found for '{search_name}'.",
                },
            )
            return

        # 4. Synthesize with canonical fullName + live current-season club & league verification
        coach, err = synthesize_coach_dossier(coach_name, discovered, bio_context=bio_context)
        if err or not coach:
            send_json(self, 502, {"error": err or "Coach analysis failed."})
            return

        # 5. Persist & automatically clean up legacy shorthand IDs (e.g. "lampard" -> "frank-lampard")
        db_err = None
        replaced_id = None
        if store.configured:
            db_err = store.upsert_coach(coach)
            if not db_err:
                candidates_to_clean = []
                for cid in (requested_id, legacy_slugify(coach_name), legacy_slugify(coach["name"]), slugify(coach["name"].split()[-1])):
                    if cid and cid != coach["id"] and cid not in candidates_to_clean:
                        candidates_to_clean.append(cid)
                for old_id in candidates_to_clean:
                    old_row = store.get_coach(old_id)
                    if old_row and (
                        old_id in (requested_id, legacy_slugify(coach_name), legacy_slugify(coach["name"]))
                        or len((old_row.get("name") or "").strip().split()) == 1
                    ):
                        store.delete_coach(old_id)
                        replaced_id = old_id

        send_json(
            self,
            200,
            {
                "cached": False,
                "persisted": bool(store.configured and not db_err),
                "dbWarning": db_err,
                "replacedId": replaced_id,
                "discoveredCount": len(discovered),
                "coach": coach,
            },
        )
