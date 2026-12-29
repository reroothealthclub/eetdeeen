// Eetdeeën: de weekmail (Supabase Edge Function "weekmail"). GEGENEREERD door weekmail/bouw.mjs: niet hier wijzigen.
//
// Aanroepen:
//   POST ?actie=ronde      elk uur door pg_cron. Stuurt alleen naar actieve leden van wie het vandaag hun maildag is,
//                          vanaf 8 uur Brusselse tijd, en die deze week nog geen mail kregen. Herhalen kan geen kwaad.
//   POST ?actie=nu         door een ingelogd lid (Authorization: Bearer <haar sessie>): stuurt haar het menu van deze
//                          week, meteen. Hoogstens één keer per 10 minuten.
//   GET/POST ?uit=<token>  uitschrijven met één klik (link in de mail).
//   GET/POST ?startuit=<t> geen startmails meer (link in de startmails).
//   De uurlijkse ronde stuurt ook de startmails: dag 1, 3 en 5 na de start van een nieuw lid, vanaf 9 uur (tabel "startmails").
//
// Veiligheid:
//   * De Brevo-sleutel staat alleen op de server (secret BREVO_API_KEY). Er gaat nooit een sleutel naar de browser.
//   * Alleen leden met een geldig lidmaatschap in "leden" krijgen een mail. Een Reroot-abonnement telt niet.
//   * De functie leest de recepten met de service-sleutel van de server; die verlaat de server nooit.
//
// Geheimen (Supabase > Edge Functions > Secrets): BREVO_API_KEY. Optioneel WEEKMAIL_AFZENDER (standaard weekmenu@eetdeeen.com)
//   en WEEKMAIL_ANTWOORD: waar antwoorden op de mails heen gaan (standaard eetdeeen@outlook.com; staat niet in de code).
// SUPABASE_URL en SUPABASE_SERVICE_ROLE_KEY zet Supabase zelf. "Verify JWT" staat uit: de functie controleert zelf.

import { createClient } from "jsr:@supabase/supabase-js@2";

// ---------- menu en mail (uit weekmail/kern.mjs) ----------
/* Eetdeeën weekmail: stelt een weekmenu samen en maakt er een mail van.
   Zelfde logica als de ledenpagina (app/index.html: planDay, fitDinner, shopList), zodat mail en site overeenkomen.
   Werkt in Node (voorbeeld) en in Deno (Supabase Edge Function). Geen externe afhankelijkheden. */

const SLOTS = [['o', 'Ontbijt', 'Ontbijt'], ['l', 'Lunch', 'Lunch'], ['d', 'Avondeten', 'Diner'], ['s', 'Tussendoor', 'Snack']];
const DAYN = ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag'];
const MON = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const DOELEN = [
  { k: 'Afname', d: 'rustig afbouwen, met extra eiwit' },
  { k: 'Balans', d: 'je gewicht stabiel houden' },
  { k: 'Opbouw', d: 'iets meer energie, voor spieropbouw' },
];
const EXCL = [
  ['vlees', 'Geen vlees', /\bkip|kippen|kalkoen|gehakt|rund|biefstuk|(?<!boter)ham\b|\bhamrol|spek|worst|varken|stoofvlees|chorizo|salami|lams|gyros/i],
  ['vis', 'Geen vis of zeevruchten', /zalm|tonijn|kabeljauw|garna|koolvis|makreel|\bvis|vissticks|mossel|scampi|ansjovis|forel|sardien/i],
  ['varken', 'Geen varkensvlees', /(?<!boter)ham\b|\bhamrol|spek|varken|chorizo|salami|(?<!kippen)(?<!kalkoen)worst/i],
  ['noten', 'Zonder noten', /noot|noten|pesto|pistach|walnot|amandel|hazelno|cashew|pinda|pecan/i],
];

