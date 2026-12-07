import concurrent.futures
import hashlib
import json
import os
import re
import unicodedata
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


def get_youtube_api_key() -> str:
    return get_env_any("YOUTUBE_API_KEY", "YOUTUBE_DATA_API_KEY")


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
    "imdb.com",
    "pinterest.com",
]

TIER1_PRIMARY_DOMAINS = (
    "kicker.de",
    "11freunde.de",
    "sportschau.de",
    "sportstudio",
    "zdf.de",
    "skysport.de",
    "skysports.com",
    "dazn.com",
    "nytimes.com",
    "theathletic.com",
    "bbc.co.uk",
    "bbc.com",
    "theguardian.com",
    "spiegel.de",
    "faz.net",
    "sueddeutsche.de",
    "zeit.de",
    "srf.ch",
    "liga2-online.de",
    "liga3-online.de",
    "reviersport.de",
    "magentasport.de",
    "fupa.net",
    "sport1.de",
    "ndr.de",
    "mdr.de",
    "swr.de",
    "wdr.de",
    "br.de",
    "rbb24.de",
    "transfermarkt.de",
    "lequipe.fr",
    "marca.com",
    "as.com",
    "dfb.de",
    "bundesliga.com",
    "uefa.com",
    "fifa.com",
    "eintracht.de",
    "bvb.de",
    "fcbayern.com",
    "bayer04.de",
    "vfb.de",
    "rbleipzig.com",
    "scfreiburg.com",
    "tsg-hoffenheim.de",
    "werder.de",
    "vfl-wolfsburg.de",
    "fc-union-berlin.de",
    "liverpoolfc.com",
    "arsenal.com",
    "mancity.com",
    "chelseafc.com",
    "manutd.com",
    "realmadrid.com",
    "fcbarcelona.com",
    "psg.fr",
    "bscyb.ch",
)

LOW_PRIORITY_AGGREGATORS = (
    "90min.de",
    "90min.com",
    "fussballtransfers.com",
    "sport.de",
    "onefootball.com",
    "msn.com",
    "yahoo.com",
    "thesun.co.uk",
    "dailymail.co.uk",
    "mirror.co.uk",
    "express.co.uk",
    "caughtoffside.com",
    "tribalfootball.com",
)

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
    "gerücht",
    "live ticker",
    "liveticker",
    "aufstellung",
    "starting xi",
    "lineup",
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
    "speaks to",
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
    "vorstellung",
    "reaktion",
    "stimmen zum spiel",
    "statement",
    "vorzeigeprofi",
    "führungsspieler",
    "mentalität",
    "porträt",
    "kabine",
    "kapitän",
    "charakter",
    "leadership",
    "mentality",
    "captain",
]


_SPECIAL_CHAR_MAP = str.maketrans({
    "ß": "ss",
    "ø": "o",
    "Ø": "o",
    "ł": "l",
    "Ł": "l",
    "đ": "d",
    "Đ": "d",
    "ı": "i",
    "İ": "i",
    "æ": "ae",
    "Æ": "ae",
    "œ": "oe",
    "Œ": "oe",
})


def ascii_fold(text: str) -> str:
    """Folds accents/umlauts to clean ASCII so 'Jürgen Klopp' == 'Jurgen Klopp' and 'İlkay Gündoğan' == 'Ilkay Gundogan'."""
    s = (text or "").translate(_SPECIAL_CHAR_MAP)
    s = unicodedata.normalize("NFKD", s)
    return "".join(ch for ch in s if not unicodedata.combining(ch))


def slugify(name: str) -> str:
    folded = ascii_fold(name).strip().lower()
    # Strip apostrophes inside names ("N'Golo" -> "ngolo") before hyphenating spaces
    folded = folded.replace("'", "").replace("’", "")
    slug = re.sub(r"[^a-z0-9]+", "-", folded).strip("-")
    return slug or "player"


def legacy_slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", (name or "").strip().lower()).strip("-")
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
    req_headers = {"Accept": "application/json", "User-Agent": "PitchSignal/2.0"}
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


def fetch_youtube_transcript(video_id: str, max_chars: int = 2400) -> tuple[str, str]:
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


