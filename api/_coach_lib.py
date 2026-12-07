import concurrent.futures
import json
import re
import urllib.parse
from datetime import datetime, timezone

from _lib import (
    EXCLUDED_PRESS_DOMAINS,
    _clean_outlet_name,
    _clean_scout_prose,
    _clean_transcript_quote,
    _extract_date_from_text_or_url,
    _extract_posted_date,
    _extract_yt_channel,
    _has_interview_signal,
    _is_near_duplicate_title,
    _is_noise_item,
    _is_within_12m,
    _pick_canonical_name,
    _source_quality_rank,
    _title_tokens,
    ascii_fold,
    attach_youtube_timestamp,
    call_openrouter,
    clamp_score,
    extract_first_timestamp,
    extract_youtube_id,
    fetch_live_entity_bio,
    fetch_page_publish_date,
    fetch_youtube_transcript,
    format_relative_time,
    get_current_season_label,
    get_supabase_key,
    get_supabase_url,
    get_youtube_api_key,
    http_json_request,
    legacy_slugify,
    make_initials,
    make_source_id,
    slugify,
    tavily_search,
    youtube_data_api_search,
)

COACH_DIMENSION_KEYS = (
    "playerProtection",
    "directness",
    "tacticalStructure",
    "emotionalIntensity",
    "crisisComposure",
    "developmentFocus",
)


def discover_coach_sources(
    coach_name: str,
    days: int | None = None,
    exclude_urls: set[str] | None = None,
    batch_mode: bool = False,
) -> list[dict]:
    """5-lane parallel discovery (full advanced depth for maximum quote quality)."""
    exclude = {u.strip().lower() for u in (exclude_urls or set()) if u}
    last_name = coach_name.strip().split()[-1].lower()
    recent_days = days if days else 365
    depth = "advanced"

    lane_specs = [
        (
            "yt_recent",
            lambda: tavily_search(
                f'"{coach_name}" Pressekonferenz OR "press conference" OR "post match" OR Sky OR DAZN',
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
                f'"{coach_name}" interview OR Führung OR Taktik OR leadership OR "man management" OR Podcast',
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
                f'"{coach_name}" Pressekonferenz OR "press conference" OR "post match" OR "nach dem spiel" OR "erklärte"',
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
                f'"{coach_name}" "im Interview" OR interview OR Philosophie OR leadership OR "man management" OR kicker OR "The Athletic"',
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
                f'"{coach_name}" Kritik OR Niederlage OR Frust OR "after defeat" OR "criticises" OR "defends" OR Kabine',
                max_results=6,
                exclude_domains=EXCLUDED_PRESS_DOMAINS,
                include_raw_content=False,
                days=days,
                search_depth=depth,
            ),
        ),
    ]

    if get_youtube_api_key():
        lane_specs.append(("yt_api", lambda: youtube_data_api_search(coach_name, days=days)))

    lane_results: list[tuple[str, dict]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=len(lane_specs)) as ex:
        fut_map = {ex.submit(fn): lane_name for lane_name, fn in lane_specs}
        for fut in concurrent.futures.as_completed(fut_map):
            lane_name = fut_map[fut]
            try:
                for it in fut.result() or []:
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
            is_pk = any(k in title.lower() for k in ["pressekonferenz", "press conference", " pk", "pk ", "presser"])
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

    return [
        {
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
        }
        for s in all_selected
    ]


