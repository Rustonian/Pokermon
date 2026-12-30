# Draws the printed deck (Dec 29, 2026): python3 tools/print-deck/build.py OUT   (needs node, playwright, Chrome, Pillow)
# Poker size, 822 x 1122 at 300 dpi with an eighth of an inch of bleed (MakePlayingCards); saved at twice that. 36 px from the edge is the cut, 72 the safe area.
import sys, os, io, json, base64, subprocess
from PIL import Image
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); OUT = sys.argv[1]; ONLY = sys.argv[2] if len(sys.argv) > 2 else ''
C = json.loads(subprocess.check_output(['node', HERE + '/cards.js']))
b64 = lambda f: base64.b64encode(open(f, 'rb').read()).decode()
ico = lambda c: 'data:image/svg+xml;base64,' + b64(f'{ROOT}/emoji/{c}.svg')
FONT = ''.join(f"@font-face{{font-family:{n};font-weight:{w};src:url(data:font/woff2;base64,{b64(f'{HERE}/fonts/{n.lower()}-latin-{w}-normal.woff2')})}}" for n, w in (('Inter', 400), ('Inter', 600), ('Inter', 800), ('Cinzel', 700), ('Cinzel', 900), ('Unifraktur', 700)))
S = {'D': 'M50 4C60 22 74 38 90 50C74 62 60 78 50 96C40 78 26 62 10 50C26 38 40 22 50 4Z',
     'H': 'M50 92C30 74 6 58 6 34C6 18 18 8 31 8C40 8 47 13 50 21C53 13 60 8 69 8C82 8 94 18 94 34C94 58 70 74 50 92Z',
     'S': 'M50 4C66 24 94 38 94 60C94 73 84 81 73 81C66 81 59 78 55 72C56 82 60 90 68 96H32C40 90 44 82 45 72C41 78 34 81 27 81C16 81 6 73 6 60C6 38 34 24 50 4Z',
     'C': 'M50 4C63 4 73 14 73 26C73 32 71 37 67 41C70 39 73 38 77 38C89 38 97 48 97 59C97 71 88 80 76 80C67 80 59 76 55 69C56 81 60 90 68 96H32C40 90 44 81 45 69C41 76 33 80 24 80C12 80 3 71 3 59C3 48 11 38 23 38C27 38 30 39 33 41C29 37 27 32 27 26C27 14 37 4 50 4Z'}
