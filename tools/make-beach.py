# The summer table (June): the pictures behind data-felt="summer" and the Summer Tournament's box. Writes icons/summer/.
#   python3 tools/make-beach.py        (needs numpy and Pillow)
import numpy as np, os, re, math
from PIL import Image
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); O = os.path.join(R, 'icons', 'summer'); os.makedirs(O, exist_ok=True)
def out(n, s): open(os.path.join(O, n + '.svg'), 'w').write(re.sub(r'\s*\n\s*', '', s))
# light on the water: the edges between drifting cells, in a tile that repeats
N = 420; rng = np.random.default_rng(7); g = 6
pts = np.array([((i + .5 + rng.uniform(-.38, .38)) / g, (j + .5 + rng.uniform(-.38, .38)) / g) for i in range(g) for j in range(g)])
y, x = np.mgrid[0:N, 0:N] / N
x2 = x + .012 * np.sin(2 * np.pi * (2 * y + .1)) + .006 * np.sin(2 * np.pi * 5 * y); y2 = y + .012 * np.sin(2 * np.pi * (2 * x + .4)) + .006 * np.sin(2 * np.pi * 4 * x)
d = np.stack([np.hypot((x2 - p[0] + .5) % 1 - .5, (y2 - p[1] + .5) % 1 - .5) for p in pts]); d.sort(0)
e = np.clip(1 - (d[1] - d[0]) / .05, 0, 1) ** 2.2
Image.fromarray(np.dstack([np.full((N, N), v, np.uint8) for v in (225, 255, 250)] + [(e * 120).astype(np.uint8)]), 'RGBA').save(os.path.join(O, 'water.webp'), quality=60, method=6)
# the shore: sand with a line of foam, 480 wide and repeating
def wave(y0, a, k=1): return f'M0 {y0} C40 {y0-a} 80 {y0-a} 120 {y0} S200 {y0+a} 240 {y0} S320 {y0-a*k} 360 {y0} S440 {y0+a*k} 480 {y0} V150 H0Z'
specks = ''.join(f'<circle cx="{rng.integers(4,476)}" cy="{rng.integers(66,146)}" r="{rng.uniform(.7,1.6):.1f}" fill="{c}"/>' for c in ('#a87432', '#f4d59a') for _ in range(34))
star = lambda cx, cy, r, a: '<path fill="#e8674a" stroke="#e8674a" stroke-width="5" stroke-linejoin="round" d="M' + 'L'.join(f'{cx+(r if i%2==0 else r*.42)*math.sin(a+i*math.pi/5):.1f} {cy-(r if i%2==0 else r*.42)*math.cos(a+i*math.pi/5):.1f}' for i in range(10)) + 'Z"/>'
out('sand', f'''<svg xmlns="http://www.w3.org/2000/svg" width="480" height="150" viewBox="0 0 480 150"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b98142"/><stop offset=".35" stop-color="#d9a55c"/><stop offset="1" stop-color="#e2b46d"/></linearGradient></defs>
  <path d="{wave(46,9,.6)}" fill="url(#s)"/>{specks}{star(88,92,13,.3)}<g transform="translate(330 84) rotate(-14)"><path d="M0 18C-3 4 7-6 17-6S37 4 34 18Q17 25 0 18Z" fill="#fbe3d0"/><path d="M17-5V20M9-3 6 19M25-3l3 22" stroke="#e3a58d" stroke-width="2" fill="none" stroke-linecap="round"/></g></svg>''')
out('foam', f'''<svg xmlns="http://www.w3.org/2000/svg" width="480" height="60" viewBox="0 0 480 60">
  <path d="M0 24 C40 12 80 12 120 24 S200 36 240 24 S320 16 360 24 S440 32 480 24 V40 C440 50 400 48 360 40 S280 34 240 42 S160 54 120 42 S40 30 0 40Z" fill="#fff" fill-opacity=".82"/>
  <path d="M0 12 C40 2 80 2 120 12 S200 24 240 12 S320 4 360 12 S440 20 480 12" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="4"/></svg>''')
