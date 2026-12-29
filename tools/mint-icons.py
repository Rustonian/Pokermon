# Draws the pictures of the mint's icons (mint-icons.js) that are missing: emoji/<code>-mint.webp, and -mint-1 to -5 for the skin tones.
# Run after adding an icon there (as icon~s if it comes in skin tones, icon~ if not) and in MAP in emoji.js: python3 tools/mint-icons.py <folder>
# <folder> is where these were installed: npm i @iconify-json/fluent-emoji emojibase-data   (needs playwright, Chrome and Pillow). Then run tools/mint-parts.py
import re,os,io,sys,json
from PIL import Image
from playwright.sync_api import sync_playwright
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); npm=sys.argv[1]+'/node_modules/'; S=144
art=json.load(open(npm+'@iconify-json/fluent-emoji/icons.json'))['icons']
names={e['emoji'].replace('\ufe0f',''):e['label'] for e in json.load(open(npm+'emojibase-data/en/data.json')) if e.get('emoji')}
ODD={'phoenix':'phoenix-bird','black-bird':'blackbird','pinata':'piata','red-triangle-pointed-up':'red-triangle'}  # called something else in the artwork
def slug(l):
    n=re.sub('[^a-z0-9]+','-',l.lower().replace('ñ','n').replace('’','').replace('blond ','blonde ')).strip('-')
    for a in (n,ODD.get(n),'person-'+n,re.sub('^deaf-(man|woman|person)$',r'\1-deaf',n),{'merman':'man-merpeople','mermaid':'woman-merpeople','merperson':'person-merpeople'}.get(n)):
        if a in art: return a
todo=[]
for icon,plus in re.findall(r'(?:"|\|)([^\x00-\x7e][^ ~|"]*|[0-9]\u20e3)~([a-z]*) ',open(root+'/mint-icons.js',encoding='utf8').read()):
    code='-'.join(f'{ord(c):x}' for c in icon)+'-mint'; n=slug(names[icon])
    for t,tone in enumerate(['','-light','-medium-light','-medium','-medium-dark','-dark'] if 's' in plus else ['']):
        f=f'{root}/emoji/{code}'+(f'-{t}' if t else '')+'.webp'
        if not os.path.exists(f): todo.append((f,art[n+tone]['body']))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=b.new_page(viewport={'width':S,'height':S})
    for f,body in todo:
        pg.set_content(f'<body style="margin:0;background:transparent"><svg style="display:block" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{S}" height="{S}" viewBox="0 0 32 32">{body}</svg></body>')
        Image.open(io.BytesIO(pg.screenshot(omit_background=True))).convert('RGBA').save(f,'WEBP',quality=84,method=4)
    b.close()
print(len(todo),'drawn')
