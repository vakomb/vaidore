# Vaidore - lengvos prekių nuotraukos (v50; Python 3 + Pillow):
#   node tools/build-site.mjs && python3 tools/optimize-images.py [--clean]
# Kiekvienai katalogo nuotraukai (Supabase Storage ir src/public/img/purskikliai/...) sukuriamos WebP kopijos keliais
# pločiais (320 / 640 / 1024 / 1600, ne didesnės už originalą) → src/public/img/o/<raktas>-<plotis>.webp, kokybė 82.
# Permatomas fonas išlieka (WebP su alfa). Rodymo kokybė nesikeičia: naršyklė pagal ekraną (srcset, sizes) ima tinkamo
# dydžio kopiją, todėl 1024 px JPEG (~190 KB), rodomas 200 px kortelėje, tampa ~25 KB WebP.
# Sąrašas - src/data/images.json: { "<šaltinis>": { k: raktas, w, h, v: [pločiai], c: [kairio, dešinio krašto spalva], b: [viršus, apačia, kairė, dešinė, nukirpta] } }
#   šaltinis - Supabase adresas be „https://…/storage/v1/object/public/products/“ (prasideda „~“) arba „img/…“;
#   b - kategorijų plytelėms: kompozicijos ribos baltame / permatomame fone (kaip tileBox, 07-home.js) - parduotuvei
#   nebereikia skaityti nuotraukos drobėje.
# Programėlė (36-img.js) naudoja kopijas tik jei šaltinis sąraše; nauja nuotrauka (įkelta administravime) rodoma kaip
# anksčiau, kol šis įrankis paleidžiamas dar kartą. --clean pašalina nebenaudojamas kopijas.
import hashlib, io, json, os, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, "src/public")
OUT = os.path.join(PUB, "img/o")
LIST = os.path.join(ROOT, "src/data/images.json")
SB = json.load(open(os.path.join(ROOT, "src/data/supabase.json")))["url"].rstrip("/")
PREFIX = SB + "/storage/v1/object/public/products/"
WIDTHS = (320, 640, 1024, 1600)
Q = 82
# Kaip TILE_FRAME (07-home.js)
INK, WHITE, ROW_MIN, COL_MIN = 236, 244, 0.012, 0.012


def sources():
    found = set()
    for f in ("site/catalog.json", "src/data/catalog.json"):
        p = os.path.join(ROOT, f)
        if not os.path.exists(p):
            continue
        s = open(p, encoding="utf8").read()
        found.update(re.findall(re.escape(PREFIX) + r"[^\"\\\s?#]+\.(?:jpe?g|png|webp)", s, re.I))
        found.update(x for x in re.findall(r"\"(img/[\w./-]+\.(?:jpe?g|png|webp))\"", s, re.I) if not x.startswith(("img/natos/", "img/flags/", "img/o/", "img/kvapai/", "img/meginukas")))
    return sorted(found)


def short(src):
    return "~" + src[len(PREFIX):] if src.startswith(PREFIX) else src


def load(src):
    if src.startswith("http"):
        with urllib.request.urlopen(src, timeout=60) as r:
            return r.read()
    return open(os.path.join(PUB, src), "rb").read()


def tile_box(im):
    W = 160
    H = max(1, round(W * im.height / im.width))
    d = im.convert("RGBA").resize((W, H), Image.BILINEAR).load()

    def white(x, y):
        r, g, b, a = d[x, y]
        return a < 16 or (r > WHITE and g > WHITE and b > WHITE)

    if not all(white(x, y) for x, y in ((1, 1), (W - 2, 1), (1, H >> 1), (W - 2, H >> 1))):
        return None
    rows, cols, n = [0] * H, [0] * W, 0
    for y in range(H):
        for x in range(W):
            r, g, b, a = d[x, y]
            if a >= 16 and (r < INK or g < INK or b < INK):
                rows[y] += 1
                cols[x] += 1
                n += 1
    if n < W:
        return None
    r_min, c_min = max(1, W * ROW_MIN), max(1, H * COL_MIN)
    t = 0
    while t < H and rows[t] < r_min:
        t += 1
    b = H - 1
    while b > t and rows[b] < r_min:
        b -= 1
    l = 0
    while l < W and cols[l] < c_min:
        l += 1
    r = W - 1
    while r > l and cols[r] < c_min:
        r -= 1
    if t >= b or l >= r:
        return None
    return [round(t / H, 4), round((b + 1) / H, 4), round(l / W, 4), round((r + 1) / W, 4), 1 if (b + 1) / H > 0.985 else 0]


