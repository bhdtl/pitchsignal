import json
import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(__file__))
from _coach_lib import CoachStore
from _lib import (
    SupabaseStore,
    _clean_scout_prose,
    call_openrouter,
    clamp_score,
    get_openrouter_key,
    read_json_body,
    send_json,
)


def compute_chemistry_scores(candidate: dict, coach: dict | None, squad: list[dict], media_pressure: str, target_role: str) -> dict:
    """Deterministic, reproducible Chemistry Engine scoring (0-100) across Coach, Squad, and Club Environment."""
    t = candidate.get("traits") or {}
    courage = clamp_score(t.get("courage"), 65)
    vol = clamp_score(t.get("volatility"), 40)
    comp = clamp_score(t.get("composure"), 70)
    team = clamp_score(t.get("teamOrientation"), 70)
    acc = clamp_score(t.get("accountability"), 70)
    media = clamp_score(t.get("mediaDiscipline"), 70)
    age = int(candidate.get("age") or 24)
    loss_comp = clamp_score(((candidate.get("contextEmotionality") or {}).get("loss") or {}).get("composure"), comp)

    lead_score = clamp_score((candidate.get("leadership") or {}).get("score"), round(acc * 0.28 + courage * 0.24 + team * 0.22 + comp * 0.16 + media * 0.10))

    # 1. Coach Compatibility (0-100)
    if coach and coach.get("dimensions"):
        d = coach["dimensions"]
        c_prot = clamp_score(d.get("playerProtection"), 70)
        c_dir = clamp_score(d.get("directness"), 70)
        c_str = clamp_score(d.get("tacticalStructure"), 75)
        c_int = clamp_score(d.get("emotionalIntensity"), 55)
        c_comp = clamp_score(d.get("crisisComposure"), 72)
        c_dev = clamp_score(d.get("developmentFocus"), 72)

        coach_fit = 78.0
        # High-volatility player + low protection / high intensity coach = friction
        if vol >= 62 and c_prot < 62:
            coach_fit -= (vol - 55) * 0.45
        if vol >= 62 and c_int >= 72:
            coach_fit -= 10.0
        if vol >= 60 and c_prot >= 75 and c_comp >= 72:
            coach_fit += 6.0  # Stabilizing protective coach

        # High tactical structure coach rewards high team orientation & accountability
        if c_str >= 75:
            coach_fit += (team - 68) * 0.25 + (acc - 68) * 0.20

        # Direct demanding coach rewards accountability & courage; clashes with low accountability
        if c_dir >= 72:
            coach_fit += (acc - 65) * 0.22 + (courage - 65) * 0.12
            if acc < 58:
                coach_fit -= 9.0

        # Crisis alignment (both cool vs both hot under pressure)
        if loss_comp >= 70 and c_comp >= 70:
            coach_fit += 5.0
        elif loss_comp < 48 and c_comp < 58:
            coach_fit -= 11.0

        # Young player development boost
        if age <= 23 and c_dev >= 75:
            coach_fit += 6.0

        coach_fit = clamp_score(coach_fit, 72)
    else:
        coach_fit = clamp_score(round(acc * 0.35 + team * 0.35 + comp * 0.30), 72)

    # 2. Squad / Dressing-Room Balance (0-100)
    if squad:
        avg_lead = sum(
            clamp_score((p.get("leadership") or {}).get("score"), 68) for p in squad
        ) / len(squad)
        avg_vol = sum(clamp_score((p.get("traits") or {}).get("volatility"), 40) for p in squad) / len(squad)
        avg_team = sum(clamp_score((p.get("traits") or {}).get("teamOrientation"), 70) for p in squad) / len(squad)

        squad_fit = 76.0
        # Leadership gap fill
        if avg_lead < 73 and lead_score >= 76:
            squad_fit += 10.0
        elif avg_lead >= 82 and vol >= 68 and team < 65:
            squad_fit -= 10.0  # Ego collision in alpha-heavy dressing room

        # Volatility stacking vs calming stabilizer
        if avg_vol >= 54 and vol >= 60:
            squad_fit -= 14.0
        elif avg_vol >= 54 and comp >= 78 and vol <= 32:
            squad_fit += 9.0

        # Collective alignment
        squad_fit += (team - 68) * 0.22
        if avg_team >= 75 and team >= 75:
            squad_fit += 4.0

        squad_fit = clamp_score(squad_fit, 74)
        new_avg_lead = round((avg_lead * len(squad) + lead_score) / (len(squad) + 1))
        new_avg_vol = round((avg_vol * len(squad) + vol) / (len(squad) + 1))
    else:
        avg_lead = None
        avg_vol = None
        new_avg_lead = lead_score
        new_avg_vol = vol
        squad_fit = clamp_score(round(team * 0.45 + acc * 0.30 + (100 - vol) * 0.25), 74)

    # 3. Club Environment & Target Role Fit (0-100)
    if media_pressure == "extreme":
        env_base = media * 0.42 + loss_comp * 0.30 + (100 - vol) * 0.28
    elif media_pressure == "calm":
        env_base = courage * 0.30 + team * 0.30 + comp * 0.25 + media * 0.15
    else:
        env_base = media * 0.30 + comp * 0.30 + team * 0.25 + (100 - vol) * 0.15

    if target_role == "leader":
        role_fit = lead_score * 0.65 + courage * 0.35
    elif target_role == "stabilizer":
        role_fit = comp * 0.45 + (100 - vol) * 0.30 + team * 0.25
    else:  # spark
        role_fit = courage * 0.50 + acc * 0.25 + clamp_score(100 - abs(vol - 55), 65) * 0.25

    env_fit = clamp_score(round(env_base * 0.62 + role_fit * 0.38), 72)

    overall = clamp_score(round(coach_fit * 0.40 + squad_fit * 0.32 + env_fit * 0.28), 72)
    tier = "strong" if overall >= 82 else "viable" if overall >= 68 else "conditional" if overall >= 52 else "risk"

    return {
        "overallFit": overall,
        "coachFit": coach_fit,
        "squadFit": squad_fit,
        "environmentFit": env_fit,
        "roleFit": clamp_score(role_fit, 72),
        "tier": tier,
        "squadImpact": {
            "beforeLeadership": round(avg_lead) if avg_lead is not None else None,
            "afterLeadership": new_avg_lead,
            "beforeVolatility": round(avg_vol) if avg_vol is not None else None,
            "afterVolatility": new_avg_vol,
        },
    }