def suit(s, z, col): return f'<svg class="su" viewBox="0 0 100 100" width="{z}" height="{z}"><path d="{S[s]}" fill="{col}"/></svg>'
SC = {'D': '#c8141f', 'H': '#c8141f', 'C': '#17130f', 'S': '#17130f'}             # the same red and black as the playing cards
CC = {'magic': ('#5b2fc4', '#2b1266', '#e9e1ff'), 'brute': ('#c23c10', '#5e1804', '#ffe3d6'), 'cunning': ('#26752e', '#0d3a14', '#dcf2dd'), 'royal': ('#c9931a', '#6b4a04', '#fff1c9')}
M = 'M671 331 504 31Q215 177 42 267Q264 474 289 558Q293 573 293 593Q293 688 210.0 871.0Q127 1054 99.5 1122.5Q72 1191 72.0 1228.0Q72 1265 84 1292Q112 1354 216.0 1405.5Q320 1457 532 1535Q562 1465 576 1430Q442 1386 429 1320Q426 1306 426 1290Q426 1233 464 1155Q817 1501 850 1535Q939 1476 1001.5 1422.5Q1064 1369 1152 1325L1352 1535Q1472 1470 1593.0 1405.5Q1714 1341 1845 1295Q1684 1185 1675 922L1664 550Q1664 539 1664 528Q1664 366 1779 331L1620 31Q1475 84 1419.5 195.5Q1364 307 1364 504Q1364 518 1364 532L1366 784Q1366 875 1399.0 943.0Q1432 1011 1485 1080Q1284 1227 1184 1239Q1146 1182 1145.5 1104.0Q1145 1026 1141 922L1130 550Q1130 539 1130 528Q1130 347 1225 316L991 31Q937 99 869.0 160.0Q801 221 741 272Q771 307 800.0 382.0Q829 457 830 532L865 1151Q778 1216 730 1216Q718 1216 708 1212Q661 1191 517 1052L530 1029Q605 889 605 797Q605 772 599 750Q572 649 409 437Q503 369 671 331Z'
CSS = FONT + '''*{box-sizing:border-box;margin:0}body{width:822px;height:1122px;overflow:hidden;font-family:Inter;color:#1d1712}.su{flex:none;vertical-align:-.12em}
.card{position:relative;width:822px;height:1122px;padding:72px}.col{display:flex;flex-direction:column;height:978px}
.cz{font-family:Cinzel;font-weight:900}
.p .hd{display:flex;align-items:center;gap:16px;height:84px;color:#fff}.p .hd .cz{font-size:46px;line-height:1;flex:1;min-width:0;white-space:nowrap}.p .hd .bd{width:74px;height:74px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;flex:none}
.p .hp{font-weight:800;font-size:58px;line-height:1;flex:none}.p .hp small{font-size:26px;margin-left:5px}
.art{position:relative;height:var(--art);margin-top:12px;border-radius:26px;display:flex;align-items:center;justify-content:center;gap:6px;border:5px solid #f0c75a;flex:none}
.art img{height:calc(var(--art) * .82)}.art.two img{height:calc(var(--art) * .7);margin:0 -14px}
.info{display:flex;justify-content:space-between;align-items:center;color:#fff;font-weight:600;font-size:27px;height:58px;flex:none;padding:0 6px}.info span{display:flex;align-items:center;gap:9px}.info i{width:21px;height:30px;border-radius:4px;background:#fff;display:inline-block}
.txt{flex:1;min-height:0;background:#fffaf0;border-radius:26px;padding:18px 26px;display:flex;flex-direction:column;justify-content:space-evenly;gap:.4em;font-size:var(--fs);line-height:1.24}
.ab{background:var(--tint);border-radius:16px;padding:.42em .6em}.ab b{font-weight:800;color:var(--c2)}
.ab .bt{display:inline-block;background:#f2c14e;color:#3a2600;font-weight:800;font-size:.74em;line-height:1;letter-spacing:.05em;padding:.32em .6em;border-radius:99px;margin-right:.45em;vertical-align:.08em}.at,.ab{flex:none}.at{display:grid;grid-template-columns:1fr auto;column-gap:18px;align-items:start}.at+.at,.ab+.at{border-top:3px solid #dccfb8;padding-top:.45em}.at .n{font-weight:800;font-size:1.22em;line-height:1.1}.at .d{font-weight:800;font-size:2em;line-height:.95;text-align:right;color:var(--c2);white-space:nowrap}.at .c{font-weight:600;color:#5c4c3a;margin-top:.16em;display:flex;align-items:center;gap:.25em}.at .t{grid-column:1/3;margin-top:.12em}
.a .art{background:radial-gradient(circle at 50% 45%,#e4f1ff,#8db9ea)}.a h2{font-size:56px;line-height:1.02;color:#fff;text-align:center;height:120px;display:flex;align-items:center;justify-content:center}.a .kd{color:#cfe3fb;font-weight:600;font-size:27px;letter-spacing:.12em;text-align:center;height:56px;line-height:56px}
.a .txt{justify-content:center;text-align:center;line-height:1.3}
.pc{background:#fffdf7}.pc .ix{position:absolute;left:78px;top:76px;width:104px;text-align:center;font-weight:800;font-size:92px;line-height:.9;letter-spacing:-.06em}.pc .ix small{display:block;font-size:30px;letter-spacing:0;margin-top:8px;font-weight:800;white-space:nowrap}.pc .ix .su{display:block;margin:10px auto 0}.pc .ix.b{left:auto;top:auto;right:78px;bottom:76px;transform:rotate(180deg)}
.pip{position:absolute;transform:translate(-50%,-50%)}.pip.r{transform:translate(-50%,-50%) rotate(180deg)}
.heal{position:absolute;left:50%;transform:translateX(-50%);font-weight:800;font-size:31px;white-space:nowrap;color:#b3141f}
.e .half{position:absolute;left:72px;right:72px;height:474px;background:#fffaf0;border-radius:26px;padding:26px 34px;text-align:center;display:flex;flex-direction:column}.e .half h3{font-size:58px;line-height:1.05;background:var(--c);color:#fff;border-radius:16px;padding:14px 10px 12px;margin:-8px -16px 0}.e .half img{height:150px;margin:18px auto 10px}.e .half p{font-size:33px;line-height:1.25;font-weight:600;margin:auto 0}
.r .txt{font-size:31px;line-height:1.27;padding:22px 26px}.r h2{color:#f2c14e;font-size:50px;height:86px;line-height:80px;text-align:center}.r li{margin:0 0 .4em 1.05em}.r table{font-size:inherit;line-height:inherit;color:inherit;width:100%;border-collapse:collapse}.r td{padding:.18em 0;border-bottom:2px solid #e4d8c2}.r td+td{text-align:right;padding-left:14px}.r td:last-child{text-align:right;font-weight:800;white-space:nowrap}.r h4{font-weight:800;font-size:31px;color:#14523a;margin:.1em 0}
'''
def attack(a, s):
    cost = 'Free' if not a['total'] else f"{a['total']} pips" + (f", {a['min']} in {suit(s, '1em', SC[s])}" if a['min'] else '')
    return f'<div class="at"><div><div class="n">{a["name"]}</div><div class="c">{cost}</div></div><div class="d">{a["dmg"]}</div>' + (f'<div class="t">{a["text"]}</div>' if a['text'] else '') + '</div>'
