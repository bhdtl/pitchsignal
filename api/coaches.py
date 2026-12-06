import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(__file__))
from _coach_lib import CoachStore
from _lib import read_json_body, send_json


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        store = CoachStore()
        if not store.configured:
            send_json(self, 200, {"supabaseConfigured": False, "coaches": []})
            return

        coaches, err = store.list_coaches()
        send_json(
            self,
            200,
            {
                "supabaseConfigured": True,
                "coaches": coaches,
                "tableReady": err is None,
                "error": err,
            },
        )

    def do_DELETE(self):
        store = CoachStore()
        body = read_json_body(self)
        coach_id = str(body.get("coachId") or "").strip()

        if not coach_id:
            send_json(self, 400, {"error": "coachId is required"})
            return

        if not store.configured:
            send_json(self, 200, {"ok": True, "persisted": False})
            return

        ok = store.delete_coach(coach_id)
        send_json(self, 200, {"ok": ok, "persisted": True, "coachId": coach_id})
