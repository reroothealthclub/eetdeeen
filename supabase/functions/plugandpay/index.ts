// Eetdeeën: koppeling Plug&Pay → ledentabel (Supabase Edge Function "plugandpay").
//
// Aanroepen:
//   POST /functions/v1/plugandpay?s=<WEBHOOK_SECRET>             webhook van Plug&Pay (Webhooks V2)
//   POST /functions/v1/plugandpay?s=<WEBHOOK_SECRET>&actie=sync  alle Eetdeeën-abonnementen nalopen (elk kwartier)
//
// Veiligheid:
//   * Zonder het juiste geheim in de URL doet de functie niets.
//   * De inhoud van de webhook wordt NIET vertrouwd: alleen het ID wordt gebruikt. Bestelling en abonnement
//     worden altijd opnieuw opgehaald bij https://api.plugandpay.com/v2 met PLUGANDPAY_TOKEN (alleen op de server).
//   * Alleen het product PLUGANDPAY_PRODUCT_ID (Eetdeeën) telt. Reroot-producten geven nooit toegang.
//   * Testbestellingen (mode "test") geven alleen toegang als ALLOW_TEST_MODE=true (bij het testen).
//   * We bewaren geen betaalgegevens (geen IBAN of kaart), alleen de velden hieronder.
//
// Geheimen (Supabase > Edge Functions > Secrets): PLUGANDPAY_TOKEN, PLUGANDPAY_PRODUCT_ID, WEBHOOK_SECRET,
// optioneel ALLOW_TEST_MODE. SUPABASE_URL en SUPABASE_SERVICE_ROLE_KEY zet Supabase zelf.

import { createClient } from "jsr:@supabase/supabase-js@2";

const API = "https://api.plugandpay.com";
const env = (k: string) => Deno.env.get(k) ?? "";
const TOKEN = env("PLUGANDPAY_TOKEN");
const PRODUCT = Number(env("PLUGANDPAY_PRODUCT_ID") || "0");
const SECRET = env("WEBHOOK_SECRET");
const ALLOW_TEST = env("ALLOW_TEST_MODE") === "true";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