def player(p):
    c1, c2, t = CC[p['cls']]; s = p['suit']
    b = p['beats']; cl = f"{p['clsName']}" + (f" <small style='opacity:.85;font-size:.9em;display:flex;align-items:center;gap:7px'>beats {suit(b['suit'], 24, '#fff')} {b['name']}</small>" if b else '')
    r = 'Retreat ' + ('<i></i>' * p['retreat'] if p['retreat'] else 'free')
    ab = f"<div class='ab'>{'<span class=bt>BENCH POWER</span>' if p['ability']['bench'] else ''}<b>&#10022; {p['ability']['name']}:</b> {p['ability']['text']}</div>" if p['ability'] else ''
    return f'''<div class="card p" style="--c2:{c2};--tint:{t};background:radial-gradient(circle at 50% 30%,{c1},{c2})"><div class="col"><div class="hd"><span class="bd">{suit(s, 48, SC[s])}</span><span class="cz fit">{p['name']}</span><span class="hp">{p['hp']}<small>HP</small></span></div>
<div class="art{' two' if len(p['icons']) > 1 else ''}" style="background:radial-gradient(circle at 50% 45%,#fff,{t} 75%)">{''.join(f'<img src="{ico(i)}">' for i in p['icons'])}</div><div class="info"><span>{cl}</span><span>{r}</span></div>
<div class="txt" data-max="35" data-art="400,270">{ab}{''.join(attack(a, s) for a in p['attacks'])}</div></div></div>'''
def act(a):
    return f'''<div class="card a" style="background:radial-gradient(circle at 50% 30%,#2a6fbd,#0d2f5c)"><div class="col"><h2 class="cz">{a['name']}</h2><div class="art"><img src="{ico(a['icon'])}"></div><div class="kd">ACTIVITY</div><div class="txt" data-max="42" data-art="430,360"><div>{a['text']}</div></div></div></div>'''