def youtube_data_api_search(player_name: str, days: int | None = None) -> list[dict]:
    """Optional plug-and-play YouTube Data API v3 lane when YOUTUBE_API_KEY is configured."""
    yt_key = get_youtube_api_key()
    if not yt_key:
        return []
    params = {
        "part": "snippet",
        "q": f'"{player_name}" interview OR Pressekonferenz OR "post match"',
        "type": "video",
        "videoDuration": "medium",
        "order": "relevance",
        "maxResults": "8",
        "key": yt_key,
    }
    if days:
        after_dt = datetime.now(timezone.utc).timestamp() - days * 86400
        params["publishedAfter"] = datetime.fromtimestamp(after_dt, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    url = f"https://www.googleapis.com/youtube/v3/search?{urllib.parse.urlencode(params)}"
    status, data = http_json_request(url, method="GET", timeout=15)
    if status != 200 or not isinstance(data, dict):
        return []

    out = []
    for item in data.get("items") or []:
        vid = (item.get("id") or {}).get("videoId")
        snip = item.get("snippet") or {}
        if not vid:
            continue
        out.append({
            "url": f"https://www.youtube.com/watch?v={vid}",
            "title": snip.get("title") or "",
            "content": f"## Channel: {snip.get('channelTitle') or 'YouTube'}\nPosted: {(snip.get('publishedAt') or '')[:10]}\n{snip.get('description') or ''}",
            "published_date": (snip.get("publishedAt") or "")[:10],
            "score": 0.72,
            "_lane": "yt_api",
        })
    return out


# ==================== 5-LANE PARALLEL DEEP DISCOVERY ENGINE ====================

def tavily_search(
    query: str,
    max_results: int = 8,
    include_domains: list[str] | None = None,
    exclude_domains: list[str] | None = None,
    include_raw_content: bool = False,
    days: int | None = None,
    search_depth: str = "advanced",
) -> list[dict]:
    api_key = get_tavily_key()
    if not api_key:
        return []

    payload = {
        "api_key": api_key,
        "query": query,
        "search_depth": search_depth,
        "max_results": max_results,
        "include_raw_content": include_raw_content,
    }
    if include_domains:
        payload["include_domains"] = include_domains
    if exclude_domains:
        payload["exclude_domains"] = exclude_domains
    if days:
        payload["days"] = days

    status, data = http_json_request("https://api.tavily.com/search", method="POST", body=payload, timeout=24)
    if status != 200 or not isinstance(data, dict):
        return []
    return data.get("results", []) or []


def _is_noise_item(title: str, url: str) -> bool:
    t_low = (title or "").lower()
    u_low = (url or "").lower()
    if any(bad in u_low for bad in ["/shorts/", "/results?", "/discover/", "/channel/", "/@", "/playlist", "/live/"]):
        return True
    if any(pat in t_low for pat in NOISE_TITLE_PATTERNS):
        return True
    return False


def _has_interview_signal(title: str, url: str, content: str, is_youtube: bool) -> bool:
    hay = f"{title} {url}".lower()
    if any(kw in hay for kw in INTERVIEW_SIGNAL_KEYWORDS):
        return True
    if is_youtube:
        if re.search(r"\[\d{1,2}:\d{2}\]", content or ""):
            return True
        return False
    if any(q in (content or "") for q in ['„', '“', '"', '»']):
        return True
    return False


def _extract_yt_channel(content: str) -> str:
    m = re.search(r"##\s*Channel:\s*(.+)", content or "")
    if m:
        return m.group(1).strip()[:50]
    return "YouTube"


MONTH_MAP = {
    "jan": "01", "january": "01", "januar": "01",
    "feb": "02", "february": "02", "februar": "02",
    "mar": "03", "march": "03", "märz": "03", "maerz": "03", "mär": "03",
    "apr": "04", "april": "04",
    "may": "05", "mai": "05",
    "jun": "06", "june": "06", "juni": "06",
    "jul": "07", "july": "07", "juli": "07",
    "aug": "08", "august": "08",
    "sep": "09", "sept": "09", "september": "09",
    "oct": "10", "october": "10", "okt": "10", "oktober": "10",
    "nov": "11", "november": "11",
    "dec": "12", "december": "12", "dez": "12", "dezember": "12",
}


def _valid_iso_date(y: str, m: str, d: str) -> str:
    try:
        yi, mi, di = int(y), int(m), int(d)
        cur_y = datetime.now(timezone.utc).year
        if 2015 <= yi <= cur_y + 1 and 1 <= mi <= 12 and 1 <= di <= 31:
            return f"{yi:04d}-{mi:02d}-{di:02d}"
    except ValueError:
        pass
    return ""


def _extract_date_from_text_or_url(url: str, content: str, fallback_date: str) -> str:
    """Extracts the real publication/upload date from Tavily metadata, URL, or content. Never fabricates today's date."""
    # 1. Explicit Tavily published_date (e.g. "2026-01-17" or RFC/ISO string)
    if fallback_date:
        m = re.search(r"(20[12]\d)-(\d{2})-(\d{2})", fallback_date)
        if m:
            dt = _valid_iso_date(m.group(1), m.group(2), m.group(3))
            if dt:
                return dt

    # 2. Explicit Posted / Published markers in snippet (e.g. YouTube "Posted: 2024-02-21")
    for pat in (
        r"(?:Posted|Published|Date|Upload(?:ed)?|Veröffentlicht)[:\s]+(20[12]\d)-(\d{1,2})-(\d{1,2})",
        r'"(?:publishDate|datePublished|uploadDate)"\s*:\s*"(20[12]\d)-(\d{2})-(\d{2})',
    ):
        m = re.search(pat, content or "", flags=re.IGNORECASE)
        if m:
            dt = _valid_iso_date(m.group(1), m.group(2), m.group(3))
            if dt:
                return dt

    # 3. Date embedded in URL path (e.g. /2026-01-17- or /2025/11/22/)
    m = re.search(r"(20[12]\d)[-/](\d{2})[-/](\d{2})", url or "")
    if m:
        dt = _valid_iso_date(m.group(1), m.group(2), m.group(3))
        if dt:
            return dt

    # 4. German numeric date in header/top of article (e.g. 17.01.2026)
    head = (content or "")[:700]
    m = re.search(r"\b(\d{1,2})\.(\d{1,2})\.(20[12]\d)\b", head)
    if m:
        dt = _valid_iso_date(m.group(3), m.group(2), m.group(1))
        if dt:
            return dt

    # 5. Written month dates (e.g. "17 January 2026", "17. Januar 2026", "January 17, 2026")
    m = re.search(r"\b(\d{1,2})\.?\s+([A-Za-zäöüÄÖÜ]+)\s+(20[12]\d)\b", head)
    if m and m.group(2).lower() in MONTH_MAP:
        dt = _valid_iso_date(m.group(3), MONTH_MAP[m.group(2).lower()], m.group(1))
        if dt:
            return dt
    m = re.search(r"\b([A-Za-zäöüÄÖÜ]+)\s+(\d{1,2}),?\s+(20[12]\d)\b", head)
    if m and m.group(1).lower() in MONTH_MAP:
        dt = _valid_iso_date(m.group(3), MONTH_MAP[m.group(1).lower()], m.group(2))
        if dt:
            return dt

    return ""


def fetch_page_publish_date(url: str) -> str:
    """Fast lightweight metadata peek for true YouTube upload date or article publish date."""
    try:
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
                "Accept-Language": "de-DE,de;q=0.9,en;q=0.8",
            },
        )
        with urllib.request.urlopen(req, timeout=4) as resp:
            # Read first 220KB (enough for YouTube microformat/datePublished & article meta tags)
            chunk = resp.read(220_000).decode("utf-8", errors="ignore")
    except Exception:
        return ""

    patterns = (
        r'"publishDate"\s*:\s*"(20[12]\d)-(\d{2})-(\d{2})',
        r'itemprop="datePublished"\s+content="(20[12]\d)-(\d{2})-(\d{2})',
        r'property="article:published_time"\s+content="(20[12]\d)-(\d{2})-(\d{2})',
        r'content="(20[12]\d)-(\d{2})-(\d{2})[^"]*"\s+property="article:published_time"',
        r'"datePublished"\s*:\s*"(20[12]\d)-(\d{2})-(\d{2})',
        r'<time[^>]+datetime="(20[12]\d)-(\d{2})-(\d{2})',
    )
    for pat in patterns:
        m = re.search(pat, chunk, flags=re.IGNORECASE)
        if m:
            dt = _valid_iso_date(m.group(1), m.group(2), m.group(3))
            if dt:
                return dt
    return ""


def _extract_posted_date(content: str, fallback_date: str, url: str = "") -> str:
    return _extract_date_from_text_or_url(url, content, fallback_date)


def _is_within_12m(date_str: str) -> bool:
    if not date_str or len(date_str) < 4:
        return False
    try:
        dt = datetime.strptime(date_str[:10], "%Y-%m-%d").replace(tzinfo=timezone.utc)
        return (datetime.now(timezone.utc) - dt).days <= 380
    except Exception:
        return date_str[:4] >= str(datetime.now(timezone.utc).year - 1)


def _title_tokens(title: str) -> set[str]:
    words = re.findall(r"[a-zA-ZäöüÄÖÜß0-9]{4,}", (title or "").lower())
    stop = {"interview", "pressekonferenz", "press", "conference", "football", "bundesliga", "nach", "spiel", "with", "about", "über", "dass", "sich"}
    return {w for w in words if w not in stop}


def _is_near_duplicate_title(title: str, existing_token_sets: list[set[str]]) -> bool:
    toks = _title_tokens(title)
    if len(toks) < 3:
        return False
    for other in existing_token_sets:
        if not other:
            continue
        inter = len(toks & other)
        union = len(toks | other)
        if union > 0 and (inter / union) >= 0.62:
            return True
    return False


def _source_quality_rank(base_score: float, host: str, is_yt: bool, has_ts: bool, within_12m: bool, lane: str) -> tuple[float, str]:
    rank = base_score
    tier = "standard"

    if any(dom in host for dom in TIER1_PRIMARY_DOMAINS):
        rank += 0.24
        tier = "primary"
    elif is_yt and has_ts:
        rank += 0.22
        tier = "primary"
    elif any(agg in host for agg in LOW_PRIORITY_AGGREGATORS):
        rank -= 0.24
        tier = "aggregator"

    if within_12m:
        rank += 0.14
    if lane in ("yt_recent", "press_recent", "friction"):
        rank += 0.06
    return round(rank, 3), tier


