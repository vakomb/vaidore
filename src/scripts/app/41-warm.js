// 41 - nuotraukos horizontaliose eilėse iš anksto (v70). Kortelių nuotraukos turi loading="lazy", bet eilėje, kuri slenka į
// šoną (karuselės, plytelės, prekės nuotraukos), naršyklė (ypač iPhone Safari) jas pradeda krauti tik kortelei jau
// pasirodžius - braukiant matėsi tušti langeliai. Kai eilė priartėja prie ekrano, iš anksto įkeliamos matomos ir kelios
// kitos kortelės; slenkant eile - vis kelios į priekį. Nuotraukos tos pačios (tas pats failas ir kokybė), keičiasi tik
// kada jos pradedamos krauti. Tik skaitymas (scrollLeft / scrollWidth), tada atributo keitimas - be priverstinio išdėstymo.
const WARM_SEL = ".rail, .catTiles, .reviews, .setRail, .gal, .dcHomeGrid";
const WARM_AHEAD = { gal: 1, heroRail: 1 };
let warmIO = null;
const warmAhead = box => (box.classList.contains("gal") ? WARM_AHEAD.gal : box.classList.contains("heroRail") ? WARM_AHEAD.heroRail : 4);
function warmBox(box) {
  const kids = box.children,
    n = kids.length;
  if (!n) return;
  const seen = ((box.scrollLeft + box.clientWidth) / Math.max(1, box.scrollWidth)) * n;
  const upto = Math.min(n, Math.ceil(seen || 1) + warmAhead(box));
  for (let i = 0; i < upto; i++) for (const im of kids[i].querySelectorAll('img[loading="lazy"]')) im.loading = "eager";
}
function warmScrollers(root = document) {
  if (!("IntersectionObserver" in window)) return;
  warmIO ||= new IntersectionObserver(
    ents =>
      ents.forEach(e => {
        if (!e.isIntersecting) return;
        warmIO.unobserve(e.target);
        warmBox(e.target);
      }),
    { rootMargin: "600px 0px" }
  );
  $$(WARM_SEL, root).forEach(box => {
    if (box.dataset.warm) return;
    box.dataset.warm = "1";
    warmIO.observe(box);
    let raf = 0;
    box.addEventListener(
      "scroll",
      () => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          warmBox(box);
        });
      },
      { passive: true }
    );
  });
}
