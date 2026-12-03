# Vaidore - pamokų „Kaip naudoti“ tikros prekės (v52, v53 - švarios iškarpos filmukams; Python 3 + Pillow + numpy + OpenCV):
#   pip install pillow numpy opencv-python-headless
#   node tools/build-site.mjs && python3 tools/optimize-images.py && python3 tools/make-demo.py [--only <tipas>] [--clean]
# Iš kiekvienos prekės pirmos nuotraukos (src/public/img/o - tools/optimize-images.py) išskiriama tik pati prekė (be
# ingredientų ir fono) → src/public/img/demo/<prekė>.webp (permatomas fonas) ir sąrašas src/data/demo.json
# (→ window.VAIDORE_DEMO, tools/build.mjs): { "<prekės id>": ["img/demo/<id>.webp?v=<maiša>", plotis, aukštis(, vaško spalva,
# kubelio iškarpa)], ... }. Filmukuose (38-demo-real.js) prekė rodoma su savo etikete ir pavadinimu.
# Kaip: vienos kategorijos nuotraukos daromos pagal tą patį šabloną (prekė toje pačioje vietoje, keičiasi tik etiketės
# pavadinimas ir ingredientai aplink), todėl kiekvienam taškui imama reikšmė, dėl kurios sutaria dauguma nuotraukų
# (consensus), o savos nuotraukos taškai - ten, kur ji sutampa su bendra prekė arba kur yra jos pavadinimas (own).
# Tada kiekviena kategorija sutvarkoma pagal savo receptą (v53): kontūras simetriškas ir glotnus (be ingredientų likučių),
# ingredientų uždengtos dalys (buteliuko apačia, šonai) atkuriamos iš tos pačios prekės švarių eilučių, permatomas stiklas
# (difuzorius, purškiklis) - tikrai permatomas; difuzoriaus buteliukas - BE lazdelių (lazdelės filmuke - atskiros),
# vaškui - atskiras kubelis (<id>-cube.webp), kurį filmuke išspaudžiame iš pakuotės.
# Kategorijos šablono matmenys (CROP, ...) - 1024 px nuotraukoje; 38-demo-real.js naudoja tas pačias dalis (DS_GEO).
# Nauja prekė be iškarpos pamokoje rodoma kaip anksčiau (piešinys). Įkėlus naujų prekių nuotraukų - paleisti iš naujo.
import hashlib, json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

try:
    import cv2
except ImportError:
    sys.exit("reikia OpenCV: pip install opencv-python-headless")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, "src/public")
OUT = os.path.join(PUB, "img/demo")
LIST = os.path.join(ROOT, "src/data/demo.json")
SB = json.load(open(os.path.join(ROOT, "src/data/supabase.json")))["url"].rstrip("/")
PREFIX = SB + "/storage/v1/object/public/products/"
S = 1024  # darbinis dydis
Q = 90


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
                if im.size != (S, S):  # ne kvadratinė / mažesnė - į baltą kvadratą (kaip parduotuvėje, centre)
                    k = S / max(im.size)
                    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
                    sq = Image.new("RGB", (S, S), "white")
                    sq.paste(im, ((S - im.width) // 2, (S - im.height) // 2))
                    im = sq
                return np.asarray(im, dtype=np.float32)
        break
    return None


# ---------- pagalbinės ----------


def dil(m, r):
    return cv2.dilate(m.astype(np.uint8), np.ones((2 * r + 1, 2 * r + 1), np.uint8)).astype(bool)


def ero(m, r):
    return cv2.erode(m.astype(np.uint8), np.ones((2 * r + 1, 2 * r + 1), np.uint8)).astype(bool)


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
    ref = np.take_along_axis(A, best[None, ..., None].repeat(3, -1), 0)[0]
    agree = np.abs(A - ref[None]).max(-1) < thr
    mean = (A * agree[..., None]).sum(0) / np.maximum(1, agree.sum(0))[..., None]
    bc = np.take_along_axis(cnt, best[None], 0)[0] + 1
    return mean.astype(np.float32), bc


def colprof(rgb, x0, x1, y0, y1, lo=None, hi=None):
    """stulpelių mediana eilutėse y0..y1 (be per tamsių / per šviesių taškų - lazdelių, ingredientų)"""
    out = {}
    for x in range(x0, x1):
        v = rgb[y0:y1, x]
        ok = np.ones(len(v), bool)
        if lo is not None:
            ok &= v.min(-1) >= lo
        if hi is not None:
            ok &= v.max(-1) <= hi
        out[x] = np.median(v[ok] if ok.sum() > 6 else v, 0)
    return out


def measured_half(rgb, cx, y0, y1, thr=236, win=9):
    """pusė pločio kiekvienai eilutei (mažesnė iš kairės / dešinės - be ingredientų), suglodinta medianos langu"""
    mn = rgb.min(-1)
    h = {}
    for y in range(y0, y1):
        a, b = int(cx - 420), int(cx + 420)
        xs = np.where(mn[y, a:b] < thr)[0] + a
        if len(xs):
            h[y] = min(cx - xs.min(), xs.max() + 1 - cx)
    ys = sorted(h)
    arr = np.array([h[y] for y in ys], np.float32)
    k = win // 2
    return {y: float(np.median(arr[max(0, i - k) : i + k + 1])) for i, y in enumerate(ys)}


def sym_alpha(half, cx, y0, y1):
    """simetriškas kontūras su glotniais (subpikseliniais) kraštais"""
    a = np.zeros((S, S), np.float32)
    xs = np.arange(S) + 0.5
    for y in range(y0, y1):
        h = half.get(y)
        if h:
            a[y] = np.clip(h - np.abs(xs - cx) + 0.5, 0, 1)
    return a


def round_bottom(alpha, cx, half, ybot, r):
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) + 0.5
    for sgn in (-1, 1):
        ccx, ccy = cx + sgn * (half - r), ybot - r
        zone = (yy > ccy) & ((xx - ccx) * sgn > 0)
        d = np.sqrt((xx - ccx) ** 2 + (yy - ccy) ** 2)
        alpha[zone] *= np.clip(r - d[zone] + 0.5, 0, 1)
    alpha[ybot:] = 0
    return alpha


def round_rect(x0, y0, x1, y1, r):
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) + 0.5
    dx = np.maximum(np.maximum(x0 + r - xx, xx - (x1 - r)), 0)
    dy = np.maximum(np.maximum(y0 + r - yy, yy - (y1 - r)), 0)
    d = np.sqrt(dx * dx + dy * dy)
    inside = (xx >= x0) & (xx <= x1) & (yy >= y0) & (yy <= y1)
    return np.where(inside, np.clip(r - d + 0.5, 0, 1), 0).astype(np.float32)


