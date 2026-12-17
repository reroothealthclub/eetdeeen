-- Eetdeeën: controle van de beveiliging. Draai in Supabase > SQL Editor NA 01, 02 en 03.
-- Alles gebeurt in een transactie die op het einde wordt teruggedraaid: er blijft niets achter.
-- Verwacht: elke rij in de uitkomst heeft "ok" = true.

begin;

create temp table uitslag (nr int, controle text, verwacht text, gekregen text, ok boolean) on commit drop;

insert into public.leden (email, status) values
  ('test-actief@eetdeeen.test',  'actief'),
  ('test-proef@eetdeeen.test',   'proef'),
  ('test-gestopt@eetdeeen.test', 'gestopt');
insert into public.leden (email, status, geldig_tot) values
  ('test-verlopen@eetdeeen.test', 'actief', current_date - 1);
insert into public.beheerders (email) values ('test-beheer@eetdeeen.test');
insert into public.abonnementen (pp_id, email, status, plan, bedrag, gestart_op) values
  (-1, 'test-actief@eetdeeen.test', 'active', 'jaar', 79, now());

do $$
declare
  totaal int := (select count(*) from public.recepten);
  n int; r text; nr int := 0;
  personen text[][] := array[
    ['test-actief@eetdeeen.test',   'alle'],
    ['test-proef@eetdeeen.test',    'alle'],
    ['TEST-ACTIEF@eetdeeen.test',   'alle'],
    ['test-gestopt@eetdeeen.test',  '0'],
    ['test-verlopen@eetdeeen.test', '0'],
    ['vreemde@eetdeeen.test',       '0'],
    ['',                            '0']];
  i int;
begin
  -- ingelogde personen
  for i in 1 .. array_length(personen, 1) loop
    perform set_config('request.jwt.claims',
      json_build_object('role', 'authenticated', 'email', personen[i][1])::text, true);
    set local role authenticated;
    select count(*) into n from public.recepten;
    reset role;
    nr := nr + 1;
    insert into uitslag values (nr, 'recepten voor ' || coalesce(nullif(personen[i][1], ''), '(geen e-mail)'),
      case personen[i][2] when 'alle' then totaal::text else '0' end, n::text,
      n = case personen[i][2] when 'alle' then totaal else 0 end);
  end loop;

  -- een lid ziet alleen de eigen rij in leden
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"test-actief@eetdeeen.test"}', true);
  set local role authenticated;
  select count(*) into n from public.leden;
  reset role;
  nr := nr + 1; insert into uitslag values (nr, 'lid ziet alleen eigen rij in leden', '1', n::text, n = 1);

  -- een lid kan zichzelf niet toevoegen
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"vreemde@eetdeeen.test"}', true);
  begin
    set local role authenticated;
    insert into public.leden (email, status) values ('vreemde@eetdeeen.test', 'actief');
    r := 'gelukt (FOUT)';
  exception when others then r := 'geweigerd';
  end;
  reset role;
  nr := nr + 1; insert into uitslag values (nr, 'zichzelf lid maken', 'geweigerd', r, r = 'geweigerd');

  -- niet ingelogd (anon)
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin
    set local role anon;
    select count(*) into n from public.recepten;
    r := n || ' rijen (FOUT)';
  exception when others then r := 'geweigerd';
  end;
  reset role;
  nr := nr + 1; insert into uitslag values (nr, 'niet ingelogd leest recepten', 'geweigerd', r, r = 'geweigerd');

  -- verkoopcijfers: alleen voor beheerders
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"test-actief@eetdeeen.test"}', true);
  set local role authenticated;
  select count(*) into n from public.abonnementen;
  reset role;
  nr := nr + 1; insert into uitslag values (nr, 'gewoon lid leest abonnementen', '0', n::text, n = 0);

  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"test-beheer@eetdeeen.test"}', true);
  set local role authenticated;
  select count(*) into n from public.abonnementen where pp_id = -1;
  reset role;
  nr := nr + 1; insert into uitslag values (nr, 'beheerder leest abonnementen', '1', n::text, n = 1);

  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"test-beheer@eetdeeen.test"}', true);
  set local role authenticated;
  select count(*) into n from public.recepten;
  reset role;
  nr := nr + 1; insert into uitslag values (nr, 'beheerder zonder lidmaatschap leest recepten', '0', n::text, n = 0);

  nr := nr + 1; insert into uitslag values (nr, 'aantal recepten in de database', '120', totaal::text, totaal = 120);
end $$;

select nr, controle, verwacht, gekregen, ok from uitslag order by nr;

rollback;
