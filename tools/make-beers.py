#!/usr/bin/env python3
"""Builds the Tavern's beer mugs and gauntlet from the game's own icon set (Fluent Emoji, MIT, see emoji/LICENSE).

  python3 tools/make-beers.py

Writes emoji/beer/:
  foam-back.svg, glass.svg, foam-top.svg, shine.svg   the 🍺 mug (emoji/1f37a.svg) taken apart in layers
  beer-<id>.svg                                       the beer inside, one per beer on tap (BEERS in beers.js,
                                                      read with node). Shire IPA (ipa) is the original color;
                                                      the others keep its shading, recolored with their `pal`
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
    out = subprocess.check_output(['node', '-e', "process.stdout.write(JSON.stringify(require('./beers.js').BEERS))"], cwd=ROOT)
    return {b['id']: b['pal'] for b in json.loads(out) if b.get('pal')}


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
    files['gauntlet'] = recolor(open(os.path.join(EMOJI, '1f9e4.svg')).read(), IRON, .08, .8)
    for name, text in files.items():
        with open(os.path.join(OUT, name + '.svg'), 'w') as f:
            f.write(text)
    print('wrote', len(files), 'files to emoji/beer/')


if __name__ == '__main__':
    main()
