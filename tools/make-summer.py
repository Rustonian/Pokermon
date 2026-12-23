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
EMITTER = """<g transform="translate(.8 .2) rotate(14 17 7)"><rect x="11.500" y="4" width="12" height="5.600" rx="1.600" fill="#3c4356"/><rect x="11.500" y="4" width="12" height="2" rx="1" fill="#6d778f"/><rect x="9.300" y="4.800" width="3" height="4" rx=".8" fill="#ff3048"/><rect x="9.300" y="4.800" width="1.200" height="4" rx=".6" fill="#ffd0d5"/><circle cx="17" cy="7.500" r=".8" fill="#6dff8d"/><circle cx="20" cy="7.500" r=".8" fill="#ffd23f"/></g>"""
BOARDUP = """<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#19d3c5"/><stop offset=".5" stop-color="#ffe06a"/><stop offset="1" stop-color="#ff5f8f"/></linearGradient></defs><g transform="rotate(14 24 16)"><path d="M23.500 0c4.500 4.500 5.700 10 5.700 17s-2 12-3.700 14.500h-4C19.800 29 17.800 24 17.800 17S19 4.500 23.500 0z" fill="url(#b)"/><path d="M23.500 1v30" stroke="#fff" stroke-width=".8"/></g>"""
SHAG = """<path d="M2 18.500C1 9.500 6 4.500 13.500 4.500S26 9 25.500 18.500c.3 4 .4 7 1.300 9.500c-2.300-.3-3.800-1.500-4.300-3.500c-.6-3.500-.3-6-1-8.500c-1.800-.6-3-1.800-3.800-3.500c-1.700 2.200-5 3.200-9.200 3.300c-1.300 1.700-1.700 3.700-1.800 6c0 2.500-.5 4.700-3.900 6.200C3 25 2.300 22 2 18.500z" fill="#ffd564"/><path d="M5 12c2-4 5-5.500 9-5.500M22 11.500c1.300 2 1.700 5 1.700 8M4.500 18c0 2.500-.2 4.500.300 6.500" stroke="#fff1b0" stroke-width="1" fill="none" stroke-linecap="round"/><path d="M8.500 22.200q1.700-1.200 3.300 0M15 22.200q1.700-1.200 3.300 0" stroke="none" fill="none"/>"""
CAPRED = [((190, 270), 355, 1, 1)]
CHEF = '<path d="M8 9.500c-5-.5-5.500-7 0-7C9-1 14-1 16 .8 18-1 23-1 24 2.500c5.500 0 5 6.500 0 7z" fill="#fff"/><path d="M8.500 8.500h15v3.700h-15z" fill="#dfe5ee"/>'
SPAT = '<g transform="rotate(24 26 20)"><rect x="25" y="17" width="1.800" height="14" rx=".9" fill="#8a4b22"/><path d="M22.500 6h6.800l-.7 10.500h-5.400z" fill="#c3cad6"/><path d="M24.300 8v6M26 8v6M27.700 8v6" stroke="#6b7484" stroke-width=".7"/></g>'
STAND = """<rect x="3" y="7" width="1.800" height="24" fill="#9a6233"/><rect x="27.200" y="7" width="1.800" height="24" fill="#9a6233"/><path d="M1.500 2h29l1 6h-31z" fill="#fff6d8"/><path d="M1.500 2h4.800l-.5 6H.5zM11.200 2H16v6h-5zM20.800 2h4.900l.5 6h-5.200z" fill="#ffd21f"/><path d="M.5 8a2.600 2 0 0 0 5.200 0 2.600 2 0 0 0 5.200 0 2.600 2 0 0 0 5.200 0 2.600 2 0 0 0 5.200 0 2.600 2 0 0 0 5.200 0 2.600 2 0 0 0 5 0z" fill="#ffe886"/>"""
TABLE = '<rect x="1.500" y="22.500" width="29" height="9.500" rx="1" fill="#c98343"/><rect x="1.500" y="22.500" width="29" height="2" rx="1" fill="#eab273"/><path d="M11 24.500v7.500M21 24.500v7.500" stroke="#9a5f2a" stroke-width=".7"/>'
AC = """<rect x="1" y="1" width="21" height="11" rx="2" fill="#eef2f7"/><rect x="1" y="1" width="21" height="3.500" rx="1.700" fill="#fff"/><path d="M3.500 9h16M3.500 7h16" stroke="#9aa5b5" stroke-width=".9"/><circle cx="19" cy="3" r=".8" fill="#4be07a"/><path d="M5 13.500v3M10 13.500v4.500M15 13.500v3" stroke="#8fe3ff" stroke-width="1.300" stroke-linecap="round"/>"""
MELLOW = """<path d="M10 23.500L26.500 11.500" stroke="#9a6a3c" stroke-width="1.300" stroke-linecap="round"/><g transform="rotate(-36 26.500 10.500)"><rect x="22.500" y="6.500" width="8" height="8" rx="2.200" fill="#fff8ee"/><path d="M22.500 10.500h8v1.800a2.200 2.200 0 0 1-2.200 2.200h-3.600a2.200 2.200 0 0 1-2.200-2.200z" fill="#17120f"/><path d="M22.500 10.500q1-1 2 0t2 0 2 0 2 0v.7h-8z" fill="#5b3a22"/><path d="M24 8.300h2.500" stroke="#fff" stroke-width=".9" stroke-linecap="round"/></g><circle cx="10.500" cy="23.200" r="2" fill="#f6b73c"/>"""
LOGS = '<path d="M19 30.800l12-1.800M30.500 31l-11.500-2" stroke="#7a4a26" stroke-width="2.200" stroke-linecap="round"/>'
PUDDLE = '<ellipse cx="16" cy="30" rx="15.500" ry="2" fill="#7fdcff"/><ellipse cx="13" cy="29.700" rx="8" ry=".8" fill="#d9f6ff"/>'
YETI = """<path transform="translate(1.300 2.600)" d="M9.700 3.500C8 2.500 7.300.8 7.600-.5c1.700.4 3 1.300 3.700 2.700z" fill="#f3e6c4"/><path transform="translate(-1.300 2.600)" d="M22.300 3.500c1.700-1 2.400-2.700 2.100-4c-1.700.4-3 1.300-3.700 2.700z" fill="#f3e6c4"/><path d="M4.500 5.500C5.500 7 6 7.700 6 8.500a1.500 1.500 0 0 1-3 0c0-.8.500-1.500 1.500-3zM27.500 7c1 1.500 1.500 2.200 1.500 3a1.500 1.500 0 0 1-3 0c0-.8.500-1.500 1.500-3z" fill="#3fb9f5"/>
<g transform="rotate(16 24 22)"><rect x="23" y="24" width="2" height="6" rx="1" fill="#e2b77c"/><path d="M20.500 17a3.500 3.500 0 0 1 7 0v8h-7z" fill="#ff4f79"/><path d="M20.500 19.500h7v2.800h-7z" fill="#ffd23f"/><path d="M22 16.500v7" stroke="#fff" stroke-opacity=".6" stroke-width=".9" stroke-linecap="round"/></g>"""
LAYERS = {
    'su-emperor': [('1f934-dark', 0, 3.2, .9, 0), shades(7.4, 7.6, .44), ('summer/tropical-drink', 19.8, 16.8, .46, 8)],
    'su-dark-lord': [('1f608', 0, 0, 1, 0, [('all', 4, 1.6, 2.1)]), shades(.9, 2.3, .94), ZINC],
    'su-sand-worm': [towel('#ff5a5f', '#fff3d6'), ('summer/sun', 17.500, -1, .45, 0), ('1f41b', 2, 4.600, .86, 0, [((70, 220), 32, 1, 1)]), '<g transform="translate(-4.300 -1.600) rotate(-10 9 8) scale(.78 .92)">' + BUCKET + '</g>'],
    'su-tourists': [('1f47d', 0, 6, .81, 0), ('summer/billed-cap', 1.300, -2.300, .7, -4, CAPRED), ('summer/camera', 17.4, 18, .45, 8)],
    'su-bartender': [('summer/tropical-drink', 0, 0, 1, 0)],
    'su-sidekick': [PUDDLE, ('1f9a7', .8, .3, .94, 0, [((0, 48), 205, .35, 1.85), ('grey', 212, .55, 1.250)]), YETI],
    'su-brain': [CONE, ('1f9e0', 3.2, -1.5, .8, 0)],
    'su-black-hole': [LAKE],
    'su-lab-rat': [('1f400-lab', 3.500, -1, .9, 0), ('summer/french-fries', -1, 14.5, .54, -8)],
    'su-comet': [ROCKETS],
    'su-parasite': [('1f9a0', 0, 2, .93, 0), ('summer/diving-mask', 5.8, 1.5, .64, 8)],
    'su-grill-bot': [('1f480-bot', 0, 5.500, .84, 0), CHEF.replace('<path', '<path transform="translate(-2.500 .5)"'), SPAT],
    'su-lemonade': [STAND, ('1f4b0', 6.500, 6, .6, 0), TABLE, ('summer/lemon', 1.800, 16, .3, 0), ('summer/cup-with-straw', 22, 13, .33, 0, [((325, 20), 48, 1, 1.200)])],
    'su-ac-guy': [AC, ('sb-mechanic', 7, 8.500, .75, 0), ('summer/snowflake', -.5, 18.500, .34, 0)],
    'su-campfire': [('1f5e1', -3.500, 3.500, .86, 0), ('summer/fire', 18.500, 16.500, .43, 0), LOGS, MELLOW],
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
GRASS = '<path d="M0 27c4-2 28-2 32 0v5H0z" fill="#58b84c"/><path d="M2 28l1-3 1 3M6 27.500l.8-2.500.9 2.500M26 27.500l.8-2.500.9 2.500M29 28l1-3 1 3" fill="#8be06d"/>'
ZAP = """<defs><radialGradient id="z"><stop stop-color="#d9b3ff" stop-opacity=".95"/><stop offset="1" stop-color="#7a3cff" stop-opacity="0"/></radialGradient></defs><circle cx="15" cy="17" r="14.500" fill="url(#z)"/><path d="M15 0v4" stroke="#8d97a8" stroke-width="1.200"/><path d="M6 8c0-3 4-5 9-5s9 2 9 5z" fill="#2c3340"/><rect x="7.500" y="8" width="15" height="17" fill="#1c1240"/><rect x="5.500" y="25" width="19" height="4" rx="1.500" fill="#2c3340"/>"""
BARS = '<path d="M8.500 8v17M12 8v17M15 8v17M18 8v17M21.500 8v17" stroke="#aab4c6" stroke-width=".7"/><path d="M27 7l-3 4.500 2.500.3-3.500 5 6.500-6-2.600-.3L29.500 7z" fill="#ffe14d"/>'
CAB = """<defs><linearGradient id="a" x1="0" x2="1"><stop stop-color="#ff4f8b"/><stop offset="1" stop-color="#c21f68"/></linearGradient></defs><path d="M6 1h20l1 7-2 9 2.500 4V32h-23V21L7 17 5 8z" fill="url(#a)"/><path d="M7 1.800h18l.6 4.200H6.400z" fill="#ffe14d"/><rect x="7.500" y="7" width="17" height="11.500" rx="1" fill="#120a2a"/><path d="M6 21l1.500-2.500h17L26 21v3H6z" fill="#3a2b66"/><circle cx="19" cy="21.500" r="1.100" fill="#4be07a"/><circle cx="22" cy="21.500" r="1.100" fill="#38c8ff"/><path d="M11 22v-3" stroke="#dfe5ee" stroke-width="1"/><circle cx="11" cy="18.500" r="1.500" fill="#ff3048"/><rect x="12" y="26" width="8" height="4" rx=".6" fill="#7d1145"/><path d="M14 28h4" stroke="#ffe14d" stroke-width=".8"/>"""
CAST = '<path d="M10 9h12M10 24.500h5" stroke="#b4622a" stroke-width="1.100" stroke-linecap="round"/>'
CASTLE = '<ellipse cx="16" cy="29.500" rx="16" ry="2.700" fill="#f2cf8a"/>'
SHIRTS = """<path d="M.8 31.500c0-5.500 2.500-8.500 7-9.300l1.700 2.500 1.700-2.500c2.500.4 4 1.600 4.800 3.500c.8-1.900 2.300-3.100 4.800-3.500l1.700 2.500 1.700-2.500c4.500.8 7 3.800 7 9.300z" fill="#ff5a5f"/><path d="M16 25.700v5.800" stroke="#b92c3c" stroke-width="1"/><g fill="#ffe06a"><circle cx="4.500" cy="27" r="1.200"/><circle cx="9.800" cy="29" r="1.200"/><circle cx="13.500" cy="26" r="1"/><circle cx="19" cy="27.500" r="1.200"/><circle cx="24" cy="29" r="1.200"/><circle cx="28" cy="26.500" r="1.200"/></g><g fill="#7fe3ee"><circle cx="6.500" cy="30" r=".8"/><circle cx="21.500" cy="25.800" r=".8"/><circle cx="26.500" cy="30.500" r=".7"/></g>"""
def tophat(x, k, c): return f'<g transform="translate({x} 0) scale({k})"><path d="M2 7.500C2.500 2.500 5 1 8 1s5.500 1.500 6 6.500z" fill="{c}"/><ellipse cx="8" cy="7.600" rx="7.600" ry="1.700" fill="{c}"/><path d="M2.200 5.800h11.600l.2 1.300H2z" fill="#fff" opacity=".85"/></g>'
RACK = """<path d="M8 6.500h15" stroke="#444b5b" stroke-width="1"/><rect x="8.500" y="1.500" width="7" height="4.600" rx=".8" fill="#c97b2b"/><path d="M12 1.500v4.600" stroke="#8a4b22" stroke-width=".7"/><rect x="16.500" y="2.700" width="5.500" height="3.400" rx=".7" fill="#e8543f"/><path d="M5 1.800c6-1.800 15-1.800 20-.2" stroke="#19d3c5" stroke-width="1.500" stroke-linecap="round"/>"""
MOWER = """<path d="M22 13l8-9" stroke="#2c3340" stroke-width="1.700" stroke-linecap="round"/><path d="M27.500 3l4 2.500" stroke="#2c3340" stroke-width="2" stroke-linecap="round"/><path d="M4 17c1-4 4-6 9-6h8c3 0 5 2 5.500 6v5H4z" fill="#e23b32"/><path d="M4 17c1-4 4-6 9-6h8c2 0 3.500 1 4.500 2.500H12c-3 0-5.500 1.200-8 3.500z" fill="#ff7a68"/><rect x="11" y="6.500" width="9" height="6" rx="1.500" fill="#3c4356"/><path d="M12.500 8h6M12.500 10h6" stroke="#8d97a8" stroke-width=".8"/><circle cx="10" cy="17" r="2" fill="#ffe14d"/><circle cx="17" cy="17" r="2" fill="#ffe14d"/><circle cx="9.500" cy="17.200" r=".9" fill="#2b0a0a"/><circle cx="16.500" cy="17.200" r=".9" fill="#2b0a0a"/><path d="M7.500 14.200l4 1M19.500 14.200l-4 1" stroke="#2b0a0a" stroke-width="1.100" stroke-linecap="round"/><path d="M2 22h26l-1 3H3z" fill="#59626f"/><path d="M4 22l1.200 2.300L6.500 22l1.300 2.300L9 22l1.300 2.300 1.200-2.300 1.300 2.300L14 22l1.300 2.300 1.200-2.300 1.300 2.300L19 22l1.300 2.300 1.200-2.300 1.300 2.300L24 22" fill="#fff"/><circle cx="7" cy="27" r="3" fill="#23232b"/><circle cx="7" cy="27" r="1.200" fill="#ffd23f"/><circle cx="23.500" cy="26.500" r="3.700" fill="#23232b"/><circle cx="23.500" cy="26.500" r="1.500" fill="#ffd23f"/>"""
CLIP = '<path d="M2.500 24l-2-2M1.500 27l-2.500.3M3 21l-.8-2.300" stroke="#6ddc55" stroke-width="1.200" stroke-linecap="round"/>'
VISOR = """<path d="M7 9.500C8 5 11 3 16 3s8.500 2 9.300 6.500l-1.500 1.300c-2-1.800-4.500-2.500-7.800-2.500s-5.800.7-7.700 2.500z" fill="#ff7ab8"/><path d="M4 12.500c1.500-3 6-4.500 12-4.500s10.500 1.500 12 4.500c-3-1.300-7-1.800-12-1.800S7 11.200 4 12.500z" fill="#e0488f"/>"""
SQUIRT = '<path d="M9 12.500c-2 .3-3.500-.3-5-1.300M8.700 14c-2 1-4 1-6 .5" stroke="#fff" stroke-width="1.300" stroke-linecap="round" fill="none"/>'
DETECT = """<path d="M20 12l8.500 14.500" stroke="#59626f" stroke-width="1.500" stroke-linecap="round"/><path d="M19 10.500l3 5" stroke="#23232b" stroke-width="2.800" stroke-linecap="round"/><ellipse cx="28" cy="28.300" rx="4.500" ry="1.900" fill="#2c3340"/><ellipse cx="28" cy="28" rx="2.500" ry=".9" fill="#ffd23f"/><path d="M23.500 24.500q-1.500 1.500-1.700 3.200M32 24q.8 1 .9 2" stroke="#ff4f4f" stroke-width=".9" fill="none"/>"""
BEACH = '<path d="M0 29c6-2 26-2 32 0v3H0z" fill="#f2cf8a"/>'
SOOT = """<g fill="#1d1a22" opacity=".75"><ellipse cx="10.500" cy="22" rx="2.600" ry="1.600"/><ellipse cx="21" cy="17.500" rx="2" ry="1.500"/><circle cx="17.500" cy="11.500" r="1.500"/></g><path d="M7 7l-1.500-3M11 5l-.5-3.500M16 4.300V.8M20.500 5l1-3.300M24.200 7.300l2-2.800" stroke="#2b2028" stroke-width="1.700" stroke-linecap="round"/><path d="M9 2.500q1-1.500 0-3M22.500 2q1-1.500 0-3" stroke="#aab4c0" stroke-width="1" fill="none" stroke-linecap="round"/>"""
CART = """<path d="M5 6h19l2.500 2H3z" fill="#fff6e2"/><path d="M3 8h23.500v1.300H3z" fill="#e8543f"/><path d="M6 9v9M23 9l3 9" stroke="#dfe5ee" stroke-width="1.300"/><path d="M2.500 18H18l1.500 4h3l1.500-5h4.500c1.500 1 2.300 3 2.500 6v3H2z" fill="#38b36a"/><path d="M2.500 18H18l.6 1.500H2.400z" fill="#8be0ac"/><rect x="0" y="9" width="4" height="13" rx="1.200" fill="#7a4a26"/><path d="M1 9L.3 4M2.300 9V3.500M3.300 9l1-4.500" stroke="#c3cad6" stroke-width=".9"/><circle cx="8" cy="26.500" r="3.800" fill="#23232b"/><circle cx="8" cy="26.500" r="1.600" fill="#dfe5ee"/><circle cx="24.500" cy="26.500" r="3.800" fill="#23232b"/><circle cx="24.500" cy="26.500" r="1.600" fill="#dfe5ee"/><circle cx="30" cy="20.500" r="1" fill="#ffe14d"/>"""
MASK = '<path d="M9.300 11.800h9.200v2.900c-1.500.7-3 .6-4.600-.4-1.600 1-3.100 1.100-4.600.4z" fill="#1d1a22"/><circle cx="11.800" cy="13.100" r=".7" fill="#fff"/><circle cx="16" cy="13.100" r=".7" fill="#fff"/>'
IDEAS = {
    'bug-zapper': [ZAP, ('269b-neon', 9.300, 10.500, .36, 0), BARS, ('summer/mosquito', 21, 0, .32, 0), ('summer/mosquito', 23, 17, .28, 30)],
    'arcade-overlord': [CAB, ('1f47e', 10.500, 7.300, .34, 0)],
    'forecast': [('1f4dc', 0, 0, 1, 0, None), '<rect x="9" y="6.500" width="13.500" height="19" rx="1" fill="#fff3dc"/>', ('summer/sun-with-face', 9.700, 7, .38, 0), '<path d="M10.500 21.200h9M10.500 23.500h6" stroke="#b4622a" stroke-width="1.200" stroke-linecap="round"/>', ('summer/sun-behind-cloud', 18.500, 17, .42, 0)],
    'sandcastle-kaiju': [CASTLE, ('summer/castle', -1, 13.500, .52, -9, [('all', 38, .9, 1.050)]), ('1f996-kaiju', 8.500, -1, .9, 0), ('summer/castle', 21, 21, .33, 12, [('all', 38, .9, 1.050)])],
    'family-reunion': [('1f465', 0, -1.500, 1, 0), SHIRTS, tophat(.8, .92, '#f2c879'), tophat(16.500, .92, '#f2c879')],
    'road-tripper': ['<g transform="translate(1.500 6.200)">' + RACK + '</g>', ('summer/minibus', 0, 2.500, 1, 0, [((240, 320), 24, 1, 1.050)]), ('23f1', 17.500, 18, .42, 0)],
    'space-camper': [GRASS, ('summer/tent', 11.500, 7, .68, 0, [((70, 170), 24, 1, 1.050)]), ('1f9d1-200d-1f680', -3, 7, .76, 0)],
    'lawn-mech': [GRASS, MOWER, CLIP],
    'carnival-hunter': [STAND.replace('#ffd21f', '#e23b3b').replace('#ffe886', '#ff8d86'), ('1f3af', 5.500, 7.500, .6, 0), TABLE.replace('#c98343', '#3a6ed0').replace('#eab273', '#7fb0ff').replace('#9a5f2a', '#24499a'), ('summer/teddy-bear', 20, 13.500, .36, 0)],
    'sunscreen-mom': [('1f926-200d-2640', -.5, 3, .9, 0), '<g transform="translate(-1.800 0) scale(1.020)">' + VISOR + '</g>', ('summer/lotion-bottle', 19.500, 13.500, .52, 12, [((330, 30), 40, 1.200, 1)])],
    'metal-detector': [BEACH, ('summer/old-man', -1, 4, .74, 0), ('summer/headphone', -.9, 1.500, .73, 0), DETECT, ('1fa99', 21.500, 26, .2, 0)],
    'firework-uncle': [('summer/man-bald', 0, 4, .88, 0), SOOT, ('summer/firecracker', 18.500, 14.500, .5, 0)],
    'golf-cart-bandit': [('summer/person-bald', 7.500, 5.200, .4, 0), MASK, CART],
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