/* voorspelbaar toeval: dezelfde persoon en week geven hetzelfde menu (handig bij opnieuw versturen) */
function zaad(tekst) { let h = 2166136261; for (const ch of tekst) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function toeval(seed) { let a = seed || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const q4 = x => Math.round(x * 4) / 4;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const kcalOf = (e, c, v) => 4 * e + 4 * c + 9 * v;
function portions(rest, dk, T) { const g = clamp(q4(T / (rest + dk)), .75, 1.5), f = clamp(q4((T - rest * g) / dk), .75, 1.75); return { g, f }; }

/* afwisseling: per week hoogstens 2 keer kip, 2 keer vlees, 2 keer vis; vegetarisch mag vaker */
const MAX = { kip: 2, vlees: 2, vis: 2, vega: 7 };
function soort(r) { const t = r.t + ' ' + r.ing.map(i => i[1]).join(' ');
  if (/zalm|tonijn|kabeljauw|garna|koolvis|makreel|\bvis|vissticks|mossel|scampi|forel/i.test(t)) return 'vis';
  if (/\bkip|kippen|kalkoen/i.test(t)) return 'kip';
  if (/gehakt|rund|biefstuk|(?<!boter)ham\b|\bhamrol|spek|worst|varken|stoofvlees|chorizo|lams|gyros/i.test(t)) return 'vlees';
  return 'vega'; }

/* voorkeur: { doel: null | {type 0-2, kcal, eiw, kh, vet}, personen 1-6, excl: ['vlees', ...] } */
function maakWeek(ER, voorkeur, seed, vorigeDiners = []) {
  const R = toeval(seed), byId = Object.fromEntries(ER.map(r => [r.id, r]));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const hay = r => r.t + ' ' + r.ing.map(i => i[1]).join(' ');
  const bad = r => (voorkeur.excl || []).some(k => { const e = EXCL.find(x => x[0] === k); return e && e[2].test(hay(r)); });
  const pool = m => { const a = ER.filter(r => r.m === m), b = a.filter(r => !bad(r)); return b.length >= 4 ? b : a; };
  const G = voorkeur.doel, on = !!G, T = on ? G.kcal : 1800, E = on ? G.eiw : 100, KH = on ? G.kh : 190, VT = on ? G.vet : 60;
  const avoid = new Set(vorigeDiners), week = [];
  for (let i = 0; i < 7; i++) {
    const prev = week[i - 1] || {}, used = new Set(week.map(d => d.d.id));
    const c = shuffle(pool('Diner')).filter(r => !used.has(r.id) && !avoid.has(r.id));
    const tel = {}; week.forEach(x => { const k = soort(byId[x.d.id]); tel[k] = (tel[k] || 0) + 1; });
    const d = c.find(r => (tel[soort(r)] || 0) < MAX[soort(r)]) || c[0] || shuffle(pool('Diner'))[0];
    const O = shuffle(pool('Ontbijt')), L = shuffle(pool('Lunch')), N = shuffle(pool('Snack'));
    let best = null;
    for (let n = 0; n < 60; n++) {
      const o = O[n % O.length], l = L[n % L.length], s = N[n % N.length];
      if (prev.o && prev.o.id === o.id) continue;
      if (prev.l && prev.l.id === l.id) continue;
      const rest = o.kcal + l.kcal + s.kcal, { g, f } = on ? portions(rest, d.kcal, T) : { g: 1, f: 1 };
      const sum = x => (o[x] + l[x] + s[x]) * g + d[x] * f, k = sum('kcal'), e = sum('eiw'), ch = sum('kh'), vt = sum('vet');
      const sc = Math.abs(k - T) + Math.max(0, E - e) * 6 + Math.abs(ch - KH) * 1.5 + Math.abs(vt - VT) * 3 + Math.abs(f - 1) * 90 + Math.abs(g - 1) * 90 + R() * 25;
      if (!best || sc < best.sc) best = { sc, o, l, s, f, g };
    }
    week.push({ o: { id: best.o.id, f: on ? best.g : 1 }, l: { id: best.l.id, f: on ? best.g : 1 }, d: { id: d.id, f: on ? best.f : 1 }, s: { id: best.s.id, f: on ? best.g : 1 } });
  }
  return week;
}

function dagTotaal(ER, dag) {
  const byId = Object.fromEntries(ER.map(r => [r.id, r])); let k = 0, e = 0;
  SLOTS.forEach(([s]) => { const x = dag[s]; if (x && byId[x.id]) { k += byId[x.id].kcal * x.f; e += byId[x.id].eiw * x.f; } });
  return { k: Math.round(k), e: Math.round(e) };
}

/* boodschappen: zelfde samenvoeging als de site */
const UNITS = ['g', 'kg', 'ml', 'l', 'el', 'tl', 'blik', 'blikje', 'blikjes', 'handje', 'handjes', 'snuf', 'teentje', 'teentjes', 'krop', 'kropje', 'pak', 'pakje', 'zak', 'zakje', 'bakje', 'stukje', 'stuk', 'plakje', 'plakjes', 'sneetje', 'sneetjes', 'stronkjes', 'stronk', 'bos', 'bosje', 'takje', 'takjes'];
const SING = { 'appels': 'appel', 'uien': 'ui', 'wortels': 'wortel', 'preien': 'prei', 'tomaten': 'tomaat', 'eieren': 'ei', 'kipfilets': 'kipfilet', 'zalmfilets': 'zalmfilet', 'paprika’s': 'paprika', 'paprikas': 'paprika', 'limoenen': 'limoen', 'citroenen': 'citroen', 'courgettes': 'courgette', 'aubergines': 'aubergine', 'teentjes': 'teentje', 'sneetjes': 'sneetje', 'plakjes': 'plakje', 'handjes': 'handje', 'blikjes': 'blik', 'blikje': 'blik', 'koolvisfilets': 'koolvisfilet', 'kabeljauwfilets': 'kabeljauwfilet', 'kippenworstjes': 'kippenworstje', 'avocado’s': 'avocado', 'bananen': 'banaan', 'peren': 'peer', 'komkommers': 'komkommer', 'radijsjes': 'radijs' };
const sing = w => SING[w] || w;
const PL = {}; Object.entries(SING).forEach(([p, o]) => { if (!PL[o] && !/[’']/.test(p)) PL[o] = p; }); PL.paprika = 'paprika’s'; PL.avocado = 'avocado’s';
const shown = x => { if (x.u || x.q <= 1.01) return x.n; const w = x.n.split(' '); w[w.length - 1] = PL[w[w.length - 1]] || w[w.length - 1]; return w.join(' '); };
function splitIng(n) { const t = n.replace(/\s*\([^)]*\)/g, '').trim().toLowerCase().replace(/^(rijpe|grote|kleine) /, '').replace('parmezaanse kaas', 'parmezaan'); let u = ''; const w = t.split(' '); if (UNITS.includes(w[0])) u = sing(w.shift()); w[0] = sing(w[0]); if (w.length > 1) w[w.length - 1] = sing(w[w.length - 1]); return { u, n: w.join(' ') }; }
const GRP = [['Voorraadkast', /olie|azijn|saus|sojasaus|bouillon|poeder|kruiden|peper|zout|honing|siroop|mosterd|pasta\b|spaghetti|penne|macaroni|noedels|rijst|quinoa|couscous|bulgur|havermout|\bbloem\b|maïzena|linzen|kikkererwten|bonen|mais in|passata|tomatenblokjes|tomatenpuree|kokosmelk|pindakaas|noten|walnoten|amandelen|zaad|sesam|chia|rozijnen|cacao|tortilla|wrap|brood|bagel|pita|cracker|rijstwafel|orzo|fusilli|lasagne|bladen|hummus|pesto|kappertjes|olijven|currypasta|gyros|paneermeel|gist/],
  ['Vlees, vis en vega', /kip|kalkoen|gehakt|rund|biefstuk|varken|worst|(?<!c)(?<!boter)ham|spek|zalm|tonijn|kabeljauw|koolvis|vis\b|garnalen|mossel|makreel|tofu|tempeh|seitan|rosbief|sardien|forel|schol|vegaburger/],
  ['Zuivel en eieren', /kwark|platte kaas|yoghurt|skyr|melk|kaas|feta|mozzarella|ricotta|parmezaan|^ei\b|eidooier|room|boter|cottage|zuivelspread|vloeibaar eiwit/],
  ['Groenten en fruit', /./]];
const grpOf = x => { if (/bouillon|pindakaas|pesto|hummus|boterham/.test(x.n)) return 'Voorraadkast'; for (const g of [1, 2]) if (GRP[g][1].test(x.n)) return GRP[g][0]; if (['el', 'tl', 'snuf'].includes(x.u) || GRP[0][1].test(x.n)) return 'Voorraadkast'; return 'Groenten en fruit'; };
const nl = (n, d = 0) => Number(n).toLocaleString('nl-BE', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const fmtQ = x => { const q = x.q; if (['g', 'ml'].includes(x.u)) { const r = q >= 100 ? Math.round(q / 10) * 10 : Math.max(5, Math.round(q / 5) * 5); return nl(r) + ' ' + x.u; }
  if (['blik', 'pak', 'zak', 'bakje', 'krop', 'bos'].includes(x.u)) return nl(Math.ceil(q - .1)) + ' ' + x.u;
  if (!x.u) return nl(Math.max(1, Math.ceil(q - .15)));   /* stuks: altijd een heel getal */
  const r = Math.max(.5, Math.ceil(q * 2 - .2) / 2); return nl(r, 1) + ' ' + x.u; };

function boodschappen(ER, week, personen) {
  const byId = Object.fromEntries(ER.map(r => [r.id, r])), m = new Map();
  week.forEach(d => SLOTS.forEach(([s]) => { const c = d[s]; if (!c) return; byId[c.id].ing.forEach(([q, n]) => { const p = splitIng(n), k = p.u + '|' + p.n, x = m.get(k) || { u: p.u, n: p.n, q: 0 }; x.q += q / (byId[c.id].serv || 2) * personen * (c.f || 1); m.set(k, x); }); }));
  const groepen = {}; [...m.values()].forEach(x => { const g = grpOf(x); (groepen[g] = groepen[g] || []).push({ hoeveel: x.q ? fmtQ(x) : '', wat: shown(x) }); });
  const volg = ['Groenten en fruit', 'Vlees, vis en vega', 'Zuivel en eieren', 'Voorraadkast'];
  return volg.filter(g => groepen[g]).map(g => ({ groep: g, items: groepen[g].sort((a, b) => a.wat.localeCompare(b.wat, 'nl')) }));
}

/* ---------- de mail ---------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const datum = d => `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
const portie = f => f === 1 ? '' : ` · portie ×${nl(f, 2)}`;

/* opts: { naam, maandag (Date, UTC-middernacht), site, uitschrijven } */
function maakMail(ER, voorkeur, week, opts) {
  const byId = Object.fromEntries(ER.map(r => [r.id, r])), site = opts.site, img = id => `${site}/images/${byId[id].img || id}.jpg`;
  const zon = new Date(opts.maandag.getTime() + 6 * 864e5), G = voorkeur.doel, pers = voorkeur.personen || 2;
  const lijst = boodschappen(ER, week, pers);
  const onderwerp = `Je weekmenu voor ${datum(opts.maandag)} tot ${datum(zon)} 🍽️`;
  const basis = G ? `<b>${DOELEN[G.type].k}</b> · ± ${nl(G.kcal)} kcal en ${nl(G.eiw)} g eiwit per dag` : '<b>Zonder dagdoel</b> · gewone porties';
  const extra = [`${pers} ${pers === 1 ? 'persoon' : 'personen'}`, ...(voorkeur.excl || []).map(k => (EXCL.find(e => e[0] === k) || [0, k])[1].toLowerCase())].join(' · ');
  const F = "font-family:Helvetica,Arial,sans-serif", S = "font-family:Georgia,'Times New Roman',serif";

  const dagen = week.map((d, i) => {
    const r = byId[d.d.id], t = dagTotaal(ER, d);
    const klein = [['o', 'Ontbijt'], ['l', 'Lunch'], ['s', 'Tussendoor']].map(([k, n]) => `<tr><td style="${F};font-size:13px;color:#7e5f67;padding:2px 12px 2px 0;white-space:nowrap;vertical-align:top;width:80px">${n}</td><td style="${F};font-size:14px;color:#3b1824;padding:2px 0">${esc(byId[d[k].id].t)}<span style="color:#7e5f67">${portie(d[k].f)}</span></td></tr>`).join('');
    return `<tr><td style="padding:0 0 18px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #f0e2dc">
<tr><td style="padding:0"><img src="${img(r.id)}" width="600" alt="" style="display:block;width:100%;max-width:600px;height:230px;object-fit:cover;border:0"></td></tr>
<tr><td valign="top" style="padding:16px 20px 18px">
<div style="${S};font-style:italic;font-size:17px;color:#b45a6c">${DAYN[i]}</div>
<div style="${S};font-size:21px;line-height:1.2;color:#3b1824;margin:2px 0 6px">${esc(r.t)}</div>
<div style="${F};font-size:13px;color:#7e5f67;margin-bottom:10px">Avondeten · ${r.min} min${portie(d.d.f)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${klein}</table>
${G ? `<div style="${F};font-size:12px;color:#7e5f67;margin-top:8px">Hele dag: ± ${nl(t.k)} kcal · ${nl(t.e)} g eiwit</div>` : ''}
</td></tr></table></td></tr>`;
  }).join('');

  const shop = lijst.map(g => `<tr><td style="padding:14px 0 4px;${F};font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#b45a6c;font-weight:bold">${g.groep}</td></tr>` +
    g.items.map(x => `<tr><td style="${F};font-size:14px;color:#3b1824;padding:3px 0;border-bottom:1px solid #f3e6e1">☐&nbsp; ${x.hoeveel ? `<b style="font-weight:600">${esc(x.hoeveel)}</b> ` : ''}${esc(x.wat)}</td></tr>`).join('')).join('');

  const html = `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(onderwerp)}</title></head>
<body style="margin:0;padding:0;background:#f6ece8">
<div style="display:none;max-height:0;overflow:hidden">${esc(week.slice(0, 3).map(d => byId[d.d.id].t).join(', '))} en meer. Je boodschappenlijst zit erbij.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6ece8"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">
<tr><td style="padding:8px 4px 20px;${S};font-size:26px;color:#3b1824">Eet<i style="color:#b45a6c">deeën</i></td></tr>
<tr><td style="background:#4a1d2c;border-radius:20px;padding:30px 30px 28px">
<div style="${S};font-style:italic;font-size:18px;color:#e6a3b0">Week van ${datum(opts.maandag)}</div>
<div style="${S};font-size:34px;line-height:1.1;color:#ffffff;margin:6px 0 14px">${opts.naam ? esc(opts.naam) + ', hier' : 'Hier'} is je menu voor de week</div>
<div style="${F};font-size:15px;line-height:1.5;color:#f6e8e3">Jouw basis: ${basis}<br>${esc(extra)}</div>
<div style="padding-top:20px"><a href="${site}/leden/" style="display:inline-block;background:#f2dfd8;color:#4a1d2c;text-decoration:none;${F};font-size:15px;font-weight:bold;padding:12px 24px;border-radius:999px">Open je week op de site</a></div>
</td></tr>
<tr><td style="padding:14px 6px 10px;${F};font-size:12px;color:#7e5f67">Sfeerbeelden gemaakt met AI</td></tr>
${dagen}
<tr><td style="background:#ffffff;border-radius:16px;border:1px solid #f0e2dc;padding:22px 24px">
<div style="${S};font-size:26px;color:#3b1824">Je boodschappenlijst</div>
<div style="${F};font-size:13px;color:#7e5f67;margin-top:4px">Voor ${pers} ${pers === 1 ? 'persoon' : 'personen'}, de hele week. Kruiden, olie en zout heb je vaak al in huis.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${shop}</table>
</td></tr>
<tr><td style="padding:22px 6px;${F};font-size:14px;line-height:1.55;color:#3b1824">
Zin in iets anders? Op de site wissel je elk gerecht met één tik, en je boodschappenlijst past zich aan.<br><br>
Smakelijke week!<br><span style="${S};font-style:italic;font-size:18px;color:#b45a6c">Eetdeeën</span>
</td></tr>
<tr><td style="padding:10px 6px 30px;${F};font-size:12px;line-height:1.5;color:#7e5f67;border-top:1px solid #ead7d0">
Foto’s: sfeerbeelden gemaakt met AI.<br>Inspiratie, geen medisch of persoonlijk voedingsadvies. Heb je een medische aandoening of volg je een dieet, overleg dan met je arts of diëtist.<br>
Je krijgt deze mail omdat je lid bent van Eetdeeën en de weekmail hebt aangezet. <a href="${opts.uitschrijven}" style="color:#7e5f67">Geen weekmail meer ontvangen</a> · <a href="${site}/leden/" style="color:#7e5f67">Voorkeuren wijzigen</a><br>
Eetdeeën is een merk van Reroot Coaching.
</td></tr>
</table></td></tr></table></body></html>`;

  const tekst = [`${onderwerp}`, '', `Jouw basis: ${basis.replace(/<[^>]+>/g, '')} (${extra})`, '',
    ...week.map((d, i) => `${DAYN[i]}: ${byId[d.d.id].t} (ontbijt: ${byId[d.o.id].t}; lunch: ${byId[d.l.id].t}; tussendoor: ${byId[d.s.id].t})`), '',
    'Boodschappen:', ...lijst.flatMap(g => [g.groep + ':', ...g.items.map(x => `- ${x.hoeveel} ${x.wat}`.replace('-  ', '- '))]), '',
    `Open je week: ${site}/leden/`, `Geen weekmail meer: ${opts.uitschrijven}`, '', 'Inspiratie, geen medisch of persoonlijk voedingsadvies.'].join('\n');
  return { onderwerp, html, tekst };
}

/* ---------- startmails: 3 mails in de eerste week van een nieuw lid (dag 1, 3 en 5) ---------- */
const DAGNAAM = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'];
/* o: { dag: 1|3|5, weekmailAan: bool, maildag: 0-6, site, uitschrijven } */
function maakStartMail(o) {
  const F = "font-family:Helvetica,Arial,sans-serif", S = "font-family:Georgia,'Times New Roman',serif", site = o.site;
  const knop = (tekst, url) => `<div style="padding:8px 0 4px"><a href="${url}" style="display:inline-block;background:#4a1d2c;color:#ffffff;text-decoration:none;${F};font-size:15px;font-weight:bold;padding:13px 26px;border-radius:999px">${tekst}</a></div>`;
  const p = t => `<p style="${F};font-size:16px;line-height:1.6;color:#3b1824;margin:0 0 16px">${t}</p>`;
  const lijst = items => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 18px">${items.map(([kop, tekst], i) =>
    `<tr><td valign="top" style="${S};font-style:italic;font-size:26px;color:#b45a6c;width:38px;padding:6px 0">${i + 1}</td><td style="padding:8px 0;border-bottom:1px solid #f3e6e1"><div style="${F};font-size:16px;font-weight:bold;color:#3b1824">${kop}</div><div style="${F};font-size:15px;line-height:1.5;color:#6b4a53;margin-top:3px">${tekst}</div></td></tr>`).join('')}</table>`;
  const zetAan = `<div style="background:#f6ece8;border-radius:16px;padding:18px 20px;margin:8px 0 18px">${p('<b>Je weekmail staat nog uit.</b> Log in op de ledenpagina en tik bovenaan op <b>Zet aan</b>. Je menu en boodschappenlijst komen dan meteen in je mailbox.')}${knop('Zet je weekmail aan', site + '/leden/')}</div>`;
  const md = DAGNAAM[o.maildag ?? 6];
  let onderwerp, voor, kop, inhoud;

  if (o.dag === 1 && !o.weekmailAan) {
    onderwerp = 'Je eerste weekmenu wacht op je 📬'; voor = 'Zet je weekmail aan en je menu komt meteen in je mailbox.';
    kop = 'Welkom bij <i style="color:#b45a6c">Eetdeeën</i>';
    inhoud = p('Fijn dat je er bent! Het handigste aan Eetdeeën: elke week je menu en je boodschappenlijst in je mailbox, op jouw basis. Jij kiest, wij zetten het op mail. Dat staat nog niet aan, en het duurt maar een minuutje:')
      + lijst([['Log in op de ledenpagina', 'Met het e-mailadres van je bestelling. Je krijgt een code per mail, een wachtwoord heb je niet nodig.'],
               ['Tik bovenaan op Zet aan', 'Kies hoe we je mogen noemen. Je doel, het aantal personen en wat je niet eet neemt de mail over.'],
               ['Kijk in je mailbox', 'Je menu en boodschappenlijst voor deze week komen meteen binnen. Daarna elke week op de dag die jij kiest.']])
      + knop('Zet je weekmail aan', site + '/leden/');
  } else if (o.dag === 1) {
    onderwerp = 'Je weekmenu is van jou: 3 tips'; voor = 'Zo maak je je weekmenu helemaal van jou.';
    kop = 'Welkom bij <i style="color:#b45a6c">Eetdeeën</i>';
    inhoud = p(`Fijn dat je er bent! Je weekmail staat aan: elke ${md} krijg je een nieuw menu met je boodschappenlijst. Zo maak je het helemaal van jou:`)
      + lijst([['Wissel een gerecht', 'Geen zin in iets? Tik in je week op het gerecht en kies een ander idee. Je boodschappenlijst past zich vanzelf aan.'],
               ['Kook je voor meer of minder mensen?', 'Pas het aantal personen aan bij het belletje bovenaan. Je boodschappenlijst rekent mee.'],
               ['Vink af in de winkel', 'Open je boodschappenlijst op je gsm en vink af terwijl je winkelt. Alles staat per afdeling.']])
      + knop('Open je week', site + '/leden/');
  } else if (o.dag === 3) {
    onderwerp = 'Kook je vanavond? Zo gaat het nog vlotter'; voor = 'Drie handigheidjes die je misschien nog niet kende.';
    kop = 'Drie <i style="color:#b45a6c">handigheidjes</i>';
    inhoud = p('Je bent een paar dagen bezig. Misschien kende je deze nog niet:')
      + lijst([['Kookmodus', 'Open een recept en kook stap voor stap mee, groot en goed leesbaar op je gsm.'],
               ['Zoek op wat je nog in huis hebt', 'Typ een ingrediënt in de zoekbalk, bijvoorbeeld courgette of kikkererwten, en je ziet wat je ermee kunt maken.'],
               ['Bewaar wat je lekker vond', 'Zet een recept bij je favorieten, dan vind je het snel terug.']])
      + (o.weekmailAan ? knop('Open je week', site + '/leden/') : zetAan);
  } else {
    onderwerp = 'Hoe smaakt het tot nu toe?'; voor = 'Eén zin terug is genoeg. We lezen alles.';
    kop = 'Mogen we je <i style="color:#b45a6c">iets vragen?</i>';
    inhoud = p('Je gebruikt Eetdeeën nu een paar dagen. We willen het elke week een beetje beter maken, en daarvoor horen we graag van jou:')
      + `<div style="${S};font-size:22px;line-height:1.35;color:#3b1824;border-left:3px solid #b45a6c;padding:4px 0 4px 16px;margin:0 0 18px">Wat vind je goed, en wat mist er nog?</div>`
      + p('Antwoord gewoon op deze mail. Eén zin is genoeg, eerlijk mag.')
      + (o.weekmailAan ? p(`Je volgende weekmenu komt ${md} in je mailbox.`) : zetAan);
  }

  const html = `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(onderwerp)}</title></head>
<body style="margin:0;padding:0;background:#f6ece8"><div style="display:none;max-height:0;overflow:hidden">${esc(voor)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6ece8"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">
<tr><td style="padding:8px 4px 20px;${S};font-size:26px;color:#3b1824">Eet<i style="color:#b45a6c">deeën</i></td></tr>
<tr><td style="background:#ffffff;border-radius:20px;border:1px solid #f0e2dc;padding:30px 28px 22px">
<div style="${S};font-size:32px;line-height:1.15;color:#3b1824;margin:0 0 18px">${kop}</div>${inhoud}
<p style="${F};font-size:15px;line-height:1.5;color:#3b1824;margin:18px 0 0">Smakelijk!<br><span style="${S};font-style:italic;font-size:18px;color:#b45a6c">Eetdeeën</span></p>
</td></tr>
<tr><td style="padding:18px 6px 30px;${F};font-size:12px;line-height:1.5;color:#7e5f67">
Je krijgt deze mail omdat je net lid bent van Eetdeeën: 3 korte mails in je eerste week. <a href="${o.uitschrijven}" style="color:#7e5f67">Geen startmails meer</a><br>
Inspiratie, geen medisch of persoonlijk voedingsadvies.<br>Eetdeeën is een merk van Reroot Coaching.
</td></tr></table></td></tr></table></body></html>`;
  const tekst = (kop + '\n\n' + inhoud).replace(/<br>/g, '\n').replace(/<\/(p|div|tr)>/g, '\n').replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g, '$2: $1').replace(/<[^>]+>/g, '').replace(/\n{3,}/g, '\n\n').trim()
    + `\n\nGeen startmails meer: ${o.uitschrijven}\nInspiratie, geen medisch of persoonlijk voedingsadvies.`;
  return { onderwerp, html, tekst };
}


const env = (k: string) => Deno.env.get(k) ?? "";
const SITE = "https://www.eetdeeen.com";
const FUNC = env("SUPABASE_URL") + "/functions/v1/weekmail";
const AFZENDER = env("WEEKMAIL_AFZENDER") || "weekmenu@eetdeeen.com";
const ANTWOORD = env("WEEKMAIL_ANTWOORD") || "eetdeeen@outlook.com";
const MAX_PER_RONDE = 250;   // Brevo gratis: 300 mails per dag
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

const CORS = { "Access-Control-Allow-Origin": SITE, "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, GET, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// ---------- tijd in Brussel ----------
function brussel(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Brussels", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", weekday: "short", hourCycle: "h23" }).formatToParts(d).map(x => [x.type, x.value]));
  const dag = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday);
  const vandaag = new Date(Date.UTC(+p.year, +p.month - 1, +p.day));
  return { dag, uur: +p.hour, vandaag };
}
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const plusDagen = (d: Date, n: number) => new Date(d.getTime() + n * 864e5);
const maandagVan = (d: Date, dag: number) => plusDagen(d, -dag);

// ---------- gegevens ----------
let ER: any[] | null = null;
async function recepten() {
  if (ER) return ER;
  const { data, error } = await db.from("recepten").select("data").order("volgorde");
  if (error || !data?.length) throw new Error("recepten lezen: " + (error?.message ?? "leeg"));
  return (ER = data.map((r: any) => r.data));
}
async function actieveLeden(emails: string[]) {
  if (!emails.length) return new Set<string>();
  const vandaag = ymd(new Date());
  const { data, error } = await db.from("leden").select("email,status,geldig_tot").in("email", emails).in("status", ["proef", "actief"]);
  if (error) throw new Error("leden lezen: " + error.message);
  return new Set((data ?? []).filter((l: any) => !l.geldig_tot || l.geldig_tot >= vandaag).map((l: any) => l.email));
}
const voorkeurVan = (w: any) => ({ doel: w.doel ?? null, personen: w.personen ?? 2, excl: w.excl ?? [] });

// ---------- versturen via Brevo ----------
async function verstuur(naar: string, mail: { onderwerp: string; html: string; tekst: string }, uitUrl: string, tag = "weekmail") {
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env("BREVO_API_KEY"), "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Eetdeeën", email: AFZENDER }, to: [{ email: naar }], replyTo: { email: ANTWOORD, name: "Eetdeeën" },
      subject: mail.onderwerp, htmlContent: mail.html, textContent: mail.tekst, tags: [tag],
      headers: { "List-Unsubscribe": `<${uitUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    }),
  });
  if (!r.ok) throw new Error(`Brevo gaf ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

async function stuurWeek(w: any, maandag: Date) {
  const ER = await recepten(), week = ymd(maandag);
  const { data: vorig } = await db.from("weekmenus").select("plan").eq("email", w.email).eq("week", ymd(plusDagen(maandag, -7))).maybeSingle();
  const vorigeDiners = (vorig?.plan ?? []).map((d: any) => d?.d?.id).filter(Boolean);
  const plan = maakWeek(ER, voorkeurVan(w), zaad(w.email + "|" + week), vorigeDiners);
  const uitUrl = `${FUNC}?uit=${w.token}`;
  const mail = maakMail(ER, voorkeurVan(w), plan, { naam: w.naam || "", maandag, site: SITE, uitschrijven: uitUrl });
  await verstuur(w.email, mail, uitUrl);
  const { error } = await db.from("weekmenus").upsert({ email: w.email, week, plan, verstuurd: new Date().toISOString() }, { onConflict: "email,week" });
  if (error) throw new Error("menu bewaren: " + error.message);
}

// ---------- de uurlijkse ronde ----------
async function ronde() {
  const { dag, uur, vandaag } = brussel();
  if (uur < 8) return { verstuurd: 0, reden: "nog geen 8 uur in Brussel" };
  const doelweek = dag === 0 ? vandaag : plusDagen(maandagVan(vandaag, dag), 7);   // maandag: deze week, anders volgende week
  const { data, error } = await db.from("weekmail").select("*").eq("aan", true).eq("dag", dag)
    .or(`laatst_week.is.null,laatst_week.lt.${ymd(doelweek)}`).limit(MAX_PER_RONDE);
  if (error) throw new Error("weekmail lezen: " + error.message);
  const leden = await actieveLeden((data ?? []).map((w: any) => w.email));
  const uit: string[] = []; let n = 0;
  for (const w of data ?? []) {
    if (!leden.has(w.email)) { uit.push(`${w.email}: geen actief lid`); continue; }
    // eerst markeren, dan versturen: zo krijgt niemand twee mails als twee rondes tegelijk lopen
    const { data: claim } = await db.from("weekmail").update({ laatst_week: ymd(doelweek) }).eq("email", w.email)
      .or(`laatst_week.is.null,laatst_week.lt.${ymd(doelweek)}`).select("email");
    if (!claim?.length) continue;
    try { await stuurWeek(w, doelweek); n++; uit.push(`${w.email}: verstuurd`); }
    catch (e) { await db.from("weekmail").update({ laatst_week: w.laatst_week }).eq("email", w.email); uit.push(`${w.email}: MISLUKT ${(e as Error).message}`); }
  }
  return { verstuurd: n, week: ymd(doelweek), details: uit };
}

// ---------- startmails: dag 1, 3 en 5 na de start van een nieuw lid, vanaf 9 uur ----------
async function startRonde() {
  const { uur, vandaag } = brussel();
  if (uur < 9) return { verstuurd: 0, reden: "nog geen 9 uur in Brussel" };
  const sinds = new Date(vandaag.getTime() - 8 * 864e5).toISOString();
  const { data, error } = await db.from("leden").select("email,status,geldig_tot,aangemaakt").in("status", ["proef", "actief"]).gte("aangemaakt", sinds);
  if (error) throw new Error("leden lezen: " + error.message);
  const uit: string[] = []; let n = 0;
  for (const l of data ?? []) {
    if (n >= MAX_PER_RONDE) break;
    if (l.geldig_tot && l.geldig_tot < ymd(vandaag)) continue;
    const dag = Math.round((vandaag.getTime() - brussel(new Date(l.aangemaakt)).vandaag.getTime()) / 864e5);
    const k = [5, 3, 1].find(x => dag >= x && dag <= x + 1);   // een dag speling, nooit oude mails inhalen
    if (!k) continue;
    await db.from("startmails").upsert({ email: l.email }, { onConflict: "email", ignoreDuplicates: true });
    const { data: rij } = await db.from("startmails").select("*").eq("email", l.email).maybeSingle();
    if (!rij || rij.uit || rij["d" + k]) continue;
    const { data: claim } = await db.from("startmails").update({ ["d" + k]: new Date().toISOString() }).eq("email", l.email).or(`d${k}.is.null`).select("email");
    if (!claim?.length) continue;
    try {
      const { data: w } = await db.from("weekmail").select("aan,dag").eq("email", l.email).maybeSingle();
      const uitUrl = `${FUNC}?startuit=${rij.token}`;
      const mail = maakStartMail({ dag: k, weekmailAan: !!w?.aan, maildag: w?.dag ?? 6, site: SITE, uitschrijven: uitUrl });
      await verstuur(l.email, mail, uitUrl, "startmail");
      n++; uit.push(`${l.email}: dag ${k} verstuurd`);
    } catch (e) {
      await db.from("startmails").update({ ["d" + k]: null }).eq("email", l.email);
      uit.push(`${l.email}: dag ${k} MISLUKT ${(e as Error).message}`);
    }
  }
  return { verstuurd: n, details: uit };
}

// ---------- "stuur me nu mijn menu" door een ingelogd lid ----------
async function nu(req: Request) {
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u } = jwt ? await db.auth.getUser(jwt) : { data: null };
  const email = u?.user?.email?.toLowerCase().trim();
  if (!email) return json({ fout: "Log eerst in." }, 401);
  if (!(await actieveLeden([email])).has(email)) return json({ fout: "Alleen voor leden met een actief lidmaatschap." }, 403);
  const { data: w } = await db.from("weekmail").select("*").eq("email", email).maybeSingle();
  if (!w) return json({ fout: "Zet eerst de weekmail aan." }, 400);
  const { dag, vandaag } = brussel(), maandag = maandagVan(vandaag, dag);
  const { data: laatst } = await db.from("weekmenus").select("verstuurd").eq("email", email).eq("week", ymd(maandag)).maybeSingle();
  if (laatst && Date.now() - new Date(laatst.verstuurd).getTime() < 10 * 60e3) return json({ fout: "Je menu is net verstuurd. Kijk in je mailbox (en je spam)." }, 429);
  await stuurWeek(w, maandag);
  if (dag === 0) await db.from("weekmail").update({ laatst_week: ymd(maandag) }).eq("email", email);   // geen tweede mail in de ronde van vandaag
  return json({ ok: true, week: ymd(maandag) });
}

// ---------- uitschrijven ----------
async function uitschrijven(token: string, bevestigd: boolean, start = false) {
  const geldig = /^[0-9a-f-]{36}$/i.test(token), wat = start ? "startmails" : "weekmail";
  if (!bevestigd) return pagina(geldig ? `<p style="font-family:Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5">Wil je geen ${wat} meer ontvangen? Je lidmaatschap blijft gewoon lopen.</p><form method="post"><button style="font-family:Helvetica,Arial,sans-serif;font-size:15px;font-weight:bold;background:#4a1d2c;color:#fff;border:0;border-radius:999px;padding:12px 24px;cursor:pointer">Ja, geen ${wat} meer</button></form>` : "");
  const ok = geldig && !!(start ? await db.from("startmails").update({ uit: true }).eq("token", token).select("email")
    : await db.from("weekmail").update({ aan: false }).eq("token", token).select("email")).data?.length;
  const tekst = ok ? (start ? "Je krijgt geen startmails meer. Je lidmaatschap en je weekmail lopen gewoon door."
      : "Je krijgt geen weekmail meer. Je lidmaatschap blijft gewoon lopen. Je kan de weekmail altijd opnieuw aanzetten op de ledenpagina.")
    : "Deze link werkt niet (meer). Je kan de weekmail uitzetten op de ledenpagina.";
  return pagina(`<p style="font-family:Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5">${tekst}</p>`);
}
function pagina(inhoud: string) {
  if (!inhoud) inhoud = `<p style="font-family:Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5">Deze link werkt niet (meer). Je kan de weekmail uitzetten op de ledenpagina.</p>`;
  return new Response(`<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Weekmail</title></head><body style="margin:0;background:#f6ece8;font-family:Georgia,serif;color:#3b1824"><div style="max-width:520px;margin:12vh auto;padding:32px;background:#fff;border-radius:20px"><div style="font-size:26px">Eet<i style="color:#b45a6c">deeën</i></div>${inhoud}<p><a href="${SITE}/leden/" style="font-family:Helvetica,Arial,sans-serif;color:#b45a6c">Naar de ledenpagina</a></p></div></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = new URL(req.url), actie = url.searchParams.get("actie"), token = url.searchParams.get("uit"), startToken = url.searchParams.get("startuit");
  try {
    if (token) return await uitschrijven(token, req.method === "POST");
    if (startToken) return await uitschrijven(startToken, req.method === "POST", true);
    if (req.method !== "POST") return json({ fout: "niet gevonden" }, 404);
    if (actie === "ronde") { const week = await ronde(); const start = await startRonde(); return json({ ...week, start }); }
    if (actie === "nu") return await nu(req);
    return json({ fout: "onbekende actie" }, 400);
  } catch (e) {
    console.error(e);
    return json({ fout: "Er ging iets mis. Probeer het later opnieuw." }, 500);
  }
});