COACH_SYSTEM_PROMPT = """You are PitchSignal, a senior football recruitment & leadership analyst profiling head coaches for sporting directors and squad planners.
Your job is to evaluate HOW this head coach manages players, handles media pressure, communicates expectations, and shapes dressing-room culture based strictly on verifiable press conferences and interviews.

STRICT INTEGRITY RULES:
1. ZERO FABRICATION: Every quote in `evidence`, every event in `incidents`, and every `url` MUST come from the provided `VERIFIED PRESS CONFERENCES & INTERVIEWS` (do NOT put bio/Wikipedia/Transfermarkt links into `evidence`). NEVER invent URLs or quotes.
2. LEADERSHIP & PSYCHOLOGY FOCUS (ZERO TACTICAL FLUFF): Focus `executiveSummary`, `idealPlayerProfile`, and `frictionTriggers` strictly on man-management, communication, accountability, emotional control, player protection, and dressing-room culture — NOT on formations or tactical schematics.
3. BROAD EVIDENCE & CLEAN QUOTES: Extract 8-12 strongest distinct quotes spanning as many different press conferences and interviews as possible (prefer 1 per source URL, max 2). Gently smooth obvious YouTube auto-caption stutters without altering meaning. Strip emojis or "(verified)" from `outlet`.
4. REAL DATES & TIMESTAMPS: Extract exact `[MM:SS]` timestamps when visible in transcripts. Use exact `published_date` from the source or `""` if unknown. NEVER guess today's date.
5. NO FAKE INCIDENTS: Return `"incidents": []` unless an actual documented public clash, player-criticism storm, or media controversy appears in the provided sources.
6. COMMONLY KNOWN FULL NAME & LIVE CURRENT-SEASON CLUB/LEAGUE (CRITICAL):
   - Always output `"fullName"` as the head coach's commonly known professional full name (2-3 words, e.g. `"Frank Lampard"`, `"Adi Hütter"`, `"Jürgen Klopp"`).
   - Check `TODAY_DATE`, `CURRENT_SEASON`, and `LIVE_BIO_VERIFICATION_SOURCES` to verify whether the coach is STILL employed at a club RIGHT NOW on `TODAY_DATE`. If the coach was sacked, resigned, or left their previous club and has no new club yet, you MUST output `"club": "Free Agent"` and `"league": "Unattached"` — NEVER list a former club they already left! If they are active at a club, verify BOTH the actual current club AND its actual `CURRENT_SEASON` league (accounting for promotions/relegations).
7. HUMAN SCOUTING VOICE (ZERO RAW NUMBERS IN PROSE & ZERO TACTICAL JARGON): Write short, direct, natural sentences strictly about leadership, man-management, communication, accountability, and dressing-room psychology (NEVER write tactical phrases like "Rückwärtsbewegung", "pressing shape", or "build-up"). NEVER write raw numeric trait scores (like "94/100" or "Spielerschutz von 48") inside prose. NEVER use semicolons (;) or em-dashes (—) anywhere. Always use periods (.).
8. FULL BILINGUAL OUTPUT & SCRIPT-BREAK QUOTES: Provide all narrative fields in BOTH English ("en") and German ("de"). Keep `quoteOriginal` in its original language (cleaned of obvious YouTube auto-caption gibberish/stutters), provide `quoteTranslated` in natural English (or `null` if already English), AND ALWAYS provide `quoteTranslatedDe` in natural German whenever `quoteOriginal` is NOT German (so German users never read untranslated English quotes). Prefer distinct sources (max 2 quotes per YouTube video or article, never repeat the same clip 3-4 times) and prioritize unscripted defeat/pressure moments over routine win clichés.
9. VALID JSON ONLY: Return strictly one valid JSON object matching this exact schema:

{
  "fullName": "Commonly known professional full name (2-3 words) e.g. Frank Lampard",
  "club": "Current club as of TODAY_DATE",
  "league": "Actual league that club plays in during CURRENT_SEASON (verify recent promotions/relegations)",
  "age": 45,
  "nationality": "3-letter code e.g. GER, NED, BEL, ESP, ENG",
  "archetype": { "en": "2-3 WORD UPPERCASE COACHING ARCHETYPE", "de": "2-3 WORT GROSSBUCHSTABEN TRAINER-ARCHETYP" },
  "riskLevel": "low" | "moderate" | "high",
  "dimensions": {
    "playerProtection": 0-100,
    "directness": 0-100,
    "tacticalStructure": 0-100,
    "emotionalIntensity": 0-100,
    "crisisComposure": 0-100,
    "developmentFocus": 0-100
  },
  "contextBehavior": {
    "win": { "composure": 0-100, "intensity": 0-100 },
    "loss": { "composure": 0-100, "intensity": 0-100 },
    "pressure": { "composure": 0-100, "intensity": 0-100 }
  },
  "communicationMarkers": {
    "en": ["4-5 real recurring leadership themes or phrases"],
    "de": ["4-5 echte wiederkehrende Führungs- oder Kommunikationsbegriffe"]
  },
  "executiveSummary": {
    "en": "3-4 crisp sentences strictly on leadership style, man-management, and dressing-room impact. No semicolons.",
    "de": "3-4 klare Sätze strikt zu Führungsstil, Umgang mit Spielern und Kabinen-Wirkung. Keine Semikolons."
  },
  "idealPlayerProfile": {
    "en": ["3 concrete player personality types that thrive under this coach"],
    "de": ["3 konkrete Spielertypen, die unter diesem Trainer aufblühen"]
  },
  "frictionTriggers": {
    "en": ["2-3 concrete player traits or behaviors that cause conflict with this coach"],
    "de": ["2-3 konkrete Spielereigenschaften oder Muster, die zu Reibung führen"]
  },
  "incidents": [
    {
      "date": "YYYY-MM",
      "severity": "low" | "moderate" | "high",
      "title": { "en": "...", "de": "..." },
      "summary": { "en": "...", "de": "..." },
      "sourceLabel": "OUTLET NAME",
      "url": "EXACT url from provided sources"
    }
  ],
  "evidence": [
    {
      "sourceType": "youtube" | "press" | "pk",
      "outlet": "Clean outlet or channel name (no emojis or '(verified)')",
      "title": "Exact title",
      "timestamp": "MM:SS if from transcript else VIDEO or ARTICLE",
      "date": "Exact YYYY-MM-DD or '' if unknown",
      "context": "win" | "loss" | "pressure",
      "dimensions": ["1-3 keys from: playerProtection, directness, tacticalStructure, emotionalIntensity, crisisComposure, developmentFocus"],
      "quoteOriginal": "Clean verbatim quote spoken by the coach",
      "quoteTranslated": "Natural English translation if quoteOriginal is non-English, else null",
      "quoteTranslatedDe": "Natural German translation if quoteOriginal is non-German, else null",
      "signalNote": { "en": "1 crisp leadership takeaway", "de": "1 klares Führungs-Fazit" },
      "url": "EXACT url from provided sources"
    }
  ]
}"""


