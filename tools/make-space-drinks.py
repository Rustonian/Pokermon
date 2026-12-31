#!/usr/bin/env python3
"""Builds the Space Bar's drinks from the Fluent Emoji glasses (MIT, see emoji/LICENSE).

  python3 tools/make-space-drinks.py

Reads emoji/1f379.svg (tropical drink), 1f943.svg (tumbler) and 1f378.svg (cocktail glass), takes each apart, and writes to emoji/beer/:
  <glass>-back.svg    the empty glass behind the drink          (glass: mock, whis, mart)
  <glass>-front.svg   what sits in front of it: straw, olive, the light on the glass
  whis-ice.svg        the ice, which sinks as the whiskey goes down
  beer-<id>.svg       the drink itself, one per SPACE_DRINKS in space.js, recolored with its `pal`
The New Year's Eve drinks (NYE_DRINKS in beers.js) come out of the same glasses, plus a champagne flute drawn here (flut).
Beers at the Space Bar use the Tavern's mug (tools/make-beers.py). The app stacks the layers (mugHtml in app.js).
"""
import importlib.util
import json
import os
import re
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
EMOJI = os.path.join(ROOT, 'emoji')
OUT = os.path.join(EMOJI, 'beer')
spec = importlib.util.spec_from_file_location('mb', os.path.join(HERE, 'make-beers.py'))
mb = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mb)

# which pieces of each picture are the drink, the ice and the front; the rest is the empty glass
GLASS = {
    'mock': ('1f379', 30, [14, 15, 16, 17, 27, 28, 29], [], list(range(18, 27))),
    'whis': ('1f943', 12, [4, 5, 10], [6, 7, 8, 9], [11]),
    'mart': ('1f378', 35, list(range(10, 17)), [], list(range(17, 35))),
}


# the champagne flute, ours: drawn in the same glass colors as the cocktail glass
BOWL = 'M10.9 2.6C10.3 10.2 10.3 18.6 15 20.4V27.35H11.8C10.8 27.35 10 28.14 10 29.12V30.03H22V29.12C22 28.14 21.2 27.35 20.2 27.35H17V20.4C21.7 18.6 21.7 10.2 21.1 2.6C21.1 2.3 20.9 2 20.5 2H11.5C11.1 2 10.9 2.3 10.9 2.6Z'
WINE = 'M11.75 6.2H20.25C20.6 11.6 20.3 17.6 16.9 19.1C16.3 19.4 15.7 19.4 15.1 19.1C11.7 17.6 11.4 11.6 11.75 6.2Z'
FIZZ = [(14.2, 16.4, .5), (16.4, 14.6, .42), (15, 12.6, .5), (17.6, 11.6, .55), (13.6, 10.2, .45), (16.2, 9.2, .5), (18.4, 8.4, .4), (14.8, 7.6, .4), (17.2, 17, .4)]


def flute():
    svg = lambda body, defs: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><g fill="none">' + body + '<defs>' + defs + '</defs></g></svg>\n'
    back = svg(f'<path d="{BOWL}" fill="url(#a)"/><path d="{BOWL}" fill="url(#b)"/>',
               '<linearGradient id="a" x1="10" y1="16" x2="22" y2="16" gradientUnits="userSpaceOnUse"><stop stop-color="#8FC4E8"/><stop offset=".2" stop-color="#C4EEFF"/><stop offset=".75" stop-color="#B6E2FA"/><stop offset="1" stop-color="#93B4E2"/></linearGradient>'
               '<linearGradient id="b" x1="16" y1="20" x2="16" y2="30" gradientUnits="userSpaceOnUse"><stop stop-color="#A99BE0" stop-opacity="0"/><stop offset="1" stop-color="#A99BE0" stop-opacity=".75"/></linearGradient>')
    front = svg('<path d="M12.7 4.2C12.4 9.4 12.5 13.4 13.3 16" stroke="#fff" stroke-opacity=".7" stroke-width=".9" stroke-linecap="round"/><path d="M12.4 28.6H17" stroke="#fff" stroke-opacity=".55" stroke-width=".6" stroke-linecap="round"/>', '')
    return back, front


