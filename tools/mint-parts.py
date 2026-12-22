# Finds the parts of the mint's icons (mint-icons.js) that take a color, and writes one small picture per icon, emoji/<code>-parts.webp:
# red is the main color, green the hair, blue the accent. emoji.js paints with them. Also writes each icon's letters in mint-icons.js.
# Run after tools/mint-icons.py: python3 tools/mint-parts.py [code ...]   (needs numpy, scipy and Pillow)
# How it knows: the five skin tones of a person are the same drawing, so what changes between them is skin or hair, and what doesn't is
# clothes and props. Hair is what is black on tone 1 and blond on tone 2; skin is not. In the rest, the biggest color is the main one and
# the next one, if there is enough of it, the accent.
import re,os,sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); N=144
HAIRY=re.compile(r'(blonde?|red|white) hair|^older person|^old (wo)?man')   # their hair is the same on every tone
def art(code):
    a=np.asarray(Image.open(f'{root}/emoji/{code}.webp').convert('RGBA'),dtype=np.float64)/255
    return a[...,:3],a[...,3]
def lab(c):
    c=np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
    m=np.cbrt(c@np.array([[.4122214708,.2119034982,.0883024619],[.5363325363,.6806995451,.2817188376],[.0514459929,.1073969566,.6299787005]]))
    return m@np.array([[.2104542553,1.9779984951,.0259040371],[.7936177850,-2.4285922050,.7827717662],[-.0040720468,.4505937099,-.8086757660]])