def glass(rgb, region, F):
    """permatomas stiklas baltame fone: a = max((255 - c) / (255 - F)), spalva - be baltos (F - stiklo atspalvis)"""
    F = np.array(F, np.float32)
    a = np.clip(((255 - rgb) / (255 - F)).max(-1), 0, 1)
    col = np.clip(255 - (255 - rgb) / np.maximum(a[..., None], 1e-3), 0, 255)
    return np.where(region[..., None], col, rgb), np.where(region, a, 1.0)


def edge_matte(rgb, solid, r=2):
    """nepermatomos prekės kraštai baltame fone: tik pakraščio juostoje - pagal baltumą, spalva be baltos"""
    core = ero(solid, 1)
    near = dil(solid, r)
    lv = rgb.min(-1)
    a = np.clip((250 - lv) / 110, 0, 1)
    alpha = np.where(core, 1.0, np.where(near, a, 0.0)).astype(np.float32)
    af = np.maximum(alpha, 1e-3)[..., None]
    col = np.clip((rgb - (1 - af) * 255) / af, 0, 255)
    col = np.where((alpha >= 0.999)[..., None], rgb, col)
    alpha = cv2.GaussianBlur(alpha, (0, 0), 0.6)
    return col, alpha


def row_interp(rgb, y0, y1, bad):
    for y in range(y0, y1):
        b = bad[y]
        if not b.any():
            continue
        g = np.where(~b)[0]
        if len(g) < 2:
            continue
        for ch in range(3):
            rgb[y, b, ch] = np.interp(np.where(b)[0], g, rgb[y, g, ch])
    return rgb


def flood(m, seed):
    """sujungta sritis nuo taško"""
    x, y = seed
    if not m[y, x]:
        ys, xs = np.where(m)
        i = np.argmin((xs - x) ** 2 + (ys - y) ** 2)
        x, y = int(xs[i]), int(ys[i])
    n, lab = cv2.connectedComponents(m.astype(np.uint8), connectivity=8)
    return lab == lab[y, x]


def fill_holes(m):
    h, w = m.shape
    ff = np.zeros((h + 2, w + 2), np.uint8)
    inv = (~m).astype(np.uint8)
    cv2.floodFill(inv, ff, (0, 0), 2)
    return m | (inv == 1)


# ---------- receptai (1024 px nuotraukos koordinatės) ----------
# Difuzorius su lazdelėmis: buteliukas BE lazdelių, stiklas permatomas (lazdelės filmuke - atskiros, matomos per stiklą)
DIF = dict(cx=523.5, L=376, R=671, lab=(414, 665, 630, 861), collar=(467, 536, 579, 608), base=861, bot=884, crop=(352, 528, 696, 888))


