#!/usr/bin/env python3
"""Trophies made from the game's own Fluent icons, cast in metal and stood on a small plinth.

    python3 tools/make-trophies.py

- Arcade high scores: the zombie (emoji/1f9df.svg) and beer mug (emoji/1f37a.svg) in gold, silver and bronze:
  emoji/trophy-zombie-*.svg, emoji/trophy-beer-*.svg. Magic Labyrinth: the Minotaur. Grand Pip Falls: a playing card with one
  grand pip, the ace of spades (emoji/gp-ace.svg, our own drawing): emoji/trophy-ace-*.svg.
- The Summer Tournament (Dec 23): the sun in gold, silver and bronze: emoji/trophy-sun-*.svg.
- The New Year's Eve Tournament (Dec 31): two clinking champagne glasses in gold, silver and bronze: emoji/trophy-toast-*.svg.
- The year's leaderboard (Dec 18): that year's Chinese zodiac animal in gold, silver and bronze:
  emoji/trophy-<animal>-*.svg (trophy-horse-gold.svg for 2026, trophy-goat-*.svg for 2027 ...).
- The month's leaderboard (Dec 18): one trophy, the month's star sign on a medallion, in SIGN_COLOR:
  emoji/trophy-<sign>.svg (trophy-capricorn.svg for January ...), sources in emoji/zodiac/.
- The thank-you for playing in the 2026 Christmas Tournament (Dec 23): a lump of coal with '26 on it, one color:
  emoji/trophy-coal.svg, from emoji/1faa8.svg.
  emoji/trophy-sign-options.svg shows one sign in every color in SIGN_COLORS, to choose from.
Every color in an icon is swapped for the metal's shade of the same brightness. Run it again after
changing an icon. The Christmas tree trophies (trophy-xmas-*) are not made here.
"""
import os, re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'emoji')
SOURCES = {'zombie': '1f9df', 'beer': '1f37a', 'minotaur': '1f402',
           'ace': 'gp-ace',  # Grand Pip Falls (Dec 31): a playing card, the ace of spades, drawn for the game
           'toast': '1f942',  # the 2026 New Year's Eve Tournament: two champagne glasses clinking (Fluent's clinking glasses)
           'sun': 'su-sun',  # the Summer Tournament (from tools/make-summer.py)
           # the Chinese zodiac, in order from the rat (2020, 2032 ...): app.js YEAR_ANIMALS has the same order
           'rat': '1f400', 'ox': 'zodiac/ox', 'tiger': '1f405', 'rabbit': '1f407', 'dragon': '1f409', 'snake': '1f40d',
           'horse': '1f40e', 'goat': '1f410', 'monkey': '1f412', 'rooster': '1f413', 'dog': '1f415', 'pig': '1f416'}
# the star signs, January to December by the sign that covers most of the month: app.js MONTH_SIGNS has the same order
SIGNS = ['capricorn', 'aquarius', 'pisces', 'aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius']
# the month's trophy: one color for every month. Ruston picked amethyst (Dec 18)
SIGN_COLORS = {
    'amethyst': ('#2e1760', '#8a5cd6', '#efe4ff'),
    'midnight': ('#0b1433', '#2d4c9e', '#ffe9a6'),
    'rosegold': ('#5a2a24', '#d38b78', '#ffe3d8'),
    'crystal': ('#26485a', '#8fd0e6', '#f4fdff'),
}
SIGN_COLOR = 'amethyst'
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
    if kind == 'toast': place = 'translate(4.6 2.8) scale(.72)'       # the glasses' feet stand on the plinth
    pre = 't' + kind + metal[0]                     # ids of their own, in case two trophies ever share a page inline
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


def glyph(sign):
    """the white glyph of a Fluent star sign (its paths, or the shapes its light layer uses)"""
    svg = open(os.path.join(ROOT, 'zodiac', sign + '.svg'), encoding='utf8').read()
    ds = re.findall(r'<path fill="#FCF2FF" d="([^"]+)"', svg)
    m = re.search(r'<g fill="#FCF2FF"[^>]*>(.*?)</g>', svg)
    if m:
        for ref in re.findall(r'href="#([^"]+)"', m.group(1)):
            ds += re.findall(r'<path id="%s" d="([^"]+)"' % re.escape(ref), svg)
    if not ds:
        raise SystemExit('no glyph in ' + sign)
    return ds