def discover_player_sources(
    player_name: str,
    days: int | None = None,
    exclude_urls: set[str] | None = None,
    batch_mode: bool = False,
    context_hint: str = "",
) -> list[dict]:
    """5-lane parallel deep discovery engine (full advanced depth for maximum quote quality)."""
    exclude = {u.strip().lower() for u in (exclude_urls or set()) if u}
    last_name = player_name.strip().split()[-1].lower()
    recent_days = days if days else 365
    depth = "advanced"
    hint_q = f" ({context_hint.strip()})" if context_hint and context_hint.strip() else ""

    # Run all 5 discovery lanes in parallel with full advanced depth!
    lane_specs = [
        (
            "yt_recent",
            lambda: tavily_search(
                f'"{player_name}"{hint_q} interview OR "post match" OR "nach dem spiel" OR Sky OR DAZN OR MagentaSport OR Sportschau',
                max_results=8,
                include_domains=["youtube.com", "youtu.be"],
                include_raw_content=False,
                days=recent_days,
                search_depth=depth,
            ),
        ),
        (
            "yt_pk_deep",
            lambda: tavily_search(
                f'"{player_name}"{hint_q} Pressekonferenz OR "press conference" OR Interview OR Podcast OR Sportstudio',
                max_results=8,
                include_domains=["youtube.com", "youtu.be"],
                include_raw_content=False,
                days=days,
                search_depth=depth,
            ),
        ),
        (
            "press_recent",
            lambda: tavily_search(
                f'"{player_name}"{hint_q} interview OR "nach dem spiel" OR "post match" OR "mixed zone" OR "erklärte"',
                max_results=8,
                exclude_domains=EXCLUDED_PRESS_DOMAINS,
                include_raw_content=True,
                days=recent_days,
                search_depth=depth,
            ),
        ),
        (
            "press_longform",
            lambda: tavily_search(
                f'"{player_name}"{hint_q} "im Interview" OR interview OR Porträt OR Führungsspieler OR Mentalität OR Kapitän OR kicker OR "liga2-online" OR 11Freunde',
                max_results=8,
                exclude_domains=EXCLUDED_PRESS_DOMAINS,
                include_raw_content=True,
                days=days,
                search_depth=depth,
            ),
        ),
        (
            "friction",
            lambda: tavily_search(
                f'"{player_name}"{hint_q} Niederlage OR Kritik OR Frust OR Kontroverse OR Auswechslung OR "after defeat" OR "frustrated"',
                max_results=6,
                exclude_domains=EXCLUDED_PRESS_DOMAINS,
                include_raw_content=False,
                days=days,
                search_depth=depth,
            ),
        ),
    ]

    if get_youtube_api_key():
        lane_specs.append(("yt_api", lambda: youtube_data_api_search(player_name, days=days)))

    lane_results: list[tuple[str, dict]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=len(lane_specs)) as ex:
        fut_map = {ex.submit(fn): lane_name for lane_name, fn in lane_specs}
        for fut in concurrent.futures.as_completed(fut_map):
            lane_name = fut_map[fut]
            try:
                items = fut.result() or []
                for it in items:
                    lane_results.append((lane_name, it))
            except Exception:
                continue

    yt_candidates = []
    press_candidates = []
    seen_urls = set(exclude)

    for lane_name, item in lane_results:
        url = (item.get("url") or "").strip()
        if not url:
            continue
        yt_id = extract_youtube_id(url)
        canonical_url = f"https://www.youtube.com/watch?v={yt_id}" if yt_id else url.split("#")[0]
        url_key = canonical_url.lower()
        if url_key in seen_urls:
            continue

        score = float(item.get("score") or 0)
        title = (item.get("title") or "").strip()
        snippet = (item.get("content") or "").strip()
        raw_text = (item.get("raw_content") or "").strip()

        if _is_noise_item(title, canonical_url):
            continue

        if yt_id:
            if score < 0.42:
                continue
            if last_name not in f"{title} {snippet}".lower():
                continue
            ts = extract_first_timestamp(snippet)
            if not _has_interview_signal(title, canonical_url, snippet, is_youtube=True):
                continue

            seen_urls.add(url_key)
            pub_date = _extract_posted_date(snippet, item.get("published_date") or "", canonical_url)
            is_recent = _is_within_12m(pub_date) or (not pub_date and lane_name == "yt_recent")
            rank, tier = _source_quality_rank(score, "youtube.com", True, bool(ts), is_recent, lane_name)
            is_pk = any(k in title.lower() for k in ["pressekonferenz", "press conference", " pk", "pk "])
            yt_candidates.append({
                "source_type": "pk" if is_pk else "youtube",
                "outlet": _extract_yt_channel(snippet),
                "title": title[:180],
                "url": canonical_url,
                "video_id": yt_id,
                "published_date": pub_date,
                "within_12m": is_recent,
                "timestamp_label": ts or "VIDEO",
                "content": snippet[:2800],
                "has_ts": bool(ts),
                "tier": tier,
                "lane": lane_name,
                "rank": rank,
            })
        else:
            if score < 0.46:
                continue
            combined = raw_text[:3200] if len(raw_text) > len(snippet) else snippet[:2400]
            if last_name not in f"{title} {combined}".lower():
                continue
            if not _has_interview_signal(title, canonical_url, combined, is_youtube=False):
                continue

            seen_urls.add(url_key)
            host = urllib.parse.urlparse(canonical_url).netloc.replace("www.", "").lower()
            pub_date = _extract_date_from_text_or_url(canonical_url, combined, item.get("published_date") or "")
            is_recent = _is_within_12m(pub_date) or (not pub_date and lane_name == "press_recent")
            rank, tier = _source_quality_rank(score, host, False, False, is_recent, lane_name)
            is_pk = any(k in f"{title} {canonical_url}".lower() for k in ["pressekonferenz", "press-conference", "press conference"])
            press_candidates.append({
                "source_type": "pk" if is_pk else "press",
                "outlet": host or "Press",
                "title": title[:180],
                "url": canonical_url,
                "published_date": pub_date,
                "within_12m": is_recent,
                "timestamp_label": "ARTICLE",
                "content": combined,
                "tier": tier,
                "lane": lane_name,
                "rank": rank,
            })

    # Sort by quality rank descending and deduplicate near-identical syndications
    yt_candidates.sort(key=lambda x: x["rank"], reverse=True)
    press_candidates.sort(key=lambda x: x["rank"], reverse=True)

    dedup_tokens: list[set[str]] = []
    selected_yt = []
    for cand in yt_candidates:
        if _is_near_duplicate_title(cand["title"], dedup_tokens):
            continue
        dedup_tokens.append(_title_tokens(cand["title"]))
        selected_yt.append(cand)
        if len(selected_yt) >= 8:
            break

    selected_press = []
    for cand in press_candidates:
        if _is_near_duplicate_title(cand["title"], dedup_tokens):
            continue
        dedup_tokens.append(_title_tokens(cand["title"]))
        selected_press.append(cand)
        if len(selected_press) >= 10:
            break

    # Enrich missing YouTube transcripts AND missing real publish dates in parallel!
    all_selected = selected_yt + selected_press
    to_enrich_ts = [v for v in selected_yt if not v["has_ts"]][:4]
    to_enrich_dates = [s for s in all_selected if not s["published_date"]]

    def _enrich_ts(v):
        txt, ts = fetch_youtube_transcript(v["video_id"], max_chars=2200)
        if txt:
            v["content"] = f"{v['content']}\n\n{txt}".strip()[:3000]
            v["timestamp_label"] = ts
            v["has_ts"] = True
            v["tier"] = "primary"

    def _enrich_date(s):
        dt = fetch_page_publish_date(s["url"])
        if dt:
            s["published_date"] = dt
            s["within_12m"] = _is_within_12m(dt)

    if to_enrich_ts or to_enrich_dates:
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
            futs = [ex.submit(_enrich_ts, v) for v in to_enrich_ts]
            futs += [ex.submit(_enrich_date, s) for s in to_enrich_dates]
            for f in concurrent.futures.as_completed(futs):
                try:
                    f.result()
                except Exception:
                    pass

    # Strip internal helper keys before returning
    final_sources = []
    for s in all_selected:
        final_sources.append({
            "source_type": s["source_type"],
            "outlet": s["outlet"],
            "title": s["title"],
            "url": s["url"],
            "published_date": s["published_date"],
            "within_12m": s["within_12m"],
            "timestamp_label": s["timestamp_label"],
            "tier": s["tier"],
            "lane": s["lane"],
            "content": s["content"],
        })
    return final_sources


def _clean_scout_prose(text: str) -> str:
    """Replaces AI-telltale semicolons and em-dashes with natural, crisp sentences using periods."""
    if not text:
        return ""
    s = str(text).strip()
    # Replace "; word" with ". Word"
    def _semi_to_period(m):
        next_ch = m.group(1)
        return f". {next_ch.upper()}"
    s = re.sub(r"\s*;\s*([a-zA-ZäöüÄÖÜß])", _semi_to_period, s)
    s = s.replace(";", ".")
    # Replace spaced em-dashes / en-dashes used as clause dividers with crisp periods
    s = re.sub(r"\s+[—–]\s+([a-zA-ZäöüÄÖÜß])", _semi_to_period, s)
    s = re.sub(r"\s{2,}", " ", s)
    return s.strip()