// ---------- Plug&Pay API ----------
async function pp(path: string): Promise<any> {
  const r = await fetch(API + path, { headers: { Accept: "application/json", Authorization: `Bearer ${TOKEN}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Plug&Pay ${path} gaf ${r.status}`);
  return (await r.json()).data;
}
const SUB_INCLUDE = "?include=billing,trial,pricing,product";
const datum = (v?: string | null) => (v ? String(v).slice(0, 10) : null);
const vandaag = () => new Date().toISOString().slice(0, 10);
const later = (a: string | null, b: string | null) => (!a ? b : !b ? a : a > b ? a : b);
const planVan = (iv?: string) => (iv === "yearly" ? "jaar" : iv === "monthly" ? "maand" : iv === "quarterly" ? "kwartaal" : null);

// ---------- Abonnement verwerken ----------
async function verwerkAbonnement(s: any): Promise<string> {
  if (!s) return "abonnement niet gevonden";
  const productId = Number(s.product?.id ?? 0);
  if (productId !== PRODUCT) return `ander product (${productId}) genegeerd`;
  const email = String(s.billing?.contact?.email ?? "").trim().toLowerCase();
  if (!email.includes("@")) return "abonnement zonder e-mail";
  const sched = s.billing?.schedule ?? {};
  const rij = {
    pp_id: s.id,
    email,
    voornaam: s.billing?.contact?.firstname ?? null,
    status: s.status,
    plan: planVan(sched.interval),
    bedrag: s.pricing?.amount_with_tax ?? s.pricing?.amount ?? null,
    proef_actief: !!s.trial?.is_active,
    proef_einde: datum(s.trial?.end),
    gestart_op: s.created_at ?? null,
    opgezegd_op: s.cancelled_at ?? null,
    volgende_betaling: datum(sched.next_at),
    bron: s.source ?? null,
    modus: s.mode ?? "live",
    bijgewerkt: new Date().toISOString(),
  };
  const { error } = await db.from("abonnementen").upsert(rij, { onConflict: "pp_id" });
  if (error) throw new Error("opslaan abonnement: " + error.message);
  return await herbereken(email);
}

// Toegang voor één e-mailadres afleiden uit al zijn Eetdeeën-abonnementen.
async function herbereken(email: string): Promise<string> {
  const { data: subs, error } = await db.from("abonnementen").select("*").eq("email", email);
  if (error) throw new Error("lezen abonnementen: " + error.message);
  const tellen = (subs ?? []).filter((s: any) => s.modus === "live" || ALLOW_TEST);
  let beste: { status: string; tot: string | null; plan: string | null; id: number } | null = null;
  for (const s of tellen) {
    let status = "gestopt", tot: string | null = null;
    if (s.status === "active") {
      status = s.proef_actief ? "proef" : "actief";
      tot = null; // loopt door zolang Plug&Pay het actief houdt
    } else if (s.status === "cancelled") {
      // opgezegd: toegang tot het einde van de betaalde periode of de proefperiode
      tot = later(s.proef_actief ? s.proef_einde : null, s.volgende_betaling) ?? vandaag();
      status = tot >= vandaag() ? (s.proef_actief ? "proef" : "actief") : "gestopt";
    }
    const kand = { status, tot, plan: s.plan, id: s.pp_id };
    const score = (k: typeof kand) => (k.status === "gestopt" ? 0 : k.tot === null ? 3 : 2);
    if (!beste || score(kand) > score(beste) || (score(kand) === score(beste) && (kand.tot ?? "") > (beste.tot ?? ""))) beste = kand;
  }
  const { data: bestaand } = await db.from("leden").select("bron,status").eq("email", email).maybeSingle();
  if (bestaand && bestaand.bron === "handmatig") return `${email}: handmatig lid, niet aangepast`;
  if (!beste) return `${email}: geen geldig abonnement`;
  const { error: e2 } = await db.from("leden").upsert({
    email, status: beste.status, plan: beste.plan, geldig_tot: beste.status === "gestopt" ? null : beste.tot,
    plugandpay_bestelling: String(beste.id), bron: "plugandpay",
  }, { onConflict: "email" });
  if (e2) throw new Error("opslaan lid: " + e2.message);
  return `${email}: ${beste.status}${beste.tot ? " tot " + beste.tot : ""}`;
}

// ---------- Bestelling verwerken ----------
async function verwerkBestelling(id: string): Promise<string> {
  const o = await pp(`/v2/orders/${encodeURIComponent(id)}?include=billing,items,payment`);
  if (!o) return "bestelling niet gevonden";
  const items: any[] = o.items ?? [];
  if (!items.some((i) => Number(i.product_id) === PRODUCT)) return "bestelling zonder Eetdeeën-product genegeerd";
  const email = String(o.billing?.contact?.email ?? "").trim().toLowerCase();
  const { error } = await db.from("bestellingen").upsert({
    pp_id: o.id, email: email || null, bedrag: o.amount_with_tax ?? o.amount ?? null,
    betaalstatus: o.payment?.status ?? null, betaald_op: o.payment?.paid_at ?? null,
    eerste: o.is_first ?? null, bron: o.source ?? null, modus: o.mode ?? "live", bijgewerkt: new Date().toISOString(),
  }, { onConflict: "pp_id" });
  if (error) throw new Error("opslaan bestelling: " + error.message);
  if (!email) return "bestelling opgeslagen, geen e-mail";
  // de abonnementen van deze klant opnieuw ophalen (daar komt de toegang uit)
  const subs: any[] = (await pp(`/v2/subscriptions${SUB_INCLUDE}&product_id=${PRODUCT}&q=${encodeURIComponent(email)}&limit=25`)) ?? [];
  const uit: string[] = [];
  for (const s of subs) if (String(s.billing?.contact?.email ?? "").toLowerCase() === email) uit.push(await verwerkAbonnement(s));
  return `bestelling ${o.id} opgeslagen; ` + (uit.join("; ") || "nog geen abonnement gevonden");
}

// ---------- Volledige controle (vangnet) ----------
async function sync(): Promise<string> {
  let pagina = 1, n = 0;
  const gezien = new Set<string>();
  while (pagina <= 50) {
    const lijst: any[] = (await pp(`/v2/subscriptions${SUB_INCLUDE}&product_id=${PRODUCT}&limit=100&page=${pagina}`)) ?? [];
    for (const s of lijst) { await verwerkAbonnement(s); n++; const e = String(s.billing?.contact?.email ?? "").toLowerCase(); if (e) gezien.add(e); }
    if (lijst.length < 100) break;
    pagina++;
  }
  // verlopen toegang (opgezegd, periode voorbij) bijwerken voor wie niet meer in de lijst stond
  const { data: oud } = await db.from("leden").select("email").eq("bron", "plugandpay").neq("status", "gestopt");
  for (const r of oud ?? []) if (!gezien.has(r.email)) await herbereken(r.email);
  return `sync: ${n} abonnementen nagekeken`;
}

async function log(trigger: string | null, type: string | null, id: string | null, uitkomst: string) {
  await db.from("webhook_log").insert({ trigger_type: trigger, object_type: type, object_id: id, uitkomst: uitkomst.slice(0, 500) });
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method !== "POST") return new Response("Alleen POST", { status: 405 });
  if (!SECRET || url.searchParams.get("s") !== SECRET) return new Response("Niet toegestaan", { status: 401 });
  if (!TOKEN || !PRODUCT) return new Response("Niet ingesteld", { status: 500 });
  try {
    if (url.searchParams.get("actie") === "sync") {
      const uit = await sync();
      await log("sync", null, null, uit);
      return Response.json({ ok: true, uit });
    }
    const body: any = await req.json().catch(() => ({}));
    // Webhook (V1) en Webhook V2 sturen een andere vorm; we lezen beide.
    const d = body.data ?? body.resource ?? body.payload ?? {};
    const trigger = String(body.trigger_type ?? body.event ?? body.trigger ?? body.type ?? "") || null;
    const type = String(body.triggerable_type ?? body.resource_type ?? body.object_type ?? body.object ?? d.type ?? d.object ?? trigger ?? "").toLowerCase();
    const ruwId = body.triggerable_id ?? body.resource_id ?? body.object_id ?? d.id ?? body.id ?? null;
    const id = ruwId != null ? String(ruwId) : null;
    let uit: string;
    if (id && /^\d+$/.test(id) && /order|bestelling/.test(type)) uit = await verwerkBestelling(id);
    else if (id && /^\d+$/.test(id) && /subscription|abonnement/.test(type)) uit = await verwerkAbonnement(await pp(`/v2/subscriptions/${id}${SUB_INCLUDE}`));
    else {
      // Vorm niet herkend: alles veilig opnieuw ophalen bij Plug&Pay (zelfde controle als het kwartier-vangnet).
      uit = "vorm onbekend (sleutels: " + Object.keys(body).join(",").slice(0, 120) + "), volledige controle gedaan; " + await sync();
    }
    await log(trigger, type, id, uit);
    return Response.json({ ok: true, uit });
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    await log("fout", null, null, m).catch(() => {});
    // 500 zodat Plug&Pay het later opnieuw probeert; het kwartier-vangnet vangt het ook op
    return Response.json({ ok: false, fout: m }, { status: 500 });
  }
});
