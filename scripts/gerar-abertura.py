"""
Gera as imagens da abertura (`assets/abertura/*.webp`), as pecas do eclipse que aparece ao ligar a app.

Sao imagens PARADAS. Quem as move, roda e acende sao os quadros do `src/lib/abertura.ts`, tocados pelo
Core Animation no iPhone (`modules/duotone-abertura`) e pelo compositor no PC (`Abertura.web.tsx`), que
nao param com a app ocupada a arrancar. Ate 26/12 era um WebP de 38 fotogramas, descodificados um a um
ao mesmo tempo que a app se montava.

- `metal`    o logo, sem luz: cada crescente e uma metade dele, a andar com o seu disco.
- `leque`    o reflexo de um metal torneado, num disco. Roda.
- `fio`      a luz numa aresta redonda, do lado de onde ela vem. Roda.
- `arco`     o anel de luz a correr, com a ponta mais viva. Roda ate fechar.
- `anel`     a linha do anel fechado.  `coroa`: a luz a volta dele, atras dos discos.
- `semente`  o ponto onde a luz nasce.  `halo`: a luz a volta de tudo.
- `logo`     como fica no fim, a resolucao do original: e o que se aproxima do ecra.
- `lente`    o fundo da abertura com o vazio recortado. A app aparece por ele.

As medidas sao em raios de um disco do logo (`u`), e a geometria e a do `LOGO` em `src/lib/abertura.ts`.

    python scripts/gerar-abertura.py               # escreve as imagens
    python scripts/gerar-abertura.py --verificar   # a geometria do codigo bate com o logo?

Precisa de numpy, scipy e Pillow.
"""
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, label, map_coordinates

RAIZ = Path(__file__).resolve().parent.parent
PASTA = RAIZ / "assets" / "abertura"
TEXTO = (RAIZ / "src" / "lib" / "abertura.ts").read_text(encoding="utf-8")
FONTE = np.asarray(Image.open(RAIZ / "logo_windows.png").convert("RGBA"), np.float64) / 255

LUZ = np.array([222, 228, 242]) / 255  # o branco frio do metal
FUNDO = (6, 6, 8)


def do_codigo(nome):
    m = re.search(rf"\b{nome}: (-?[\d.]+)", TEXTO)
    if not m:
        sys.exit(f"falta {nome} em src/lib/abertura.ts")
    return float(m.group(1))


RAIO, MEIO_X, MEIO_Y = do_codigo("raioPx"), do_codigo("meioXPx"), do_codigo("meioYPx")
D = do_codigo("disco")
CE, CD = np.array([-D, 0.0]), np.array([D, 0.0])
KE, RE = np.array([do_codigo("corteEx"), do_codigo("corteEy")]), do_codigo("corteEr")
KD, RD = np.array([do_codigo("corteDx"), do_codigo("corteDy")]), do_codigo("corteDr")


def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def g(x, w):
    return np.exp(-(x / w) ** 2)


def grelha(largura, altura, px):
    """Os pontos do centro de cada pixel, em `u`, com a origem no meio da imagem."""
    n, m = round(largura * px), round(altura * px)
    return np.meshgrid((np.arange(n) + 0.5) / px - n / px / 2, (np.arange(m) + 0.5) / px - m / px / 2)


def do_codigo_do_tamanho(nome):
    m = re.search(rf"\b{nome}: \[([\d.]+), ([\d.]+)\]", TEXTO)
    if not m:
        sys.exit(f"falta o tamanho de {nome} em src/lib/abertura.ts")
    return float(m.group(1)), float(m.group(2))


def ruido(n, semente):
    """Ruido suave e periodico em [0, 1], com `n` pontos por volta."""
    v = np.random.default_rng(semente).random(n)

    def f(x):
        x = np.mod(x, 1) * n
        i = np.floor(x).astype(int)
        t = x - i
        t = t * t * (3 - 2 * t)
        return v[i % n] * (1 - t) + v[(i + 1) % n] * t
    return f


def do_logo(x, y):
    """
    O logo (alfa pre-multiplicado) nos pontos dados em `u`.

    As cores sao as do original; o contorno e o dos circulos. No original as pontas afastam-se deles uns
    3 px, e a luz da aresta, que e um circulo certo, ficava solta do metal.
    """
    px = 1 / (x[0, 1] - x[0, 0])
    perto = distance_transform_edt(FONTE[..., 3] < 0.95, return_distances=False, return_indices=True)
    cheia = FONTE[..., :3][perto[0], perto[1]]
    onde = [MEIO_Y + y * RAIO, MEIO_X + x * RAIO]
    c = np.stack([map_coordinates(cheia[..., k], onde, order=1, mode="nearest") for k in range(3)], -1)
    dE = np.maximum(np.hypot(x - CE[0], y) - 1, RE - np.hypot(x - KE[0], y - KE[1]))
    dD = np.maximum(np.hypot(x - CD[0], y) - 1, RD - np.hypot(x - KD[0], y - KD[1]))
    alfa = np.clip(0.5 - np.where(x < 0, dE, dD) * px, 0, 1)[..., None]
    # Os riscos do torno, a volta do centro de cada disco.
    r = np.where(x < 0, np.hypot(x - CE[0], y), np.hypot(x - CD[0], y))
    risco = (ruido(380, 3)(r / 1.5) - 0.5) + (ruido(110, 4)(r / 1.5) - 0.5) * 0.6
    return np.concatenate([np.clip(c * (1 + 0.05 * risco[..., None]), 0, 1) * alfa, alfa], -1)


