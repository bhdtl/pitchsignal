import hashlib
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

DEFAULT_OPENROUTER_MODEL = os.environ.get("OPENROUTER_MODEL", "google/gemini-3.8-flash")
FALLBACK_OPENROUTER_MODELS = [
    "google/gemini-3.8-flash",
    "google/gemini-3.5-flash-lite",
    "openai/gpt-5-mini",
]
FRESHNESS_STALE_DAYS = 14


def _clean_env_val(raw: str | None) -> str:
    val = (raw or "").strip()
    # Strip accidental surrounding quotes ("..." or '...') pasted into Vercel dashboard
    while len(val) >= 2 and ((val[0] == '"' and val[-1] == '"') or (val[0] == "'" and val[-1] == "'")):
        val = val[1:-1].strip()
    return val


def get_env_any(*candidate_names: str) -> str:
    """Case-, quote-, and whitespace-tolerant env lookup across common aliases."""
    for name in candidate_names:
        val = _clean_env_val(os.environ.get(name))
        if val:
            return val
    norm_targets = {c.strip().upper() for c in candidate_names}
    for k, v in os.environ.items():
        if k.strip().upper() in norm_targets:
            val = _clean_env_val(v)
            if val:
                return val
    return ""


def get_openrouter_key() -> str:
    val = get_env_any("OPENROUTER_API_KEY", "OPENROUTER_KEY", "OPEN_ROUTER_API_KEY")
    m = re.search(r"sk-or-[A-Za-z0-9_-]+", val)
    if m:
        return m.group(0)
    if val.lower().startswith("bearer "):
        val = val[7:].strip()
    return _clean_env_val(val)


def get_tavily_key() -> str:
    val = get_env_any("TAVILY_API_KEY", "TAVILY_KEY")
    m = re.search(r"tvly-[A-Za-z0-9_-]+", val)
    return m.group(0) if m else val


