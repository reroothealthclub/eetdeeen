/* Eetdeeën leden: de poort voor de app.
   - Niet ingelogd: inlogscherm (e-mail, daarna een code per mail).
   - Ingelogd: de recepten worden bij Supabase opgehaald. De database geeft ze ALLEEN aan
     een actief lid (rijbeveiliging op de server). Is iemand geen lid, dan krijgt de app niets.
   - Er staat hier geen geheime sleutel: de "publishable"/anon-sleutel is bedoeld voor de browser.
   - localStorage bewaart alleen de sessie en je eigen planning; het geeft nooit toegang. */
(function () {
  'use strict';
  const C = window.EETDEEEN_LEDEN || {};
  const $ = s => document.querySelector(s);
  const poort = $('#poort');
  const toon = (staat, info) => {
    poort.querySelectorAll('[data-staat]').forEach(el => { el.hidden = el.dataset.staat !== staat; });
    if (info != null) poort.querySelectorAll('[data-info]').forEach(el => { el.textContent = info; });
    poort.hidden = false;
  };
  const fout = (sel, tekst) => { const el = $(sel); el.textContent = tekst || ''; el.hidden = !tekst; };

  if (!C.url || !C.key || !window.supabase) { toon('fout'); return; }
  const sb = window.supabase.createClient(C.url, C.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' }
  });
  window.EETDEEEN_SB = sb;   // voor de weekmail-instelling in de app (zelfde sessie, geen geheime sleutel)
  window.EETDEEEN_UITLOGGEN = async () => { try { await sb.auth.signOut(); } finally { location.replace(location.pathname); } };
  document.querySelectorAll('[data-uitloggen]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); window.EETDEEEN_UITLOGGEN(); }));

  let email = '';
  let gestart = false;

  async function laadApp(session) {
    if (gestart) return;
    toon('laden');
    const { data, error } = await sb.from('recepten').select('data').order('volgorde');
    if (error) { toon('fout'); return; }
    if (!data || data.length === 0) { toon('geenlid', session.user.email || ''); return; }
    gestart = true;
    window.ER = data.map(r => r.data);
    const s = document.createElement('script');
    s.src = 'app.js?v=' + (C.versie || '1');
    s.onload = () => { poort.hidden = true; document.body.classList.remove('dicht'); };
    s.onerror = () => toon('fout');
    document.body.appendChild(s);
  }

  $('#pEmailForm').addEventListener('submit', async e => {
    e.preventDefault();
    email = $('#pEmail').value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { fout('#pEmailFout', 'Vul een geldig e-mailadres in.'); return; }
    fout('#pEmailFout'); const knop = $('#pEmailKnop'); knop.disabled = true;
    const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } });
    knop.disabled = false;
    if (error) { fout('#pEmailFout', error.status === 429 ? 'Even geduld: probeer het over een minuutje opnieuw.' : 'Dat lukte niet. Probeer het opnieuw.'); return; }
    toon('code', email); $('#pCode').value = ''; $('#pCode').focus();
  });

  $('#pCodeForm').addEventListener('submit', async e => {
    e.preventDefault();
    const token = $('#pCode').value.replace(/\D/g, '');
    if (token.length < 6) { fout('#pCodeFout', 'Vul de code uit de mail in.'); return; }
    fout('#pCodeFout'); const knop = $('#pCodeKnop'); knop.disabled = true;
    const { data, error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
    knop.disabled = false;
    if (error || !data.session) { fout('#pCodeFout', 'Deze code klopt niet of is verlopen. Vraag een nieuwe aan.'); return; }
    laadApp(data.session);
  });

  $('#pOpnieuw').addEventListener('click', e => { e.preventDefault(); toon('login'); });

  sb.auth.onAuthStateChange((evt, session) => { if (evt === 'SIGNED_IN' && session) laadApp(session); });
  sb.auth.getSession().then(({ data }) => { if (data.session) laadApp(data.session); else toon('login'); }, () => toon('fout'));
})();