def compute_leadership_profile(
    traits: dict,
    context_emotionality: dict,
    lexicon: dict,
    age: int | float | None = 25,
) -> dict:
    """Strictly calibrated executive Leadership Rating (0-100) + separate Big-Stage / Pressure Resilience (0-100).
    Fair to both vocal and quiet/young leaders (no age penalty), while reserving CAPTAIN MATERIAL (>=82) for top ~15%.
    """
    accountability = float(clamp_score(traits.get("accountability"), 65))
    courage = float(clamp_score(traits.get("courage"), 65))
    team = float(clamp_score(traits.get("teamOrientation"), 65))
    composure = float(clamp_score(traits.get("composure"), 65))
    media = float(clamp_score(traits.get("mediaDiscipline"), 65))
    volatility = float(clamp_score(traits.get("volatility"), 40))
    directness = float(clamp_score(lexicon.get("directnessIndex"), 68))
    we_ratio = float(clamp_score(lexicon.get("weRatio"), 35))
    loss_comp = float(clamp_score((context_emotionality.get("loss") or {}).get("composure"), int(composure)))
    pres_comp = float(clamp_score((context_emotionality.get("pressure") or {}).get("composure"), int(composure)))
    win_comp = float(clamp_score((context_emotionality.get("win") or {}).get("composure"), int(composure)))

    def norm(val: float, floor: float, ceil: float) -> float:
        return max(0.0, min(100.0, (val - floor) / (ceil - floor) * 100.0))

    vocal_auth = norm(courage, 58.0, 96.0) * 0.52 + norm(directness, 60.0, 92.0) * 0.48
    accountability_s = norm(accountability, 56.0, 96.0)
    collective_s = norm(team, 60.0, 96.0) * 0.68 + norm(we_ratio, 14.0, 65.0) * 0.32
    # Crisis standfastness: rewards BOTH calm composure AND fierce accountable ownership after defeats
    eff_crisis = max(loss_comp, accountability * 0.90 if team >= 78.0 else loss_comp)
    crisis_s = norm(eff_crisis, 46.0, 92.0) * 0.65 + norm(max(composure, courage * 0.85), 54.0, 95.0) * 0.35

    raw_score = (
        accountability_s * 0.33
        + vocal_auth * 0.33
        + collective_s * 0.22
        + crisis_s * 0.12
    )

    # Volatility ONLY reduces leadership when paired with low accountability or ego (never punish fiery accountable captains like Kimmich)
    if volatility > 50.0 and not (accountability >= 84.0 and team >= 80.0):
        raw_score -= min(24.0, (volatility - 50.0) * 0.50)

    if media < 50.0:
        raw_score -= min(10.0, (50.0 - media) * 0.35)

    score = max(24, min(95, int(round(raw_score))))

    if score >= 82:
        tier = "captain"
        label = {"en": "CAPTAIN MATERIAL", "de": "KAPITÄNS-KALIBER"}
    elif score >= 67:
        tier = "core"
        label = {"en": "LEADERSHIP CORE", "de": "FÜHRUNGSACHSE"}
    elif score >= 51:
        tier = "emerging"
        label = {"en": "EMERGING VOICE", "de": "WACHSENDE STIMME"}
    else:
        tier = "individual"
        label = {"en": "INDIVIDUAL FOCUS", "de": "EINZELSPIELER-FOKUS"}

    # Separate Pressure Resilience score (nerve under big crowds, finals & criticism — separates fierce courage from collapsing)
    eff_pres = max(pres_comp, (courage * 0.55 + accountability * 0.45) * 0.90 if accountability >= 84.0 else pres_comp)
    raw_res = (
        norm(courage, 56.0, 96.0) * 0.34
        + norm(eff_pres, 44.0, 94.0) * 0.28
        + norm(accountability, 52.0, 96.0) * 0.20
        + norm(composure, 46.0, 95.0) * 0.18
    )
    if volatility > 72.0 and accountability < 78.0:
        raw_res -= min(16.0, (volatility - 72.0) * 0.65)

    res_score = max(25, min(96, int(round(raw_res))))
    if res_score >= 80:
        res_tier = "proven"
        res_label = {"en": "HIGH COMPOSURE", "de": "NERVENSTARK"}
    elif res_score >= 64:
        res_tier = "ready"
        res_label = {"en": "STEADY", "de": "STABIL"}
    elif res_score >= 50:
        res_tier = "sensitive"
        res_label = {"en": "VARIABLE", "de": "SCHWANKEND"}
    else:
        res_tier = "volatile"
        res_label = {"en": "VOLATILE", "de": "ANFÄLLIG"}

    return {
        "score": score,
        "tier": tier,
        "label": label,
        "vocalAuthority": clamp_score(round(vocal_auth), 60),
        "crisisStability": clamp_score(round(crisis_s), 60),
        "crisisDelta": int(round(loss_comp - win_comp)),
        "collectiveAlignment": clamp_score(round(collective_s), 60),
        "resilienceScore": res_score,
        "resilienceTier": res_tier,
        "resilienceLabel": res_label,
    }


def compute_corpus_telemetry(sources: list[dict]) -> dict:
    """Deterministic pronoun & sample telemetry extracted directly from raw source corpus."""
    corpus = " ".join(s.get("content", "") for s in sources)
    we_matches = re.findall(r"\b(wir|uns|unser|unsere|unserer|we|us|our|ourselves|nous|notre)\b", corpus, flags=re.IGNORECASE)
    i_matches = re.findall(r"\b(ich|mich|mir|mein|meine|i|me|my|myself|je|moi|mon)\b", corpus, flags=re.IGNORECASE)
    total_pronouns = len(we_matches) + len(i_matches)
    observed_we = round((len(we_matches) / total_pronouns) * 100) if total_pronouns >= 12 else None
    recent_count = sum(1 for s in sources if s.get("within_12m"))
    primary_count = sum(1 for s in sources if s.get("tier") == "primary")
    return {
        "totalSources": len(sources),
        "recent12mCount": recent_count,
        "primaryCount": primary_count,
        "observedWeRatio": observed_we,
        "pronounSampleSize": total_pronouns,
    }


# ==================== LIVE ENTITY RESOLUTION & BIO VERIFICATION ====================

def get_current_season_label() -> tuple[str, str]:
    now = datetime.now(timezone.utc)
    today_str = now.strftime("%Y-%m-%d")
    if now.month >= 7:
        season_str = f"{now.year}/{str(now.year + 1)[-2:]}"
    else:
        season_str = f"{now.year - 1}/{str(now.year)[-2:]}"
    return today_str, season_str


def _extract_canonical_name_from_bio(raw_query: str, results: list[dict]) -> str:
    """Extracts official full name (e.g. 'Frank Lampard' from 'lampard') using Wikipedia/Transfermarkt titles."""
    cleaned_q = re.sub(r"\s+", " ", (raw_query or "").strip())
    if not cleaned_q:
        return cleaned_q
    q_tokens = [tok.lower() for tok in re.findall(r"[A-Za-zÀ-ÖØ-öø-ÿ'-]{2,}", cleaned_q)]
    bad_words = {
        "wikipedia", "transfermarkt", "profile", "manager", "player", "coach",
        "stats", "news", "club", "fc", "city", "united", "league", "interview",
        "transfer", "contract", "career", "biography", "football", "soccer",
        "premier", "championship", "bundesliga", "season", "table", "results",
    }

    best = ""
    best_score = -1
    for item in results:
        title = (item.get("title") or "").strip()
        url = (item.get("url") or "").lower()
        if not title:
            continue
        is_bio_domain = any(d in url for d in ("wikipedia.org", "transfermarkt.", "bbc.", "skysports.", "premierleague.com", "bundesliga.com"))
        # Split off site suffixes ("Frank Lampard - Wikipedia", "Frank Lampard - Manager profile | Transfermarkt")
        head = re.split(r"\s+[-–—|:]\s+", title)[0].strip()
        head = re.sub(r"\s*\([^)]*\)\s*", " ", head).strip()
        words = head.split()
        if not (2 <= len(words) <= 4) or len(head) > 42:
            continue
        if any(w.lower() in bad_words for w in words):
            continue
        if not re.match(r"^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ' .-]+$", head):
            continue
        head_tokens = [tok.lower() for tok in re.findall(r"[A-Za-zÀ-ÖØ-öø-ÿ'-]{2,}", head)]
        if q_tokens and not all(any(qt == ht or ht.endswith(qt) for ht in head_tokens) for qt in q_tokens):
            continue
        sc = (10 if is_bio_domain else 3) + (4 if "wikipedia.org" in url or "transfermarkt." in url else 0) + (2 if len(words) == 2 else 1 if len(words) == 3 else 0)
        if sc > best_score:
            best_score = sc
            best = head

    if best:
        return best
    if cleaned_q == cleaned_q.lower() or cleaned_q == cleaned_q.upper():
        return cleaned_q.title()
    return cleaned_q