def get_supabase_url() -> str:
    url = get_env_any("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "VITE_SUPABASE_URL")
    m = re.search(r"https://[A-Za-z0-9.-]+", url)
    return (m.group(0) if m else url).rstrip("/")


def get_supabase_key() -> str:
    val = get_env_any(
        "SUPABASE_SERVICE_ROLE_KEY",
        "SUPABASE_SECRET_KEY",
        "SUPABASE_SERVICE_KEY",
        "SUPABASE_API_KEY",
        "SUPABASE_ANON_KEY",
        "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    )
    m = re.search(r"sb_secret_[A-Za-z0-9_-]+", val)
    if m:
        return m.group(0)
    if val.lower().startswith("bearer "):
        val = val[7:].strip()
    return _clean_env_val(val)

EXCLUDED_PRESS_DOMAINS = [
    "youtube.com",
    "youtu.be",
    "tiktok.com",
    "facebook.com",
    "instagram.com",
    "x.com",
    "twitter.com",
    "reddit.com",
    "wikipedia.org",
    "transfermarkt.com",
    "transfermarkt.de",
    "ligainsider.de",
    "sofascore.com",
    "flashscore.com",
    "fotmob.com",
    "whoscored.com",
    "fbref.com",
    "worldfootball.net",
    "soccerway.com",
    "espn.com/soccer/player",
]

NOISE_TITLE_PATTERNS = [
    "how to pronounce",
    "pronunciation",
    "highlights",
    "skills & goals",
    "goals & assists",
    "skills and goals",
    "compilation",
    "ea fc",
    "fc 24",
    "fc 25",
    "fc 26",
    "fc 27",
    "fifa 23",
    "fifa 24",
    "pack opening",
    "career mode",
    "welcome to",
    "scout report",
    "tactical analysis",
    "player rating",
    "spielerprofil",
    "marktwerte",
    "market value",
    "transfer rumour",
    "transfer news",
    "gerücht",
]

INTERVIEW_SIGNAL_KEYWORDS = [
    "interview",
    "pressekonferenz",
    "press conference",
    "post-match",
    "post match",
    "after match",
    "nach dem spiel",
    "mixed zone",
    "im gespräch",
    "spricht über",
    "speaks on",
    "opens up",
    "talks about",
    "q&a",
    "podcast",
    "pk ",
    " pk",
    "sky",
    "dazn",
    "sportschau",
    "sportstudio",
    "chats",
    "verabschiedet",
    "beichte",
    "erklärt",
    "äußert sich",
    "fordert",
    "kritisiert",
    "entschuldigt",
]


def slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")
    return slug or "player"


def make_initials(name: str) -> str:
    parts = [p for p in name.strip().split() if p]
    if len(parts) >= 2:
        return (parts[0][0] + parts[-1][0]).upper()
    return name.strip()[:2].upper() or "PL"


def make_source_id(player_id: str, url: str) -> str:
    digest = hashlib.sha1(f"{player_id}::{url}".encode("utf-8")).hexdigest()[:12]
    return f"src-{digest}"


def clamp_score(value, default=50) -> int:
    try:
        return max(0, min(100, int(round(float(value)))))
    except (TypeError, ValueError):
        return default


def format_relative_time(iso_ts: str | None) -> tuple[str, dict]:
    if not iso_ts:
        return "fresh", {"en": "just now", "de": "gerade eben"}
    try:
        dt = datetime.fromisoformat(iso_ts.replace("Z", "+00:00"))
        now = datetime.now(timezone.utc)
        delta_sec = max(0, int((now - dt).total_seconds()))
    except Exception:
        return "fresh", {"en": "just now", "de": "gerade eben"}

    if delta_sec < 300:
        return "fresh", {"en": "just now", "de": "gerade eben"}
    if delta_sec < 3600:
        mins = delta_sec // 60
        return "fresh", {"en": f"{mins}m ago", "de": f"vor {mins} Min."}
    if delta_sec < 86400:
        hrs = delta_sec // 3600
        return "fresh", {"en": f"{hrs}h ago", "de": f"vor {hrs} Std."}
    days = delta_sec // 86400
    status = "stale" if days >= FRESHNESS_STALE_DAYS else "fresh"
    de_unit = "Tag" if days == 1 else "Tagen"
    return status, {"en": f"{days}d ago", "de": f"vor {days} {de_unit}"}


def send_json(handler, status_code: int, payload: dict):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    handler.send_response(status_code)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    handler.send_header("Cache-Control", "no-store")
    handler.end_headers()
    handler.wfile.write(body)


def read_json_body(handler) -> dict:
    length = int(handler.headers.get("Content-Length", "0") or 0)
    if length <= 0:
        return {}
    raw = handler.rfile.read(length)
    try:
        return json.loads(raw.decode("utf-8"))
    except json.JSONDecodeError:
        return {}


def http_json_request(url: str, method: str = "GET", headers: dict | None = None, body: dict | None = None, timeout: int = 35):
    req_headers = {"Accept": "application/json", "User-Agent": "PitchSignal/1.0"}
    if headers:
        req_headers.update(headers)
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        req_headers.setdefault("Content-Type", "application/json")

    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as e:
        err_text = e.read().decode("utf-8", errors="replace")
        try:
            err_json = json.loads(err_text)
        except Exception:
            err_json = {"raw": err_text[:400]}
        return e.code, err_json


# ==================== YOUTUBE HELPERS ====================

def extract_youtube_id(url: str) -> str | None:
    if not url:
        return None
    patterns = [
        r"(?:youtube\.com/watch\?v=|youtu\.be/|youtube\.com/embed/)([A-Za-z0-9_-]{11})",
    ]
    for pat in patterns:
        m = re.search(pat, url)
        if m:
            return m.group(1)
    return None


def parse_timestamp_to_seconds(ts: str) -> int | None:
    if not ts:
        return None
    m = re.search(r"(\d{1,2}):(\d{2})", ts)
    if not m:
        return None
    return int(m.group(1)) * 60 + int(m.group(2))


def attach_youtube_timestamp(url: str, timestamp: str) -> str:
    yt_id = extract_youtube_id(url)
    secs = parse_timestamp_to_seconds(timestamp)
    if not yt_id or not secs:
        return url
    return f"https://www.youtube.com/watch?v={yt_id}&t={secs}s"


def extract_first_timestamp(text: str) -> str | None:
    m = re.search(r"\[(\d{1,2}:\d{2})\]", text or "")
    return m.group(1) if m else None


def fetch_youtube_transcript(video_id: str, max_chars: int = 2800) -> tuple[str, str]:
    try:
        from youtube_transcript_api import YouTubeTranscriptApi
    except Exception:
        return "", "VIDEO"

    snippets = None
    try:
        api = YouTubeTranscriptApi()
        if hasattr(api, "fetch"):
            fetched = api.fetch(video_id, languages=["de", "en", "fr", "es"])
            snippets = [
                {"text": getattr(s, "text", ""), "start": getattr(s, "start", 0.0)}
                for s in fetched
            ]
    except Exception:
        snippets = None

    if snippets is None:
        try:
            if hasattr(YouTubeTranscriptApi, "get_transcript"):
                snippets = YouTubeTranscriptApi.get_transcript(video_id, languages=["de", "en", "fr", "es"])
        except Exception:
            snippets = None

    if not snippets:
        return "", "VIDEO"

    lines = []
    first_ts = "00:00"
    total_len = 0
    for idx, item in enumerate(snippets):
        text = str(item.get("text", "")).replace("\n", " ").strip()
        if not text:
            continue
        sec = int(float(item.get("start", 0)))
        ts = f"{sec // 60:02d}:{sec % 60:02d}"
        if idx == 0:
            first_ts = ts
        line = f"[{ts}] {text}"
        if total_len + len(line) > max_chars:
            break
        lines.append(line)
        total_len += len(line) + 1

    return "\n".join(lines), first_ts


# ==================== TAVILY HIGH-PRECISION INTERVIEW DISCOVERY ====================

def tavily_search(
    query: str,
    max_results: int = 8,
    include_domains: list[str] | None = None,
    exclude_domains: list[str] | None = None,
    include_raw_content: bool = False,
    days: int | None = None,
) -> list[dict]:
    api_key = get_tavily_key()
    if not api_key:
        return []

    payload = {
        "api_key": api_key,
        "query": query,
        "search_depth": "advanced",
        "max_results": max_results,
        "include_raw_content": include_raw_content,
    }
    if include_domains:
        payload["include_domains"] = include_domains
    if exclude_domains:
        payload["exclude_domains"] = exclude_domains
    if days:
        payload["days"] = days

    status, data = http_json_request("https://api.tavily.com/search", method="POST", body=payload, timeout=30)
    if status != 200 or not isinstance(data, dict):
        return []
    return data.get("results", []) or []


def _is_noise_item(title: str, url: str) -> bool:
    t_low = (title or "").lower()
    u_low = (url or "").lower()
    if any(bad in u_low for bad in ["/shorts/", "/results?", "/discover/", "/channel/", "/@", "/playlist"]):
        return True
    if any(pat in t_low for pat in NOISE_TITLE_PATTERNS):
        return True
    return False


def _has_interview_signal(title: str, url: str, content: str, is_youtube: bool) -> bool:
    hay = f"{title} {url}".lower()
    if any(kw in hay for kw in INTERVIEW_SIGNAL_KEYWORDS):
        return True
    if is_youtube:
        # Accept YouTube video if we have actual spoken transcript timestamps
        if re.search(r"\[\d{1,2}:\d{2}\]", content or ""):
            return True
        return False
    # For press articles, require direct quotation marks if title/URL didn't say interview/PK
    if any(q in (content or "") for q in ['„', '“', '"', '»']):
        return True
    return False


def _extract_yt_channel(content: str) -> str:
    m = re.search(r"##\s*Channel:\s*(.+)", content or "")
    if m:
        return m.group(1).strip()[:50]
    return "YouTube"


def _extract_posted_date(content: str, fallback_date: str) -> str:
    m = re.search(r"Posted:\s*(\d{4}-\d{2}-\d{2})", content or "")
    if m:
        return m.group(1)
    if fallback_date and len(fallback_date) >= 10:
        return fallback_date[:10]
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def discover_player_sources(player_name: str, days: int | None = None, exclude_urls: set[str] | None = None) -> list[dict]:
    """Discovers ONLY high-signal YouTube interviews/PKs and press interviews with verbatim quotes."""
    exclude = {u.strip().lower() for u in (exclude_urls or set()) if u}
    seen = set(exclude)
    last_name = player_name.strip().split()[-1].lower()

    # 1. Dedicated YouTube interview & press conference discovery (advanced extracts transcripts!)
    yt_results = tavily_search(
        f'"{player_name}" interview OR Pressekonferenz OR "post match" OR "press conference" OR Sky OR DAZN',
        max_results=8,
        include_domains=["youtube.com", "youtu.be"],
        include_raw_content=False,
        days=days,
    )

    # 2. Dedicated Press / Official Club Interview discovery (with full markdown text!)
    press_results = tavily_search(
        f'"{player_name}" interview OR "im Interview" OR Pressekonferenz OR "speaks on" OR "post match"',
        max_results=8,
        exclude_domains=EXCLUDED_PRESS_DOMAINS,
        include_raw_content=True,
        days=days,
    )

    verified_yt = []
    verified_press = []

    for item in yt_results:
        url = (item.get("url") or "").strip()
        score = float(item.get("score") or 0)
        title = (item.get("title") or "").strip()
        content = (item.get("content") or "").strip()

        if not url or url.lower() in seen or score < 0.45:
            continue
        yt_id = extract_youtube_id(url)
        if not yt_id:
            continue
        if _is_noise_item(title, url):
            continue
        if last_name not in f"{title} {content}".lower():
            continue

        # Prefer Tavily's transcript if present; enrich with youtube-transcript-api if missing
        ts_from_tavily = extract_first_timestamp(content)
        transcript_text = content
        timestamp_label = ts_from_tavily or "VIDEO"

        if not ts_from_tavily or len(content) < 400:
            fetched_text, fetched_ts = fetch_youtube_transcript(yt_id, max_chars=2600)
            if fetched_text:
                transcript_text = f"{content}\n\n{fetched_text}".strip()
                timestamp_label = fetched_ts

        if not _has_interview_signal(title, url, transcript_text, is_youtube=True):
            continue

        seen.add(url.lower())
        is_pk = any(k in title.lower() for k in ["pressekonferenz", "press conference", " pk", "pk "])
        verified_yt.append({
            "source_type": "pk" if is_pk else "youtube",
            "outlet": _extract_yt_channel(content),
            "title": title[:180],
            "url": f"https://www.youtube.com/watch?v={yt_id}",
            "published_date": _extract_posted_date(content, item.get("published_date") or ""),
            "timestamp_label": timestamp_label,
            "content": transcript_text[:3200],
            "score": round(score, 2),
        })
        if len(verified_yt) >= 5:
            break

    for item in press_results:
        url = (item.get("url") or "").strip()
        score = float(item.get("score") or 0)
        title = (item.get("title") or "").strip()
        snippet = (item.get("content") or "").strip()
        raw_text = (item.get("raw_content") or "").strip()

        if not url or url.lower() in seen or score < 0.48:
            continue
        if extract_youtube_id(url):
            continue
        if _is_noise_item(title, url):
            continue

        # Use clean excerpt of raw_content if available (captures full Q&A quotes from official club interviews!)
        combined_text = raw_text[:3600] if len(raw_text) > len(snippet) else snippet[:2600]
        if last_name not in f"{title} {combined_text}".lower():
            continue
        if not _has_interview_signal(title, url, combined_text, is_youtube=False):
            continue

        seen.add(url.lower())
        parsed_host = urllib.parse.urlparse(url).netloc.replace("www.", "")
        is_pk = any(k in f"{title} {url}".lower() for k in ["pressekonferenz", "press-conference", "press conference"])
        verified_press.append({
            "source_type": "pk" if is_pk else "press",
            "outlet": parsed_host or "Press",
            "title": title[:180],
            "url": url,
            "published_date": (item.get("published_date") or "")[:10] or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            "timestamp_label": "ARTICLE",
            "content": combined_text,
            "score": round(score, 2),
        })
        if len(verified_press) >= 5:
            break

    return verified_yt + verified_press


# ==================== OPENROUTER BEHAVIORAL SYNTHESIS ====================

SYSTEM_PROMPT = """You are PitchSignal, an elite football (soccer) behavioral intelligence analyst advising sporting directors and chief scouts.
Your job is to synthesize verifiable public interviews, YouTube press conferences, and direct press Q&As into an objective, evidence-backed Communication & Character Dossier.

STRICT INTEGRITY RULES:
1. ZERO FABRICATION: Every quote in `evidence`, every event in `incidents`, and every `url` MUST come verbatim from the provided `DISCOVERED PUBLIC SOURCES`. NEVER invent URLs, never invent quotes, never use search URLs.
2. VERBATIM QUOTES ONLY: Extract actual spoken or printed words from the player in the provided sources. If a YouTube transcript contains timestamps like `[5:44]`, set `"timestamp": "05:44"`.
3. NO FAKE INCIDENTS: If no genuine controversy, disciplinary issue, or heated media clash is explicitly documented in the provided sources, return `"incidents": []`. NEVER invent a controversy!
4. ACCURATE PLAYER BIO: Extract the player's real current club, league, position, age, and nationality accurately from the provided sources (check publication dates to use the most recent club!).
5. BILINGUAL OUTPUT: Provide all narrative fields in BOTH English ("en") and German ("de"). Keep `quoteOriginal` in the original spoken/written language, and provide `quoteTranslated` in English whenever `quoteOriginal` is not English.
6. VALID JSON ONLY: Return strictly one valid JSON object matching the schema below.

REQUIRED JSON SCHEMA:
{
  "club": "Current club based on most recent source",
  "league": "Current league",
  "position": "Short code e.g. ST, CB, CM, CDM, RW, LW, GK",
  "age": 22,
  "nationality": "3-letter code e.g. SUI, GER, ENG, FRA",
  "archetype": { "en": "2-3 WORD UPPERCASE ARCHETYPE", "de": "2-3 WORT GROSSBUCHSTABEN ARCHETYP" },
  "riskLevel": "low" | "moderate" | "high",
  "traits": {
    "courage": 0-100,
    "volatility": 0-100,
    "composure": 0-100,
    "teamOrientation": 0-100,
    "accountability": 0-100,
    "mediaDiscipline": 0-100
  },
  "lexicon": {
    "weRatio": 0-100,
    "accountabilityIndex": 0-100,
    "directnessIndex": 0-100,
    "markers": {
      "en": ["3-5 real phrases or themes actually used by the player"],
      "de": ["3-5 echte Phrasen oder Themen des Spielers"]
    }
  },
  "contextEmotionality": {
    "win": { "composure": 0-100, "intensity": 0-100 },
    "loss": { "composure": 0-100, "intensity": 0-100 },
    "pressure": { "composure": 0-100, "intensity": 0-100 }
  },
  "executiveSummary": { "en": "3-4 crisp, specific sentences referencing real career context & speech style", "de": "3-4 präzise Sätze mit echtem Kontext & Sprachstil" },
  "greenFlags": { "en": ["2-3 concrete evidence-backed strengths"], "de": ["2-3 konkrete belegte Stärken"] },
  "redFlags": { "en": ["1-2 honest watchpoints or data gaps"], "de": ["1-2 ehrliche Beobachtungspunkte oder Datenlücken"] },
  "incidents": [],
  "evidence": [
    {
      "sourceType": "youtube" | "press" | "pk",
      "outlet": "Exact channel or publication name",
      "title": "Exact interview/video title",
      "timestamp": "MM:SS from transcript if available, else VIDEO or ARTICLE",
      "date": "YYYY-MM-DD",
      "context": "win" | "loss" | "pressure",
      "traits": ["1-3 keys from: courage, volatility, composure, teamOrientation, accountability, mediaDiscipline"],
      "quoteOriginal": "Real verbatim quote spoken/written by the player from the provided source",
      "quoteTranslated": "English translation if quoteOriginal is non-English, else null",
      "signalNote": { "en": "1 concise analytical takeaway", "de": "1 prägnantes Analyse-Fazit" },
      "url": "EXACT url copied from provided sources"
    }
  ]
}"""


def call_openrouter(messages: list[dict], max_tokens: int = 6000) -> tuple[dict | None, str | None]:
    api_key = get_openrouter_key()
    if not api_key:
        return None, "OPENROUTER_API_KEY is not configured in environment variables."

    models_to_try = [DEFAULT_OPENROUTER_MODEL] + [
        m for m in FALLBACK_OPENROUTER_MODELS if m != DEFAULT_OPENROUTER_MODEL
    ]

    headers = {
        "Authorization": f"Bearer {api_key}",
        "HTTP-Referer": os.environ.get("SITE_URL", "https://pitchsignal.vercel.app"),
        "X-Title": "PitchSignal Behavioral Scouting",
    }

    last_err = "OpenRouter request failed."
    for model_slug in models_to_try:
        payload = {
            "model": model_slug,
            "messages": messages,
            "temperature": 0.2,
            "max_tokens": max_tokens,
            "reasoning": {"effort": "low"},
            "response_format": {"type": "json_object"},
        }

        status, data = http_json_request(
            "https://openrouter.ai/api/v1/chat/completions",
            method="POST",
            headers=headers,
            body=payload,
            timeout=50,
        )

        if status == 404:
            last_err = f"Model {model_slug} unavailable on OpenRouter (404)."
            continue

        if status != 200:
            err_msg = ""
            if isinstance(data, dict):
                err_obj = data.get("error")
                if isinstance(err_obj, dict):
                    err_msg = err_obj.get("message", "")
                elif isinstance(err_obj, str):
                    err_msg = err_obj
            if status in (401, 403):
                return None, (
                    f"OpenRouter authentication error ({status}): {err_msg or 'Invalid key'}. "
                    "Make sure OPENROUTER_API_KEY is a standard API Key (not a Management Key)."
                )
            last_err = f"OpenRouter API error ({status}) on {model_slug}: {err_msg or str(data)[:220]}"
            continue

        try:
            content = data["choices"][0]["message"].get("content")
            if not content:
                last_err = f"Model {model_slug} returned empty content (finish_reason={data['choices'][0].get('finish_reason')})."
                continue
            cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", content.strip(), flags=re.IGNORECASE)
            return json.loads(cleaned), None
        except Exception as e:
            last_err = f"Failed to parse OpenRouter JSON output from {model_slug}: {e}"
            continue

    return None, last_err


def synthesize_dossier(player_name: str, discovered_sources: list[dict], existing_dossier: dict | None = None) -> tuple[dict | None, str | None]:
    sources_text = json.dumps(discovered_sources, ensure_ascii=False, indent=2)
    user_prompt = f"PLAYER TO PROFILE: {player_name}\n\n"
    if existing_dossier:
        user_prompt += (
            "EXISTING PROFILE SUMMARY (merge new delta sources into this profile while keeping verified insights):\n"
            f"{json.dumps({'club': existing_dossier.get('club'), 'traits': existing_dossier.get('traits'), 'executiveSummary': existing_dossier.get('executiveSummary')}, ensure_ascii=False)}\n\n"
        )
    user_prompt += (
        f"VERIFIED INTERVIEW & PRESS SOURCES ({len(discovered_sources)} total — include at least 1 evidence quote per strong source where real player quotes appear):\n"
        f"{sources_text}"
    )

    raw, err = call_openrouter([
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ])
    if err or not isinstance(raw, dict):
        return None, err or "Empty synthesis response"

    player_id = slugify(player_name)
    valid_sources_by_url = {s["url"]: s for s in discovered_sources}

    traits_in = raw.get("traits") or {}
    traits = {
        "courage": clamp_score(traits_in.get("courage"), 65),
        "volatility": clamp_score(traits_in.get("volatility"), 35),
        "composure": clamp_score(traits_in.get("composure"), 70),
        "teamOrientation": clamp_score(traits_in.get("teamOrientation"), 72),
        "accountability": clamp_score(traits_in.get("accountability"), 70),
        "mediaDiscipline": clamp_score(traits_in.get("mediaDiscipline"), 75),
    }

    risk_level = raw.get("riskLevel", "low")
    if risk_level not in ("low", "moderate", "high"):
        risk_level = "high" if traits["volatility"] >= 70 else "moderate" if traits["volatility"] >= 48 else "low"

    archetype_color = "#f43f5e" if risk_level == "high" else "#f59e0b" if risk_level == "moderate" else "#3ecf8e"

    lex_in = raw.get("lexicon") or {}
    we_ratio = clamp_score(lex_in.get("weRatio"), 65)
    lexicon = {
        "weRatio": we_ratio,
        "iRatio": 100 - we_ratio,
        "accountabilityIndex": clamp_score(lex_in.get("accountabilityIndex"), traits["accountability"]),
        "directnessIndex": clamp_score(lex_in.get("directnessIndex"), 68),
        "markers": {
            "en": (lex_in.get("markers") or {}).get("en") or ['"improve every day"', '"team first"'],
            "de": (lex_in.get("markers") or {}).get("de") or ['„weiterentwickeln“', '„als Mannschaft“'],
        },
    }

    ctx_in = raw.get("contextEmotionality") or {}

    def norm_ctx(k, def_c, def_i):
        c = ctx_in.get(k) or {}
        return {
            "composure": clamp_score(c.get("composure"), def_c),
            "intensity": clamp_score(c.get("intensity"), def_i),
        }

    context_emotionality = {
        "win": norm_ctx("win", min(95, traits["composure"] + 10), 50),
        "loss": norm_ctx("loss", max(25, traits["composure"] - 12), min(95, traits["volatility"] + 12)),
        "pressure": norm_ctx("pressure", max(28, traits["composure"] - 6), min(92, traits["volatility"] + 8)),
    }

    # Strictly enforce ONLY real verified URLs from discovered_sources (never hallucinated links!)
    evidence = []
    valid_trait_keys = set(traits.keys())
    for ev in raw.get("evidence") or []:
        url = (ev.get("url") or "").strip()
        if url not in valid_sources_by_url:
            continue
        matched_src = valid_sources_by_url[url]
        st = matched_src["source_type"]
        ctx = ev.get("context", "pressure")
        if ctx not in ("win", "loss", "pressure"):
            ctx = "pressure"
        ev_traits = [tk for tk in (ev.get("traits") or []) if tk in valid_trait_keys] or ["accountability"]
        ts = str(ev.get("timestamp") or matched_src["timestamp_label"])[:16]
        final_url = attach_youtube_timestamp(url, ts) if extract_youtube_id(url) else url
        date_str = str(ev.get("date") or matched_src["published_date"])[:10]
        within_12m = date_str >= f"{datetime.now(timezone.utc).year - 1}-01-01"
        sn = ev.get("signalNote") or {}
        quote_orig = str(ev.get("quoteOriginal") or "").strip()
        if not quote_orig:
            continue
        evidence.append({
            "id": make_source_id(player_id, url),
            "sourceType": st,
            "outlet": str(ev.get("outlet") or matched_src["outlet"])[:60],
            "title": str(ev.get("title") or matched_src["title"])[:160],
            "timestamp": ts,
            "date": date_str,
            "within12m": within_12m,
            "context": ctx,
            "traits": ev_traits[:3],
            "quoteOriginal": quote_orig,
            "quoteTranslated": ev.get("quoteTranslated"),
            "signalNote": {
                "en": str(sn.get("en") or "Verified interview communication signal."),
                "de": str(sn.get("de") or "Verifiziertes Kommunikations- und Verhaltenssignal."),
            },
            "url": final_url,
        })

    # Merge existing evidence on delta sync
    if existing_dossier and existing_dossier.get("evidence"):
        seen_ev_urls = {e["url"] for e in evidence}
        for old_ev in existing_dossier["evidence"]:
            if old_ev.get("url") not in seen_ev_urls:
                evidence.append(old_ev)

    yt_count = sum(1 for s in discovered_sources if s["source_type"] == "youtube")
    pk_count = sum(1 for s in discovered_sources if s["source_type"] == "pk")
    press_count = sum(1 for s in discovered_sources if s["source_type"] == "press")
    if existing_dossier and existing_dossier.get("sourcesBreakdown"):
        old_sb = existing_dossier["sourcesBreakdown"]
        yt_count += int(old_sb.get("youtube", 0))
        press_count += int(old_sb.get("press", 0))
        pk_count += int(old_sb.get("pk", 0))

    total_src = yt_count + press_count + pk_count
    confidence = "high" if total_src >= 7 else "moderate" if total_src >= 4 else "low"

    # Strictly validate incidents against real discovered URLs
    incidents = []
    for i, inc in enumerate(raw.get("incidents") or []):
        url = (inc.get("url") or "").strip()
        if url not in valid_sources_by_url:
            continue
        sev = inc.get("severity", "moderate")
        if sev not in ("low", "moderate", "high"):
            sev = "moderate"
        incidents.append({
            "id": f"inc-{player_id}-{i + 1}",
            "date": str(inc.get("date") or datetime.now(timezone.utc).strftime("%Y-%m"))[:10],
            "severity": sev,
            "title": inc.get("title") or {"en": "Media Event", "de": "Medien-Ereignis"},
            "summary": inc.get("summary") or {"en": "", "de": ""},
            "sourceLabel": str(inc.get("sourceLabel") or valid_sources_by_url[url]["outlet"]).upper()[:32],
            "url": url,
        })

    now_iso = datetime.now(timezone.utc).isoformat()
    arch = raw.get("archetype") or {"en": "PROFILED PLAYER", "de": "PROFILIERTER SPIELER"}
    summary = raw.get("executiveSummary") or {"en": "", "de": ""}
    gflags = raw.get("greenFlags") or {"en": [], "de": []}
    rflags = raw.get("redFlags") or {"en": [], "de": []}

    dossier = {
        "id": player_id,
        "name": player_name.strip(),
        "initials": make_initials(player_name),
        "club": str(raw.get("club") or "Club Verified via Media")[:80],
        "league": str(raw.get("league") or "Professional Football")[:60],
        "position": str(raw.get("position") or "MF")[:6].upper(),
        "age": int(raw.get("age") or 25),
        "nationality": str(raw.get("nationality") or "INT")[:4].upper(),
        "simulated": False,
        "live": True,
        "archetype": {"en": str(arch.get("en", "PROFILED PLAYER")), "de": str(arch.get("de", "PROFILIERTER SPIELER"))},
        "archetypeColor": archetype_color,
        "tracked": bool(existing_dossier.get("tracked", False)) if existing_dossier else False,
        "riskLevel": risk_level,
        "confidence": confidence,
        "freshness": "fresh",
        "lastSyncedLabel": {"en": "just now", "de": "gerade eben"},
        "lastCheckedAt": now_iso,
        "sourcesBreakdown": {"youtube": yt_count, "press": press_count, "pk": pk_count},
        "traits": traits,
        "lexicon": lexicon,
        "contextEmotionality": context_emotionality,
        "executiveSummary": {"en": str(summary.get("en", "")), "de": str(summary.get("de", ""))},
        "greenFlags": {"en": list(gflags.get("en") or []), "de": list(gflags.get("de") or [])},
        "redFlags": {"en": list(rflags.get("en") or []), "de": list(rflags.get("de") or [])},
        "incidents": incidents,
        "evidence": evidence,
    }
    return dossier, None


# ==================== SUPABASE POSTGREST PERSISTENCE ====================

class SupabaseStore:
    def __init__(self):
        self.url = get_supabase_url()
        self.key = get_supabase_key()

    @property
    def configured(self) -> bool:
        return bool(self.url and self.key)

    def _headers(self, prefer: str | None = None) -> dict:
        h = {
            "apikey": self.key,
            "Content-Type": "application/json",
        }
        if not self.key.startswith("sb_secret_"):
            h["Authorization"] = f"Bearer {self.key}"
        if prefer:
            h["Prefer"] = prefer
        return h

    def _row_to_dossier(self, row: dict, sources: list[dict]) -> dict:
        freshness, rel_label = format_relative_time(row.get("last_checked_at"))
        evidence = []
        for s in sources:
            evidence.append({
                "id": s["id"],
                "sourceType": s.get("source_type", "press"),
                "outlet": s.get("outlet", "Media"),
                "title": s.get("title", ""),
                "timestamp": s.get("timestamp_label", "ARTICLE"),
                "date": s.get("published_date", ""),
                "within12m": bool(s.get("within_12m", True)),
                "context": s.get("context", "pressure"),
                "traits": s.get("traits") or [],
                "quoteOriginal": s.get("quote_original", ""),
                "quoteTranslated": s.get("quote_translated"),
                "signalNote": s.get("signal_note") or {"en": "", "de": ""},
                "url": s.get("url", ""),
            })
        return {
            "id": row["id"],
            "name": row["name"],
            "initials": row["initials"],
            "club": row["club"],
            "league": row["league"],
            "position": row["position"],
            "age": row["age"],
            "nationality": row["nationality"],
            "simulated": False,
            "live": True,
            "archetype": row["archetype"],
            "archetypeColor": row["archetype_color"],
            "tracked": bool(row.get("tracked", False)),
            "riskLevel": row["risk_level"],
            "confidence": row["confidence"],
            "freshness": freshness,
            "lastSyncedLabel": rel_label,
            "lastCheckedAt": row.get("last_checked_at"),
            "sourcesBreakdown": row["sources_breakdown"],
            "traits": row["traits"],
            "lexicon": row["lexicon"],
            "contextEmotionality": row["context_emotionality"],
            "executiveSummary": row["executive_summary"],
            "greenFlags": row["green_flags"],
            "redFlags": row["red_flags"],
            "incidents": row["incidents"] or [],
            "evidence": evidence,
        }

    def list_players(self) -> tuple[list[dict], str | None]:
        if not self.configured:
            return [], "Supabase not configured"
        st, rows = http_json_request(
            f"{self.url}/rest/v1/players?select=*&order=updated_at.desc",
            headers=self._headers(),
        )
        if st != 200 or not isinstance(rows, list):
            return [], f"Supabase players query failed ({st})"

        st2, src_rows = http_json_request(
            f"{self.url}/rest/v1/sources?select=*&order=published_date.desc",
            headers=self._headers(),
        )
        by_player: dict[str, list[dict]] = {}
        if st2 == 200 and isinstance(src_rows, list):
            for s in src_rows:
                by_player.setdefault(s["player_id"], []).append(s)

        return [self._row_to_dossier(r, by_player.get(r["id"], [])) for r in rows], None

    def get_player(self, player_id: str) -> dict | None:
        if not self.configured:
            return None
        enc = urllib.parse.quote(player_id, safe="")
        st, rows = http_json_request(
            f"{self.url}/rest/v1/players?id=eq.{enc}&select=*&limit=1",
            headers=self._headers(),
        )
        if st != 200 or not isinstance(rows, list) or not rows:
            return None
        st2, src_rows = http_json_request(
            f"{self.url}/rest/v1/sources?player_id=eq.{enc}&select=*&order=published_date.desc",
            headers=self._headers(),
        )
        return self._row_to_dossier(rows[0], src_rows if st2 == 200 and isinstance(src_rows, list) else [])

    def upsert_dossier(self, dossier: dict) -> str | None:
        if not self.configured:
            return None
        now_iso = datetime.now(timezone.utc).isoformat()
        player_row = {
            "id": dossier["id"],
            "name": dossier["name"],
            "initials": dossier["initials"],
            "club": dossier["club"],
            "league": dossier["league"],
            "position": dossier["position"],
            "age": dossier["age"],
            "nationality": dossier["nationality"],
            "archetype": dossier["archetype"],
            "archetype_color": dossier["archetypeColor"],
            "tracked": bool(dossier.get("tracked", False)),
            "risk_level": dossier["riskLevel"],
            "confidence": dossier["confidence"],
            "sources_breakdown": dossier["sourcesBreakdown"],
            "traits": dossier["traits"],
            "lexicon": dossier["lexicon"],
            "context_emotionality": dossier["contextEmotionality"],
            "executive_summary": dossier["executiveSummary"],
            "green_flags": dossier["greenFlags"],
            "red_flags": dossier["redFlags"],
            "incidents": dossier["incidents"],
            "last_checked_at": now_iso,
            "updated_at": now_iso,
        }
        st, data = http_json_request(
            f"{self.url}/rest/v1/players?on_conflict=id",
            method="POST",
            headers=self._headers("resolution=merge-duplicates"),
            body=player_row,
        )
        if st not in (200, 201, 204):
            return f"Supabase upsert player failed ({st}): {str(data)[:180]}"

        if dossier.get("evidence"):
            source_rows = []
            for ev in dossier["evidence"]:
                source_rows.append({
                    "id": ev.get("id") or make_source_id(dossier["id"], ev.get("url", "")),
                    "player_id": dossier["id"],
                    "source_type": ev.get("sourceType", "press"),
                    "outlet": ev.get("outlet", "Media"),
                    "title": ev.get("title", ""),
                    "url": ev.get("url", ""),
                    "timestamp_label": ev.get("timestamp", "ARTICLE"),
                    "published_date": ev.get("date", ""),
                    "within_12m": bool(ev.get("within12m", True)),
                    "context": ev.get("context", "pressure"),
                    "traits": ev.get("traits") or [],
                    "quote_original": ev.get("quoteOriginal", ""),
                    "quote_translated": ev.get("quoteTranslated"),
                    "signal_note": ev.get("signalNote") or {"en": "", "de": ""},
                })
            http_json_request(
                f"{self.url}/rest/v1/sources?on_conflict=player_id,url",
                method="POST",
                headers=self._headers("resolution=merge-duplicates"),
                body=source_rows,
            )
        return None

    def touch_last_checked(self, player_id: str):
        if not self.configured:
            return
        enc = urllib.parse.quote(player_id, safe="")
        now_iso = datetime.now(timezone.utc).isoformat()
        http_json_request(
            f"{self.url}/rest/v1/players?id=eq.{enc}",
            method="PATCH",
            headers=self._headers(),
            body={"last_checked_at": now_iso, "updated_at": now_iso},
        )

    def toggle_track(self, player_id: str, tracked: bool) -> bool:
        if not self.configured:
            return False
        enc = urllib.parse.quote(player_id, safe="")
        st, _ = http_json_request(
            f"{self.url}/rest/v1/players?id=eq.{enc}",
            method="PATCH",
            headers=self._headers(),
            body={"tracked": bool(tracked), "updated_at": datetime.now(timezone.utc).isoformat()},
        )
        return st in (200, 204)

    def delete_player(self, player_id: str) -> bool:
        if not self.configured:
            return False
        enc = urllib.parse.quote(player_id, safe="")
        st, _ = http_json_request(
            f"{self.url}/rest/v1/players?id=eq.{enc}",
            method="DELETE",
            headers=self._headers(),
        )
        return st in (200, 204)

    def add_source(self, player_id: str, ev: dict):
        if not self.configured:
            return
        row = {
            "id": ev["id"],
            "player_id": player_id,
            "source_type": ev["sourceType"],
            "outlet": ev["outlet"],
            "title": ev["title"],
            "url": ev["url"],
            "timestamp_label": ev["timestamp"],
            "published_date": ev["date"],
            "within_12m": True,
            "context": ev["context"],
            "traits": ev["traits"],
            "quote_original": ev["quoteOriginal"],
            "quote_translated": ev.get("quoteTranslated"),
            "signal_note": ev["signalNote"],
        }
        http_json_request(
            f"{self.url}/rest/v1/sources?on_conflict=player_id,url",
            method="POST",
            headers=self._headers("resolution=merge-duplicates"),
            body=row,
        )

    def list_alerts(self) -> list[dict]:
        if not self.configured:
            return []
        st, rows = http_json_request(
            f"{self.url}/rest/v1/watchlist_alerts?select=*&order=created_at.desc&limit=10",
            headers=self._headers(),
        )
        if st != 200 or not isinstance(rows, list):
            return []
        alerts = []
        for r in rows:
            _, rel = format_relative_time(r.get("created_at"))
            alerts.append({
                "id": str(r["id"]),
                "playerId": r["player_id"],
                "playerName": r["player_name"],
                "severity": r.get("severity", "low"),
                "timeAgo": rel,
                "source": r.get("source_label", "DELTA SYNC"),
                "text": r.get("message") or {"en": "", "de": ""},
            })
        return alerts

    def create_alert(self, player_id: str, player_name: str, severity: str, source_label: str, message: dict):
        if not self.configured:
            return
        http_json_request(
            f"{self.url}/rest/v1/watchlist_alerts",
            method="POST",
            headers=self._headers(),
            body={
                "player_id": player_id,
                "player_name": player_name,
                "severity": severity,
                "source_label": source_label,
                "message": message,
            },
        )
