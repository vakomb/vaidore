# Stripe mokėjimai (v39)

Parduotuvė naudoja **Stripe Checkout** (Stripe puslapis): kortelė, Apple Pay, Google Pay, Link ir kiti būdai, įjungti
Stripe → Settings → Payment methods. Apple Pay domeno patvirtinti nereikia - Checkout veikia Stripe domene.
Kainas, likučius ir pristatymą visada tikrina serveris (`supabase/functions/_shared/shop.js`), naršyklė siunčia tik
prekių id, talpas ir kiekius.

## Kaip veikia

1. Krepšelis → `shop/checkout` → Stripe Checkout sesija (kainos su PVM, pristatymas pagal šalies zoną, kalba LT / EN,
   langas galioja 35 min., po mygtuku - nuoroda į pirkimo sąlygas, įmonėms - PVM kodo laukas).
2. Apmokėta → Stripe grąžina į `aciu` / `en/thank-you` (`shop/order` įrašo užsakymą, jei webhook dar neatėjo) ir siunčia
   webhook `shop/stripe-webhook` (parašas tikrinamas, ±5 min.).
3. Webhook įvykiai:
   - `checkout.session.completed`, `checkout.session.async_payment_succeeded` - užsakymas įrašomas vieną kartą
     (`vd_record_order`: likučiai sumažinami toje pačioje transakcijoje), mėginukų kodas, laiškai: savininkui (LT) ir
     patvirtinimas pirkėjui jo kalba (prekės, pristatymas, PVM, kodas, rekvizitai). Laiškai - vieną kartą (`orders.mailed`).
   - `checkout.session.async_payment_failed` - užsakymas neįrašomas, pirkėjui laiškas su nuoroda į krepšelį.
   - `charge.refunded` - grąžinta suma (`orders.amount_refunded`, ir dalinai), visa suma - būsena „Grąžinta“ ir likučiai
     atgal (`vd_refund_order`), pirkėjui laiškas. Veikia ir grąžinus Stripe skydelyje.
   - `charge.dispute.created` - ginčas pažymimas užsakyme (`orders.dispute`), savininkui laiškas su nuoroda.
4. Administravime: užsakymas → „Grąžinti pinigus“ (visa likusi suma arba dalis), PVM, įmonės PVM kodas, grąžinta suma, ginčas.
5. Nustatymai → „Apmokėjimas ir PVM“ (`settings.payments`): Stripe Tax, sąskaita faktūra PDF, PVM kodo laukas,
   privalomas sutikimas su sąlygomis.

## Bandymas (test režimas)

1. Supabase → Edge Functions → Secrets: `STRIPE_SECRET_KEY` = `sk_test_…`, `STRIPE_WEBHOOK_SECRET` = test webhook `whsec_…`,
   `SITE_URL` = `https://vaidore.com`, `RESEND_API_KEY`, `MAIL_FROM` (pvz. `Vaidore <uzsakymai@vaidore.com>`).
2. Migracija `20261201090000_payments.sql`, funkcija `shop` įdiegta (`npx supabase functions deploy shop --project-ref zzcafgpamvqbphztoalc --no-verify-jwt`).
3. Pirkimas kortele `4242 4242 4242 4242` (bet kuri ateities data, CVC), 3D Secure - `4000 0027 6000 3184`,
   atmesta - `4000 0000 0000 0002`. Patikrinti: užsakymas skydelyje, likutis sumažėjo, abu laiškai, padėkos puslapis,
   grąžinimas (dalinis ir visas) - laiškas ir likučiai.

## Perjungimas į tikrus mokėjimus (live)

1. Stripe paskyros aktyvavimas (Vako Group, MB): įmonės duomenys, vadovo tapatybė, banko sąskaita išmokoms.
2. Stripe → Settings: Public details (pavadinimas „Vaidore“, el. paštas, telefonas, sąlygų ir privatumo adresai),
   Branding (logotipas, juoda), Customer emails („Successful payments“, „Refunds“), Payment methods (kortelės, Apple Pay,
   Google Pay, Link), statement descriptor `VAIDORE.COM`.
3. PVM: jei įmonė PVM mokėtoja - Stripe → Tax → Registrations (Lietuva; pardavimams kitoms ES šalims virš 10 000 € per
   metus - OSS), tada skydelyje įjungti „Stripe Tax“ (ir, jei reikia, „Sąskaita faktūra“).
4. Live webhook: `https://zzcafgpamvqbphztoalc.supabase.co/functions/v1/shop/stripe-webhook`, 5 įvykiai (žr. aukščiau).
5. Supabase Secrets: `STRIPE_SECRET_KEY` = `sk_live_…`, `STRIPE_WEBHOOK_SECRET` = live `whsec_…`.
6. Skydelis → Nustatymai → Įmonės rekvizitai (be šablonų „[…]“) - rodomi poraštėje, sąlygose ir laiškuose.
7. Resend: patvirtintas domenas vaidore.com, `MAIL_FROM` iš jo.
8. Vienas tikras pirkimas mažiausios kainos preke ir grąžinimas iš skydelio.

## Būsena (2026-12-01, live)

Atlikta:

- Paskyra acct_1UhaKTJbgvqFC3X6 (Vako Group, MB) - aktyvi, mokėjimai ir išmokos įjungti, Swedbank sąskaita susieta.
- Public details: pavadinimas „Vaidore“, svetainė `https://vaidore.com`, pagalba `https://vaidore.com/pagalba`,
  sąlygos `/salygos`, privatumas `/privatumas`, pagalbos el. paštas `vaidoreperfumes@gmail.com` (kol `info@vaidore.com`
  neturi pašto dėžutės), statement descriptor `VAIDORE`.
- Branding: pagrindinė ir akcento spalva `#111111`.
- Mokėjimo būdai (dinamiškai, kode `payment_method_types` nenurodomi): kortelės, Apple Pay, Google Pay, Revolut Pay.
- Išmokų greitis - pagreitintas (3 darbo dienos, nemokamai).
- Stripe kvitai (Customer emails) - išjungti: patvirtinimo ir grąžinimo laiškus siunčia parduotuvė pati, pirkėjo kalba
  (Stripe kvitai lietuviškai nebūna, būtų dubliai).
- Live webhook we_1UhdjvJbgvqFC3X6Df22LD2I (5 įvykiai), Supabase Secrets: `STRIPE_SECRET_KEY` (restricted live raktas),
  `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `MAIL_FROM`, `ORDER_EMAIL_TO`. Resend domenas vaidore.com (eu-west-1) patvirtintas.
- v39b: pirkėjas, įsimintas iš test režimo, nebelaužia apmokėjimo (sukuriamas naujas).

Liko savininkui:

- Branding → Icon ir Logo: įkelti `vaidore-icon.png` ir `vaidore-logo.png` (projekto failai `stripe/`).
- Išmokos: „Automatic payouts“ → Daily (dabar - rankinės).
- Senoje test (sandbox) paskyroje išjungti webhook, kuris rodo į tą patį adresą (gauna 400).
