# PITCHSIGNAL — Football Behavioral Scouting Intelligence

Behavioral character-profiling terminal for football scouts and sporting directors. Automatically discovers public post-match YouTube interviews & press archives, extracts transcripts, synthesizes evidence-backed dossiers via OpenRouter, and persists incremental delta updates in Supabase.

## Architecture
- **Frontend:** Modular ES6 Web App (`index.html`, `src/`, `styles/`) — Supabase × HackLLM × Jellykit design system, automatic EN/DE detection (`navigator.language`) with manual override.
- **Vercel Serverless Python APIs (`/api/`):**
  - `GET /api/health` — Pipeline readiness (`OPENROUTER`, `TAVILY`, `SUPABASE`).
  - `GET / PATCH /api/players` — Cached dossiers, watchlist alerts, and watchlist tracking toggle.
  - `POST /api/analyze` — Multi-source discovery (Tavily Press + YouTube + `youtube-transcript-api`) → OpenRouter structured JSON synthesis → Supabase upsert.
  - `POST /api/sync` — Incremental 30-day delta check (0 LLM credits used when no new interviews exist).
  - `POST /api/add-source` — Custom YouTube/article ingestion with automatic caption extraction & signal tagging.
- **Database (`supabase/schema.sql`):** Postgres tables `players`, `sources`, and `watchlist_alerts`.

## Vercel Environment Variables
Add these in **Vercel Project Settings → Environment Variables** (never commit keys to Git):

| Variable | Description |
| --- | --- |
| `OPENROUTER_API_KEY` | Standard OpenRouter API key (from Keys → Create API Key, **not** a Provisioning/Management key) |
| `OPENROUTER_MODEL` | Optional model slug (default: `google/gemini-2.5-flash`) |
| `TAVILY_API_KEY` | Tavily API key (`tvly-...`) for automated YouTube & press discovery |
| `SUPABASE_URL` | Supabase project URL (`https://<project-id>.supabase.co`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase `service_role` / Secret key (`sb_secret_...`) from Project Settings → API Keys |

## Local Preview
```bash
python3 -m http.server 8080
```
Open `http://localhost:8080` (automatically runs in Prototype mode locally when `/api/health` is unavailable).