def r_diffuser(rgb, cons):
    g = DIF
    cx, L, R = g["cx"], g["L"], g["R"]
    lx0, ly0, lx1, ly1 = g["lab"]
    c0, cy0, c1, cy1 = g["collar"]
    out = rgb.copy()
    half = measured_half(cons, cx, cy0, 682, thr=232)
    for y in range(682, g["bot"]):
        half[y] = (R + 1 - L) / 2
    for y in range(cy0, cy1):
        half[y] = (c1 + 1 - c0) / 2
    a = round_bottom(sym_alpha(half, cx, cy0, g["bot"]), cx, (R + 1 - L) / 2, g["bot"], 16)
    # šonai - stulpelių mediana be lazdelių (stiklo cilindras vertikaliai vienodas)
    prof = colprof(cons, L, lx0 + 2, 690, 800, lo=140)
    prof.update(colprof(cons, lx1 - 2, R + 1, 690, 800, lo=140))
    for y in range(682, g["base"]):
        f = (y - 682) / (g["base"] - 682)
        for x, p in prof.items():
            if not (lx0 <= x < lx1 and y >= ly0):
                out[y, x] = p * (1 - 0.035 * f * f)
    # petys ir kaklelis - lazdelės pašalinamos interpoliuojant kiekvieną eilutę (stiklo juostos horizontalios)
    bad = np.zeros((S, S), bool)
    bad[cy1:690, 430:620] = cons[cy1:690, 430:620].min(-1) < 178
    bad = dil(bad, 3)
    bad[ly0:, lx0:lx1] = False
    bad &= a > 0.5
    for y in range(cy1, 690):
        xs = np.where(a[y] > 0.5)[0]
        if len(xs):
            bad[y, : xs.min() + 5] = False
            bad[y, xs.max() - 4 :] = False
    out = row_interp(out, cy1, 690, bad)
    # storas stiklo dugnas
    pl = np.array([prof[x] for x in range(lx0 - 4, lx0)]).mean(0)
    pr = np.array([prof[x] for x in range(lx1, lx1 + 4)]).mean(0)
    for y in range(g["base"], g["bot"]):
        t = (y - g["base"]) / (g["bot"] - g["base"])
        k = 1.04 if t < 0.7 else 0.86
        for x in range(L, R + 1):
            if x in prof and not (lx0 <= x < lx1):
                p = prof[x]
            else:
                u = (x - lx0) / (lx1 - lx0)
                p = pl * (1 - u) + pr * u
            out[y, x] = np.minimum(p * k + 8, 250)
    region = a > 0
    region[cy0:cy1, c0 : c1 + 1] = False
    region[ly0:ly1, lx0:lx1] = False
    col, ga = glass(out, region, (112, 106, 96))
    return col, a * ga


# Aromatinis aliejus (gintarinis buteliukas): dangtelis 118-362, kaklelis, korpusas; apačią dengia gėlės - šonai iš
# švarių eilučių, apačia - gintarinio stiklo juosta su apvaliais kampais
OIL = dict(cx=526.5, L=379, R=673, cap=(118, 362), lab_bot=806, bot=834, crop=(360, 110, 694, 840))


def r_oil(rgb, cons):
    g = OIL
    cx, L, R = g["cx"], g["L"], g["R"]
    out = rgb.copy()
    half = measured_half(cons, cx, g["cap"][0], 476, thr=238, win=5)
    for y in range(476, g["bot"]):
        half[y] = (R + 1 - L) / 2
    a = round_bottom(sym_alpha(half, cx, g["cap"][0], g["bot"]), cx, (R + 1 - L) / 2, g["bot"], 20)
    # šonai (stiklas tarp krašto ir etiketės) - iš švarių eilučių
    prof = colprof(cons, L - 2, L + 26, 500, 620)
    prof.update(colprof(cons, R - 24, R + 3, 500, 620))
    for y in range(620, g["lab_bot"]):
        for x, p in prof.items():
            out[y, x] = p
    # etiketės apačia (FRAGRANCE OIL, 10 ML, rėmelio linija) visose vienoda - bendra, be ingredientų likučių
    out[690 : g["lab_bot"], L + 27 : R - 24] = cons[690 : g["lab_bot"], L + 27 : R - 24]
    # gintarinio stiklo juosta
    amber = colprof(cons, L - 2, R + 3, 466, 474)
    for y in range(g["lab_bot"], g["bot"]):
        t = (y - g["lab_bot"]) / (g["bot"] - g["lab_bot"])
        k = 0.95 - 0.35 * t
        for x, p in amber.items():
            out[y, x] = p * k
    for y in range(g["lab_bot"] - 2, g["lab_bot"]):  # etiketės kraštas - šiek tiek tamsesnis
        out[y, L + 4 : R - 3] = out[g["lab_bot"] - 4, L + 4 : R - 3] * 0.85
    col, ea = edge_matte(out, a > 0.5)
    return col, np.minimum(a, np.maximum(ea, a * (a < 0.99)))


# Namų purškiklis: purkštukas (nesimetriškas) + skaidrus buteliukas, apačia atkuriama iš viršutinės skaidrios juostos
SPR = dict(cx=506, L=376, R=636, top=300, lab=(387, 397, 627, 842), bot=904, crop=(300, 22, 712, 910))


