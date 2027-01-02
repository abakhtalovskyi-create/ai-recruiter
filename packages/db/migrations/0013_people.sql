-- People the person knows and where they work: an introduction goes round the queue.
-- A first name is enough. Seen by nobody but the person, never sent to a model, deleted with the account.
create table acquaintances (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(user_id) on delete cascade,
  name       text not null check (length(name) between 1 and 80),
  company    text not null check (length(company) between 1 and 120),
  known_from text not null default 'worked' check (known_from in ('worked','studied','friend','met')),
  status     text not null default 'new' check (status in ('new','asked','helped','no')),
  asked_at   timestamptz,
  job_id     text references jobs(id) on delete set null,  -- what they were asked about
  created_at timestamptz not null default now()
);
create unique index acquaintances_once on acquaintances (user_id, lower(name), lower(company));
alter table acquaintances enable row level security;
create policy own_acquaintances on acquaintances for select using (user_id = auth.uid());
