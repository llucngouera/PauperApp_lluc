-- Pauper · base de dades al núvol (Supabase)
-- Enganxa tot aquest fitxer a Supabase → SQL Editor → New query → Run.
-- Es pot tornar a executar sense perdre dades.

-- 1) Les dades de l'app: una fila per usuari amb tot el contingut (tornejos, plans, partides).
create table if not exists public.app_state (
  user_id    uuid primary key default auth.uid() references auth.users on delete cascade,
  data       jsonb       not null,
  rev        bigint      not null default 1,   -- puja +1 a cada desat; serveix per detectar conflictes
  updated_at timestamptz not null default now(),
  device     text
);

-- 2) Historial: còpies antigues (com a màxim una cada 10 minuts, es guarden les 200 últimes).
create table if not exists public.app_state_history (
  id       bigint generated always as identity primary key,
  user_id  uuid        not null references auth.users on delete cascade,
  rev      bigint      not null,
  data     jsonb       not null,
  saved_at timestamptz not null default now()
);
create index if not exists app_state_history_user on public.app_state_history (user_id, id desc);

-- 3) Seguretat: cada usuari només veu les seves dades.
alter table public.app_state enable row level security;
alter table public.app_state_history enable row level security;

drop policy if exists "llegir les meves dades" on public.app_state;
create policy "llegir les meves dades" on public.app_state
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "llegir el meu historial" on public.app_state_history;
create policy "llegir el meu historial" on public.app_state_history
  for select to authenticated using (auth.uid() = user_id);
-- (No hi ha permís per escriure directament: només es pot escriure amb la funció de sota.)
-- Els projectes nous de Supabase no donen permisos de lectura per defecte: els donem només als usuaris que han entrat.
grant select on public.app_state, public.app_state_history to authenticated;
revoke all on public.app_state, public.app_state_history from anon;

-- 4) Desar: només desa si ningú altre ha desat entremig (p_base = l'última versió que coneix el mòbil).
create or replace function public.push_state(p_data jsonb, p_base bigint, p_device text default null)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  uid   uuid := auth.uid();
  cur   public.app_state%rowtype;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;

  select * into cur from public.app_state where user_id = uid for update;

  if not found then
    insert into public.app_state (user_id, data, rev, device) values (uid, p_data, 1, p_device);
    return 1;
  end if;

  if cur.rev <> p_base then
    raise exception 'conflict: server rev %', cur.rev;
  end if;

  -- guarda la versió anterior a l'historial si fa més de 10 minuts de l'última còpia
  if not exists (
    select 1 from public.app_state_history
    where user_id = uid and saved_at > now() - interval '10 minutes'
  ) then
    insert into public.app_state_history (user_id, rev, data, saved_at)
    values (uid, cur.rev, cur.data, cur.updated_at);
    delete from public.app_state_history
    where user_id = uid
      and id not in (select id from public.app_state_history where user_id = uid order by id desc limit 200);
  end if;

  update public.app_state
     set data = p_data, rev = cur.rev + 1, updated_at = now(), device = p_device
   where user_id = uid;
  return cur.rev + 1;
end;
$$;

revoke all on function public.push_state(jsonb, bigint, text) from public, anon;
grant execute on function public.push_state(jsonb, bigint, text) to authenticated;

-- ============================================================
-- 5) Partides online (Endstep): una fila per partida, amb el GAME LOG sencer.
--    Es poden afegir des de l'app (enganxant el log) o des d'un xat de Claude amb el connector de Supabase.
--    L'app llegeix el log i omple la resta de columnes (deck, rival, resultat...).
create table if not exists public.online_games (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),   -- quan s'ha desat (els logs no porten data)
  log        text not null,
  log_hash   text generated always as (md5(log)) stored,
  parser     int,            -- versió del lector de l'app que l'ha llegit (null = encara per llegir)
  me_name    text,           -- el teu nom a Endstep
  opp_name   text,           -- nom del rival
  deck       text,           -- 'spy' (Spy Combo) o 'storm' (Cycle Storm)
  opp_arch   text,           -- arquetip del rival
  arch_auto  boolean,        -- true = arquetip endevinat per l'app (pot fallar)
  result     text,           -- 'W' guanyada · 'L' perduda · 'D' empat
  start      text,           -- 'play' jugant · 'draw' robant
  mull_me    int,
  mull_opp   int,
  turns      int,
  life_me    int,
  life_opp   int,
  my_cards   text[],         -- cartes que has jugat
  opp_cards  text[],         -- cartes del rival que s'han vist
  note       text,
  locked     text[] not null default '{}',  -- camps que has corregit a mà (l'app no els torna a calcular)
  unique (user_id, log_hash)                -- la mateixa partida no es desa dues vegades
);
create index if not exists online_games_user on public.online_games (user_id, created_at);

-- Enfrontament (Bo3) d'Endstep: les omple l'extensió de Chrome (null = partida enganxada a mà).
alter table public.online_games add column if not exists match_id  text;  -- id de l'enfrontament a Endstep
alter table public.online_games add column if not exists game_no   int;   -- joc 1, 2 o 3
alter table public.online_games add column if not exists match_res text;  -- resultat del matx segons Endstep: W, L o D

alter table public.online_games enable row level security;
drop policy if exists "les meves partides online" on public.online_games;
create policy "les meves partides online" on public.online_games
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.online_games to authenticated;
revoke all on public.online_games from anon;