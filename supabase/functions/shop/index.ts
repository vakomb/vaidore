// Supabase Edge Function „shop“ - visi parduotuvės serverio veiksmai viename (mažiau šaltų paleidimų, vienas diegimas):
//   POST /functions/v1/shop/checkout        - Stripe Checkout sesija
//   GET  /functions/v1/shop/order?s=…       - padėkos puslapiui (apmokėta, kodas; įrašo užsakymą)
//   POST /functions/v1/shop/stripe-webhook  - Stripe pranešimai (parašas)
//   POST /functions/v1/shop/admin           - administratoriaus veiksmai (išsiųsta, grąžinti pinigus, pranešti, perrinkti)
//   POST /functions/v1/shop/account         - paskyros ištrynimas
//   POST /functions/v1/shop/newsletter      - naujienlaiškis: sveikinimo laiškas, atsisakymas
//   POST /functions/v1/shop/promo           - v40: nuolaidos kodo patikra (krepšelyje)
//   POST /functions/v1/shop/review          - v57: atsiliepimas (rašyti gali visi; skelbiama po peržiūros)
//   POST /functions/v1/shop/cron            - v71: kas valandą - prašymai parašyti atsiliepimą, priminimai papildyti
// Logika - ../_shared/shop.js (ta pati testuojama tools/test-api.mjs). Diegimas: supabase functions deploy shop --no-verify-jwt
import { createShop, serve, json } from "../_shared/shop.js";

const shop = createShop(Deno.env.toObject());
const routes: Record<string, (req: Request) => Promise<Response>> = {
  checkout: shop.checkout,
  order: shop.orderInfo,
  "stripe-webhook": shop.webhook,
  admin: shop.admin,
  account: shop.account,
  newsletter: shop.newsletter,
  promo: shop.promo,
  review: shop.review,
  cron: shop.cron
};
Deno.serve(
  serve(req => {
    const name = new URL(req.url).pathname.split("/").filter(Boolean).pop() || "";
    const fn = routes[name];
    return fn ? fn(req) : Promise.resolve(json(404, { error: "Nėra tokio veiksmo" }));
  })
);
