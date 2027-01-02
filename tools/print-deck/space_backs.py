# The Sci-fi deck's card backs (Ruston's picks, Jan 2 2027): the black hole for Players, the motherboard for Activity cards.
# Same gold frame and PLAYER / ACTIVITY labels as build.back(). Used by space.py.
import math, random
import build as B
G = '#f2c14e'; CX, CY = 411, 561
COL = {'PLAYER': ('#5a38bd', '#150b3b', '#8f6df0'), 'ACTIVITY': ('#1f8a8c', '#06292e', '#4fd0cf')}
def frame(): return f'<rect x="78" y="78" width="666" height="966" rx="30" fill="none" stroke="{G}" stroke-width="7"/><rect x="94" y="94" width="634" height="934" rx="22" fill="none" stroke="{G}" stroke-width="2.5"/>'
def pills(label, c2):
    tx = lambda y, r: f'<g transform="translate(411 {y}) rotate({r})"><rect x="-150" y="-34" width="300" height="68" rx="34" fill="{c2}" stroke="{G}" stroke-width="4"/><text text-anchor="middle" y="12" font-family="Cinzel" font-weight="900" font-size="36" fill="{G}" letter-spacing="3">{label}</text></g>'
    return tx(210, 0) + tx(912, 180)
def em(s=1, fill=G): return f'<path transform="scale({s}) translate(-122 102) scale(.13 -.13)" d="{B.M}" fill="{fill}"/>'
def stars(seed, n, hole=0):
    rnd = random.Random(seed); o = ''
    for _ in range(n):
        x, y = rnd.uniform(0, 822), rnd.uniform(0, 561); r = rnd.choice([1, 1.2, 1.6, 2.2, 3]); op = rnd.uniform(.35, .95)
        if math.hypot(x - CX, y - CY) < hole: continue
        c = rnd.choice(['#fff', '#fff', G])
        for X, Y in ((x, y), (822 - x, 1122 - y)): o += f'<circle cx="{X:.1f}" cy="{Y:.1f}" r="{r}" fill="{c}" opacity="{op:.2f}"/>'
    return o
def wrap(kind, body, grad=True, defs=''):
    c1, c2, c3 = COL[kind]
    return f'<svg width="822" height="1122" viewBox="0 0 822 1122" style="display:block"><defs><radialGradient id="g"><stop offset="0" stop-color="{c1}"/><stop offset="1" stop-color="{c2}"/></radialGradient>{defs}</defs><rect width="822" height="1122" fill="{"url(#g)" if grad else c2}"/>{body}{frame()}{pills(kind, c2)}</svg>'
def circuit(kind):
    c1, c2, c3 = COL[kind]; o = ''; tr = ''; pads = ''
    dots = ''.join(f'<circle cx="{x}" cy="{y}" r="2" fill="{c3}" opacity=".35"/>' for x in range(111, 720, 30) for y in range(111, 1020, 30))
    def path(pts, end=True):
        nonlocal tr, pads
        for sx, sy in ((1, 1), (-1, -1)):
            P = [(CX + sx * x, CY + sy * y) for x, y in pts]
            tr += '<polyline points="' + ' '.join(f'{x:.0f},{y:.0f}' for x, y in P) + '"/>'
            if end: pads += f'<circle cx="{P[-1][0]:.0f}" cy="{P[-1][1]:.0f}" r="9" fill="{c2}" stroke="{G}" stroke-width="4"/>'
    for i in range(-4, 5):   # top (and bottom by the flip)
        x0 = i * 28; y1 = -(150 + (4 - abs(i)) * 16); dx = i * 40; y2 = y1 - abs(dx); ye = {0: -285, 1: -275, 2: -268, 3: -430, 4: -395}[abs(i)]
        path([(x0, -125), (x0, y1), (x0 + dx, y2), (x0 + dx, min(ye, y2))])
    for i in range(-4, 5):   # right (and left)
        y0 = i * 28; x1 = 150 + (4 - abs(i)) * 12; dy = i * 26; x2 = x1 + abs(dy); xe = 285 - (abs(i) % 2) * 28
        path([(125, y0), (x1, y0), (x2, y0 + dy), (max(xe, x2), y0 + dy)])
    for pts in ([(150, -440), (285, -440)], [(-285, -440), (-285, -330)]):
        path(pts); path(pts[:1])
    chip = f'<g transform="translate({CX} {CY})"><rect x="-128" y="-128" width="256" height="256" rx="18" fill="{c2}" stroke="{G}" stroke-width="7"/><rect x="-110" y="-110" width="220" height="220" rx="10" fill="none" stroke="{G}" stroke-width="2.5"/><circle cx="-92" cy="-92" r="6" fill="{G}"/>{em(.5)}</g>'
    o = dots + f'<g fill="none" stroke="{G}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">{tr}</g>' + pads + chip
    return wrap(kind, o)
def hole(kind):
    c1, c2, c3 = COL[kind]
    def disk():
        o = ''
        for k in range(22):
            rx = 178 + k * 7; t = k / 21; col = ['#fff7d6', G, '#ff9d3c', c3][min(3, int(t * 4))]
            o += f'<ellipse rx="{rx:.0f}" ry="{rx * .27:.0f}" fill="none" stroke="{col}" stroke-width="{7 - t * 4:.1f}" opacity="{.95 - t * .6:.2f}"/>'
        return o
    halo = ''.join(f'<circle r="{r}" fill="none" stroke="{c}" stroke-width="{w}" opacity="{op}"/>' for r, c, w, op in [(128, '#fff7d6', 6, .95), (140, G, 5, .8), (153, '#ff9d3c', 4, .55), (166, '#ff9d3c', 3, .3)])
    o = stars(11, 130, 0) + f'<g transform="translate({CX} {CY})"><circle r="330" fill="url(#gl)"/><g transform="rotate(-18)">{disk()}</g>{halo}<circle r="124" fill="#05030d"/>{em(.5)}<g transform="rotate(-18)"><g clip-path="url(#fr)">{disk()}</g></g></g>'
    return wrap(kind, o, defs=f'<radialGradient id="gl"><stop offset=".3" stop-color="{c3}" stop-opacity=".45"/><stop offset="1" stop-color="{c3}" stop-opacity="0"/></radialGradient><clipPath id="fr"><rect x="-500" y="0" width="1000" height="200"/></clipPath>')
BACK = {'PLAYER': hole, 'ACTIVITY': circuit}