def r_spray(rgb, cons):
    g = SPR
    cx, L, R = g["cx"], g["L"], g["R"]
    lx0, ly0, lx1, ly1 = g["lab"]
    out = rgb.copy()
    # purkštukas ir kaklelis - kaip nuotraukoje
    nw = cons.min(-1) < 236
    head = np.zeros((S, S), bool)
    head[: g["top"] + 18] = nw[: g["top"] + 18]
    head = ero(dil(head, 2), 2)
    head = flood(head, (int(cx), 120)) | flood(head, (int(cx), 280))
    head = fill_holes(head)
    half = measured_half(cons, cx, g["top"], 330, thr=236, win=5)
    for y in range(330, g["bot"]):
        half[y] = (R + 1 - L) / 2
    a = round_bottom(sym_alpha(half, cx, g["top"] + 12, g["bot"]), cx, (R + 1 - L) / 2, g["bot"], 18)
    # skaidrus korpusas: stulpelio profilis iš viršutinės juostos (virš etiketės), apačioje - pagal matomą vidurį
    top = colprof(cons, L, R + 1, 336, 390)
    for y in range(390, ly1):
        for x in list(range(L, lx0 + 1)) + list(range(lx1 - 1, R + 1)):
            out[y, x] = top[x]
    tmid = np.median(np.array([top[x] for x in range(470, 560)]), 0)
    for y in range(ly1, g["bot"]):
        vis = np.median(cons[y, 470:560], 0)
        k = np.clip(vis / np.maximum(tmid, 1), 0.7, 1.1)
        if y > g["bot"] - 5:
            k = k * 0.86
        for x in range(L, R + 1):
            out[y, x] = np.minimum(top[x] * k, 252)
    # etiketės kraštai tiesūs (kartais užlenda gėlės)
    for x in list(range(lx0 - 1, lx0 + 6)) + list(range(lx1 - 6, lx1 + 1)):
        out[ly0 + 30 : ly1 - 8, x] = np.median(cons[ly0 + 30 : ly0 + 160, x], 0)
    region = (a > 0) & ~head
    region[ly0:ly1, lx0:lx1] = False
    col, ga = glass(out, region, (118, 118, 124))
    hc, ha = edge_matte(rgb, head)
    col = np.where(head[..., None] | (ha > a)[..., None], hc, col)
    alpha = np.maximum(a * ga, ha)
    return col, alpha


# Automobilio kvapas: virvelė + juodas medinis kamštelis + dūminio stiklo kubas; apatinius kampus dengia ingredientai
CAR = dict(cx=511, L=349, R=673, cap=(362, 508), body=535, bot=879, crop=(330, 64, 692, 886))


def r_car(rgb, cons):
    g = CAR
    cx, L, R = g["cx"], g["L"], g["R"]
    nw = rgb.min(-1) < 236
    top = np.zeros((S, S), bool)
    top[: g["cap"][0] + 4] = nw[: g["cap"][0] + 4]
    top = ero(dil(top, 1), 1)
    top = flood(top, (int(cx) + 40, g["cap"][0] - 30))
    top = fill_holes(top)
    half = measured_half(cons, cx, g["cap"][0], g["body"] + 4, thr=236, win=5)
    for y in range(g["cap"][0] + 4, g["cap"][1]):
        half[y] = (642 + 1 - 380) / 2
    for y in range(g["body"] + 4, g["bot"]):
        half[y] = (R + 1 - L) / 2
    a = round_bottom(sym_alpha(half, cx, g["cap"][0], g["bot"]), cx, (R + 1 - L) / 2, g["bot"], 14)
    # stiklas aplink etiketę ir apačia - jau švarūs (clean_glass): etiketė su visu auksiniu rėmeliu - sava nuotrauka
    col, ea = edge_matte(rgb, a > 0.5)
    tc, ta = edge_matte(rgb, top)
    col = np.where((ta > a)[..., None], tc, col)
    return col, np.maximum(np.minimum(a, np.maximum(ea, a * (a < 0.99))), ta)


