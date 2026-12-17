-- Eetdeeën: database voor het ledendeel (Supabase, project "eetdeeen", EU-regio).
-- Plak dit hele bestand in Supabase > SQL Editor > New query en klik Run. Je mag het opnieuw draaien.
--
-- Hoe de beveiliging werkt:
--   * Leden loggen in via Supabase Auth (e-mail + code). Inloggen alleen geeft nog niets.
--   * De tabel "leden" bepaalt wie toegang heeft. Alleen de eigenaar vult die in (Table Editor),
--     later een serverfunctie die meldingen van Plug&Pay controleert.
--   * De tabel "recepten" is afgeschermd met rijbeveiliging (RLS): de database geeft recepten
--     alleen terug aan een ingelogde persoon met een actief lidmaatschap.
--   * Een Reroot-account of Reroot-abonnement geeft nooit toegang: dit is een apart project
--     met een eigen ledentabel.

-- 1. Tabellen -----------------------------------------------------------------------------
create table if not exists public.leden (
  email                 text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  status                text not null check (status in ('proef', 'actief', 'gestopt')),
  plan                  text check (plan in ('jaar', 'maand')),
  geldig_tot            date,              -- leeg = geldig zolang de status proef of actief is
  plugandpay_bestelling text,              -- bestelnummer uit Plug&Pay, ter controle
  notitie               text,
  aangemaakt            timestamptz not null default now(),
  gewijzigd             timestamptz not null default now()
);
comment on table public.leden is 'Wie toegang heeft tot de leden-app. Alleen door de eigenaar of de serverfunctie aan te passen.';

create table if not exists public.recepten (
  id        text primary key,
  volgorde  integer not null,
  data      jsonb not null
);
comment on table public.recepten is 'Alle recepten van de leden-app. Alleen leesbaar voor actieve leden (RLS).';

create or replace function public.zet_gewijzigd() returns trigger
language plpgsql set search_path = '' as $$
begin new.gewijzigd := now(); return new; end $$;

drop trigger if exists leden_gewijzigd on public.leden;
create trigger leden_gewijzigd before update on public.leden
  for each row execute function public.zet_gewijzigd();

-- 2. Rechten: eerst alles dicht, dan alleen lezen voor ingelogde gebruikers -------------------
alter table public.leden    enable row level security;
alter table public.recepten enable row level security;

revoke all on table public.leden, public.recepten from public, anon, authenticated;
grant select on table public.recepten to authenticated;
grant select on table public.leden    to authenticated;   -- alleen je eigen rij, zie policy
-- de serverfunctie (service_role) beheert leden en recepten; nodig als automatische API-rechten uit staan
grant select, insert, update, delete on table public.leden, public.recepten to service_role;

-- 3. Is de ingelogde persoon een actief lid? ------------------------------------------------
create or replace function public.is_lid() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.leden l
    where l.email = lower(btrim(coalesce(auth.jwt() ->> 'email', '')))
      and l.status in ('proef', 'actief')
      and (l.geldig_tot is null or l.geldig_tot >= current_date)
  );
$$;
revoke all on function public.is_lid() from public, anon;
grant execute on function public.is_lid() to authenticated;

-- 4. Regels per rij -------------------------------------------------------------------------
drop policy if exists "actieve leden lezen recepten" on public.recepten;
create policy "actieve leden lezen recepten" on public.recepten
  for select to authenticated
  using ((select public.is_lid()));

drop policy if exists "eigen lidmaatschap lezen" on public.leden;
create policy "eigen lidmaatschap lezen" on public.leden
  for select to authenticated
  using (email = lower(btrim(coalesce(auth.jwt() ->> 'email', ''))));

-- Er zijn bewust GEEN policies voor insert, update of delete: vanuit de website kan niemand
-- zichzelf lid maken of recepten wijzigen.

select 'Schema klaar. Draai nu 02-plugandpay.sql, 03-recepten.sql en daarna 04-test.sql.' as uitkomst;