def fetch_live_entity_bio(raw_query: str, role: str = "player") -> dict:
    """Fast 3-lane parallel factual lookup for official full name, current club, current season league, and promotions/transfers."""
    today_str, season_str = get_current_season_label()
    year = today_str[:4]
    role_kw = "football manager head coach" if role == "coach" else "footballer player"
    move_kw = "appointed promoted relegated manager" if role == "coach" else "transfer signed promoted relegated club"

    bio_lanes = [
        (
            "identity",
            lambda: tavily_search(
                f'"{raw_query}" {role_kw} wikipedia OR transfermarkt',
                max_results=4,
                include_raw_content=False,
                search_depth="basic",
            ),
        ),
        (
            "current_season",
            lambda: tavily_search(
                f'"{raw_query}" current club league {season_str} {year}',
                max_results=4,
                include_raw_content=False,
                days=150,
                search_depth="basic",
            ),
        ),
        (
            "recent_status",
            lambda: tavily_search(
                f'"{raw_query}" {move_kw} {year}',
                max_results=4,
                include_raw_content=False,
                days=240,
                search_depth="basic",
            ),
        ),
    ]

    all_items: list[dict] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
        futs = [ex.submit(fn) for _, fn in bio_lanes]
        for f in concurrent.futures.as_completed(futs):
            try:
                all_items.extend(f.result() or [])
            except Exception:
                continue

    resolved_name = _extract_canonical_name_from_bio(raw_query, all_items)

    seen_urls: set[str] = set()
    bio_sources: list[dict] = []
    for it in all_items:
        url = (it.get("url") or "").strip()
        if not url or url.lower() in seen_urls:
            continue
        seen_urls.add(url.lower())
        title = (it.get("title") or "").strip()[:160]
        snippet = (it.get("content") or "").strip()[:700]
        if not snippet:
            continue
        pub_date = _extract_date_from_text_or_url(url, snippet, it.get("published_date") or "")
        bio_sources.append({
            "title": title,
            "url": url,
            "published_date": pub_date,
            "content": snippet,
        })
        if len(bio_sources) >= 6:
            break

    return {
        "resolvedName": resolved_name,
        "todayDate": today_str,
        "currentSeason": season_str,
        "bioSources": bio_sources,
    }


def _pick_canonical_name(llm_full_name: str | None, resolved_name: str, fallback_name: str) -> str:
    """Ensures we store a proper official full name (e.g. 'Frank Lampard') and never lowercase shorthand ('lampard')."""
    cand = re.sub(r"\s+", " ", str(llm_full_name or "").strip())
    base_tokens = {
        tok.lower()
        for tok in re.findall(r"[A-Za-zÀ-ÖØ-öø-ÿ'-]{2,}", f"{resolved_name} {fallback_name}")
    }
    if cand and 3 <= len(cand) <= 55 and re.match(r"^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ' .-]+$", cand):
        cand_tokens = {tok.lower() for tok in re.findall(r"[A-Za-zÀ-ÖØ-öø-ÿ'-]{2,}", cand)}
        # Sanity guard: LLM fullName must share at least one name token with the query/resolved name
        if not base_tokens or (cand_tokens & base_tokens):
            if cand == cand.lower():
                cand = cand.title()
            return cand
    chosen = (resolved_name or fallback_name or "").strip()
    if chosen == chosen.lower() or chosen == chosen.upper():
        return chosen.title()
    return chosen


def _clean_outlet_name(name: str | None) -> str:
    """Removes flag/symbol emojis, '(verified)', and clutter from YouTube channel or outlet names."""
    s = str(name or "").strip()
    s = "".join(ch for ch in s if ord(ch) < 0x1F000 and ch not in "✓✔☑✅★☆")
    s = re.sub(r"\(\s*verified\s*\)", "", s, flags=re.IGNORECASE)
    s = re.sub(r"\s*[-–|·]\s*official\s*$", "", s, flags=re.IGNORECASE)
    s = re.sub(r"\s{2,}", " ", s).strip(" -|·")
    return (s or "Media")[:60]


def _clean_transcript_quote(text: str | None) -> str:
    """Gently smooths obvious YouTube auto-caption stutters without altering the speaker's meaning."""
    s = str(text or "").strip()
    if not s:
        return ""
    # Collapse consecutive identical words/contractions ("c'est c'est", "les les", "the the")
    s = re.sub(r"\b([A-Za-zÀ-ÖØ-öø-ÿ']{2,})(\s+\1\b)+", r"\1", s, flags=re.IGNORECASE)
    s = re.sub(r"\s{2,}", " ", s).strip()
    return s


# ==================== OPENROUTER BEHAVIORAL SYNTHESIS ====================

