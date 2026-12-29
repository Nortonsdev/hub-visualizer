# Hub Visualizer - feito por Nort0n - https://github.com/Nortonsdev/hub-visualizer
# Cria um cliente de exemplo (Tibia.dat + Tibia.spr + nomes.txt) com arte propria, para testar o programa.
#   python gerar_exemplo.py [pasta] [--versao 854|860|1098] [--ids16] [--rgb] [--tile 64] [--grupos]
import argparse, colorsys, math, os, random, struct
ap = argparse.ArgumentParser(); ap.add_argument('pasta', nargs='?', default='.'); ap.add_argument('--versao', type=int, default=1098)
ap.add_argument('--ids16', action='store_true'); ap.add_argument('--rgb', action='store_true'); ap.add_argument('--tile', type=int, default=32); ap.add_argument('--grupos', action='store_true')
A = ap.parse_args(); T = A.tile; random.seed(7)

class Img:
    def __init__(s, w, h): s.w, s.h, s.p = w, h, {}
    def put(s, x, y, c):
        if 0 <= x < s.w and 0 <= y < s.h: s.p[int(x), int(y)] = c
def cor(h, s, v, a=255): return tuple(int(c * 255) for c in colorsys.hsv_to_rgb(h % 1, min(1, s), min(1, v))) + (a,)
def contorno(i, c=(20, 14, 16, 255)):
    for x, y in list(i.p):
        for d in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if (x + d[0], y + d[1]) not in i.p: i.put(x + d[0], y + d[1], c)
    return i

def bicho(g, n, direcao, q):
    # corpo redondo com barriga, orelhas ou chifres, rabo e pes; direcao 0 costas, 1 direita, 2 frente, 3 esquerda
    i = Img(n, n); k = n / 32; H, S = g['h'], g['s']; pulo = [0, 1, 0, 1][q % 4] * k; cx = 15.5 * k; cy = 19 * k - pulo; rx, ry = g['rx'] * k, g['ry'] * k
    lado = {1: 1, 3: -1}.get(direcao, 0)
    def elipse(x0, y0, a, b, h, s, v):
        for y in range(int(y0 - b), int(y0 + b) + 2):
            for x in range(int(x0 - a), int(x0 + a) + 2):
                d = ((x - x0) / a) ** 2 + ((y - y0) / b) ** 2
                if d <= 1:
                    luz = 1 - .55 * (((x - x0) / a * .5 + (y - y0) / b * .8) + .6) * .6; i.put(x, y, cor(h, s, max(.2, min(1, v * round(luz * 5) / 5))))
    passo = (q % 4 - 1.5) * 1.1 * k
    if g['rabo'] and direcao != 2: elipse(cx - lado * rx * 1.15 + (0 if lado else 0), cy + ry * (.2 if lado else .55), 3.2 * k, 3.2 * k, H + .06, S, .95)
    for sx in (-1, 1): elipse(cx + sx * rx * .5 + (passo * sx if lado else 0), 28 * k + (0 if lado else -max(0, passo * sx) * .6), 3 * k, 2.1 * k, H, S, .62)
    elipse(cx, cy, rx, ry, H, S, .98)
    for sx in (-1, 1):                                              # orelhas / chifres
        ox = cx + sx * rx * (.35 if lado else .62) + lado * rx * .15
        for y in range(int(g['orelha'] * k)):
            for x in range(-int((g['orelha'] * k - y) * .0 + (y + 1) * g['larg'] / 2), int((y + 1) * g['larg'] / 2) + 1): i.put(ox + x, cy - ry * .75 - g['orelha'] * k + y + k, cor(H + g['dh'], S * .9, .9 if x < 0 else .7))
    if direcao == 2: elipse(cx, cy + ry * .38, rx * .58, ry * .52, H + .1, S * .35, 1)
    if lado: elipse(cx + lado * rx * .45, cy + ry * .42, rx * .42, ry * .45, H + .1, S * .35, 1)
    for m in range(g['pintas']):
        a = m * 2.4 + g['h'] * 9; elipse(cx + math.cos(a) * rx * .55, cy - ry * .45 + math.sin(a) * ry * .25, 1.7 * k, 1.4 * k, H + .5, S, .8) if direcao in (0, 1, 3) else None
    if direcao != 0:
        for sx in ((-1, 1) if not lado else (lado * .9,)):
            ex, ey = cx + sx * rx * .42, cy - ry * .12
            for y in range(int(3.2 * k)):
                for x in range(int(2.2 * k) or 1): i.put(ex + x - k, ey + y - k, (22, 16, 24, 255) if y or x else (255, 255, 255, 255))
        if g['boca']:
            for x in range(int(3 * k)): i.put(cx + x - 1.5 * k + lado * rx * .55, cy + ry * .3, (110, 24, 32, 255))
    return contorno(i)

