-- Eetdeeën: bezoekersteller zonder cookies.
-- Plak dit hele bestand in Supabase > SQL Editor en klik Run. Je mag het opnieuw draaien.
--
-- Er worden alleen TOTALEN per dag bewaard: geen IP-adres, geen toestelgegevens, geen bezoekersnummer.
-- De website mag enkel "+1" doen via de functie tel(). Alleen beheerders kunnen de cijfers lezen.

create table if not exists public.bezoek_dag (
  dag     date not null,
  soort   text not null,     -- bezoek, pagina, prijzen, betaalknop
  pagina  text not null,
  bron    text not null,
  aantal  integer not null default 0,
  primary key (dag, soort, pagina, bron)
);
comment on table public.bezoek_dag is 'Dagtotalen van de website. Bevat geen persoonsgegevens.';

alter table public.bezoek_dag enable row level security;
revoke all on table public.bezoek_dag from public, anon, authenticated;
grant select on table public.bezoek_dag to authenticated;
grant select, insert, update, delete on table public.bezoek_dag to service_role;

drop policy if exists "beheerders lezen bezoek_dag" on public.bezoek_dag;
create policy "beheerders lezen bezoek_dag" on public.bezoek_dag
  for select to authenticated using ((select public.is_beheerder()));

-- Alleen vaste waarden komen erin, zodat niemand de tabel kan volschrijven met eigen tekst.
create or replace function public.tel(p_soort text, p_pagina text, p_bron text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_soort is null or p_soort not in ('bezoek', 'pagina', 'prijzen', 'betaalknop') then return; end if;
  if p_pagina is null or p_pagina not in ('home', 'blog', 'eten-bij-krachttraining', 'krachttraining-voor-vrouwen', 'menopauze-101', 'menopauze-botten') then
    p_pagina := 'andere';
  end if;
  if p_bron is null or p_bron not in ('instagram', 'facebook', 'youtube', 'whatsapp', 'google', 'zoekmachine', 'mail', 'rechtstreeks') then
    p_bron := 'andere';
  end if;
  insert into public.bezoek_dag as b (dag, soort, pagina, bron, aantal)
  values ((now() at time zone 'Europe/Brussels')::date, p_soort, p_pagina, p_bron, 1)
  on conflict (dag, soort, pagina, bron) do update set aantal = least(b.aantal + 1, 100000);
end $$;
revoke all on function public.tel(text, text, text) from public;
grant execute on function public.tel(text, text, text) to anon, authenticated;

select 'Bezoekersteller klaar.' as uitkomst;