SYSTEM_PROMPT = """You are PitchSignal, an elite football (soccer) behavioral & character intelligence analyst advising sporting directors and chief scouts.
You are given a deep multi-source corpus (10-18 verified public interviews, YouTube press conferences, post-match clips, and direct press Q&As) plus live current-season bio verification sources.

STRICT INTEGRITY & SUBSTANCE RULES:
1. ZERO FABRICATION: Every quote in `evidence`, every event in `incidents`, and every `url` MUST come from the provided `VERIFIED INTERVIEW & PRESS SOURCES` (do NOT put bio/Wikipedia/Transfermarkt links into `evidence`). NEVER invent URLs or quotes.
2. STRICTLY CHARACTER & BEHAVIORAL FOCUS (ZERO ON-PITCH TACTICS): PitchSignal is a behavioral scouting engine, NOT a tactical stats sheet. `executiveSummary`, `greenFlags`, and `redFlags` MUST focus 100% on character, mindset, communication style, crisis composure, leadership, accountability, ego/humility, work ethic, and media discipline. NEVER list on-pitch playing-style traits or tactical flaws (e.g. NEVER write about dribbling frequency, losing the ball when double-teamed, pressing passivity, crossing, or defensive positioning).
   - For `redFlags`: Only list real behavioral, psychological, leadership, or media watchpoints backed by the sources (e.g. elevated reactivity under critical questioning, bluntness, lower collective language, or honestly note limited proof under extreme media pressure). IMPORTANT NUANCE: If a player publicly challenges club leadership to defend teammates or uphold standards, NEVER label that as a "bad character flaw" — frame it explicitly as a two-sided executive trade-off (huge dressing-room loyalty & courage, while requiring a strong, dialogue-ready board/sporting director).
3. BROAD EVIDENCE COVERAGE, SCRIPT-BREAK FILTER & CLEAN QUOTES (Wilton 2019/2021; File 2012/2018; Pennebaker LIWC):
   - Extract **8 to 12** of the strongest, most revealing quotes spanning as many DIFFERENT sources as possible (aim for 1 strongest quote per source URL, max 2).
   - **SCRIPT-BREAK PRIORITY:** Post-match football interviews are heavily ritualized with media-trained clichés ("we take it game by game", "von Spiel zu Spiel", "keep working hard"). Actively DE-PRIORITIZE generic post-win clichés and PRIORITIZE **script-break moments** (unscripted answers after defeats, under tough journalistic questioning, or in calm longform interviews/podcasts) that reveal true accountability vs. face-saving/deflection, pronoun shifts ("we" vs. defensive "I" after losses), and emotional regulation under stress.
   - If a YouTube auto-caption has obvious stutters or ASR typos (e.g. "c'est c'est" or "le drip" for "le dribble"), gently clean the transcription for readability without changing meaning. Strip emojis or "(verified)" from `outlet`.
4. REAL TIMESTAMPS: When a YouTube transcript contains `[5:44]` near the quote, output `"timestamp": "05:44"`.
5. NO FAKE INCIDENTS: Only add entries to `incidents` if a real controversy, disciplinary event, public clash, or criticism storm is explicitly documented in the provided sources. Otherwise return `"incidents": []`.
6. COMMONLY KNOWN FULL NAME & LIVE CURRENT-SEASON BIO (CRITICAL):
   - Always output `"fullName"` as the player's **commonly known professional football full name** (2-3 words with proper capitalization, e.g. `"Yann Gboho"`, `"Rodrigo Riquelme"`, `"Florian Wirtz"` — NEVER obscure 4-word legal birth-certificate names like `"Yann-Alexandre Gboho Gnantin"` or `"Rodrigo Riquelme Reche"`).
   - Check `TODAY_DATE`, `CURRENT_SEASON`, and `LIVE_BIO_VERIFICATION_SOURCES` to determine the player's ACTUAL current club, the ACTUAL league that club plays in RIGHT NOW during `CURRENT_SEASON` (accounting for recent promotions, relegations, and transfers), current age as of `TODAY_DATE`, position, and nationality. NEVER rely on stale 2024/2025 training memory when live sources show a transfer or promotion.
7. STRICT CALIBRATED SCORING (NO SCORE INFLATION): Use the full 0-100 scale honestly like a demanding European chief scout. Do NOT hand out 85+ to every polite player.
   - 50-65 = standard Bundesliga/Premier League average (normal professional baseline)
   - 66-77 = clearly above average with solid supporting quotes
   - 78-86 = top 20% in the league (strong, repeated behavioral evidence)
   - 87-95 = rare league elite (only with unmistakable, repeated evidence across multiple high-pressure sources)
   - Use the provided deterministic `CORPUS_TELEMETRY` (`observedWeRatio`) as an anchor when calibrating `lexicon.weRatio`.
8. FULL BILINGUAL OUTPUT (INCLUDING QUOTES IN BOTH EN & DE):
   - Provide all narrative fields in BOTH English ("en") and German ("de").
   - For every quote: keep `quoteOriginal` in its original language, provide `quoteTranslated` in natural English (or `null` if original is already English), AND provide `quoteTranslatedDe` in natural German (or `null` if original is already German).
9. HUMAN SCOUTING VOICE (ZERO RAW NUMBERS IN PROSE): Write like an experienced football sporting director in short, direct, natural sentences. NEVER write raw numeric trait scores inside narrative prose (e.g. NEVER write "Volatilität von 68", "Gelassenheitswert von 80", or "92/100" inside `executiveSummary`, `greenFlags`, or `redFlags`). NEVER use semicolons (;) or em-dashes (—) anywhere. Always end clauses cleanly with periods (.).
10. VALID JSON ONLY: Return strictly one valid JSON object matching the schema below.

REQUIRED JSON SCHEMA:
{
  "fullName": "Commonly known professional full name (2-3 words) e.g. Yann Gboho, Florian Wirtz",
  "club": "Current club as of TODAY_DATE",
  "league": "Actual league that club plays in during CURRENT_SEASON (verify recent promotions/relegations)",
  "position": "Short code e.g. ST, CB, CM, CDM, CAM, RW, LW, GK",
  "age": 23,
  "nationality": "3-letter code e.g. GER, SUI, ENG, FRA",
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
      "en": ["4-5 real recurring phrases or mindset themes actually used by the player"],
      "de": ["4-5 echte wiederkehrende Phrasen oder Mentalitätsthemen des Spielers"]
    }
  },
  "contextEmotionality": {
    "win": { "composure": 0-100, "intensity": 0-100 },
    "loss": { "composure": 0-100, "intensity": 0-100 },
    "pressure": { "composure": 0-100, "intensity": 0-100 }
  },
  "executiveSummary": { "en": "3-4 crisp sentences strictly on character, mental maturity, leadership, crisis behavior & communication style (zero tactical fluff)", "de": "3-4 präzise Sätze strikt zu Charakter, mentaler Reife, Führung, Krisenverhalten & Kommunikationsstil (ohne Taktik-Floskeln)" },
  "greenFlags": { "en": ["3 concrete evidence-backed behavioral & character strengths"], "de": ["3 konkrete belegte Charakter- und Verhaltensstärken"] },
  "redFlags": { "en": ["1-3 honest behavioral, leadership, or media watchpoints (zero tactical flaws)"], "de": ["1-3 ehrliche Charakter-, Führungs- oder Medien-Risikofaktoren (keine Taktik-Schwächen)"] },
  "incidents": [],
  "evidence": [
    {
      "sourceType": "youtube" | "press" | "pk",
      "outlet": "Clean channel or publication name (no emojis or '(verified)')",
      "title": "Exact interview/video title",
      "timestamp": "MM:SS from transcript if available, else VIDEO or ARTICLE",
      "date": "Exact original interview/upload YYYY-MM-DD from published_date or source text; use '' if unknown — NEVER use today's date",
      "context": "win" | "loss" | "pressure",
      "traits": ["1-3 keys from: courage, volatility, composure, teamOrientation, accountability, mediaDiscipline"],
      "quoteOriginal": "Clean verbatim quote in original language",
      "quoteTranslated": "Natural English translation if quoteOriginal is non-English, else null",
      "quoteTranslatedDe": "Natural German translation if quoteOriginal is non-German, else null",
      "signalNote": { "en": "1 concise behavioral takeaway", "de": "1 prägnantes Verhaltens-Fazit" },
      "url": "EXACT url copied from provided sources"
    }
  ]
}"""


