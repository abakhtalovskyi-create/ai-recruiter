-- Our own auth schema. Created by migrate() on a new database; columns come in 0005 and 0006.
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
