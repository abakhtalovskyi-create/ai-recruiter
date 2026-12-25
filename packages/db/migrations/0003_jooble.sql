-- Jooble (official API, partner key) as a second source for roles beyond development.
alter table boards drop constraint boards_source_check;
alter table boards add constraint boards_source_check
  check (source in ('greenhouse','lever','ashby','djinni','dou','jooble'));
insert into boards (source, board, company) values ('jooble','jooble',null) on conflict do nothing;

alter table crawl_queries drop constraint crawl_queries_source_check;
alter table crawl_queries add constraint crawl_queries_source_check check (source in ('djinni','dou','jooble'));
insert into crawl_queries (source, query, pages) values
  ('jooble','python developer',3), ('jooble','frontend developer',3), ('jooble','qa engineer',3),
  ('jooble','product manager',3), ('jooble','project manager',3), ('jooble','бізнес-аналітик',3),
  ('jooble','data analyst',3), ('jooble','ui/ux дизайнер',3), ('jooble','graphic designer',3),
  ('jooble','маркетолог',3), ('jooble','smm',3), ('jooble','копірайтер',3),
  ('jooble','recruiter',3), ('jooble','customer support',3), ('jooble','sales manager',3);
