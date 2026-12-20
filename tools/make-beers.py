#!/usr/bin/env python3
"""Builds the Tavern's beer mugs and gauntlet from the game's own icon set (Fluent Emoji, MIT, see emoji/LICENSE).

  python3 tools/make-beers.py

Writes emoji/beer/:
  foam-back.svg, glass.svg, foam-top.svg, shine.svg   the 🍺 mug (emoji/1f37a.svg) taken apart in layers
  beer-<id>.svg                                       the beer inside, one per beer on tap (BEERS in beers.js,
                                                      read with node). Shire IPA (ipa) is the original color;
                                                      the others keep its shading, recolored with their `pal`
  top-<kind>.svg                                      what floats on a hot chocolate (TOPS below, our own drawings)
  gauntlet.svg                                        the 🧤 (emoji/1f9e4.svg) recolored iron and gold
The app stacks the layers and cuts the beer off at its level as it drains (mugHtml in app.js).
Nothing here runs in the game; run it again after changing a color below.
"""
import json
import os
import re
import subprocess

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
EMOJI = os.path.join(ROOT, 'emoji')
OUT = os.path.join(EMOJI, 'beer')

# each beer's `pal` in beers.js: dark to light, mapped onto the lightness of the original beer's colors
def beers():
    out = subprocess.check_output(['node', '-e', "process.stdout.write(JSON.stringify([].concat(require('./beers.js').BEERS,require('./beers.js').COCOAS)))"], cwd=ROOT)
    return {b['id']: b['pal'] for b in json.loads(out) if b.get('pal')}


# Toppings for the hot chocolates (COCOAS in beers.js), on the mug's own 32 x 32 grid. The surface of a full mug is at y = 9;
# the app slides the topping down as the mug drains.
def cream(a, b, c):
    return (f'<path fill="{c}" d="M4 10.6c-.6-2.4 1-3.9 2.7-3.9c.2-2.1 2-3.2 3.7-2.8c.6-1.5 1.6-2.5 2.9-2.7c-.2 1 .5 1.8 1.4 2.5c.7.5 1.1 1.1 1.2 1.8c1.7-.2 3 .9 3.1 2.4c1.9.1 3.2 1.4 2.8 2.7z"/>'
            f'<path fill="{b}" d="M4.6 10c-.2-1.8 1-2.8 2.5-2.8c.2-1.9 1.800-2.9 3.500-2.500c.6-1.300 1.200-2.100 2-2.500c0 1 .6 1.700 1.500 2.300c.7.500.9 1.100.9 1.900c1.700-.2 2.900.8 2.900 2.100c1.500.1 2.600.700 2.800 1.500z"/>'
            f'<path fill="none" stroke="{a}" stroke-width="1" stroke-linecap="round" d="M6.600 8.700c2.500.9 6 .7 8.800-.6M9.700 6.100c1.500.6 3.200.4 4.700-.4"/>')


WHITE = cream('#e2d6cf', '#fffdf8', '#d3c4bd')
def mallow(x, y, t, c='#fffdf8', d='#dccfc8'):
    return f'<g transform="translate({x} {y}) rotate({t})"><rect x="-2.700" y="-2.400" width="5.400" height="5" rx="1.500" fill="{d}"/><rect x="-2.700" y="-2.400" width="5.400" height="4" rx="1.500" fill="{c}"/></g>'
