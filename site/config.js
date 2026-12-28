/* Eetdeeën: één plek voor alle lidmaatschapsgegevens.
   Pas prijzen, proefperiode en checkoutlinks alleen hier aan.
   Geen geheime sleutels in dit bestand: het is voor iedereen leesbaar. */
window.EETDEEEN = {
  trialDays: 7,
  plans: {
    yearly:  { label: 'Jaarlidmaatschap',  price: 79.00, per: 'jaar',  months: 12 },
    monthly: { label: 'Maandlidmaatschap', price: 7.99,  per: 'maand', months: 1 }
  },
  defaultPlan: 'monthly',
  vatNote: 'Alle prijzen inclusief btw.',
  /* Eén permanente checkoutlink. Beide plannen staan in dezelfde Plug&Pay-checkout,
     met het maandplan standaard geselecteerd (in Plug&Pay ingesteld; houd dit gelijk aan defaultPlan). Geen preview- of testlinks hier. */
  checkout: {
    base: 'https://checkout.rerootcoaching.com/checkout/lid-van-de-club-eetdeeen'
  },
  /* AAN sinds 18-12-2026, op expliciet akkoord van de eigenaar. Op false zetten = betaalknop meteen uit. */
  checkoutLive: true,
  legalEntity: 'Reroot Coaching',
  /* Bedrijfsgegevens voor voorwaarden, privacy en footer. Leeg = zichtbaar invulvak. */
  company: {
    name: 'Reroot Coaching',
    address: 'Slachthuisstraat 35a, 3680 Maaseik',
    kbo: 'BE 0754.790.454',
    email: 'eetdeeen@outlook.com',
    phone: '0465 07 67 97'   /* bewust niet getoond op de site */
  },
  /* Plug&Pay-referenties, alleen ter documentatie (niet geheim). */
  plugandpay: { shopId: 13203, productId: 442465, checkoutId: 439151 }
};