def clean_glass(arrs, cons, cx, box, zone=None, hi=150, sat=32):
    """tamsus stiklas (automobilio kvapas): kiekvienam taškui - visų nuotraukų mediana tik iš tamsių, nespalvotų taškų
    (ingredientai - šviesūs arba spalvoti, todėl neįeina); kur tokių per mažai - veidrodinis taškas iš kitos pusės"""
    A = np.stack(arrs)
    mx, mn = A.max(-1), A.min(-1)
    ok = (mx < hi) & (mx - mn < sat) & (A[..., 0] + 6 >= A[..., 2]) & (A[..., 1] <= A[..., 0] + 6)
    cnt = ok.sum(0)
    with np.errstate(all="ignore"):
        import warnings

        warnings.simplefilter("ignore")
        med = np.nanmedian(np.where(ok[..., None], A, np.nan), 0)
    med = np.where(np.isnan(med), cons, med)
    good = cnt >= 3
    mir = (2 * cx - np.arange(S)).round().astype(int).clip(0, S - 1)
    med_m, good_m, cnt_m = med[:, mir], good[:, mir], cnt[:, mir]
    use_m = (~good | (cnt_m > cnt + 2)) & good_m
    out = np.where(use_m[..., None], med_m, med)
    good = good | use_m
    if zone:  # apatiniai kampai (visose nuotraukose uždengti): stulpelio profilis iš švarios juostos × vidurio eilutės šviesumas
        zx0, zy0, zx1, zy1 = zone
        band = slice(zy0, zy0 + 16)
        colp = np.median(out[band, zx0:zx1], 0)
        mid = slice(int(cx) - 60, int(cx) + 60)
        ref = np.median(out[band, mid].reshape(-1, 3), 0)
        for x in range(zx0, zx1):
            bad = np.where(~good[zy0 + 16 : zy1, x])[0]
            if not len(bad):
                continue
            y1 = zy0 + 16 + bad.min()
            for y in range(max(zy0 + 16, y1 - 10), zy1):
                k = np.median(out[y, mid], 0) / np.maximum(ref, 8)
                syn = np.clip(colp[x - zx0] * k, 0, 255)
                w = min(1.0, (y - (y1 - 10)) / 10)
                out[y, x] = out[y, x] * (1 - w) + syn * w
                good[y, x] = True
    x0, y0, x1, y1 = box
    inb = np.zeros((S, S), bool)
    inb[y0:y1, x0:x1] = True
    return np.where((good & inb)[..., None], out, cons).astype(np.float32)


# Kaitinamas vaškas: pakuotė - apvalių kampų stačiakampis; apatinę dalį dengia ingredientai - atkuriama iš viršaus
WAX = dict(x0=277, x1=747, y0=101, y1=870, r=16, cube=(318, 250, 500, 432), crop=(270, 94, 754, 876))


def r_wax(rgb, cons):
    g = WAX
    out = rgb.copy()
    src = rgb.copy()

    def cp(box, dy=0, mirror=None):
        x0, y0, x1, y1 = box
        if mirror is not None:
            patch = src[mirror : mirror + (y1 - y0), x0:x1][::-1]
        else:
            patch = src[y0 + dy : y1 + dy, x0:x1]
        out[y0:y1, x0:x1] = patch

    # apatinių kubelių kampai - iš vidurinės eilės (kubeliai vienodi), apačia - viršaus veidrodinis atspindys
    cp((277, 738, 384, 820), dy=-212)
    cp((640, 738, 747, 820), dy=-212)
    cp((277, 820, 747, 870), mirror=g["y0"] + 118)
    a = round_rect(g["x0"], g["y0"], g["x1"], g["y1"], g["r"])
    col, ea = edge_matte(out, a > 0.5)
    return col, a


def wax_cube(rgb):
    """vienas kubelis (viršutinis kairysis): matoma viršutinė dalis + veidrodinė apačia (kubelis simetriškas)"""
    x0, y0, x1, y1 = WAX["cube"]
    h = y1 - y0
    vis = 136
    cube = np.zeros((h, x1 - x0, 3), np.float32)
    cube[:vis] = rgb[y0 : y0 + vis, x0:x1]
    cube[vis:] = rgb[y0 : y0 + (h - vis), x0:x1][::-1][: h - vis]
    yy, xx = np.mgrid[0:h, 0 : x1 - x0].astype(np.float32) + 0.5
    r = 26
    W = x1 - x0
    dx = np.maximum(np.maximum(r - xx, xx - (W - r)), 0)
    dy = np.maximum(np.maximum(r - yy, yy - (h - r)), 0)
    a = np.clip(r - np.sqrt(dx * dx + dy * dy) + 0.5, 0, 1)
    # kraštas - šiek tiek tamsesnis (tūris), viršus - šviesesnis
    edge = np.clip(1 - np.minimum(np.minimum(xx, W - xx), np.minimum(yy, h - yy)) / 14, 0, 1)
    cube = cube * (1 - 0.18 * edge[..., None])
    return np.dstack([np.clip(cube, 0, 255), a * 255]).astype(np.uint8)


