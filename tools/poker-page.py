#!/usr/bin/env python3
"""Packs the poker test table (poker/index.html) into one file, icons included: tools/poker-page.py out.html"""
import base64, json, re, subprocess, sys, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(root)
read = lambda p: open(p, encoding='utf8').read()
m = json.loads(re.search(r'var MAP = (\{.*?\});', read('emoji.js')).group(1))
js = "const D=require('./data.js');console.log(JSON.stringify(D.PLAYERS.filter(p=>!p.event).concat(D.ACTIVITIES).map(x=>x.icon)))"
used = json.loads(subprocess.check_output(['node', '-e', js])) + re.findall(r"'([^']{1,8})'", re.search(r'const STAT = \{.*?\};', read('poker/table.js')).group(0)) + ['🪙']
codes = set()
for u in used:
    t = u.replace('\ufe0f', '')
    while t:
        k = next((k for k in sorted(m, key=len, reverse=True) if t.startswith(k)), None)
        if k: codes.add(m[k]); t = t[len(k):]
        else: t = t[1:]
data = {c: 'data:image/webp;base64,' + base64.b64encode(open(f'emoji/{c}.webp', 'rb').read()).decode() for c in sorted(codes)}
h = read('poker/index.html').replace('<link rel="stylesheet" href="table.css">', '<style>\n' + read('poker/table.css') + '</style>')
for s in ['../data.js', '../engine.js', '../ai.js', 'poker.js', 'icons.js', 'table.js']:
    t = read(os.path.normpath('poker/' + s))
    if s == 'icons.js': t = t.replace('var ICON_DATA = {};', 'var ICON_DATA = ' + json.dumps(data) + ';')
    h = h.replace(f'<script src="{s}"></script>', '<script>\n' + t.replace('</script', '<\\/script') + '\n</script>')
open(sys.argv[1], 'w', encoding='utf8').write(h); print(len(codes), 'icons,', len(h) // 1024, 'KB')
