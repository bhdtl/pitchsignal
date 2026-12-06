#!/usr/bin/env python3
"""
PitchSignal League Seeding Script (resumable, credit-efficient batchMode).

Calls the deployed Vercel endpoints (/api/analyze and /api/analyze-coach) directly
using curl so no local API keys or Python CA certificates are required.

Examples:
  # Preview what would be scanned & estimated Tavily credits (0 credits used)
  python3 scripts/seed_league.py --roster scripts/bundesliga_2026_27.json --dry-run

  # Test run with first 2 clubs
  python3 scripts/seed_league.py --roster scripts/bundesliga_2026_27.json --limit-clubs 2

  # Seed a specific club
  python3 scripts/seed_league.py --roster scripts/bundesliga_2026_27.json --club "Bayern"

  # Seed the entire league (skips already saved profiles automatically)
  python3 scripts/seed_league.py --roster scripts/bundesliga_2026_27.json --all
"""

import argparse
import concurrent.futures
import json
import pathlib
import re
import subprocess
import sys
import time
import unicodedata

DEFAULT_BASE_URL = "https://pitchsignal-xi.vercel.app"

_SPECIAL_CHAR_MAP = str.maketrans({
    "ß": "ss", "ø": "o", "Ø": "o", "ł": "l", "Ł": "l",
    "đ": "d", "Đ": "d", "ı": "i", "İ": "i", "æ": "ae", "œ": "oe",
})


def slugify(name: str) -> str:
    s = (name or "").translate(_SPECIAL_CHAR_MAP)
    s = unicodedata.normalize("NFKD", s)
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = s.strip().lower().replace("'", "").replace("’", "")
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-") or "entity"


def curl_json(url: str, payload: dict | None = None, timeout: int = 90) -> tuple[int, dict]:
    cmd = ["curl", "-sS", "-m", str(timeout), "-w", "\n%{http_code}", url]
    if payload is not None:
        cmd += ["-X", "POST", "-H", "Content-Type: application/json", "-d", json.dumps(payload, ensure_ascii=False)]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        return 0, {"error": proc.stderr.strip() or f"curl exit {proc.returncode}"}
    lines = proc.stdout.rsplit("\n", 1)
    raw_body = lines[0] if len(lines) == 2 else proc.stdout
    status = int(lines[1]) if len(lines) == 2 and lines[1].isdigit() else 0
    try:
        data = json.loads(raw_body) if raw_body.strip() else {}
    except Exception:
        data = {"error": raw_body[:240]}
    return status, data


def fetch_existing_counts(base_url: str) -> tuple[dict[str, int], dict[str, int]]:
    st_p, p_data = curl_json(f"{base_url}/api/players", timeout=30)
    st_c, c_data = curl_json(f"{base_url}/api/coaches", timeout=30)
    p_counts: dict[str, int] = {}
    c_counts: dict[str, int] = {}
    if st_p == 200:
        for p in p_data.get("players") or []:
            cnt = len(p.get("evidence") or [])
            if p.get("id"):
                p_counts[p["id"]] = cnt
            if p.get("name"):
                p_counts[slugify(p["name"])] = cnt
    if st_c == 200:
        for c in c_data.get("coaches") or []:
            cnt = len(c.get("evidence") or [])
            if c.get("id"):
                c_counts[c["id"]] = cnt
            if c.get("name"):
                c_counts[slugify(c["name"])] = cnt
    return p_counts, c_counts


def run_job(base_url: str, job: dict, force_refresh: bool = False) -> dict:
    t0 = time.time()
    kind = job["kind"]
    name = job["name"]
    club = job["club"]
    league = job["league"]

    if kind == "coach":
        url = f"{base_url}/api/analyze-coach"
        payload = {
            "coachName": name,
            "forceRefresh": force_refresh,
            "batchMode": True,
            "clubHint": club,
            "leagueHint": league,
        }
    else:
        url = f"{base_url}/api/analyze"
        payload = {
            "playerName": name,
            "forceRefresh": force_refresh,
            "batchMode": True,
            "clubHint": club,
            "leagueHint": league,
            "positionHint": job.get("position", ""),
        }

    # Up to 2 attempts on transient 5xx / timeout
    status, data = 0, {}
    for attempt in range(2):
        status, data = curl_json(url, payload=payload, timeout=95)
        if status == 200:
            break
        if status in (400, 401, 403, 404):
            break
        time.sleep(3)

    elapsed = round(time.time() - t0, 1)
    if status == 200:
        entity = data.get("coach") if kind == "coach" else data.get("dossier")
        ev_count = len((entity or {}).get("evidence") or [])
        return {
            "ok": True,
            "cached": bool(data.get("cached")),
            "kind": kind,
            "name": (entity or {}).get("name") or name,
            "club": (entity or {}).get("club") or club,
            "sources": data.get("discoveredCount") or ev_count,
            "evidence": ev_count,
            "elapsed": elapsed,
        }
    return {
        "ok": False,
        "cached": False,
        "kind": kind,
        "name": name,
        "club": club,
        "status": status,
        "error": data.get("error") or f"HTTP {status}",
        "elapsed": elapsed,
    }


