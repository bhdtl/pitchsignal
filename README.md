# PITCHSIGNAL — Football Behavioral Scouting Intelligence

Frontend Phase 1 prototype built for football scouts and sporting directors to evaluate player character, vocabulary, emotionality across match contexts, and public media risks from post-match interviews and press archives.

## Design System
- **80% Supabase × HackLLM:** Dark obsidian surfaces, 1px hairline grids, structured sidebar workspace, high-contrast monospace telemetry & metadata.
- **20% Jellykit:** Tactile discovery search hero, subtle diagonal top-edge hatch, color-coded trait taxonomy badges, and keyboard-first shortcuts (`⌘K`, `/`, `Esc`).

## Run Locally
```bash
python3 -m http.server 8080
```
Open `http://localhost:8080`.

## Phase 2 & 3 Roadmap (Live Backend Integration)
1. **Discovery Pipeline:** YouTube Data API + Web/Press Search API (Tavily/Serper) + transcript extraction (`youtube-transcript-api` / Supadata).
2. **OpenRouter Synthesis:** Structured JSON output schema producing trait scores, lexicon telemetry, context emotionality, and timestamped evidence citations.
3. **Supabase Persistence & Delta Updates:** Separate `players`, `sources`, and `report_snapshots` tables with `last_checked_at` incremental delta sync and scheduled watchlist monitoring.
