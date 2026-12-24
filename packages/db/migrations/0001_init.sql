-- AI recruiter: initial schema (Postgres 16 / Supabase, EU region).
-- User-owned tables use row-level security keyed on auth.uid().
create extension if not exists vector;
create extension if not exists pg_trgm;

-- ── Candidate side ────────────────────────────────────────────────────────
create table profiles (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  headline       text,
  target_roles   text[] not null default '{}',
  seniority      text check (seniority in ('intern','junior','mid','senior','lead','staff','manager','principal','director')),
  years_experience numeric(4,1),
  locations      text[] not null default '{}',
  workplaces     text[] not null default '{}',          -- remote | hybrid | onsite
  work_authorization text[] not null default '{}',      -- ISO-2 country codes
  salary_floor   integer,
  salary_currency char(3),
  embedding      vector(1024),                           -- profile summary, for job retrieval
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- The fact ledger: the only material the AI may write applications from.
create table facts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(user_id) on delete cascade,
  kind        text not null check (kind in ('role','skill','achievement','education','certification','project')),
  text        text not null,
  evidence    jsonb not null default '[]',               -- [{type, ref}]
  confirmed   boolean not null default false,            -- only confirmed facts reach an application
  created_at  timestamptz not null default now()
);
create index on facts (user_id);

create table profile_skills (
  user_id   uuid not null references profiles(user_id) on delete cascade,
  skill_key text not null,
  name      text not null,
  years     numeric(4,1),
  proof     uuid[] not null default '{}',                -- fact ids
  primary key (user_id, skill_key)
);

-- ── Market side ───────────────────────────────────────────────────────────
create table boards (
  source     text not null check (source in ('greenhouse','lever','ashby')),
  board      text not null,
  company    text,
  active     boolean not null default true,
  last_ok_at timestamptz,
  last_error text,
  primary key (source, board)
);

create table jobs (
  id            text primary key,                        -- source:board:external_id
  source        text not null,
  board         text not null,
  external_id   text not null,
  company       text not null,
  title         text not null,
  url           text not null,
  apply_url     text,
  locations     text[] not null default '{}',
  workplace     text not null default 'unknown',
  department    text,
  employment_type text,
  salary_min    integer,
  salary_max    integer,
  salary_currency char(3),
  description   text not null,
  required_skills text[] not null default '{}',
  nice_skills   text[] not null default '{}',
  published_at  timestamptz,
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  closed_at     timestamptz,                             -- set when it disappears from the board
  repost_of     text references jobs(id),                -- same company+title seen before
  ghost_score   smallint,
  ghost_signals jsonb not null default '[]',
  embedding     vector(1024),
  foreign key (source, board) references boards(source, board)
);
create index jobs_open_idx on jobs (published_at desc) where closed_at is null;
create index jobs_title_trgm on jobs using gin (title gin_trgm_ops);
create index jobs_skills_idx on jobs using gin (required_skills);
create index jobs_embedding_idx on jobs using hnsw (embedding vector_cosine_ops);

-- ── Matching, applying, outcomes ──────────────────────────────────────────
create table matches (
  user_id   uuid not null references profiles(user_id) on delete cascade,
  job_id    text not null references jobs(id) on delete cascade,
  score     smallint not null,
  eligible  boolean not null,
  blockers  text[] not null default '{}',
  missing   text[] not null default '{}',
  unproven  text[] not null default '{}',
  shown_at  timestamptz,
  decision  text check (decision in ('apply','skip','save')),
  skip_reason text,
  created_at timestamptz not null default now(),
  primary key (user_id, job_id)
);

create table applications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(user_id) on delete cascade,
  job_id      text not null references jobs(id),
  channel     text not null check (channel in ('extension','referral','direct_email','manual')),
  cv_version  jsonb not null,                            -- lines with their fact ids, as sent
  cover_letter jsonb,
  submitted_at timestamptz,                              -- the user clicked Submit
  status      text not null default 'draft'
              check (status in ('draft','submitted','viewed','screen','interview','final','offer','rejected','ghosted','withdrawn')),
  inbox_alias text unique,                               -- per-application address for replies
  created_at  timestamptz not null default now(),
  unique (user_id, job_id)
);

create table application_events (
  id             bigint generated always as identity primary key,
  application_id uuid not null references applications(id) on delete cascade,
  kind           text not null,                          -- email_in, status_change, reminder, note
  payload        jsonb not null default '{}',
  at             timestamptz not null default now()
);
create index on application_events (application_id, at);

create table coach_weeks (
  user_id    uuid not null references profiles(user_id) on delete cascade,
  week_start date not null,
  plan       jsonb not null,                             -- targets, focus, experiments
  review     jsonb,                                      -- what happened, what to change
  primary key (user_id, week_start)
);

-- ── Consent and audit ─────────────────────────────────────────────────────
create table consents (
  user_id    uuid not null references profiles(user_id) on delete cascade,
  purpose    text not null,                              -- e.g. share_profile_with_employers
  granted    boolean not null,
  at         timestamptz not null default now(),
  primary key (user_id, purpose, at)
);

create table events (                                     -- product analytics, no free text
  id      bigint generated always as identity primary key,
  user_id uuid,
  name    text not null,
  props   jsonb not null default '{}',
  at      timestamptz not null default now()
);

-- ── Row-level security ────────────────────────────────────────────────────
alter table profiles enable row level security;
alter table facts enable row level security;
alter table profile_skills enable row level security;
alter table matches enable row level security;
alter table applications enable row level security;
alter table application_events enable row level security;
alter table coach_weeks enable row level security;
alter table consents enable row level security;

create policy own on profiles       for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on facts          for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on profile_skills for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on matches        for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on applications   for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on coach_weeks    for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on consents       for select using (user_id = auth.uid());
create policy own on application_events for select
  using (exists (select 1 from applications a where a.id = application_id and a.user_id = auth.uid()));
-- jobs and boards are public market data, written only by the service role.