def clusters(L,on):
    """the colors in the pixels `on`: [(weight, mask)], biggest first. What sits in the middle of the picture counts for a little more"""
    l,C,h=L[...,0],np.hypot(L[...,1],L[...,2]),np.degrees(np.arctan2(L[...,2],L[...,1]))%360
    y,x=np.mgrid[:N,:N]; W=.6+.6*np.exp(-((x-N/2)**2+(y-N/2)**2)/(.3*N)**2)
    col=on&(C>.05); out=[]; total=max(1,(W*on).sum())
    s=nd.gaussian_filter1d(np.bincount((h[col]//10).astype(int),minlength=36).astype(float),.8,mode='wrap'); peaks=[]
    for b in np.argsort(-s):
        if s[b]<=.01*max(1,col.sum()) or not (s[b]>=s[b-1] and s[b]>=s[(b+1)%36]): continue
        # a color of its own only when it is far from the others, or there is a gap between them (one color shading into another is one)
        def apart(p):
            d=min((b-p)%36,(p-b)%36); a,z=(p,b) if (b-p)%36==d else (b,p); mid=[s[(a+k)%36] for k in range(1,d)]
            return d>=9 or (d>=3 and mid and min(mid)<.3*s[b])
        if all(apart(p) for p in peaks): peaks.append(b)
        if len(peaks)==5: break
    grey=on&~col
    if peaks:
        near=np.stack([np.minimum(abs(h-(p*10+5)),360-abs(h-(p*10+5))) for p in peaks]).argmin(0)
        for k in range(len(peaks)):
            m=col&(near==k)
            if not m.any(): continue
            if C[m].mean()<.085: grey|=m      # white, grey and black things are shaded in lavender here
            else: out.append(m)
    if grey.any():
        v=l[grey]; best=(0,None)              # one grey, or a light and a dark one
        for t in np.arange(.35,.9,.03):
            a,b=v[v<=t],v[v>t]
            if len(a)>.12*len(v) and len(b)>.12*len(v): best=max(best,(len(a)*len(b)*(b.mean()-a.mean())**2,t,b.mean()-a.mean()),key=lambda q:q[0])
        out+=[grey&(l<=best[1]),grey&(l>best[1])] if best[1] is not None and best[2]>.3 else [grey]
    loud=sum(m.sum() for m in out if C[m].mean()>=.085)>.25*on.sum()
    return sorted([((W*m).sum()/total*(.8 if loud and C[m].mean()<.085 else 1),m) for m in out],key=lambda x:-x[0])
def tidy(m,l):
    """leave out small bits that are much lighter or darker than the rest of their part (a lion's muzzle is not its mane)"""
    lb,n=nd.label(m); mean=l[m].mean() if m.any() else 0; out=m.copy()
    for k in range(1,n+1):
        b=lb==k
        if b.sum()<.2*m.sum() and abs(l[b].mean()-mean)>.22: out&=~b
    return out
def parts(code,words,toned,hand,face):
    c,a=art(code); on=a>.35; L=lab(c); hair=np.zeros((N,N)); skin=np.zeros((N,N)); rest=on.copy()
    if toned:
        T=[lab(art(f'{code}-{k}')[0]) for k in range(1,6)]
        L1,L2,L5=T[0][...,0],T[1][...,0],T[4][...,0]
        # some clothes change with the tone too: skin goes from light to dark, hair is black, then blond
        h=np.clip((L2-L1-.06)/.14,0,1)*(on&(L1<.5)&(L5<.5)&(np.hypot(T[0][...,1],T[0][...,2])<.07)); k=np.clip((L1-L5-.12)/.12,0,1)*on
        if hand:   # nothing on a hand is hair. The tones don't sit exactly on top of each other here, so take them all together
            on=np.max([a]+[art(f'{code}-{q}')[1] for q in range(1,6)],axis=0)>.35; other=np.zeros((N,N),bool)
            for t in [L,T[0]]: g=np.degrees(np.arctan2(t[...,2],t[...,1])); other|=(np.hypot(t[...,1],t[...,2])>.05)&((g>110)|(g<-20))
            h=h*0; k=(on&~nd.binary_opening(other,iterations=1)).astype(float)
        body=(h>.5)|(k>.5)
        if HAIRY.search(words):   # hair that keeps its color: what stands still and reaches the outline
            lb,n=nd.label(on&~body); edge=nd.binary_dilation(~on,iterations=3)
            for k in range(1,n+1):
                m=lb==k
                if (m&edge).any() and m.sum()>60: h=np.maximum(h,m)
        hair=h; skin=k*(1-h); rest=on&~body&(h<.5)
        lb,n=nd.label(rest); grown=nd.binary_dilation(body|(h>.5),iterations=2)   # eyes and mouths are small and sit in the face
        for k in range(1,n+1):
            m=lb==k; ring=nd.binary_dilation(m,iterations=2)&~m
            if m.sum()<450 and (grown&ring).sum()>.8*max(1,ring.sum()): rest&=~m
    flags='s' if toned else ''
    if hair.sum()>.03*on.sum(): flags+='h'
    else: hair*=0
    if toned and (hand or rest.sum()<.1*on.sum()): main,acc=skin,np.zeros((N,N)); flags+='f'
    else:
        g=[x for x in clusters(L,rest) if not face or np.hypot(L[...,1],L[...,2])[x[1]].mean()>.085] or clusters(L,rest); main=tidy(g[0][1],L[...,0]).astype(float)
        acc=tidy(g[1][1],L[...,0]).astype(float) if len(g)>1 and g[1][1].sum()>.07*on.sum() else np.zeros((N,N))
        if acc.any(): flags+='a'
    out=np.stack([main,hair,acc],-1); out=np.stack([nd.gaussian_filter(out[...,k],.45) for k in range(3)],-1)
    return out,flags,main.sum()/on.sum()
if __name__=='__main__':
    p=root+'/mint-icons.js'; src=open(p,encoding='utf8').read(); low=[]; n=0; group=lambda g: {x.split(' ')[0].split('~')[0].rstrip('+') for x in re.search(rf'"{g}": "(.*?)"',src).group(1).split('|')}; hands,faces=group('Hands and hearts'),group('Faces')
    def one(m):
        global n
        icon,fl,words=m.group(2),m.group(3),m.group(4); code='-'.join(f'{ord(x):x}' for x in icon)+'-mint'
        if len(sys.argv)>1 and code not in sys.argv[1:]: return m.group(0)
        o,f,cover=parts(code,words,'+' in fl or 's' in fl,icon in hands,icon in faces)
        Image.fromarray((np.clip(o,0,1)*255).round().astype('uint8')).save(f'{root}/emoji/{code}-parts.webp','WEBP',quality=70,method=6); n+=1
        if cover<.3: low.append(f'{icon}{cover:.2f}')
        return f'{m.group(1)}{icon}~{f} {words}'
    new=re.sub(r'(["|])([^\x00-\x7e][^ +~|"]*|[0-9]\u20e3)(\+|~[a-z]*|) ([^|"]*)',one,src)
    open(p,'w',encoding='utf8').write(new); print(n,'icons; the main color covers little of:',' '.join(low))