STICK = '<path stroke="{0}" stroke-width="2.200" stroke-linecap="round" d="M16.500 9L20.500 1.800"/><path stroke="{1}" stroke-width=".8" stroke-linecap="round" d="M16.200 8.700L20.100 1.700"/>'
TOPS = {
    'cream': WHITE + '<g fill="#6b3420"><circle cx="8.500" cy="7.600" r=".5"/><circle cx="11.500" cy="5" r=".5"/><circle cx="14" cy="7.300" r=".5"/><circle cx="17" cy="8.400" r=".5"/></g>',
    'marsh': mallow(7, 8.600, -14) + mallow(18.600, 8.600, 16) + mallow(12.700, 8.800, 4) + mallow(10, 5, 10) + mallow(15.700, 5.100, -12),
    'cane': '<path fill="none" stroke="#fffaf5" stroke-width="2.600" stroke-linecap="round" d="M15.500 8V4.200a2.700 2.700 0 0 1 5.400 0v.9"/><path fill="none" stroke="#d81f2c" stroke-width="2.600" stroke-dasharray="1.500 1.500" d="M15.500 8V4.200a2.700 2.700 0 0 1 5.400 0v.9"/>' + cream('#e2d6cf', '#fffdf8', '#d3c4bd'),
    'ginger': '<g fill="#b8692a"><circle cx="16.800" cy="3.400" r="2.500"/><path d="M14.200 5.800h5.200a1 1 0 0 1 0 2h-.8V10h-3.600V7.800h-.8a1 1 0 0 1 0-2"/></g><g fill="#fff"><circle cx="15.900" cy="3" r=".42"/><circle cx="17.700" cy="3" r=".42"/></g><path fill="none" stroke="#fff" stroke-width=".5" stroke-linecap="round" d="M15.800 4.200q1 .8 2 0"/>' + '<g transform="translate(-.6 4.600) scale(1 .56)">' + WHITE + '</g>',
    'chili': WHITE + '<path fill="#d3201a" d="M10.500 5.600c2.600 1.800 5.800 1.500 8.300-1.200c.5 3.400-2.200 5.300-5 4.900c-2-.3-3.300-1.800-3.300-3.700"/><path fill="none" stroke="#2f8a3a" stroke-width="1.100" stroke-linecap="round" d="M10.800 5.800q-1.300-.8-1.200-2.200"/>',
    'cinnamon': STICK.format('#8a4a1e', '#c98548') + WHITE + '<g fill="#a8622c"><circle cx="8.500" cy="7.800" r=".45"/><circle cx="11" cy="6" r=".45"/><circle cx="13.500" cy="7.800" r=".45"/></g>',
    'caramel': WHITE + '<path fill="none" stroke="#c9760e" stroke-width="1.100" stroke-linecap="round" stroke-linejoin="round" d="M6.500 8.800l2.300-2l1.700 2.300l2.100-4.200l2 4l2-2l2 2.300"/>',
    'plum': cream('#d99be6', '#f7d8ff', '#c98ad8') + '<circle cx="12.800" cy="3.400" r="2" fill="#7a2c96"/><circle cx="12.200" cy="2.800" r=".6" fill="#d9a4ea"/>',
    'star': WHITE + '<path fill="#f2b705" stroke="#b87a00" stroke-width=".4" stroke-linejoin="round" d="M13 .8l1.400 2.900l3.200.4l-2.300 2.200l.6 3.100L13 7.900l-2.900 1.500l.6-3.100l-2.300-2.200l3.200-.4z"/>',
    'holly': WHITE + '<path fill="#1f7a3c" d="M12.700 6.200C10.500 7.400 8.400 6.600 7.400 4.400c2.300-.8 4.400-.2 5.300 1.800m.6 0c2.200 1.200 4.300.4 5.300-1.800c-2.300-.8-4.400-.2-5.300 1.800"/><g fill="#d81f2c"><circle cx="12" cy="6.600" r="1.100"/><circle cx="14" cy="6.600" r="1.100"/><circle cx="13" cy="5" r="1.100"/></g>',
    'coal': mallow(7, 8.600, -14, '#3c3638', '#1c181a') + mallow(18.600, 8.600, 16, '#3c3638', '#1c181a') + mallow(12.800, 8.800, 4, '#4a4446', '#221e20') + mallow(10.200, 5, 18, '#4a4446', '#221e20') + mallow(15.600, 5.100, -20, '#3c3638', '#1c181a'),
}
TOPS.update({
    'lemon': STICK.format('#8a4a1e', '#c98548').replace('16.500 9', '8.500 10').replace('20.500 1.800', '5 1.600').replace('16.200 8.700', '8.200 9.700').replace('20.100 1.700', '4.800 1.800') + '<g transform="translate(16 6.4)"><circle r="3.600" fill="#e8b40c"/><circle r="2.900" fill="#fff6d8"/><circle r="2.500" fill="#ffd83a"/><path stroke="#fff6d8" stroke-width=".5" d="M-2.500 0h5M-1.250 -2.200l2.500 4.400M1.250 -2.200l-2.500 4.400"/></g>',
    'nutmeg': WHITE + '<g fill="#9a5a24">' + ''.join(f'<circle cx="{x}" cy="{y}" r=".55"/>' for x, y in ((7.500, 8), (9.500, 6.800), (11, 5), (12.800, 6.800), (13.500, 4), (15.500, 6.200), (17.500, 8.200), (11.500, 8.600))) + '</g>',
    'cranberry': '<g transform="translate(17.5 6)"><circle r="3.600" fill="#e8700c"/><circle r="2.900" fill="#fff6d8"/><circle r="2.500" fill="#ff9a2e"/><path stroke="#fff6d8" stroke-width=".5" d="M-2.500 0h5M-1.250 -2.200l2.500 4.400M1.250 -2.200l-2.500 4.400"/></g>' + ''.join(f'<circle cx="{x}" cy="{y}" r="2" fill="#b00c24"/><circle cx="{x - .6}" cy="{y - .6}" r=".6" fill="#ff9aa4"/>' for x, y in ((6.500, 8.600), (10.400, 8.800), (8.600, 5.800))),
    'toffee': WHITE + ''.join(f'<g transform="translate({x} {y}) rotate({t})"><rect x="-1.800" y="-1.500" width="3.600" height="3" rx=".5" fill="#8a4a0c"/><rect x="-1.800" y="-1.500" width="3.600" height="2.200" rx=".5" fill="#d98a26"/></g>' for x, y, t in ((8.500, 6.800, -18), (13, 3.600, 12), (16.800, 7, 24))),
    'fudge': cream('#4a2416', '#8a5236', '#3a1a0e') + ''.join(f'<g transform="translate({x} {y}) rotate({t})"><rect x="-2.200" y="-1.900" width="4.400" height="3.800" rx=".4" fill="#1e0c06"/><rect x="-2.200" y="-1.900" width="4.400" height="2.600" rx=".4" fill="#4a2212"/></g>' for x, y, t in ((9.500, 5, -14), (15.500, 5, 16))),
})
TOPS['apple'] = ('<path stroke="#e8c48a" stroke-width="1.100" stroke-linecap="round" d="M13.400 4L15.800 -.400" transform="translate(0 1)"/>'
    '<path fill="#8e0a12" d="M13 4.600c2.200-1.500 5.600-.4 5.600 2.800c0 2-.9 3.700-2 4.600H9.400c-1.100-.9-2-2.600-2-4.600c0-3.200 3.400-4.300 5.600-2.800"/><path fill="#e01f28" d="M13 5c2-1.300 4.900-.4 4.900 2.300c0 1.700-.7 3-1.600 3.800H9.700c-.9-.8-1.600-2.100-1.600-3.800C8.100 4.600 11 3.700 13 5"/>'
    '<path fill="none" stroke="#ffb3a8" stroke-width=".9" stroke-linecap="round" d="M9.500 8.200q-.1-1.500 1.100-2"/>')