def edge_color(im):
    # Kraštų (kairės ir dešinės 3 %) vidutinė spalva - stačios skaidrės nuotraukos fonas kompiuteryje (07-home.js, .poster)
    rgb = im.convert("RGB").resize((100, 100), Image.BILINEAR)
    side = lambda xs: [rgb.getpixel((x, y)) for y in range(100) for x in xs]
    hexc = lambda px: "#%02x%02x%02x" % tuple(round(sum(p[i] for p in px) / len(px)) for i in range(3))
    return [hexc(side((0, 1, 2))), hexc(side((97, 98, 99)))]


def work(src):
    raw = load(src)
    # Supabase failų vardai unikalūs (niekada neperrašomi) - raktas pagal adresą; repozitorijos failams - pagal turinį
    key = hashlib.sha1((src if src.startswith("http") else hashlib.sha1(raw).hexdigest()).encode()).hexdigest()[:12]
    im = Image.open(io.BytesIO(raw))
    im.load()
    alpha = im.mode in ("RGBA", "LA", "PA") or (im.mode == "P" and "transparency" in im.info)
    if alpha:
        im = im.convert("RGBA")
        if im.getchannel("A").getextrema()[0] >= 250:
            im, alpha = im.convert("RGB"), False
    else:
        im = im.convert("RGB")
    w, h = im.size
    widths = sorted({x for x in WIDTHS if x < w} | {min(w, WIDTHS[-1])})
    for x in widths:
        p = os.path.join(OUT, f"{key}-{x}.webp")
        if os.path.exists(p):
            continue
        r = im if x == w else im.resize((x, max(1, round(h * x / w))), Image.LANCZOS)
        b = io.BytesIO()
        r.save(b, "WEBP", quality=Q, method=6, alpha_quality=90)
        open(p, "wb").write(b.getvalue())
    e = {"k": key, "w": w, "h": h, "v": widths, "c": edge_color(im)}
    box = tile_box(im)
    if box:
        e["b"] = box
    return short(src), e, len(raw)


def main():
    os.makedirs(OUT, exist_ok=True)
    srcs = sources()
    old = json.load(open(LIST)) if os.path.exists(LIST) else {}
    out, before, after = {}, 0, 0
    with ThreadPoolExecutor(8) as ex:
        for src, res in zip(srcs, ex.map(lambda s: _safe(s), srcs)):
            if not res:
                if short(src) in old:
                    out[short(src)] = old[short(src)]
                continue
            k, e, n = res
            out[k] = e
            before += n
            after += os.path.getsize(os.path.join(OUT, f"{e['k']}-{e['v'][0]}.webp"))
    json.dump(dict(sorted(out.items())), open(LIST, "w"), ensure_ascii=False, separators=(",", ":"))
    open(LIST, "a").write("\n")
    if "--clean" in sys.argv:
        keep = {f"{e['k']}-{x}.webp" for e in out.values() for x in e["v"]}
        for f in os.listdir(OUT):
            if f not in keep:
                os.remove(os.path.join(OUT, f))
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print(f"{len(out)} nuotraukų, kopijos {total // 1024} KB (originalai {before // 1024} KB, mažiausios kopijos {after // 1024} KB) → src/public/img/o, src/data/images.json")


def _safe(src):
    try:
        return work(src)
    except Exception as e:  # nepasiekiama ar sugadinta - lieka originalas
        print(f"! {src}: {e}", file=sys.stderr)
        return None


if __name__ == "__main__":
    main()
