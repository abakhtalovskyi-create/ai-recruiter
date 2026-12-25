-- Run once on the Supabase project, after the migrations.
-- Private bucket for CV files; only the server (service role) reads and writes it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cv', 'cv', false, 8388608, array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain'])
on conflict (id) do nothing;
-- No storage policies for anon/authenticated: no client access to CVs at all.

-- pg-boss creates its own schema on first worker start; nothing to do here.
