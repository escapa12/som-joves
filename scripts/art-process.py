# Run from art-src/ (originals, not in git):  cd art-src && python3 ../scripts/art-process.py
# Turns the Gemini images into game assets: backgrounds → WebP; characters (green screen) → transparent WebP cropped
# to the figure, plus meta.json with the head (to paste the face) and, for cyclists, the wheels (to draw spokes).
import json, numpy as np
from PIL import Image
from scipy import ndimage as nd

OUT = '../public/art/'
meta = {}

def bg(name, w=1100):
    im = Image.open(name + '.jpg').convert('RGB')
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(OUT + name + '.webp', 'WEBP', quality=82, method=6)

def sprite(name, maxh=900, wheels=False, ball=False):
    a = np.asarray(Image.open(name + '.jpg').convert('RGB')).astype(np.int16)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # green-screen key: how much greener than the rest
    gs = g - np.maximum(r, b)
    alpha = np.clip((140 - gs.astype(float)) * 255 / 80, 0, 255)            # gs ≥ 140 → transparent, ≤ 60 → opaque
    # keep only the biggest opaque blob (drops specks)
    lab, n = nd.label(alpha > 128)
    if n > 1:
        sizes = nd.sum(np.ones_like(lab), lab, range(1, n + 1)); keep = np.argmax(sizes) + 1
        solid = nd.binary_dilation(lab == keep, iterations=6)
        alpha = np.where(solid, alpha, 0)
    # despill: clamp green to max(r, b) on semi/edge pixels
    out = a.copy(); spill = g > np.maximum(r, b); out[..., 1] = np.where(spill, np.maximum(r, b), g)
    rgba = np.dstack([out.clip(0, 255), alpha]).astype(np.uint8)
    ys, xs = np.nonzero(alpha > 20); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    pad = 8; y0, x0 = max(0, y0 - pad), max(0, x0 - pad); y1, x1 = min(a.shape[0], y1 + pad), min(a.shape[1], x1 + pad)
    crop = rgba[y0:y1, x0:x1]; H, W = crop.shape[:2]
    if ball:
        im = Image.fromarray(crop, 'RGBA'); im = im.resize((160, round(160 * H / W)), Image.LANCZOS); im.save(OUT + name + '.webp', 'WEBP', quality=88, method=6); return
    # head: biggest skin-coloured blob in the top half of the figure
    cr, cg, cb = [crop[..., i].astype(int) for i in range(3)]
    skin = (cr > 205) & (cg > 150) & (cg < 215) & (cb > 115) & (cb < 190) & (cr - cg > 18) & (crop[..., 3] > 200)
    skin[int(H * (0.35 if wheels else 0.55)):] = False
    lab, n = nd.label(skin)
    sizes = nd.sum(np.ones_like(lab), lab, range(1, n + 1))
    k = int(np.argmax(sizes)) + 1
    hy, hx = np.nonzero(lab == k)
    head = {'cx': float((hx.min() + hx.max()) / 2 / W), 'cy': float((hy.min() + hy.max()) / 2 / H),
            'rx': float((hx.max() - hx.min()) / 2 / W), 'ry': float((hy.max() - hy.min()) / 2 / H)}
    m = {'aspect': W / H, 'head': head}
    if wheels:  # the two grey discs
        grey = (abs(cr - cg) < 14) & (abs(cg - cb) < 14) & (cr > 80) & (cr < 125)
        lab, n = nd.label(nd.binary_opening(grey, iterations=3))
        sizes = nd.sum(np.ones_like(lab), lab, range(1, n + 1))
        ws = []
        for k in np.argsort(sizes)[::-1][:2]:
            yy, xx = np.nonzero(lab == k + 1)
            ws.append({'x0': xx.min(), 'x1': xx.max(), 'cy': (yy.min() + yy.max()) / 2})
        ws.sort(key=lambda w: w['x0']); R = max((w['x1'] - w['x0']) / 2 for w in ws)
        # the frame splits a disc: trust its outer edge (left wheel: left edge, right wheel: right edge)
        m['wheels'] = [{'cx': float((ws[0]['x0'] + R) / W), 'cy': float(ws[0]['cy'] / H), 'r': float(R / W)},
                       {'cx': float((ws[1]['x1'] - R) / W), 'cy': float(ws[1]['cy'] / H), 'r': float(R / W)}]
    meta[name] = m
    im = Image.fromarray(crop, 'RGBA')
    if H > maxh: im = im.resize((round(W * maxh / H), maxh), Image.LANCZOS)
    im.save(OUT + name + '.webp', 'WEBP', quality=85, method=6)

for b_ in ['banc-fons', 'assaig-fons', 'bici-fons']: bg(b_)
for s in ['banc-monki', 'assaig-fletxa', 'assaig-hanamichi', 'assaig-karbon', 'assaig-markina']: sprite(s)
for s in ['bici-1', 'bici-2', 'bici-3', 'bici-4']: sprite(s, maxh=600, wheels=True)
for s in ['bola-banc', 'bola-assaig', 'bola-bici']: sprite(s, ball=True)
json.dump(meta, open('../src/modules/formatgets/art-meta.json', 'w'), indent=1)
print(json.dumps(meta, indent=1))
