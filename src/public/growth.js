/* Vaidore - matavimas ir reklamų žymos (v71, „Augimo įrankiai“). Vienas failas visiems puslapiams: programėlei (index.html)
   ir statiniams puslapiams (aciu, salygos, privatumas). Įkeliamas defer, be priklausomybių.
   - Slapukų sutikimas: juosta ekrano apačioje (ne iššokantis langas), trys lygūs pasirinkimai, sutikimas - localStorage
     vaidore_consent_v1 ({ v, a: statistika, m: rinkodara, t }). Google Consent Mode v2 (numatyta - viskas denied).
   - Google Analytics 4, Google Ads, Meta Pixel - įkeliami tik pagal sutikimą („basic“ režimas). „advanced“ režime
     Google žyma įkeliama iškart, bet be slapukų, kol nėra sutikimo (anoniminiai signalai modeliavimui).
   - Nustatymai: window.vdTags.init(cfg) - programėlė (42-growth.js) iš settings.growth pagal rinką; statiniams puslapiams -
     window.VD_GROWTH (surinkimo metu, tools/growth-build.mjs).
   cfg = { lang, consent: "basic"|"advanced", ga4, gads, gadsLabel, meta, currency }
   Įvykiai: vdTags.event("view_item" | "add_to_cart" | "begin_checkout" | "purchase" | "lead" | "search", data)
   data = { value, currency, items: [{ id, name, category, price, qty }], id (užsakymo / įvykio id), query } */
