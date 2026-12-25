-- Sprints 4-6: application drafts, tracker with reminders, payments in UAH.

alter table applications drop constraint applications_channel_check;
alter table applications add constraint applications_channel_check
  check (channel in ('extension','referral','direct_email','manual','djinni','jooble'));
alter table applications add column status_changed_at timestamptz not null default now();
alter table applications add column remind_at timestamptz;          -- next follow-up nudge
alter table applications add column notes text;
create index applications_remind_idx on applications (remind_at) where remind_at is not null;

-- Drafts are kept per job so regenerating is cheap and the user can edit before sending.
create table drafts (
  user_id    uuid not null references profiles(user_id) on delete cascade,
  job_id     text not null references jobs(id) on delete cascade,
  draft      jsonb not null,                              -- core Draft: headline, cvLines, message, dropped, source
  created_at timestamptz not null default now(),
  primary key (user_id, job_id)
);
alter table drafts enable row level security;
create policy own_drafts on drafts for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Payments (WayForPay). One row per order; access is derived from paid orders.
create table orders (
  id          text primary key,                           -- our orderReference
  user_id     uuid not null references profiles(user_id) on delete cascade,
  plan        text not null check (plan in ('sprint30','copilot_month')),
  amount_uah  integer not null,
  status      text not null default 'created' check (status in ('created','approved','declined','refunded','expired')),
  provider_id text,
  created_at  timestamptz not null default now(),
  paid_at     timestamptz,
  access_until timestamptz
);
create index on orders (user_id, access_until desc);
alter table orders enable row level security;
create policy own_orders on orders for select using (user_id = auth.uid());

alter table coach_weeks add column sent_at timestamptz;
