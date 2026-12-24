# Makes the migration for a merge: every statement of supabase/schema.sql that is not, word for word, in the schema of another
# commit (the live site's, usually origin/main), in the file's order, with the drop that has to come before a re-added
# constraint, policy or trigger. Comments are ignored. Usage, from the repo:
#   python3 tools/schema-diff.py origin/main > supabase/after-christmas.sql
# Check it on a copy first if you can: load the old schema, run this, and compare with the new schema loaded fresh.
import re, sys, subprocess
def split(sql):
    out, cur, i, n = [], [], 0, len(sql)
    buf = ''
    while i < n:
        c = sql[i]
        if sql.startswith('--', i):
            j = sql.find('\n', i); j = n if j < 0 else j
            buf += sql[i:j]; i = j; continue
        if c == "'":
            j = i + 1
            while j < n:
                if sql[j] == "'" and sql[j+1:j+2] == "'": j += 2; continue
                if sql[j] == "'": break
                j += 1
            buf += sql[i:j+1]; i = j + 1; continue
        m = re.match(r'\$(\w*)\$', sql[i:])
        if m:
            tag = m.group(0); j = sql.find(tag, i + len(tag)); j = n if j < 0 else j + len(tag)
            buf += sql[i:j]; i = j; continue
        if c == ';':
            out.append(buf.strip()); buf = ''; i += 1; continue
        buf += c; i += 1
    if buf.strip(): out.append(buf.strip())
    return out
def norm(st):
    lines = [l for l in st.split('\n') if not l.strip().startswith('--')]
    return re.sub(r'\s+', ' ', '\n'.join(lines)).strip()
old = subprocess.run(['git', 'show', sys.argv[1] + ':supabase/schema.sql'], capture_output=True, text=True, cwd=__import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__)))).stdout
new = open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__))), 'supabase', 'schema.sql')).read()
have = {norm(s) for s in split(old)}
keep = []
for s in split(new):
    if not norm(s) or norm(s) in have: continue
    m = re.search(r'alter table (\S+) add constraint (\w+)', s, re.I)
    if m: keep.append(f'alter table {m.group(1)} drop constraint if exists {m.group(2)}')
    m = re.search(r'create policy ("[^"]+") on (\S+)', s, re.I)
    if m: keep.append(f'drop policy if exists {m.group(1)} on {m.group(2)}')
    m = re.search(r'create trigger (\w+) .*? on (\S+)', s, re.I | re.S)
    if m: keep.append(f'drop trigger if exists {m.group(1)} on {m.group(2)}')
    keep.append(s)
print('\n\n'.join(s + ';' for s in keep))
