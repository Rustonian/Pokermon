# After build.py: the rule sheet, the print-at-home sheets and the files in the order the printer wants.  python3 tools/print-deck/kit.py BUILT OUT
import sys, os, io, json, base64, glob, subprocess
from PIL import Image
from playwright.sync_api import sync_playwright
import re
HERE = os.path.dirname(os.path.abspath(__file__)); SRC, OUT = sys.argv[1:3]
fronts = sorted(glob.glob(SRC + '/fronts/*.png')); assert len(fronts) == 126, len(fronts)
b64 = lambda b: base64.b64encode(b).decode()
def cut(f, w=750):  # trimmed to the finished card
    im = Image.open(f).convert('RGB'); im = im.crop((72, 72, im.width - 72, im.height - 72)); return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
def jpg(im, q=88):
    o = io.BytesIO(); im.save(o, 'JPEG', quality=q, subsampling=0); return b64(o.getvalue())
K = json.loads(subprocess.check_output(['node', HERE + '/cards.js']))['k']
h = open(HERE + '/rules.html').read()
fonts = ''.join(f"@font-face{{font-family:{n};font-weight:{w};src:url(data:font/woff2;base64,{b64(open(f'{HERE}/fonts/{n.lower()}-latin-{w}-normal.woff2', 'rb').read())})}}" for n, w in (('Inter', 400), ('Inter', 600), ('Inter', 800), ('Cinzel', 900)))
h = h.replace('FONTS', fonts).replace('CARDIMG', 'data:image/jpeg;base64,' + jpg(cut(fronts[1], 620)))
for a, b in {'+CLS': K['cls'], **{'+' + x.upper(): v for x, v in K['poker'].items() if x != 'pair'}}.items(): assert a in h; h = h.replace(a, f'+{b}')
h = h.replace('CLS more', f"{K['cls']} more")
os.makedirs(OUT + '/printer/fronts', exist_ok=True); os.makedirs(OUT + '/printer/backs', exist_ok=True)
sheet = '<!DOCTYPE html><style>@page{size:8.5in 11in;margin:0}body{margin:0}.s{width:8.5in;height:11in;display:grid;grid-template-columns:repeat(3,2.5in);grid-template-rows:repeat(3,3.5in);justify-content:center;align-content:center;page-break-after:always}.s:last-child{page-break-after:auto}img{width:2.5in;height:3.5in;display:block;outline:.4px solid #888}</style>'
HEAD = sheet; pages = lambda fs: HEAD + ''.join('<div class="s">' + ''.join(f'<img src="data:image/jpeg;base64,{jpg(cut(f), 85)}">' for f in fs[i:i + 9]) + '</div>' for i in range(0, len(fs), 9))
home = fronts + [SRC + '/backs/guide.png'] * 2; sheet = pages(home)  # the guide's other side too: at home nothing has a back
# a third argument, the cards.js output of an earlier print, also makes a PDF of only the cards that changed since
swap = []
if len(sys.argv) > 3:
    key = lambda c: json.dumps(c, sort_keys=True); old = json.load(open(sys.argv[3])); new = json.loads(subprocess.check_output(['node', HERE + '/cards.js']))
    was = {key(c) for k in ('players', 'acts', 'play') for c in old[k]}; now = [c for k in ('players', 'acts', 'play') for c in new[k]]
    for c in now:
        if c.get('ability') and not c['ability'].get('bench'): c['ability'].pop('bench', None)
    swap = [f for f, c in zip(fronts, now) if key(c) not in was] + fronts[116:] + [SRC + '/backs/guide.png'] * 2; print('changed cards:', len(swap))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg = b.new_page(viewport={'width': 816, 'height': 1056}, device_scale_factor=1.6)
    pg.set_content(h); pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(300)
    print('rule sheet room left:', pg.evaluate("()=>[...document.querySelectorAll('.pg')].map(p=>{const t=p.getBoundingClientRect();return [...p.children].filter(c=>getComputedStyle(c).position!='absolute').reduce((m,c)=>Math.min(m,t.bottom-c.getBoundingClientRect().bottom),9999)})"))
    pg.pdf(path=OUT + '/Motley52 rule sheet.pdf', prefer_css_page_size=True, print_background=True)
    pg.screenshot(path=SRC + '/rules.png', full_page=True)
    pg.set_content(sheet); pg.wait_for_timeout(800); pg.pdf(path=OUT + '/Motley52 print at home.pdf', prefer_css_page_size=True, print_background=True)
    if swap: pg.set_content(pages(swap)); pg.wait_for_timeout(800); pg.pdf(path=OUT + '/Motley52 changed cards only.pdf', prefer_css_page_size=True, print_background=True)
    b.close()
for f in fronts:
    n = os.path.basename(f)[:-4]; k = n.split('-')[1]
    Image.open(f).save(f'{OUT}/printer/fronts/{n}.jpg', quality=94, subsampling=0, dpi=(600, 600)); Image.open(f'{SRC}/backs/{k}.png').save(f'{OUT}/printer/backs/{n[:3]}-back-{k}.jpg', quality=90, subsampling=0, dpi=(600, 600))
