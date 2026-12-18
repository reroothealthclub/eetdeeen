-- Eetdeeën: de weekmail. Draai NA 01-schema.sql en 02-plugandpay.sql (mag opnieuw).
--
-- Hoe het werkt:
--   * Een lid zet op de ledenpagina de weekmail aan en kiest haar basis: doel (of geen), personen, wat ze niet eet
--     en op welke dag de mail komt. Dat staat in "weekmail". Er staat geen gewicht of vetpercentage in, alleen het dagdoel.
--   * Elk uur roept Supabase de serverfunctie "weekmail" aan. Die stuurt alleen naar actieve leden van wie het
--     die dag 8 uur is (Brusselse tijd) en die voor die week nog geen mail kregen. Vaker aanroepen kan dus geen kwaad.
--   * Het menu uit de mail wordt bewaard in "weekmenus", zodat de ledenpagina precies hetzelfde menu toont.
--   * Uitschrijven kan met één klik via de link in de mail (geheim token per lid), of op de ledenpagina.

-- 1. Voorkeuren per lid -----------------------------------------------------------------------
create table if not exists public.weekmail (
  email         text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  aan           boolean not null default true,
  naam          text check (char_length(naam) <= 40),
  doel          jsonb,                                        -- null = zonder dagdoel; anders {type,kcal,eiw,kh,vet}
  personen      integer not null default 2 check (personen between 1 and 6),
  excl          text[] not null default '{}' check (excl <@ array['vlees','vis','varken','noten']),
  dag           integer not null default 6 check (dag between 0 and 6),   -- 0 = maandag ... 6 = zondag
  token         uuid not null default gen_random_uuid() unique,
  laatst_week   date,                                         -- maandag van de laatst verstuurde week
  aangemaakt    timestamptz not null default now(),
  gewijzigd     timestamptz not null default now(),
  constraint doel_vorm check (doel is null or (
    jsonb_typeof(doel) = 'object' and (doel->>'type')::int between 0 and 2
    and (doel->>'kcal')::int between 1000 and 4500 and (doel->>'eiw')::int between 40 and 300
    and (doel->>'kh')::int between 50 and 600 and (doel->>'vet')::int between 20 and 200))
);
comment on table public.weekmail is 'Weekmail-voorkeuren per lid. Geen gewicht of vetpercentage, alleen het dagdoel.';

drop trigger if exists weekmail_gewijzigd on public.weekmail;
create trigger weekmail_gewijzigd before update on public.weekmail
  for each row execute function public.zet_gewijzigd();

-- 2. Het verstuurde menu, zodat de site hetzelfde toont ------------------------------------------
create table if not exists public.weekmenus (
  email      text not null,
  week       date not null,                 -- maandag
  plan       jsonb not null,                -- 7 dagen: {o,l,d,s: {id,f}}
  verstuurd  timestamptz not null default now(),
  primary key (email, week)
);

-- 3. Rechten ----------------------------------------------------------------------------------
alter table public.weekmail  enable row level security;
alter table public.weekmenus enable row level security;
revoke all on table public.weekmail, public.weekmenus from public, anon, authenticated;
grant select, insert, update, delete on table public.weekmail, public.weekmenus to service_role;

-- Een lid mag alleen haar eigen voorkeuren zien en aanpassen, en alleen als ze lid is.
-- Het token en "laatst_week" kan ze niet zelf zetten.
grant select on table public.weekmail to authenticated;
grant insert (email, aan, naam, doel, personen, excl, dag) on table public.weekmail to authenticated;
grant update (aan, naam, doel, personen, excl, dag) on table public.weekmail to authenticated;
grant select on table public.weekmenus to authenticated;

drop policy if exists "eigen weekmail lezen" on public.weekmail;
create policy "eigen weekmail lezen" on public.weekmail for select to authenticated
  using (email = lower(btrim(coalesce(auth.jwt() ->> 'email', ''))));
drop policy if exists "eigen weekmail maken" on public.weekmail;
create policy "eigen weekmail maken" on public.weekmail for insert to authenticated
  with check (email = lower(btrim(coalesce(auth.jwt() ->> 'email', ''))) and (select public.is_lid()));
drop policy if exists "eigen weekmail wijzigen" on public.weekmail;
create policy "eigen weekmail wijzigen" on public.weekmail for update to authenticated
  using (email = lower(btrim(coalesce(auth.jwt() ->> 'email', ''))))
  with check (email = lower(btrim(coalesce(auth.jwt() ->> 'email', ''))) and (select public.is_lid()));
drop policy if exists "eigen weekmenus lezen" on public.weekmenus;
create policy "eigen weekmenus lezen" on public.weekmenus for select to authenticated
  using (email = lower(btrim(coalesce(auth.jwt() ->> 'email', ''))));

-- 4. Elk uur de serverfunctie aanroepen (pg_cron + pg_net, gratis in Supabase) ----------------------
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('eetdeeen-weekmail') where exists (select 1 from cron.job where jobname = 'eetdeeen-weekmail');
select cron.schedule('eetdeeen-weekmail', '5 * * * *', $$
  select net.http_post(
    url := 'https://tzlxgsgnwrzvbxgfvhzd.supabase.co/functions/v1/weekmail?actie=ronde',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);
$$);

select 'Weekmail klaar: tabellen, rechten en uurlijkse ronde staan.' as uitkomst;
