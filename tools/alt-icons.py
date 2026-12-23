# The second color of every Player's icon, for a Pick 3 game where both players took the same Player (the challenger's
# copy wears it). Each emoji/<code>.svg gets a recolored twin, emoji/<code>-alt.svg, and its place in the MAP of emoji.js
# under the same icon followed by the 🔁 mark (altIcon in engine.js writes it that way).
#   python3 tools/alt-icons.py      then  python3 tools/emoji-png.py <the changed codes>  and  python3 tools/icon-pack.py
# A new Player needs a line in LOOK. Each rule is (which colors, what they become); the first that fits a color wins, and a
# color no rule fits stays as it is (faces, eyes, gold).
#   which: 'all', 'grey' (hardly any color), 'dark' (dark and hardly any color), or a hue range in degrees (may wrap past 360)
#   becomes: a hue, or '+n' to turn the hue by n; then how much color (x), how light (x); for greys the color amount itself
import re, json, os, colorsys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MARK = '\U0001F501'
LOOK = {
  # Classic
  '1f9d9-200d-2640': [((325, 20), 150, .8, .85)],                       # Red Mage: green
  '1f9d9': [((195, 265), 285, .9, 1.25)],                              # Dark Wizard: purple
  '1f9d9-200d-2642': [('grey', 200, .55, .9), ((195, 330), 200, 1, .9)], # White Wizard: sky blue
  '1f33a': [((290, 360), 215, 1, 1), ((0, 20), 215, 1, 1)],            # Twin Poppies: blue
  '1f9da': [((180, 260), 320, 1, 1), ((0, 36), 275, .8, 1)],           # Pixie: purple, pink wings
  '1f47b': [((290, 360), 290, 1, 1), ('grey', 150, .6, .88), ((200, 290), 150, 1, .88)],  # Ghost: green
  '1f9dc-200d-2640': [((90, 200), 300, .8, 1), ((200, 260), 50, 1, 1)], # Siren: a purple tail
  '1f9dd': [((60, 200), 215, .9, 1)],                                  # Elf: a blue tunic
  '1f52e': [((200, 340), 345, 1.3, 1), ('dark', 345, .45, 1.1)],       # Oracle: a red ball
  '1fa93': [((325, 15), 210, 1, 1)],                                   # Barbarian: a blue blade
  '1f33f': [((50, 170), 5, 1, .9)],                                    # Poison Oak: red
  '1f408-200d-2b1b': [('all', 24, 1.9, 1.35)],                         # Feral Cats: ginger
  '1f422': [((60, 200), 215, 1, 1)],                                   # Giant Turtle: blue
  '1f30b': [((340, 60), 150, 1, .95)],                                 # Volcano: green lava
  '1f441': [((0, 60), 210, 1.2, 1.15), ((330, 360), 210, 1.2, 1.1)],   # Cyclops: a blue eye
  '1f417': [((335, 20), 210, 1, 1), ('all', 24, .3, 1.1)],             # War Orc: brown, blue war paint
  '1f402': [((30, 60), '+0', 1, 1), ((340, 30), 215, .7, 1.05), ('grey', 215, .3, 1)],  # Minotaur: slate blue
  '1f438': [((70, 200), 280, .8, 1)],                                  # Frogzilla: purple
  '1f4aa': [((0, 60), 205, .75, 1)],                                   # Demi God: blue
  '1f3f4-200d-2620': [('dark', 355, .75, 2.4), ((200, 340), 355, .75, 1.6)],  # Pirate Gang: a red flag
  '1f514': [((0, 60), 175, .75, .85)],                                 # Hunchback: an old green bell
  '1f3ad': [((180, 260), 320, 1, 1), ((0, 60), 140, .8, .85)],         # Shapeshifter: pink and green
  '1f608': [((250, 340), 200, 1.3, 1.1)],                              # Grendel: teal
  '1f5e1': [((0, 60), 140, .75, 1)],                                   # Cloaked Stranger: a green cloak
  '1f98e': [((70, 200), 18, 1, 1)],                                    # Reptilian: orange
  '1f0cf': [('grey', 260, .35, .72), ('all', '+150', 1, 1)],           # Jester: purple card
  '1f47a': [((325, 20), 105, .75, .85)],                               # Goblin: green
  '1f400': [((325, 20), '+0', 1, 1), ('all', 26, .42, 1.15)],          # Street Rat: brown
  '26a1': [('all', 210, 1, 1)],                                        # Zeus: a blue bolt
  '1f9df': [((130, 230), 285, 1, 1.05), ('grey', 285, .25, 1)],        # Zombie: purple
  '1f480': [('dark', '+0', 1, 1), ('all', 42, .75, .82)],              # Undead Barbarian: old yellow bone
  '1f92a': [((15, 65), 190, .8, 1), ((270, 345), 20, 1, 1)],           # Village Idiot: blue in the face
  '1f934': [((180, 260), 350, .85, .9)],                               # Jolly King: a red coat
  '1f37b': [((10, 60), 350, .8, .72)],                                 # Tavern Keeper: red ale
  '1f409': [((70, 200), 0, .85, 1), ((290, 350), 45, 1, 1)],           # Dragon: red
  '1f419': [((330, 60), 260, .85, 1)],                                 # Kraken: purple
  # Christmas
  '1f47f': [((70, 200), 205, 1, 1.15)],                                # Mr Grinch: ice blue
  '1f384': [((70, 200), 205, .8, 1.35)],                               # Christmas Tree: frosted blue
  '26ab': [('all', 10, .5, 1.8)],                                      # Lump of Coal: glowing red
  '1f9da-200d-2640': [((225, 330), 165, 1, .95)],                      # Sugar Plum Fairy: mint
  'gingerbread': [((0, 50), 350, .9, .85)],                            # Gingerbread Man: red velvet
  '1f33a-red': [((325, 25), 260, .8, 1.15)],                           # Twin Poinsettias: purple
  '1f3b6': [('all', 350, .75, 1.9)],                                   # Carolers: red
  '1f9dd-stripes': [((325, 13), 215, .9, 1)],                          # Workshop Elf: blue stripes
  '1f482': [((315, 15), 215, 1, 1)],                                   # Nutcracker: a blue coat
  '1f3a9': [((310, 20), 45, 1, 1), ('all', 150, .5, 1.1)],             # Scrooge: green with a gold band
  '1f455-plaid': [('all', '+215', 1, 1)],                              # Ugly Sweater: blue and purple
  '1f42d': [((330, 60), '+0', 1, 1), ('all', 26, .5, 1.8)],            # Rat King: brown
  '1f385': [((325, 13), 215, .95, 1)],                                 # Jolly St Nick: in blue
  '1f926-200d-2640': [((225, 320), 160, .8, .9)],                      # Stressed Mom: a green shirt
  '1f479': [((225, 360), 205, 1, 1)],                                  # Kraumpus: blue
  # Space Bar
  '1f47e': [('all', 130, 1.3, .95)],                                   # AI Overlord: green
  '1f480-bot': [((330, 30), '+0', 1, 1), ('dark', '+0', 1, 1), ('all', 28, .6, .85)],  # Kill Bot: copper
  'sb-mech': [((330, 30), '+0', 1, 1), ('all', 85, .35, .95)],         # Battle Mech: army green
  '269b-neon': [((70, 170), 315, 1, 1.1)],                             # Nuclear Reactor: neon pink
  '1f300': [('all', 8, 1, 1)],                                         # The Singularity: red
  '1f465': [('all', 200, .8, 2.3)],                                    # Mutant Clones: blue
  '1f9be': [('all', 42, .75, .88)],                                    # Cyborg: gold
  '1fae7': [('all', '+150', 1.2, .95)],                                # Liquid Metal: green and gold
  '1f916-gold': [('all', '+170', .85, 1)],                             # Loyal Droid: blue
  '1f996-kaiju': [((70, 200), 280, 1, 1.25)],                          # Kaiju: purple
  '2604': [((315, 40), 140, .85, .85)],                                # Comet: green
  '1f6f8': [((35, 70), 130, 1, 1), ((170, 220), 325, 1, 1), ('all', 355, .5, .95)],  # Mothership: red, green beam
  '1f9e0': [('all', 130, .7, .9)],                                     # The Brain: green
  '1f9a0': [((70, 200), 310, .8, 1)],                                  # Space Parasite: pink
  '1f573': [('grey', 20, .85, .85), ('all', 15, 1, 1.5)],              # Black Hole: a burning rim
  '1f41b': [((70, 220), 32, 1, 1)],                                    # Giant Sand Worm: sand
  '1f344-blue': [((180, 270), 300, .9, 1)],                            # Ancient Fungus: purple
  '1f4dc': [('all', 200, .7, .95)],                                    # The Prophecy: blue paper
  '1f920': [((0, 28), 215, .9, 1.05)],                                 # Space Cowboy: a blue hat
  '1f3af': [('all', '+170', 1, .95)],                                  # Bounty Hunter: green target
  '1f4bb': [((170, 260), 130, .85, .85)],                              # Hacker Kid: green screen
  '23f1': [((300, 360), 190, 1, 1), ('dark', 355, .6, 1.7), ((220, 300), 355, 1, 1.5)],  # Time Traveller: red
  '1f400-lab': [((325, 25), '+0', 1, 1), ('all', 205, .6, .82)],       # Lab Rat: blue
  'sb-survivor': [((335, 25), 280, .8, 1.1)],                          # Lone Survivor: purple hair
  '1f47d': [((70, 200), 275, .8, 1)],                                  # Little Green Men: purple
  '1f4b0': [((0, 60), 140, .8, .85)],                                  # Crime Boss: a green bag
  '1f934-dark': [((330, 30), 200, 1, 1.1), ('dark', 355, .7, 1.9)],    # Emperor: a red coat
  '2694': [('all', 42, .8, .85)],                                      # Chosen One: golden swords
  '1f977-red': [((325, 14), 215, .9, 1)],                              # Rebel Princess: blue
  '1f9a7': [((0, 45), 270, .6, 1)],                                    # Fuzzy Sidekick: purple
  'sb-mechanic': [((180, 260), 135, .75, .85)],                        # Genius Mechanic: green
  '1f9d1-200d-1f680': [('grey', 25, .9, .72), ((190, 340), 25, 1, .72)],  # Rookie Cadet: an orange suit
  # The summer deck (tools/make-summer.py)
  'su-emperor': [('dark', 355, .7, 1.9), ((330, 30), '+0', 1, 1)],     # Emperor on Vacation: a red coat
  'su-dark-lord': [((325, 40), 275, .9, 1)],                           # Sunburned Lord: purple
  'su-kill-bot': [((325, 20), 215, 1, 1), ((180, 260), 45, 1, 1), ('grey', 28, .4, .92)],  # Snorkel Bot: copper, a blue mask
  'su-kaiju': [((70, 180), 280, 1, 1.25)],                             # Surfing Kaiju: purple
  'su-sand-worm': [((20, 60), 130, .9, 1)],                            # Beach Worm: green
  'su-mothership': [('grey', 355, .5, .95)],                           # Cruise Mothership: red
  'su-tourists': [((70, 200), 275, .8, 1)],                            # Little Green Tourists: purple
  'su-bartender': [((0, 65), 300, .8, 1)],                             # Poolside Bartender: a purple drink
  'su-pirates': [('dark', 355, .75, 2.4)],                             # Popsicle Pirates: a red flag
  'su-sidekick': [((0, 45), 200, .8, .95)],                            # Shaved Sidekick: blue
  'su-sun': [((0, 65), 345, 1, 1)],                                    # The Sun: pink
  'su-cowboy': [((10, 32), 215, .9, 1.05)],                            # Beach Cowboy: a blue hat
  'su-brain': [((290, 350), 165, .7, .95)],                            # Brain Freeze: mint
  'su-black-hole': [((25, 60), 330, 1, .95), ((325, 20), 215, 1, 1)],  # Swimming Hole: a pink deck
  'su-fungus': [((180, 270), 300, .9, 1)],                             # Shady Fungus: purple
  'su-droid': [((25, 60), 205, .85, 1)],                               # Snack Bar Droid: blue
  'su-lab-rat': [((325, 25), '+0', 1, 1), ((30, 60), '+0', 1, 1), ('all', 205, .6, .82)],  # Boardwalk Rat: blue
  'su-chosen-one': [('all', '+150', 1, 1)],                            # Chosen Splasher: other colors
  'su-crime-boss': [((28, 60), 185, .8, .95)],                         # Offshore Boss: teal
  'su-cadet': [((290, 350), 45, 1, .95)],                              # Floatie Cadet: a yellow float
  'su-comet': [('all', '+120', 1, 1)],                                 # Firework Comet: other colors
  'su-parasite': [((90, 180), 280, .8, 1)],                            # Pool Parasite: purple
  'su-shark': [('grey', 215, .55, .9)],                                # Space Shark: blue
  'su-seagull': [('grey', 25, .45, .8), ((180, 260), 25, .6, .8)],     # Seagull Gang: brown
  'su-grill': [((340, 15), 215, 1, 1)],                                # Runaway Grill: blue
  'su-dad': [((175, 215), 110, .8, .95)],                              # Vacation Dad: a green shirt
  'su-truck': [((280, 360), 165, .9, .95)],                            # Ice Cream Truck: mint
  'su-mosquito': [('all', 150, .9, 1)],                                # Mosquito Swarm: green
  'su-lifeguard': [((325, 20), 215, 1, 1)],                            # Lifeguard Droid: blue
  '1f378': [((60, 170), 325, 1, 1)],                                   # Cantina Owner: a pink drink
}
def becomes(rgb, rules):
    h, l, s = colorsys.rgb_to_hls(*rgb); H = h * 360
    grey = s < .22 or l > .965 or l < .045
    for which, to, sat, light in rules:
        if which == 'all': fit = True
        elif which == 'grey': fit = grey
        elif which == 'dark': fit = l < .3 and s < .45
        else: a, b = which; fit = not grey and (a <= H < b if a < b else H >= a or H < b)
        if not fit: continue
        if to == '+0': return rgb
        if isinstance(to, str): return colorsys.hls_to_rgb((h + float(to) / 360) % 1, min(1, l * light), min(1, s * sat))
        S = sat if which in ('grey', 'dark') or (which == 'all' and s < .22) else min(1, s * sat)
        return colorsys.hls_to_rgb(to / 360, min(1, l * light), min(1, S))
    return rgb
