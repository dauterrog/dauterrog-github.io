-- Fresh project; no destructive changes to existing applications.
begin;
create table if not exists public.applications (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null check(length(btrim(name)) between 1 and 120 and length(name)<=120),
  contact text not null check(length(btrim(contact)) between 1 and 200 and length(contact)<=200),
  products text not null check(length(btrim(products)) between 1 and 2000 and length(products)<=2000),
  tariff text not null check(tariff in ('mini-main','mini-low','standard-main','standard-low','storage','single')),
  weeks integer not null check(weeks between 4 and 520),
  status text not null default 'Новая' check(status in ('Новая','В работе','Подтверждена','Отклонена')),
  consent_given boolean not null default false,
  consent_at timestamptz default now(),
  submission_id uuid not null default gen_random_uuid() constraint applications_submission_id_key unique
);
create table if not exists public.application_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.applications enable row level security;
alter table public.application_admins enable row level security;
revoke all on public.applications, public.application_admins from public, anon, authenticated;
revoke all on sequence public.applications_id_seq from public, anon, authenticated;
grant usage on sequence public.applications_id_seq to anon;
grant insert(name,contact,products,tariff,weeks,consent_given,submission_id) on public.applications to anon;
grant select, update(status) on public.applications to authenticated;
grant select(user_id) on public.application_admins to authenticated;

drop policy if exists submit on public.applications;
create policy submit on public.applications for insert to anon
  with check (status='Новая' and consent_given and consent_at is not null);
drop policy if exists admin_self on public.application_admins;
create policy admin_self on public.application_admins for select to authenticated
  using (user_id=(select auth.uid()));
drop policy if exists admin_read on public.applications;
create policy admin_read on public.applications for select to authenticated
  using ((select auth.uid()) in (select user_id from public.application_admins));
drop policy if exists admin_update on public.applications;
create policy admin_update on public.applications for update to authenticated
  using ((select auth.uid()) in (select user_id from public.application_admins))
  with check ((select auth.uid()) in (select user_id from public.application_admins));
commit;

-- After creating the administrator in Authentication > Users, run separately:
-- insert into public.application_admins(user_id) values ('ADMIN_USER_UUID');
-- Only existing Auth users can be added; never grant access to public sign-ups.
