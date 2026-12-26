# Turns every icon the game uses (the MAP in emoji.js) into the small files players download:
#   emoji/<code>.webp  one picture each, for the few icons on screen before the pack has arrived
#   emoji/icons.pack   all of them in one file, which each device keeps (see emoji.js)
# and writes the pack's fingerprint into emoji.js (PACK). The fingerprint changes only when the artwork does, so a new
# build of the game does not make anyone download the icons again.
# Run after tools/emoji-png.py whenever an icon is added or changed: python3 tools/icon-pack.py   (needs Pillow)
import re,os,io,json,hashlib,struct
from PIL import Image
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src=open(root+'/emoji.js',encoding='utf8').read()
codes=sorted(set(json.loads(re.search(r'var MAP = (\{.*?\});',src).group(1)).values()))
# the second colors (tools/alt-icons.py) stay out of the pack: few games need one, so a device fetches just the ones it shows
# and so do the minting library's icons (-mint, listed in mint.js): there are many, and a game shows a few at most
alts=[c for c in codes if c.endswith(('-alt','-mint'))]; codes=[c for c in codes if c not in alts]
for c in alts:
  if os.path.exists(f'{root}/emoji/{c}.png'): # most of the mint's icons are only a .webp (tools/mint-icons.py)
    Image.open(f'{root}/emoji/{c}.png').convert('RGBA').save(f'{root}/emoji/{c}.webp','WEBP',quality=90,method=6)
pics=[]
for c in codes:
    o=io.BytesIO(); Image.open(f'{root}/emoji/{c}.png').convert('RGBA').save(o,'WEBP',quality=90,method=6)
    pics.append(o.getvalue()); open(f'{root}/emoji/{c}.webp','wb').write(o.getvalue())
h=hashlib.sha256()
for c,p in zip(codes,pics): h.update(c.encode()+b'\0'+p)
h=h.hexdigest()[:10]
# the pack: 4 bytes with the length of the list, the list (fingerprint, then [code, size] in order), then the pictures
head=json.dumps({'h':h,'f':[[c,len(p)] for c,p in zip(codes,pics)]},separators=(',',':')).encode()
open(root+'/emoji/icons.pack','wb').write(struct.pack('<I',len(head))+head+b''.join(pics))
new=re.sub(r"var PACK = '[0-9a-f]*'",f"var PACK = '{h}'",src); assert f"var PACK = '{h}'" in new
open(root+'/emoji.js','w',encoding='utf8').write(new)
print(len(codes),'icons,',sum(map(len,pics)),'bytes, fingerprint',h)
