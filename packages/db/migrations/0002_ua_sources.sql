-- Ukrainian market: Djinni/DOU sources, job signal history, CV uploads, Telegram.

-- Boards now include the Ukrainian job sites. Their jobs hang off one board row
-- each ('djinni','djinni'), and what to search lives in crawl_queries.
alter table boards drop constraint boards_source_check;
alter table boards add constraint boards_source_check
  check (source in ('greenhouse','lever','ashby','djinni','dou'));
insert into boards (source, board, company) values ('djinni','djinni',null), ('dou','dou',null);

create table crawl_queries (
  source  text not null check (source in ('djinni','dou')),
  query   text not null,                                -- Djinni primary_keyword, DOU category
  pages   smallint not null default 10,
  active  boolean not null default true,
  primary key (source, query)
);
insert into crawl_queries (source, query) values
  ('djinni','Python'), ('djinni','JavaScript'), ('djinni','React.js'), ('djinni','Node.js'),
  ('djinni','Fullstack'), ('djinni','Java'), ('djinni','.NET'), ('djinni','PHP'),
  ('djinni','QA'), ('djinni','QA Automation'), ('djinni','DevOps'), ('djinni','Data Science'),
  ('djinni','Product Manager'), ('djinni','Project Manager'), ('djinni','Business Analyst'),
  ('djinni','Design'), ('djinni','Marketing'), ('djinni','HR'), ('djinni','Sales');

alter table jobs add column signals jsonb not null default '{}';  -- JobSignals as last seen
alter table jobs add column updated_at timestamptz;              -- source's own "updated" date
alter table jobs add column dedupe_key text;                     -- company|title, normalised
create index jobs_dedupe_idx on jobs (dedupe_key) where closed_at is null;
create index jobs_source_open_idx on jobs (source, last_seen_at desc) where closed_at is null;

-- Views/applications/response activity over time: competition and ghost signals.
create table job_snapshots (
  job_id            text not null references jobs(id) on delete cascade,
  at                timestamptz not null default now(),
  views_30d         integer,
  applications_30d  integer,
  views_total       integer,
  applications_total integer,
  response_activity text,
  last_responded_at timestamptz,
  primary key (job_id, at)
);

create table crawl_runs (
  id         bigint generated always as identity primary key,
  source     text not null,
  board      text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  seen       integer not null default 0,
  inserted   integer not null default 0,
  closed     integer not null default 0,
  error      text
);
create index on crawl_runs (source, board, started_at desc);

-- Candidate side.
alter table profiles add column english_level text check (english_level in ('A1','A2','B1','B2','C1','C2'));
alter table profiles add column display_name text;
alter table profiles add column telegram_chat_id bigint unique;
alter table profiles add column city text;

create table cv_uploads (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references profiles(user_id) on delete cascade,
  file_name    text not null,
  mime         text not null,
  storage_path text not null,                            -- object in the private "cv" bucket
  text         text,                                     -- extracted plain text
  extraction   jsonb,                                    -- CvExtraction, as the model returned it
  status       text not null default 'uploaded'
               check (status in ('uploaded','parsed','extracted','confirmed','failed')),
  error        text,
  created_at   timestamptz not null default now()
);
create index on cv_uploads (user_id, created_at desc);

-- Facts keep the CV line they came from, so the user can check them.
alter table facts add column source_quote text;
alter table facts add column cv_upload_id uuid references cv_uploads(id) on delete set null;

alter table cv_uploads enable row level security;
create policy own_cv on cv_uploads for all using (user_id = auth.uid()) with check (user_id = auth.uid());