# Žvakės (stiklinės skirtingų spalvų): viršus - kur dauguma nuotraukų ne baltos; apačia (dengia ingredientai) - ta pati
# stiklinė iš juostos virš etiketės; etiketės apačia - visų žvakių dažniausia reikšmė, rėmelis nupiešiamas iš naujo
def candle_all(items):
    A = np.stack([a for _, a in items])
    maj = (A.min(-1) < 232).mean(0) >= 0.75
    up_y = round(0.44 * S)
    up = dil(ero(maj, 3), 3)
    up[up_y:] = False
    up = fill_holes(flood(up, (S // 2, round(0.3 * S))))
    rows = np.arange(round(0.2 * S), up_y)
    kl, bl = np.polyfit(rows, [np.where(up[y])[0].min() for y in rows], 1)
    kr, br = np.polyfit(rows, [np.where(up[y])[0].max() for y in rows], 1)
    xl = lambda y: kl * y + bl + 2
    xr = lambda y: kr * y + br - 2
    yb = round(0.85 * S)
    a = np.zeros((S, S), np.float32)
    xs = np.arange(S) + 0.5
    for y in range(np.where(up.any(1))[0].min(), yb):
        if y < rows[0]:
            row = np.where(up[y])[0]
            if not len(row):
                continue
            l, r = row.min(), row.max() + 1
        else:
            l, r = xl(y) - 2, xr(y) + 3
        a[y] = np.clip(np.minimum(xs - l, r - xs) + 0.5, 0, 1)
    # dugnas - elipsės lankas (stiklinė iš viršaus, kaip viršutinis kraštas): viduryje žemiausia, šonuose - aukščiau;
    # lanko liestinė šonuose stati, todėl šonai į dugną pereina be kampų
    bcx, bhalf = (xl(yb) + xr(yb)) / 2 + 0.5, (xr(yb) - xl(yb) + 5) / 2
    bb = 0.042 * S
    u = np.clip((xs - bcx) / bhalf, -1, 1)
    botx = yb - bb * (1 - np.sqrt(1 - u * u))
    yy = np.arange(S)[:, None] + 0.5
    a *= np.clip(botx[None, :] - yy + 0.5, 0, 1)
    label = ((A.max(-1) < 70).mean(0) >= 0.8) & (a > 0.5)
    label = ero(dil(label, 4), 4)
    ys, xs_ = np.where(label)
    lx0, lx1, ly0, ly1 = xs_.min() - 3, xs_.max() + 3, ys.min(), ys.max() + 3
    # etiketės šonai - tiesės pagal viršutinę (švarią) dalį
    ry_ = np.arange(ly0 + 20, ly0 + int((ly1 - ly0) * 0.6))
    ll = np.polyfit(ry_, [np.where(label[y])[0].min() for y in ry_], 1)
    lr = np.polyfit(ry_, [np.where(label[y])[0].max() for y in ry_], 1)
    lh = round(0.1 * S)
    lab_med, _ = consensus([x[ly1 - lh : ly1 + 1, lx0 : lx1 + 1] for x in A], 26)
    W = lab_med.shape[1]
    cc = W // 2
    B = lh - 3
    fy = B - round(0.0147 * S)
    ry = B - round(0.042 * S)
    gold = lab_med[fy - 3 : fy + 4, cc].max(0) if lab_med[fy - 3 : fy + 4, cc].max() > 100 else np.array([178, 158, 128], np.float32)
    black = lab_med[ry, cc].copy()
    lab_med[ry:fy] = lab_med[ry][None]
    lab_med[fy - 1 : fy + 2] = lab_med[ry][None]
    r_, g_, b_ = lab_med[ry, :, 0], lab_med[ry, :, 1], lab_med[ry, :, 2]
    goldish = (r_ > 100) & (r_ >= g_) & (g_ >= b_) & (r_ - b_ > 25)
    xi = np.arange(W)
    gl = xi[goldish & (xi > 8) & (xi < W * 0.2)]
    gr = xi[goldish & (xi < W - 9) & (xi > W * 0.8)]
    if len(gl) and len(gr):
        x0, x1 = gl.min(), gr.max()  # rėmelio šonai
        lab_med[ry : B + 1, 3 : x0 - 1] = black
        lab_med[ry : B + 1, x1 + 2 : W - 3] = black
        lab_med[fy - 1 : fy + 2, x0 : x1 + 1] = gold
        lab_med[fy + 2 : B + 1, 3 : W - 3] = black
    return dict(a=a, xl=xl, xr=xr, yb=yb, botx=botx, lab=(lx0, ly0, lx1, ly1), lh=lh, lab_med=lab_med, ll=ll, lr=lr)


def r_candle(own, geo):
    xl, xr, yb, (lx0, ly0, lx1, ly1), lh = geo["xl"], geo["xr"], geo["yb"], geo["lab"], geo["lh"]
    botx = geo["botx"]
    rgb = own.copy()
    yy, xx = np.mgrid[0:S, 0:S]
    keepm = (yy >= ly0) & (yy < ly1 - 2) & (xx >= np.polyval(geo["ll"], yy) - 0.5) & (xx <= np.polyval(geo["lr"], yy) + 0.5)
    yr = ly0 - round(0.02 * S)  # švari juosta virš etiketės
    ref = np.median(own[yr - 4 : yr + 1], 0)
    y0 = round(0.46 * S)
    syn = np.zeros_like(own)
    for y in range(y0, yb):
        xa, xb = xl(y), xr(y)
        x = np.arange(max(0, int(np.floor(xa)) - 3), min(S, int(np.ceil(xb)) + 4))
        u = np.clip((x - xa) / (xb - xa), 0, 1)
        srcx = np.clip(np.round(xl(yr) + u * (xr(yr) - xl(yr))).astype(int), 0, S - 1)
        f = (y - y0) / (yb - y0)
        # švelniai tamsėja žemyn, prie dugno (elipsės lanko) - apvalumo šešėlis
        t = np.clip((y - (botx[x] - 0.03 * S)) / (0.03 * S), 0, 1)
        k = 1 - 0.07 * f * f - 0.2 * t * t * (3 - 2 * t)
        syn[y, x] = ref[srcx] * k[:, None]
    # sava nuotrauka paliekama ten, kur matosi tas pats korpusas (tikras šešėliavimas), kitur - atkurta
    zone = np.zeros((S, S), bool)
    zone[y0:yb] = True
    zone &= ~keepm
    near = (np.abs(own - syn).max(-1) < 20) & zone & (yy < botx[None, :] - 6)
    near = dil(ero(near, 6), 2)  # tik didelės vientisos sritys (ne žiedlapių kraštai)
    m = cv2.GaussianBlur(near.astype(np.float32), (0, 0), 3)
    w = np.clip((yy - y0) / (0.04 * S), 0, 1)  # pradžioje - sava nuotrauka
    m = np.maximum(m, 1 - w)
    rgb = np.where(zone[..., None], rgb * m[..., None] + syn * (1 - m[..., None]), rgb)
    # etiketės apačia - visų žvakių dažniausia reikšmė (ten vienodos, pavadinimas aukščiau)
    sl = (slice(ly1 - lh, ly1 + 1), slice(lx0, lx1 + 1))
    rgb[sl] = np.where(keepm[sl][..., None], geo["lab_med"], rgb[sl])
    col, ea = edge_matte(rgb, geo["a"] > 0.5)
    a = geo["a"]
    return col, np.minimum(a, np.maximum(ea, a * (a < 0.99)))


# ---------- prekės ----------


def save(name, img):
    os.makedirs(OUT, exist_ok=True)
    f = os.path.join(OUT, f"{name}.webp")
    img.save(f, "WEBP", quality=Q, method=6, exact=False)
    v = hashlib.sha1(open(f, "rb").read()).hexdigest()[:8]
    return f"img/demo/{name}.webp?v={v}", img.size


def to_img(col, a, crop):
    out = np.dstack([np.clip(col, 0, 255), np.clip(a, 0, 1) * 255]).astype(np.uint8)
    return Image.fromarray(out).crop(crop)


CONS_TYPES = {
    "difuzoriai": dict(fn=r_diffuser, geo=DIF, own=(0.42, 0.69, 0.6, 0.79), score=0.8),
    "aliejai": dict(fn=r_oil, geo=OIL, own=(0.38, 0.55, 0.63, 0.68)),
    "purskikliai": dict(fn=r_spray, geo=SPR, own=(0.36, 0.53, 0.64, 0.64)),
    "automobiliu-kvapai": dict(fn=r_car, geo=CAR, own=(0.398, 0.572, 0.602, 0.774), glass=(330, 500, 694, 890), zone=(346, 800, 677, 878)),
    "vaskai": dict(fn=r_wax, geo=WAX, own=(0.29, 0.0, 0.71, 0.85), score=0.3),  # kubelių spalvos skiriasi
}


def cons_type(t, cfg, items):
    cons, bc = consensus([a for _, a in items])
    if cfg.get("glass"):  # tamsus stiklas - švarus vaizdas be ingredientų (sava nuotrauka lieka etiketėje ir kur sutampa)
        cons = clean_glass([a for _, a in items], cons, cfg["geo"]["cx"], cfg["glass"], cfg.get("zone"))
    agree = bc >= max(3, 0.5 * len(items))
    x0, y0, x1, y1 = (round(v * S) for v in cfg["own"])
    ownbox = np.zeros((S, S), bool)
    ownbox[y0:y1, x0:x1] = True
    nonwhite = cons.min(-1) < 227
    cx0, cy0, cx1, cy1 = cfg["geo"]["crop"]
    inbox = np.zeros((S, S), bool)
    inbox[cy0:cy1, cx0:cx1] = True
    res = {}
    for pid, own in items:
        diff = np.abs(own - cons).max(-1) > 26
        ref = nonwhite & agree & inbox & ~ownbox
        score = 1 - diff[ref].mean() if ref.any() else 1
        if score < cfg.get("score", 0.86):
            print("  ", pid, "- nuotrauka ne pagal šabloną", round(float(score), 2))
            continue
        rgb = np.where((~diff | ownbox)[..., None], own, cons)
        col, a = cfg["fn"](rgb, cons)
        res[pid] = [*save(pid, to_img(col, a, cfg["geo"]["crop"]))]
        if t == "vaskai":
            cube = Image.fromarray(wax_cube(rgb))
            res[pid] += [wax_color(rgb), save(f"{pid}-cube", cube)[0]]
    return res


def wax_color(rgb):
    x0, y0, x1, y1 = WAX["cube"]
    c = np.median(rgb[y0 + 30 : y0 + 120, x0 + 30 : x1 - 30].reshape(-1, 3), 0)
    return "#%02x%02x%02x" % tuple(int(round(v)) for v in c)


def candle_type(t, items):
    geo = candle_all(items)
    a = geo["a"]
    ys, xs = np.where(a > 0)
    crop = (xs.min() - 4, ys.min() - 4, xs.max() + 5, ys.max() + 5)
    res = {}
    for pid, own in items:
        col, al = r_candle(own, geo)
        res[pid] = [*save(pid, to_img(col, al, crop))]
    return res


SINGLE = {"aromalempos": dict(bot=0.925, trim=0.6), "elektriniai-difuzoriai": dict(bot=0.93, fill=True, base=(0.818, 0.912, 0.041))}


def single_type(t, cfg, items):
    res = {}
    for pid, own in items:
        nw = own.min(-1) < 244
        m = dil(ero(nw, 2), 2)
        m = flood(m, (S // 2, S // 2))
        bot = round(cfg["bot"] * S)
        m[bot:] = False
        if cfg.get("fill"):  # balta prekė baltame fone - kiekviena eilutė nuo kairiojo iki dešiniojo krašto
            src = fill_holes(m)
            solid = src.copy()
            rows = np.where(src.any(1))[0]
            ext = {y: (np.where(src[y])[0].min(), np.where(src[y])[0].max()) for y in rows}
            for y in rows[4:-4]:  # kraštai - pagal ±3 eilutes iš ORIGINALAUS kontūro (be plitimo žemyn)
                near = [ext[k] for k in range(y - 3, y + 4) if k in ext]
                L = int(np.median([e[0] for e in near]))
                R = int(np.median([e[1] for e in near]))
                solid[y, L : R + 1] = True
            if cfg.get("base"):  # apvalus pagrindas: kraštai lygiai siaurėja iki apačios, žemiau - grindys (fonas)
                yb0, yb1, dx = (round(v * S) for v in cfg["base"])
                top = rows[0]
                for y in range(yb0, S):
                    if y >= yb1:
                        solid[y] = False
                        continue
                    t = ((y - yb0) / (yb1 - yb0)) ** 1.25
                    L0, R0 = ext.get(yb0, (0, S))
                    solid[y, : round(L0 + dx * t)] = False
                    solid[y, round(R0 - dx * t) + 1 :] = False
        else:  # uždaros ertmės (pvz. tarp aromalempos „pirštų“): šviesios - fonas (permatomos)
            solid = fill_holes(m)
            n, lab = cv2.connectedComponents((solid & ~m).astype(np.uint8))
            for i in range(1, n):
                hole = lab == i
                if hole.sum() > 400 and own[hole].min(-1).mean() > 185:
                    solid &= ~ero(hole, 0)
        if cfg.get("trim"):  # tamsi prekė: šviesūs likučiai po pagrindu ir šonuose (stalo atspindys) - fonas
            y0 = round(cfg["trim"] * S)
            dark = solid & (own.max(-1) < 120)
            for x in range(S):
                ys = np.where(dark[y0:, x])[0]
                if len(ys):
                    solid[y0 + ys.max() + 2 :, x] = False
            for y in range(y0, S):
                xs = np.where(dark[y])[0]
                if len(xs):
                    solid[y, : max(0, xs.min() - 2)] = False
                    solid[y, xs.max() + 3 :] = False
        solid = ero(dil(solid, 1), 1)
        col, a = edge_matte(own, solid)
        a[bot:] = 0
        ys, xs = np.where(a > 0.02)
        crop = (xs.min() - 3, ys.min() - 3, xs.max() + 4, ys.max() + 4)
        res[pid] = [*save(pid, to_img(col, a, crop))]
    return res


def main():
    only = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else None
    types = set(CONS_TYPES) | set(SINGLE) | {"zvakes"}
    ps = [p for p in catalog() if p.get("type") in types]
    lst = json.load(open(LIST)) if os.path.exists(LIST) else {}
    for t in sorted(types):
        if only and t != only:
            continue
        items = [(p["id"], a) for p in ps if p.get("type") == t for a in [photo(p)] if a is not None]
        if not items:
            continue
        if t in CONS_TYPES:
            if len(items) < 4:
                print(t, "- per mažai nuotraukų šablonui", len(items))
                continue
            res = cons_type(t, CONS_TYPES[t], items)
        elif t == "zvakes":
            res = candle_type(t, items)
        else:
            res = single_type(t, SINGLE[t], items)
        for pid, v in res.items():
            src, size = v[0], v[1]
            lst[pid] = [src, size[0], size[1], *v[2:]]
        print(t, len(res), "iškarpos", next(iter(res.values()))[1] if res else "")
    lst = dict(sorted(lst.items()))
    if "--clean" in sys.argv:
        known = {p["id"] for p in ps}
        lst = {k: v for k, v in lst.items() if k in known}
        keep = {os.path.basename(str(x).split("?")[0]) for v in lst.values() for x in (v[0], *(v[4:5]))}
        for f in os.listdir(OUT):
            if f not in keep:
                os.remove(os.path.join(OUT, f))
    json.dump(lst, open(LIST, "w"), ensure_ascii=False, indent=0)
    open(LIST, "a").write("\n")


if __name__ == "__main__":
    main()
