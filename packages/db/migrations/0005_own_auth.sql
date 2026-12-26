-- Self-hosted auth: our own users table instead of Supabase Auth.
-- auth.users / auth.uid() already exist (created by the migration runner); add what login needs.
alter table auth.users add column if not exists email text;
alter table auth.users add column if not exists password_hash text;
alter table auth.users add column if not exists created_at timestamptz not null default now();
create unique index if not exists users_email_key on auth.users (lower(email));

create table login_attempts (
  email text not null,
  at    timestamptz not null default now()
);
create index on login_attempts (email, at desc);