def recolor(svg, rules): # a mask keeps its colors: the Workshop Elf's stripes are cut out by looking for red
    return ''.join(x if x.startswith('<mask') else paint(x, rules) for x in re.split(r'(<mask.*?</mask>)', svg, flags=re.S))
def paint(svg, rules):
    def hexed(m):
        x = m.group(1); a = ''
        if len(x) in (4, 8): n = len(x) // 4; x, a = x[:-n], x[-n:]
        if len(x) == 3: x = ''.join(c * 2 for c in x); a = a * 2
        if len(x) != 6: return m.group(0)
        r = becomes([int(x[i:i + 2], 16) / 255 for i in (0, 2, 4)], rules)
        return '#' + ''.join('%02X' % round(v * 255) for v in r) + a
    svg = re.sub(r'(?<![\w(])#([0-9A-Fa-f]{3,8})\b', hexed, svg)
    for name, x in (('white', 'FFFFFF'), ('black', '000000')):
        svg = re.sub(r'((?:fill|stop-color|stroke)=")%s"' % name, lambda m: m.group(1) + hexed(re.match('#(.*)', '#' + x)) + '"', svg)
    def shade(m): # the tint of a soft inner shadow
        v = m.group(1).split()
        if len(v) == 20 and all(float(v[i]) == 0 for i in (0, 1, 2, 3, 5, 6, 7, 8, 10, 11, 12, 13)):
            for i, c in zip((4, 9, 14), becomes([min(1, max(0, float(v[i]))) for i in (4, 9, 14)], rules)): v[i] = '%.4g' % c
        return 'values="' + ' '.join(v) + '"'
    return re.sub(r'values="([^"]+)"', shade, svg)
if __name__ == '__main__':
    p = root + '/emoji.js'; src = open(p, encoding='utf8').read()
    m = re.search(r'var MAP = (\{.*?\});', src); MAP = {k: v for k, v in json.loads(m.group(1)).items() if not v.endswith('-alt')}
    icon = {v: k for k, v in MAP.items()}; changed = []
    for code, rules in LOOK.items():
        out = recolor(open(f'{root}/emoji/{code}.svg', encoding='utf8').read(), rules); f = f'{root}/emoji/{code}-alt.svg'
        if not os.path.exists(f) or open(f, encoding='utf8').read() != out: open(f, 'w', encoding='utf8').write(out); changed.append(code + '-alt')
        MAP[icon[code] + MARK] = code + '-alt'
    new = src[:m.start(1)] + json.dumps(MAP, ensure_ascii=False, separators=(',', ':')) + src[m.end(1):]
    if new != src: open(p, 'w', encoding='utf8').write(new)
    print(' '.join(changed))
