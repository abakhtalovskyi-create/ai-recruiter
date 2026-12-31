-- Subscription: three free letters, a month that renews itself, three months in one payment.
alter table orders drop constraint orders_plan_check;
alter table orders add constraint orders_plan_check check (plan in ('sprint30','copilot_month','months_3','gift'));

-- Accounting has to outlive the account: a payment stays, the person behind it does not.
alter table orders alter column user_id drop not null;
alter table orders drop constraint orders_user_id_fkey;
alter table orders add constraint orders_user_id_fkey foreign key (user_id) references profiles(user_id) on delete set null;

-- One row per recurring payment. The id is the reference of its first order: WayForPay knows the rule by it.
create table subscriptions (
  id             text primary key,
  user_id        uuid references profiles(user_id) on delete set null,
  status         text not null default 'active' check (status in ('active','stopping','stopped','ended')),
  next_charge_at timestamptz,
  card           text,                                    -- masked by the bank, e.g. 41****8217
  created_at     timestamptz not null default now(),
  stop_asked_at  timestamptz,
  failed_at      timestamptz,                             -- the last renewal was declined
  reminded_for   timestamptz,                             -- the charge we have already warned about
  checked_at     timestamptz
);
create unique index subscriptions_one_live on subscriptions (user_id) where status in ('active','stopping');
create index on subscriptions (next_charge_at) where status in ('active','stopping','stopped');
alter table subscriptions enable row level security;
create policy own_subscriptions on subscriptions for select using (user_id = auth.uid());

alter table orders add column subscription_id text references subscriptions(id) on delete set null;
alter table orders add column job_id text;                -- the vacancy they came from: we bring them back to it
alter table orders add column renews boolean not null default false;
alter table orders add column starts_at timestamptz;
alter table orders add column card text;
alter table orders add column refund_uah integer;         -- how much was sent back
alter table orders add column refunded_at timestamptz;

create table refund_requests (
  id         bigint generated always as identity primary key,
  order_id   text not null references orders(id) on delete cascade,
  amount_uah integer not null,
  reason     text not null check (reason in ('first_14_days','found_job','charged_after_stop','other')),
  created_at timestamptz not null default now(),
  done_at    timestamptz,
  unique (order_id, reason)
);

-- A letter written on the free allowance. Letters under a subscription or by the plain template do not count.
alter table drafts add column free boolean not null default false;

-- Mail waiting to be sent. The body goes away once it is sent: it may hold a one-time link.
create table mails (
  id         bigint generated always as identity primary key,
  user_id    uuid references auth.users(id) on delete cascade,
  address    text not null,
  kind       text not null,
  subject    text not null,
  body       text,
  once_key   text unique,                                 -- the same news is never sent twice
  send_after timestamptz not null default now(),
  sent_at    timestamptz,
  attempts   smallint not null default 0,
  error      text,
  created_at timestamptz not null default now()
);
create index mails_queue_idx on mails (send_after) where sent_at is null and attempts < 5;

alter table login_attempts drop constraint login_attempts_kind_check;
alter table login_attempts add constraint login_attempts_kind_check check (kind in ('login','register','reset'));

-- A view counter was once read as the year of publication ("7 December 1195").
update jobs set published_at = null where published_at < now() - interval '4 years';
