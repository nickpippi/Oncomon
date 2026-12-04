# Importa artes geradas no Flow (JPEG com fundo chroma) direto para ./arte, sem passar pelo sprites.mjs.
# Uso: python tools/importar_folhas.py <pasta com as fontes nomeadas, ex.: sp_morte_b5.jpeg, vin_nk.jpeg>
# ATENÇÃO: não rode tools/sprites.mjs depois. Ele redesenha arte/ em formatos antigos e apaga este trabalho.
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
ARTE = ROOT / "arte"
sys.path.insert(0, str(Path(__file__).resolve().parent))
from importar_arte_externa import MASTER_RGB

PAL = np.array(MASTER_RGB, float)
CONTORNO = (27, 20, 48)


def quantiza(rgb):
    """cor mais próxima da paleta de 25 cores (mesma distância do importador antigo)"""
    a = rgb.reshape(-1, 1, 3).astype(float)
    rm = (a[..., 0] + PAL[None, :, 0]) * 0.5
    d = (2 + rm / 256) * (a[..., 0] - PAL[None, :, 0]) ** 2 + 4 * (a[..., 1] - PAL[None, :, 1]) ** 2 \
        + (2 + (255 - rm) / 256) * (a[..., 2] - PAL[None, :, 2]) ** 2
    return PAL[d.argmin(1)].astype(np.uint8).reshape(rgb.shape)


def mascara(a):
    r, g, b = (a[..., i].astype(int) for i in range(3))
    verde = (g - np.maximum(r, b) > 35) & (g > 90)
    canto = a[4, 4].astype(int)
    if canto[0] > 180 and canto[2] > 180 and canto[1] < 90:  # fundo magenta
        fundo = (np.minimum(r, b) - g > 70) & (r > 130) & (b > 130)
    else:
        fundo = verde
    m = ~fundo
    m = ndimage.binary_opening(m, iterations=2)  # tira serrilhado de JPEG
    return m


def reduz(a, m, escala, cx, base, alvo_cx, alvo_base, n=64):
    """amostra por blocos: cada pixel de saída é a mediana do bloco de origem"""
    fora = np.zeros((n, n, 4), np.uint8)
    passo = 1 / escala
    H, W = m.shape
    for y in range(n):
        y0 = base + (y - alvo_base) * passo
        for x in range(n):
            x0 = cx + (x - alvo_cx) * passo
            ya, yb, xa, xb = int(max(0, y0)), int(min(H, y0 + passo)), int(max(0, x0)), int(min(W, x0 + passo))
            if yb <= ya or xb <= xa:
                continue
            mm = m[ya:yb, xa:xb]
            if mm.mean() >= 0.5:
                fora[y, x, :3] = np.median(a[ya:yb, xa:xb][mm], axis=0)
                fora[y, x, 3] = 255
    op = fora[..., 3] > 0
    if op.any():
        fora[..., :3][op] = quantiza(fora[op][:, :3].reshape(-1, 1, 3)).reshape(-1, 3)
        dentro = ndimage.binary_erosion(op, border_value=1)
        fora[op & ~dentro, :3] = CONTORNO
    return fora


def caixa(m):
    ys, xs = np.where(m)
    return xs.min(), xs.max() + 1, ys.min(), ys.max() + 1


def caixa_jogo(nome):
    p = ARTE / f"sp_{nome}.png"
    if not p.exists():
        return 6, 58, 6, 60
    im = np.array(Image.open(p).convert("RGBA"))[:, :64]
    return caixa(im[..., 3] > 0)