TOPS['caramel'] += '<g fill="#fff" stroke="#c9b8a8" stroke-width=".2">' + ''.join(f'<rect x="{x}" y="{y}" width=".9" height=".9"/>' for x, y in ((8, 6), (12, 3.600), (15, 5.200), (17.500, 7))) + '</g>'
TOPS['cane'] += '<g fill="#ffe27a">' + ''.join(f'<path d="M{x} {y - 1.300}l.4 .9l.9 .4l-.9 .4l-.4 .9l-.4-.9l-.9-.4l.9-.4z"/>' for x, y in ((7, 4), (11, 6.500), (23.500, 4.500))) + '</g>'
USED = set(json.loads(subprocess.check_output(['node', '-e', "process.stdout.write(JSON.stringify(require('./beers.js').COCOAS.map(c=>c.top)))"], cwd=ROOT)))
IRON = ['#4a2e0a', '#a87420', '#f0c050', '#fff6cc']           # the gauntlet
# the gradients that paint the beer and its bubbles in 1f37a.svg
BEER_FILLS = ['iTqPdDc', 'ir8EDId', 'iZVjFdc', 'indvg8M', 'iYwAKMd', 'ijw5b2c', 'ih05Kmd', 'iZbGmUb', 'i6n5Kud', 'ihRsYFd', 'iciN6Eb']


