-- Company career pages on Recruitee, Teamtailor and Workable.
alter table boards drop constraint boards_source_check;
alter table boards add constraint boards_source_check
  check (source in ('greenhouse','lever','ashby','recruitee','teamtailor','workable','djinni','dou','jooble','himalayas','remoteok','jobicy','remotive','arbeitnow'));
