-- HealthNote: база для настоящих аккаунтов и постоянного QR-кода.
-- Supabase → SQL Editor → New query → вставьте весь файл → Run. Повторный запуск ничего не ломает.

-- Одна медкарта на аккаунт.
--   id     — короткий номер карты, он записан в QR-коде и никогда не меняется;
--   card   — всё, что владелец ввёл (видит только он сам);
--   public — только поля, которые владелец разрешил показывать; их видит тот, кто сканирует QR-код.
create table if not exists public.cards (
  id         text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  owner      uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  card       jsonb not null default '{}'::jsonb,
  public     jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.cards enable row level security;

-- Владелец может читать, создавать, менять и удалять только свою карту.
drop policy if exists "cards: owner reads"   on public.cards;
drop policy if exists "cards: owner inserts" on public.cards;
drop policy if exists "cards: owner updates" on public.cards;
drop policy if exists "cards: owner deletes" on public.cards;
create policy "cards: owner reads"   on public.cards for select to authenticated using (owner = (select auth.uid()));
create policy "cards: owner inserts" on public.cards for insert to authenticated with check (owner = (select auth.uid()));
create policy "cards: owner updates" on public.cards for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "cards: owner deletes" on public.cards for delete to authenticated using (owner = (select auth.uid()));

-- Права на таблицу: гости не имеют доступа, вошедший пользователь может читать, создавать и удалять (правила выше оставляют ему только свою карту).
-- Номер карты задаёт сервер, владелец его поменять не может: менять разрешено только содержимое.
revoke all on public.cards from anon, authenticated;
grant select, insert, delete on public.cards to authenticated;
grant update (card, public, updated_at) on public.cards to authenticated;

-- Тот, кто сканирует QR-код, получает только разрешённые поля одной карты по её номеру.
-- Список всех карт так получить нельзя.
create or replace function public.get_card(card_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select c.public from public.cards c where c.id = card_id;
$$;

revoke all on function public.get_card(text) from public;
grant execute on function public.get_card(text) to anon, authenticated;

-- Сменить QR-код: карточке выдаётся новый номер, старый код (на браслете, на распечатках) перестаёт её открывать.
-- Менять номер напрямую владелец не может (см. права выше), только через эту функцию и только у своей карты.
create or replace function public.regenerate_card_id()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  update public.cards set id = new_id, updated_at = now() where owner = auth.uid();
  if not found then
    raise exception 'no card' using errcode = 'P0002';
  end if;
  return new_id;
end;
$$;

revoke all on function public.regenerate_card_id() from public, anon;
grant execute on function public.regenerate_card_id() to authenticated;

-- Удалить аккаунт: пользователь удаляет себя сам, медкарта удаляется вместе с ним (on delete cascade).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
