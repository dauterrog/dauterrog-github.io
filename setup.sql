create table public.applications (id bigint generated always as identity primary key, created_at timestamptz not null default now(), name text not null check(length(name) between 1 and 120), contact text not null check(length(contact) between 1 and 200), products text not null check(length(products) between 1 and 2000), tariff text not null check(tariff in ('mini-main','mini-low','standard-main','standard-low','storage','single')), weeks integer not null check(weeks between 4 and 520), status text not null default 'Новая' check(status in ('Новая','В работе','Подтверждена','Отклонена')));
alter table public.applications enable row level security;
revoke all on public.applications from anon, authenticated;
grant insert(name,contact,products,tariff,weeks) on public.applications to anon;
grant select, update(status) on public.applications to authenticated;
create policy submit on public.applications for insert to anon with check (status='Новая');
-- Replace UUID with the ID of your administrator in Authentication > Users.
create policy admin_read on public.applications for select to authenticated using (auth.uid() = '00000000-0000-0000-0000-000000000000'::uuid);
create policy admin_update on public.applications for update to authenticated using (auth.uid() = '00000000-0000-0000-0000-000000000000'::uuid) with check (auth.uid() = '00000000-0000-0000-0000-000000000000'::uuid);