def folha(src, destino, ref):
    a = np.array(Image.open(src).convert("RGB"))
    H, W = a.shape[:2]
    ch, cw = H // 2, W // 3
    x0, x1, y0, y1 = caixa_jogo(ref)
    tira = np.zeros((64, 384, 4), np.uint8)
    escala = None
    for q in range(6):
        cel = a[(q // 3) * ch:(q // 3 + 1) * ch, (q % 3) * cw:(q % 3 + 1) * cw]
        m = mascara(cel)
        lab, n = ndimage.label(m)
        for k in range(1, n + 1):  # pedaço da célula vizinha que vazou pela borda
            xs = np.where(lab == k)[1]
            if (xs.min() <= 14 or xs.max() >= cw - 15) and xs.max() - xs.min() < cw * 0.14:
                m[lab == k] = False
        if not m.any():
            continue
        if escala is None:
            bx0, bx1, by0, by1 = caixa(m)
            escala = min((x1 - x0) / (bx1 - bx0), (y1 - y0) / (by1 - by0))
            cx, base = (bx0 + bx1) / 2, by1
        dx = cx
        bx = caixa(m)
        larg = (bx[1] - bx[0])
        if abs((bx[0] + bx[1]) / 2 - cx) > 24 / escala:  # quadro que o gerador deslocou demais: recentra
            dx = (bx[0] + bx[1]) / 2
        tira[:, q * 64:(q + 1) * 64] = reduz(cel, m, escala, dx, base, (x0 + x1) / 2, y1)
    Image.fromarray(tira).save(ARTE / destino, optimize=True)


def sprite(src, destino, ref=None, lado=-1):
    """um desenho -> 8 quadros: 0..3 respiração, 4..7 investida"""
    a = np.array(Image.open(src).convert("RGB"))
    m = mascara(a)
    lab, n = ndimage.label(m)
    if n > 1:
        tam = ndimage.sum(m, lab, range(1, n + 1))
        for k, t in enumerate(tam, 1):
            if t < 0.004 * tam.max():
                m[lab == k] = False
    x0, x1, y0, y1 = caixa_jogo(ref) if ref else (4, 60, 5, 61)
    bx0, bx1, by0, by1 = caixa(m)
    e = min(56 / (bx1 - bx0), (y1 - y0) / (by1 - by0))
    base = reduz(a, m, e, (bx0 + bx1) / 2, by1, 32, y1)

    def deforma(dy_topo, dx):
        out = np.zeros_like(base)
        for y in range(64):
            # estica/achata acima da base: a linha de baixo fica parada
            orig = int(round(y1 - (y1 - y) * (y1 - y0) / max(1, y1 - y0 - dy_topo)))
            if 0 <= orig < 64:
                out[y] = np.roll(base[orig], dx, axis=0)
                if dx > 0:
                    out[y, :dx] = 0
                elif dx < 0:
                    out[y, dx:] = 0
        return out
    quadros = [deforma(0, 0), deforma(1, 0), deforma(2, 0), deforma(1, 0),
               deforma(2, -lado * 2), deforma(0, lado * 3), deforma(0, lado * 5), deforma(1, lado * 2)]
    Image.fromarray(np.concatenate(quadros, 1)).save(ARTE / destino, optimize=True)


def paisagem(src, destino, w, h, quadros=1, centro=0.5):
    im = Image.open(src).convert("RGB")
    if destino == "vin_cart.png":  # fonte é um sprite em chroma: vira vinheta em fundo escuro
        a = np.array(im)
        a[~mascara(a)] = CONTORNO
        im = Image.fromarray(a)
        fundo = Image.new("RGB", (im.width * 3 // 2, im.height), CONTORNO)
        fundo.paste(im, (im.width // 4, 0))
        im = fundo
    if destino.startswith("ret_"):  # retrato em chroma: fundo da paleta
        a = np.array(im)
        a[~mascara(a)] = (51, 38, 79)
        im = Image.fromarray(a)
    W, H = im.size
    r = w / h
    if W / H > r:
        nw = int(H * r)
        im = im.crop(((W - nw) // 2, 0, (W - nw) // 2 + nw, H))
    else:
        nh = int(W / r)
        y = int((H - nh) * centro)
        im = im.crop((0, y, W, y + nh))
    base = quantiza(np.array(im.resize((w, h), Image.Resampling.BOX)))
    fs = [base]
    for k in range(1, quadros):  # cintilação leve nos brilhos, para o cenário não ficar parado
        f = base.copy()
        claro = f.sum(2) > 520
        sorte = np.random.default_rng(k).random(claro.shape) < 0.25
        f[claro & sorte] = np.roll(f, k, axis=0)[claro & sorte]
        fs.append(f)
    img = Image.fromarray(np.concatenate(fs, 1)).quantize(32)
    img.save(ARTE / destino, optimize=True)


def ataque(src, chefe):
    """folha 3x2 (parado, parado 2, preparo, golpe, auge, volta) -> 8 quadros do chefe"""
    folha(src, "_atk.png", chefe)
    t = np.array(Image.open(ARTE / "_atk.png").convert("RGBA"))
    (ARTE / "_atk.png").unlink()
    q = [t[:, i * 64:(i + 1) * 64] for i in (0, 1, 0, 1, 2, 3, 4, 5)]
    Image.fromarray(np.concatenate(q, 1)).save(ARTE / f"sp_{chefe}.png", optimize=True)


def main(pasta):
    for f in sorted(Path(pasta).iterdir()):
        n = f.stem
        if n.startswith("sp_morte_"):
            folha(f, f"{n}.png", "chefe_" + n[9:])
        elif n == "sp_apoptose_clone":
            folha(f, f"{n}.png", "clone_displasica_costas")
        elif n.startswith("sp_evolucao_"):
            p = n[12:].split("_")  # insitu | metastatico, com o tecido na frente quando é próprio dele
            ref = f"clone_{p[0]}_frente" if len(p) == 2 else "clone_displasica_frente"
            if p[-1] != "insitu":
                ref = f"clone_{p[0]}_insitu_frente" if len(p) == 2 else "clone_insitu_frente"
            folha(f, f"{n}.png", ref)
        elif n.startswith("vin_"):
            paisagem(f, f"{n}.png", 96, 64)
        elif n.startswith("ret_"):
            paisagem(f, f"{n}.png", 48, 48, centro=0.3)
        elif n.startswith("inter_"):
            paisagem(f, f"{n}.png", 240, 112)
        elif n.startswith("bg_"):
            paisagem(f, f"{n}.png", 240, 112, quadros=1 if n in ("bg_vaso", "bg_fibras") else 3)
        elif n.startswith("atk_chefe_"):
            ataque(f, n[4:])
        elif n.startswith("chefe_"):
            sprite(f, f"sp_{n}.png", lado=-1)
        elif n.startswith(("enc_", "trat_")):
            sprite(f, f"sp_{n}.png", lado=-1)
        elif n.startswith("clone_"):
            p = n.split("_")  # clone_<tecido>_<lado> ou clone_<tecido>_<estágio>_<lado>
            sprite(f, f"sp_{n}.png", f"clone_{p[2] if len(p) == 4 else 'displasica'}_{p[-1]}", lado=1 if n.endswith("costas") else -1)
        elif n in ("macrofago_m1", "macrofago_tam", "parp"):
            sprite(f, f"sp_{n}.png")
        else:
            print("ignorado:", n)
            continue
        print("ok:", n)


if __name__ == "__main__":
    main(sys.argv[1])
