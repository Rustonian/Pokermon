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
CONE = """<path d="M8 15.500h16L16 32z" fill="#e39a45"/><path d="M8 15.500h16l-1.300 2.700H9.300z" fill="#c97b2b"/><path d="M11 18.500l7.300 9M15.300 18.500l4.600 5.700M21 18.500l-7.300 9M16.700 18.500l-4.600 5.700" stroke="#b86a1f" stroke-width=".7" fill="none"/>"""
FRIES = '<g transform="translate(4.600 -5.300) rotate(-24 5 13)"><rect x="-1" y="12" width="6.500" height="1.900" rx=".5" fill="#ffd65a"/><rect x="-1" y="12" width="6.500" height=".7" rx=".3" fill="#fff0a8"/></g>'
SHIRT = """<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#19b5c9"/><stop offset="1" stop-color="#0b7fa3"/></linearGradient></defs><path d="M2.500 32c.5-6 4.500-9.500 13.500-9.500S29 26 29.500 32z" fill="url(#s)"/><path d="M12.500 22.500L16 27.500l3.500-5z" fill="#ffc56b"/><path d="M12 22l4 5.800L11.500 30l-2.300-6.500zM20 22l-4 5.800L20.500 30l2.300-6.500z" fill="#7fe3ee"/>"""
BUCKET = """<defs><linearGradient id="u" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff3cf"/><stop offset="1" stop-color="#dcb978"/></linearGradient></defs><path d="M9 8.500C9.500 3 11.500 1 16 1s6.500 2 7 7.500z" fill="url(#u)"/><path d="M8.700 6.600h14.600l.3 2.400H8.400z" fill="#e8543f"/><path d="M4 11.500c1.500-3 5-3.700 12-3.700s10.500.7 12 3.700c-3-.8-7-1.200-12-1.200s-9 .4-12 1.200z" fill="url(#u)"/>"""
BEAM = '<path d="M9 23L3 32h20l-4-7z" fill="#ffe14d" opacity=".8"/>'
RIM = '<g transform="rotate(14 16 22)"><path d="M4.500 20.500q11.500 4 23 0" stroke="#59626f" stroke-width="1.200" fill="none"/></g>'
LAKE = """<defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#5fd6ff"/><stop offset="1" stop-color="#1b7fe0"/></linearGradient><radialGradient id="v"><stop stop-color="#07040f"/><stop offset=".55" stop-color="#1b1147"/><stop offset="1" stop-color="#2b63c9"/></radialGradient><linearGradient id="k" x1="0" x2="1"><stop stop-color="#8a5a34"/><stop offset="1" stop-color="#5a3519"/></linearGradient><radialGradient id="t" cx=".4" cy=".3" r=".8"><stop stop-color="#8fe06a"/><stop offset="1" stop-color="#2f8f43"/></radialGradient></defs>
<ellipse cx="16" cy="24.200" rx="16" ry="7.600" fill="#3d9b4b"/><ellipse cx="16" cy="23.400" rx="16" ry="7.400" fill="#6cc65a"/><ellipse cx="17" cy="23.900" rx="13.600" ry="5.700" fill="url(#w)"/>
<ellipse cx="19" cy="24.300" rx="7.500" ry="3.200" fill="url(#v)"/><path d="M8.500 24.500c1-3.600 7-5 12-4.300M12 27.300c4 1.700 11.500 1.300 14.500-1.700M14.500 24.800c1-2 4.500-2.600 7-2" fill="none" stroke="#d8f5ff" stroke-width=".9" stroke-linecap="round" opacity=".9"/>
<path d="M2.500 22.500C4 16 3.500 10 3 5h3.500C6.800 11 7 17 8 22.300z" fill="url(#k)"/><path d="M5 8.500c5-2.500 9-2.700 15.500-1.700" stroke="#6b4224" stroke-width="1.900" fill="none" stroke-linecap="round"/><circle cx="4" cy="5" r="4.600" fill="url(#t)"/><circle cx="9.500" cy="4" r="4" fill="url(#t)"/><circle cx="14" cy="5" r="2.800" fill="url(#t)"/>
<path d="M18.700 7v6.200" stroke="#f0d9a8" stroke-width=".9"/><circle cx="18.700" cy="16" r="2.500" fill="none" stroke="#23232b" stroke-width="1.900"/>
<circle cx="4.500" cy="26.600" r="1.700" fill="#b9c0ca"/><circle cx="7.600" cy="28.300" r="1.200" fill="#98a1ad"/><path d="M28.500 23v-6M30.300 23.500v-4.500" stroke="#3d9b4b" stroke-width=".8"/><rect x="27.700" y="14.800" width="1.600" height="3.400" rx=".8" fill="#8a4b22"/><rect x="29.600" y="17" width="1.400" height="3" rx=".7" fill="#8a4b22"/>"""
def boom(x, y, r, a, b):  # one firework: long and short petals, each with a bright tip
    o = f'<g transform="translate({x} {y})" stroke-linecap="round"><circle r="{r * .16:.2f}" fill="#fff"/>'
    for i in range(12):
        L = r if i % 2 == 0 else r * .72; c = a if i % 2 == 0 else b
        o += f'<g transform="rotate({i * 30})"><path d="M0 {-r * .3:.2f}V{-L * .82:.2f}" stroke="{c}" stroke-width="{r * .13:.2f}"/><circle cy="{-L:.2f}" r="{r * .095:.2f}" fill="{b if i % 2 == 0 else a}"/></g>'
    return o + '</g>'
