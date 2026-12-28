begin;
alter table public.applications add column if not exists consent_given boolean not null default false;
alter table public.applications add column if not exists consent_at timestamptz;
alter table public.applications alter column consent_at set default now();
alter table public.applications add column if not exists submission_id uuid not null default gen_random_uuid();
alter table public.applications add constraint applications_submission_id_key unique(submission_id);
grant insert(consent_given,submission_id) on public.applications to anon;
drop policy if exists submit on public.applications;
create policy submit on public.applications for insert to anon
with check (status='Новая' and consent_given and consent_at is not null);
commit;