# things on the water, seen from above
def ring(a, b, mid, n=8):
    seg = ''.join(f'<path d="M50 50L{50+60*math.cos(2*math.pi*i/n):.2f} {50+60*math.sin(2*math.pi*i/n):.2f}L{50+60*math.cos(2*math.pi*(i+1)/n):.2f} {50+60*math.sin(2*math.pi*(i+1)/n):.2f}Z" fill="{a if i%2 else b}"/>' for i in range(n))
    return f'<defs><mask id="m"><circle cx="50" cy="50" r="46" fill="#fff"/><circle cx="50" cy="50" r="24" fill="#000"/></mask></defs><ellipse cx="54" cy="57" rx="46" ry="45" fill="#04404c" opacity=".28"/><g mask="url(#m)">{seg}<circle cx="50" cy="50" r="45" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="5"/><circle cx="50" cy="50" r="36" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="5" stroke-dasharray="46 180" stroke-linecap="round" transform="rotate(200 50 50)"/></g>{mid}'
svg = lambda b: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 106">{b}</svg>'
al = open(os.path.join(R, 'emoji', '1f47d.svg')).read(); al = re.sub(r'id="', 'id="al', al); al = re.sub(r'url\(#', 'url(#al', al); al = re.sub(r'href="#', 'href="#al', al)
al = re.sub(r'^<svg', '<svg x="19" y="17" width="62" height="62"', re.sub(r' (width|height)="[^"]*"', '', al.split('>', 1)[0]) + '>' + al.split('>', 1)[1])
shades = '<g fill="#1a1230"><rect x="29" y="43" width="19" height="13" rx="6"/><rect x="52" y="43" width="19" height="13" rx="6"/><path d="M46 45h8v4h-8z"/></g><path d="M33 47l5-1M56 47l5-1" stroke="#fff" stroke-opacity=".7" stroke-width="2.4" stroke-linecap="round"/>'
out('alien', svg(ring('#ff6f91', '#fff4e6', al + shades)))
out('ring', svg(ring('#ffb02e', '#fff4e6', '')))
ball = ''.join(f'<path d="M46 44Q{46+44*math.cos(2*math.pi*i/6+.25):.1f} {50+44*math.sin(2*math.pi*i/6+.25):.1f} {50+46*math.cos(2*math.pi*i/6):.1f} {50+46*math.sin(2*math.pi*i/6):.1f}A46 46 0 0 1 {50+46*math.cos(2*math.pi*(i+1)/6):.1f} {50+46*math.sin(2*math.pi*(i+1)/6):.1f}Q{46+44*math.cos(2*math.pi*(i+1)/6+.25):.1f} {50+44*math.sin(2*math.pi*(i+1)/6+.25):.1f} 46 44Z" fill="{c}"/>' for i, c in enumerate(['#ff5d5d', '#fff', '#ffc93c', '#fff', '#3f8cff', '#fff']))
out('ball', svg(f'<ellipse cx="54" cy="57" rx="45" ry="45" fill="#04404c" opacity=".28"/>{ball}<circle cx="46" cy="44" r="7" fill="#fff"/><circle cx="50" cy="50" r="45" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="3"/><path d="M20 36Q26 20 42 15" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="5" stroke-linecap="round"/>'))
out('ufo', svg('<ellipse cx="54" cy="58" rx="47" ry="43" fill="#04404c" opacity=".28"/><circle cx="50" cy="50" r="46" fill="#8f7bf0"/><circle cx="50" cy="50" r="46" fill="none" stroke="#6a55cf" stroke-width="4"/>' + ''.join(f'<circle cx="{50+35*math.cos(i*math.pi/4):.1f}" cy="{50+35*math.sin(i*math.pi/4):.1f}" r="5.5" fill="{"#ffe066" if i%2 else "#7dffb0"}"/>' for i in range(8)) + '<circle cx="50" cy="50" r="24" fill="#bff3ff"/><circle cx="50" cy="50" r="24" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3"/><path d="M37 46Q41 36 51 35" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>'))
# the tournament's box: the awning over it, the shore along the bottom, and the life ring the days are counted in
out('awning', '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="20" viewBox="0 0 48 20"><path d="M0 0H24V9a12 11 0 0 1-24 0Z" fill="#ff6b57"/><path d="M24 0H48V9a12 11 0 0 1-24 0Z" fill="#fff6e6"/><path d="M0 0H48V3H0Z" fill="#000" fill-opacity=".12"/></svg>')
out('shore', '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="34" viewBox="0 0 240 34"><path d="M0 14C20 6 40 6 60 14S100 22 120 14S160 6 180 14S220 22 240 14V34H0Z" fill="#fff" fill-opacity=".85"/><path d="M0 20C20 12 40 12 60 20S100 28 120 20S160 12 180 20S220 28 240 20V34H0Z" fill="#f0c67e"/></svg>')
out('buoy', svg(ring('#ff5d4d', '#ffffff', '')).replace('r="24" fill="#000"', 'r="27" fill="#000"'))
