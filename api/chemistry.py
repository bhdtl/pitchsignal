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


def compute_pairwise_chemistry(candidate: dict, teammate: dict) -> dict:
    """Deterministic compatibility score (0-100) between a candidate and a specific squad teammate."""
    ct = candidate.get("traits") or {}
    tt = teammate.get("traits") or {}

    c_vol = clamp_score(ct.get("volatility"), 40)
    t_vol = clamp_score(tt.get("volatility"), 40)
    c_team = clamp_score(ct.get("teamOrientation"), 70)
    t_team = clamp_score(tt.get("teamOrientation"), 70)
    c_comp = clamp_score(ct.get("composure"), 70)
    t_comp = clamp_score(tt.get("composure"), 70)
    c_acc = clamp_score(ct.get("accountability"), 70)
    t_acc = clamp_score(tt.get("accountability"), 70)
    c_lead = clamp_score((candidate.get("leadership") or {}).get("score"), 70)
    t_lead = clamp_score((teammate.get("leadership") or {}).get("score"), 70)

    score = 78.0
    # Shared team orientation creates strong baseline trust
    score += ((c_team + t_team) / 2 - 68) * 0.28
    # Both hot-headed = conflict amplification
    if c_vol >= 60 and t_vol >= 60:
        score -= 18.0
    # One calm stabilizer + one fiery type = complementary balance (unless ego is very high)
    elif abs(c_vol - t_vol) >= 35 and min(c_comp, t_comp) >= 45 and max(c_comp, t_comp) >= 75:
        score += 4.0
    # Both calm & accountable = very high harmony
    elif c_vol <= 35 and t_vol <= 35 and c_acc >= 75 and t_acc >= 75:
        score += 10.0

    # Alpha ego collision when both lead high but one lacks team orientation
    if c_lead >= 80 and t_lead >= 80 and min(c_team, t_team) < 62:
        score -= 10.0
    # Complementary leadership gap fill
    elif abs(c_lead - t_lead) >= 15 and min(c_team, t_team) >= 70:
        score += 5.0

    final_score = clamp_score(score, 74)
    if final_score >= 82:
        status = "harmony"
    elif final_score >= 68:
        status = "complementary"
    elif final_score >= 54:
        status = "tension"
    else:
        status = "friction"

    return {
        "teammateId": teammate.get("id"),
        "teammateName": teammate.get("name"),
        "teammatePosition": teammate.get("position"),
        "score": final_score,
        "status": status,
    }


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

    lead_score = clamp_score(
        (candidate.get("leadership") or {}).get("score"),
        round(acc * 0.28 + courage * 0.24 + team * 0.22 + comp * 0.16 + media * 0.10),
    )

    # 1. Coach Compatibility
    if coach and coach.get("dimensions"):
        d = coach["dimensions"]
        c_prot = clamp_score(d.get("playerProtection"), 70)
        c_dir = clamp_score(d.get("directness"), 70)
        c_str = clamp_score(d.get("tacticalStructure"), 75)
        c_int = clamp_score(d.get("emotionalIntensity"), 55)
        c_comp = clamp_score(d.get("crisisComposure"), 72)
        c_dev = clamp_score(d.get("developmentFocus"), 72)

        coach_fit = 78.0
        if vol >= 62 and c_prot < 62:
            coach_fit -= (vol - 55) * 0.45
        if vol >= 62 and c_int >= 72:
            coach_fit -= 10.0
        if vol >= 60 and c_prot >= 75 and c_comp >= 72:
            coach_fit += 6.0
        if c_str >= 75:
            coach_fit += (team - 68) * 0.25 + (acc - 68) * 0.20
        if c_dir >= 72:
            coach_fit += (acc - 65) * 0.22 + (courage - 65) * 0.12
            if acc < 58:
                coach_fit -= 9.0
        if loss_comp >= 70 and c_comp >= 70:
            coach_fit += 5.0
        elif loss_comp < 48 and c_comp < 58:
            coach_fit -= 11.0
        if age <= 23 and c_dev >= 75:
            coach_fit += 6.0

        coach_fit = clamp_score(coach_fit, 72)
    else:
        coach_fit = clamp_score(round(acc * 0.35 + team * 0.35 + comp * 0.30), 72)

    # 2. Squad / Dressing-Room Balance + Pairwise Matrix
    pairwise = [compute_pairwise_chemistry(candidate, sp) for sp in squad]
    if squad:
        avg_lead = sum(clamp_score((p.get("leadership") or {}).get("score"), 68) for p in squad) / len(squad)
        avg_vol = sum(clamp_score((p.get("traits") or {}).get("volatility"), 40) for p in squad) / len(squad)
        avg_pair = sum(pw["score"] for pw in pairwise) / len(pairwise)

        squad_fit = avg_pair
        if avg_lead < 73 and lead_score >= 76:
            squad_fit += 6.0
        if avg_vol >= 54 and vol >= 60:
            squad_fit -= 8.0
        elif avg_vol >= 54 and comp >= 78 and vol <= 32:
            squad_fit += 6.0

        squad_fit = clamp_score(squad_fit, 74)
        new_avg_lead = round((avg_lead * len(squad) + lead_score) / (len(squad) + 1))
        new_avg_vol = round((avg_vol * len(squad) + vol) / (len(squad) + 1))
    else:
        avg_lead = None
        avg_vol = None
        new_avg_lead = lead_score
        new_avg_vol = vol
        squad_fit = None

    # 3. Club Environment & Target Role Fit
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
    else:
        role_fit = courage * 0.50 + acc * 0.25 + clamp_score(100 - abs(vol - 55), 65) * 0.25

    env_fit = clamp_score(round(env_base * 0.62 + role_fit * 0.38), 72)
    if squad_fit is not None:
        overall = clamp_score(round(coach_fit * 0.40 + squad_fit * 0.32 + env_fit * 0.28), 72)
    elif coach and coach.get("dimensions"):
        overall = clamp_score(round(coach_fit * 0.58 + env_fit * 0.42), 72)
    else:
        overall = env_fit
    tier = "strong" if overall >= 82 else "viable" if overall >= 68 else "conditional" if overall >= 52 else "risk"

    return {
        "overallFit": overall,
        "coachFit": coach_fit,
        "squadFit": squad_fit,
        "environmentFit": env_fit,
        "roleFit": clamp_score(role_fit, 72),
        "tier": tier,
        "pairwise": pairwise,
        "squadImpact": {
            "beforeLeadership": round(avg_lead) if avg_lead is not None else None,
            "afterLeadership": new_avg_lead,
            "beforeVolatility": round(avg_vol) if avg_vol is not None else None,
            "afterVolatility": new_avg_vol,
        },
    }


