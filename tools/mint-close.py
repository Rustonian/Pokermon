# Which of the 12 colors leave an icon looking as it already does, or as our own Player's picture of it does (white on the ghost, black on the wizard), for the icons our own Players have: those don't count as a change
# (CLOSE in mint.js, copyOf). Prints the list; paste it there after adding an icon that a Player has.  node -p "JSON.stringify([...require('./mint.js').OWNERS.keys()])" | python3 tools/mint-close.py
import json,os,re,sys
import numpy as np
from PIL import Image
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
hexes=json.loads(re.search(r'var PAINT = (\[.*?\]);',open(root+'/emoji.js',encoding='utf8').read()).group(1).replace("'",'"'))
sys.path.insert(0,root+'/tools'); from importlib import import_module; lab=import_module('mint-parts').lab
MAP=json.loads(re.search(r'MAP = (\{.*?\});',open(root+'/emoji.js',encoding='utf8').read()).group(1))
to=lab(np.array([[int(h[i:i+2],16)/255 for i in (1,3,5)] for h in hexes])); out={}
icons=json.load(sys.stdin)
game=[(i[0],np.asarray(Image.open(f'{root}/emoji/{MAP[i]}.webp').convert('RGBA').resize((144,144)),dtype=float)/255) for i in icons if i in MAP]
for icon in icons:
    code='-'.join(f'{ord(c):x}' for c in icon)+'-mint'; f=f'{root}/emoji/{code}'
    if not os.path.exists(f+'.webp'): continue
    a=np.asarray(Image.open(f+'.webp').convert('RGBA'),dtype=float)/255; p=np.asarray(Image.open(f+'-parts.webp').convert('RGB'),dtype=float); looks=[lab(a[...,:3])]; t=[]
    one=a[...,3]>.5
    for first,g in game:   # the same drawing in the colors of one of our Players, not just the one with this very icon: the bearded wizard in black is the Dark Wizard
        two=g[...,3]>.5
        if first==icon[0] and (one&two).sum()>.9*(one|two).sum(): looks.append(lab(g[...,:3]))
    for k,q in enumerate('tha'):
        m=(p[...,k]>128)&(a[...,3]>.78)
        # a color counts as a change when that part, over the whole icon, would really look different
        n=[i+1 for i in range(12) if not m.any() or min(np.hypot.reduce(L[m].mean(0)-to[i]) for L in looks)*min(1,m.sum()/(a[...,3]>.35).sum()*4)<.11]
        if n and m.any(): t.append(q+'.'.join(map(str,n)))
    if t: out[icon]=' '.join(t)
print(json.dumps(out,ensure_ascii=False,separators=(',',':')))