def medal(sign, color):
    """a medallion with the sign on it, on a short stem and the same plinth as the other trophies"""
    d, m, l = SIGN_COLORS[color]
    g = ''.join(f'<path d="{x}"/>' for x in glyph(sign))
    # the glyphs sit in the emoji's 28px tile (about 4..28); shrink them into the disc (center 16, 11.6; radius 9.6)
    gt = 'translate(16 11.6) scale(.5) translate(-16.4 -16)'
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
            f'<path fill="{d}" d="M14 20.2h4l.6 3.4h-5.2z"/>'
            f'<circle cx="16" cy="11.6" r="10.2" fill="{d}"/>'
            f'<circle cx="16" cy="11.6" r="9.4" fill="{m}"/>'
            f'<circle cx="16" cy="11.6" r="7.6" fill="none" stroke="{l}" stroke-opacity=".45" stroke-width=".5"/>'
            f'<path fill="{l}" fill-opacity=".35" d="M8.2 7.6a9.4 9.4 0 0 1 13.6-3.6a8.4 8.4 0 0 0-12.6 4.6z"/>'
            f'<g transform="translate(.45 .55)"><g transform="{gt}" fill="{d}" fill-opacity=".75">{g}</g></g>'
            f'<g transform="{gt}" fill="{l}">{g}</g>'
            '<path fill="#2a1709" d="M7 31.4h18l-1.3-5.6H8.3z"/>'
            '<path fill="#4a2c16" d="M8.3 25.8h15.4l-.5-2.2H8.8z"/>'
            f'<rect x="11.5" y="27.2" width="9" height="2.6" rx=".6" fill="{m}"/>'
            f'<rect x="11.5" y="27.2" width="9" height=".8" rx=".4" fill="{l}"/>'
            '</svg>')


# '26, drawn as lines so it looks the same everywhere
TWENTY_SIX = 'M12.9 9.1l-.35 1.3M14.3 10.3q.1-1.5 1.5-1.5q1.45 0 1.45 1.35q0 .9-.95 1.75l-2 1.95h3.1M21.2 9q-2.3.5-2.45 3.15M18.75 12.3a1.4 1.5 0 1 0 2.8 0a1.4 1.5 0 1 0-2.8 0'


def coal():
    METALS['coal'] = ('#08080b', '#33333d', '#a9aebd')
    SOURCES['coal'] = '1faa8'
    svg = build('coal', 'coal')
    del METALS['coal'], SOURCES['coal']
    svg = re.sub(r'fill="#08080b"( d="M9\.6 23\.6)', r'fill="#4a3a18"\1', svg)
    svg = svg.replace('translate(4.6 -.4)', 'translate(4.6 .75)')  # down onto the stand
    # the plate stays brass
    svg = re.sub(r'(rx="\.6" fill=")#33333d', r'\1#e0b84a', svg)
    svg = re.sub(r'(rx="\.4" fill=")#a9aebd', r'\1#fff0b0', svg)

    # '26 in black, pressed into the front face: shadow inside its top left edge, light caught on the bottom right one
    def line(dx, dy, color, width, opacity=1):
        return ('<path d="%s" transform="translate(%.2f %.2f) rotate(-3 17 11.5)" fill="none" stroke="%s" stroke-width="%s" stroke-opacity="%s"'
                ' stroke-linecap="round" stroke-linejoin="round"/>' % (TWENTY_SIX, dx - .9, dy + 2.05, color, width, opacity))
    number = [(.12, .14, '#eef1f8', 1.06, .5), (-.06, -.07, '#000', 1.08), (.07, .08, '#24242c', .78)]
    return svg.replace('</svg>', ''.join(line(*x) for x in number) + '</svg>')


open(os.path.join(ROOT, 'trophy-coal.svg'), 'w', encoding='utf8').write(coal())
print('wrote emoji/trophy-coal.svg')

for kind in SOURCES:
    for metal in METALS:
        out = os.path.join(ROOT, 'trophy-%s-%s.svg' % (kind, metal))
        open(out, 'w', encoding='utf8').write(build(kind, metal))
        print('wrote', os.path.relpath(out))

for sign in SIGNS:
    out = os.path.join(ROOT, 'trophy-%s.svg' % sign)
    open(out, 'w', encoding='utf8').write(medal(sign, SIGN_COLOR))
    print('wrote', os.path.relpath(out))
# the choices for the month's trophy, side by side (not used by the game)
inner = []
for i, c in enumerate(SIGN_COLORS):
    body = re.search(r'<svg[^>]*>(.*)</svg>', medal('capricorn', c), re.S).group(1)
    inner.append(f'<g transform="translate({i * 36} 0)">{body}</g>')
open(os.path.join(ROOT, 'trophy-sign-options.svg'), 'w', encoding='utf8').write(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {36 * len(SIGN_COLORS) - 4} 32">' + ''.join(inner) + '</svg>')