PIPS = {2: [(0, 0), (0, 6)], 3: [(0, 0), (0, 3), (0, 6)], 4: [(-1, 0), (1, 0), (-1, 6), (1, 6)]}
PIPS[5] = PIPS[4] + [(0, 3)]; PIPS[6] = PIPS[4] + [(-1, 3), (1, 3)]; PIPS[7] = PIPS[6] + [(0, 1.5)]; PIPS[8] = PIPS[7] + [(0, 4.5)]
PIPS[9] = [(x, y) for x in (-1, 1) for y in (0, 2, 4, 6)] + [(0, 3)]; PIPS[10] = PIPS[9][:-1] + [(0, 1), (0, 5)]
FACE = {'J': '1f0cf', 'Q': '1f478', 'K': '1f934'}
def playing(c):
    col = {'S': '#17130f', 'C': '#17130f', 'H': '#c8141f', 'D': '#c8141f'}[c['s']]
    ix = f"<span>{c['r']}</span>{suit(c['s'], 66, col)}" + (f"<small>{c['v']} pips</small>" if c['r'] in 'JQKA' else '')
    if c['r'] == 'A': mid = f'<div class="pip" style="left:411px;top:561px">{suit(c["s"], 380, col)}</div>'
    elif c['r'] in 'JQK':
        L = {'J': 'Jack', 'Q': 'Queen', 'K': 'King'}[c['r']]
        mid = f'<div style="position:absolute;left:206px;right:206px;top:206px;bottom:206px;border:6px solid {col};border-radius:26px;background:{"#fff0ee" if col != "#17130f" else "#f1ede4"};display:flex;align-items:center;justify-content:center"><span style="font-family:Unifraktur;font-weight:700;font-size:{275 if c["r"] == "Q" else 400}px;{"margin-left:-84px;" if c["r"] == "Q" else ""}color:{col};line-height:1">{c["r"]}</span><span style="position:absolute;top:26px;left:26px">{suit(c["s"], 92, col)}</span><span style="position:absolute;bottom:26px;right:26px;transform:rotate(180deg)">{suit(c["s"], 92, col)}</span></div>'
    else: mid = ''.join(f'<div class="pip{" r" if y > 3 else ""}" style="left:{411 + x * 128}px;top:{243 + y * 106}px">{suit(c["s"], 128, col)}</div>' for x, y in PIPS[int(c['r'])])
    h = ''
    if c['heal'] is not None:
        t = 'or heal all' if c['heal'] == 'all' else f"or heal {c['heal']}"
        h = f'<div class="heal" style="top:84px">{t}</div><div class="heal" style="bottom:84px;transform:translateX(-50%) rotate(180deg)">{t}</div>'
    return f'<div class="card pc" style="color:{col}"><div class="ix">{ix}</div><div class="ix b">{ix}</div>{mid}{h}</div>'
EFF = [(('Cursed', '1f300', 'Its next attack does 20 less, whenever that is. Then remove this.', '#5b2fc4'), ('Locked in', '1f512', "Can't retreat on its owner's next turn. Teleport and Teleport Scroll still work. Remove this when that turn ends.", '#6d4a12')),
       (("Can't attack", '1f635-200d-1f4ab', "No attack on its owner's next turn. Remove this when that turn ends, or if it goes to the Bench.", '#b3401a'), ('Resting', '23f3', "The attack it just used can't be used on its owner's next turn. Its other attack can. Remove this when that turn ends.", '#4a5b6b')),
       (('Shell up', '1f6e1', "An attack aimed at it does 30 less. Remove this when its owner's next turn starts.", '#1d5f8a'), ('Charged up', '26a1', "Dragon's Backdraft is ready. Remove this once he uses it or leaves the Arena.", '#a97400')),
       (('Possessed', '1f47b', "The attack Ghost chose can't be used. Remove this when it leaves the Arena.", '#4d3a78'), ('Dragged under', '1f30a', "Can't come back to the Arena on its owner's next turn. Remove this when that turn ends.", '#12606b'))]
def effect(pair):
    h = lambda e, st: f'<div class="half" style="--c:{e[3]};{st}"><h3 class="cz">{e[0]}</h3><img src="{ico(e[1])}"><p>{e[2]}</p></div>'
    return f'<div class="card e" style="background:#33261a">{h(pair[0], "top:72px")}{h(pair[1], "bottom:72px;transform:rotate(180deg)")}</div>'
