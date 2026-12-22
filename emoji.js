// Swaps the device's emoji for Fluent Emoji (Microsoft, MIT license; see emoji/LICENSE)
// so every player sees the same icons. Artwork lives in emoji/<codepoints>.svg; the game shows a picture of it
// (rendered at 144px with tools/emoji-png.py), because iPhones draw the SVGs' soft shading blurry.
// All the pictures travel in one file, emoji/icons.pack, which the device keeps until the artwork changes: a new build
// of the game does not download them again. Until the pack is in, an icon on screen loads its own small .webp.
// An icon followed by 🔁 is that Player's second color (tools/alt-icons.py). Those are not in the pack: each loads its own .webp when it is shown.
// Minted cards have icons of their own (-mint, listed in mint.js), out of the pack too, and may carry a color: an invisible mark right
// after the icon (U+E0101 to U+E0107, written by mint.js), which turns into a filter on the picture.
// To add an emoji: drop its SVG in emoji/, add it to MAP below, then run tools/emoji-png.py and tools/icon-pack.py.
(function () {
  var V = '297'; // the build number (tests/run.js checks it)
  var PACK = 'f9314b725d'; // the icon pack's fingerprint, written by tools/icon-pack.py
  var MAP = {"☕":"2615","🤝":"1f91d","💬":"1f4ac","🍅":"1f345","🕊":"1f54a","🐜":"1f41c","🐶":"1f436","🫵":"1faf5","🪨":"1faa8","☄":"2604","🐿":"1f43f","🤺":"1f93a","🥊":"1f94a","👿":"1f47f","🎄":"1f384","⚔":"2694","🏆":"1f3c6","🧟":"1f9df","☠":"2620","🔥":"1f525","💤":"1f4a4","😵‍💫":"1f635-200d-1f4ab","😮‍💨":"1f62e-200d-1f4a8","⏳":"23f3","🔒":"1f512","🩸":"1fa78","👻":"1f47b","🛡":"1f6e1","🪞":"1fa9e","🪤":"1faa4","🧊":"1f9ca","🃏":"1f0cf","🍺":"1f37a","⚡":"26a1","🔇":"1f507","🔊":"1f50a","🤪":"1f92a","🐀":"1f400","💪":"1f4aa","✨":"2728","🪦":"1faa6","🏳":"1f3f3","💅":"1f485","🎯":"1f3af","✌":"270c","🔱":"1f531","💣":"1f4a3","☢":"2622","🍀":"1f340","🧹":"1f9f9","🔥🟥":"1f525-red","🔥🟦":"1f525-blue","🔥🟪":"1f525-purple","🔥⬛":"1f525-black","🔥🟩":"1f525-green","🔥🌈":"1f525-rainbow","🩺":"1fa7a","🤏":"1f90f","👊":"1f44a","🦠":"1f9a0","🎲":"1f3b2","🐕":"1f415","🪃":"1fa83","💎":"1f48e","🌊":"1f30a","🌩":"1f329","🏹":"1f3f9","🍻":"1f37b","🛋":"1f6cb","🐌":"1f40c","💀":"1f480","🎖":"1f396","👑":"1f451","🐇":"1f407","🐢":"1f422","🪙":"1fa99","🎁":"1f381","❤‍🩹":"2764-200d-1fa79","🧙‍♀":"1f9d9-200d-2640","🧙":"1f9d9","🌺":"1f33a","🧚":"1f9da","🧜‍♀":"1f9dc-200d-2640","🧝":"1f9dd","🔮":"1f52e","🪓":"1fa93","🌿":"1f33f","🐈‍⬛":"1f408-200d-2b1b","🌋":"1f30b","👁":"1f441","🐗":"1f417","🐂":"1f402","🐸":"1f438","🏴‍☠":"1f3f4-200d-2620","🔔":"1f514","🎭":"1f3ad","😈":"1f608","🗡":"1f5e1","🦎":"1f98e","🤴":"1f934","👺":"1f47a","🧙‍♂":"1f9d9-200d-2642","👹":"1f479","☃":"2603","💚":"1f49a","🤦‍♀":"1f926-200d-2640","🦌":"1f98c","🧪":"1f9ea","📜":"1f4dc","🌀":"1f300","💰":"1f4b0","🧤":"1f9e4","🚫":"1f6ab","🔗":"1f517","🪶":"1fab6","🗺":"1f5fa","⚰":"26b0","⚫":"26ab","🧚‍♀":"1f9da-200d-2640","🐭":"1f42d","🐉":"1f409","🤶":"1f936","🥶":"1f976","👼":"1f47c","🎶":"1f3b6","🐫":"1f42b","💂":"1f482","🍰":"1f370","🪵":"1fab5","🚗":"1f697","🎈":"1f388","🏋":"1f3cb","🩼":"1fa7c","🎩":"1f3a9","🥸":"1f978","🎅":"1f385","🧦":"1f9e6","🤡":"1f921","🌬":"1f32c","🍖":"1f356","🥴":"1f974","🤧":"1f927","🧝🍬":"1f9dd-stripes","🐶🎅":"1f436-santa","🥚😈":"1f95a-devil","🧙‍♂🟦":"1f9d9-ice","📦🏴‍☠":"1f4e6-pirate","🐘⚪":"1f418-white","👴👵":"1f474-1f475","🎅👀":"1f385-mall","🎅⬛":"1f385-bad","🌺🟥":"1f33a-red","🌿⚪":"1f33f-berries","☃😠":"2603-angry","🐈‍⬛🎄":"1f408-tree","🪵🔥":"1fab5-fire","👕🎄":"1f455-plaid","🍪🧍":"gingerbread","🐙":"1f419","🤌":"1f90c","🎻":"1f3bb","🕹":"1f579","😂":"1f602","🤦":"1f926","👍":"1f44d","👎":"1f44e","❤":"2764","🍲":"1f372","🛷":"1f6f7","🍭":"1f36d","🥛":"1f95b","🔄":"1f504","🏰":"1f3f0","🌟":"1f31f","📬":"1f4ec","🍗":"1f357","⚠":"26a0","🎅🟩":"1f385-grinch","🍅🛸":"sa-missile","🧪🛸":"sa-nanobots","📜🛸":"sa-wormhole","🌀🛸":"sa-airlock","💰🛸":"sa-crate","🧤🛸":"sa-tractor","✨🛸":"sa-fusion","🚫🛸":"sa-short","🍺🛸":"sa-pill","🔮🛸":"sa-telescope","🔗🛸":"sa-dock","🪞🛸":"sa-cloak","🪶🛸":"sa-vat","🗺🛸":"sa-map","🪙🛸":"sa-moonrock","⚰🛸":"sa-junk","🪤🛸":"sa-tripwire","🌌":"1f30c","🌕":"1f315","🌠":"1f320","🍝":"1f35d","🍹":"1f379","🍽":"1f37d","🎰":"1f3b0","🎸":"1f3b8","🏙":"1f3d9","🏠":"1f3e0","🐑":"1f411","🐣":"1f423","👀":"1f440","👟":"1f45f","👣":"1f463","💊":"1f48a","💫":"1f4ab","💵":"1f4b5","💼":"1f4bc","📋":"1f4cb","📡":"1f4e1","📣":"1f4e3","🔌":"1f50c","🔫":"1f52b","🕶":"1f576","🚽":"1f6bd","🛟":"1f6df","🛢":"1f6e2","🥃":"1f943","🥋":"1f94b","🥾":"1f97e","🦴":"1f9b4","🧨":"1f9e8","🧸":"1f9f8","🪂":"1fa82","🪖":"1fa96","⌨":"2328","⏪":"23ea","👾":"1f47e","🍄":"1f344-blue","🦿":"sb-mech","🕳":"1f573","🍸":"1f378","🦾":"1f9be","🤴⬛":"1f934-dark","🦧":"1f9a7","🐛":"1f41b","💻":"1f4bb","🦖":"1f996-kaiju","💀🤖":"1f480-bot","🐀⬜":"1f400-lab","🫧":"1fae7","👽":"1f47d","🤖🟨":"1f916-gold","🛸":"1f6f8","👥":"1f465","⚛":"269b-neon","🥷🟥":"1f977-red","🧑‍🚀":"1f9d1-200d-1f680","🤠":"1f920","🚀":"1f680","🧠":"1f9e0","⏱":"23f1","👤🟦":"sb-survivor","🧑‍🔧":"sb-mechanic","🧙‍♀🔁":"1f9d9-200d-2640-alt","🧙🔁":"1f9d9-alt","🧙‍♂🔁":"1f9d9-200d-2642-alt","🌺🔁":"1f33a-alt","🧚🔁":"1f9da-alt","👻🔁":"1f47b-alt","🧜‍♀🔁":"1f9dc-200d-2640-alt","🧝🔁":"1f9dd-alt","🔮🔁":"1f52e-alt","🪓🔁":"1fa93-alt","🌿🔁":"1f33f-alt","🐈‍⬛🔁":"1f408-200d-2b1b-alt","🐢🔁":"1f422-alt","🌋🔁":"1f30b-alt","👁🔁":"1f441-alt","🐗🔁":"1f417-alt","🐂🔁":"1f402-alt","🐸🔁":"1f438-alt","💪🔁":"1f4aa-alt","🏴‍☠🔁":"1f3f4-200d-2620-alt","🔔🔁":"1f514-alt","🎭🔁":"1f3ad-alt","😈🔁":"1f608-alt","🗡🔁":"1f5e1-alt","🦎🔁":"1f98e-alt","🃏🔁":"1f0cf-alt","👺🔁":"1f47a-alt","🐀🔁":"1f400-alt","⚡🔁":"26a1-alt","🧟🔁":"1f9df-alt","💀🔁":"1f480-alt","🤪🔁":"1f92a-alt","🤴🔁":"1f934-alt","🍻🔁":"1f37b-alt","🐉🔁":"1f409-alt","🐙🔁":"1f419-alt","👿🔁":"1f47f-alt","🎄🔁":"1f384-alt","⚫🔁":"26ab-alt","🧚‍♀🔁":"1f9da-200d-2640-alt","🍪🧍🔁":"gingerbread-alt","🌺🟥🔁":"1f33a-red-alt","🎶🔁":"1f3b6-alt","🧝🍬🔁":"1f9dd-stripes-alt","💂🔁":"1f482-alt","🎩🔁":"1f3a9-alt","👕🎄🔁":"1f455-plaid-alt","🐭🔁":"1f42d-alt","🎅🔁":"1f385-alt","🤦‍♀🔁":"1f926-200d-2640-alt","👹🔁":"1f479-alt","👾🔁":"1f47e-alt","💀🤖🔁":"1f480-bot-alt","🦿🔁":"sb-mech-alt","⚛🔁":"269b-neon-alt","🌀🔁":"1f300-alt","👥🔁":"1f465-alt","🦾🔁":"1f9be-alt","🫧🔁":"1fae7-alt","🤖🟨🔁":"1f916-gold-alt","🦖🔁":"1f996-kaiju-alt","☄🔁":"2604-alt","🛸🔁":"1f6f8-alt","🧠🔁":"1f9e0-alt","🦠🔁":"1f9a0-alt","🕳🔁":"1f573-alt","🐛🔁":"1f41b-alt","🍄🔁":"1f344-blue-alt","📜🔁":"1f4dc-alt","🤠🔁":"1f920-alt","🎯🔁":"1f3af-alt","💻🔁":"1f4bb-alt","⏱🔁":"23f1-alt","🐀⬜🔁":"1f400-lab-alt","👤🟦🔁":"sb-survivor-alt","👽🔁":"1f47d-alt","💰🔁":"1f4b0-alt","🤴⬛🔁":"1f934-dark-alt","⚔🔁":"2694-alt","🥷🟥🔁":"1f977-red-alt","🦧🔁":"1f9a7-alt","🧑‍🔧🔁":"sb-mechanic-alt","🧑‍🚀🔁":"1f9d1-200d-1f680-alt","🍸🔁":"1f378-alt","🦁":"1f981-mint","🐯":"1f42f-mint","🐻":"1f43b-mint","🐼":"1f43c-mint","🐨":"1f428-mint","🦊":"1f98a-mint","🐺":"1f43a-mint","🦝":"1f99d-mint","🐴":"1f434-mint","🦄":"1f984-mint","🐮":"1f42e-mint","🐷":"1f437-mint","🐔":"1f414-mint","🐵":"1f435-mint","🦍":"1f98d-mint","🦣":"1f9a3-mint","🐘":"1f418-mint","🦏":"1f98f-mint","🦛":"1f99b-mint","🐊":"1f40a-mint","🐍":"1f40d-mint","🦕":"1f995-mint","🦈":"1f988-mint","🐋":"1f40b-mint","🐡":"1f421-mint","🦀":"1f980-mint","🦞":"1f99e-mint","🦑":"1f991-mint","🦂":"1f982-mint","🕷":"1f577-mint","🦇":"1f987-mint","🦉":"1f989-mint","🦅":"1f985-mint","🦆":"1f986-mint","🦚":"1f99a-mint","🦜":"1f99c-mint","🐧":"1f427-mint","🦩":"1f9a9-mint","🦔":"1f994-mint","🦡":"1f9a1-mint","🦥":"1f9a5-mint","🐝":"1f41d-mint","🐞":"1f41e-mint","🦋":"1f98b-mint","🐏":"1f40f-mint","🧌":"1f9cc-mint","🥷":"1f977-mint","🤖":"1f916-mint","👸":"1f478-mint","🫅":"1fac5-mint","👮":"1f46e-mint","🕵":"1f575-mint","👨‍🍳":"1f468-200d-1f373-mint","👩‍🎤":"1f469-200d-1f3a4-mint","👨‍🌾":"1f468-200d-1f33e-mint","👩‍🔬":"1f469-200d-1f52c-mint","👩‍🚀":"1f469-200d-1f680-mint","🧑‍🚒":"1f9d1-200d-1f692-mint","👵":"1f475-mint","👴":"1f474-mint","👶":"1f476-mint","🧔":"1f9d4-mint","🧘":"1f9d8-mint","🏇":"1f3c7-mint","🤿":"1f93f-mint","💃":"1f483-mint","🔨":"1f528-mint","🪚":"1fa9a-mint","🥁":"1f941-mint","🎺":"1f3ba-mint","🪆":"1fa86-mint","🧲":"1f9f2-mint","⚓":"2693-mint","🚂":"1f682-mint","🗿":"1f5ff-mint","🪬":"1faac-mint","🧿":"1f9ff-mint","🪄":"1fa84-mint","🕯":"1f56f-mint","🧻":"1f9fb-mint","🪐":"1fa90-mint","🌙":"1f319-mint","⭐":"2b50-mint","☀":"2600-mint","🌪":"1f32a-mint","❄":"2744-mint","🍕":"1f355-mint","🍔":"1f354-mint","🌮":"1f32e-mint","🌭":"1f32d-mint","🍩":"1f369-mint","🍪":"1f36a-mint","🧁":"1f9c1-mint","🥨":"1f968-mint","🥐":"1f950-mint","🥑":"1f951-mint","🥦":"1f966-mint","🌶":"1f336-mint","🌽":"1f33d-mint","🍌":"1f34c-mint","🍉":"1f349-mint","🍍":"1f34d-mint","🍓":"1f353-mint","🥚":"1f95a-mint","🧀":"1f9c0-mint","🥓":"1f953-mint","🍿":"1f37f-mint","🍣":"1f363-mint","🧋":"1f9cb-mint","🌵":"1f335-mint","🌳":"1f333-mint","🌻":"1f33b-mint","🌹":"1f339-mint","🍁":"1f341-mint","🌾":"1f33e-mint","🪴":"1fab4-mint","🪸":"1fab8-mint"};
  var keys = Object.keys(MAP).sort(function (a, b) { return b.length - a.length; });
  var RE = new RegExp(keys.map(function (k) {
    return Array.from(k).map(function (c) { return c + '\ufe0f?'; }).join('');
  }).join('|').replace(/^(.*)$/, '(?:$1)([\u{E0101}-\u{E0107}]?)'), 'gu');
  var TINT = ['hue-rotate(35deg) saturate(1.2)', 'hue-rotate(75deg)', 'hue-rotate(120deg)', 'hue-rotate(165deg)', 'hue-rotate(210deg)', 'hue-rotate(270deg)', 'grayscale(1) brightness(.55) contrast(1.25)'];
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, OPTION: 1, TITLE: 1, INPUT: 1 };
  // pics: code -> address of the picture inside the pack. While the device is asked whether it has the pack (a few
  // thousandths of a second), icons wait in line instead of being downloaded one by one.
  var pics = {}, line = [], warm = [];
  function show(img, code) {
    if (pics[code]) img.src = pics[code];
    else if (line) line.push([img, code]);
    else img.src = 'emoji/' + code + '.webp?h=' + PACK;
  }
  function go() { var l = line; line = null; if (l) l.forEach(function (x) { show(x[0], x[1]); }); }
  // Reads a pack. Returns false if it is damaged or is not the one this build expects (the site can serve the old file
  // for a few minutes after an update); that one is neither used nor kept.
  function open(buf) {
    try {
      var n = new DataView(buf).getUint32(0, true), at = 4 + n, got = {};
      var head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
      if (head.h !== PACK || at + head.f.reduce(function (a, f) { return a + f[1]; }, 0) !== buf.byteLength) return false;
      head.f.forEach(function (f) { got[f[0]] = URL.createObjectURL(new Blob([new Uint8Array(buf, at, f[1])], { type: 'image/webp' })); at += f[1]; });
      pics = got;
      for (var k in got) { var i = new Image(); i.src = got[k]; warm.push(i); } // decoded and held, so icons don't pop in mid-game
      return true;
    } catch (e) { return false; }
  }
  function load() {
    var name = 'm52-icons-' + PACK, url = 'emoji/icons.pack?h=' + PACK, store = null;
    var t = setTimeout(go, 400); // storage that never answers must not leave the icons blank
    Promise.resolve().then(function () { return window.caches.open(name); }) // no storage here (some private windows): just download
      .then(function (c) { store = c; return c.match(url); })
      .then(function (r) { return r && r.arrayBuffer(); })
      .catch(function () { return null; })
      .then(function (buf) {
        var had = !!buf && open(buf);
        clearTimeout(t); go();
        if (had) return;
        return fetch(url).then(function (r) { return r.ok ? r.arrayBuffer() : null; }).then(function (b) {
          if (!b || !open(b) || !store) return;
          return store.put(url, new Response(b)).then(function () { return window.caches.keys(); }).then(function (ks) {
            return Promise.all(ks.map(function (k) { return /^m52-icons-/.test(k) && k !== name ? window.caches.delete(k) : 0; }));
          });
        });
      }).catch(function () { }); // offline or storage full: the single pictures still load
  }
  function swap(node) {
    var t = node.nodeValue;
    if (!t || !node.parentNode || SKIP[node.parentNode.nodeName]) return;
    RE.lastIndex = 0;
    if (!RE.test(t)) return;
    RE.lastIndex = 0;
    var frag = document.createDocumentFragment(), last = 0, m;
    while ((m = RE.exec(t))) {
      if (m.index > last) frag.appendChild(document.createTextNode(t.slice(last, m.index)));
      var img = document.createElement('img');
      img.className = 'emo';
      var code = m[1] ? m[0].slice(0, -2) : m[0]; // the mark is two characters long
      if (m[1]) img.style.filter = TINT[m[1].codePointAt(0) - 0xE0101];
      img.alt = code;
      img.draggable = false;
      show(img, MAP[code.replace(/\ufe0f/g, '')]);
      frag.appendChild(img);
      last = m.index + m[0].length;
    }
    if (last < t.length) frag.appendChild(document.createTextNode(t.slice(last)));
    node.parentNode.replaceChild(frag, node);
  }
  function walk(root) {
    if (root.nodeType === 3) return swap(root);
    if (root.nodeType !== 1 || SKIP[root.nodeName]) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [], n;
    while ((n = w.nextNode())) list.push(n);
    list.forEach(swap);
  }
  new MutationObserver(function (muts) {
    muts.forEach(function (mu) {
      if (mu.type === 'characterData') return swap(mu.target);
      mu.addedNodes.forEach(walk);
    });
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  walk(document.body);
  load();
})();
