-- PitchSignal — Supabase Postgres Schema (Phase 2B)
-- Run this once in your Supabase Dashboard -> SQL Editor -> New Query

create extension if not exists pgcrypto;

-- 1. Profiled Players (cached dossiers + freshness metadata)
create table if not exists public.players (
  id text primary key,
  name text not null,
  initials text not null,
  club text not null default 'Unknown Club',
  league text not null default 'European Football',
  position text not null default 'MF',
  age integer not null default 25,
  nationality text not null default 'INT',
  archetype jsonb not null default '{"en":"PROFILED PLAYER","de":"PROFILIERTER SPIELER"}'::jsonb,
  archetype_color text not null default '#3ecf8e',
  tracked boolean not null default false,
  risk_level text not null default 'low' check (risk_level in ('low', 'moderate', 'high')),
  confidence text not null default 'moderate' check (confidence in ('low', 'moderate', 'high')),
  sources_breakdown jsonb not null default '{"youtube":0,"press":0,"pk":0}'::jsonb,
  traits jsonb not null default '{}'::jsonb,
  lexicon jsonb not null default '{}'::jsonb,
  context_emotionality jsonb not null default '{}'::jsonb,
  executive_summary jsonb not null default '{"en":"","de":""}'::jsonb,
  green_flags jsonb not null default '{"en":[],"de":[]}'::jsonb,
  red_flags jsonb not null default '{"en":[],"de":[]}'::jsonb,
  incidents jsonb not null default '[]'::jsonb,
  last_checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Individual Indexed Sources & Evidence Quotes (for Delta Updates)
create table if not exists public.sources (
  id text primary key,
  player_id text not null references public.players(id) on delete cascade,
  source_type text not null default 'press' check (source_type in ('youtube', 'press', 'pk')),
  outlet text not null default 'Media',
  title text not null,
  url text not null,
  timestamp_label text not null default 'ARTICLE',
  published_date text not null default '',
  within_12m boolean not null default true,
  context text not null default 'pressure' check (context in ('win', 'loss', 'pressure')),
  traits jsonb not null default '[]'::jsonb,
  quote_original text not null default '',
  quote_translated text,
  signal_note jsonb not null default '{"en":"","de":""}'::jsonb,
  created_at timestamptz not null default now(),
  unique (player_id, url)
);

-- 3. Watchlist Delta Alerts
create table if not exists public.watchlist_alerts (
  id uuid primary key default gen_random_uuid(),
  player_id text not null references public.players(id) on delete cascade,
  player_name text not null,
  severity text not null default 'low' check (severity in ('low', 'moderate', 'high')),
  source_label text not null default 'DELTA SYNC',
  message jsonb not null default '{"en":"","de":""}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_sources_player_id on public.sources(player_id);
create index if not exists idx_alerts_created_at on public.watchlist_alerts(created_at desc);
create index if not exists idx_players_tracked on public.players(tracked);

-- Enable Row Level Security (Vercel Serverless uses SUPABASE_SERVICE_ROLE_KEY which bypasses RLS safely)
alter table public.players enable row level security;
alter table public.sources enable row level security;
alter table public.watchlist_alerts enable row level security;
