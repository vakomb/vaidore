# Vaidore - pamokų „Kaip naudoti“ tikros prekės (v52; Python 3 + Pillow + numpy):
#   node tools/build-site.mjs && python3 tools/optimize-images.py && python3 tools/make-demo.py [--only <tipas>] [--clean]
# Iš kiekvienos prekės pirmos nuotraukos (src/public/img/o - tools/optimize-images.py) išskiriama tik pati prekė
# (buteliukas, žvakė, pakuotė - be ingredientų ir fono) → src/public/img/demo/<prekė>.webp (permatomas fonas) ir sąrašas
# src/data/demo.json (→ window.VAIDORE_DEMO, tools/build.mjs): { "<prekės id>": ["img/demo/<id>.webp?v=<maiša>", plotis, aukštis(, vaško spalva)], ... }.
# Pamokose (30-demo.js) prekė rodoma studijos scenoje - su savo etikete ir pavadinimu.
# Kaip: vienos kategorijos nuotraukos daromos pagal tą patį šabloną (prekė toje pačioje vietoje, keičiasi tik etiketės
# pavadinimas ir ingredientai aplink), todėl kiekvienam taškui imama reikšmė, dėl kurios sutaria dauguma nuotraukų
# (prekė), o savos nuotraukos taškai - ten, kur ji sutampa su bendra prekė arba kur yra jos pavadinimas (OWN). Žvakių
# stiklinės skirtingų spalvų - ingredientų uždengta stiklinės dalis užpildoma tos pačios stiklinės spalva iš viršaus.
# Vienetinės prekės (aromalempa, elektrinis difuzorius) - baltas fonas pašalinamas.
# Nauja prekė be iškarpos pamokoje rodoma kaip anksčiau (piešinys). Įkėlus naujų prekių nuotraukų - paleisti iš naujo.
import hashlib, json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, "src/public")
OUT = os.path.join(PUB, "img/demo")
LIST = os.path.join(ROOT, "src/data/demo.json")
SB = json.load(open(os.path.join(ROOT, "src/data/supabase.json")))["url"].rstrip("/")
PREFIX = SB + "/storage/v1/object/public/products/"
S = 1024  # darbinis dydis
Q = 86

# Kategorijų šablonai (dalys nuo nuotraukos pločio / aukščio): seed - taškas ant prekės, bot - prekės apačia (žemiau -
# grindys, šešėlis), own - sritis, kur imami savos nuotraukos taškai (etiketės pavadinimas), h - išvesties aukštis.
TYPES = {
    "automobiliu-kvapai": dict(mode="cons", seed=(0.5, 0.414), bot=0.806, own=(0.0, 0.0, 1.0, 0.7), h=560),
    "aliejai": dict(mode="cons", seed=(0.5, 0.24), bot=0.8, own=(0.38, 0.55, 0.63, 0.68), h=560),
    "difuzoriai": dict(mode="cons", seed=(0.5, 0.545), bot=0.858, own=(0.42, 0.69, 0.6, 0.79), h=720),
    "purskikliai": dict(
        mode="cons", seed=((0.5, 0.215), (0.5, 0.6)), nw=244, bot=0.915, own=(0.36, 0.53, 0.64, 0.64), h=720,
        # skaidrus buteliukas: apačią dengia gėlės visose nuotraukose - atkuriama iš skaidrios dalies virš etiketės
        clip=((0.0, 0.0, 1.0, 0.27), (0.36, 0.27, 0.63, 0.915)), add=((0.367, 0.3, 0.621, 0.915, 0.014),),
        fix=(dict(box=(0.36, 0.8, 0.63, 0.915), row=0.355, shade=0.86), dict(box=(0.36, 0.7, 0.374, 0.8), row=0.355), dict(box=(0.618, 0.7, 0.63, 0.8), row=0.355)),
    ),
    "vaskai": dict(
        mode="cons", seed=((0.4, 0.5), (0.5, 0.12)), nw=240, bot=0.85, own=(0.29, 0.0, 0.71, 0.85), h=560, clip=((0.29, 0.0, 0.71, 0.85),),
        # apatinių kubelių kampus dengia ingredientai - kopijuojama iš vidurinės eilės (kubeliai vienodi), apačia po
        # etikete - pakuotės viršaus veidrodinis atspindys (kubelių kraštas ir pakuotės briauna)
        fix=(dict(box=(0.29, 0.72, 0.375, 0.8), dy=-0.207), dict(box=(0.625, 0.72, 0.71, 0.8), dy=-0.207), dict(box=(0.29, 0.8, 0.71, 0.85), mirror=0.215)),
    ),
    "zvakes": dict(mode="candle", seed=(0.5, 0.5), bot=0.845, h=560),
    "aromalempos": dict(mode="single", bot=0.9, h=560),
    "elektriniai-difuzoriai": dict(mode="single", bot=0.9, fill=True, h=640),
}


