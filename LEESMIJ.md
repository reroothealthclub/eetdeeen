# Eetdeeën website

Gezonde maaltijdideeën voor drukke weken. Eetdeeën is een merk van Reroot Coaching.

| Map | Wat |
|---|---|
| `site/` | De website die GitHub Pages online zet. Alleen de 12 gratis recepten staan er volledig in. |
| `site/leden/` | De leden-app. De recepten komen pas na het inloggen uit Supabase, en alleen voor actieve leden. |
| `site/beheer/` | Het verkoopoverzicht, alleen voor beheerders. |
| `supabase/` | Database (SQL), de serverfunctie `plugandpay` en de tests ervan. |
| `controle.js` | De veiligheidscontrole die vóór elke publicatie draait. |

- **De betaalde recepten staan NIET in deze repository.** Ze gaan rechtstreeks naar Supabase.
- **Wijzigen doe je niet hier**, maar in de bronbestanden. Daarna draai je `node hosting/bouw-repo.js`.
- **Publiceren:** push naar `main`. GitHub draait eerst `node controle.js`. Mislukt die controle, dan gaat er niets online.
- **De koppeling testen:** `node supabase/functions/plugandpay/test.mjs` (Node 22.6 of nieuwer).
