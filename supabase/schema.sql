-- HealthNote: постоянные карточки для браслетов.
-- Выполните этот файл целиком в Supabase: SQL Editor → New query → Run.
-- Повторный запуск безопасен.
--
-- Как это устроено:
--   * у каждого пользователя одна карточка с коротким постоянным ID (10 символов);
--     QR-код на браслете ведёт на …/#c-<ID> и не меняется, когда меняются данные;
--   * data   — вся медкарта, видит и меняет только владелец;
--   * public — только то, что владелец разрешил показывать по QR-коду;
--   * прочитать public можно только функцией get_card(ID): список всех карточек
--     получить нельзя, перебрать ID практически невозможно (31^10 вариантов);
--   * rotate_card_id() выдаёт новый ID, если браслет потерян: старый QR перестаёт работать.

-- 10 символов без похожих друг на друга 0/o, 1/l/i.
create or replace function public.new_card_id() returns text
language plpgsql volatile set search_path = '' as $$
declare
  abc constant text := '23456789abcdefghjkmnpqrstuvwxyz';
  b bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  out text := '';
begin
  for i in 0..9 loop
    out := out || substr(abc, (get_byte(b, i) % 31) + 1, 1);
  end loop;
  return out;
end $$;

create table if not exists public.cards (
  id         text primary key default public.new_card_id()
             check (id ~ '^[2-9a-hjkmnp-z]{10}$'),
  owner      uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb check (octet_length(data::text)   < 8000),
  public     jsonb not null default '{}'::jsonb check (octet_length(public::text) < 8000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.cards_touch() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists cards_touch on public.cards;
create trigger cards_touch before update on public.cards
for each row execute function public.cards_touch();

-- Доступ: владелец работает только со своей строкой и не может поменять id или owner.
alter table public.cards enable row level security;
revoke all on public.cards from anon, authenticated;
grant select, delete on public.cards to authenticated;
grant insert (data, public) on public.cards to authenticated;
grant update (data, public) on public.cards to authenticated;

drop policy if exists "own card: read"   on public.cards;
drop policy if exists "own card: create" on public.cards;
drop policy if exists "own card: change" on public.cards;
drop policy if exists "own card: delete" on public.cards;
create policy "own card: read"   on public.cards for select to authenticated using (owner = auth.uid());
create policy "own card: create" on public.cards for insert to authenticated with check (owner = auth.uid());
create policy "own card: change" on public.cards for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy "own card: delete" on public.cards for delete to authenticated using (owner = auth.uid());

-- То, что видит человек, отсканировавший QR-код. Только поле public одной карточки.
create or replace function public.get_card(card_id text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select c.public || jsonb_build_object('updated', c.updated_at)
  from public.cards c
  where c.id = lower(card_id);
$$;

-- Браслет потерян: выдать карточке новый ID. Старый QR-код сразу перестаёт открываться.
create or replace function public.rotate_card_id() returns text
language sql volatile security definer set search_path = '' as $$
  update public.cards set id = public.new_card_id()
  where owner = auth.uid()
  returning id;
$$;

revoke all on function public.get_card(text)     from public;
revoke all on function public.rotate_card_id()   from public;
revoke all on function public.new_card_id()      from public;
grant execute on function public.get_card(text)   to anon, authenticated;
grant execute on function public.rotate_card_id() to authenticated;
grant execute on function public.new_card_id()    to authenticated;
