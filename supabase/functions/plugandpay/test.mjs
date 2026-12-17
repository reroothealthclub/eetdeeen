// Lokale test van de Plug&Pay-koppeling met een nagebootste Plug&Pay-API en database.
// Gebruik: node supabase/functions/plugandpay/test.mjs   (Node 22.6 of nieuwer)
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath, pathToFileURL } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url));
const PRODUCT = 442465, REROOT = 111111;
const d = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

// --- nagebootste database ---
const T = { leden: [], abonnementen: [], bestellingen: [], webhook_log: [] };
const KEY = { leden: 'email', abonnementen: 'pp_id', bestellingen: 'pp_id' };
function q(t) {
  let rows = () => T[t], f = [];
  const api = {
    select() { return api; }, eq(k, v) { f.push(r => r[k] === v); return api; }, neq(k, v) { f.push(r => r[k] !== v); return api; },
    then(res) { res({ data: rows().filter(r => f.every(g => g(r))), error: null }); },
    maybeSingle: async () => ({ data: rows().filter(r => f.every(g => g(r)))[0] ?? null, error: null }),
    upsert: async (r) => { const k = KEY[t]; const i = T[t].findIndex(x => x[k] === r[k]); i >= 0 ? T[t][i] = { ...T[t][i], ...r } : T[t].push({ ...r }); return { error: null }; },
    insert: async (r) => { T[t].push(r); return { error: null }; },
  };
  return api;
}
globalThis.__createClient = () => ({ from: q });

// --- nagebootste Plug&Pay ---
const SUBS = {}, ORDERS = {};
const sub = (id, o) => SUBS[id] = { id, status: 'active', mode: 'live', source: 'checkout', created_at: new Date().toISOString(), cancelled_at: null,
  product: { id: PRODUCT }, trial: { is_active: false, end: null }, pricing: { amount: 65.29, amount_with_tax: 79 },
  billing: { contact: { email: 'Lid@Voorbeeld.be', firstname: 'An' }, schedule: { interval: 'yearly', next_at: d(365) }, payment_options: { iban: 'NL00TEST0123456789' } }, ...o };
let apiCalls = [];
globalThis.fetch = async (url, opt) => {
  apiCalls.push(url);
  if (opt?.headers?.Authorization !== 'Bearer test-token') return { ok: false, status: 401 };
  const u = new URL(url); const m = u.pathname.match(/^\/v2\/(orders|subscriptions)(?:\/(\d+))?$/);
  if (!m) return { ok: false, status: 404 };
  let data;
  if (m[1] === 'orders') data = ORDERS[m[2]];
  else if (m[2]) data = SUBS[m[2]];
  else { const qq = (u.searchParams.get('q') || '').toLowerCase(), pid = Number(u.searchParams.get('product_id'));
    data = Object.values(SUBS).filter(s => (!pid || s.product.id === pid) && (!qq || s.billing.contact.email.toLowerCase() === qq)); }
  if (data === undefined) return { ok: false, status: 404 };
  return { ok: true, status: 200, json: async () => ({ data }) };
};

// --- Deno nabootsen en de functie laden ---
const ENV = { PLUGANDPAY_TOKEN: 'test-token', PLUGANDPAY_PRODUCT_ID: String(PRODUCT), WEBHOOK_SECRET: 'geheim123', SUPABASE_URL: 'x', SUPABASE_SERVICE_ROLE_KEY: 'x' };
globalThis.Deno = { env: { get: k => ENV[k] }, serve: h => { globalThis.__h = h; } };
const src = fs.readFileSync(path.join(dir, 'index.ts'), 'utf8').replace(/^import \{ createClient \} from .*$/m, 'const createClient = globalThis.__createClient;');
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pp-')), 'fn.ts'); fs.writeFileSync(tmp, src);
await import(pathToFileURL(tmp).href);
const call = async (body, qs = '?s=geheim123') => { const r = await __h(new Request('https://x/functions/v1/plugandpay' + qs, { method: 'POST', body: JSON.stringify(body) })); return { status: r.status, body: await r.json().catch(() => null) }; };
const lid = e => T.leden.find(r => r.email === e);

let ok = 0, fout = 0;
const check = (naam, cond, extra = '') => { cond ? ok++ : fout++; console.log((cond ? '  ok   ' : '  FOUT ') + naam + (cond ? '' : '  ' + extra)); };

// 1. nieuwe klant start proefperiode (bestelling van €0)
sub(1, { trial: { is_active: true, end: d(7) } });
ORDERS[501] = { id: 501, amount: 0, amount_with_tax: 0, is_first: true, mode: 'live', source: 'checkout', items: [{ product_id: PRODUCT }], billing: { contact: { email: 'lid@voorbeeld.be' } }, payment: { status: 'paid', paid_at: new Date().toISOString() } };
let r = await call({ trigger_type: 'order_paid', triggerable_type: 'orders', triggerable_id: 501 });
check('proef: webhook verwerkt', r.status === 200, JSON.stringify(r));
check('proef: lid krijgt status proef', lid('lid@voorbeeld.be')?.status === 'proef', JSON.stringify(lid('lid@voorbeeld.be')));
check('proef: bestelling opgeslagen', T.bestellingen.some(b => b.pp_id === 501));
check('geen IBAN of betaalgegevens opgeslagen', !JSON.stringify(T).includes('NL00TEST'));