def rgb(c):
    c = c.lstrip('#')
    return [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def hexc(v):
    return '#' + ''.join('%02X' % max(0, min(255, round(x * 255))) for x in v)


def ramp(pal, lum, lo, hi):
    pts = [rgb(c) for c in pal]
    x = max(0.0, min(1.0, (lum - lo) / (hi - lo))) * (len(pts) - 1)
    i = min(int(x), len(pts) - 2)
    f = x - i
    return [pts[i][k] * (1 - f) + pts[i + 1][k] * f for k in range(3)]


def lum(c):
    r, g, b = rgb(c)
    return .3 * r + .59 * g + .11 * b


def recolor(text, pal, lo, hi):
    return re.sub(r'(stop-color|fill|stroke)="(#[0-9A-Fa-f]{6})"', lambda m: '%s="%s"' % (m.group(1), hexc(ramp(pal, lum(m.group(2)), lo, hi))), text)


def parts(svg):
    body = svg[svg.index('<g fill="none">') + 15:svg.index('<defs>')]
    defs = svg[svg.index('<defs>') + 6:svg.index('</defs>')]
    return re.findall(r'<path[^>]*/>|<g filter[^>]*>.*?</g>', body), defs


def doc(els, defs):
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><g fill="none">' + ''.join(els) + '<defs>' + defs + '</defs></g></svg>\n'


def main():
    os.makedirs(OUT, exist_ok=True)
    els, defs = parts(open(os.path.join(EMOJI, '1f37a.svg')).read())
    assert len(els) == 24, 'the 🍺 artwork changed: check the layer split below'
    files = {
        'foam-back': doc(els[0:2], defs),       # the two puffs of foam behind the mug
        'glass': doc(els[2:6], defs),           # the mug and its handle
        'foam-top': doc(els[16:21], defs),      # the head of foam over the rim
        'shine': doc(els[22:24], defs),         # the light on the handle
        'beer-ipa': doc(els[6:16] + [els[21]], defs),
    }
    for k, pal in beers().items():
        d = defs
        for gid in BEER_FILLS:
            m = re.search(r'<(linear|radial)Gradient id="%s".*?</\1Gradient>' % gid, d, re.S)
            if m:
                d = d.replace(m.group(0), recolor(m.group(0), pal, .35, .95))
        files['beer-' + k] = doc(els[6:16] + [els[21]], d)
    for k, art in TOPS.items():
        if k not in USED:
            continue
        files['top-' + k] = doc([art], '')
    files['gauntlet'] = recolor(open(os.path.join(EMOJI, '1f9e4.svg')).read(), IRON, .08, .8)
    for name, text in files.items():
        with open(os.path.join(OUT, name + '.svg'), 'w') as f:
            f.write(text)
    print('wrote', len(files), 'files to emoji/beer/')


if __name__ == '__main__':
    main()
