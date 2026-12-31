# The Sci-fi deck for the printer: 55 fronts and 55 backs in order, and a proof to print at home.  python3 tools/print-deck/space.py OUT
# Same card design, size and bleed as build.py. The backs are the deck's own purple, and say PLAYER or ACTIVITY so the piles can be sorted.
import sys, os, io, json, subprocess
OUT = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import build as B, base64
from PIL import Image
from playwright.sync_api import sync_playwright
C = json.loads(subprocess.check_output(['node', HERE + '/space.js']))
def back(kind):
    a, b, (c, d) = ('#6b5138', '#2c1f13', {'PLAYER': ('#5a38bd', '#150b3b'), 'ACTIVITY': ('#1f8a8c', '#06292e')}[kind]); return B.back('effect').replace(a, c).replace(b, d).replace('EFFECT', kind)
def act(a): return B.act(a).replace('#2a6fbd', '#1f8a8c').replace('#0d2f5c', '#06292e')
CSS = B.CSS + '.a .art{background:radial-gradient(circle at 50% 45%,#e2f8f6,#86cfcc)}.a .kd{color:#cdf2ef}'
jobs = [(f"{i:02d}-player-{B.slug(p['name'])}", B.player(p), 'PLAYER') for i, p in enumerate(C['players'], 1)]
jobs += [(f"{i:02d}-activity-{B.slug(a['name'])}" + (f"-{a['n']}" if a['n'] > 1 else ''), act(a), 'ACTIVITY') for i, a in enumerate(C['acts'], 37)]
assert len(jobs) == 55
for d in ('fronts', 'backs'): os.makedirs(f'{OUT}/{d}', exist_ok=True)
b64 = lambda im, q=90: (lambda o: (im.save(o, 'JPEG', quality=q, subsampling=0), base64.b64encode(o.getvalue()).decode())[1])(io.BytesIO())
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg = b.new_page(viewport={'width': 822, 'height': 1122}, device_scale_factor=2); rep = []; cells = []
    def shot(h):
        pg.set_content(f'<!DOCTYPE html><style>{CSS}</style>{h}'); pg.evaluate('document.fonts.ready'); return pg.evaluate(B.FIT), Image.open(io.BytesIO(pg.screenshot())).convert('RGB')
    backs = {k: shot(back(k))[1] for k in ('PLAYER', 'ACTIVITY')}
    for name, h, k in jobs:
        r, im = shot(h); rep.append((r['fs'], name))
        if r['bad'] or r['nameover']: raise SystemExit(f'DOES NOT FIT {name} {r}')
        im.save(f'{OUT}/fronts/{name}.jpg', quality=94, subsampling=0, dpi=(600, 600)); backs[k].save(f'{OUT}/backs/{name[:2]}-back-{k.lower()}.jpg', quality=94, subsampling=0, dpi=(600, 600))
        cells.append(b64(im.crop((72, 72, 1572, 2172)).resize((750, 1050), Image.LANCZOS), 86))
    page = lambda cs: '<div class="s">' + ''.join(f'<img src="data:image/jpeg;base64,{c}">' for c in cs) + '</div>'
    pg.set_content('<!DOCTYPE html><style>@page{size:8.5in 11in;margin:0}body{margin:0}.s{width:8.5in;height:11in;display:grid;grid-template-columns:repeat(3,2.5in);grid-template-rows:repeat(3,3.5in);justify-content:center;align-content:center;page-break-after:always}.s:last-child{page-break-after:auto}img{width:2.5in;height:3.5in;display:block;outline:.4px solid #888}</style>' + ''.join(page(cells[i:i + 9]) for i in range(0, 55, 9)))
    pg.wait_for_timeout(800); pg.pdf(path=f'{OUT}/proof.pdf', prefer_css_page_size=True, print_background=True); b.close()
print('smallest text', sorted(rep)[:6])
