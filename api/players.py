import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(__file__))
from _lib import SupabaseStore, read_json_body, send_json


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        store = SupabaseStore()
        if not store.configured:
            send_json(
                self,
                200,
                {
                    "supabaseConfigured": False,
                    "players": [],
                    "alerts": [],
                },
            )
            return

        players, err = store.list_players()
        alerts = store.list_alerts()
        send_json(
            self,
            200,
            {
                "supabaseConfigured": True,
                "players": players,
                "alerts": alerts,
                "error": err,
            },
        )

    def do_PATCH(self):
        store = SupabaseStore()
        body = read_json_body(self)
        player_id = str(body.get("playerId") or "").strip()
        tracked = bool(body.get("tracked", False))

        if not player_id:
            send_json(self, 400, {"error": "playerId is required"})
            return

        if not store.configured:
            send_json(self, 200, {"ok": True, "persisted": False})
            return

        ok = store.toggle_track(player_id, tracked)
        send_json(self, 200, {"ok": ok, "persisted": True, "playerId": player_id, "tracked": tracked})

    def do_DELETE(self):
        store = SupabaseStore()
        body = read_json_body(self)
        player_id = str(body.get("playerId") or "").strip()

        if not player_id:
            send_json(self, 400, {"error": "playerId is required"})
            return

        if not store.configured:
            send_json(self, 200, {"ok": True, "persisted": False})
            return

        ok = store.delete_player(player_id)
        send_json(self, 200, {"ok": ok, "persisted": True, "playerId": player_id})
