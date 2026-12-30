# Draws the large originals of the mint's icons, 1024 pixels: <out>/<code>-mint.webp, and -mint-1 to -5 for the skin tones. The icon maker
# (supabase/functions/_mint/pic.ts) starts from these, since the game's own pictures are only 144 pixels. They live on the branch mint-art, by themselves:
# the game never loads them. After adding an icon to mint-icons.js: run this, add the new files to mint-art, push, and put the commit in ART in pic.ts.
#   python3 tools/mint-art.py <folder> <out>     <folder> as for tools/mint-icons.py. Only missing pictures are drawn.
import re,os,io,sys,json
from PIL import Image
from playwright.sync_api import sync_playwright
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); npm=sys.argv[1]+'/node_modules/'; out=sys.argv[2]; S=1024
src=open(root+'/tools/mint-icons.py',encoding='utf8').read()
art=json.load(open(npm+'@iconify-json/fluent-emoji/icons.json'))['icons']
names={e['emoji'].replace('\ufe0f',''):e['label'] for e in json.load(open(npm+'emojibase-data/en/data.json')) if e.get('emoji')}
exec(src[src.index('ODD='):src.index('todo=[]')])  # the same names as there
todo=[]
for icon,plus in re.findall(r'(?:"|\|)([^\x00-\x7e][^ ~|"]*|[0-9]\u20e3)~([a-z]*) ',open(root+'/mint-icons.js',encoding='utf8').read()):
    code='-'.join(f'{ord(c):x}' for c in icon)+'-mint'; n=slug(names[icon])
    if not n: print('no artwork called',names[icon]); continue
    for t,tone in enumerate(['','-light','-medium-light','-medium','-medium-dark','-dark'] if 's' in plus else ['']):
        f=f'{out}/{code}'+(f'-{t}' if t else '')+'.webp'
        if not os.path.exists(f): todo.append((f,art[n+tone]['body']))
os.makedirs(out,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=b.new_page(viewport={'width':S,'height':S})
    for f,body in todo:
        pg.set_content(f'<body style="margin:0;background:transparent"><svg style="display:block" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{S}" height="{S}" viewBox="0 0 32 32">{body}</svg></body>')
        Image.open(io.BytesIO(pg.screenshot(omit_background=True))).convert('RGBA').save(f,'WEBP',quality=80,method=4)
    b.close()
print(len(todo),'drawn')
