import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(__file__))
from _lib import DEFAULT_OPENROUTER_MODEL, SupabaseStore, send_json


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        openrouter_ok = bool(os.environ.get("OPENROUTER_API_KEY", "").strip())
        tavily_ok = bool(os.environ.get("TAVILY_API_KEY", "").strip())
        supabase_ok = SupabaseStore().configured

        mode = "live" if (openrouter_ok and tavily_ok) else "prototype"
        send_json(
            self,
            200,
            {
                "ok": True,
                "mode": mode,
                "openrouterConfigured": openrouter_ok,
                "tavilyConfigured": tavily_ok,
                "supabaseConfigured": supabase_ok,
                "model": DEFAULT_OPENROUTER_MODEL,
            },
        )