// 2. proef wordt betalend jaarabonnement
SUBS[1].trial = { is_active: false, end: d(-1) };
r = await call({ trigger_type: 'order_paid', triggerable_type: 'subscriptions', triggerable_id: 1 });
check('betalend: status actief zonder einddatum', lid('lid@voorbeeld.be')?.status === 'actief' && lid('lid@voorbeeld.be')?.geldig_tot == null, JSON.stringify(lid('lid@voorbeeld.be')));
check('betalend: plan jaar', lid('lid@voorbeeld.be')?.plan === 'jaar');

// 3. opgezegd: toegang tot einde van de betaalde periode
SUBS[1].status = 'cancelled'; SUBS[1].cancelled_at = new Date().toISOString(); SUBS[1].billing.schedule.next_at = d(40);
await call({ triggerable_type: 'subscriptions', triggerable_id: 1 });
check('opgezegd: nog toegang tot einde periode', lid('lid@voorbeeld.be')?.status === 'actief' && lid('lid@voorbeeld.be')?.geldig_tot === d(40), JSON.stringify(lid('lid@voorbeeld.be')));

// 4. abonnement beëindigd
SUBS[1].status = 'ended';
await call({ trigger_type: 'subscription_ended', triggerable_type: 'subscriptions', triggerable_id: 1 });
check('beëindigd: status gestopt', lid('lid@voorbeeld.be')?.status === 'gestopt', JSON.stringify(lid('lid@voorbeeld.be')));

// 5. Reroot-product geeft nooit toegang
sub(2, { product: { id: REROOT }, billing: { contact: { email: 'reroot@voorbeeld.be' }, schedule: { interval: 'monthly' } } });
ORDERS[502] = { id: 502, amount: 35, mode: 'live', items: [{ product_id: REROOT }], billing: { contact: { email: 'reroot@voorbeeld.be' } }, payment: { status: 'paid' } };
r = await call({ trigger_type: 'order_paid', triggerable_type: 'orders', triggerable_id: 502 });
await call({ triggerable_type: 'subscriptions', triggerable_id: 2 });
check('Reroot-bestelling en -abonnement: geen toegang', !lid('reroot@voorbeeld.be') && !T.bestellingen.some(b => b.pp_id === 502), JSON.stringify(T.leden));

// 6. testbestelling geeft geen toegang (ALLOW_TEST_MODE uit)
sub(3, { mode: 'test', billing: { contact: { email: 'test@voorbeeld.be' }, schedule: { interval: 'monthly', next_at: d(30) } } });
await call({ triggerable_type: 'subscriptions', triggerable_id: 3 });
check('testmodus: geen toegang', !lid('test@voorbeeld.be') || lid('test@voorbeeld.be').status === 'gestopt', JSON.stringify(lid('test@voorbeeld.be')));

// 7. handmatig lid wordt niet overschreven
T.leden.push({ email: 'cadeau@voorbeeld.be', status: 'actief', bron: 'handmatig' });
sub(4, { status: 'ended', billing: { contact: { email: 'cadeau@voorbeeld.be' }, schedule: { interval: 'monthly' } } });
await call({ triggerable_type: 'subscriptions', triggerable_id: 4 });
check('handmatig lid blijft actief', lid('cadeau@voorbeeld.be')?.status === 'actief');

// 8. verkeerd of ontbrekend geheim: niets gebeurt
const voor = JSON.stringify(T.leden); apiCalls = [];
r = await call({ triggerable_type: 'subscriptions', triggerable_id: 1 }, '?s=fout');
const r2 = await call({ triggerable_type: 'subscriptions', triggerable_id: 1 }, '');
check('verkeerd geheim: 401 en geen API-oproep', r.status === 401 && r2.status === 401 && apiCalls.length === 0 && JSON.stringify(T.leden) === voor);

// 9. vervalste webhook-inhoud wordt niet geloofd (alleen het ID telt)
r = await call({ triggerable_type: 'subscriptions', triggerable_id: 999, status: 'active', email: 'hacker@voorbeeld.be' });
check('vervalste inhoud: geen lid aangemaakt', !lid('hacker@voorbeeld.be'));
r = await call({ triggerable_type: 'subscriptions', triggerable_id: '1; drop table' });
check('ongeldig ID: genegeerd', r.status === 200 && r.body.uit === 'genegeerd');

// 10. vangnet: sync zet een gemiste klant goed
sub(5, { billing: { contact: { email: 'gemist@voorbeeld.be' }, schedule: { interval: 'monthly', next_at: d(20) } }, pricing: { amount_with_tax: 7.99 } });
r = await call({}, '?s=geheim123&actie=sync');
check('sync: gemiste klant krijgt toegang', lid('gemist@voorbeeld.be')?.status === 'actief' && lid('gemist@voorbeeld.be')?.plan === 'maand', JSON.stringify(r));

// 11. GET wordt geweigerd
const g = await __h(new Request('https://x/functions/v1/plugandpay?s=geheim123'));
check('GET geweigerd', g.status === 405);

console.log(`\n${ok} geslaagd, ${fout} mislukt`);
process.exit(fout ? 1 : 0);