def item(g, q):
    i = Img(32, 32); t = g['tipo']; H = g['h']
    if t == 0:                                                        # cristal
        for y in range(6, 27):
            m = min(y - 5, (27 - y) * .8, 6 + g['v'] % 3)
            for x in range(int(-m), int(m) + 1): i.put(16 + x, y, cor(H, .65, [1, .85, .65, .5][min(3, int((x + m) / (2 * m + 1) * 4))]))
        bx = 11 + q * 3; [i.put(bx + d, 12 - d + 4, (255, 255, 255, 255)) for d in range(4) if (bx + d, 16 - d) in i.p]
    elif t == 1:                                                      # pocao
        for y in range(13, 27):
            m = 7 * math.sqrt(max(0, 1 - ((y - 20) / 7.5) ** 2))
            for x in range(int(-m), int(m) + 1): i.put(16 + x, y, cor(H, .7, .95 if x < 0 else .7) if y > 16 + round(math.sin(x / 2 + q * 1.6)) else (214, 226, 232, 150))
        for y in range(7, 14):
            for x in range(14, 19): i.put(x, y, (150, 104, 66, 255) if y < 10 else (214, 226, 232, 190))
    elif t == 2:                                                      # espada
        for d in range(17):
            for e in (0, 1, 2): i.put(8 + d + e, 24 - d, cor(H, .25, [1, .85, .6][e]))
        for d in range(-3, 4): i.put(10 + d, 20 + d, cor(.12, .7, .85)); i.put(11 + d, 20 + d, cor(.12, .7, .65))
        for d in range(4): i.put(7 - d + 1, 25 + d, (96, 62, 40, 255)); i.put(8 - d + 1, 25 + d, (70, 44, 30, 255))
    elif t == 3:                                                      # bau
        for y in range(10, 26):
            for x in range(6, 27): i.put(x, y, cor(H, .55, .8 if y < 16 else .62) if (y - 10) % 5 else cor(H, .55, .45))
        for y in range(10, 26): i.put(9, y, cor(.13, .6, .85)); i.put(23, y, cor(.13, .6, .85))
        for y in range(14, 19):
            for x in range(15, 18): i.put(x, y, cor(.13, .7, 1))
    else:                                                             # piso
        for y in range(32):
            for x in range(32): i.put(x, y, cor(H, .4, .5 + .06 * ((x // 8 + y // 8) % 2) + .05 * random.random()))
        return i
    return contorno(i)

def efeito(g, n, q, tot):
    i = Img(n, n); c = n / 2 - .5; t = (q + 1) / tot; H = g['h']
    for y in range(n):
        for x in range(n):
            dx, dy = x - c, y - c; r = math.hypot(dx, dy) / (n / 2); a = math.atan2(dy, dx); v = 0
            if g['tipo'] == 0: v = 1 - abs(r - t * .85) / .16
            elif g['tipo'] == 1: v = (1 - r) * 1.6 * (math.sin(a * g['p'] + t * 6.28) * .5 + .5) * math.sin(t * 3.14) if r < 1 else 0
            else: v = (1 - abs(r - .5 * (1 + .3 * math.sin(a * g['p'] - t * 6.28))) / .13) * math.sin(t * 3.14) ** .4
            if v > .08: v = min(1, v); i.put(x, y, cor(H + (1 - v) * .09, .85 - v * .6, .6 + v * .4, int(60 + 195 * round(v * 4) / 4)))
    return i

def tiro(g, dx, dy):
    i = Img(32, 32)
    if not dx and not dy: dx = 1
    m = math.hypot(dx, dy)
    for k in range(-9, 8):
        l = 3.4 * (k + 10) / 17
        for y in range(32):
            for x in range(32):
                if math.hypot(x - 15.5 - dx / m * k, y - 15.5 - dy / m * k) < l: i.put(x, y, cor(g['h'] + (7 - k) * .008, .3 + (7 - k) * .05, 1, 255 if k > 0 else 130 + k * 10))
    return i

# ------------------------------------------------ grava
sprites, ident = [], {}
def fatiar(img, cw, ch):                                              # celula -> ids, de baixo para cima e da direita para a esquerda
    ids = []
    for hh in range(ch):
        for ww in range(cw):
            X, Y = (cw - 1 - ww) * T, (ch - 1 - hh) * T; px = [img.p.get((X + x, Y + y)) for y in range(T) for x in range(T)]
            if not any(px): ids.append(0); continue
            b, k = bytearray(), 0
            while k < T * T:
                t0 = k
                while k < T * T and not px[k]: k += 1
                c0 = k
                while k < T * T and px[k]: k += 1
                if c0 == k: break
                b += struct.pack('<HH', c0 - t0, k - c0)
                for c in px[c0:k]: b += bytes(c[:3] if A.rgb else c)
            b = bytes(b)
            if b not in ident: sprites.append(b); ident[b] = len(sprites)
            ids.append(ident[b])
    return ids
N = {10: {0: 0, 12: 12, 13: 13, 17: 17, 22: 22, 5: 5}, 8: {0: 0, 12: 12, 13: 13, 17: 16, 22: 21, 5: 5}, 7: {0: 0, 12: 13, 13: 14, 17: 17, 22: 22, 5: 5}}[10 if A.versao >= 1010 else 8 if A.versao >= 860 else 7]
def thing(quadros, cw, ch, L, px, py, pz, ms, flags=b'', outfit=False):   # quadros = lista de listas de celulas
    b = flags + b'\xff'; grupos = [quadros[:1], quadros] if outfit and A.grupos else [quadros]
    if outfit and A.grupos: b += bytes([len(grupos)])
    for gi, qs in enumerate(grupos):
        if outfit and A.grupos: b += bytes([gi])
        b += bytes([cw, ch]) + (bytes([max(cw, ch) * T]) if cw * ch > 1 else b'') + bytes([L, px, py, pz, len(qs)])
        if len(qs) > 1 and A.versao >= 1050: b += struct.pack('<BiB', 0, 0, 0) + struct.pack('<II', ms, ms) * len(qs)
        for q in qs:
            for c in q: b += b''.join(struct.pack('<H' if A.ids16 else '<I', s) for s in fatiar(c, cw, ch))
    return b
cel = lambda n: max(1, -(-n // T))
nomes = {'outfits': {}, 'items': {}, 'effects': {}, 'missiles': {}}
silabas = 'ba bo lu mi ka zu ne pi tor gro fli mo xi ru da ve no'.split(); usados = set()
def batizar():
    while True:
        s = ''.join(random.choice(silabas) for _ in range(random.choice((2, 3))))
        if s not in usados: usados.add(s); return s
corpo = b''; NI, NO, NE, NM = 160, 64, 36, 12
for k in range(NI):
    t = 4 if k < 10 else random.choice((0, 1, 2, 3)); g = {'tipo': t, 'h': random.random(), 'v': k}; q = {0: 4, 1: 4}.get(t, 1)
    fl = bytes([N[0]]) + struct.pack('<H', 100 + k) if t == 4 else (bytes([N[12], N[13]]) if t == 3 else bytes([N[17]]) + (bytes([N[22]]) + struct.pack('<HH', 3, 30 + k) if t == 0 else b''))
    corpo += thing([[item(g, x)] for x in range(q)], 1, 1, 1, 1, 1, 1, 220, fl); nomes['items'][100 + k] = ['cristal', 'poção', 'espada', 'baú', 'piso'][t] + ' ' + batizar()
for k in range(NO):
    n = 32 if k % 3 else 64
    g = {'h': (k * .618) % 1, 's': random.uniform(.45, .8), 'rx': random.uniform(8, 11.5), 'ry': random.uniform(7.5, 9.5), 'orelha': random.randint(3, 8), 'larg': random.choice((.6, .9, 1.4)), 'dh': random.choice((0, .08, .5)), 'rabo': random.random() < .6, 'pintas': random.choice((0, 0, 3, 5)), 'boca': random.random() < .7}
    corpo += thing([[bicho(g, n, d, q) for d in range(4)] for q in range(4)], cel(n), cel(n), 1, 4, 1, 1, 160, b'', True); nomes['outfits'][1 + k] = batizar()
for k in range(NE):
    n = (32, 64, 96)[k % 3]; g = {'tipo': k % 4 % 3, 'h': random.random(), 'p': random.randint(3, 8)}; corpo += thing([[efeito(g, n, q, 10)] for q in range(10)], cel(n), cel(n), 1, 1, 1, 1, 80)
for k in range(NM):
    g = {'h': random.random()}; corpo += thing([[tiro(g, x - 1, y - 1) for y in range(3) for x in range(3)]], 1, 1, 1, 3, 3, 1, 0)
os.makedirs(A.pasta, exist_ok=True)
sig = 0x4E523054
open(os.path.join(A.pasta, 'Tibia.dat'), 'wb').write(struct.pack('<IHHHH', sig, 99 + NI, NO, NE, NM) + corpo)
cab = struct.pack('<IH' if A.ids16 else '<II', sig, len(sprites)); off, o = [], len(cab) + 4 * len(sprites)
for b in sprites: off.append(o); o += 5 + len(b)
with open(os.path.join(A.pasta, 'Tibia.spr'), 'wb') as f:
    f.write(cab + struct.pack('<%dI' % len(off), *off))
    for b in sprites: f.write(b'\xff\x00\xff' + struct.pack('<H', len(b)) + b)
with open(os.path.join(A.pasta, 'nomes.txt'), 'w', encoding='utf-8') as f:
    f.write('# Nomes do Hub Visualizer (feito por Nort0n)\n# Formato: id = nome\n')
    for c in nomes: f.write('\n[%s]\n' % c + ''.join('%d = %s\n' % x for x in nomes[c].items()))
print(len(sprites), 'sprites em', os.path.abspath(A.pasta))