CHEMISTRY_SYSTEM_PROMPT = """You are PitchSignal, a senior football sporting-director advisor specializing in transfer chemistry, head-coach compatibility, and dressing-room balance.
You receive real behavioral dossiers for a Transfer Candidate, an optional Head Coach, an optional Core Squad Axis (existing teammates), Club Media Pressure, Target Role, and pre-calculated quantitative Fit Scores.

STRICT RULES:
1. SPECIFIC & GROUNDED: Reference the ACTUAL candidate, coach, squad teammates, traits, and real interview themes provided. Never write generic boilerplate!
2. HUMAN EXECUTIVE VOICE: Write short, direct, crisp sentences like a Bundesliga sporting director. NEVER use semicolons (;) or em-dashes (—) anywhere. Always end clauses cleanly with periods (.).
3. TRANSFER INTERVIEW GUIDE: Generate 5 sharp, realistic, face-to-face questions the sporting director should ask the candidate in a personal transfer meeting. Each question must probe a specific tension, ambiguity, or coach-fit aspect from the data, with concrete Green-Flag and Red-Flag listening cues.
4. BILINGUAL OUTPUT: Provide all narrative fields in BOTH English ("en") and German ("de").
5. VALID JSON ONLY matching this exact schema:

{
  "verdict": {
    "en": "3-4 direct sentences summarizing overall transfer fit with this coach, squad, and club environment.",
    "de": "3-4 klare Sätze zum Gesamt-Fit mit diesem Trainer, der Kabine und dem Vereinsumfeld."
  },
  "synergies": {
    "en": ["3 specific behavioral synergies between candidate, coach, and squad"],
    "de": ["3 konkrete Verhaltens-Synergien zwischen Kandidat, Trainer und Kader"]
  },
  "frictionScenarios": {
    "en": ["2-3 realistic conflict scenarios during a tough season spell, plus how to manage them"],
    "de": ["2-3 realistische Konfliktszenarien in schwierigen Saisonphasen inkl. Gegenmaßnahme"]
  },
  "interviewGuide": [
    {
      "topic": { "en": "2-3 WORD UPPERCASE TOPIC", "de": "2-3 WORT THEMA" },
      "question": { "en": "Exact direct question to ask the player", "de": "Konkrete Frage für das persönliche Gespräch" },
      "basis": { "en": "Why ask this based on the player/coach data", "de": "Anlass aus den Spieler- und Trainerdaten" },
      "greenSignal": { "en": "What a strong answer sounds like", "de": "Woran man eine starke Antwort erkennt" },
      "redSignal": { "en": "What a warning-flag answer sounds like", "de": "Woran man ein Warnsignal erkennt" }
    }
  ]
}"""


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = read_json_body(self)
        candidate_id = str(body.get("candidateId") or "").strip()
        coach_id = str(body.get("coachId") or "").strip()
        squad_ids = [str(x).strip() for x in (body.get("squadIds") or []) if x and str(x).strip() != candidate_id][:5]
        media_pressure = str(body.get("mediaPressure") or "moderate").strip().lower()
        if media_pressure not in ("calm", "moderate", "extreme"):
            media_pressure = "moderate"
        target_role = str(body.get("targetRole") or "leader").strip().lower()
        if target_role not in ("leader", "stabilizer", "spark"):
            target_role = "leader"

        if not candidate_id:
            send_json(self, 400, {"error": "candidateId is required"})
            return

        if not get_openrouter_key():
            send_json(self, 503, {"error": "OPENROUTER_API_KEY is missing."})
            return

        p_store = SupabaseStore()
        c_store = CoachStore()

        candidate = body.get("candidatePayload") or (p_store.get_player(candidate_id) if p_store.configured else None)
        if not candidate:
            send_json(self, 404, {"error": f"Candidate '{candidate_id}' not found."})
            return

        coach = None
        if coach_id:
            coach = body.get("coachPayload") or (c_store.get_coach(coach_id) if c_store.configured else None)

        squad = body.get("squadPayload") or []
        if not squad and squad_ids and p_store.configured:
            for sid in squad_ids:
                sp = p_store.get_player(sid)
                if sp:
                    squad.append(sp)

        scores = compute_chemistry_scores(candidate, coach, squad, media_pressure, target_role)

        # Build compact grounded context for OpenRouter
        context_payload = {
            "clubSettings": {
                "mediaPressure": media_pressure,
                "targetRole": target_role,
            },
            "calculatedScores": scores,
            "candidate": {
                "name": candidate.get("name"),
                "position": candidate.get("position"),
                "club": candidate.get("club"),
                "age": candidate.get("age"),
                "archetype": (candidate.get("archetype") or {}).get("en"),
                "riskLevel": candidate.get("riskLevel"),
                "leadership": candidate.get("leadership"),
                "traits": candidate.get("traits"),
                "contextEmotionality": candidate.get("contextEmotionality"),
                "executiveSummary": (candidate.get("executiveSummary") or {}).get("en"),
                "redFlags": (candidate.get("redFlags") or {}).get("en"),
                "sampleQuotes": [
                    {"outlet": e.get("outlet"), "context": e.get("context"), "quote": (e.get("quoteOriginal") or "")[:240]}
                    for e in (candidate.get("evidence") or [])[:5]
                ],
            },
            "headCoach": (
                {
                    "name": coach.get("name"),
                    "club": coach.get("club"),
                    "archetype": (coach.get("archetype") or {}).get("en"),
                    "dimensions": coach.get("dimensions"),
                    "executiveSummary": (coach.get("executiveSummary") or {}).get("en"),
                    "idealPlayerProfile": (coach.get("idealPlayerProfile") or {}).get("en"),
                    "frictionTriggers": (coach.get("frictionTriggers") or {}).get("en"),
                    "sampleQuotes": [
                        {"outlet": e.get("outlet"), "context": e.get("context"), "quote": (e.get("quoteOriginal") or "")[:220]}
                        for e in (coach.get("evidence") or [])[:4]
                    ],
                }
                if coach
                else None
            ),
            "coreSquadAxis": [
                {
                    "name": sp.get("name"),
                    "position": sp.get("position"),
                    "archetype": (sp.get("archetype") or {}).get("en"),
                    "leadership": (sp.get("leadership") or {}).get("score"),
                    "traits": sp.get("traits"),
                }
                for sp in squad
            ],
        }

        raw, err = call_openrouter(
            [
                {"role": "system", "content": CHEMISTRY_SYSTEM_PROMPT},
                {"role": "user", "content": json.dumps(context_payload, ensure_ascii=False)},
            ],
            max_tokens=4500,
        )

        if err or not isinstance(raw, dict):
            send_json(self, 502, {"error": err or "Chemistry brief generation failed.", "scores": scores})
            return

        verdict = raw.get("verdict") or {"en": "", "de": ""}
        syn = raw.get("synergies") or {"en": [], "de": []}
        fric = raw.get("frictionScenarios") or {"en": [], "de": []}

        guide = []
        for item in (raw.get("interviewGuide") or [])[:5]:
            top = item.get("topic") or {"en": "FIT CHECK", "de": "FIT-CHECK"}
            q = item.get("question") or {"en": "", "de": ""}
            b = item.get("basis") or {"en": "", "de": ""}
            g = item.get("greenSignal") or {"en": "", "de": ""}
            r = item.get("redSignal") or {"en": "", "de": ""}
            guide.append({
                "topic": {"en": str(top.get("en", "FIT CHECK")).upper(), "de": str(top.get("de", "FIT-CHECK")).upper()},
                "question": {"en": _clean_scout_prose(q.get("en", "")), "de": _clean_scout_prose(q.get("de", ""))},
                "basis": {"en": _clean_scout_prose(b.get("en", "")), "de": _clean_scout_prose(b.get("de", ""))},
                "greenSignal": {"en": _clean_scout_prose(g.get("en", "")), "de": _clean_scout_prose(g.get("de", ""))},
                "redSignal": {"en": _clean_scout_prose(r.get("en", "")), "de": _clean_scout_prose(r.get("de", ""))},
            })

        send_json(
            self,
            200,
            {
                "ok": True,
                "scores": scores,
                "brief": {
                    "candidateId": candidate_id,
                    "coachId": coach_id or None,
                    "squadIds": squad_ids,
                    "mediaPressure": media_pressure,
                    "targetRole": target_role,
                    "verdict": {
                        "en": _clean_scout_prose(verdict.get("en", "")),
                        "de": _clean_scout_prose(verdict.get("de", "")),
                    },
                    "synergies": {
                        "en": [_clean_scout_prose(x) for x in (syn.get("en") or [])],
                        "de": [_clean_scout_prose(x) for x in (syn.get("de") or [])],
                    },
                    "frictionScenarios": {
                        "en": [_clean_scout_prose(x) for x in (fric.get("en") or [])],
                        "de": [_clean_scout_prose(x) for x in (fric.get("de") or [])],
                    },
                    "interviewGuide": guide,
                },
            },
        )
