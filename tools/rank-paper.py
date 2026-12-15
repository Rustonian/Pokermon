"""Motley52 card rankings: works out every Player's on-paper score and writes it into data.js.

Run from the repo folder after changing a card:   python3 tools/rank-paper.py          (prints the scores)
                                                  python3 tools/rank-paper.py --write  (also updates data.js)

On paper = 40% Offense + 35% Durability + 25% Utility, then scaled so the average regular card is 50,
the same scale as a win rate. The inputs below are read by hand from data.js: effects are turned into rough
damage, coin flips count at their average, and Utility is a 0 to 10 call on what the ability and side effects do.
Since Dec 15 the character rankings go by ranked wins and losses alone; this score only settles ties (cardRanks in engine.js).

Columns: name, class, effective HP, retreat cards, big attack value, its cost, small attack value, its cost,
utility 0-10, note. Effective HP adds dodges, revives, armor and regrow.
"""
import re, statistics as st, sys, os

P = {
 'witch':            ('Red Mage','Magic',      80,0,  50,15, 35,6, 7,'Teleport, Curse'),
 'wizard':           ('Dark Wizard','Magic',   90,1,  70,22, 60,15,2,''),
 'twin_poppies':     ('Twin Poppies','Magic',  80,1,  60,15, 40,6, 5,'Sleep, split bite'),
 'pixie':            ('Pixie','Magic',        100,0,  40,5,  40,0, 8,'Revival counted as +40 HP; Dust heals bench'),
 'ghost':            ('Ghost','Magic',        140,1,  40,9,  40,9, 9,'Apparition 50% = x2 HP; Possession'),
 'siren':            ('Siren','Magic',         90,1,  60,18, 35,9, 5,'Lure'),
 'elf':              ('Elf','Magic',           80,1,  50,14, 30,8, 6,'Heal, hits bench'),
 'gypsy':            ('Oracle','Magic',        80,1,  40,15, 35,6, 6,'Draw, Foresight'),
 'shapeshifter':     ('Shapeshifter','Magic',  80,1,  60,12, 30,8, 5,'Mimic'),
 'barbarian':        ('Barbarian','Brute',    100,1,  60,20, 40,12,1,''),
 'poison_oak':       ('Poison Oak','Brute',   110,2,  60,18, 50,6, 4,'Poison 20/turn'),
 'snapping_turtle':  ('Giant Turtle','Brute', 120,2,  45,15, 40,6, 3,'Shell Up'),
 'volcanic_rock':    ('Volcano','Brute',      162,3,  90,30, 40,8, 3,'Armor 10 = x1.25 HP'),
 'cyclops':          ('Cyclops','Brute',      110,2,  70,22, 50,12,4,'Hits bench'),
 'orc':              ('War Orc','Brute',      110,2,  60,16, 40,12,3,''),
 'minotaur':         ('Minotaur','Brute',     130,2,  55,24, 25,8, 3,'Bull Rush halved for recharge'),
 'frogzilla':        ('Frogzilla','Brute',    110,2,  80,26, 35,8, 5,'Bench splash, lure'),
 'demi_god':         ('Demi God','Brute',     170,2,  65,24,  0,0, 2,'Immortality counted as +40 HP'),
 'zombie_cat_herd':  ('Feral Cats','Cunning', 100,1,  50,15, 20,6, 2,'Nine Lives ~ +30 HP'),
 'pirate_gang':      ('Pirate Gang','Cunning',110,1,  70,20, 15,8, 5,'Plunder steals'),
 'hunchback':        ('Hunchback','Cunning',   80,1,  60,15, 25,6, 3,''),
 'grendel':          ('Grendel','Cunning',    115,2,  65,24, 35,9, 7,'Dread ~ +25 HP; steals'),
 'rogue':            ('Cloaked Stranger','Cunning',90,1,50,12,30,8, 4,'Free swap'),
 'reptilian':        ('Reptilian','Cunning',  130,1,  65,16, 30,9, 5,'Regrow ~ +30 HP; Curse'),
 'good_king':        ('Jolly King','Cunning', 100,2,  60,22, 60,14,7,'Team heal'),
 'goblin':           ('Goblin','Cunning',      70,1,  40,18, 35,8, 5,'Pickpocket'),
 'street_rat':       ('Street Rat','Cunning',  80,1, 120,14, 20,0, 8,'Dodge = x2 HP; Plague'),
 'lightning_goddess':('Zeus','Classless',     100,1,  50,30, 50,8, 3,'Hurts own bench'),
 'white_wizard':     ('White Wizard','Classless',90,1,60,20, 40,8, 6,'Heals, Pure Heart'),
 'zombie_barbarian': ('Zombie','Classless',    90,1,  55,25, 50,10,6,'Infection spreads'),
 'undead_barbarian': ('Undead Barbarian','Classless',80,1,50,22,40,12,3,'Heavy recoil'),
 'village_idiot':    ('Village Idiot','Classless',60,0, 25,0,  0,2, 3,'Joke card on purpose'),
}

