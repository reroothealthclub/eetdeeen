-- Eetdeeën: koppeling met Plug&Pay en verkoopoverzicht. Draai NA 01-schema.sql (mag opnieuw).
--
-- Hoe de koppeling werkt:
--   * Plug&Pay stuurt bij elke gebeurtenis een webhook naar de serverfunctie "plugandpay" (Supabase Edge Function).
--   * De functie vertrouwt de inhoud van de webhook NIET: ze gebruikt alleen het ID en haalt de bestelling of
--     het abonnement zelf opnieuw op bij de API van Plug&Pay, met een geheime sleutel die alleen op de server staat.
--   * Alleen het Eetdeeën-product telt. Reroot-producten worden genegeerd en geven nooit toegang.
--   * Elk kwartier controleert de functie bovendien alle Eetdeeën-abonnementen (vangnet voor gemiste webhooks).
--   * We bewaren GEEN betaalgegevens (geen IBAN, geen kaart): alleen e-mail, naam, plan, bedrag en data.

-- 1. Herkomst van een lidmaatschap: met de hand (cadeau, test) of via Plug&Pay ----------------
alter table public.leden add column if not exists bron text not null default 'handmatig'
  check (bron in ('handmatig', 'plugandpay'));
comment on column public.leden.bron is 'handmatig = door de eigenaar ingevoerd, wordt nooit door de koppeling overschreven. plugandpay = beheerd door de koppeling.';

-- 2. Spiegel van de Plug&Pay-abonnementen en -bestellingen (alleen Eetdeeën) -------------------
create table if not exists public.abonnementen (
  pp_id              bigint primary key,           -- abonnement-ID in Plug&Pay
  email              text not null,
  voornaam           text,
  status             text not null,                -- active, cancelled, ended, inactive (Plug&Pay)
  plan               text,                         -- jaar, maand, kwartaal
  bedrag             numeric(10,2),                -- per periode, incl. btw
  proef_actief       boolean not null default false,
  proef_einde        date,
  gestart_op         timestamptz,
  opgezegd_op        timestamptz,
  volgende_betaling  date,
  bron               text,                         -- checkout, upsell, admin...
  modus              text not null default 'live', -- live of test
  bijgewerkt         timestamptz not null default now()
);
create index if not exists abonnementen_email on public.abonnementen (email);

create table if not exists public.bestellingen (
  pp_id          bigint primary key,               -- order-ID in Plug&Pay
  email          text,
  bedrag         numeric(10,2),                    -- incl. btw
  betaalstatus   text,                             -- paid, open, credited, reversed...
  betaald_op     timestamptz,
  eerste         boolean,                          -- eerste bestelling van deze klant
  bron           text,
  modus          text not null default 'live',
  aangemaakt     timestamptz not null default now(),
  bijgewerkt     timestamptz not null default now()
);

create table if not exists public.webhook_log (
  id             bigserial primary key,
  ontvangen      timestamptz not null default now(),
  trigger_type   text,
  object_type    text,
  object_id      text,
  uitkomst       text
);

-- 3. Beheerders: wie het verkoopoverzicht mag zien ------------------------------------------
create table if not exists public.beheerders (
  email text primary key check (email = lower(btrim(email)))
);
comment on table public.beheerders is 'E-mailadressen die het verkoopoverzicht (site/beheer/) mogen zien. Voeg je eigen adres toe in de Table Editor.';

create or replace function public.is_beheerder() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.beheerders b where b.email = lower(btrim(coalesce(auth.jwt() ->> 'email', ''))));
$$;
revoke all on function public.is_beheerder() from public, anon;
grant execute on function public.is_beheerder() to authenticated;

