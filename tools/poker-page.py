#!/usr/bin/env python3
"""Makes poker/table.js and poker/icons.js, and with a file name also packs the whole test table into one page:
     tools/poker-page.py [out.html]
   table.js is table.src.js with every //@duel line filled in from app.js, so the poker table runs the duel screen's own code.
   Run it after changing app.js, emoji.js or table.src.js."""
import base64, json, re, subprocess, sys, os
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
read = lambda p: open(p, encoding='utf8').read()
app = read('app.js')
def part(a, b):
    assert app.count(a) == 1 and app.count(b) == 1, (a, b); return app[app.index(a):app.index(b)]
def fn(name):
    m = re.search(r'^  (?:async )?function ' + name + r'\(', app, re.M); assert m, name
    first = app[m.start():app.index('\n', m.start())]
    return first + '\n' if first.endswith('}') and first.count('{') == first.count('}') else app[m.start():app.index('\n  }\n', m.start()) + 5]
def const(start):
    i = app.index('  ' + start); return app[i:app.index('\n', i) + 1]
def sub(t, *pairs):
    for a, b in pairs: assert a in t, a; t = t.replace(a, b)
    return t
h = '  // ---------- '
DUEL = {
    'tips': const('let tipFor = null') + fn('showTip') + part("  function hideTip() {", '  function toast(msg) {'),
    'sheets': fn('toast') + part(h + 'sheets (bottom panels) ----------', h + 'lobby ----------'),
    'helpers': sub(part(h + 'helpers ----------', h + 'rendering ----------'), ('function liveDmg(', 'function duelLive('), ('function showDetail(', 'function duelDetail('), ('function actUsable(', 'function duelUsable(')) + fn('defStats'),
    'prompts': fn('renderPrompt') + const('const isSay = ') + const('const ACT_LINES = ') + const('const isActPlay = ') + fn('logLine'),
    'moves': part('  function pcEl(owner, iid)', h + 'pick your team ----------') + fn('flyIn') + fn('pickArena'),
    'hand': sub(part(h + 'playing cards ----------', h + 'attack / retreat / end ----------'), ('function actTargets(', 'function duelTargets('), ('function playActOn(', 'function duelPlayOn('), ('E.act(v, card.k)', 'actDef(v, card.k)'), ('E.act(v, a.k)', 'actDef(v, a.k)')),
    'tomatoes': fn('tomLayer') + const('const calm = ') + sub(fn('tomFly'), ("side === 'opp'", "side !== 'mine'"), ("'emoji/1f345.svg'", "iconSrc('1f345')")) + part('  const SPLAT_SVG = ', '  function tomSplat(') + fn('tomSplat') + fn('tomTick'),
    'turn': fn('doRetreat') + fn('doHeartDraw') + fn('confirmEnd'),
}
src = read('poker/table.src.js')
for k, v in DUEL.items():
    assert f'  //@duel {k}\n' in src, k; src = src.replace(f'  //@duel {k}\n', f'  // ---- from app.js: {k} ----\n' + v)
open('poker/table.js', 'w', encoding='utf8').write('// MADE BY tools/poker-page.py from table.src.js and app.js. Do not edit.\n' + src)
m = json.loads(re.search(r'var MAP = (\{.*?\});', read('emoji.js')).group(1))
open('poker/icons.js', 'w', encoding='utf8').write("// The game's own icons for the poker table: emoji -> picture (made from MAP in emoji.js by tools/poker-page.py)\nvar ICON_MAP = " + json.dumps(m, ensure_ascii=False) + ';\nvar ICON_DATA = {};\n')
if len(sys.argv) > 1:
    js = "const D=require('./data.js');console.log(JSON.stringify(D.PLAYERS.filter(p=>!p.event).concat(D.ACTIVITIES).map(x=>x.icon)))"
    text = ''.join(json.loads(subprocess.check_output(['node', '-e', js]))) + src + '\U0001f4ac' # E.SAY, the chat balloon
    text = text.replace('\ufe0f', ''); codes = set()
    for k in sorted(m, key=len, reverse=True):
        if k in text: codes.add(m[k]); text = text.replace(k, ' ')
    data = {c: 'data:image/webp;base64,' + base64.b64encode(open(f'emoji/{c}.webp', 'rb').read()).decode() for c in sorted(codes)}
    css = (read('style.css') + '\n' + read('poker/table.css')).replace('data-theme', 'data-skin') # an artifact page sets data-theme itself
    out = re.sub(r'\?v=\d+', '', re.sub(r'<!--online-->.*?<!--/online-->\n', '', read('poker/index.html'), flags=re.S)).replace('<title>Motley Poker</title>', '<title>Motley Poker test table</title>').replace('data-theme="felt"', 'data-skin="felt"').replace('<link rel="stylesheet" href="../style.css">\n', '').replace('<link rel="stylesheet" href="table.css">', '<style>\n' + css + '</style>')
    for s in re.findall(r'<script src="([^"]+)"></script>', out):
        t = read(os.path.normpath('poker/' + s))
        if s == 'icons.js': t = t.replace('var ICON_DATA = {};', 'var ICON_DATA = ' + json.dumps(data) + ';')
        out = out.replace(f'<script src="{s}"></script>', '<script>\n' + t.replace('</script', '<\\/script') + '\n</script>')
    open(sys.argv[1], 'w', encoding='utf8').write(out); print(len(codes), 'icons,', len(out) // 1024, 'KB')