def leque(x, y, a):
    r, f = np.hypot(x, y), np.arctan2(y, x)
    return (np.abs(np.cos(f - a)) ** 26 + 0.42 * np.abs(np.cos(f - a - 1.25)) ** 12
            + 0.22 * np.abs(np.cos(f - a + 0.62)) ** 40) * suave(0.05, 0.7, r)


def cor_do_leque(x, y, a, tom):
    """O reflexo por cima do metal: escurece-o um pouco e acende os raios (pre-multiplicado)."""
    luz = 0.62 * leque(x, y, a)[..., None] * tom
    return np.concatenate([np.clip(luz, 0, 1), np.clip(np.maximum(0.42, luz.max(-1)), 0, 1)[..., None]], -1)


LARGURA_DO_FIO = 0.009


def fio(dentro, nx, ny, a):
    """`dentro`: a distancia a aresta, para o lado do metal. `nx, ny`: para onde a aresta olha."""
    return g(dentro - 0.7 * LARGURA_DO_FIO, LARGURA_DO_FIO) * (0.05 + 0.95 * np.maximum(nx * np.cos(a) + ny * np.sin(a), 0) ** 3)


def anel(x, y, folga=0.0):
    """O anel de luz e a coroa, por fora de um disco: (risca, coroa)."""
    f = np.hypot(x, y) - 1
    volta = np.arctan2(y, x) / (2 * np.pi)
    raios = 0.62 + 0.55 * ruido(57, 1)(volta) * ruido(145, 2)(volta)
    fora = np.clip(0.5 + (f + folga) * 160, 0, 1)
    f0 = np.maximum(f, 0)
    coroa = (0.20 * np.exp(-f0 / 0.16) * raios + 0.10 * np.exp(-f0 / 0.42)) * fora * (1 - suave(0.55, 0.98, f0))
    return g(f - 0.004, 0.0125) * fora, 1.25 * coroa


def de_luz(alfa):
    alfa = np.clip(alfa, 0, 1)
    return np.concatenate([alfa[..., None] * LUZ, alfa[..., None]], -1)


def por_cima(a, b):
    return a + b * (1 - a[..., 3:])