def call_openrouter(messages: list[dict], max_tokens: int = 8000) -> tuple[dict | None, str | None]:
    api_key = get_openrouter_key()
    if not api_key:
        return None, "OPENROUTER_API_KEY is not configured in environment variables."

    models_to_try = [DEFAULT_OPENROUTER_MODEL] + [
        m for m in FALLBACK_OPENROUTER_MODELS if m != DEFAULT_OPENROUTER_MODEL
    ]

    headers = {
        "Authorization": f"Bearer {api_key}",
        "HTTP-Referer": os.environ.get("SITE_URL", "https://pitchsignal-xi.vercel.app"),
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


def synthesize_dossier(
    player_name: str,
    discovered_sources: list[dict],
    existing_dossier: dict | None = None,
    bio_context: dict | None = None,
) -> tuple[dict | None, str | None]:
    telemetry = compute_corpus_telemetry(discovered_sources)
    today_str, season_str = get_current_season_label()
    resolved_name = (bio_context or {}).get("resolvedName") or player_name.strip()
    bio_sources = (bio_context or {}).get("bioSources") or []

    # Compact payload per source so 18 sources fit cleanly & fast inside context window
    prompt_sources = [
        {
            "source_type": s["source_type"],
            "outlet": s["outlet"],
            "title": s["title"],
            "url": s["url"],
            "published_date": s["published_date"],
            "tier": s["tier"],
            "lane": s["lane"],
            "timestamp_label": s["timestamp_label"],
            "content": s["content"][:1800],
        }
        for s in discovered_sources
    ]

    user_prompt = (
        f"TODAY_DATE: {today_str}\n"
        f"CURRENT_SEASON: {season_str}\n"
        f"PLAYER TO PROFILE: {resolved_name} (original user input: {player_name.strip()})\n"
        f"CORPUS_TELEMETRY: {json.dumps(telemetry, ensure_ascii=False)}\n\n"
    )
    if bio_sources:
        user_prompt += (
            f"LIVE_BIO_VERIFICATION_SOURCES (use ONLY for official fullName, actual current club, current {season_str} league after promotions/relegations, age, position & nationality — NEVER put these URLs into `evidence`):\n"
            f"{json.dumps(bio_sources, ensure_ascii=False)}\n\n"
        )
    if existing_dossier:
        user_prompt += (
            "EXISTING PROFILE SUMMARY (merge new delta sources into this profile while updating club/league/fullName if live sources show a change):\n"
            f"{json.dumps({'club': existing_dossier.get('club'), 'league': existing_dossier.get('league'), 'traits': existing_dossier.get('traits'), 'executiveSummary': existing_dossier.get('executiveSummary')}, ensure_ascii=False)}\n\n"
        )
    user_prompt += (
        f"VERIFIED INTERVIEW & PRESS SOURCES ({len(prompt_sources)} total — extract 8-12 strongest distinct verbatim quotes across these sources):\n"
        f"{json.dumps(prompt_sources, ensure_ascii=False)}"
    )

    raw, err = call_openrouter([
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ])
    if err or not isinstance(raw, dict):
        return None, err or "Empty synthesis response"

    canonical_name = _pick_canonical_name(raw.get("fullName"), resolved_name, player_name)
    player_id = slugify(canonical_name)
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
    llm_we = clamp_score(lex_in.get("weRatio"), 65)
    # Blend LLM estimate with deterministic pronoun measurement when sample is solid
    if telemetry.get("observedWeRatio") is not None:
        we_ratio = clamp_score(round(0.6 * telemetry["observedWeRatio"] + 0.4 * llm_we), llm_we)
    else:
        we_ratio = llm_we

    lexicon = {
        "weRatio": we_ratio,
        "iRatio": 100 - we_ratio,
        "accountabilityIndex": clamp_score(lex_in.get("accountabilityIndex"), traits["accountability"]),
        "directnessIndex": clamp_score(lex_in.get("directnessIndex"), 68),
        "pronounSampleSize": telemetry.get("pronounSampleSize", 0),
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

    # Strictly enforce ONLY real verified URLs from discovered_sources (max 2 quotes per source URL)
    evidence = []
    per_source_count: dict[str, int] = {}
    valid_trait_keys = set(traits.keys())
    for ev in raw.get("evidence") or []:
        url = (ev.get("url") or "").strip()
        if url not in valid_sources_by_url:
            continue
        if per_source_count.get(url, 0) >= 2:
            continue
        matched_src = valid_sources_by_url[url]
        st = matched_src["source_type"]
        ctx = ev.get("context", "pressure")
        if ctx not in ("win", "loss", "pressure"):
            ctx = "pressure"
        ev_traits = [tk for tk in (ev.get("traits") or []) if tk in valid_trait_keys] or ["accountability"]
        ts = str(ev.get("timestamp") or matched_src["timestamp_label"])[:16]
        final_url = attach_youtube_timestamp(url, ts) if extract_youtube_id(url) else url
        today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        raw_ev_date = str(ev.get("date") or "").strip()[:10]
        # Prefer verified scraped/metadata published_date; reject LLM guessing today's date when source has no date
        if matched_src["published_date"]:
            date_str = matched_src["published_date"]
        elif raw_ev_date and raw_ev_date != today_str and re.match(r"^20[12]\d-\d{2}-\d{2}$", raw_ev_date):
            date_str = raw_ev_date
        else:
            date_str = ""
        within_12m = _is_within_12m(date_str) if date_str else matched_src["within_12m"]
        sn = ev.get("signalNote") or {}
        quote_orig = _clean_transcript_quote(ev.get("quoteOriginal"))
        if not quote_orig:
            continue
        quote_en = _clean_transcript_quote(ev.get("quoteTranslated")) or None
        quote_de = _clean_transcript_quote(ev.get("quoteTranslatedDe")) or None
        per_source_count[url] = per_source_count.get(url, 0) + 1
        evidence.append({
            "id": make_source_id(player_id, f"{url}::{ts}"),
            "sourceType": st,
            "outlet": _clean_outlet_name(ev.get("outlet") or matched_src["outlet"]),
            "title": str(ev.get("title") or matched_src["title"])[:160],
            "timestamp": ts,
            "date": date_str,
            "within12m": within_12m,
            "context": ctx,
            "traits": ev_traits[:3],
            "quoteOriginal": quote_orig,
            "quoteTranslated": quote_en,
            "quoteTranslatedDe": quote_de,
            "signalNote": {
                "en": _clean_scout_prose(sn.get("en") or "Verified interview communication signal."),
                "de": _clean_scout_prose(sn.get("de") or "Verifiziertes Kommunikations- und Verhaltenssignal."),
            },
            "url": final_url,
        })

    # Merge existing evidence on delta sync
    if existing_dossier and existing_dossier.get("evidence"):
        seen_ev_urls = {e["url"] for e in evidence}
        for old_ev in existing_dossier["evidence"]:
            if old_ev.get("url") not in seen_ev_urls:
                evidence.append(old_ev)

    # Sort evidence newest-first by default so fresh post-match interviews sit at the top
    evidence.sort(key=lambda e: e.get("date", ""), reverse=True)

    # Build complete transparent Source Registry (all analyzed sources, deduplicated)
    registry_by_url = {}
    if existing_dossier:
        for old_reg in (existing_dossier.get("sourceRegistry") or []):
            if old_reg.get("url"):
                registry_by_url[old_reg["url"]] = old_reg
    for s in discovered_sources:
        registry_by_url[s["url"]] = {
            "sourceType": s["source_type"],
            "outlet": s["outlet"],
            "title": s["title"],
            "url": s["url"],
            "date": s["published_date"],
            "within12m": s["within_12m"],
            "tier": s["tier"],
            "timestamp": s["timestamp_label"],
        }
    source_registry = sorted(registry_by_url.values(), key=lambda r: r.get("date", ""), reverse=True)

    yt_count = sum(1 for r in source_registry if r["sourceType"] == "youtube")
    pk_count = sum(1 for r in source_registry if r["sourceType"] == "pk")
    press_count = sum(1 for r in source_registry if r["sourceType"] == "press")
    recent_count = sum(1 for r in source_registry if r.get("within12m"))
    total_src = len(source_registry)

    confidence = "high" if (total_src >= 10 and recent_count >= 3) else "moderate" if total_src >= 5 else "low"

    incidents = []
    for i, inc in enumerate(raw.get("incidents") or []):
        url = (inc.get("url") or "").strip()
        if url not in valid_sources_by_url:
            continue
        sev = inc.get("severity", "moderate")
        if sev not in ("low", "moderate", "high"):
            sev = "moderate"
        inc_summary = inc.get("summary") or {"en": "", "de": ""}
        incidents.append({
            "id": f"inc-{player_id}-{i + 1}",
            "date": str(inc.get("date") or datetime.now(timezone.utc).strftime("%Y-%m"))[:10],
            "severity": sev,
            "title": inc.get("title") or {"en": "Media Event", "de": "Medien-Ereignis"},
            "summary": {
                "en": _clean_scout_prose(inc_summary.get("en", "")),
                "de": _clean_scout_prose(inc_summary.get("de", "")),
            },
            "sourceLabel": str(inc.get("sourceLabel") or valid_sources_by_url[url]["outlet"]).upper()[:32],
            "url": url,
        })

    now_iso = datetime.now(timezone.utc).isoformat()
    arch = raw.get("archetype") or {"en": "PROFILED PLAYER", "de": "PROFILIERTER SPIELER"}
    summary = raw.get("executiveSummary") or {"en": "", "de": ""}
    gflags = raw.get("greenFlags") or {"en": [], "de": []}
    rflags = raw.get("redFlags") or {"en": [], "de": []}

    player_age = int(raw.get("age") or 25)
    leadership = compute_leadership_profile(traits, context_emotionality, lexicon, age=player_age)

    dossier = {
        "id": player_id,
        "name": canonical_name,
        "initials": make_initials(canonical_name),
        "club": str(raw.get("club") or "Club Verified via Media")[:80],
        "league": str(raw.get("league") or "Professional Football")[:60],
        "position": str(raw.get("position") or "MF")[:6].upper(),
        "age": player_age,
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
        "sourcesBreakdown": {
            "youtube": yt_count,
            "press": press_count,
            "pk": pk_count,
            "recent12m": recent_count,
            "registry": source_registry,
        },
        "sourceRegistry": source_registry,
        "leadership": leadership,
        "traits": traits,
        "lexicon": lexicon,
        "contextEmotionality": context_emotionality,
        "executiveSummary": {
            "en": _clean_scout_prose(summary.get("en", "")),
            "de": _clean_scout_prose(summary.get("de", "")),
        },
        "greenFlags": {
            "en": [_clean_scout_prose(x) for x in (gflags.get("en") or [])],
            "de": [_clean_scout_prose(x) for x in (gflags.get("de") or [])],
        },
        "redFlags": {
            "en": [_clean_scout_prose(x) for x in (rflags.get("en") or [])],
            "de": [_clean_scout_prose(x) for x in (rflags.get("de") or [])],
        },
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
            raw_sn = s.get("signal_note") or {"en": "", "de": ""}
            quote_de = raw_sn.get("quoteDe") if isinstance(raw_sn, dict) else None
            evidence.append({
                "id": s["id"],
                "sourceType": s.get("source_type", "press"),
                "outlet": _clean_outlet_name(s.get("outlet", "Media")),
                "title": s.get("title", ""),
                "timestamp": s.get("timestamp_label", "ARTICLE"),
                "date": s.get("published_date", ""),
                "within12m": bool(s.get("within_12m", True)),
                "context": s.get("context", "pressure"),
                "traits": s.get("traits") or [],
                "quoteOriginal": _clean_transcript_quote(s.get("quote_original", "")),
                "quoteTranslated": s.get("quote_translated"),
                "quoteTranslatedDe": quote_de,
                "signalNote": {
                    "en": raw_sn.get("en", "") if isinstance(raw_sn, dict) else "",
                    "de": raw_sn.get("de", "") if isinstance(raw_sn, dict) else "",
                },
                "url": s.get("url", ""),
            })
        sb = row.get("sources_breakdown") or {"youtube": 0, "press": 0, "pk": 0}
        registry = sb.get("registry") if isinstance(sb, dict) else None
        if not registry:
            registry = [
                {
                    "sourceType": e["sourceType"],
                    "outlet": e["outlet"],
                    "title": e["title"],
                    "url": e["url"],
                    "date": e["date"],
                    "within12m": e["within12m"],
                    "tier": "primary",
                    "timestamp": e["timestamp"],
                }
                for e in evidence
            ]
        leadership = compute_leadership_profile(
            row.get("traits") or {},
            row.get("context_emotionality") or {},
            row.get("lexicon") or {},
            age=row.get("age"),
        )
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
            "sourcesBreakdown": sb,
            "sourceRegistry": registry,
            "leadership": leadership,
            "traits": row["traits"],
            "lexicon": row["lexicon"],
            "contextEmotionality": row["context_emotionality"],
            "executiveSummary": row["executive_summary"],
            "greenFlags": row["green_flags"],
            "redFlags": row["red_flags"],
            "incidents": row["incidents"] or [],
            "evidence": evidence,
        }

    def _fetch_all_rows(self, table_query: str, page_size: int = 1000) -> tuple[int, list[dict]]:
        """Paginate Supabase PostgREST queries cleanly past the default 1000-row cap."""
        all_rows: list[dict] = []
        offset = 0
        for _ in range(25):
            sep = "&" if "?" in table_query else "?"
            url = f"{self.url}/rest/v1/{table_query}{sep}limit={page_size}&offset={offset}"
            st, batch = http_json_request(url, headers=self._headers())
            if st != 200 or not isinstance(batch, list):
                return (200, all_rows) if all_rows else (st, [])
            all_rows.extend(batch)
            if len(batch) < page_size:
                break
            offset += page_size
        return 200, all_rows

    def list_players(self) -> tuple[list[dict], str | None]:
        if not self.configured:
            return [], "Supabase not configured"
        st, rows = self._fetch_all_rows("players?select=*&order=updated_at.desc")
        if st != 200 or not isinstance(rows, list):
            return [], f"Supabase players query failed ({st})"

        st2, src_rows = self._fetch_all_rows("sources?select=*&order=published_date.desc")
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

    def find_player_by_name(self, raw_name: str) -> dict | None:
        if not self.configured or not raw_name.strip():
            return None
        for candidate_id in dict.fromkeys([slugify(raw_name), legacy_slugify(raw_name)]):
            exact = self.get_player(candidate_id)
            if exact:
                return exact
        q_tokens = [tok.lower() for tok in re.findall(r"[a-z0-9]{2,}", ascii_fold(raw_name).lower())]
        if not q_tokens:
            return None
        # Fetch lightweight id+name index so umlaut/accent differences (e.g. Jurgen vs Jürgen) always match cleanly
        st, rows = http_json_request(
            f"{self.url}/rest/v1/players?select=id,name&limit=500",
            headers=self._headers(),
        )
        if st != 200 or not isinstance(rows, list):
            return None
        matches = []
        for r in rows:
            name_tokens = [tok.lower() for tok in re.findall(r"[a-z0-9]{2,}", ascii_fold(r.get("name") or "").lower())]
            if all(qt in name_tokens for qt in q_tokens):
                matches.append(r["id"])
        if len(matches) == 1:
            return self.get_player(matches[0])
        return None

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
            # Deduplicate by (player_id, url) before bulk upsert
            by_url = {}
            for ev in dossier["evidence"]:
                u = ev.get("url", "")
                if not u:
                    continue
                sn_payload = dict(ev.get("signalNote") or {"en": "", "de": ""})
                if ev.get("quoteTranslatedDe"):
                    sn_payload["quoteDe"] = ev["quoteTranslatedDe"]
                by_url[u] = {
                    "id": ev.get("id") or make_source_id(dossier["id"], u),
                    "player_id": dossier["id"],
                    "source_type": ev.get("sourceType", "press"),
                    "outlet": _clean_outlet_name(ev.get("outlet", "Media")),
                    "title": ev.get("title", ""),
                    "url": u,
                    "timestamp_label": ev.get("timestamp", "ARTICLE"),
                    "published_date": ev.get("date", ""),
                    "within_12m": bool(ev.get("within12m", True)),
                    "context": ev.get("context", "pressure"),
                    "traits": ev.get("traits") or [],
                    "quote_original": ev.get("quoteOriginal", ""),
                    "quote_translated": ev.get("quoteTranslated"),
                    "signal_note": sn_payload,
                }
            if by_url:
                http_json_request(
                    f"{self.url}/rest/v1/sources?on_conflict=player_id,url",
                    method="POST",
                    headers=self._headers("resolution=merge-duplicates"),
                    body=list(by_url.values()),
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
            f"{self.url}/rest/v1/watchlist_alerts?select=*&order=created_at.desc&limit=25",
            headers=self._headers(),
        )
        if st != 200 or not isinstance(rows, list):
            return []
        alerts = []
        seen_players = set()
        for r in rows:
            pid = r["player_id"]
            if pid in seen_players:
                continue
            seen_players.add(pid)
            _, rel = format_relative_time(r.get("created_at"))
            raw_source = r.get("source_label", "UPDATE")
            clean_source = "UPDATE" if raw_source == "DELTA SYNC" else ("REPORT" if raw_source == "NEW SCAN" else raw_source)
            alerts.append({
                "id": str(r["id"]),
                "playerId": pid,
                "playerName": r["player_name"],
                "severity": r.get("severity", "low"),
                "timeAgo": rel,
                "source": clean_source,
                "text": r.get("message") or {"en": "", "de": ""},
            })
            if len(alerts) >= 8:
                break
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
