# Renders every emoji the game uses (the MAP in emoji.js) to emoji/<code>.png at 144px with Chrome, so phones show
# crisp icons. Run after adding or changing an icon: python3 tools/emoji-png.py  (needs playwright + Chrome)
import re,os,sys
from playwright.sync_api import sync_playwright
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); S=144
BIG={'1fa99':216}  # shown bigger than the rest: the coin in the coin gift
src=open(root+'/emoji.js').read()
codes=sorted(set(re.findall(r'":"([0-9a-z-]+)"',re.search(r'var MAP = (\{.*?\});',src).group(1))))  # made-up names too (1f385-mall, gingerbread)
only=sys.argv[1:]  # python3 tools/emoji-png.py 1f372 26a0   renders just those
codes=[c for c in codes if os.path.exists(root+'/emoji/'+c+'.svg')]  # most of the mint's icons are only a .webp (tools/mint-icons.py)
if only: codes=[c for c in codes if c in only]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':S,'height':S},device_scale_factor=1)
    for c in codes:
        S=BIG.get(c,144); pg.set_viewport_size({'width':S,'height':S})
        open('/tmp/emoji-png.html','w').write(f'<html><body style="margin:0;background:transparent"><img id="i" src="file://{root}/emoji/{c}.svg" style="width:{S}px;height:{S}px;display:block"></body></html>')
        pg.goto('file:///tmp/emoji-png.html'); pg.wait_for_function('document.getElementById("i").complete && document.getElementById("i").naturalWidth>0')
        pg.screenshot(path=f'{root}/emoji/{c}.png',omit_background=True)
    b.close()
print(len(codes))
