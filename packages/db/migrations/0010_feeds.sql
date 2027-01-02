-- Job sites with open feeds of everybody's jobs. Which of them are read is decided in the worker:
-- Remotive and Arbeitnow only once their owners agree (FEEDS_AGREED).
alter table boards drop constraint boards_source_check;
alter table boards add constraint boards_source_check
  check (source in ('greenhouse','lever','ashby','djinni','dou','jooble','himalayas','remoteok','jobicy','remotive','arbeitnow'));
insert into boards (source, board, company) values
  ('himalayas','himalayas',null), ('remoteok','remoteok',null), ('jobicy','jobicy',null), ('remotive','remotive',null), ('arbeitnow','arbeitnow',null)
  on conflict do nothing;

alter table worker_tasks drop constraint worker_tasks_kind_check;
alter table worker_tasks add constraint worker_tasks_kind_check check (kind in ('crawl_djinni','enrich_djinni','crawl_jooble','crawl_boards','crawl_feeds'));
