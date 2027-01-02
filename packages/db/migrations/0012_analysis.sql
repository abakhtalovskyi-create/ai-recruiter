-- The deep read of a person by Claude: a queue and its results in one table.
create table analyses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(user_id) on delete cascade,
  status     text not null default 'waiting' check (status in ('waiting','busy','done','failed')),
  basis      text not null,                               -- hash of the answers and facts it was asked with
  result     jsonb,
  attempts   smallint not null default 0,
  tried_at   timestamptz,
  error      text,
  created_at timestamptz not null default now(),
  done_at    timestamptz,
  check (status <> 'done' or result is not null)
);
create unique index analyses_one_open on analyses (user_id) where status in ('waiting','busy');
create index on analyses (user_id, created_at desc);
alter table analyses enable row level security;
create policy own_analyses on analyses for select using (user_id = auth.uid());
