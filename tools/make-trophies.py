#!/usr/bin/env python3
"""Arcade high score trophies: the game's own zombie and beer mug icons, cast in gold, silver and bronze
and stood on a small plinth, so a trophy mug never looks like a draught in someone's hand.

    python3 tools/make-trophies.py

Reads emoji/1f9df.svg (zombie), emoji/1f37a.svg (beer) and emoji/1f402.svg (the Minotaur's head with its nose
ring, Magic Labyrinth, Dec 20) and writes emoji/trophy-{zombie,beer,minotaur}-{gold,silver,bronze}.svg.
Every color in the icon is swapped for the metal's shade of the same brightness. Run it again after
changing either icon. The Christmas tree trophies (trophy-xmas-*) are not made here.
"""
import os, re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'emoji')
SOURCES = {'zombie': '1f9df', 'beer': '1f37a', 'minotaur': '1f402'}
# dark, middle, light: the same metals as the Christmas tree trophies
METALS = {
    'gold': ('#5a3606', '#dda320', '#fff6a8'),
    'silver': ('#434a58', '#adb7c5', '#f6f8fb'),
    'bronze': ('#45210c', '#bb7039', '#f6caa0'),
}
HEX = re.compile(r'#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b')


def rgb(h):
    h = h.lstrip('#')
    if len(h) in (3, 4):
        h = ''.join(c * 2 for c in h)
    return [int(h[i:i + 2], 16) for i in (0, 2, 4)], h[6:8]


def lum(c):
    return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255


def cast(svg, metal):
    dark, mid, light = [rgb(x)[0] for x in METALS[metal]]
    ls = [lum(rgb(m.group(0))[0]) for m in HEX.finditer(svg)]
    lo, hi = min(ls), max(ls)

    def swap(m):
        c, alpha = rgb(m.group(0))
        t = (lum(c) - lo) / ((hi - lo) or 1)
        a, b, u = (dark, mid, t * 2) if t < 0.5 else (mid, light, t * 2 - 1)
        return '#' + ''.join('%02x' % round(a[i] + (b[i] - a[i]) * u) for i in range(3)) + alpha
    return HEX.sub(swap, svg)


def build(kind, metal):
    svg = open(os.path.join(ROOT, SOURCES[kind] + '.svg'), encoding='utf8').read()
    inner = re.search(r'<svg[^>]*>(.*)</svg>\s*$', svg, re.S).group(1)
    # most icons are drawn on a 32 x 32 grid; the Minotaur's head is cut down to its own viewBox, so it is fitted
    # into the same box the others fill (23 units square, from 4.6, -0.4)
    vb = [float(v) for v in re.search(r'viewBox="([^"]+)"', svg).group(1).split()]
    k = 23 / max(vb[2], vb[3])
    place = 'translate(%.3f %.3f) scale(%.4f)' % (4.6 - vb[0] * k, -0.4 - vb[1] * k, k)
    if vb == [0, 0, 32, 32]: place = 'translate(4.6 -.4) scale(.72)'  # the zombie and beer, exactly as before
    pre = 't' + kind[0] + metal[0]                     # ids of their own, in case two trophies ever share a page inline
    inner = re.sub(r'id="', 'id="' + pre, inner)
    inner = re.sub(r'url\(#', 'url(#' + pre, inner)
    inner = cast(inner, metal)
    d, m, l = METALS[metal]
    plinth = (
        '<path fill="#2a1709" d="M7 31.4h18l-1.3-5.6H8.3z"/>'
        '<path fill="#4a2c16" d="M8.3 25.8h15.4l-.5-2.2H8.8z"/>'
        f'<rect x="11.5" y="27.2" width="9" height="2.6" rx=".6" fill="{m}"/>'
        f'<rect x="11.5" y="27.2" width="9" height=".8" rx=".4" fill="{l}"/>'
        f'<path fill="{d}" d="M9.6 23.6h12.8v-1.1H9.6z"/>')
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
            f'<g transform="{place}">{inner}</g>{plinth}</svg>')


for kind in SOURCES:
    for metal in METALS:
        out = os.path.join(ROOT, 'trophy-%s-%s.svg' % (kind, metal))
        open(out, 'w', encoding='utf8').write(build(kind, metal))
        print('wrote', os.path.relpath(out))