def bubbly(pal):
    fizz = ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{pal[3]}" fill-opacity=".9"/>' for x, y, r in FIZZ)
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><g fill="none">' f'<path d="{WINE}" fill="url(#w)"/><path d="{WINE}" fill="url(#e)"/><path d="M11.75 6.2H20.25L20.3 7.1H11.7Z" fill="{pal[3]}" fill-opacity=".85"/>{fizz}'
            f'<defs><linearGradient id="w" x1="16" y1="6" x2="16" y2="19.4" gradientUnits="userSpaceOnUse"><stop stop-color="{pal[2]}"/><stop offset="1" stop-color="{pal[1]}"/></linearGradient>'
            f'<linearGradient id="e" x1="11.4" y1="12" x2="20.6" y2="12" gradientUnits="userSpaceOnUse"><stop stop-color="{pal[0]}" stop-opacity=".55"/><stop offset=".25" stop-color="{pal[1]}" stop-opacity="0"/><stop offset=".8" stop-color="{pal[1]}" stop-opacity="0"/><stop offset="1" stop-color="{pal[0]}" stop-opacity=".5"/></linearGradient></defs></g></svg>\n')


def split(code, n):
    s = open(os.path.join(EMOJI, code + '.svg')).read()
    body = s[s.index('>', s.index('<svg')) + 1:s.index('<defs>')]
    defs = re.search(r'<defs>(.*)</defs>', s, re.S).group(1)
    els = re.findall(r'<(?:path|circle|rect|ellipse)[^>]*/>|<g filter[^>]*>.*?</g>', body, re.S)
    assert len(els) == n, f'the {code} artwork changed: check the split above'
    return els, defs


def doc(els, defs):
    """only the gradients and filters these pieces use"""
    body = ''.join(els)
    used = set(re.findall(r'url\(#([^)]+)\)', body))
    keep = [m.group(0) for m in re.finditer(r'<(linearGradient|radialGradient|filter) id="([^"]+)".*?</\1>', defs, re.S) if m.group(2) in used]
    return re.sub(r'>\s+<', '><', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><g fill="none">' + body + '<defs>' + ''.join(keep) + '</defs></g></svg>\n')


def main():
    sp = json.loads(subprocess.check_output(['node', '-e', "const s=require('./space.js'),b=require('./beers.js');process.stdout.write(JSON.stringify([s.SPACE_SECTIONS,s.SPACE_DRINKS.concat(b.NYE_DRINKS)]))"], cwd=ROOT))
    glass = {s['suit']: s['glass'] for s in sp[0]}
    files, drink = {}, {}
    files['flut-back'], files['flut-front'] = flute()
    for g, (code, n, liq, ice, front) in GLASS.items():
        els, defs = split(code, n)
        rest = [i for i in range(n) if i not in liq + ice + front]
        files[g + '-back'] = doc([els[i] for i in rest], defs)
        files[g + '-front'] = doc([els[i] for i in front], defs)
        if ice:
            files[g + '-ice'] = doc([els[i] for i in ice], defs)
        d = doc([els[i] for i in liq], defs)
        ls = [mb.lum(c) for c in re.findall(r'"(#[0-9A-Fa-f]{6})"', d)]
        drink[g] = (d, min(ls), max(ls))
    mug = open(os.path.join(OUT, 'beer-ipa.svg')).read()
    for b in sp[1]:
        g = b.get('glass') or glass[b['suit']]
        if g == 'flut':
            files['beer-' + b['id']] = bubbly(b['pal'])
        elif g == 'mug':
            files['beer-' + b['id']] = recolor_mug(mug, b['pal'])
        else:
            d, lo, hi = drink[g]
            files['beer-' + b['id']] = mb.recolor(d, b['pal'], lo - (hi - lo) * .25, hi)  # never quite the darkest shade
    for name, text in files.items():
        with open(os.path.join(OUT, name + '.svg'), 'w') as f:
            f.write(text)
    print('wrote', len(files), 'files to emoji/beer/')


def recolor_mug(d, pal):
    for gid in mb.BEER_FILLS:
        m = re.search(r'<(linear|radial)Gradient id="%s".*?</\1Gradient>' % gid, d, re.S)
        if m:
            d = d.replace(m.group(0), mb.recolor(m.group(0), pal, .35, .95))
    return d


if __name__ == '__main__':
    main()