# Christmas Players: scored on the same scale as the regular roster, but left out of the scaling itself
X = {
 'kraumpus':         ('Kraumpus','Magic',     120,2,  75,20, 35,9, 5,'Lure, no retreat'),
 'snowman':          ('Abominable Snowman','Brute',140,2,70,22,40,10,5,'Freeze, hits bench'),
 'grinch':           ('Mr Grinch','Cunning',  130,1,  60,24, 40,8, 7,'Change of Heart counted as +40 HP; Steal Christmas'),
 'stressed_mom':     ('Stressed Mom','Classless',80,1,40,24, 30,3, 5,'Hurts both benches, cheap heal'),
 'rudolph':          ('Rudolph','Magic',       80,0,  50,14, 20,6, 6,'Bench boost'),
 'xmas_tree':        ('Christmas Tree','Brute',110,3,  65,24, 50,8, 4,'Extra Activity card when knocked out'),
 'coal':             ('Lump of Coal','Brute', 200,3,  20,3,  20,3, 0,'One feeble attack'),
 'sugar_plum':       ('Sugar Plum Fairy','Magic',90,0,70,14, 20,0, 9,'Sugar Coma ~ x1.5 HP'),
 'rat_king':         ('Rat King','Cunning',   100,1,  80,16, 40,0, 6,'Free sleep, infection'),
}

def scale(lo, hi, v): return max(0, min(100, 100 * (v - lo) / (hi - lo)))  # a Christmas card past the regular range is held to it
def parts(v):
    return v[4], (v[4] / max(v[5], 5) + v[6] / max(v[7], 5)) / 2, v[2] - 10 * v[3], v[8] * 10

reg = {k: parts(v) for k, v in P.items()}
rng = [(min(p[i] for p in reg.values()), max(p[i] for p in reg.values())) for i in range(3)]
def raw(p):
    power, eff, dur, util = p
    off = (scale(*rng[0], power) + scale(*rng[1], eff)) / 2
    return 0.40 * off + 0.35 * scale(*rng[2], dur) + 0.25 * util
m = st.mean(raw(p) for p in reg.values()); sd = st.pstdev(raw(p) for p in reg.values())
paper = {k: round(50 + 12 * (raw(parts(v)) - m) / sd) for k, v in {**P, **X}.items()}

for k, v in sorted({**P, **X}.items(), key=lambda kv: -paper[kv[0]]):
    print(f"{paper[k]:>4}  {v[0]}")

if '--write' in sys.argv:
    path = os.path.join(os.path.dirname(__file__), '..', 'data.js')
    js = open(path, encoding='utf8').read()
    for k, n in paper.items():
        pat = re.compile(r"(\{ id: '" + k + r"',[^\n]*?retreat: \d+,)( paper: \d+,)?")
        js, c = pat.subn(lambda mm: mm.group(1) + f' paper: {n},', js, count=1)
        if not c: sys.exit('Could not find ' + k + ' in data.js')
    open(path, 'w', encoding='utf8').write(js)
    print('data.js updated')
