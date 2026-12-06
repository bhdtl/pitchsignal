-- PitchSignal — Step 3.1: Coach Profiles & Coach Sources Schema
-- Run this once in Supabase Dashboard -> SQL Editor -> New Query

create table if not exists public.coaches (
  id text primary key,
  name text not null,
  initials text not null,
  club text not null default 'Unknown Club',
  league text not null default 'European Football',
  age integer not null default 42,
  nationality text not null default 'INT',
  archetype jsonb not null default '{"en":"TACTICAL MANAGER","de":"TAKTIKEORIENTIERTER TRAINER"}'::jsonb,
  archetype_color text not null default '#38bdf8',
  risk_level text not null default 'low' check (risk_level in ('low', 'moderate', 'high')),
  confidence text not null default 'moderate' check (confidence in ('low', 'moderate', 'high')),
  sources_breakdown jsonb not null default '{"youtube":0,"press":0,"pk":0}'::jsonb,
  dimensions jsonb not null default '{}'::jsonb,
  context_behavior jsonb not null default '{}'::jsonb,
  communication_markers jsonb not null default '{"en":[],"de":[]}'::jsonb,
  executive_summary jsonb not null default '{"en":"","de":""}'::jsonb,
  ideal_player_profile jsonb not null default '{"en":[],"de":[]}'::jsonb,
  friction_triggers jsonb not null default '{"en":[],"de":[]}'::jsonb,
  incidents jsonb not null default '[]'::jsonb,
  last_checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.coach_sources (
  id text primary key,
  coach_id text not null references public.coaches(id) on delete cascade,
  source_type text not null default 'pk' check (source_type in ('youtube', 'press', 'pk')),
  outlet text not null default 'Media',
  title text not null,
  url text not null,
  timestamp_label text not null default 'ARTICLE',
  published_date text not null default '',
  within_12m boolean not null default true,
  context text not null default 'pressure' check (context in ('win', 'loss', 'pressure')),
  dimensions jsonb not null default '[]'::jsonb,
  quote_original text not null default '',
  quote_translated text,
  signal_note jsonb not null default '{"en":"","de":""}'::jsonb,
  created_at timestamptz not null default now(),
  unique (coach_id, url)
);

create index if not exists idx_coach_sources_coach_id on public.coach_sources(coach_id);
create index if not exists idx_coaches_updated_at on public.coaches(updated_at desc);

alter table public.coaches enable row level security;
alter table public.coach_sources enable row level security;
