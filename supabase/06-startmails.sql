-- Eetdeeën: startmails in de eerste week van een nieuw lid (dag 1, 3 en 5). Draai NA 05-weekmail.sql (mag opnieuw).
--
-- De serverfunctie "weekmail" stuurt ze mee in haar uurlijkse ronde, vanaf 9 uur Brusselse tijd.
-- Alleen naar leden met status proef of actief, op basis van de datum waarop ze in "leden" kwamen.
-- Uitschrijven kan met één klik onderaan de mail (geheim token per lid).

create table if not exists public.startmails (
  email       text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  token       uuid not null default gen_random_uuid() unique,
  uit         boolean not null default false,
  d1          timestamptz,
  d3          timestamptz,
  d5          timestamptz,
  aangemaakt  timestamptz not null default now()
);
comment on table public.startmails is 'Welke startmails (dag 1, 3, 5) een nieuw lid kreeg. Alleen de serverfunctie leest en schrijft.';

alter table public.startmails enable row level security;
revoke all on table public.startmails from public, anon, authenticated;
grant select, insert, update, delete on table public.startmails to service_role;

-- Leden die er al waren voor de startmails bestonden, krijgen ze niet alsnog.
insert into public.startmails (email, d1, d3, d5)
select email, now(), now(), now() from public.leden
where aangemaakt < now() - interval '1 day'
on conflict (email) do nothing;

select 'Startmails klaar: tabel en rechten staan.' as uitkomst;