ROCKETS = """<path d="M12 31.500C12.500 24 12 20 11 14M23.500 31.500C22.500 26 23 23 24.500 21M5 31.500c1-3 1-4 .5-6" stroke="#ffd98a" stroke-width="1" stroke-dasharray="1.500 1.300" stroke-linecap="round" fill="none"/>""" + boom(11.500, 10.800, 10.500, '#ff3f81', '#ffd23f') + boom(24.600, 18.800, 7.300, '#38c8ff', '#ffffff') + boom(26.300, 5.300, 5, '#8df25a', '#fff27a') + boom(5.300, 24.300, 4.600, '#b57bff', '#ffb3f0')
LASER = """<path d="M14 5.500L-2 0v5z" fill="#ff1f3d" opacity=".35"/><path d="M14 5.800L-1 1.600v1.800z" fill="#ff1f3d"/><path d="M14 5.900L-1 2.300" stroke="#fff" stroke-width=".7"/>"""
EMITTER = """<g transform="translate(.8 .2) rotate(14 17 7)"><path d="M14 9.500c0 3 .3 5 1.500 8M20 9c.6 3 .3 5.500-.5 8.300" stroke="#2a2d3a" stroke-width="1.500" fill="none"/><rect x="11.500" y="4" width="12" height="5.600" rx="1.600" fill="#3c4356"/><rect x="11.500" y="4" width="12" height="2" rx="1" fill="#6d778f"/><rect x="9.300" y="4.800" width="3" height="4" rx=".8" fill="#ff3048"/><rect x="9.300" y="4.800" width="1.200" height="4" rx=".6" fill="#ffd0d5"/><circle cx="17" cy="7.500" r=".8" fill="#6dff8d"/><circle cx="20" cy="7.500" r=".8" fill="#ffd23f"/></g>"""
BOARDUP = """<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#19d3c5"/><stop offset=".5" stop-color="#ffe06a"/><stop offset="1" stop-color="#ff5f8f"/></linearGradient></defs><g transform="rotate(14 24 16)"><path d="M23.500 0c4.500 4.500 5.700 10 5.700 17s-2 12-3.700 14.500h-4C19.800 29 17.800 24 17.800 17S19 4.500 23.500 0z" fill="url(#b)"/><path d="M23.500 1v30" stroke="#fff" stroke-width=".8"/></g>"""
SHAG = """<path d="M2 18.500C1 9.500 6 4.500 13.500 4.500S26 9 25.500 18.500c.3 4 .4 7 1.300 9.500c-2.300-.3-3.800-1.500-4.300-3.500c-.6-3.500-.3-6-1-8.500c-1.800-.6-3-1.800-3.800-3.500c-1.700 2.200-5 3.200-9.200 3.300c-1.300 1.700-1.700 3.700-1.800 6c0 2.500-.5 4.700-3.900 6.200C3 25 2.300 22 2 18.500z" fill="#ffd564"/><path d="M5 12c2-4 5-5.500 9-5.500M22 11.500c1.300 2 1.700 5 1.700 8M4.500 18c0 2.500-.2 4.500.300 6.500" stroke="#fff1b0" stroke-width="1" fill="none" stroke-linecap="round"/><path d="M8.500 22.200q1.700-1.200 3.300 0M15 22.200q1.700-1.200 3.300 0" stroke="none" fill="none"/>"""
CAPRED = [((190, 270), 355, 1, 1)]
LAYERS = {
    'su-emperor': [('1f934-dark', 0, 3.2, .9, 0), shades(7.4, 7.6, .44), ('summer/tropical-drink', 19.8, 16.8, .46, 8)],
    'su-dark-lord': [('1f608', 0, 0, 1, 0, [('all', 4, 1.6, 2.1)]), shades(.9, 2.3, .94), ZINC],
    'su-sand-worm': [towel('#ff5a5f', '#fff3d6'), ('1f41b', 2, 4.200, .87, 0, [((70, 220), 32, 1, 1)]), ('summer/womans-hat', .7, -1.600, .53, -8)],
    'su-mothership': [BEAM, ('1f6f8', 0, 5.500, 1, 0, [((35, 70), 50, 1, 1)]), ('summer/passenger-ship', 4.200, -1.200, .72, 14), RIM],
    'su-tourists': [('1f47d', 0, 6, .81, 0), ('summer/billed-cap', 1.300, -2.300, .7, -4, CAPRED), ('summer/camera', 17.4, 18, .45, 8)],
    'su-bartender': [('summer/tropical-drink', 0, 0, 1, 0)],
    'su-sidekick': [('1f9a7', 1, 0, .95, 0, [((0, 45), 20, .55, 1.45)]), shades(9.2, 1.6, .42), ('summer/razor', -1.5, 15.5, .52, -12)],
    'su-brain': [CONE, ('1f9e0', 3.2, -1.5, .8, 0)],
    'su-black-hole': [LAKE],
    'su-lab-rat': [('1f400-lab', 3.500, -1, .9, 0), ('summer/french-fries', -1, 14.5, .54, -8)],
    'su-comet': [ROCKETS],
    'su-parasite': [('1f9a0', 0, 2, .93, 0), ('summer/diving-mask', 5.8, 1.5, .64, 8)],
    # June only
    'su-sun': [('summer/sun-with-face', 0, 0, 1, 0)],
    'su-truck': [('summer/delivery-truck', -1.5, 7.5, .8, 0, [((0, 60), 330, .8, 1.15), ((180, 260), 330, .8, 1.15)]), ('summer/ice-cream', 6.5, -2.4, .6, 10)],
    'su-mosquito': [('summer/mosquito', 7, -1.5, .75, 0), ('summer/mosquito', -2, 5, .62, -12), ('summer/mosquito', 11.5, 14.5, .56, 10)],
    'su-lifeguard': [('summer/robot', 3.2, -1, .82, 0), ('summer/ring-buoy', 12.8, 14.2, .6, 14)],
    'su-shark': [LASER, ('summer/shark', 2.500, 3, .92, 0), EMITTER],
    'su-surfer': [BOARDUP, ('summer/person-beard', .6, 6.200, .76, 0), '<g transform="translate(-.6 2.300) scale(.94)">' + SHAG + '</g>', ('summer/call-me-hand', 18.500, 18.500, .42, 10)],
    'su-seagull': [('summer/bird', 5, 0, .92, 0, [((14, 65), '+0', 1, 1), ('dark', '+0', 1, 1), ('all', 210, .12, 1.75)]), FRIES, ('summer/french-fries', -1, 17.5, .45, -10)],
    'su-dad': [SHIRT, ('summer/person-beard', 4.4, 1.6, .74, 0), shades(7.7, 5.200, .52), '<path d="M15 17.300q1-.8 2 0" stroke="#fff" stroke-width="1.300" stroke-linecap="round" fill="none"/>', BUCKET, ('summer/hibiscus', 3.5, 24.5, .2, 0), ('summer/hibiscus', 22.500, 25, .2, 20)],
}
# Ideas Ruston has not picked yet: python3 tools/make-summer.py --ideas <folder>. Nothing in the game uses them.
SAND = """<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f6d58f"/><stop offset="1" stop-color="#cf9a4d"/></linearGradient></defs><path d="M3 32V17h3v2h3v-2h3v2h8v-2h3v2h3v-2h3v15z" fill="url(#s)"/><path d="M9 21c0-5 3-7.500 7-7.500s7 2.500 7 7.500v5H9z" fill="url(#s)"/><path d="M12.500 32v-2.500a3.500 3.500 0 0 1 7 0V32z" fill="#5b3510"/><circle cx="12.800" cy="20.300" r="1.700" fill="#2b1a08"/><circle cx="19.200" cy="20.300" r="1.700" fill="#2b1a08"/><circle cx="13.200" cy="19.800" r=".6" fill="#7dff5a"/><circle cx="19.600" cy="19.800" r=".6" fill="#7dff5a"/><path d="M15.200 21.500l2.500 1.700-2 .6z" fill="#b57c33"/><path d="M12.500 25q3.500 2.300 7 0" stroke="#5b3510" stroke-width="1" fill="none" stroke-linecap="round"/>"""
WHAT = """<path d="M4 15.500c4-2 7-2.700 12-2.700s8 .7 12 2.700c-3 1.500-7 2-12 2s-9-.5-12-2z" fill="#3a2360"/><path d="M9.500 14.500C11 8 13 3 19.500.500c2 .8 2.500 2.500 1.500 3.500c-1.200-.4-2-.2-2.500.700c2 3 3.300 6 4 9.800c-4 1.600-9 1.500-13 0z" fill="#5a3890"/><path d="M10 12.500c4 1.300 8 1.300 12 0l.5 2c-4 1.600-9 1.500-13 0z" fill="#ffb52e"/>"""
SNOW = """<path d="M9.800 9.500l4 1.700M22 9.500l-4 1.700" stroke="#2b2340" stroke-width="1.300" stroke-linecap="round"/><circle cx="12.300" cy="12.700" r="1.600" fill="#2b2340"/><circle cx="19.500" cy="12.700" r="1.600" fill="#2b2340"/><circle cx="12.800" cy="12.200" r=".5" fill="#fff"/><circle cx="20" cy="12.200" r=".5" fill="#fff"/><path d="M11.500 16h9v1l-1.500 2.200-1.500-2-1.500 2-1.500-2-1.500 2-1.500-2.200z" fill="#fff" stroke="#2b2340" stroke-width=".6"/>"""
ANGRY = """<path d="M12.500 12.500l4 1.800M24 12.500l-3.500 1.800" stroke="#5a0f0a" stroke-width="1.300" stroke-linecap="round"/><circle cx="15" cy="16.300" r="1.700" fill="#5a0f0a"/><circle cx="21.700" cy="16.300" r="1.700" fill="#5a0f0a"/><circle cx="15.400" cy="15.800" r=".6" fill="#ffe96b"/><circle cx="22.100" cy="15.800" r=".6" fill="#ffe96b"/><path d="M15.500 21.500q3-2.500 6 0" stroke="#5a0f0a" stroke-width="1.300" fill="none" stroke-linecap="round"/>"""
BUNB = '<path d="M2 21c0-3 28-3 28 0c0 7-4 10.500-14 10.500S2 28 2 21z" fill="#e8a552"/><path d="M4 25c2 4 6 5 12 5" stroke="#f8cd8a" stroke-width="1.500" fill="none" stroke-linecap="round"/>'
BUNT = '<path d="M5 9C6 3.500 10 1 16 1s10 2.500 11 8z" fill="#d98f3b"/>'
MUST = '<path d="M7.500 20.500q2.100-3 4.200 0t4.200 0 4.200 0 4.200 0" fill="none" stroke="#ffd21f" stroke-width="1.900" stroke-linecap="round"/>'
MELON = """<defs><radialGradient id="m" cx=".35" cy=".3" r=".8"><stop stop-color="#6fdc5f"/><stop offset="1" stop-color="#1d7a35"/></radialGradient></defs><circle cx="15" cy="19" r="12.500" fill="url(#m)"/><path d="M9 8.300c-3 6-3 15 0 21.300M15 6.500c-1.500 6-1.500 19 0 25M21 8.300c3 6 3 15 0 21.300" stroke="#0f5423" stroke-width="1.900" fill="none"/><path d="M13 12l9 5-1 9-9-1.500z" fill="#f43b52"/><path d="M13 12l9 5-1 9-9-1.500z" fill="none" stroke="#e9ffd9" stroke-width="1"/><path d="M15 16.500l.6 1M18 19l.6 1M15 21l.6 1" stroke="#2b1020" stroke-width="1" stroke-linecap="round"/><rect x="18" y="3.500" width="5" height="4.500" rx="1" fill="#4b5263" transform="rotate(25 20 6)"/><path d="M21.500 4c1.500-3 4-3 5.500-1.500" stroke="#e8d3a0" stroke-width="1.200" fill="none"/>"""
SPARK = boom(27.800, 3.200, 3.800, '#ffb52e', '#fff27a')
HORN = '<defs><linearGradient id="h" x1="0" x2="1"><stop stop-color="#8ff0ff"/><stop offset=".5" stop-color="#ffd1f3"/><stop offset="1" stop-color="#ffe06a"/></linearGradient></defs><path d="M13.700 7L16-1.500 18.300 7z" fill="url(#h)"/><path d="M14.300 5l3-1M14.900 2.700l2-.7" stroke="#b06ad0" stroke-width=".6"/>'
def kern():
    o = '<defs><linearGradient id="c" x1="0" x2="1"><stop stop-color="#ffe26a"/><stop offset="1" stop-color="#f0a81c"/></linearGradient></defs><path d="M10 29C8.500 20 9 9 16 6c7 3 7.500 14 6 23z" fill="#e59a14"/>'
    for r in range(8):
        for c in range(4): o += f'<ellipse cx="{11.300 + c * 3.100 + (r % 2) * .4:.1f}" cy="{9.500 + r * 2.600:.1f}" rx="1.500" ry="1.200" fill="url(#c)"/>' if not (r == 0 and c in (0, 3)) else ''
    return o + '<path d="M16 32C7 31 4 24 5 17c4 3 9 8 11 15zM16 32c9-1 12-8 11-15c-4 3-9 8-11 15z" fill="#4fb548"/><path d="M16 32C11 28 7 23 5.500 18M16 32c5-4 9-9 10.500-14" stroke="#8fe07a" stroke-width=".8" fill="none"/><circle cx="13" cy="13.500" r="1.700" fill="#2b1a40"/><circle cx="19" cy="13.500" r="1.700" fill="#2b1a40"/><circle cx="13.500" cy="13" r=".6" fill="#fff"/><circle cx="19.500" cy="13" r=".6" fill="#fff"/><path d="M14 17q2 1.600 4 0" stroke="#2b1a40" stroke-width="1" fill="none" stroke-linecap="round"/>'