CHEMISTRY_SYSTEM_PROMPT = """You are PitchSignal, an elite football sporting-director advisor specializing in transfer chemistry, head-coach compatibility, and dressing-room balance.
You receive real behavioral dossiers for a Transfer Candidate, Target Club, an optional Head Coach, an optional Core Squad Axis (existing teammates), Club Media Pressure, Target Role, and pre-calculated Fit Scores.

STRICT RULES:
1. DECISIVE & CONSISTENT: Give a crystal-clear, unvarnished sporting-director assessment. Explicitly name the candidate, the coach, the target club, and the squad teammates. Stay strictly consistent with `calculatedScores` and `pitchSignalTypePairing.pairingVerdict` so the written verdict NEVER contradicts the displayed fit score or type pairing. Never write generic HR platitudes!
2. HUMAN EXECUTIVE VOICE: Write short, sharp, direct sentences like a senior Bundesliga or Premier League sporting director. NEVER use semicolons (;) or em-dashes (—) anywhere. Always use clean periods (.).
3. DEEP STRUCTURE:
   - `verdict`: Clear overall transfer fit recommendation (Does this player fit this club, coach, and squad? Yes / Conditional / High Risk and why).
   - `coachAnalysis`: Deep breakdown of HOW the candidate's personality & crisis behavior interact with this specific head coach's leadership style, player protection, and tactical rigor.
   - `squadAnalysis`: Deep breakdown of HOW the candidate's character changes the dressing room alongside the selected teammates (leadership gaps filled, harmony vs ego/volatility clash).
   - `stressTests`: 3 realistic football season stress tests (1. Bench / Substitution reaction, 2. Losing streak & media pressure, 3. Dressing-room hierarchy) with honest rating ("stable" | "watch" | "critical").
4. BILINGUAL OUTPUT: Provide all narrative fields in BOTH English ("en") and German ("de").
5. VALID JSON ONLY matching this exact schema:

{
  "verdict": {
    "en": "3-4 direct executive sentences stating clearly whether and why this player fits the club, coach, and squad.",
    "de": "3-4 klare Sätze, ob und warum dieser Spieler zu Verein, Trainer und Kader passt."
  },
  "coachAnalysis": {
    "en": "3-4 concrete sentences evaluating Candidate x Coach chemistry (communication style, public protection, tactical demands, crisis behavior).",
    "de": "3-4 konkrete Sätze zur Chemie zwischen Kandidat und Trainer (Führungsstil, Spielerschutz, taktischer Anspruch, Krisenverhalten)."
  },
  "squadAnalysis": {
    "en": "3-4 concrete sentences evaluating Candidate x Squad chemistry (how the player complements or clashes with the selected dressing-room core).",
    "de": "3-4 konkrete Sätze zur Kader-Chemie (wie der Spieler die bestehende Kabinen-Achse ergänzt oder wo Reibung entsteht)."
  },
  "synergies": {
    "en": ["3 concrete behavioral synergies"],
    "de": ["3 konkrete Verhaltens-Synergien"]
  },
  "frictionRisks": {
    "en": ["2-3 concrete conflict or risk factors"],
    "de": ["2-3 konkrete Reibungs- oder Risikofaktoren"]
  },
  "stressTests": [
    {
      "scenarioKey": "bench" | "slump" | "hierarchy",
      "title": { "en": "Short scenario title", "de": "Kurzer Szenario-Titel" },
      "rating": "stable" | "watch" | "critical",
      "analysis": {
        "en": "2-3 direct sentences on how this exact player and coach/squad react in this situation.",
        "de": "2-3 direkte Sätze, wie genau dieser Spieler mit diesem Trainer/Kader in dieser Lage reagiert."
      }
    }
  ]
}"""


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = read_json_body(self)
        candidate_id = str(body.get("candidateId") or "").strip()
        club_name = str(body.get("clubName") or "").strip()
        coach_id = str(body.get("coachId") or "").strip()
        squad_ids = [str(x).strip() for x in (body.get("squadIds") or []) if x and str(x).strip() != candidate_id][:15]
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

        candidate_arch = str(body.get("candidateArchetypeCode") or "").strip()
        coach_arch = str(body.get("coachArchetypeCode") or "").strip()
        type_pairing_verdict = str(body.get("typePairingVerdict") or "").strip()

        context_payload = {
            "targetClub": club_name or (coach.get("club") if coach else "Custom Club Simulation"),
            "clubSettings": {
                "mediaPressure": media_pressure,
                "targetRole": target_role,
            },
            "pitchSignalTypePairing": {
                "candidateType": candidate_arch or None,
                "coachType": coach_arch or None,
                "pairingVerdict": type_pairing_verdict or None,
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
                    {"outlet": e.get("outlet"), "context": e.get("context"), "quote": (e.get("quoteOriginal") or "")[:220]}
                    for e in (candidate.get("evidence") or [])[:4]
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
                        {"outlet": e.get("outlet"), "context": e.get("context"), "quote": (e.get("quoteOriginal") or "")[:200]}
                        for e in (coach.get("evidence") or [])[:3]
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
            send_json(self, 502, {"error": err or "Chemistry analysis failed.", "scores": scores})
            return

        verdict = raw.get("verdict") or {"en": "", "de": ""}
        coach_an = raw.get("coachAnalysis") or {"en": "", "de": ""}
        squad_an = raw.get("squadAnalysis") or {"en": "", "de": ""}
        syn = raw.get("synergies") or {"en": [], "de": []}
        fric = raw.get("frictionRisks") or {"en": [], "de": []}

        tests = []
        for item in (raw.get("stressTests") or [])[:3]:
            title = item.get("title") or {"en": "Scenario", "de": "Szenario"}
            an = item.get("analysis") or {"en": "", "de": ""}
            rating = str(item.get("rating") or "watch").lower()
            if rating not in ("stable", "watch", "critical"):
                rating = "watch"
            tests.append({
                "scenarioKey": str(item.get("scenarioKey") or "scenario"),
                "title": {"en": str(title.get("en", "Scenario")), "de": str(title.get("de", "Szenario"))},
                "rating": rating,
                "analysis": {
                    "en": _clean_scout_prose(an.get("en", "")),
                    "de": _clean_scout_prose(an.get("de", "")),
                },
            })

        send_json(
            self,
            200,
            {
                "ok": True,
                "scores": scores,
                "brief": {
                    "candidateId": candidate_id,
                    "clubName": club_name,
                    "coachId": coach_id or None,
                    "squadIds": squad_ids,
                    "mediaPressure": media_pressure,
                    "targetRole": target_role,
                    "verdict": {
                        "en": _clean_scout_prose(verdict.get("en", "")),
                        "de": _clean_scout_prose(verdict.get("de", "")),
                    },
                    "coachAnalysis": {
                        "en": _clean_scout_prose(coach_an.get("en", "")),
                        "de": _clean_scout_prose(coach_an.get("de", "")),
                    },
                    "squadAnalysis": {
                        "en": _clean_scout_prose(squad_an.get("en", "")),
                        "de": _clean_scout_prose(squad_an.get("de", "")),
                    },
                    "synergies": {
                        "en": [_clean_scout_prose(x) for x in (syn.get("en") or [])],
                        "de": [_clean_scout_prose(x) for x in (syn.get("de") or [])],
                    },
                    "frictionRisks": {
                        "en": [_clean_scout_prose(x) for x in (fric.get("en") or [])],
                        "de": [_clean_scout_prose(x) for x in (fric.get("de") or [])],
                    },
                    "stressTests": tests,
                },
            },
        )