def catalog():
    for f in ("site/catalog.json", "src/data/catalog.json"):
        p = os.path.join(ROOT, f)
        if os.path.exists(p):
            c = json.load(open(p, encoding="utf8"))
            return c["products"] if isinstance(c, dict) else c
    sys.exit("nėra katalogo - paleiskite node tools/build-site.mjs")


IMGS = json.load(open(os.path.join(ROOT, "src/data/images.json"), encoding="utf8"))


def photo(p):
    for u in p.get("images") or []:
        e = IMGS.get("~" + u[len(PREFIX):] if u.startswith(PREFIX) else u)
        if e:
            w = max(e["v"])
            f = os.path.join(PUB, "img/o", f"{e['k']}-{w}.webp")
            if os.path.exists(f):
                im = Image.open(f).convert("RGB")
                if im.size != (S, S):  # ne kvadratinė - į baltą kvadratą (kaip parduotuvėje, centre)
                    k = S / max(im.size)
                    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
                    sq = Image.new("RGB", (S, S), "white")
                    sq.paste(im, ((S - im.width) // 2, (S - im.height) // 2))
                    im = sq
                return np.asarray(im, dtype=np.int16)
        break
    return None


def morph(m, r, op):
    im = Image.fromarray((m * 255).astype(np.uint8))
    f = ImageFilter.MaxFilter(2 * r + 1) if op == "dil" else ImageFilter.MinFilter(2 * r + 1)
    return np.asarray(im.filter(f)) > 127


def component(m, seed):
    x, y = seed
    if not m[y, x]:  # artimiausias prekės taškas
        ys, xs = np.where(m)
        i = np.argmin((xs - x) ** 2 + (ys - y) ** 2)
        x, y = int(xs[i]), int(ys[i])
    im = Image.fromarray((m * 255).astype(np.uint8)).copy()
    ImageDraw.floodfill(im, (x, y), 128)
    return np.asarray(im) == 128


def outside(m):
    """taškai už prekės ribų (pasiekiami iš nuotraukos krašto)"""
    inv = Image.fromarray(((~m) * 255).astype(np.uint8))
    pad = Image.new("L", (inv.width + 2, inv.height + 2), 255)
    pad.paste(inv, (1, 1))
    ImageDraw.floodfill(pad, (0, 0), 128)
    return np.asarray(pad)[1:-1, 1:-1] == 128


def consensus(arrs, thr=22):
    A = np.stack(arrs)
    N = len(arrs)
    cnt = np.zeros((N,) + A.shape[1:3], np.int16)
    for i in range(N):
        for j in range(i + 1, N):
            ok = np.abs(A[i] - A[j]).max(-1) < thr
            cnt[i] += ok
            cnt[j] += ok
    best = cnt.argmax(0)
    bc = np.take_along_axis(cnt, best[None], 0)[0] + 1
    ref = np.take_along_axis(A, best[None, ..., None].repeat(3, -1), 0)[0]
    agree = np.abs(A - ref[None]).max(-1) < thr
    mean = (A * agree[..., None]).sum(0) / np.maximum(1, agree.sum(0))[..., None]
    return mean.astype(np.int16), bc, N


def white_level(rgb):
    return rgb.min(-1)


def finish(rgb, solid, bot):
    """permatomumas: prekės vidus - nepermatomas; kraštai ir balti tarpai (stiklas, virvelės kilpa) - pagal baltumą"""
    solid = solid.copy()
    solid[bot:] = False
    near = morph(solid, 2, "dil")
    near[bot:] = False
    core = morph(solid, 1, "ero")
    lv = white_level(rgb).astype(np.float32)
    a = np.clip((250 - lv) / 110, 0, 1)
    alpha = np.where(core, 1.0, np.where(near, a, 0.0))
    # spalva be balto fono (kraštuose)
    af = np.maximum(alpha, 1e-3)[..., None]
    col = np.clip((rgb - (1 - af) * 255) / af, 0, 255)
    col = np.where((alpha >= 0.999)[..., None], rgb, col)
    al = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
    return col.astype(np.uint8), np.asarray(al)


def holes_solid(m, rgb, small=0.004):
    """uždaros prekės ertmės: baltos ir didelės - permatomos (fonas), kitos - prekės dalis"""
    closed = morph(morph(m, 3, "dil"), 3, "ero") | m
    hole = ~outside(closed) & ~closed
    solid = closed.copy()
    if not hole.any():
        return solid
    area = m.sum()
    lab = (hole * 255).astype(np.uint8)
    im = Image.fromarray(lab).copy()
    nw = white_level(rgb) < 236
    k = 1
    while True:
        ys, xs = np.where(np.asarray(im) == 255)
        if not len(ys):
            break
        ImageDraw.floodfill(im, (int(xs[0]), int(ys[0])), 100)
        comp = np.asarray(im) == 100
        if nw[comp].mean() > 0.5:
            solid |= comp
        im = Image.fromarray(np.where(comp, 0, np.asarray(im)).astype(np.uint8)).copy()
        k += 1
    return solid


def px(b):
    return tuple(round(v * S) for v in b)


def box_mask(b, r=0.0):
    """stačiakampis (dalimis), apačios kampai - suapvalinti spinduliu r"""
    x0, y0, x1, y1 = px(b)
    m = np.zeros((S, S), bool)
    m[y0:y1, x0:x1] = True
    if r:
        R = round(r * S)
        yy, xx = np.mgrid[0:S, 0:S]
        for cx in (x0 + R, x1 - R):
            cy = y1 - R
            corner = (yy > cy) & ((xx < x0 + R) if cx == x0 + R else (xx >= x1 - R)) & ((xx - cx) ** 2 + (yy - cy) ** 2 > R * R)
            m &= ~corner
    return m


def apply_fix(rgb, fixes):
    """ingredientų uždengtos vietos: kopija iš tos pačios prekės kitos vietos (row - viena eilutė žemyn, dx / dy - poslinkis)"""
    if not fixes:
        return rgb
    src = rgb.copy()
    out = rgb.copy()
    for f in fixes:
        x0, y0, x1, y1 = px(f["box"])
        if "mirror" in f:  # eilutės nuo „mirror“ žemyn, apverstos
            r = round(f["mirror"] * S)
            patch = src[r : r + (y1 - y0), x0:x1][::-1].astype(np.float32)
        elif "row" in f:
            r = round(f["row"] * S)
            patch = np.repeat(src[r : r + 1, x0:x1], y1 - y0, 0).astype(np.float32)
        else:
            dx, dy = round(f.get("dx", 0) * S), round(f.get("dy", 0) * S)
            patch = src[y0 + dy : y1 + dy, x0 + dx : x1 + dx].astype(np.float32)
        if f.get("shade"):  # apačia šiek tiek tamsesnė (pagrindas)
            k = np.linspace(1, f["shade"], y1 - y0) ** 2
            patch = 255 - (255 - patch) / k[:, None, None] if patch.mean() > 200 else patch * k[:, None, None]
        out[y0:y1, x0:x1] = np.clip(patch, 0, 255).astype(np.int16)
    return out


def crop_box(mask, pad=6):
    ys, xs = np.where(mask)
    return max(0, xs.min() - pad), max(0, ys.min() - pad), min(S, xs.max() + pad + 1), min(S, ys.max() + pad + 1)


def save(pid, col, alpha, box, h):
    im = Image.fromarray(col).convert("RGBA")
    im.putalpha(Image.fromarray(alpha))
    im = im.crop(box)
    if im.height > h:
        im = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
    os.makedirs(OUT, exist_ok=True)
    buf = os.path.join(OUT, f"{pid}.webp")
    im.save(buf, "WEBP", quality=Q, method=6, exact=False)
    v = hashlib.sha1(open(buf, "rb").read()).hexdigest()[:8]
    return f"img/demo/{pid}.webp?v={v}", im.size


def cons_type(t, cfg, items):
    arrs = [a for _, a in items]
    cons, bc, N = consensus(arrs)
    nonwhite = white_level(cons) < 227
    agree = bc >= max(3, 0.5 * N)
    m0 = nonwhite & agree
    if cfg.get("nw"):  # permatoma ar spalvota pakuotė: forma - kur dauguma nuotraukų ne baltos
        m0 |= (white_level(np.stack(arrs)) < cfg["nw"]).mean(0) >= 0.7
    m0 = morph(morph(m0, 2, "ero"), 2, "dil")
    seeds = cfg["seed"] if isinstance(cfg["seed"][0], tuple) else [cfg["seed"]]
    m = np.zeros((S, S), bool)
    for sx, sy in seeds:
        m |= component(m0, (round(sx * S), round(sy * S)))
    bot = round(cfg["bot"] * S)
    if cfg.get("clip"):
        keep = np.zeros((S, S), bool)
        for b in cfg["clip"]:
            keep |= box_mask(b)
        m &= keep
    for a in cfg.get("add", ()):
        m |= box_mask(a[:4], a[4])
    m[bot:] = False
    shape = ~outside(morph(morph(m, 3, "dil"), 3, "ero") | m)  # su ertmėmis
    x0, y0, x1, y1 = (round(v * S) for v in cfg["own"])
    ownbox = np.zeros((S, S), bool)
    ownbox[y0:y1, x0:x1] = True
    box = crop_box(shape)
    out = {}
    for pid, own in items:
        diff = np.abs(own - cons).max(-1) > 26
        # kita nuotrauka (ne pagal šabloną) - be iškarpos, pamokoje rodomas piešinys
        ref = m & nonwhite & agree & ~ownbox
        score = 1 - diff[ref].mean() if ref.any() else 1
        if score < 0.86:
            print("  ", pid, "- nuotrauka ne pagal šabloną", round(score, 2))
            continue
        rgb = np.where((~diff | ownbox)[..., None], own, cons)
        rgb = apply_fix(rgb, cfg.get("fix", ()))
        solid = holes_solid(m, rgb)
        col, al = finish(rgb, solid, bot)
        out[pid] = save(pid, col, al, box, cfg["h"])
    return out


def candle_type(t, cfg, items):
    """žvakės (stiklinės skirtingų spalvų): viršus (vaškas, dagtis, kraštas) - kur dauguma nuotraukų ne baltos; stiklinės
    šonai - tiesės pagal viršutinę dalį; apatinė dalis (ją dengia ingredientai) - ta pati stiklinė iš juostos virš
    etiketės (cilindro šviesa priklauso tik nuo vietos per plotį), apačia šiek tiek tamsesnė"""
    A = np.stack([a for _, a in items])
    maj = (white_level(A) < 232).mean(0) >= 0.75
    up_y = round(0.44 * S)
    up = morph(morph(maj, 3, "ero"), 3, "dil")
    up[up_y:] = False
    up = component(up, (round(cfg["seed"][0] * S), round(0.3 * S)))
    up = ~outside(up)
    rows = np.arange(round(0.2 * S), up_y)
    lx = [np.where(up[y])[0].min() for y in rows]
    rx = [np.where(up[y])[0].max() for y in rows]
    kl, bl = np.polyfit(rows, lx, 1)
    kr, br = np.polyfit(rows, rx, 1)
    xl = lambda y: kl * y + bl + 2
    xr = lambda y: kr * y + br - 2
    yb = round(cfg["bot"] * S)
    R = round(0.035 * S)
    yy, xx = np.mgrid[0:S, 0:S]
    low = (yy >= up_y) & (yy < yb) & (xx >= xl(yy)) & (xx <= xr(yy))
    for side in (0, 1):  # suapvalinti apačios kampai
        cx = xl(yb - R) + R if side == 0 else xr(yb - R) - R
        cy = yb - R
        cut = (yy > cy) & ((xx < cx) if side == 0 else (xx > cx)) & ((xx - cx) ** 2 + (yy - cy) ** 2 > R * R)
        low &= ~cut
    m = up | low
    label = ((A.max(-1) < 70).mean(0) >= 0.8) & m
    label = morph(morph(label, 4, "dil"), 4, "ero")
    ys, xs = np.where(label)
    lx0, lx1, ly0, ly1 = xs.min() - 3, xs.max() + 3, ys.min(), ys.max() + 3
    keepm = np.zeros((S, S), bool)  # etiketė (stačiakampis be paraščių) - sava (pavadinimas)
    keepm[ly0 : ly1 - 2, lx0 + 3 : lx1 - 2] = True
    yr = ly0 - round(0.02 * S)  # juosta virš etiketės - švari stiklinė
    lh = round(0.1 * S)
    # dažniausia reikšmė (ne vidurkis) - net jei kampą dengia ingredientai daugumoje nuotraukų, jie visur skirtingi
    strip = [a[ly1 - lh : ly1 + 1, lx0 : lx1 + 1] for a in A]
    lab_med, lab_bc, _ = consensus(strip, 26)
    lab_med = lab_med.astype(np.float32)
    # apatinė etiketės dalis (kampus dažnai dengia ingredientai) nupiešiama iš naujo: juodas fonas su rėmelio šonais
    # (švari eilutė tarp „175 G“ ir rėmelio apačios), auksinė apatinė rėmelio linija, po ja - juoda
    W = lab_med.shape[1]
    cc = W // 2
    B = lh - 3  # etiketės apačia (juostoje)
    fy = B - round(0.0147 * S)
    ry = B - round(0.042 * S)
    gold = lab_med[fy - 3 : fy + 4, cc].max(0) if lab_med[fy - 3 : fy + 4, cc].max() > 100 else np.array([178, 158, 128], np.float32)
    black = lab_med[ry, cc].copy()
    lab_med[ry:fy] = lab_med[ry][None]
    lab_med[fy - 1 : fy + 2] = lab_med[ry][None]
    r_, g_, b_ = lab_med[ry, :, 0], lab_med[ry, :, 1], lab_med[ry, :, 2]
    goldish = (r_ > 100) & (r_ >= g_) & (g_ >= b_) & (r_ - b_ > 25)
    xs_ = np.arange(W)
    gl = xs_[goldish & (xs_ > 8) & (xs_ < W * 0.2)]
    gr = xs_[goldish & (xs_ < W - 9) & (xs_ > W * 0.8)]
    if len(gl) and len(gr):
        x0, x1 = gl.min(), gr.max()  # rėmelio šonai
        lab_med[ry : B + 1, 3 : x0 - 1] = black  # tarp etiketės krašto ir rėmelio
        lab_med[ry : B + 1, x1 + 2 : W - 3] = black
        lab_med[fy - 1 : fy + 2, x0 : x1 + 1] = gold
        lab_med[fy + 2 : B + 1, 3 : W - 3] = black
    lab_ok = np.ones(lab_med.shape[:2] + (1,), bool)
    y0 = round(0.46 * S)
    box = crop_box(m)
    out = {}
    for pid, own in items:
        rgb = own.astype(np.float32)
        ref = own[yr].astype(np.float32)
        for y in range(y0, yb):
            xa, xb = xl(y), xr(y)
            x = np.arange(max(0, int(np.floor(xa))), min(S, int(np.ceil(xb)) + 1))
            u = (x - xa) / (xb - xa)
            src = np.clip(np.round(xl(yr) + u * (xr(yr) - xl(yr))).astype(int), 0, S - 1)
            f = (y - y0) / (yb - y0)
            k = 1 - 0.1 * f * f - (0.18 * (y - (yb - 0.018 * S)) / (0.018 * S) if y > yb - 0.018 * S else 0)
            syn = ref[src] * k
            keep = keepm[y, x]
            w = min(1.0, (y - y0) / (0.04 * S))  # sklandus perėjimas
            row = rgb[y, x]
            row = np.where(keep[:, None], row, row * (1 - w) + syn * w)
            rgb[y, x] = row
        # etiketės apačią kartais dengia ingredientai - visų žvakių etiketės ten vienodos (pavadinimas - aukščiau), imama mediana
        ok = lab_ok & keepm[ly1 - lh : ly1 + 1, lx0 : lx1 + 1, None]
        rgb[ly1 - lh : ly1 + 1, lx0 : lx1 + 1] = np.where(ok, lab_med, rgb[ly1 - lh : ly1 + 1, lx0 : lx1 + 1])
        col, al = finish(np.clip(rgb, 0, 255).astype(np.int16), m, yb)
        out[pid] = save(pid, col, al, box, cfg["h"])
    return out


def single_type(t, cfg, items):
    out = {}
    for pid, own in items:
        nw = white_level(own) < 244
        m = morph(morph(nw, 2, "ero"), 2, "dil")
        # didžiausia sritis apie centrą
        m = component(m, (S // 2, S // 2))
        bot = round(cfg["bot"] * S)
        m[bot:] = False
        if cfg.get("fill"):  # balta prekė baltame fone: kiekviena eilutė - nuo kairiojo iki dešiniojo krašto (be tarpų)
            solid = ~outside(m)
            rows = np.where(solid.any(1))[0]
            L = np.full(S, S, int)
            R = np.full(S, -1, int)
            for y in rows:
                xs = np.where(solid[y])[0]
                L[y], R[y] = xs.min(), xs.max()
            for y in rows:
                lo, hi = max(rows[0], y - 6), min(rows[-1], y + 6)
                if y - rows[0] < 4 or rows[-1] - y < 4:
                    continue
                solid[y, L[lo : hi + 1].min() : R[lo : hi + 1].max() + 1] = True
        else:
            solid = holes_solid(m, own)
        col, al = finish(own, solid, bot)
        out[pid] = save(pid, col, al, crop_box(solid & (np.arange(S) < bot)[:, None]), cfg["h"])
    return out


def wax_color(pid):
    """Kaitinamo vaško spalva (kubelio vidurys) - ištirpusiam vaškui aromalempos dubenėlyje (38-demo-real.js)."""
    a = np.asarray(Image.open(os.path.join(OUT, f"{pid}.webp")).convert("RGBA")).astype(float)
    H, W = a.shape[:2]
    r = a[int(H * 0.08):int(H * 0.24), int(W * 0.1):int(W * 0.4)].reshape(-1, 4)
    r = r[r[:, 3] > 200][:, :3]
    if not len(r):
        return None
    c = np.median(r, axis=0)
    return "#%02x%02x%02x" % tuple(int(round(v)) for v in c)


def main():
    only = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else None
    ps = [p for p in catalog() if p.get("type") in TYPES]
    lst = json.load(open(LIST)) if os.path.exists(LIST) else {}
    lst = {k: (v if isinstance(v, list) else [v, *Image.open(os.path.join(OUT, os.path.basename(v.split("?")[0]))).size]) for k, v in lst.items()}
    for t, cfg in TYPES.items():
        if only and t != only:
            continue
        items = [(p["id"], a) for p in ps if p.get("type") == t for a in [photo(p)] if a is not None]
        if not items:
            continue
        if cfg["mode"] == "cons" and len(items) < 4:
            print(t, "- per mažai nuotraukų šablonui", len(items))
            continue
        fn = {"cons": cons_type, "candle": candle_type, "single": single_type}[cfg["mode"]]
        res = fn(t, cfg, items)
        for pid, (src, size) in res.items():
            lst[pid] = [src, size[0], size[1]]
        print(t, len(res), "iškarpos", next(iter(res.values()))[1] if res else "")
    for p in ps:  # vaškų spalva - 4-as laukas
        if p.get("type") == "vaskai" and p["id"] in lst:
            col = wax_color(p["id"])
            lst[p["id"]] = lst[p["id"]][:3] + ([col] if col else [])
    lst = dict(sorted(lst.items()))
    if "--clean" in sys.argv:
        known = {p["id"] for p in ps}
        lst = {k: v for k, v in lst.items() if k in known}
        keep = {os.path.basename(v[0].split("?")[0]) for v in lst.values()}
        for f in os.listdir(OUT):
            if f not in keep:
                os.remove(os.path.join(OUT, f))
    json.dump(lst, open(LIST, "w"), ensure_ascii=False, indent=0)
    open(LIST, "a").write("\n")


if __name__ == "__main__":
    main()