K = C['k']; PK = K['poker']
def guide(side):  # front: the main game. back: adding up an attack, and the two power-ups for tables that use them
    cube = lambda c, t: f'<span style="display:inline-block;width:26px;height:26px;border-radius:5px;background:{c};vertical-align:-4px;margin-right:10px;border:2px solid #0003"></span>{t}'
    top = '<div class="card r" style="background:radial-gradient(circle at 50% 20%,#1f6b48,#0c3322)"><div class="col">'
    if side == 'front':
        return top + f'''<h2 class="cz">Your turn</h2><div class="txt" style="justify-content:space-between;font-size:28.5px;line-height:1.23"><ol><li><b>Start:</b> cubes and Bench Powers happen now. Asleep? Flip: heads wakes it.</li><li><b>Draw</b> 1 playing card (hold {K['hand']} at most).</li><li><b>One card play:</b> attach a playing card to any of your Players, <b>or</b> use a heart to heal one.</li><li><b>Any time before you attack:</b> play any number of Activity cards, and retreat once.</li><li><b>Attack</b> with your Arena Player. That ends your turn.</li></ol>
<div style="background:#e3f0e6;border-radius:16px;padding:12px 18px"><table><tr><td>{cube('#c3c8cf', 'Silver')}</td><td>10 damage</td></tr><tr><td>{cube('#e0ac2b', 'Gold')}</td><td>50 damage</td></tr><tr><td>{cube('#2f9e44', 'Green: infected')}</td><td>10 a turn</td></tr><tr><td>{cube('#ef7d14', 'Orange: burned')}</td><td>10 a turn</td></tr><tr><td>{cube('#8a3fd1', 'Purple: poisoned')}</td><td>20 a turn</td></tr></table></div></div></div></div>'''
    beats = lambda a, b: f"<tr><td>{suit(a[0], '1em', SC[a[0]])} {a[1]} beats {suit(b[0], '1em', SC[b[0]])} {b[1]}</td><td>+{K['cls']}</td></tr>"
    cu, br, ma = ('S', 'Cunning'), ('C', 'Brute'), ('D', 'Magic')
    return top + f'''<h2 class="cz">When you attack</h2><div class="txt" style="justify-content:space-between;font-size:28px;line-height:1.22"><div><ol><li>Start with the <b>big number</b>.</li><li>Add what the <b>attack's text</b> says.</li><li><b>War Orc on your Bench? +10.</b></li><li>Rage Draught? +20.</li><li>Take away for Cursed, Shell Up, Volcano.</li></ol></div>
<div style="background:#f7e7bd;border-radius:16px;padding:12px 18px"><h4>&#9889; Class power-up (optional)</h4><table>{beats(cu, br)}{beats(br, ma)}{beats(ma, cu)}</table></div>
<div style="background:#f7e7bd;border-radius:16px;padding:12px 18px"><h4>&#9889; Poker power-up (optional)</h4><table><tr><td><b>Best hand</b></td><td style="font-weight:600">attached</td><td>trade in</td></tr><tr><td>Four of a kind</td><td>+{PK['quads']}</td><td>draw 3</td></tr><tr><td>Suited run of 3</td><td>+{PK['sflush']}</td><td>draw 2</td></tr><tr><td>Three of a kind</td><td>+{PK['trips']}</td><td>draw 2</td></tr><tr><td>Run of 3, or a pair</td><td>+{PK['run']}</td><td>draw 1</td></tr><tr><td>3 of one suit</td><td></td><td>draw 1</td></tr></table></div></div></div></div>'''
assert PK['run'] == PK['pair']
def back(kind):
    c1, c2, label = {'player': ('#1f6b48', '#0b2f1f', 'PLAYER'), 'activity': ('#2a6fbd', '#0b2a52', 'ACTIVITY'), 'playing': ('#8f1a26', '#3f070d', ''), 'effect': ('#6b5138', '#2c1f13', 'EFFECT')}[kind]
    lat = ''.join(f'<path d="{S[s]}" transform="translate({x * 68.5 + (34 if y % 2 else 0) - 30} {y * 66 - 8}) scale(.3)"/>' for y in range(18) for x in range(13) for s in ['SHCD'[(x + y) % 4]])
    em = lambda: f'<g transform="translate(411 561)"><circle r="186" fill="{c2}" stroke="#f2c14e" stroke-width="8"/><circle r="168" fill="none" stroke="#f2c14e" stroke-width="3"/><path transform="translate(-122 102) scale(.13 -.13)" d="{M}" fill="#f2c14e"/></g>'
    tx = lambda y, r: f'<g transform="translate(411 {y}) rotate({r})"><rect x="-150" y="-34" width="300" height="68" rx="34" fill="{c2}" stroke="#f2c14e" stroke-width="4"/><text text-anchor="middle" y="12" font-family="Cinzel" font-weight="900" font-size="36" fill="#f2c14e" letter-spacing="3">{label}</text></g>' if label else ''
    return f'<svg width="822" height="1122" viewBox="0 0 822 1122" style="display:block"><defs><radialGradient id="g"><stop offset="0" stop-color="{c1}"/><stop offset="1" stop-color="{c2}"/></radialGradient></defs><rect width="822" height="1122" fill="url(#g)"/><g fill="#f2c14e" opacity=".17">{lat}</g><rect x="78" y="78" width="666" height="966" rx="30" fill="none" stroke="#f2c14e" stroke-width="7"/><rect x="94" y="94" width="634" height="934" rx="22" fill="none" stroke="#f2c14e" stroke-width="2.5"/>{em()}{tx(210, 0)}{tx(912, 180)}</svg>'
