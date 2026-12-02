# Importador opcional para imagens geradas externamente no Nano Banana 2.
# Coloque qualquer .png ou .jpg em ./arte_externa/ (ex.: chefe_t3.png, bg_b2.png)
# e execute: python tools/importar_arte_externa.py && node tools/sprites.mjs

import base64
import json
import zlib
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
EXT_DIR = ROOT / "arte_externa"
BASE_MJS = ROOT / "tools" / "base_grids.mjs"

MASTER_HEX = [
    "#1B1430", "#33264F",
    "#5C1A4A", "#A32C6E", "#E0559A", "#F7A6C8",
    "#8A4B45", "#C97B6B", "#EDB29B", "#FBE0CF",
    "#7A4A12", "#C98A1E", "#F2C84B",
    "#1D3F7A", "#3A78C9", "#8EC5F2",
    "#2B2A38", "#5A4E5E", "#8C7A7A",
    "#0F4D4A", "#1E9486", "#7FE0CC",
    "#E8483F", "#F6D84A", "#FFF7E6",
]
MASTER_RGB = [(int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)) for h in MASTER_HEX]

def dist(c1, c2):
    rm = (c1[0] + c2[0]) * 0.5
    return (2 + rm / 256) * (c1[0] - c2[0]) ** 2 + 4 * (c1[1] - c2[1]) ** 2 + (2 + (255 - rm) / 256) * (c1[2] - c2[2]) ** 2

def nearest(rgb, allowed=None):
    idxs = allowed if allowed is not None else range(len(MASTER_RGB))
    return min(idxs, key=lambda i: dist(rgb, MASTER_RGB[i]))

def rle_encode(grid):
    flat = [c + 1 for row in grid for c in row]
    out, i, n = [], 0, len(flat)
    while i < n:
        v, cnt = flat[i], 1
        while i + cnt < n and flat[i + cnt] == v and cnt < 255:
            cnt += 1
        out.append(f"{cnt}:{v}")
        i += cnt
    return ",".join(out)

def load_base_art():
    txt = BASE_MJS.read_text("utf-8")
    b64 = txt.split('Buffer.from("', 1)[1].split('", "base64"', 1)[0]
    return json.loads(zlib.decompress(base64.b64decode(b64)).decode("utf-8"))

def save_base_art(data):
    comp = zlib.compress(json.dumps(data, separators=(",", ":")).encode("utf-8"), 9)
    b64 = base64.b64encode(comp).decode("ascii")
    code = (
        'import zlib from "node:zlib";\n'
        f'export const BASE_ART = JSON.parse(zlib.inflateSync(Buffer.from("{b64}", "base64")).toString("utf8"));\n'
    )
    BASE_MJS.write_text(code, "utf-8")

def import_sprite(im_path, key_mode="green", anchor_bottom=False):
    im = Image.open(im_path).convert("RGBA")
    w, h = im.size
    px = im.load()
    mask = [[1] * w for _ in range(h)]
    clean = [[(27, 20, 48)] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < 128:
                mask[y][x] = 0
            elif key_mode == "green" and g > 145 and (g - max(r, b)) > 42:
                mask[y][x] = 0
            elif key_mode == "magenta" and r > 155 and b > 155 and (min(r, b) - g) > 55:
                mask[y][x] = 0
            else:
                clean[y][x] = (r, g, b)
    xs = [x for y in range(h) for x in range(w) if mask[y][x]]
    ys = [y for y in range(h) for x in range(w) if mask[y][x]]
    if not xs:
        raise ValueError(f"Imagem vazia após remoção de fundo: {im_path}")
    min_x, max_x, min_y, max_y = min(xs), max(xs), min(ys), max(ys)
    bw, bh = max_x - min_x + 1, max_y - min_y + 1
    target = 58
    sc = min(target / bw, target / bh)
    nw, nh = max(1, round(bw * sc)), max(1, round(bh * sc))
    ox, oy = (64 - nw) // 2, (62 - nh) if anchor_bottom else (64 - nh) // 2
    grid = [[-1] * 64 for _ in range(64)]
    for ty in range(nh):
        sy = min(max_y, min_y + int((ty + 0.5) / sc))
        for tx in range(nw):
            sx = min(max_x, min_x + int((tx + 0.5) / sc))
            if mask[sy][sx]:
                grid[oy + ty][ox + tx] = nearest(clean[sy][sx])
    # Contorno #1B1430 (idx 0)
    out = [r[:] for r in grid]
    for y in range(64):
        for x in range(64):
            if grid[y][x] != -1:
                if any(nx < 0 or nx >= 64 or ny < 0 or ny >= 64 or grid[ny][nx] == -1 for nx, ny in ((x-1,y),(x+1,y),(x,y-1),(x,y+1))):
                    out[y][x] = 0
    return out

def import_bg(im_path):
    im = Image.open(im_path).convert("RGB")
    w, h = im.size
    ratio = 240 / 112
    if w / h > ratio:
        nw = int(h * ratio)
        im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = int(w / ratio)
        y0 = int((h - nh) * 0.62)
        im = im.crop((0, y0, w, y0 + nh))
    sm = im.resize((240, 112), Image.Resampling.NEAREST)
    px = sm.load()
    return [[nearest(px[x, y]) for x in range(240)] for y in range(112)]

def main():
    if not EXT_DIR.exists():
        print(f"Pasta {EXT_DIR} não encontrada. Crie-a e adicione suas imagens PNG/JPG.")
        return
    art = load_base_art()
    count = 0
    for f in sorted(EXT_DIR.iterdir()):
        if f.suffix.lower() not in (".png", ".jpg", ".jpeg", ".webp"):
            continue
        stem = f.stem
        if stem in art["sprites"]:
            mode = "magenta" if stem.startswith("chefe_t") else "green"
            g = import_sprite(f, key_mode=mode, anchor_bottom=stem.endswith("_costas"))
            art["sprites"][stem] = {"w": 64, "h": 64, "rle": rle_encode(g)}
            print(f"Importado sprite: {stem}")
            count += 1
        elif stem in art["bgs"]:
            g = import_bg(f)
            art["bgs"][stem] = {"w": 240, "h": 112, "rle": rle_encode(g)}
            print(f"Importado cenário: {stem}")
            count += 1
    if count:
        save_base_art(art)
        print(f"Atualizados {count} assets! Agora rode: node tools/sprites.mjs")
    else:
        print("Nenhum arquivo com nome correspondente encontrado em ./arte_externa/.")

if __name__ == "__main__":
    main()