def escrever(nome, pm):
    a = pm[..., 3:]
    cor = np.where(a > 1e-4, pm[..., :3] / np.maximum(a, 1e-4), 0)
    im = Image.fromarray((np.clip(np.concatenate([cor, a], -1), 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA")
    im.save(PASTA / f"{nome}.webp", quality=92, alpha_quality=100, method=6)
    print(f"  {nome:8} {im.width}x{im.height}  {(PASTA / f'{nome}.webp').stat().st_size / 1024:6.0f} KB  "
          f"({im.width * im.height * 4 / 2**20:.1f} MB aberta)")


def gerar():
    PASTA.mkdir(exist_ok=True)
    TELA = {n: do_codigo_do_tamanho(n) for n in ("metal", "leque", "fio", "arco", "anel", "coroa", "semente", "halo", "logo", "lente")}

    escrever("metal", do_logo(*grelha(*TELA["metal"], 200)))

    x, y = grelha(*TELA["leque"], 180)
    escrever("leque", cor_do_leque(x, y, 0, np.array([0.97, 0.98, 1.0])) * np.clip(0.5 + (1 - np.hypot(x, y)) * 180, 0, 1)[..., None])

    # A linha fica no raio 1; o codigo poe-na um nada para dentro de cada aresta.
    x, y = grelha(*TELA["fio"], 290)
    r = np.hypot(x, y) + 1e-9
    escrever("fio", de_luz(fio(r - 1 + 0.7 * LARGURA_DO_FIO, x / r, y / r, 0)))

    x, y = grelha(*TELA["arco"], 160)
    risca, coroa = anel(x, y)
    # A ponta esta em cima e corre para a direita; a cauda da a volta pela esquerda ate em baixo.
    atras = np.mod(-np.pi / 2 - np.arctan2(y, x) + 0.2, 2 * np.pi) - 0.2
    m = suave(-0.10, 0.30, atras) * (atras < np.pi + 0.02)
    ponta = g(atras, 0.20)
    # A coroa apaga-se no fim da cauda: quando a volta fecha, ja la esta a inteira, e nao se ve o corte.
    coroa = coroa * (1 - suave(1.9, 3.0, atras))
    escrever("arco", de_luz(m * (risca * (0.95 + 1.5 * ponta) + coroa * (1 + 1.2 * ponta))))
    escrever("anel", de_luz(anel(*grelha(*TELA["anel"], 260))[0] * 0.95))
    # Por tras dos discos, e por isso cheia ate um pouco para dentro deles.
    x, y = grelha(*TELA["coroa"], 110)
    escrever("coroa", de_luz(anel(x, y, 0.12)[1]))

    x, y = grelha(*TELA["semente"], 100)
    r2 = x * x + y * y
    escrever("semente", de_luz((0.95 * np.exp(-r2 / 0.006) + 0.32 * np.exp(-r2 / 0.09) + 0.10 * np.exp(-r2 / 0.6))
                               * (1 - suave(0.9, 1.28, np.sqrt(r2)))))
    x, y = grelha(*TELA["halo"], 20)
    r2 = x * x + y * y
    escrever("halo", de_luz(np.exp(-r2 * 0.32) * (1 - suave(2.4, 3.4, np.sqrt(r2)))))

    # O logo do fim: a mesma luz que as pecas tem quando a animacao assenta.
    lE, lD, forca, aFio, vFio = (do_codigo(n) for n in ("lequeE", "lequeD", "lequeNoFim", "fioAngulo", "fioNoFim"))
    x, y = grelha(*TELA["logo"], RAIO)
    pm = do_logo(x, y)
    alfa = pm[..., 3:]
    esq = x < 0
    brilho = np.where(esq[..., None], cor_do_leque(x - CE[0], y, lE, np.array([0.97, 0.98, 1.0])),
                      cor_do_leque(x - CD[0], y, lD, np.array([0.97, 0.98, 1.0]))) * forca
    cor = por_cima(brilho * alfa, pm)[..., :3]
    luz = 0
    for lado, c, k, rk in ((esq, CE, KE, RE), (~esq, CD, KD, RD)):
        dx, dy, r = x - c[0], y, np.hypot(x - c[0], y)
        kx, ky = x - k[0], y - k[1]
        rc = np.hypot(kx, ky)
        luz = luz + lado * np.clip(fio(1 - r, dx / r, dy / r, aFio) + fio(rc - rk, -kx / rc, -ky / rc, aFio), 0, 1)
    a = (luz * min(1, 0.8 * vFio))[..., None]
    cor = cor * (1 - a) + a * LUZ * alfa
    escrever("logo", np.concatenate([np.clip(cor, 0, alfa), alfa], -1))

    x, y = grelha(*TELA["lente"], 420)
    fora = np.maximum(np.hypot(x - KE[0], y - KE[1]) - RE, np.hypot(x - KD[0], y - KD[1]) - RD)
    # Opaca fora do vazio, com um pixel de transicao.
    veu = np.clip(0.5 + fora * 420, 0, 1)[..., None]
    escrever("lente", np.concatenate([veu * np.array(FUNDO) / 255, veu], -1))


def circulo(px, py):
    A = np.c_[2 * px, 2 * py, np.ones_like(px)]
    c, *_ = np.linalg.lstsq(A, px ** 2 + py ** 2, rcond=None)
    return c[0], c[1], np.sqrt(c[2] + c[0] ** 2 + c[1] ** 2)


def verificar():
    """As arestas do logo caem nos circulos do codigo, a menos de 4 px do original (meio ponto no iPhone)."""
    m = FONTE[..., 3] > 0.5
    borda = m & ~(np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1))
    by, bx = (v.astype(float) for v in np.nonzero(borda))
    x, y = (bx - MEIO_X) / RAIO, (by - MEIO_Y) / RAIO
    fora = np.minimum(np.abs(np.hypot(x - CE[0], y) - 1), np.abs(np.hypot(x - CD[0], y) - 1))
    dentro = np.minimum(np.abs(np.hypot(x - KE[0], y - KE[1]) - RE), np.abs(np.hypot(x - KD[0], y - KD[1]) - RD))
    # As pontas dos crescentes arredondam: ficam de fora.
    longe = np.abs(y) < 0.6
    pior = np.minimum(fora, dentro)[longe].max() * RAIO
    regioes, _ = label(FONTE[..., 3] <= 8 / 255)
    vazio = regioes[round(MEIO_Y), round(MEIO_X)]
    aberto = vazio != 0 and vazio != regioes[0, 0]
    print(f"a aresta mais longe dos circulos do codigo: {pior:.2f} px do original; vazio fechado no meio: {aberto}")
    faltam = [n for n in ("metal", "leque", "fio", "arco", "anel", "coroa", "semente", "halo", "logo", "lente") if not (PASTA / f"{n}.webp").exists()]
    if faltam:
        print("faltam imagens:", ", ".join(faltam))
    sys.exit(0 if pior < 4 and aberto and not faltam else 1)


if __name__ == "__main__":
    verificar() if "--verificar" in sys.argv else gerar()
