#!/usr/bin/env python3
"""Builds the Space Bar's drinks from the Fluent Emoji glasses (MIT, see emoji/LICENSE).

  python3 tools/make-space-drinks.py

Reads emoji/1f379.svg (tropical drink), 1f943.svg (tumbler) and 1f378.svg (cocktail glass), takes each apart, and writes to emoji/beer/:
  <glass>-back.svg    the empty glass behind the drink          (glass: mock, whis, mart)
  <glass>-front.svg   what sits in front of it: straw, olive, the light on the glass
  whis-ice.svg        the ice, which sinks as the whiskey goes down
  beer-<id>.svg       the drink itself, one per SPACE_DRINKS in space.js, recolored with its `pal`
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
    sp = json.loads(subprocess.check_output(['node', '-e', "const s=require('./space.js');process.stdout.write(JSON.stringify([s.SPACE_SECTIONS,s.SPACE_DRINKS]))"], cwd=ROOT))
    glass = {s['suit']: s['glass'] for s in sp[0]}
    files, drink = {}, {}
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
        g = glass[b['suit']]
        if g == 'mug':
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