def synthesize_coach_dossier(
    coach_name: str,
    discovered_sources: list[dict],
    bio_context: dict | None = None,
) -> tuple[dict | None, str | None]:
    today_str, season_str = get_current_season_label()
    resolved_name = (bio_context or {}).get("resolvedName") or coach_name.strip()
    bio_sources = (bio_context or {}).get("bioSources") or []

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
        f"HEAD COACH TO PROFILE: {resolved_name} (original user input: {coach_name.strip()})\n\n"
    )
    if bio_sources:
        user_prompt += (
            f"LIVE_BIO_VERIFICATION_SOURCES (use ONLY for official fullName, actual current club, current {season_str} league after promotions/relegations, age & nationality — NEVER put these URLs into `evidence`):\n"
            f"{json.dumps(bio_sources, ensure_ascii=False)}\n\n"
        )
    user_prompt += (
        f"VERIFIED PRESS CONFERENCES & INTERVIEWS ({len(prompt_sources)} total — extract 8-12 strongest distinct verbatim quotes):\n"
        f"{json.dumps(prompt_sources, ensure_ascii=False)}"
    )

    raw, err = call_openrouter([
        {"role": "system", "content": COACH_SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ])
    if err or not isinstance(raw, dict):
        return None, err or "Empty coach synthesis response"

    canonical_name = _pick_canonical_name(raw.get("fullName"), resolved_name, coach_name)
    coach_id = slugify(canonical_name)
    valid_by_url = {s["url"]: s for s in discovered_sources}

    dims_in = raw.get("dimensions") or {}
    dimensions = {
        "playerProtection": clamp_score(dims_in.get("playerProtection"), 72),
        "directness": clamp_score(dims_in.get("directness"), 70),
        "tacticalStructure": clamp_score(dims_in.get("tacticalStructure"), 76),
        "emotionalIntensity": clamp_score(dims_in.get("emotionalIntensity"), 55),
        "crisisComposure": clamp_score(dims_in.get("crisisComposure"), 74),
        "developmentFocus": clamp_score(dims_in.get("developmentFocus"), 72),
    }

    risk_level = raw.get("riskLevel", "low")
    if risk_level not in ("low", "moderate", "high"):
        risk_level = "high" if dimensions["crisisComposure"] < 48 else "moderate" if dimensions["emotionalIntensity"] > 74 else "low"

    archetype_color = "#f43f5e" if risk_level == "high" else "#f59e0b" if risk_level == "moderate" else "#38bdf8"

    ctx_in = raw.get("contextBehavior") or {}

    def norm_ctx(k, def_c, def_i):
        c = ctx_in.get(k) or {}
        return {
            "composure": clamp_score(c.get("composure"), def_c),
            "intensity": clamp_score(c.get("intensity"), def_i),
        }

    context_behavior = {
        "win": norm_ctx("win", min(95, dimensions["crisisComposure"] + 12), 50),
        "loss": norm_ctx("loss", dimensions["crisisComposure"], min(95, dimensions["emotionalIntensity"] + 12)),
        "pressure": norm_ctx("pressure", max(30, dimensions["crisisComposure"] - 4), min(92, dimensions["emotionalIntensity"] + 8)),
    }

    today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    valid_dim_keys = set(COACH_DIMENSION_KEYS)
    evidence = []
    per_source_count: dict[str, int] = {}
    for ev in raw.get("evidence") or []:
        url = (ev.get("url") or "").strip()
        if url not in valid_by_url:
            continue
        yt_id = extract_youtube_id(url)
        source_key = f"yt:{yt_id}" if yt_id else re.sub(r"[?&]t=\d+s?", "", url)
        if per_source_count.get(source_key, 0) >= 2:
            continue
        matched = valid_by_url[url]
        ctx = ev.get("context", "pressure")
        if ctx not in ("win", "loss", "pressure"):
            ctx = "pressure"
        ev_dims = [dk for dk in (ev.get("dimensions") or []) if dk in valid_dim_keys] or ["directness"]
        ts = str(ev.get("timestamp") or matched["timestamp_label"])[:16]
        final_url = attach_youtube_timestamp(url, ts) if extract_youtube_id(url) else url
        raw_ev_date = str(ev.get("date") or "").strip()[:10]
        if matched["published_date"]:
            date_str = matched["published_date"]
        elif raw_ev_date and raw_ev_date != today_str and re.match(r"^20[12]\d-\d{2}-\d{2}$", raw_ev_date):
            date_str = raw_ev_date
        else:
            date_str = ""
        within_12m = _is_within_12m(date_str) if date_str else matched["within_12m"]
        quote_orig = _clean_transcript_quote(ev.get("quoteOriginal"))
        if not quote_orig:
            continue
        quote_en = _clean_transcript_quote(ev.get("quoteTranslated")) or None
        quote_de = _clean_transcript_quote(ev.get("quoteTranslatedDe")) or None
        per_source_count[source_key] = per_source_count.get(source_key, 0) + 1
        sn = ev.get("signalNote") or {}
        evidence.append({
            "id": make_source_id(coach_id, f"{url}::{ts}"),
            "sourceType": matched["source_type"],
            "outlet": _clean_outlet_name(ev.get("outlet") or matched["outlet"]),
            "title": str(ev.get("title") or matched["title"])[:160],
            "timestamp": ts,
            "date": date_str,
            "within12m": within_12m,
            "context": ctx,
            "dimensions": ev_dims[:3],
            "quoteOriginal": quote_orig,
            "quoteTranslated": quote_en,
            "quoteTranslatedDe": quote_de,
            "signalNote": {
                "en": _clean_scout_prose(sn.get("en") or "Verified coaching communication signal."),
                "de": _clean_scout_prose(sn.get("de") or "Verifiziertes Führungs- und Kommunikationssignal."),
            },
            "url": final_url,
        })

    evidence.sort(key=lambda e: e.get("date", ""), reverse=True)

    source_registry = sorted(
        [
            {
                "sourceType": s["source_type"],
                "outlet": s["outlet"],
                "title": s["title"],
                "url": s["url"],
                "date": s["published_date"],
                "within12m": s["within_12m"],
                "tier": s["tier"],
                "timestamp": s["timestamp_label"],
            }
            for s in discovered_sources
        ],
        key=lambda r: r.get("date", ""),
        reverse=True,
    )

    yt_count = sum(1 for r in source_registry if r["sourceType"] == "youtube")
    pk_count = sum(1 for r in source_registry if r["sourceType"] == "pk")
    press_count = sum(1 for r in source_registry if r["sourceType"] == "press")
    recent_count = sum(1 for r in source_registry if r.get("within12m"))
    total_src = len(source_registry)
    confidence = "high" if (total_src >= 10 and recent_count >= 3) else "moderate" if total_src >= 5 else "low"

    incidents = []
    for i, inc in enumerate(raw.get("incidents") or []):
        url = (inc.get("url") or "").strip()
        if url not in valid_by_url:
            continue
        sev = inc.get("severity", "moderate")
        if sev not in ("low", "moderate", "high"):
            sev = "moderate"
        inc_sum = inc.get("summary") or {"en": "", "de": ""}
        incidents.append({
            "id": f"cinc-{coach_id}-{i + 1}",
            "date": str(inc.get("date") or "")[:10],
            "severity": sev,
            "title": inc.get("title") or {"en": "Media Event", "de": "Medien-Ereignis"},
            "summary": {
                "en": _clean_scout_prose(inc_sum.get("en", "")),
                "de": _clean_scout_prose(inc_sum.get("de", "")),
            },
            "sourceLabel": str(inc.get("sourceLabel") or valid_by_url[url]["outlet"]).upper()[:32],
            "url": url,
        })

    now_iso = datetime.now(timezone.utc).isoformat()
    arch = raw.get("archetype") or {"en": "STRUCTURED MANAGER", "de": "STRUKTUR-TRAINER"}
    summary = raw.get("executiveSummary") or {"en": "", "de": ""}
    ideal = raw.get("idealPlayerProfile") or {"en": [], "de": []}
    friction = raw.get("frictionTriggers") or {"en": [], "de": []}
    markers = raw.get("communicationMarkers") or {"en": [], "de": []}

    return {
        "id": coach_id,
        "name": canonical_name,
        "initials": make_initials(canonical_name),
        "club": str(raw.get("club") or "Club Verified via Media")[:80],
        "league": str(raw.get("league") or "Professional Football")[:60],
        "age": int(raw.get("age") or 42),
        "nationality": str(raw.get("nationality") or "INT")[:4].upper(),
        "archetype": {"en": str(arch.get("en", "STRUCTURED MANAGER")), "de": str(arch.get("de", "STRUKTUR-TRAINER"))},
        "archetypeColor": archetype_color,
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
        "dimensions": dimensions,
        "contextBehavior": context_behavior,
        "communicationMarkers": {
            "en": list(markers.get("en") or []),
            "de": list(markers.get("de") or []),
        },
        "executiveSummary": {
            "en": _clean_scout_prose(summary.get("en", "")),
            "de": _clean_scout_prose(summary.get("de", "")),
        },
        "idealPlayerProfile": {
            "en": [_clean_scout_prose(x) for x in (ideal.get("en") or [])],
            "de": [_clean_scout_prose(x) for x in (ideal.get("de") or [])],
        },
        "frictionTriggers": {
            "en": [_clean_scout_prose(x) for x in (friction.get("en") or [])],
            "de": [_clean_scout_prose(x) for x in (friction.get("de") or [])],
        },
        "incidents": incidents,
        "evidence": evidence,
    }, None


class CoachStore:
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

    def _row_to_coach(self, row: dict, sources: list[dict]) -> dict:
        freshness, rel_label = format_relative_time(row.get("last_checked_at"))
        evidence = []
        for s in sources:
            raw_sn = s.get("signal_note") or {"en": "", "de": ""}
            quote_de = raw_sn.get("quoteDe") if isinstance(raw_sn, dict) else None
            evidence.append({
                "id": s["id"],
                "sourceType": s.get("source_type", "pk"),
                "outlet": _clean_outlet_name(s.get("outlet", "Media")),
                "title": s.get("title", ""),
                "timestamp": s.get("timestamp_label", "ARTICLE"),
                "date": s.get("published_date", ""),
                "within12m": bool(s.get("within_12m", True)),
                "context": s.get("context", "pressure"),
                "dimensions": s.get("dimensions") or [],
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
        registry = sb.get("registry") if isinstance(sb, dict) else []
        return {
            "id": row["id"],
            "name": row["name"],
            "initials": row["initials"],
            "club": row["club"],
            "league": row["league"],
            "age": row["age"],
            "nationality": row["nationality"],
            "archetype": row["archetype"],
            "archetypeColor": row["archetype_color"],
            "riskLevel": row["risk_level"],
            "confidence": row["confidence"],
            "freshness": freshness,
            "lastSyncedLabel": rel_label,
            "lastCheckedAt": row.get("last_checked_at"),
            "sourcesBreakdown": sb,
            "sourceRegistry": registry or [],
            "dimensions": row["dimensions"],
            "contextBehavior": row["context_behavior"],
            "communicationMarkers": row["communication_markers"] or {"en": [], "de": []},
            "executiveSummary": row["executive_summary"],
            "idealPlayerProfile": row["ideal_player_profile"] or {"en": [], "de": []},
            "frictionTriggers": row["friction_triggers"] or {"en": [], "de": []},
            "incidents": row["incidents"] or [],
            "evidence": evidence,
        }

    def _fetch_all_rows(self, table_query: str, page_size: int = 1000) -> tuple[int, list[dict]]:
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

    def list_coaches(self) -> tuple[list[dict], str | None]:
        if not self.configured:
            return [], "Supabase not configured"
        st, rows = self._fetch_all_rows("coaches?select=*&order=updated_at.desc")
        if st != 200 or not isinstance(rows, list):
            return [], f"coaches_table_missing_or_error ({st})"

        st2, src_rows = self._fetch_all_rows("coach_sources?select=*&order=published_date.desc")
        by_coach: dict[str, list[dict]] = {}
        if st2 == 200 and isinstance(src_rows, list):
            for s in src_rows:
                by_coach.setdefault(s["coach_id"], []).append(s)

        return [self._row_to_coach(r, by_coach.get(r["id"], [])) for r in rows], None

    def get_coach(self, coach_id: str) -> dict | None:
        if not self.configured:
            return None
        enc = urllib.parse.quote(coach_id, safe="")
        st, rows = http_json_request(
            f"{self.url}/rest/v1/coaches?id=eq.{enc}&select=*&limit=1",
            headers=self._headers(),
        )
        if st != 200 or not isinstance(rows, list) or not rows:
            return None
        st2, src_rows = http_json_request(
            f"{self.url}/rest/v1/coach_sources?coach_id=eq.{enc}&select=*&order=published_date.desc",
            headers=self._headers(),
        )
        return self._row_to_coach(rows[0], src_rows if st2 == 200 and isinstance(src_rows, list) else [])

    def find_coach_by_name(self, raw_name: str) -> dict | None:
        if not self.configured or not raw_name.strip():
            return None
        for candidate_id in dict.fromkeys([slugify(raw_name), legacy_slugify(raw_name)]):
            exact = self.get_coach(candidate_id)
            if exact:
                return exact
        q_tokens = [tok.lower() for tok in re.findall(r"[a-z0-9]{2,}", ascii_fold(raw_name).lower())]
        if not q_tokens:
            return None
        st, rows = http_json_request(
            f"{self.url}/rest/v1/coaches?select=id,name&limit=500",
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
            return self.get_coach(matches[0])
        return None

    def upsert_coach(self, coach: dict) -> str | None:
        if not self.configured:
            return None
        now_iso = datetime.now(timezone.utc).isoformat()
        row = {
            "id": coach["id"],
            "name": coach["name"],
            "initials": coach["initials"],
            "club": coach["club"],
            "league": coach["league"],
            "age": coach["age"],
            "nationality": coach["nationality"],
            "archetype": coach["archetype"],
            "archetype_color": coach["archetypeColor"],
            "risk_level": coach["riskLevel"],
            "confidence": coach["confidence"],
            "sources_breakdown": coach["sourcesBreakdown"],
            "dimensions": coach["dimensions"],
            "context_behavior": coach["contextBehavior"],
            "communication_markers": coach["communicationMarkers"],
            "executive_summary": coach["executiveSummary"],
            "ideal_player_profile": coach["idealPlayerProfile"],
            "friction_triggers": coach["frictionTriggers"],
            "incidents": coach["incidents"],
            "last_checked_at": now_iso,
            "updated_at": now_iso,
        }
        st, data = http_json_request(
            f"{self.url}/rest/v1/coaches?on_conflict=id",
            method="POST",
            headers=self._headers("resolution=merge-duplicates"),
            body=row,
        )
        if st not in (200, 201, 204):
            return f"Supabase coaches upsert failed ({st}): {str(data)[:180]}"

        if coach.get("evidence"):
            by_url = {}
            for ev in coach["evidence"]:
                u = ev.get("url", "")
                if not u:
                    continue
                sn_payload = dict(ev.get("signalNote") or {"en": "", "de": ""})
                if ev.get("quoteTranslatedDe"):
                    sn_payload["quoteDe"] = ev["quoteTranslatedDe"]
                by_url[u] = {
                    "id": ev.get("id") or make_source_id(coach["id"], u),
                    "coach_id": coach["id"],
                    "source_type": ev.get("sourceType", "pk"),
                    "outlet": _clean_outlet_name(ev.get("outlet", "Media")),
                    "title": ev.get("title", ""),
                    "url": u,
                    "timestamp_label": ev.get("timestamp", "ARTICLE"),
                    "published_date": ev.get("date", ""),
                    "within_12m": bool(ev.get("within12m", True)),
                    "context": ev.get("context", "pressure"),
                    "dimensions": ev.get("dimensions") or [],
                    "quote_original": ev.get("quoteOriginal", ""),
                    "quote_translated": ev.get("quoteTranslated"),
                    "signal_note": sn_payload,
                }
            if by_url:
                http_json_request(
                    f"{self.url}/rest/v1/coach_sources?on_conflict=coach_id,url",
                    method="POST",
                    headers=self._headers("resolution=merge-duplicates"),
                    body=list(by_url.values()),
                )
        return None

    def delete_coach(self, coach_id: str) -> bool:
        if not self.configured:
            return False
        enc = urllib.parse.quote(coach_id, safe="")
        st, _ = http_json_request(
            f"{self.url}/rest/v1/coaches?id=eq.{enc}",
            method="DELETE",
            headers=self._headers(),
        )
        return st in (200, 204)
