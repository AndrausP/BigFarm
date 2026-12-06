"""Gera js/cattle-template.js a partir de uma arte de referência de bovino.

Uso:
  pip install proper-pixel-art pillow numpy
  ppa dev/ref-nelore.png -o tools/out/nelore_native.png      # grade de pixel real (190x119)
  python tools/build_template.py tools/out/nelore_native.png  # → js/cattle-template.js

O molde guarda a cor de cada pixel e um rótulo (região anatômica), para o jogo repintar pela genética
(Bovine.render em js/bovine.js) mantendo exatamente o desenho, as sombras e os clusters da referência.
As caixas abaixo valem para o molde Nelore (coordenadas na grade nativa).
"""
import sys, json, base64
import numpy as np
from PIL import Image

LABELS = ['none', 'coat', 'outline', 'horn', 'muzzle', 'hoof', 'switch', 'eye', 'earIn', 'skin', 'eyeHi']
L = {n: i for i, n in enumerate(LABELS)}

# regiões (x0, y0, x1, y1) inclusivas na grade nativa do molde Nelore
BOX = {
    'head': (126, 14, 168, 52), 'nearEar': (128, 27, 140, 37), 'farEar': (156, 27, 168, 38),
    'eye': (143, 29, 151, 36), 'muzzle': (152, 38, 166, 51),
    'hornNear': (133, 14, 145, 26), 'hornFar': (149, 14, 157, 24),
    'switch': (28, 62, 44, 90), 'hooves': (40, 94, 126, 104),
    'farHind': (54, 70, 69, 101), 'farFore': (99, 68, 113, 101),
    'nearHind': (44, 66, 60, 103), 'nearFore': (108, 66, 124, 103),
    'hump': (98, 18, 126, 36), 'dewlap': (118, 40, 150, 82), 'sheath': (60, 68, 70, 76),
    'tail': (31, 30, 46, 66),
}


def inb(name, x, y):
    x0, y0, x1, y1 = BOX[name]
    return x0 <= x <= x1 and y0 <= y <= y1


def main(src, out='js/cattle-template.js'):
    im = np.asarray(Image.open(src).convert('RGB')).astype(int)
    H, W, _ = im.shape
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    green = (g > r + 14) & (g > b + 14)
    # fundo = verde ligado à borda (grama e sombra incluídas)
    bg = np.zeros((H, W), bool)
    stack = [(x, y) for x in range(W) for y in (0, H - 1)] + [(x, y) for y in range(H) for x in (0, W - 1)]
    while stack:
        x, y = stack.pop()
        if x < 0 or y < 0 or x >= W or y >= H or bg[y, x] or not green[y, x]:
            continue
        bg[y, x] = True
        stack += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    bg |= green  # tufos de grama isolados
    lab = np.zeros((H, W), np.uint8)
    def edge(x, y):  # vizinho (8) é fundo → borda da silhueta
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                xx, yy = x + dx, y + dy
                if xx < 0 or yy < 0 or xx >= W or yy >= H or bg[yy, xx]:
                    return True
        return False
    for y in range(H):
        for x in range(W):
            if bg[y, x]:
                continue
            l = lum[y, x]
            sat = max(r[y, x], g[y, x], b[y, x]) - min(r[y, x], g[y, x], b[y, x])
            red = r[y, x] - g[y, x]
            dark = sat < 45 and l < 140
            if inb('eye', x, y) and l > 238:
                lab[y, x] = L['eyeHi']
            elif inb('eye', x, y) and l < 95:
                lab[y, x] = L['eye']
            elif l < 48 and edge(x, y):
                lab[y, x] = L['outline']
            elif (inb('nearEar', x, y) or inb('farEar', x, y)) and red > 28:
                lab[y, x] = L['earIn']
            elif dark and (inb('hornNear', x, y) or inb('hornFar', x, y)):
                lab[y, x] = L['horn']
            elif dark and inb('muzzle', x, y):
                lab[y, x] = L['muzzle']
            elif dark and inb('hooves', x, y) and l < 125:
                lab[y, x] = L['hoof']
            elif dark and inb('switch', x, y):
                lab[y, x] = L['switch']
            elif inb('sheath', x, y) and red > 25 and l < 150:
                lab[y, x] = L['skin']
            elif l < 48:
                lab[y, x] = L['outline']  # linhas internas (entre pernas, dobras)
            else:
                lab[y, x] = L['coat']
    # alfa: fundo transparente
    rgba = np.zeros((H, W, 4), np.uint8)
    rgba[..., :3] = im
    rgba[..., 3] = np.where(lab > 0, 255, 0)
    data = {
        'w': W, 'h': H, 'labels': LABELS, 'box': BOX,
        'rgba': base64.b64encode(rgba.tobytes()).decode(),
        'lab': base64.b64encode(lab.tobytes()).decode(),
    }
    with open(out, 'w', encoding='utf-8') as f:
        f.write('// gerado por tools/build_template.py — molde de bovino (pixels + rótulos). Não editar à mão.\n')
        f.write('window.CATTLE_TEMPLATE = ' + json.dumps(data) + ';\n')
    # prévia dos rótulos
    pal = {0: (0, 0, 0, 0), 1: (230, 220, 200, 255), 2: (0, 0, 0, 255), 3: (255, 150, 0, 255), 4: (255, 0, 255, 255), 5: (0, 120, 255, 255),
           6: (0, 200, 120, 255), 7: (255, 0, 0, 255), 8: (255, 120, 120, 255), 9: (150, 60, 20, 255), 10: (255, 255, 0, 255)}
    prev = np.zeros((H, W, 4), np.uint8)
    for k, c in pal.items():
        prev[lab == k] = c
    Image.fromarray(prev, 'RGBA').resize((W * 6, H * 6), Image.NEAREST).save('tools/out/labels_x6.png')
    print('ok', W, H, {n: int((lab == i).sum()) for i, n in enumerate(LABELS)})


if __name__ == '__main__':
    main(*sys.argv[1:])
