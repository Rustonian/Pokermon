# Draws the Patron pictures (Dec 28, 2026) with Chrome: python3 tools/patron-art.py   (needs playwright, Chrome and Pillow)
#   icons/patron/seal.webp    the wax seal beside a patron's name
#   icons/patron/frame.webp   gold corners and lines: the border of a patron's deck back and of the four patron felts (border-image)
import io, os
from PIL import Image
from playwright.sync_api import sync_playwright
OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/icons/patron/'
M = 'M27 70V65L31 64V37L27 36V31H40L50 52L60 31H73V36L69 37V64L73 65V70H56V65L60 64V46L51 65H48L39 46V64L43 65V70Z'
SEAL = f'''<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 100 100"><defs>
<radialGradient id="w" cx="36%" cy="28%" r="80%"><stop offset="0" stop-color="#d8434a"/><stop offset=".38" stop-color="#a81c2a"/><stop offset=".78" stop-color="#7c101d"/><stop offset="1" stop-color="#560912"/></radialGradient>
<linearGradient id="d" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6d0d18"/><stop offset="1" stop-color="#b32432"/></linearGradient></defs>
<path d="M50 4C60 2 66 9 74 11C84 13 88 20 90 29C92 37 98 43 96 53C95 62 91 67 90 76C88 86 79 88 71 91C63 94 57 98 48 96C39 95 34 91 26 89C16 87 12 80 10 71C8 63 2 57 4 47C5 38 10 33 12 25C14 16 22 13 30 10C37 7 42 5 50 4Z" fill="url(#w)" stroke="#43060d" stroke-width="2"/>
<path d="M17 33C22 21 33 13 47 11" fill="none" stroke="#ffb3ae" stroke-width="3.2" stroke-linecap="round" opacity=".75"/>
<circle cx="50" cy="50" r="33" fill="url(#d)" stroke="#4c0811" stroke-width="2"/>
<path d="M21 60A31 31 0 0 0 79 60" fill="none" stroke="#f0767a" stroke-width="2" opacity=".6"/>
<path d="{M}" fill="#43060d" transform="translate(-1 -1.6)"/><path d="{M}" fill="#ffd9cf"/></svg>'''
CORNER = '''<g fill="none" stroke="url(#g)" stroke-linecap="round" stroke-width="2.6"><path d="M12 60C12 38 38 12 60 12"/><path d="M12 60C27 63 39 53 35 42C32 34 20 37 23 45C25 50 31 48 30 44"/><path d="M60 12C63 27 53 39 42 35C34 32 37 20 45 23C50 25 48 31 44 30"/></g>
<path d="M15 15C23 17 29 23 31 31C23 29 17 23 15 15Z" fill="url(#g)"/>'''
turn = ''.join(f'<g transform="translate({x} {y}) scale({a} {b})">{CORNER}</g>' for x, y, a, b in ((0, 0, 1, 1), (240, 0, -1, 1), (0, 240, 1, -1), (240, 240, -1, -1)))
FRAME = f'''<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe7a6"/><stop offset=".5" stop-color="#d9a93a"/><stop offset="1" stop-color="#b08226"/></linearGradient></defs>
<rect x="3" y="3" width="234" height="234" rx="16" fill="none" stroke="#dcae45" stroke-width="5"/><rect x="11" y="11" width="218" height="218" rx="10" fill="none" stroke="#dcae45" stroke-width="2"/>{turn}</svg>'''
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for name, svg, s in (('seal', SEAL, 180), ('frame', FRAME, 240)):
        pg = b.new_page(viewport={'width': s, 'height': s}, device_scale_factor=1 if name == 'seal' else 2)
        pg.set_content(f'<body style="margin:0;background:transparent">{svg}</body>')
        Image.open(io.BytesIO(pg.screenshot(omit_background=True))).convert('RGBA').save(OUT + name + '.webp', 'WEBP', quality=92, method=6)
    b.close()