def main():
    parser = argparse.ArgumentParser(description="PitchSignal League Seeder (full 5-lane advanced depth = 10 Tavily credits/profile)")
    parser.add_argument("--roster", default="scripts/bundesliga_2026_27.json", help="Path to league roster JSON")
    parser.add_argument("--base-url", default=DEFAULT_BASE_URL, help="PitchSignal live API base URL")
    parser.add_argument("--club", default="", help="Filter clubs by substring (e.g. 'Bayern' or 'Dortmund')")
    parser.add_argument("--limit-clubs", type=int, default=0, help="Only process the first N matching clubs")
    parser.add_argument("--all", action="store_true", help="Process all clubs in the roster")
    parser.add_argument("--coaches-only", action="store_true", help="Only seed head coaches")
    parser.add_argument("--players-only", action="store_true", help="Only seed players")
    parser.add_argument("--concurrency", type=int, default=2, help="Parallel requests (default: 2)")
    parser.add_argument("--upgrade-thin", type=int, default=0, help="Force re-scan existing profiles that have fewer than N quotes")
    parser.add_argument("--force", action="store_true", help="Re-scan even if already saved in Supabase")
    parser.add_argument("--dry-run", action="store_true", help="Show pending jobs & estimated Tavily credits without scanning")
    args = parser.parse_args()

    roster_path = pathlib.Path(args.roster)
    if not roster_path.exists():
        print(f"Roster file not found: {roster_path}", file=sys.stderr)
        sys.exit(1)

    roster = json.loads(roster_path.read_text(encoding="utf-8"))
    league = roster.get("league", "Bundesliga")
    season = roster.get("season", "2026/27")
    clubs = roster.get("clubs", [])

    if args.club:
        q = args.club.strip().lower()
        clubs = [c for c in clubs if q in c["club"].lower()]
    if args.limit_clubs > 0:
        clubs = clubs[: args.limit_clubs]
    elif not args.all and not args.club and not args.dry_run:
        print("Safety check: pass --limit-clubs N, --club 'Name', --all, or --dry-run.")
        sys.exit(1)

    print(f"\nPITCHSIGNAL SEEDER (FULL ADVANCED) :: {league} ({season}) | {len(clubs)} club(s) selected")
    print(f"Target API: {args.base_url}")

    existing_players, existing_coaches = fetch_existing_counts(args.base_url)

    jobs = []
    skipped = 0
    for c in clubs:
        club_name = c["club"]
        if not args.players_only and c.get("coach"):
            cid = slugify(c["coach"])
            exists = cid in existing_coaches
            too_thin = exists and args.upgrade_thin > 0 and existing_coaches[cid] < args.upgrade_thin
            if not args.force and exists and not too_thin:
                skipped += 1
            else:
                jobs.append({"kind": "coach", "name": c["coach"], "club": club_name, "league": league, "force": args.force or too_thin})
        if not args.coaches_only:
            for p in c.get("players") or []:
                pid = slugify(p["name"])
                exists = pid in existing_players
                too_thin = exists and args.upgrade_thin > 0 and existing_players[pid] < args.upgrade_thin
                if not args.force and exists and not too_thin:
                    skipped += 1
                else:
                    jobs.append({
                        "kind": "player",
                        "name": p["name"],
                        "club": club_name,
                        "league": league,
                        "position": p.get("position", ""),
                        "force": args.force or too_thin,
                    })

    est_credits = len(jobs) * 10
    est_cost = est_credits * 0.008
    print(f"Pending scans: {len(jobs)} | Already strong (skipped): {skipped}")
    print(f"Estimated Tavily usage (5 advanced lanes = 10 credits/profile): ~{est_credits} credits (~${est_cost:.2f} PAYG)\n")

    if args.dry_run or not jobs:
        for i, j in enumerate(jobs, 1):
            tag = "UPGRADE" if j.get("force") else "NEW"
            print(f"  {i:3d}. [{j['kind'].upper():6s}] {j['name']} ({j['club']}) [{tag}]")
        return

    ok_count = 0
    fail_count = 0
    t_start = time.time()

    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, min(4, args.concurrency))) as ex:
        fut_map = {ex.submit(run_job, args.base_url, j, bool(j.get("force"))): j for j in jobs}
        done = 0
        for fut in concurrent.futures.as_completed(fut_map):
            done += 1
            res = fut.result()
            tag = res["kind"].upper()[:5]
            if res["ok"]:
                ok_count += 1
                note = "CACHED" if res["cached"] else f"{res['evidence']} quotes"
                print(f"[{done:3d}/{len(jobs)}] OK   [{tag:5s}] {res['name']:24s} | {res['club']:24s} | {note} ({res['elapsed']}s)", flush=True)
            else:
                fail_count += 1
                print(f"[{done:3d}/{len(jobs)}] FAIL [{tag:5s}] {res['name']:24s} | {res['club']:24s} | {res['error']} ({res['elapsed']}s)", flush=True)

    total_min = round((time.time() - t_start) / 60, 1)
    print(f"\nDONE in {total_min} min :: {ok_count} succeeded, {fail_count} failed, {skipped} skipped (already in DB).")


if __name__ == "__main__":
    main()
