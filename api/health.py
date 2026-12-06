import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(__file__))
from _lib import (
    DEFAULT_OPENROUTER_MODEL,
    SupabaseStore,
    get_openrouter_key,
    get_supabase_key,
    get_supabase_url,
    get_tavily_key,
    send_json,
)


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        or_key = get_openrouter_key()
        openrouter_ok = bool(or_key)
        tavily_ok = bool(get_tavily_key())
        supabase_url_ok = bool(get_supabase_url())
        supabase_key_ok = bool(get_supabase_key())
        supabase_ok = SupabaseStore().configured

        # Safe diagnostic list: ONLY custom env var NAMES & non-secret format check
        ignored_prefixes = ("VERCEL_", "AWS_", "LAMBDA_", "PYTHON", "PATH", "HOME", "LANG", "LC_", "NODE_", "NPM_", "TZ", "_", "SHLVL", "PWD", "HOSTNAME", "TERM", "NOW_")
        detected_custom_keys = sorted(
            k for k in os.environ.keys()
            if not k.startswith(ignored_prefixes)
            and any(tok in k.upper() for tok in ("OPEN", "ROUTER", "TAVILY", "SUPA", "API", "KEY", "SECRET", "URL", "DB", "MODEL"))
        )

        mode = "live" if (openrouter_ok and tavily_ok) else "prototype"
        send_json(
            self,
            200,
            {
                "ok": True,
                "mode": mode,
                "openrouterConfigured": openrouter_ok,
                "openrouterKeyValidFormat": or_key.startswith("sk-or-"),
                "openrouterKeyLen": len(or_key),
                "tavilyConfigured": tavily_ok,
                "supabaseConfigured": supabase_ok,
                "supabaseUrlConfigured": supabase_url_ok,
                "supabaseKeyConfigured": supabase_key_ok,
                "vercelEnv": os.environ.get("VERCEL_ENV", "local"),
                "detectedCustomKeys": detected_custom_keys,
                "model": DEFAULT_OPENROUTER_MODEL,
            },
        )
