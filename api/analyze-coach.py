import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(__file__))
from _coach_lib import CoachStore, discover_coach_sources, synthesize_coach_dossier
from _lib import get_openrouter_key, get_tavily_key, read_json_body, send_json, slugify


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = read_json_body(self)
        coach_name = str(body.get("coachName") or "").strip()
        force_refresh = bool(body.get("forceRefresh", False))

        if len(coach_name) < 2:
            send_json(self, 400, {"error": "Please enter a valid coach name."})
            return

        if not get_openrouter_key() or not get_tavily_key():
            send_json(self, 503, {"error": "Live API keys are missing."})
            return

        coach_id = slugify(coach_name)
        store = CoachStore()

        if store.configured and not force_refresh:
            cached = store.get_coach(coach_id)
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

        discovered = discover_coach_sources(coach_name)
        if not discovered:
            send_json(
                self,
                404,
                {
                    "error": f"No press conferences or leadership interviews found for '{coach_name}'.",
                },
            )
            return

        coach, err = synthesize_coach_dossier(coach_name, discovered)
        if err or not coach:
            send_json(self, 502, {"error": err or "Coach analysis failed."})
            return

        db_err = None
        if store.configured:
            db_err = store.upsert_coach(coach)

        send_json(
            self,
            200,
            {
                "cached": False,
                "persisted": bool(store.configured and not db_err),
                "dbWarning": db_err,
                "discoveredCount": len(discovered),
                "coach": coach,
            },
        )
