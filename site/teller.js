/* Eetdeeën: bezoekersteller zonder cookies.
   Stuurt alleen "+1" naar onze eigen database (supabase/07-bezoekers.sql): welke pagina en via welk kanaal.
   Geen cookies, geen bezoekersnummer, geen IP-adres in de tabel. Werkt de teller niet, dan merkt de bezoeker niets. */
(function () {
  const URL_ = 'https://tzlxgsgnwrzvbxgfvhzd.supabase.co/rest/v1/rpc/tel';
  const KEY = 'sb_publishable_mQZ3oV5Nm2yThd_a2Ve7tw_w9PaKxlo'; // publieke sleutel
  const test = /[?&]teltest\b/.test(location.search);
  if (!test && !/^(www\.)?eetdeeen\.com$/.test(location.hostname)) return;
  if (navigator.webdriver || navigator.globalPrivacyControl) return;
  try { if (localStorage.getItem('ed-niet-tellen')) return; } catch (e) {}   // gezet door de beheerpagina

  const nav = (performance.getEntriesByType('navigation')[0] || {}).type || 'navigate';
  const stuk = location.pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, '').split('/').filter(Boolean).pop() || 'home';
  let ref = '';
  try { ref = new URL(document.referrer).hostname; } catch (e) {}
  const intern = /(^|\.)eetdeeen\.com$/.test(ref);
  const utm = (new URLSearchParams(location.search).get('utm_source') || '').toLowerCase();
  const via = [utm, ref, navigator.userAgent.match(/Instagram|FBAN|FBAV/) ? (/Instagram/.test(navigator.userAgent) ? 'instagram' : 'facebook') : ''].filter(Boolean)[0] || '';
  const bron = /instagram|^ig$/.test(via) ? 'instagram' : /facebook|^fb$/.test(via) ? 'facebook' : /youtu/.test(via) ? 'youtube'
    : /whatsapp|^wa\.me$/.test(via) ? 'whatsapp' : /mail|outlook|brevo/.test(via) ? 'mail' : /google/.test(via) ? 'google'
    : /bing|duckduckgo|ecosia|yahoo/.test(via) ? 'zoekmachine' : via && !intern ? 'andere' : 'rechtstreeks';

  const tel = soort => {
    try {
      fetch(URL_, { method: 'POST', keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer',
        headers: { apikey: KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_soort: soort, p_pagina: stuk, p_bron: bron }) }).catch(() => {});
    } catch (e) {}
  };

  if (nav === 'navigate') { tel('pagina'); if (!intern) tel('bezoek'); }   // herladen telt niet mee

  const lid = document.getElementById('opts');
  if (lid && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); tel('prijzen'); } }, { threshold: .5 });
    io.observe(lid);
  }
  let geklikt = false;
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href*="checkout.rerootcoaching.com"]');
    if (a && !geklikt) { geklikt = true; tel('betaalknop'); }
  }, true);
})();
