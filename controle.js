/* Eetdeeën: veiligheidscontrole van de website vóór publicatie.
   Draait in GitHub bij elke publicatie (node controle.js) en lokaal na elke build.
   Faalt er één controle, dan gaat er niets online. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

function controle(SITE) {
  const fouten = [];
  const f = m => fouten.push(m);
  const alle = [];
  (function loop(d) { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); fs.statSync(p).isDirectory() ? loop(p) : alle.push(p); } })(SITE);
  const rel = p => path.relative(SITE, p).split(path.sep).join('/');
  const tekst = alle.filter(p => /\.(html|js|txt|json|css)$/.test(p) && !rel(p).startsWith('leden/vendor/'));

  // 1. Geen volledige receptenbestanden of ledenmenu's in de publieke site
  for (const p of alle) {
    const r = rel(p);
    if (/(^|\/)(data|recipes|recepten)\.js$/.test(r)) f('receptenbestand online: ' + r);
    if (/ledenmenu/i.test(r)) f('ledenmenu (betaald) online: ' + r);
    if (/\.sql$/.test(r)) f('SQL-bestand online: ' + r);
  }
  // 2. Publieke receptenlijst: bereiding alleen bij de 12 gratis recepten
  const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(SITE, 'recipes-public.js'), 'utf8'), ctx);
  const R = ctx.window.RPUB || [];
  const vrij = R.filter(r => r.free).length, lek = R.filter(r => !r.free && (r.st || r.ing || r.tip));
  if (vrij !== 12) f('verwacht 12 gratis recepten, gevonden ' + vrij);
  if (lek.length) f('bereiding van betaalde recepten publiek: ' + lek.map(r => r.id).join(', '));
  // 3. Betaalknop: live sinds 18-12-2026 (akkoord eigenaar). Alleen de vaste checkoutlink, nooit een preview- of testlink.
  const cfg = fs.readFileSync(path.join(SITE, 'config.js'), 'utf8');
  if (/test_token|testmodepp|[?&]preview=/i.test(cfg)) f('preview- of testlink in config.js');
  if (!/base:\s*'https:\/\/checkout\.rerootcoaching\.com\/checkout\/lid-van-de-club-eetdeeen'/.test(cfg)) f('checkoutlink in config.js klopt niet');
  // 4. Geen geheime sleutels
  for (const p of tekst) {
    const s = fs.readFileSync(p, 'utf8');
    if (/sb_secret_|service_role|SUPABASE_SERVICE|sk_live_|-----BEGIN [A-Z ]*PRIVATE KEY/.test(s)) f('mogelijk geheime sleutel in ' + rel(p));
  }
  // 5. De sleutel in leden/config.js moet een publieke (publishable/anon) sleutel zijn
  const lc = fs.readFileSync(path.join(SITE, 'leden', 'config.js'), 'utf8');
  const key = (lc.match(/key:\s*'([^']*)'/) || [])[1] || '';
  if (key && !key.startsWith('sb_publishable_')) {
    try {
      const role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role;
      if (role !== 'anon') f('leden/config.js bevat een sleutel met rol "' + role + '": alleen de publishable of anon-sleutel mag');
    } catch (e) { f('leden/config.js: onbekend sleuteltype'); }
  }
  // 6. De leden-app start alleen via de poort
  const li = fs.readFileSync(path.join(SITE, 'leden', 'index.html'), 'utf8');
  if (!li.includes('poort.js') || !li.includes('class="dicht"')) f('leden-app laadt zonder poort');
  if (/<script[^>]*src="data\.js"/.test(li)) f('leden-app laadt data.js');

  if (fouten.length) { console.error('Controle MISLUKT:\n - ' + fouten.join('\n - ')); process.exit(1); }
  console.log('Controle geslaagd: ' + alle.length + ' bestanden, ' + R.length + ' recepten waarvan ' + vrij + ' gratis, sleutel ' + (key ? 'publiek' : 'nog leeg') + '.');
}
module.exports = controle;
if (require.main === module) controle(path.join(__dirname, 'site'));
