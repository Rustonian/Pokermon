#!/usr/bin/env python3
"""The summer deck's icons (Dec 23): the Sci-fi Players in their summer clothes, and the four Players that only come out in June.

    python3 tools/make-summer.py
    then  python3 tools/alt-icons.py, tools/emoji-png.py <the changed codes>, tools/icon-pack.py

Each is one of the game's own icons with something from Fluent Emoji (Microsoft, MIT license) put on it. The pieces are in
emoji/summer/. A layer is (file, x, y, scale, degrees, recolor, mirrored), or a drawing: recolor uses the rules of tools/alt-icons.py.
"""
import importlib.util, os, re
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', 'emoji')
spec = importlib.util.spec_from_file_location('alt', os.path.join(HERE, 'alt-icons.py')); alt = importlib.util.module_from_spec(spec); spec.loader.exec_module(alt)
# Things drawn here, on the same 32 x 32 grid
def towel(a, b): return (f'<path d="M4 24.5h21l5.5 6H-1.5z" transform="translate(1 .6)" fill="{a}"/>' + ''.join(f'<path d="M{x} 25.1h3l{(x - 14) * .32 + .5:.2f} 6h-4.2z" fill="{b}"/>' for x in (7, 13.6, 20.2)))
def shades(x, y, k, turn=0): return ('summer/sunglasses', x, y, k, turn)
ZINC = '<path d="M14 21.3q2-1.6 4 0" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>'
BOARD = """<defs><linearGradient id="b" x1="0" x2="1"><stop stop-color="#ffd23f"/><stop offset=".5" stop-color="#ff7a3c"/><stop offset="1" stop-color="#f0367c"/></linearGradient></defs>
<g transform="rotate(-9 16 27)"><ellipse cx="16" cy="28" rx="15.2" ry="2.7" fill="#7a1c43"/><ellipse cx="16" cy="27.2" rx="15.2" ry="2.6" fill="url(#b)"/><path d="M2 27.2h28" stroke="#fff" stroke-width=".8" stroke-opacity=".85"/></g>"""
FLAG = """<defs><linearGradient id="f" x1="0" x2="1"><stop stop-color="#15121d"/><stop offset=".35" stop-color="#3a3348"/><stop offset=".6" stop-color="#1b1724"/><stop offset="1" stop-color="#383045"/></linearGradient></defs>
<rect x="1.2" y="1" width="1.9" height="30.4" rx=".9" fill="#a8703c"/><circle cx="2.15" cy="1.6" r="1.6" fill="#f2c14e"/><path d="M3 3.4C9 .6 13 6 19 4.200S27 2 31 3.400V24.600C27 23 24 23.600 19 25.200S9 22 3 24.600z" fill="url(#f)"/>"""
def pop(turn, a, b): return f'<g transform="translate(17 17.600) rotate({turn}) scale(1.12)"><rect x="-1" y="3" width="2" height="9.500" rx="1" fill="#e2b77c"/><path d="M-3-8.500a3 3 0 0 1 6 0V4h-6z" fill="{a}"/><path d="M-3-3h6V.6h-6z" fill="{b}"/><path d="M-1.700-8.500v10" stroke="#fff" stroke-opacity=".45" stroke-width=".8" stroke-linecap="round"/></g>'
CONE = """<path d="M8 15.500h16L16 32z" fill="#e39a45"/><path d="M8 15.500h16l-1.300 2.700H9.300z" fill="#c97b2b"/><path d="M11 18.500l7.300 9M15.300 18.500l4.600 5.700M21 18.500l-7.300 9M16.700 18.500l-4.600 5.700" stroke="#b86a1f" stroke-width=".7" fill="none"/>"""
LADDER = """<g fill="none" stroke-linecap="round"><path d="M19 20V7.500a3 3 0 0 1 6 0M25.500 21V9a3 3 0 0 1 5 -1" stroke="#8794a6" stroke-width="2"/><path d="M19 20V7.500a3 3 0 0 1 6 0M25.500 21V9a3 3 0 0 1 5 -1" stroke="#eef3f8" stroke-width=".8"/><path d="M19 13h6.500M19 17h6.500" stroke="#c3cdd9" stroke-width="1.700"/></g>"""
POOL = '<ellipse cx="16" cy="22" rx="16" ry="9.300" fill="#e9dcc3"/><ellipse cx="16" cy="21.300" rx="16" ry="9" fill="#fff6e2"/>'
FLOAT = """<path d="M3 23.500c0-4 26-4 26 0c0 7-26 7-26 0z" fill="#ff6fae"/><path d="M6 22.800c3 2.400 17 2.400 20 0" fill="none" stroke="#c93b7d" stroke-width="1"/><path d="M5 25.500c2 2 6 2.800 9 2.900" fill="none" stroke="#ffc2de" stroke-width="1.100" stroke-linecap="round"/>
<path d="M25.500 24c3.500-3 4-6 2.400-8.500c-2.200-3.500 1.300-6 2.800-3" fill="none" stroke="#ff6fae" stroke-width="2.700" stroke-linecap="round"/><path d="M30.200 11.500l1.800 2.600l-2.500-.3z" fill="#2a2433"/><circle cx="29.300" cy="11.800" r=".5" fill="#2a2433"/>"""
def burst(x, y, r, c): return f'<g transform="translate({x} {y})" stroke="{c}" stroke-width="1.100" stroke-linecap="round">' + ''.join(f'<path d="M0 {-r * .4:.2f}V{-r}" transform="rotate({a})"/>' for a in range(0, 360, 45)) + '</g>'
HELMET = """<defs><radialGradient id="h" cx=".35" cy=".28" r=".8"><stop stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#bfe9ff" stop-opacity=".18"/><stop offset="1" stop-color="#5fc3f5" stop-opacity=".5"/></radialGradient></defs>
<circle cx="11.500" cy="12" r="11" fill="url(#h)" stroke="#e8f7ff" stroke-width="1"/><path d="M4.500 8.500a8 8 0 0 1 5-4.500" stroke="#fff" stroke-width="1.700" stroke-linecap="round" fill="none"/><path d="M12.500 23.500a11.500 11.500 0 0 0 10.300-10" stroke="#ff8a3d" stroke-width="2.600" stroke-linecap="round" fill="none"/>"""
FRIES = '<g transform="translate(4.600 -5.300) rotate(-24 5 13)"><rect x="-1" y="12" width="6.500" height="1.900" rx=".5" fill="#ffd65a"/><rect x="-1" y="12" width="6.500" height=".7" rx=".3" fill="#fff0a8"/></g>'
GRILL = """<defs><radialGradient id="g" cx=".35" cy=".2" r=".9"><stop stop-color="#ff6b57"/><stop offset=".6" stop-color="#d32222"/><stop offset="1" stop-color="#7d0f18"/></radialGradient><linearGradient id="m" x1="0" x2="1"><stop stop-color="#dfe5ec"/><stop offset="1" stop-color="#8c96a5"/></linearGradient></defs>
<path d="M9.500 23L6 31M22.500 23L26 31M16 24v6" stroke="url(#m)" stroke-width="1.900" stroke-linecap="round"/><circle cx="6.500" cy="30" r="1.900" fill="#2b2b35"/><circle cx="25.500" cy="30" r="1.900" fill="#2b2b35"/>
<path d="M3.500 17h25c0 5-5.500 8.600-12.500 8.600S3.500 22 3.500 17z" fill="url(#g)"/><rect x="2.300" y="15.300" width="27.400" height="2.200" rx="1.100" fill="url(#m)"/>
<circle cx="11.500" cy="20.300" r="1.900" fill="#2a0a10"/><circle cx="20.500" cy="20.300" r="1.900" fill="#2a0a10"/><circle cx="11.500" cy="20.300" r="1.100" fill="#ffe14d"/><circle cx="20.500" cy="20.300" r="1.100" fill="#ffe14d"/><path d="M12 23.300q4 1.500 8 0" stroke="#2a0a10" stroke-width="1.100" stroke-linecap="round" fill="none"/>"""
SHIRT = """<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#19b5c9"/><stop offset="1" stop-color="#0b7fa3"/></linearGradient></defs><path d="M2.500 32c.5-6 4.500-9.500 13.500-9.500S29 26 29.500 32z" fill="url(#s)"/><path d="M12.500 22.500L16 27.500l3.500-5z" fill="#ffc56b"/><path d="M12 22l4 5.800L11.500 30l-2.300-6.500zM20 22l-4 5.800L20.500 30l2.300-6.500z" fill="#7fe3ee"/>"""
DROPS = ''.join(f'<path d="M0-2.200C1.500-.3 2 .5 2 1.400a2 2 0 0 1-4 0C-2 .5-1.500-.3 0-2.200z" fill="{c}" transform="translate({x} {y}) scale({k})"/>' for x, y, k, c in ((3, 5, 1.200, '#5fd0ff'), (6.800, 2.600, .8, '#a6e8ff'), (29, 5, 1.200, '#5fd0ff'), (25.200, 2.600, .8, '#a6e8ff')))
BUCKET = """<defs><linearGradient id="u" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff3cf"/><stop offset="1" stop-color="#dcb978"/></linearGradient></defs><path d="M9 8.500C9.500 3 11.500 1 16 1s6.500 2 7 7.500z" fill="url(#u)"/><path d="M8.700 6.600h14.600l.3 2.400H8.400z" fill="#e8543f"/><path d="M4 11.500c1.500-3 5-3.700 12-3.700s10.500.7 12 3.700c-3-.8-7-1.200-12-1.200s-9 .4-12 1.200z" fill="url(#u)"/>"""
CAPRED = [((190, 270), 355, 1, 1)]
LAYERS = {
    'su-emperor': [('1f934-dark', 0, 3.2, .9, 0), shades(7.4, 7.6, .44), ('summer/tropical-drink', 19.8, 16.8, .46, 8)],
    'su-dark-lord': [('1f608', 0, 0, 1, 0, [('all', 4, 1.6, 2.1)]), shades(.9, 2.3, .94), ZINC],
    'su-kill-bot': [('1f480-bot', 0, 1, .95, 0), ('summer/diving-mask', -.4, 1.6, 1.02, 0), '<g fill="#ff2d2d"><circle cx="9" cy="11.300" r="1.500"/><circle cx="16" cy="11.300" r="1.500"/></g>'],
    'su-kaiju': [('summer/water-wave', -.2, 1.500, .98, 0), BOARD, ('1f996-kaiju', 4.5, .2, .8, 0)],
    'su-sand-worm': [towel('#ff5a5f', '#fff3d6'), ('summer/umbrella-on-ground', 11.5, -1.5, .64, 8), ('1f41b', 0, 5.6, .8, 0, [((70, 220), 32, 1, 1)]), ('summer/womans-hat', -1.4, -.6, .5, -8)],
    'su-mothership': [('1f6f8', 0, 3.6, .9, 0), ('summer/umbrella-on-ground', 9.4, -2.4, .44, 0), ('summer/palm-tree', 20, 1, .36, 14)],
    'su-tourists': [('1f47d', -1, 1.8, .92, 0), ('summer/billed-cap', .5, -4.6, .78, -4, CAPRED), ('summer/camera', 17.4, 17.4, .47, 8)],
    'su-bartender': [('summer/tropical-drink', 0, 0, 1, 0)],
    'su-pirates': [FLAG, pop(58, '#ff4f79', '#ffd23f'), pop(-58, '#33c3f0', '#fff3d6'), ('1f480', 8.9, 2.6, .5, 0), shades(10.1, 4.9, .43)],
    'su-sidekick': [('1f9a7', 1, 0, .95, 0, [((0, 45), 20, .55, 1.45)]), shades(9.2, 1.6, .42), ('summer/razor', -1.5, 15.5, .52, -12)],
    'su-cowboy': [('1f920', 0, 0, 1, 0), shades(5.2, 3.9, .68), ('summer/hibiscus', 19.5, -1.2, .4, 10)],
    'su-brain': [CONE, ('1f9e0', 3.2, -1.5, .8, 0)],
    'su-black-hole': [POOL, ('1f573', 1.4, 6.4, .91, 0), LADDER, ('summer/ring-buoy', 1, 16.5, .46, -12)],
    'su-fungus': [towel('#ffd23f', '#ff7a3c'), ('1f344-blue', 1.6, -.6, .9, 0), shades(8.2, 13.2, .48)],
    'su-droid': [('1f916-gold', -1, 2.5, .9, 0), ('summer/billed-cap', 1.5, -4.4, .72, -4, [((190, 270), 130, .8, .9)]), ('summer/hot-dog', 16.5, 17, .5, 0)],
    'su-lab-rat': [('1f400-lab', 3.500, -1, .9, 0), ('summer/french-fries', -1, 14.5, .54, -8)],
    'su-chosen-one': [('summer/water-pistol', -1.500, 5, .68, 38), ('summer/water-pistol', 11.700, 5, .68, -38, [((60, 150), 200, 1, 1), ((325, 20), 42, 1, 1.05)], True), DROPS],
    'su-crime-boss': [('summer/desert-island', 0, 0, 1, 0), ('1f4b0', 1, 12.5, .56, -6), shades(4.4, 18.3, .34, -6)],
    'su-cadet': [('1f9d1-200d-1f680', .8, 0, .94, 0), FLOAT],
    'su-comet': [('2604', 0, 4, .85, 0), burst(24, 6.500, 6.500, '#ffd23f'), burst(7.500, 7, 4.800, '#ff5fa2'), burst(26.500, 20.500, 4.300, '#53d8ff')],
    'su-parasite': [('1f9a0', 0, 2, .93, 0), ('summer/diving-mask', 5.8, 1.5, .64, 8)],
    # June only
    'su-sun': [('summer/sun-with-face', 0, 0, 1, 0)],
    'su-truck': [('summer/delivery-truck', -1.5, 7.5, .8, 0, [((0, 60), 330, .8, 1.15), ((180, 260), 330, .8, 1.15)]), ('summer/ice-cream', 6.5, -2.4, .6, 10)],
    'su-mosquito': [('summer/mosquito', 7, -1.5, .75, 0), ('summer/mosquito', -2, 5, .62, -12), ('summer/mosquito', 11.5, 14.5, .56, 10)],
    'su-lifeguard': [('summer/robot', 3.2, -1, .82, 0), ('summer/ring-buoy', 12.8, 14.2, .6, 14)],
    'su-shark': [('summer/shark', 1.5, 2, .93, 0), HELMET],
    'su-seagull': [('summer/bird', 5, 0, .92, 0, [((14, 65), '+0', 1, 1), ('dark', '+0', 1, 1), ('all', 210, .12, 1.75)]), FRIES, ('summer/french-fries', -1, 17.5, .45, -10)],
    'su-grill': [('summer/fire', 6.8, -3.6, .6, 0), GRILL],
    'su-dad': [SHIRT, ('summer/person-beard', 4.4, 1.6, .74, 0), shades(7.7, 5.200, .52), '<path d="M15 17.300q1-.8 2 0" stroke="#fff" stroke-width="1.300" stroke-linecap="round" fill="none"/>', BUCKET, ('summer/hibiscus', 3.5, 24.5, .2, 0), ('summer/hibiscus', 22.500, 25, .2, 20)],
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
        if isinstance(L, str):
            q = 'raw' + str(n) + '_'; L = re.sub(r'\bid="', 'id="' + q, L); out += re.sub(r'url\(#', 'url(#' + q, L); continue
        f, x, y, k, turn = L[:5]; s, vb = body(f, 'abcdefghij'[n] + '_', L[5] if len(L) > 5 else None); m = f' translate({32 * k:g} 0) scale(-1 1)' if len(L) > 6 else ''; z = 32 / max(vb[2], vb[3])
        out += f'<g transform="translate({x} {y}) rotate({turn} {16 * k:g} {16 * k:g}){m} scale({k * z:g}) translate({-vb[0]:g} {-vb[1]:g})">{s}</g>'
    open(os.path.join(ROOT, code + '.svg'), 'w', encoding='utf8').write('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="32" height="32" viewBox="0 0 32 32" fill="none">' + out + '</svg>')
print(' '.join(LAYERS))
