-- One site for every country: each person has a language, a time zone and a country,
-- an order has a currency and a payment provider, and jobs come from company boards too.

alter table auth.users add column locale  text;            -- null: not chosen, English
alter table auth.users add column tz      text;            -- IANA name, for letters and the morning list
alter table auth.users add column country text;            -- ISO-2, where the person lives
update auth.users set locale = 'uk', tz = 'Europe/Kyiv', country = 'UA';

alter table orders rename column amount_uah to amount;
alter table orders alter column amount type double precision;
alter table orders rename column refund_uah to refunded;
alter table orders alter column refunded type double precision;
alter table orders add column currency text not null default 'UAH' check (currency ~ '^[A-Z]{3}$');
alter table orders add column provider text not null default 'wayforpay' check (provider in ('wayforpay','paddle'));
create index orders_provider_id on orders (provider, provider_id);

alter table refund_requests rename column amount_uah to amount;
alter table refund_requests alter column amount type double precision;
alter table refund_requests add column sent_at timestamptz; -- sent to the provider, which has yet to agree

alter table subscriptions add column provider text not null default 'wayforpay' check (provider in ('wayforpay','paddle'));
alter table subscriptions add column provider_id text;      -- Paddle's own id of the subscription
create unique index subscriptions_provider_id on subscriptions (provider_id) where provider_id is not null;

alter table worker_tasks drop constraint worker_tasks_kind_check;
alter table worker_tasks add constraint worker_tasks_kind_check check (kind in ('crawl_djinni','enrich_djinni','crawl_jooble','crawl_boards'));
