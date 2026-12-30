-- Accounts: admins, blocking, sessions that can be revoked, one-time password links.
alter table auth.users add column is_admin boolean not null default false;
alter table auth.users add column blocked_at timestamptz;
alter table auth.users add column session_version integer not null default 1;   -- bumped to sign out everywhere
alter table auth.users add column last_seen_at timestamptz;

alter table login_attempts add column ip text;
alter table login_attempts add column kind text not null default 'login' check (kind in ('login','register'));
create index on login_attempts (ip, at desc);

create table password_resets (
  token_hash text primary key,                            -- sha256 of the token; the token itself is never stored
  user_id    uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);

-- CV parsing now runs in the worker: parsed -> processing -> extracted | failed.
alter table cv_uploads drop constraint cv_uploads_status_check;
alter table cv_uploads add constraint cv_uploads_status_check
  check (status in ('uploaded','parsed','processing','extracted','confirmed','failed'));
alter table cv_uploads add column attempts smallint not null default 0;
alter table cv_uploads add column tried_at timestamptz;     -- failed tries wait 1, then 2 minutes
create index cv_uploads_queue_idx on cv_uploads (created_at) where status = 'parsed';

-- Buttons in the admin panel that ask the worker to do something.
create table worker_tasks (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind in ('crawl_djinni','enrich_djinni','crawl_jooble')),
  created_at  timestamptz not null default now(),
  taken_at    timestamptz
);
create index on worker_tasks (id) where taken_at is null;

create table system_status (                              -- worker heartbeat, last backup
  key   text primary key,
  value jsonb not null default '{}',
  at    timestamptz not null default now()
);

create table admin_log (                                  -- who looked at or changed what
  id       bigint generated always as identity primary key,
  admin_id uuid references auth.users(id) on delete set null,
  action   text not null,
  target   text,
  at       timestamptz not null default now()
);
create index on admin_log (at desc);

-- Access given by an admin for free: an approved order of 0 UAH.
alter table orders drop constraint orders_plan_check;
alter table orders add constraint orders_plan_check check (plan in ('sprint30','copilot_month','gift'));
