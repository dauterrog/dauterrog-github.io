begin;
drop policy if exists submit on public.applications;
create policy submit on public.applications for insert to anon
with check (
  status='Новая'
  and name='ТЕСТ — заявка'
  and contact='TEST-CONTACT'
  and products='Вымышленные изделия для проверки'
);
commit;