(function () {
  "use strict";
  if (window.vdTags) return;
  var KEY = "vaidore_consent_v1";
  var VER = 1;
  var cfg = null;
  var loaded = { g: false, m: false };
  var queue = [];
  var TX = {
    lt: {
      title: "Slapukai",
      text: "Būtinieji slapukai reikalingi krepšeliui ir apmokėjimui. Su jūsų sutikimu naudojame ir statistikos bei rinkodaros slapukus (Google, Meta) - kad suprastume, kas jums patinka, ir rodytume tinkamesnius pasiūlymus.",
      all: "Priimti visus",
      need: "Tik būtini",
      set: "Nustatymai",
      save: "Išsaugoti",
      a: "Statistika",
      aSub: "Google Analytics - kurie puslapiai ir prekės lankomi",
      m: "Rinkodara",
      mSub: "Google Ads, Meta - reklamos efektyvumas ir pakartotinis rodymas",
      n: "Būtini",
      nSub: "Krepšelis, kalba, šalis, apmokėjimas - visada įjungti",
      more: "Privatumo politika",
      priv: "privatumas"
    },
    en: {
      title: "Cookies",
      text: "Essential cookies keep your bag and checkout working. With your consent we also use analytics and marketing cookies (Google, Meta) to understand what you like and show you better offers.",
      all: "Accept all",
      need: "Essential only",
      set: "Settings",
      save: "Save",
      a: "Analytics",
      aSub: "Google Analytics - which pages and products are visited",
      m: "Marketing",
      mSub: "Google Ads, Meta - ad performance and remarketing",
      n: "Essential",
      nSub: "Bag, language, country, checkout - always on",
      more: "Privacy policy",
      priv: "en/privacy"
    },
    pl: {
      title: "Pliki cookie",
      text: "Niezbędne pliki cookie zapewniają działanie koszyka i płatności. Za Twoją zgodą używamy też analitycznych i marketingowych plików cookie (Google, Meta), aby lepiej poznać Twoje preferencje i pokazywać trafniejsze oferty.",
      all: "Akceptuj wszystkie",
      need: "Tylko niezbędne",
      set: "Ustawienia",
      save: "Zapisz",
      a: "Analityka",
      aSub: "Google Analytics - które strony i produkty są odwiedzane",
      m: "Marketing",
      mSub: "Google Ads, Meta - skuteczność reklam i remarketing",
      n: "Niezbędne",
      nSub: "Koszyk, język, kraj, płatność - zawsze włączone",
      more: "Polityka prywatności",
      priv: "pl/polityka-prywatnosci"
    }
  };
  function tx() {
    var l = (cfg && cfg.lang) || document.documentElement.lang;
    return TX[TX[l] ? l : "lt"];
  }
  function read() {
    try {
      var c = JSON.parse(localStorage.getItem(KEY) || "null");
      return c && c.v === VER ? c : null;
    } catch (e) {
      return null;
    }
  }
  function write(a, m) {
    var c = { v: VER, a: !!a, m: !!m, t: Date.now() };
    try {
      localStorage.setItem(KEY, JSON.stringify(c));
    } catch (e) {}
    return c;
  }
  window.dataLayer = window.dataLayer || [];
  function gtag() {
    window.dataLayer.push(arguments);
  }
  window.gtag = window.gtag || gtag;
  // Consent Mode v2: kol nėra sutikimo - viskas „denied“
  gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied", wait_for_update: 500 });
  gtag("set", "ads_data_redaction", true);
  gtag("set", "url_passthrough", true);

  function addScript(src) {
    var s = document.createElement("script");
    s.async = true;
    s.src = src;
    document.head.appendChild(s);
  }
  function hasGoogle() {
    return !!(cfg && (cfg.ga4 || cfg.gads));
  }
  function loadGoogle() {
    if (loaded.g || !hasGoogle()) return;
    loaded.g = true;
    addScript("https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(cfg.ga4 || cfg.gads));
    gtag("js", new Date());
    if (cfg.ga4) gtag("config", cfg.ga4, { send_page_view: false });
    if (cfg.gads) gtag("config", cfg.gads);
  }
  function loadMeta() {
    if (loaded.m || !cfg || !cfg.meta) return;
    loaded.m = true;
    /* Meta Pixel - oficialus įkėlimo kodas */
    (function (f, b, e, v, n, t, s) {
      if (f.fbq) return;
      n = f.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!f._fbq) f._fbq = n;
      n.push = n;
      n.loaded = !0;
      n.version = "2.0";
      n.queue = [];
      t = b.createElement(e);
      t.async = !0;
      t.src = v;
      s = b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t, s);
    })(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
    window.fbq("init", cfg.meta);
  }
  function apply(c) {
    if (!cfg) return;
    gtag("consent", "update", {
      analytics_storage: c && c.a ? "granted" : "denied",
      ad_storage: c && c.m ? "granted" : "denied",
      ad_user_data: c && c.m ? "granted" : "denied",
      ad_personalization: c && c.m ? "granted" : "denied"
    });
    if (hasGoogle() && (cfg.consent === "advanced" || (c && (c.a || c.m)))) loadGoogle();
    if (c && c.m) loadMeta();
    flush();
  }
  function ready() {
    var c = read();
    return { a: !!(c && c.a), m: !!(c && c.m) };
  }
  function flush() {
    var q = queue;
    queue = [];
    for (var i = 0; i < q.length; i++) send(q[i][0], q[i][1]);
  }
  var GA = { view_item: "view_item", add_to_cart: "add_to_cart", begin_checkout: "begin_checkout", purchase: "purchase", lead: "generate_lead", search: "search", view_cart: "view_cart" };
  var FB = { view_item: "ViewContent", add_to_cart: "AddToCart", begin_checkout: "InitiateCheckout", purchase: "Purchase", lead: "Lead", search: "Search" };
  function send(name, d) {
    var c = ready();
    var cur = (d.currency || cfg.currency || "EUR").toUpperCase();
    var items = d.items || [];
    if (name === "page_view") {
      if (loaded.g && cfg.ga4) gtag("event", "page_view", { page_location: location.href, page_title: document.title, send_to: cfg.ga4 });
      if (loaded.m && c.m) window.fbq("track", "PageView");
      return;
    }
    if (loaded.g && cfg.ga4 && GA[name]) {
      var gp = { currency: cur, value: d.value, send_to: cfg.ga4 };
      if (items.length)
        gp.items = items.map(function (x) {
          return { item_id: x.id, item_name: x.name, item_category: x.category, price: x.price, quantity: x.qty || 1 };
        });
      if (name === "purchase") gp.transaction_id = d.id;
      if (name === "search") gp = { search_term: d.query, send_to: cfg.ga4 };
      gtag("event", GA[name], gp);
    }
    if (loaded.g && cfg.gads && name === "purchase" && cfg.gadsLabel) gtag("event", "conversion", { send_to: cfg.gads + "/" + cfg.gadsLabel, value: d.value, currency: cur, transaction_id: d.id });
    if (loaded.m && c.m && FB[name]) {
      var fp = { currency: cur, value: d.value };
      if (items.length) {
        fp.content_ids = items.map(function (x) {
          return x.id;
        });
        fp.contents = items.map(function (x) {
          return { id: x.id, quantity: x.qty || 1, item_price: x.price };
        });
        fp.content_type = "product";
        fp.num_items = items.reduce(function (s, x) {
          return s + (x.qty || 1);
        }, 0);
      }
      if (name === "search") fp = { search_string: d.query };
      if (name === "lead") fp = {};
      // eventID - tas pats kaip serverio Conversions API (Stripe sesijos id), kad Meta nesuskaičiuotų dukart
      window.fbq("track", FB[name], fp, d.id ? { eventID: String(d.id) } : undefined);
    }
  }
  function event(name, data) {
    if (!cfg) return;
    var d = data || {};
    if (!loaded.g && !loaded.m) {
      // Dar neįkelta (laukiama sutikimo ar skripto) - į eilę (iki 30), išsiųsime gavus sutikimą
      if (queue.length < 30) queue.push([name, d]);
      return;
    }
    try {
      send(name, d);
    } catch (e) {}
  }

  // ── Sutikimo juosta (be iššokančio lango: apačioje, puslapis naudojamas toliau) ──
  var bar = null;
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }
  function row(name, title, sub, on, locked) {
    var l = el("label", "ckRow");
    var t = el("span", "ckRowTxt");
    t.appendChild(el("b", "", title));
    t.appendChild(el("small", "", sub));
    var i = el("input", "ckSw");
    i.type = "checkbox";
    i.name = name;
    i.checked = !!on;
    if (locked) i.disabled = true;
    l.appendChild(t);
    l.appendChild(i);
    return l;
  }
  function close() {
    if (!bar) return;
    bar.classList.remove("in");
    var b = bar;
    bar = null;
    setTimeout(function () {
      b.remove();
    }, 260);
  }
  function choose(a, m) {
    apply(write(a, m));
    close();
    if (window.vdTagsOnConsent) window.vdTagsOnConsent(ready());
  }
  function open(withSettings) {
    if (!cfg || !document.body) return;
    if (bar) bar.remove();
    var T = tx();
    var c = read();
    bar = el("section", "ckBar");
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", T.title);
    var inner = el("div", "ckIn");
    var head = el("p", "ckTitle", T.title);
    var p = el("p", "ckText", T.text + " ");
    var a = el("a", "", T.more);
    a.href = T.priv;
    p.appendChild(a);
    inner.appendChild(head);
    inner.appendChild(p);
    var set = el("div", "ckSet");
    set.hidden = !withSettings;
    set.appendChild(row("n", T.n, T.nSub, true, true));
    set.appendChild(row("a", T.a, T.aSub, c ? c.a : false));
    set.appendChild(row("m", T.m, T.mSub, c ? c.m : false));
    inner.appendChild(set);
    var acts = el("div", "ckActs");
    var bAll = el("button", "ckBtn ckPrimary", T.all);
    var bNeed = el("button", "ckBtn", T.need);
    var bSet = el("button", "ckBtn", withSettings ? T.save : T.set);
    [bAll, bNeed, bSet].forEach(function (b) {
      b.type = "button";
    });
    bAll.onclick = function () {
      choose(true, true);
    };
    bNeed.onclick = function () {
      choose(false, false);
    };
    bSet.onclick = function () {
      if (set.hidden) {
        set.hidden = false;
        bSet.textContent = T.save;
        return;
      }
      choose(set.querySelector("[name=a]").checked, set.querySelector("[name=m]").checked);
    };
    acts.appendChild(bAll);
    acts.appendChild(bNeed);
    acts.appendChild(bSet);
    inner.appendChild(acts);
    bar.appendChild(inner);
    document.body.appendChild(bar);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (bar) bar.classList.add("in");
      });
    });
  }
  function active() {
    return !!(cfg && (cfg.ga4 || cfg.gads || cfg.meta));
  }
  function init(next) {
    var was = cfg ? JSON.stringify(cfg) : "";
    cfg = next && typeof next === "object" ? next : null;
    if (!active()) {
      if (bar) close();
      return;
    }
    if (was === JSON.stringify(cfg) && (loaded.g || loaded.m || bar)) return;
    var c = read();
    apply(c);
    if (!c) {
      if (document.body) open(false);
      else document.addEventListener("DOMContentLoaded", function () {
        open(false);
      });
    }
  }
  // Slapukų nustatymai (poraštės nuoroda „Slapukai“ - data-cookie-settings)
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest && e.target.closest("[data-cookie-settings]");
    if (!t || !active()) return;
    e.preventDefault();
    open(true);
  });
  // Meta naršyklės identifikatoriai (_fbp, _fbc) - Conversions API sujungia serverio įvykį su naršykle
  function ids() {
    var c = ready();
    if (!c.m) return null;
    var m = function (n) {
      var r = document.cookie.match(new RegExp("(?:^|; )" + n + "=([^;]*)"));
      return r ? decodeURIComponent(r[1]) : "";
    };
    var fbc = m("_fbc");
    if (!fbc) {
      var q = location.search.match(/[?&]fbclid=([^&]+)/);
      if (q) fbc = "fb.1." + Date.now() + "." + q[1];
    }
    return { consent: 1, fbp: m("_fbp"), fbc: fbc };
  }
  window.vdTags = {
    init: init,
    event: event,
    page: function () {
      event("page_view", {});
    },
    consent: ready,
    active: active,
    open: function () {
      open(true);
    },
    ids: ids
  };
  if (window.VD_GROWTH) {
    init(window.VD_GROWTH);
    // Statiniai puslapiai (aciu, salygos, privatumas) - be programėlės: puslapio peržiūra čia (programėlėje - 42-growth.js)
    if (!window.VAIDORE_BUILT) event("page_view", {});
  }
})();
