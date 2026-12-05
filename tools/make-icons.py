import sys, subprocess
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
font, out = sys.argv[1], sys.argv[2]
f = TTFont(font); gs = f.getGlyphSet(); g = gs[f.getBestCmap()[ord('M')]]
p = SVGPathPen(gs); g.draw(p); d = p.getCommands()
b = BoundsPen(gs); g.draw(b); x0,y0,x1,y1 = b.bounds
G, Y = '#1f6b48', '#f2c14e'
def glyph(size, frac):
    s = size*frac/max(x1-x0, y1-y0)
    tx = size/2 - s*(x0+x1)/2; ty = size/2 + s*(y0+y1)/2
    return f'<path fill="{Y}" transform="translate({tx:.2f} {ty:.2f}) scale({s:.4f} -{s:.4f})" d="{d}"/>'
def svg(kind):
    S = 64
    if kind == 'round':   # favicon and "any" icons
        body = f'<rect width="64" height="64" rx="14" fill="{G}"/><rect x="4" y="4" width="56" height="56" rx="10" fill="none" stroke="{Y}" stroke-width="2"/>' + glyph(S, .56)
    elif kind == 'apple': # iOS rounds the corners itself
        body = f'<rect width="64" height="64" fill="{G}"/><rect x="4" y="4" width="56" height="56" rx="10" fill="none" stroke="{Y}" stroke-width="2"/>' + glyph(S, .56)
    else:                 # maskable: full bleed, safe zone
        body = f'<rect width="64" height="64" fill="{G}"/>' + glyph(S, .44)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">{body}</svg>'
open(f'{out}/icon.svg','w').write(svg('round'))
open('/tmp/f.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="{G}"/>'+glyph(64,.8)+'</svg>')
subprocess.run(['rsvg-convert','-w','32','-h','32','/tmp/f.svg','-o',f'{out}/favicon-32.png'],check=True)
for kind, name, px in [('round','icon-192.png',192),('round','icon-512.png',512),('apple','apple-touch-icon.png',180),('mask','icon-maskable-512.png',512)]:
    open('/tmp/t.svg','w').write(svg(kind))
    subprocess.run(['rsvg-convert','-w',str(px),'-h',str(px),'/tmp/t.svg','-o',f'{out}/{name}'],check=True)
