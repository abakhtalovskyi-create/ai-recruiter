-- Languages besides English the person can work in (ISO 639-1). Null: not asked yet.
alter table profiles add column languages text[];
