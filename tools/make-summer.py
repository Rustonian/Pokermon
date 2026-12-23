#!/usr/bin/env python3
"""The summer deck's icons (Dec 23): the Sci-fi Players in their summer clothes, and the four Players that only come out in June.

    python3 tools/make-summer.py
    then  python3 tools/alt-icons.py, tools/emoji-png.py <the changed codes>, tools/icon-pack.py

Each is one of the game's own icons with something from Fluent Emoji (Microsoft, MIT license) put on it. The pieces are in
emoji/summer/. A layer is (file, x, y, scale, degrees, recolor): recolor uses the rules of tools/alt-icons.py.
"""
import importlib.util, os, re
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', 'emoji')
spec = importlib.util.spec_from_file_location('alt', os.path.join(HERE, 'alt-icons.py')); alt = importlib.util.module_from_spec(spec); spec.loader.exec_module(alt)
LAYERS = {
    'su-emperor': [('1f934-dark', 0, 3.2, .9, 0), ('summer/sunglasses', 7.4, 7.6, .44, 0), ('summer/tropical-drink', 19.8, 16.8, .46, 8)],
    'su-dark-lord': [('1f608', 0, 1.5, .95, 0, [('all', 4, 1.6, 2.1)]), ('summer/sunglasses', 6.4, 5.8, .55, 0)],
    'su-kill-bot': [('1f480-bot', 1.4, 0, .9, 0), ('summer/ring-buoy', 4.4, 17.2, .72, 0)],
    'su-kaiju': [('1f996-kaiju', 1.5, -1, .9, 0), ('summer/water-wave', -1, 14.5, .58, 0), ('summer/water-wave', 14.5, 15, .55, 0)],
    'su-sand-worm': [('1f41b', 0, 4, .88, 0, [((70, 220), 32, 1, 1)]), ('summer/womans-hat', -1.6, -2.6, .56, -8)],
    'su-mothership': [('1f6f8', 0, 3.6, .9, 0), ('summer/umbrella-on-ground', 9.4, -2.4, .44, 0), ('summer/palm-tree', 20, 1, .36, 14)],
    'su-tourists': [('1f47d', -1, 1.6, .92, 0), ('summer/womans-hat', 3.8, -3.8, .64, -6), ('summer/camera', 17.4, 17.4, .47, 8)],
    'su-bartender': [('summer/tropical-drink', 0, 0, 1, 0)],
    'su-pirates': [('summer/speedboat', 0, 8.5, .78, 0), ('1f3f4-200d-2620', 7.4, -.6, .62, 0)],
    'su-sidekick': [('1f9a7', 1, 0, .95, 0, [((0, 45), 20, .55, 1.45)]), ('summer/sunglasses', 9.2, 1.6, .42, 0), ('summer/razor', -1.5, 15.5, .52, -12)],
    # June only
    'su-sun': [('summer/sun-with-face', 0, 0, 1, 0)],
    'su-truck': [('summer/delivery-truck', -1.5, 7.5, .8, 0, [((0, 60), 330, .8, 1.15), ((180, 260), 330, .8, 1.15)]), ('summer/ice-cream', 6.5, -2.4, .6, 10)],
    'su-mosquito': [('summer/mosquito', 7, -1.5, .75, 0), ('summer/mosquito', -2, 5, .62, -12), ('summer/mosquito', 11.5, 14.5, .56, 10)],
    'su-lifeguard': [('summer/robot', 3.2, -1, .82, 0), ('summer/ring-buoy', 12.8, 14.2, .6, 14)],
}
def body(f, pre, rules):
    s = open(os.path.join(ROOT, f + '.svg'), encoding='utf8').read()
    if rules: s = alt.recolor(s, rules)
    vb = [float(v) for v in re.search(r'viewBox="([^"]+)"', s).group(1).split()]
    s = re.search(r'<svg[^>]*>(.*)</svg>', s, re.S).group(1)
    s = re.sub(r'\bid="', 'id="' + pre, s); s = re.sub(r'url\(#', 'url(#' + pre, s); s = re.sub(r'href="#', 'href="#' + pre, s)
    return s, vb
for code, layers in LAYERS.items():
    out = ''
    for n, L in enumerate(layers):
        f, x, y, k, turn = L[:5]; s, vb = body(f, 'abcdef'[n] + '_', L[5] if len(L) > 5 else None); z = 32 / max(vb[2], vb[3])
        out += f'<g transform="translate({x} {y}) rotate({turn} {16 * k:g} {16 * k:g}) scale({k * z:g}) translate({-vb[0]:g} {-vb[1]:g})">{s}</g>'
    open(os.path.join(ROOT, code + '.svg'), 'w', encoding='utf8').write('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="32" height="32" viewBox="0 0 32 32" fill="none">' + out + '</svg>')
print(' '.join(LAYERS))