FIT = '''()=>{let n=document.querySelector('.fit');if(n){let z=46;while(n.scrollWidth>n.clientWidth&&z>28){z--;n.style.fontSize=z+'px'}}
const t=document.querySelector('[data-max]');if(!t)return null;const c=t.closest('.card'),[hi,lo]=t.dataset.art.split(',').map(Number);let fs=+t.dataset.max,art=hi;
const over=()=>{c.style.setProperty('--fs',fs+'px');c.style.setProperty('--art',art+'px');t.style.justifyContent='flex-start';const o=t.lastElementChild.getBoundingClientRect().bottom>t.getBoundingClientRect().bottom-18;t.style.justifyContent='';return o};
while(over()){if(art>lo)art-=10;else if(fs>20)fs-=.5;else break}return {fs,art,bad:over(),name:n?getComputedStyle(n).fontSize:null,nameover:n?n.scrollWidth>n.clientWidth:false}}'''
slug = lambda s: ''.join(c if c.isalnum() else '-' for c in s.lower()).strip('-')
SN = {'S': 'spades', 'H': 'hearts', 'C': 'clubs', 'D': 'diamonds'}
jobs = [('backs/' + n, back(n.split('-')[0])) for n in ('player', 'activity', 'playing', 'effect')]
n = 0
def add(name, html):
    global n; n += 1; jobs.append((f'fronts/{n:03d}-{name}', html))
for p in C['players']: add('player-' + slug(p['name']), player(p))
for a in C['acts']: add(f"activity-{slug(a['name'])}-{a['n']}", act(a))
for c in C['play']: add(f"playing-{SN[c['s']]}-{c['r'].lower()}", playing(c))
for i, e in enumerate(EFF): 
    for k in (1, 2): add(f"effect-{slug(e[0][0])}-{slug(e[1][0])}-{k}", effect(e))
for k in (1, 2): add(f'guide-{k}', guide('front'))
jobs.append(('backs/guide', guide('back')))
if n != 126: raise SystemExit(f'{n} cards, not 126')
if __name__ == '__main__':
    os.makedirs(OUT + '/fronts', exist_ok=True); os.makedirs(OUT + '/backs', exist_ok=True); rep = {}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg = b.new_page(viewport={'width': 822, 'height': 1122}, device_scale_factor=2)
        for name, html in jobs:
            if ONLY and not any(o in name for o in ONLY.split(',')): continue
            pg.set_content(f'<!DOCTYPE html><style>{CSS}</style>{html}'); pg.evaluate('document.fonts.ready'); r = pg.evaluate(FIT)
            o = pg.evaluate("()=>[...document.querySelectorAll('.r .txt,.half')].some(t=>t.scrollHeight>t.clientHeight+1)")
            if r: rep[name] = r
            if o or (r and (r['bad'] or r['nameover'])): print('DOES NOT FIT', name, r)
            Image.open(io.BytesIO(pg.screenshot())).convert('RGB').save(f'{OUT}/{name}.png', dpi=(600, 600))
        b.close()
    lo = sorted(rep.items(), key=lambda x: x[1]['fs'])[:6]; print('smallest text:', [(k, v['fs'], v['art']) for k, v in lo]); print('cards', n)