def slice_(x, y, t): return f'<g transform="translate({x} {y}) rotate({t})"><path d="M-8-7c-3-1-2-5 1-5h14c3 0 4 4 1 5v14c0 1.500-1 2-2 2H-6c-1 0-2-.5-2-2z" fill="#b8702c"/><path d="M-6.800-7.500c-2-.8-1.500-3.300.5-3.300h12.600c2 0 2.500 2.500.5 3.300V6.500c0 .8-.500 1.200-1.200 1.200H-5.600c-.7 0-1.200-.4-1.200-1.200z" fill="#f6d9a2"/><path d="M-5-6c3-2 7-1.500 10 0 .5 3-.5 6 0 9-3 3-7 1.500-10 1.500-1-3 .5-7 0-10.500z" fill="#a8672a"/></g>'
CHEF = '<path d="M8 9.500c-5-.5-5.500-7 0-7C9-1 14-1 16 .8 18-1 23-1 24 2.500c5.500 0 5 6.500 0 7z" fill="#fff"/><path d="M8.500 8.500h15v3.700h-15z" fill="#dfe5ee"/>'
SPAT = '<g transform="rotate(24 26 20)"><rect x="25" y="17" width="1.800" height="14" rx=".9" fill="#8a4b22"/><path d="M22.500 6h6.800l-.7 10.500h-5.400z" fill="#c3cad6"/><path d="M24.300 8v6M26 8v6M27.700 8v6" stroke="#6b7484" stroke-width=".7"/></g>'
STAND = """<rect x="3" y="7" width="1.800" height="24" fill="#9a6233"/><rect x="27.200" y="7" width="1.800" height="24" fill="#9a6233"/><path d="M1.500 2h29l1 6h-31z" fill="#fff6d8"/><path d="M1.500 2h4.800l-.5 6H.5zM11.200 2H16v6h-5zM20.800 2h4.900l.5 6h-5.200z" fill="#ffd21f"/><path d="M.5 8a2.600 2 0 0 0 5.200 0 2.600 2 0 0 0 5.200 0 2.600 2 0 0 0 5.200 0 2.600 2 0 0 0 5.200 0 2.600 2 0 0 0 5.200 0 2.600 2 0 0 0 5 0z" fill="#ffe886"/>"""
TABLE = '<rect x="1.500" y="22.500" width="29" height="9.500" rx="1" fill="#c98343"/><rect x="1.500" y="22.500" width="29" height="2" rx="1" fill="#eab273"/><path d="M11 24.500v7.500M21 24.500v7.500" stroke="#9a5f2a" stroke-width=".7"/>'
FIREPIT = '<path d="M7 29.500l17 2M24 29.500l-17 2" stroke="#7a4a26" stroke-width="2.600" stroke-linecap="round"/>'
MALLOW = '<path d="M31 3L12.500 14.500" stroke="#9a6a3c" stroke-width="1.300" stroke-linecap="round"/><g transform="rotate(-32 11 15)"><rect x="6" y="11.500" width="8" height="6.500" rx="2" fill="#fff8ee"/><path d="M6 15.500h8v.5a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" fill="#d79a55"/></g>'
def pool(front): return '<path d="M0 22.500c0-3.500 32-3.500 32 0v6c0 4-32 4-32 0z" fill="#ff7ab8"/><path d="M0 25h32v3.500H0z" fill="#ffe06a"/><path d="M0 27.300c3 3 29 3 32 0v1.200c0 4-32 4-32 0z" fill="#41c7f0"/>' if front else '<ellipse cx="16" cy="22.300" rx="16" ry="3.800" fill="#d94f93"/><ellipse cx="16" cy="22.600" rx="13.800" ry="2.700" fill="#66dcff"/>'
AC = """<rect x="1" y="1" width="21" height="11" rx="2" fill="#eef2f7"/><rect x="1" y="1" width="21" height="3.500" rx="1.700" fill="#fff"/><path d="M3.500 9h16M3.500 7h16" stroke="#9aa5b5" stroke-width=".9"/><circle cx="19" cy="3" r=".8" fill="#4be07a"/><path d="M5 13.500v3M10 13.500v4.500M15 13.500v3" stroke="#8fe3ff" stroke-width="1.300" stroke-linecap="round"/>"""
IDEAS = {
    'sand-witch': [SAND, WHAT],
    'flamingo-commando': [('summer/flamingo', 3, 3, .92, 0), ('summer/military-helmet', .2, -1.800, .5, -6), '<path d="M4.500 10.500l3 .5M5 12.300l2.600 0" stroke="#1d2b1d" stroke-width=".9" stroke-linecap="round"/>'],
    'abominable-snowcone': [('summer/shaved-ice', 0, 0, 1, 0, [((280, 360), 200, .7, 1.18)]), SNOW],
    'heat-wave': [('summer/water-wave', 0, 0, 1, 0, [((170, 260), 14, 1.1, .95)]), ('summer/fire', 1.500, -1, .42, -14), ('summer/fire', 10, -2.500, .36, 0), '<g transform="translate(-7.500 9) scale(.82)">' + ANGRY + '</g>'],
    'hot-dog': [BUNT, ('summer/dog-face', 4.800, 2.500, .7, 0), BUNB, MUST.replace('20.500', '23.500')],
    'watermelon-warhead': [MELON, SPARK],
    'unicorn-on-the-cob': [HORN, kern()],
    'peanut-butter-jellyfish': [slice_(9, 11, -14), slice_(23.500, 11, 14), ('summer/jellyfish', 4.200, 5.500, .8, 0, [((180, 280), 285, 1, 1)])],
    'gone-phishing': [('1f4bb', 0, 9, .74, 0), ('summer/fishing-pole', 13, -1, .72, 0)],
    'ac-guy': [AC, ('sb-mechanic', 7, 8.500, .75, 0), ('summer/snowflake', -.5, 18.500, .34, 0)],
    'grill-bot': [('1f480-bot', 0, 5.500, .84, 0), CHEF.replace('<path', '<path transform="translate(-2.500 .5)"'), SPAT],
    'lemonade-racket': [STAND, ('1f4b0', 6.500, 6, .6, 0), TABLE, ('summer/lemon', 1.800, 16, .3, 0), ('summer/cup-with-straw', 22, 13, .33, 0, [((325, 20), 48, 1, 1.200)])],
    'campfire-mentor': [('1f5e1', -1, 1, .85, 0), ('summer/fire', 17.500, 15, .5, 0), FIREPIT.replace('<path', '<path transform="translate(12 1) scale(.85)"', 1), MALLOW.replace('<path', '<g transform="translate(5 1.500)"><path', 1) + '</g>'],
    'kiddie-pool-kaiju': [pool(0), ('1f996-kaiju', 3.500, -1, .84, 0), pool(1)],
}
def body(f, pre, rules):
    s = open(os.path.join(ROOT, f + '.svg'), encoding='utf8').read()
    if rules: s = alt.recolor(s, rules)
    vb = [float(v) for v in re.search(r'viewBox="([^"]+)"', s).group(1).split()]
    s = re.search(r'<svg[^>]*>(.*)</svg>', s, re.S).group(1)
    s = re.sub(r'\bid="', 'id="' + pre, s); s = re.sub(r'url\(#', 'url(#' + pre, s); s = re.sub(r'href="#', 'href="#' + pre, s)
    return s, vb
import sys
if sys.argv[1:2] == ['--ideas']: LAYERS, ROOT_OUT = IDEAS, os.path.abspath(sys.argv[2])
else: ROOT_OUT = ROOT
for code, layers in LAYERS.items():
    out = ''
    for n, L in enumerate(layers):
        if isinstance(L, str):
            q = 'raw' + str(n) + '_'; L = re.sub(r'\bid="', 'id="' + q, L); out += re.sub(r'url\(#', 'url(#' + q, L); continue
        f, x, y, k, turn = L[:5]; s, vb = body(f, 'abcdefghij'[n] + '_', L[5] if len(L) > 5 else None); m = f' translate({32 * k:g} 0) scale(-1 1)' if len(L) > 6 else ''; z = 32 / max(vb[2], vb[3])
        out += f'<g transform="translate({x} {y}) rotate({turn} {16 * k:g} {16 * k:g}){m} scale({k * z:g}) translate({-vb[0]:g} {-vb[1]:g})">{s}</g>'
    open(os.path.join(ROOT_OUT, code + '.svg'), 'w', encoding='utf8').write('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="32" height="32" viewBox="0 0 32 32" fill="none">' + out + '</svg>')
print(' '.join(LAYERS))
