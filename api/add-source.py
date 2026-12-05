import os
import sys
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(__file__))
from _lib import (
    SupabaseStore,
    call_openrouter,
    extract_youtube_id,
    fetch_youtube_transcript,
    make_source_id,
    read_json_body,
    send_json,
)


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = read_json_body(self)
        player_id = str(body.get("playerId") or "").strip()
        player_name = str(body.get("playerName") or "Player").strip()
        source_type = str(body.get("sourceType") or "youtube").strip()
        title = str(body.get("title") or "Custom Interview").strip()
        url = str(body.get("url") or "").strip()
        context = str(body.get("context") or "loss").strip()
        user_quote = str(body.get("quote") or "").strip()

        if not player_id or not url:
            send_json(self, 400, {"error": "playerId and url are required"})
            return

        yt_id = extract_youtube_id(url)
        transcript_text = ""
        timestamp_label = "ARTICLE" if source_type != "youtube" else "VIDEO"

        if yt_id:
            source_type = "youtube"
            transcript_text, first_ts = fetch_youtube_transcript(yt_id, max_chars=2600)
            if transcript_text:
                timestamp_label = first_ts

        quote_original = user_quote
        quote_translated = None
        traits = ["accountability", "composure"]
        signal_note = {
            "en": "Added manually by scouting staff and indexed into Evidence Locker.",
            "de": "Manuell vom Scouting-Team ergänzt und im Beleg-Archiv indexiert.",
        }

        # If OpenRouter is configured and we have transcript or user quote, extract structured signal!
        if os.environ.get("OPENROUTER_API_KEY", "").strip() and (transcript_text or user_quote):
            prompt = (
                f"Player: {player_name}\nSource title: {title}\nMatch context: {context}\n"
                f"User note/quote: {user_quote}\n"
                f"Transcript excerpt:\n{transcript_text or '(none)'}\n\n"
                "Return strict JSON with keys: "
                '{"timestamp":"MM:SS or ARTICLE","traits":["1-3 from courage,volatility,composure,teamOrientation,accountability,mediaDiscipline"],'
                '"quoteOriginal":"best verbatim quote","quoteTranslated":"English translation or null",'
                '"signalNote":{"en":"1 sentence scouting takeaway","de":"1 Satz Scouting-Fazit"}}'
            )
            parsed, err = call_openrouter(
                [
                    {"role": "system", "content": "You are a football behavioral analyst. Return strictly valid JSON only."},
                    {"role": "user", "content": prompt},
                ],
                max_tokens=1800,
            )
            if not err and isinstance(parsed, dict):
                if parsed.get("timestamp"):
                    timestamp_label = str(parsed["timestamp"])[:16]
                if parsed.get("quoteOriginal"):
                    quote_original = str(parsed["quoteOriginal"])
                quote_translated = parsed.get("quoteTranslated")
                valid = {"courage", "volatility", "composure", "teamOrientation", "accountability", "mediaDiscipline"}
                parsed_traits = [tk for tk in (parsed.get("traits") or []) if tk in valid]
                if parsed_traits:
                    traits = parsed_traits[:3]
                if isinstance(parsed.get("signalNote"), dict):
                    signal_note = {
                        "en": str(parsed["signalNote"].get("en") or signal_note["en"]),
                        "de": str(parsed["signalNote"].get("de") or signal_note["de"]),
                    }

        if not quote_original:
            quote_original = (
                "Custom source indexed (captions unavailable for automatic extraction — click Open Source to review directly)."
            )

        evidence = {
            "id": make_source_id(player_id, url),
            "sourceType": source_type if source_type in ("youtube", "press", "pk") else "press",
            "outlet": "YouTube (Custom)" if yt_id else "Scout Custom Source",
            "title": title[:140],
            "timestamp": timestamp_label,
            "date": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            "within12m": True,
            "context": context if context in ("win", "loss", "pressure") else "pressure",
            "traits": traits,
            "quoteOriginal": quote_original,
            "quoteTranslated": quote_translated,
            "signalNote": signal_note,
            "url": url,
        }

        store = SupabaseStore()
        persisted = False
        if store.configured:
            store.add_source(player_id, evidence)
            persisted = True

        send_json(
            self,
            200,
            {
                "ok": True,
                "persisted": persisted,
                "transcriptExtracted": bool(transcript_text),
                "evidence": evidence,
            },
        )