-- 4. Rechten: alleen beheerders lezen, niemand schrijft vanuit de browser ----------------------
alter table public.abonnementen enable row level security;
alter table public.bestellingen enable row level security;
alter table public.webhook_log  enable row level security;
alter table public.beheerders   enable row level security;
revoke all on table public.abonnementen, public.bestellingen, public.webhook_log, public.beheerders from public, anon, authenticated;
grant select on table public.abonnementen, public.bestellingen, public.webhook_log, public.leden to authenticated;
-- de serverfunctie "plugandpay" (service_role) schrijft deze tabellen
grant select, insert, update, delete on table public.abonnementen, public.bestellingen, public.webhook_log, public.beheerders to service_role;
grant usage, select on sequence public.webhook_log_id_seq to service_role;

drop policy if exists "beheerders lezen abonnementen" on public.abonnementen;
create policy "beheerders lezen abonnementen" on public.abonnementen for select to authenticated using ((select public.is_beheerder()));
drop policy if exists "beheerders lezen bestellingen" on public.bestellingen;
create policy "beheerders lezen bestellingen" on public.bestellingen for select to authenticated using ((select public.is_beheerder()));
drop policy if exists "beheerders lezen webhook_log" on public.webhook_log;
create policy "beheerders lezen webhook_log" on public.webhook_log for select to authenticated using ((select public.is_beheerder()));
drop policy if exists "beheerders lezen alle leden" on public.leden;
create policy "beheerders lezen alle leden" on public.leden for select to authenticated using ((select public.is_beheerder()));

-- 5. Verkoopcijfers (alleen live, niet de testbestellingen) ----------------------------------
create or replace view public.verkoop_kpi with (security_invoker = true) as
with a as (select * from public.abonnementen where modus = 'live')
select
  (select count(*) from public.leden l where l.status in ('proef','actief') and (l.geldig_tot is null or l.geldig_tot >= current_date)) as leden_met_toegang,
  count(*) filter (where status = 'active' and proef_actief)                                    as in_proefperiode,
  count(*) filter (where status = 'active' and not proef_actief)                                as betalend,
  count(*) filter (where status = 'active' and not proef_actief and plan = 'jaar')              as betalend_jaar,
  count(*) filter (where status = 'active' and not proef_actief and plan = 'maand')             as betalend_maand,
  coalesce(round(sum(case when status = 'active' and not proef_actief then
      case plan when 'jaar' then bedrag / 12 when 'kwartaal' then bedrag / 3 else bedrag end end), 2), 0) as mrr_eur,
  count(*) filter (where gestart_op >= date_trunc('month', now()))                              as nieuw_deze_maand,
  count(*) filter (where opgezegd_op >= date_trunc('month', now()))                             as opgezegd_deze_maand,
  count(*) filter (where gestart_op < now() - interval '8 days')                                as gestart_ouder_dan_8_dagen,
  count(*) filter (where gestart_op < now() - interval '8 days' and status = 'active' and not proef_actief) as daarvan_betalend,
  (select coalesce(sum(bedrag), 0) from public.bestellingen b where b.modus = 'live' and b.betaalstatus = 'paid'
      and b.betaald_op >= date_trunc('month', now()))                                           as omzet_deze_maand_eur,
  (select coalesce(sum(bedrag), 0) from public.bestellingen b where b.modus = 'live' and b.betaalstatus = 'paid') as omzet_totaal_eur
from a;

create or replace view public.verkoop_per_dag with (security_invoker = true) as
select d::date as dag,
  (select count(*) from public.abonnementen a where a.modus = 'live' and a.gestart_op::date = d::date) as nieuwe_abonnementen,
  (select count(*) from public.abonnementen a where a.modus = 'live' and a.opgezegd_op::date = d::date) as opzeggingen,
  (select coalesce(sum(b.bedrag), 0) from public.bestellingen b where b.modus = 'live' and b.betaalstatus = 'paid' and b.betaald_op::date = d::date) as omzet_eur
from generate_series(current_date - 59, current_date, interval '1 day') d
order by 1;

grant select on public.verkoop_kpi, public.verkoop_per_dag to authenticated;

select 'Plug&Pay-tabellen en verkoopoverzicht klaar.' as uitkomst;
