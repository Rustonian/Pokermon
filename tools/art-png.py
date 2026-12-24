# Pre-draws the game's own artwork (trophies, badges, decks, drinks and mugs) with Chrome, next to each SVG in emoji/:
#   <name>.webp      216px, three times the biggest size it is shown at
#   <name>-big.webp  660px, trophies only: the one that rises out of a gift box (.gw-prize)
# Why: iPhones draw an SVG's soft shading (its filters) at low resolution, so shown directly it looks pixelated. The card
# icons have the same treatment in tools/emoji-png.py. Run after adding or changing one of these SVGs:
#   python3 tools/art-png.py                     all of them
#   python3 tools/art-png.py trophy-coal         just that one        (needs playwright + Chrome + Pillow)
import glob, io, os, sys
from PIL import Image
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/emoji/'
names = sorted(f[len(root):-4] for k in ('trophy-*', 'badge-*', 'deck-*', 'coin-stack', 'arcade-cabinet', 'sa-missile', 'beer/*') for f in glob.glob(root + k + '.svg'))
names = [n for n in names if n != 'trophy-sign-options' and (not sys.argv[1:] or n in sys.argv[1:])]
S, BIG = 216, 660
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome'); total = 0
    for size, tail, some in ((S, '', names), (BIG, '-big', [n for n in names if n.startswith('trophy-')])):
        pg = b.new_page(viewport={'width': size, 'height': size}, device_scale_factor=1)
        for n in some:
            open('/tmp/art-png.html', 'w').write(f'<html><body style="margin:0;background:transparent"><img id="i" src="file://{root}{n}.svg" style="width:{size}px;height:{size}px;display:block"></body></html>')
            pg.goto('file:///tmp/art-png.html'); pg.wait_for_function('document.getElementById("i").complete && document.getElementById("i").naturalWidth>0')
            im = Image.open(io.BytesIO(pg.screenshot(omit_background=True))).convert('RGBA'); out = f'{root}{n}{tail}.webp'
            im.save(out, 'WEBP', quality=90, method=6); total += os.path.getsize(out)
    b.close()
print(len(names), 'drawings,', total, 'bytes')
