-- The way from needing a job to the first day at it. 0010 belongs to another branch.
create table journeys (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(user_id) on delete cascade,
  status      text not null default 'talk' check (status in ('talk','active','found','claimed','replaced')),
  need        jsonb not null,                             -- answers of the first talk
  role        text,                                       -- the direction chosen
  changed     boolean not null default false,             -- it is another occupation than before
  width       jsonb,                                      -- how wide the search was at the start
  term_weeks  smallint,
  started_at  timestamptz,
  due_at      timestamptz,                                -- moves only by the days on pause
  paused_at   timestamptz,
  paused_days double precision not null default 0,
  -- The money-back promise: what exactly was promised, kept as it was on that day.
  guaranteed  boolean not null default false,
  terms       jsonb,
  covers_from timestamptz,                                -- payments for access after this moment are returned
  ended_at    timestamptz,
  created_at  timestamptz not null default now(),
  check (status <> 'active' or (role is not null and term_weeks is not null and started_at is not null and due_at is not null)),
  check (not guaranteed or (terms is not null and covers_from is not null))
);
create unique index journeys_one_live on journeys (user_id) where status in ('talk','active');

create table journey_weeks (
  journey_id uuid not null references journeys(id) on delete cascade,
  n          smallint not null,
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  target     smallint not null default 5,                 -- fewer when we had fewer to show
  step       text not null,
  step_note  text,                                        -- what the person says they did
  step_at    timestamptz,
  primary key (journey_id, n)
);

alter table journeys enable row level security;
alter table journey_weeks enable row level security;
create policy own_journeys on journeys for select using (user_id = auth.uid());
create policy own_journey_weeks on journey_weeks for select using (exists (select 1 from journeys j where j.id = journey_id and j.user_id = auth.uid()));

alter table refund_requests drop constraint refund_requests_reason_check;
alter table refund_requests add constraint refund_requests_reason_check check (reason in ('first_14_days','found_job','charged_after_stop','guarantee','other'));
