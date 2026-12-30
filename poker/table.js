// MADE BY tools/poker-page.py from table.src.js and app.js. Do not edit.
// The Motley Poker table. Online it shows the server's table; without a table id it is one person against the computer, for practice.
// EDIT table.src.js, not table.js: tools/poker-page.py makes table.js by filling in every //@duel line with the duel screen's own
// code from ../app.js (cards, pop-ups, the hand, drag and drop, retreat, draw, end turn), so the two always look and work the same.
(function () {
  const K = window.MOTLEY_POKER, E = window.POKERMON, D = E.DATA, SFX = window.POKERMON_SFX, $ = s => document.querySelector(s);
  const NET = window.POKER_NET || null; // online: the server runs the table (net.js) and S.T is only what this seat may see. Without it, a practice table played here
  let N = {}; // what came with the last look: who is waiting, the next deal, is it practice
  const ME = 0, TURN = 60, COIN = '🪙';
  const REGULARS = ['SirFlagon', 'OldMags', 'Turnip_Knight', 'ThimbleWitch', 'BrotherHops', 'goblinbreath', 'LadyPumpernickel', 'Mudfoot', 'BardOfBadLuck', 'Wobbly_Wat'];
  let S = { T: null, foes: 2, purse: 20, clock: true, fast: false, name: 'Ruston' }; // everything worth keeping
  const app = { mode: 'poker', fly: [], betN: 0, paidHand: 0, outs: {}, snap: null, strip: null, aim: false, says: {}, chatSeen: 0, view: null, seat: 0, sel: new Set(), fresh: new Set(), order: {}, prev: null, coin: null, pick: null, box: null, hits: null, ovKey: '', autoTm: null, logN: null, map: null };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const desk = () => false, arcadeOk = () => false, xs = t => t, DEAL_GAP = 230;
  // the duel screen's Sci-fi parts, switched off: a poker table deals Classic Players only
  let deckOnce = null; const plainOut = t => t, PWORDS = { m: {} }, mslFly = () => { };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  // ---------- the duel screen's parts ----------
  let handlers = [], sheetH = [], sheetTok = 0, suppressClick = 0;
  const on = fn => { handlers.push(fn); return `data-h="${handlers.length - 1}"`; };
  const son = fn => { sheetH.push(fn); return `data-s="${sheetH.length - 1}"`; };
  const TIPS = '.abil, .sti, .aff[data-tip]';
  document.addEventListener('click', e => {
    if (Date.now() - suppressClick < 80) return;
    const ab = e.target.closest(TIPS); if (ab) { tipFor === ab && tipTap ? hideTip() : showTip(ab, true); return; }
    hideTip();
    const s = e.target.closest('[data-s]'); if (s) { if (!s.disabled) { const f = sheetH[+s.dataset.s]; if (f) f(e); } return; }
    const ov = e.target.closest('[data-ov]'); if (ov) return overlayClick(ov.dataset.ov);
    const el = e.target.closest('[data-h]'); if (el && !el.disabled) { const f = handlers[+el.dataset.h]; if (f) f(e); }
  });
  // ---- from app.js: tips ----
  let tipFor = null, tipTm = 0, tipTap = false;
  function showTip(el, timed) {
    let t = $('#tip');
    if (!t) { t = document.createElement('div'); t.id = 'tip'; t.className = 'tip'; document.body.appendChild(t); }
    t.textContent = el.dataset.tip; t.classList.remove('hidden'); tipFor = el; tipTap = !!timed;
    // an Arcade trophy, tapped: the score, and a way to that machine (a hover tip can't be reached, so it stays words only)
    const go = !!(timed && el.dataset.go && arcadeOk());
    t.classList.toggle('golink', go || !!(timed && el.dataset.lib));
    if (go) { const b = document.createElement('button'); b.type = 'button'; b.className = 'link tipgo'; b.dataset.go = el.dataset.go; b.textContent = el.dataset.gotext || 'Play it'; t.appendChild(b); }
    if (timed && el.dataset.lib) { const b = document.createElement('button'); b.type = 'button'; b.className = 'link tipgo'; b.dataset.lib = el.dataset.lib; b.textContent = 'See the cards'; t.appendChild(b); }
    const r = el.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
    t.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    t.style.top = (r.bottom + h + 14 > window.innerHeight ? r.top - h - 6 : r.bottom + 6) + 'px';
    clearTimeout(tipTm); if (timed) tipTm = setTimeout(hideTip, go || el.dataset.lib ? 8000 : 5000);
  }
  function hideTip() { const t = $('#tip'); if (t) t.classList.add('hidden'); tipFor = null; clearTimeout(tipTm); }
  document.addEventListener('mouseover', e => { const ab = e.target.closest && e.target.closest(TIPS); if (ab && ab !== tipFor) showTip(ab); });
  document.addEventListener('mouseout', e => { const ab = e.target.closest && e.target.closest(TIPS); if (ab && ab === tipFor && !tipTap && !ab.contains(e.relatedTarget)) hideTip(); });
  window.addEventListener('scroll', hideTip, { passive: true });
  function abilBadge(d) { return d.ability ? `<span class="abil" role="img" aria-label="Ability: ${esc(d.ability)}" data-tip="${esc(d.ability)}">✦</span>` : ''; }

  // ---- from app.js: sheets ----
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast.tm); toast.tm = setTimeout(() => t.classList.add('hidden'), 2600);
  }
  // ---------- sheets (bottom panels) ----------
  function sheetOpen() { return !$('#sheet').classList.contains('hidden'); }
  // a video in the sheet (Teach me to play) has to be stopped by hand: hiding or replacing it leaves the sound going
  function hushVideo() { const v = $('#sheet video'); if (v) v.pause(); }
  function openSheet(html, onClose) {
    hushVideo();
    const s = $('#sheet'); s.classList.remove('hidden'); sheetTok++; app.menuOpen = false;
    const p = s.querySelector('.sheet-panel'); p.innerHTML = html; p.ontouchstart = p.ontouchend = null;
    s.querySelector('.sheet-bg').onclick = () => { closeSheet(); if (onClose) onClose(); };
    clearTimeout(app.autoTm);
  }
  function closeSheet() { hushVideo(); $('#sheet').classList.add('hidden'); sheetH = []; sheetTok++; app.menuOpen = false; setTimeout(() => { if ($('#sheet').classList.contains('hidden')) deckOnce = null; }, 0); scheduleAutoEnd(); }
  // choose one: items = [{label, sub, disabled, value}]
  function choose(title, items, sub) {
    return new Promise(res => {
      const ids = items.map(it => son(() => { closeSheet(); res(it.value); }));
      openSheet(`<h3>${esc(title)}</h3>${sub ? `<p>${sub}</p>` : ''}${items.map((it, i) =>
        `<button class="opt" ${it.disabled ? 'disabled' : ids[i]}>${it.label}${it.sub ? `<small>${it.sub}</small>` : ''}</button>`).join('')}
        <button class="btn ghost" ${son(() => { closeSheet(); res(null); })}>Cancel</button>`, () => res(null));
    });
  }
  // pick one of n face-down cards, like taking a card from someone's fanned hand. Resolves to its position, or null.
  // The order means nothing: the engine shuffles the hand again when the pick lands.
  function chooseFaceDown(title, n, sub) {
    return new Promise(res => {
      const ids = Array.from({ length: n }, (_, i) => son(() => { closeSheet(); res(i); }));
      openSheet(`<h3>${esc(title)}</h3>${sub ? `<p>${sub}</p>` : ''}<div class="fan pickfan">${ids.map(a => `<button class="fcard" ${a} aria-label="Face-down card"><div class="ff fback${app.view && app.view.xmas ? " candy" : ""}"></div></button>`).join('')}</div>
        <button class="btn ghost" ${son(() => { closeSheet(); res(null); })}>Cancel</button>`, () => res(null));
    });
  }
  // choose several: check(selectedValues) returns {ok, note}
  function chooseMulti(title, items, check, sub) {
    return new Promise(res => {
      const picked = new Set();
      const draw = () => {
        const c = check([...picked].map(i => items[i].value));
        const ids = items.map((it, i) => son(() => { picked.has(i) ? picked.delete(i) : picked.add(i); draw(); }));
        openSheet(`<h3>${esc(title)}</h3>${sub ? `<p>${sub}</p>` : ''}${items.map((it, i) =>
          `<button class="opt ${picked.has(i) ? 'on' : ''}" ${ids[i]}>${picked.has(i) ? '✔ ' : ''}${it.label}${it.sub ? `<small>${it.sub}</small>` : ''}</button>`).join('')}
          <p>${c.note || ''}</p>
          <button class="btn" ${c.ok ? son(() => { closeSheet(); res([...picked].map(i => items[i].value)); }) : 'disabled'}>Confirm</button>
          <button class="btn ghost" ${son(() => { closeSheet(); res(null); })}>Cancel</button>`, () => res(null));
      };
      draw();
    });
  }

  // ---- from app.js: helpers ----
  // ---------- helpers ----------
  const CL = id => D.CLASSES[id];
  function suitSym(cls) { return E.SUIT_SYM[CL(cls).suit]; }
  function alive(P) { return [P.arena, ...P.bench].filter(Boolean); }
  function nameOf(P, iid) { const d = E.def(P.chars[iid]); return `${d.icon} ${esc(d.short || d.name)}`; }
  function hpText(c) { const d = E.def(c); return `${d.hp - c.dmg}/${d.hp} HP`; }
  // a small Bench card shows its 2 highest attached cards, and "+N" for the rest (3 chips don't fit)
  function benchChips(c) {
    if (!c.energy.length) return '';
    const best = c.energy.slice().sort((a, b) => E.cardValue(b) - E.cardValue(a));
    const shown = best.slice(0, 2), more = best.length - shown.length;
    return `<div class="en mini">${shown.map(chip).join('')}${more ? `<span class="chip more">+${more}</span>` : ''}</div>`;
  }
  function chip(c) { return `<span class="chip s${c.s} ${c.s === 'D' || c.s === 'H' ? 'r' : ''} ${c.s === 'J' ? 'j' : ''}">${esc(E.cardLabel(c))}</span>`; }
  // an attack whose damage can climb past the number shown gets a "+" after it (energy cards, hearts, knockouts, a coin flip, a paid boost)
  function varies(a) { return !!(a.perDiscard || a.perOwnEnergy || a.perFoeEnergy || a.flipBonus || a.perHeart || a.boost || a.pairBonus || a.effect === 'warpath'
    || a.runBonus || a.flushBonus || a.perPair || a.perFace || a.perFoeFace || a.infectedBonus || a.vs || a.perBenchCls || a.pairDouble || a.sflushDouble); }
  // on the game screen a printed number keeps its old form (ranges, no icon): live cards show the real damage there
  function plainDmg(a) { return a.effect === 'extinction' ? 'KO' : a.perDiscard ? a.dmg + '+' : a.perOwnEnergy ? a.dmg + (a.maxDmg ? '-' + a.maxDmg : '+') : a.perFoeEnergy ? a.dmg + '+' : a.flipBonus ? a.dmg + '-' + (a.dmg + a.flipBonus) : a.dmg || (a.effect === 'triplesnap' ? (a.plus || 0) + '-' + E.snapMax(a) : a.effect === 'fate' ? '0-80' : a.effect === 'mimic' ? '?' : ''); }
  // previews (character list, Pick your team): a "+" after the number, and the condition icon beside it
  function dmgText(a) { return a.effect === 'extinction' ? 'KO' : a.dmg ? a.dmg + (varies(a) ? '+' : '') : a.effect === 'triplesnap' ? (a.plus || 0) + '-' + E.snapMax(a) : a.effect === 'fate' ? '0-80' : a.effect === 'mimic' ? '?' : ''; }
  // the lasting condition an attack leaves on its target, shown as that condition's icon beside the damage
  // an attack that leaves an effect on a Player shows that effect's own icon beside its name (Dec 16). Coin flips, discards and healing get none
  const AFFLICTS = { infect: 'infect', plague: 'infect', pestilence: 'infect', poison: 'poison', burn: 'burn', sleep: 'sleep', dazzle: 'dazzle', curse: 'curse', noretreat: 'noRetreat', possess: 'possessed', undertow: 'sunk', shellup: 'shell' };
  // plain: no tap-to-read, for icons inside a button where a tap has to press the button
  function affIcon(a, plain) {
    const k = a.guard ? 'shell' : AFFLICTS[a.effect], s = k && STATUS.find(x => x[0] === k);
    if (!s) return '';
    const ico = a.frozen ? '🧊' : s[1], tip = esc(xs(a.frozen ? 'Frozen: flips a coin each turn, tails it can\u2019t attack' : k === 'shell' ? `${a.name}: takes 30 less damage from attacks until its next turn` : s[2]));
    return `<span class="aff" role="img" aria-label="${tip}"${plain ? '' : ` data-tip="${tip}"`}>${ico}</span>`;
  }
  function costText(a, cls) { return !a.total ? 'no pips' : a.min ? `${a.total} (${a.min}${suitSym(cls)})` : `${a.total} any`; }
  // small class icon so class never depends on colour alone
  const clsName = E.clsName; // Magic, or Tech for a Space Bar Player
  const clsIn = (cls, space) => space ? CL(cls).space : CL(cls).name;
  function clsBadge(d) { return `<span class="clsb s${CL(d.cls).suit} ${d.cls === 'magic' || d.cls === 'royal' ? 'r' : ''}" title="${clsName(d)}">${suitSym(d.cls)}</span>`; }
  // every status effect: [key, icon, what it means]. Icons on a card can be tapped (or hovered) to read it.
  const STATUS = [
    ['infect', '🩸', 'Infected: 10 damage at the start of every turn until it is knocked out. Any heal cures it'],
    ['poison', '☠️', 'Poisoned: 20 damage at the start of its turn until it retreats'],
    ['burn', '🔥', 'Burned: 10 damage at the start of its turn until it retreats'],
    ['sleep', '💤', 'Asleep: flips a coin each turn, tails it can\u2019t attack'],
    ['dazzle', '😵‍💫', "Confused: can't attack on its next turn"],
    ['tired', '😮‍💨', "Winded: can't attack on its next turn"],
    ['rest', '⏳', "Resting an attack: one of its attacks can't be used on its next turn"],
    ['noRetreat', '🔒', "Locked in: can't retreat this turn"],
    ['curse', '🌀', 'Cursed: its next attack does 20 less'],
    ['possessed', '👻', "Possessed: one of its attacks can't be used while it stays in the Arena"],
    ['shell', '🛡️', 'Shell Up: takes 30 less damage from attacks until its next turn'],
    ['mirror', '🪞', 'Mirror Shield: takes no damage this turn'],
    ['charge', '⚡', 'Charged up: its big attack is ready. The charge is lost if it leaves the Arena'],
    ['sunk', '🌊', "Dragged under: can't come back to the Arena this turn"],
    ['rally', '👊', 'Rallying Cry: her next attack does 30 more'],
    ['train', '💪', 'Training: his attack on his next turn does 10 more'],
    ['overclock', '🚀', 'Overclocked: its next attack does 30 more'],
    ['recon', '🫧', 'Reconstitute: heals 20 at the start of its next turn'],
    ['trap', '🪤', 'Booby Trap (hidden from your opponent): a Player that attacks it in the Arena this turn takes 30'],
  ];
  function statusList(c) {
    return STATUS.filter(s => c.status[s[0]]).map(s => { // the Possession icon names the switched-off attack
      const a = s[0] === 'possessed' && typeof c.status.possessed === 'number' && E.def(c).attacks[c.status.possessed - 1]; // a game saved before the rework holds `true`: no attack is off
      if (s[0] === 'sleep' && c.status.sleep === 'frozen') return [s[0], '🧊', 'Frozen: flips a coin each turn, tails it can\u2019t attack'];
      if (s[0] === 'infect' && c.status.infect === 2) return [s[0], s[1], c.status.pest ? 'The plague: a double infection, 20 damage at the start of every turn. If it goes from the Arena to the Bench, however it gets there, the rest of its team is infected too, one time. Any heal cures it' : 'The plague: a double infection, 20 damage at the start of every turn until it is knocked out. Any heal cures it'];
      if (s[0] === 'infect' && c.status.pest) return [s[0], s[1], 'Contagious: infected, 10 damage at the start of every turn. If it goes from the Arena to the Bench, however it gets there, the rest of its team is infected too, one time. Any heal cures it'];
      if (s[0] === 'shell' && !E.def(c).attacks.some(x => x.effect === 'shellup')) { const g = E.def(c).attacks.find(x => x.guard); return [s[0], '🛡️', `${g ? g.name : 'Guarded'}: takes ${c.status.shell} less damage from attacks until its next turn`]; } // a guard that isn't the Turtle's shell
      if (s[0] === 'shell' && E.spacey(E.def(c))) return [s[0], '🛡️', `Guarded: takes ${c.status.shell} less damage from attacks until its next turn`];
      if (s[0] === 'charge') return [s[0], s[1], `Charged up: ${c.status.charge} is ready. The charge is lost if it leaves the Arena`];
      if (s[0] === 'rest') return [s[0], s[1], `${c.status.rest.a} can't be used two turns in a row: it is ready again after its next turn`];
      return a ? [s[0], s[1], `Possessed: can't use ${a.name} while it stays in the Arena`] : s; });
  }
  // the feather (Dec 13): a Player that has been brought back, by its own Revival or Immortality (used up, once a game)
  // or by a Phoenix Feather. Kept outside c.status, which every revive clears, and it stays for the rest of the game.
  function featherIcon(c) {
    if (!c.revived && !c.phoenix) return '';
    const d = E.def(c), nm = d.short || d.name, own = d.reviveName || (d.ability ? d.ability.split(':')[0] : 'its power');
    const feather = app.view ? actDef(app.view, 'phoenix') : { name: 'Phoenix Feather', icon: '🪶' };
    const tip = [c.revived ? `${own} used: ${nm} already came back once this game` : '', c.phoenix ? `Brought back by a ${feather.name}` : ''].filter(Boolean).join('. ');
    return `<span class="sti" role="img" aria-label="${esc(xs(tip))}" data-tip="${esc(xs(tip))}">${c.revived ? '🪶' : feather.icon}</span>`;
  }
  // marked by the Bounty Hunter's Tracking Dart, for the rest of the game
  const MARK_TIP = 'Marked: the Player that marked it can attack it on the Bench too, for the rest of the game';
  function markIcon(c) { return c.marked ? `<span class="sti" role="img" aria-label="${MARK_TIP}" data-tip="${MARK_TIP}">🎯</span>` : ''; }
  // the poker hand rule: the best hand among its attached cards, and what it adds to its attacks
  function pokerIcon(c) {
    const h = E.pokerHand(c); if (!h) return '';
    const tip = `${h.name}: its attacks that do damage do ${h.n} more`;
    return `<span class="sti" role="img" aria-label="${esc(tip)}" data-tip="${esc(tip)}">🃏</span>`;
  }
  function statusIcons(c) {
    const x = app.view && (app.view.xmas || app.view.space); // an Activity card's status wears that card's icon in this game's deck
    return pokerIcon(c) + statusList(c).map(s => `<span class="sti" role="img" aria-label="${esc(xs(s[2]))}" data-tip="${esc(xs(s[2]))}">${x && E.ACT_BY_ID[s[0]] ? actDef(app.view, s[0]).icon : s[1]}</span>`).join('') + featherIcon(c) + markIcon(c);
  }
  // attack damage as it stands right now (hearts, class bonus, Rage, shields), not just the printed number
  function duelLive(v, owner, iid, a, targetIid, boost) {
    if (a.effect === 'mimic') return { text: '?', cls: '', why: '' };
    if (a.effect === 'extinction') return { text: 'KO', cls: '', why: '' };
    const pv = E.preview(v, owner, iid, a, targetIid, boost);
    if (pv.charging) return { text: '0', cls: 'down', why: 'Charges first: no damage this turn, then ' + pv.printed + ' once it is charged' };
    if (!pv.printed && !pv.dmg) return { text: '', cls: '', why: '' };
    const O = v.players[1 - owner], tn = pv.target ? E.def(O.chars[pv.target]) : null;
    const why = pv.notes.length ? `Right now${tn ? ' against ' + (tn.short || tn.name) : ''}: ${pv.flips ? 'up to ' : ''}${pv.printed} ${plainOut(pv.notes.join(' '))} = ${pv.dmg}` : '';
    return { text: pv.flips && pv.low < pv.dmg ? pv.low + '-' + pv.dmg : String(pv.dmg), cls: pv.dmg > pv.printed ? 'up' : pv.dmg < pv.printed ? 'down' : '', why };
  }
  // energy toward an attack: "Needs 15 (8♦)" once it is paid for, "13 of 25" style progress until then
  function needText(c, a, cls) {
    if (!a.total) return 'No pips needed';
    if (E.canPay(c, a)) return `Needs ${costText(a, cls)}`;
    const et = E.energyTotals(c);
    return `Pips ${Math.min(et.total, a.total)} of ${a.total}` + (a.min ? ` · ${Math.min(et.cls, a.min)} of ${a.min}${suitSym(cls)}` : '');
  }
  // game-over line for a game that ran to the turn limit
  function limitText(v) {
    const L = v.limit, w = v.winner, nm = v.players[w].name;
    const why = L.by === 'players' ? `had more Players left (${L.n[w]} to ${L.n[1 - w]})` : L.by === 'hp' ? `had more HP left (${L.n[w]} to ${L.n[1 - w]})` : L.by === 'time' ? 'was level on Players and HP, and took less time' : 'was level on everything, and went second';
    return `Turn ${E.TURN_LIMIT} is over, so the game ended. ${nm} ${why}.`;
  }
  function mayActNow(v) { return v.phase === 'play' && v.turn === v.me && !v.pending.length && v.t.drawn !== false; }
  function needsDraw(v) { return v.phase === 'play' && v.turn === v.me && !v.pending.length && v.t.drawn === false; }
  function attackReady(v) {
    const P = v.players[v.me], c = P.arena && P.chars[P.arena];
    return !!c && v.turnNo > 1 && !v.t.sleepBlocked && E.def(c).attacks.some((a, i) => E.canPay(c, a) && !E.attackOff(c, i) && !E.resting(c, a) && !E.spent(c, a));
  }
  function retreatText(n) { return n ? `${n} card${n === 1 ? '' : 's'}` : 'free'; }
  function canRetreat(v) {
    const P = v.players[v.me], c = P.arena && P.chars[P.arena];
    if (!c || v.t.retreated || !P.bench.length || (c.status.noRetreat && !E.slippery(c))) return false;
    return c.energy.length >= E.retreatCost(P, c);
  }
  // Bench Players that can Teleport into the Arena right now (Mage)
  function teleporters(v) {
    const P = v.players[v.me];
    if (!mayActNow(v) || v.phase !== 'play' || !P.arena || v.t.retreated) return [];
    return P.bench.filter(i => E.def(P.chars[i]).benchTeleport);
  }
  function tpName(v, iid) { const d = E.def(v.players[v.me].chars[iid]); return v.space || d.event ? d.ability.split(':')[0] : xs('Teleport'); }
  // Fuzzy Sidekick's Partners: every card that can move right now, as [{ from, card }] (his own cards, and everyone else's to him)
  function sharable(v) {
    const P = v.players[v.me], f = mayActNow(v) && !v.t.partners ? E.partner(P) : null;
    return !f || alive(P).length < 2 ? [] : alive(P).flatMap(i => P.chars[i].energy.map(card => ({ from: i, card })));
  }
  async function doPartners() {
    const v = app.view, P = v.players[v.me], f = E.partner(P); if (!f) return;
    const k = await choose('Partners: move which card?', sharable(v).map(x => ({ label: E.cardLabel(x.card), sub: x.from === f.iid ? `on ${nameOf(P, x.from)} · give it to someone` : `on ${nameOf(P, x.from)} · moves to ${nameOf(P, f.iid)}`, value: x.from + '|' + x.card.id })), 'Once per turn. It does not use your card play.');
    if (!k) return;
    const [from, cardId] = k.split('|'); let to = f.iid;
    if (from === f.iid) { to = await choose('Give it to which Player?', alive(P).filter(i => i !== f.iid).map(i => ({ label: nameOf(P, i), sub: hpText(P.chars[i]), value: i }))); if (!to) return; }
    act({ type: 'partners', from, to, cardId });
  }
  function doTeleportIn(iid) { act({ type: 'teleportIn', iid }); }
  function duelUsable(v, card) {
    const P = v.players[v.me], O = v.players[1 - v.me];
    const hearts = P.hand.filter(E.isHeart).length, room = P.hand.length < E.HAND_LIMIT;
    switch (card.k) {
      case 'potion': return alive(P).some(i => P.chars[i].dmg || P.chars[i].status.infect);
      case 'teleport': return !!P.arena && P.bench.length > 0 && !v.t.retreated;
      case 'banish': return !!O.arena && O.bench.some(i => E.pullable(O, i));
      case 'chest': case 'crystal': return room && (v.deckCount > 0 || v.discard.length > 0);
      case 'glove': return v.turnNo > 1 && O.handCount > 0; // playing cards only; no theft on the first turn of the game
      case 'surge': return P.hand.length > 0;
      case 'dispel': return alive(O).some(i => O.chars[i].energy.length);
      case 'rage': return attackReady(v);
      case 'soullink': return alive(P).length > 1 && alive(P).some(i => P.chars[i].energy.length);
      case 'mirror': return !!P.arena;
      case 'phoenix': return P.ko.length > 0 && hearts >= 2;
      case 'map': return (room && (v.deckCount > 0 || v.discard.length > 0)) || v.actDeckCount > 0 || v.actDiscard.length > 0;
      case 'grave': return room && v.discard.length > 0;
      case 'trap': return !!P.arena && !P.chars[P.arena].status.trap;
      case 'loaded': return !P.loaded;
    }
    return true;
  }
  // Is there anything left the player could still do this turn (besides ending it)?
  function hasMoves(v) {
    const P = v.players[v.me], t = v.t;
    if ((!t.playUsed || t.extraAttach > 0) && P.hand.length) return true;
    if (attackReady(v) || canRetreat(v)) return true;
    if (sharable(v).length) return true; // Partners
    if (teleporters(v).length) return true; // Mage can still Teleport in from the Bench
    if (!t.heartDraw && E.hasDrawSet(P.hand)) return true;
    if (P.acts.some(a => actUsable(v, a))) return true;
    return false;
  }

  // ---------- card faces ----------
  function cardFace(c, cls, attrs) {
    const jk = c.r === 'JK', su = jk ? '' : E.SUIT_SYM[c.s];
    return `<div class="slot"><div class="card s${c.s} ${c.s === 'D' || c.s === 'H' ? 'r' : ''} ${c.s === 'J' ? 'j' : ''} ${cls || ''}" data-cid="${c.id}" ${attrs || ''}>
      <b class="rk">${jk ? '★' : esc(c.r)}<i>${su}</i></b><span class="pip">${jk ? '🃏' : su}</span>${jk ? '<small>Wild 10</small>' : c.s === 'H' && app.view && app.view.teams === 'wild' ? '<small>Wild</small>' : ''}</div></div>`;
  }
  function actFace(a, cls, attrs) {
    const d = actDef(app.view, a.k);
    return `<div class="slot"><div class="card actc ${cls || ''}" data-cid="${a.id}" ${attrs || ''}>
      <b class="rk">${d.icon || '✦'}</b><span class="nmx">${app.view && app.view.space && /\S{8}/.test(d.name) ? `<span class="lw${/\S{12}/.test(d.name) ? ' xl' : ''}">${esc(d.name)}</span>` : esc(d.name)}</span><small>Activity</small></div></div>`;
  }

  // Is this Bench Player one you may send into the Arena right now (after a knockout, or Oracle's Foresight on the other Bench)?
  function canPromote(v, owner, iid) {
    const pd = v.pending[0];
    return !!pd && pd.type === 'promote' && pd.player === v.me && owner === (pd.of != null ? pd.of : v.me) && v.players[owner].bench.includes(iid) && !E.sunk(v.players[owner], iid) && (pd.of == null || E.pullable(v.players[owner], iid, true)); // Foresight can't pick a Player that can't be caught
  }
  function pcard(v, owner, iid, size) {
    const P = v.players[owner], c = P.chars[iid], d = E.def(c);
    const ko = P.ko.includes(iid), hp = Math.max(0, d.hp - c.dmg), pct = hp / d.hp * 100;
    const bar = pct > 50 ? '' : pct > 25 ? 'mid' : 'low';
    const barW = hp > 0 ? Math.max(12, pct) : 0; // never let a living Player's bar look empty
    const et = E.energyTotals(c);
    const pick = canPromote(v, owner, iid) && !app.box;
    // status and power-up icons sit in the top right corner; the ability star sits under the class suit
    const rage = v.phase === 'play' && v.turn === owner && P.arena === iid && v.t && v.t.rage;
    const st = statusIcons(c) + (rage ? `<span class="sti" role="img" aria-label="${esc(xs('Rage Draught'))}" data-tip="${esc(xs('Rage Draught'))}: its attack this turn does ${rage} more">${actDef(v, 'rage').icon}</span>` : '')
      + (v.phase === 'play' && v.turn === owner && P.arena === iid && v.t && v.t.lesson ? `<span class="sti" role="img" aria-label="${esc(v.summer && E.SWORD['Final Lesson'] || 'Final Lesson')}" data-tip="${esc(v.summer && E.SWORD['Final Lesson'] || 'Final Lesson')}: its attack this turn does ${v.t.lesson} more">✨</span>` : '');
    let inner = `${clsBadge(d)}${abilBadge(d)}${st ? `<div class="stat">${st}</div>` : ''}<div class="ic">${d.icon || '?'}</div><div class="nm${/\S{10}/.test(d.short || d.name) ? ' lw' : ''}">${esc(d.short || d.name)}</div>`;
    if (size !== 'small') {
      inner += `<div class="meta"><span>${suitSym(d.cls)} ${clsName(d)}</span><span>Retreat ${retreatText(d.retreat)}</span></div>
        <div class="hpbar ${bar}" style="--w:${barW.toFixed(1)}%" data-hp="${hp}"></div><div class="hptxt">${hp} / ${d.hp} HP</div>
        <div class="en">${c.energy.map(chip).join('') || '<span class="muted" style="font-size:11px">No pips</span>'}</div>
        ${c.energy.length ? `<div class="entot">Pips ${et.total} · ${et.cls}${suitSym(d.cls)}</div>` : ''}
        <div class="atks">${d.attacks.map((a, i) => { const ld = ko ? { text: plainDmg(a), cls: '' } : liveDmg(v, owner, iid, a), off = E.attackOff(c, i) || E.resting(c, a) || E.spent(c, a);
          return `<div class="atk ${off ? 'off' : E.canPay(c, a) ? 'ok' : ''}"><div class="atop"><span><b>${esc(a.name)}</b>${affIcon(a)}</span><strong class="admg ${ld.cls}">${ld.text}</strong></div><div class="aneed">${needText(c, a, d.cls)}</div></div>`; }).join('')}</div>`;
    } else {
      inner += `<div class="hpbar ${bar}" style="margin-top:3px;--w:${barW.toFixed(1)}%" data-hp="${hp}"></div><div class="hptxt">${ko ? 'KO' : hp + ' HP'}</div>
        ${benchChips(c)}`;
    }
    const click = on(() => showDetail(owner, iid)); // a glowing Bench Player opens its stats first, with Send to Arena there
    return `<div class="pc ${size} ${d.cls} ${ko ? 'ko' : ''} ${pick ? 'pick' : ''}" data-drop="pc:${owner}:${iid}" ${click}>${inner}</div>`;
  }

  function benchSize() { return desk() ? 'big bc' : 'small'; }
  function duelDetail(owner, iid) {
    const v = app.view, P = v.players[owner], c = P.chars[iid], d = E.def(c);
    const mine = owner === v.me;
    const et = E.energyTotals(c);
    const sl = statusList(c).map(s => `${s[1]} ${esc(s[2])}`).concat(c.marked ? ['🎯 ' + MARK_TIP] : []);
    const out = P.ko.includes(iid);
    const pick = canPromote(v, owner, iid);
    openSheet(`<div class="detail"><h3>${d.icon} ${esc(d.name)}</h3>
      <p>${suitSym(d.cls)} ${clsName(d)} · ${CL(d.cls).beats ? 'beats ' + clsIn(CL(d.cls).beats, E.spacey(d)) : 'no weakness'} · ${Math.max(0, d.hp - c.dmg)}/${d.hp} HP · Retreat ${retreatText(d.retreat)}</p>
      ${d.ability ? `<p class="abline"><b>Ability.</b> ${esc(d.ability)}</p>` : ''}
      ${sl.map(x => `<p>${x}</p>`).join('')}
      <p>Pips: ${c.energy.map(chip).join(' ') || 'none'} ${c.energy.length ? `· total ${et.total}, ${et.cls}${suitSym(d.cls)}` : ''}</p>
      ${d.attacks.map((a, i) => { const ld = out ? { text: plainDmg(a), cls: '', why: '' } : liveDmg(v, owner, iid, a), rest = E.resting(c, a), off = E.attackOff(c, i) || rest || E.spent(c, a), pay = E.canPay(c, a) && !off;
        return `<div class="atkd ${off ? 'off' : ''}"><div class="h"><span>${rest ? `<s>${esc(a.name)}</s> ⏳ resting this turn` : off ? `<s>${esc(a.name)}</s> 👻 switched off` : esc(a.name)}${affIcon(a)}</span><span class="admg ${ld.cls}">${ld.text}</span></div>
        <div class="cost ${pay ? 'ok' : ''}">${!a.total ? 'Needs no pips' : `Needs ${a.total} pips${a.min ? `, at least ${a.min}${suitSym(d.cls)}` : ' (any suits)'}`}${pay ? ' ✔ ready' : ''}</div>
        ${a.text ? `<div class="muted">${esc(a.text)}</div>` : ''}</div>`; }).join('')}
      ${mine && mayActNow(v) && v.turnNo > 1 && v.players[v.me].arena === iid ? `<button class="btn" ${son(() => { closeSheet(); doAttack(); })}>Attack</button>` : ''}
      ${mine && teleporters(v).includes(iid) ? `<button class="btn" ${son(() => { closeSheet(); doTeleportIn(iid); })}>${esc(tpName(v, iid))} into the Arena</button>` : ''}
      ${mine && E.def(c).partners && sharable(v).length ? `<button class="btn alt" ${son(() => { closeSheet(); doPartners(); })}>Partners: move a card</button>` : ''}
      ${pick ? `<button class="btn" ${son(() => { closeSheet(); act({ type: 'promote', iid }); })}>Send to Arena</button>` : ''}
      <button class="btn ghost" ${son(closeSheet)}>${pick ? 'Choose another' : 'Close'}</button></div>`);
  }

  function defStats(d) {
    return `${suitSym(d.cls)} ${clsName(d)} · ${d.hp} HP · Retreat ${retreatText(d.retreat)}<br>${d.attacks.map(a => `<b>${esc(a.name)}</b>${affIcon(a, true)} ${dmgText(a)} · ${costText(a, d.cls)}${a.text ? ': ' + esc(a.text) : ''}`).join('<br>')}${d.ability ? '<br><span class="abline"><b>Ability.</b> ' + esc(d.ability) + '</span>' : ''}`;
  }
  // ---- from app.js: prompts ----
  function renderPrompt(v) {
    const me = v.me, P = v.players[me], O = v.players[1 - me];
    if (v.phase === 'draft' && v.draft.picks) { // Pick 3: choose your three, then lock them in. Both players do it at the same time
      const dr = v.draft, team = myDraft(v), done = !!dr.picks[me], full = team.length === dr.size;
      const btn = d => `<button class="opt dpick ${d.cls} ${team.includes(d.id) ? 'on' : ''}" ${on(() => showDraft(d.id))}>${d.icon} ${esc(d.short || d.name)}<small>${team.includes(d.id) ? 'On your team' : `${suitSym(d.cls)} ${clsName(d)} · ${d.hp} HP`}</small></button>`;
      const chips = (done ? dr.picks[me] : team).map(id => { const d = E.defOf(v, id); return `<button class="dchip ${d.cls}" ${on(() => showDraft(id))}>${d.icon} ${esc(d.short || d.name)}</button>`; }).join('');
      if (done) return `<div class="prompt draft"><h4>Your team is in. Waiting for ${esc(O.name)}…</h4><div class="dteam">${chips}</div><div class="muted">You'll see each other's teams when you're both done.</div></div>`;
      const mineToo = v.motley ? new Set((motley.mine || []).map(E.cardId)) : null, isOwn = d => !!mineToo && mineToo.has(E.cardId(d.id)); if (v.motley) loadMine();
      const all = E.poolFor(v), groups = [['⚒️ Cards you minted', all.filter(isOwn)]].concat(['magic', 'brute', 'cunning', 'royal'].map(c => [`${suitSym(c)} ${clsIn(c, v.space)}`, all.filter(d => d.cls === c && !isOwn(d))]));
      return `<div class="prompt draft"><h4>Choose your ${dr.size} Players</h4>
        <div class="muted">You and ${esc(O.name)} pick at the same time, and you can both have the same Player. Tap one to see its stats.</div>
        <div class="dlabel">Your team (${team.length}/${dr.size})</div><div class="dteam">${chips || '<span class="muted">No picks yet</span>'}</div>
        <button class="btn" ${full ? on(() => act({ type: 'draftTeam', cids: team.slice() })) : 'disabled'}>${full ? 'Lock in my team' : `Choose ${dr.size - team.length} more`}</button>
        ${groups.filter(g => g[1].length).map(g => `<div class="dlabel">${g[0]}</div><div class="choices">${g[1].map(btn).join('')}</div>`).join('')}</div>`;
    }
    if (v.phase === 'draft') {
      const dr = v.draft, mine = dr.turn === me, n = Object.keys(P.chars).length;
      const owner = cid => P.chars['p' + me + '_' + cid] ? 'Yours' : O.chars['p' + (1 - me) + '_' + cid] ? esc(O.name) + "'s" : '';
      const btn = d => {
        const who = owner(d.id);
        return `<button class="opt dpick ${d.cls} ${who ? 'taken' : ''}" ${on(() => showPick(d.id))}>${d.icon} ${esc(d.short || d.name)}<small>${who ? who : `${suitSym(d.cls)} ${clsName(d)} · ${d.hp} HP`}</small></button>`;
      };
      const all = E.poolFor(v); // the deck this game was dealt from
      const groups = ['magic', 'brute', 'cunning'].map(c => [`${suitSym(c)} ${clsIn(c, v.space)}`, all.filter(d => d.cls === c)]);
      groups.push(['♥ ' + clsIn('royal', v.space), all.filter(d => d.cls === 'royal')]);
      return `<div class="prompt draft"><h4>${mine ? `Your pick: choose Player ${n + 1} of ${dr.size}` : `Waiting for ${esc(O.name)} to pick…`}</h4>
        <div class="muted">Take turns picking ${dr.size} Players each. Tap any Player to see its stats.</div>
        <div class="dcols">
          <div class="dcol"><div class="dlabel">Your team (${n}/${dr.size})</div><div class="dteam">${teamChips(P) || '<span class="muted">No picks yet</span>'}</div></div>
          <div class="dcol"><div class="dlabel">${esc(O.name)} (${Object.keys(O.chars).length}/${dr.size})</div><div class="dteam">${teamChips(O) || '<span class="muted">No picks yet</span>'}</div></div>
        </div>
        ${groups.filter(g => g[1].length).map(g => `<div class="dlabel">${g[0]}</div><div class="choices">${g[1].map(btn).join('')}</div>`).join('')}</div>`;
    }
    if (v.phase === 'setup') {
      if (P.ready) return `<div class="prompt"><h4>${esc(E.def(P.chars[P.arena]).name)} is your Arena Player.</h4><div class="muted">Waiting for ${esc(O.name)}…</div></div>`;
      return `<div class="prompt"><h4>Choose your Arena Player</h4><div class="muted">Tap one to see its stats. The rest go on your Bench.</div>${twinNote(v)}
        <div class="choices" style="margin-top:8px">${Object.keys(P.chars).map(iid => {
          const d = E.def(P.chars[iid]);
          return `<button class="opt" style="width:auto;flex:1 1 45%" ${on(() => pickArena(iid))}>${d.icon} ${esc(d.short || d.name)}<small>${suitSym(d.cls)} ${clsName(d)} · ${d.hp} HP</small></button>`;
        }).join('')}</div></div>`;
    }
    const pd = v.pending[0];
    if (!pd) return '';
    if (pd.type === 'promote' && pd.of === me && pd.player !== me) return `<div class="prompt"><h4>${esc(pd.name || xs('Foresight'))}: ${esc(O.name)} is choosing your next Arena Player…</h4></div>`;
    if (pd.type === 'racket' && pd.player !== me) return `<div class="prompt"><h4>Protection Racket: ${esc(O.name)} is choosing whether to pay…</h4></div>`;
    if (pd.player !== me) return `<div class="prompt"><h4>Waiting for ${esc(O.name)}…</h4></div>`;
    if (pd.type === 'racket') {
      const nm = E.def(P.chars[pd.iid]), c = P.hand.find(x => app.sel.has(x.id)), hp = nm.hp - P.chars[pd.iid].dmg;
      return `<div class="prompt"><h4>Protection Racket: pay with a card, or ${esc(nm.name)} takes ${pd.n} more.</h4>
        <div>Tap a card below to pay with it. ${esc(nm.name)} has ${hp} HP left${hp <= pd.n ? `, so ${pd.n} more knocks it out` : ''}.</div>
        <button class="btn" ${c ? on(() => act({ type: 'racket', cardId: c.id })) : 'disabled'}>${c ? `Discard ${esc(E.cardLabel(c))}` : 'Discard a card'}</button>
        <button class="btn alt" ${on(() => act({ type: 'racket', cardId: null }))}>Take ${pd.n} more</button></div>`;
    }
    if (pd.type === 'promote' && pd.of != null && pd.of !== me) return `<div class="prompt"><h4>${esc(pd.name || xs('Foresight'))}: you choose ${esc(O.name)}'s next Arena Player.</h4><div>Tap one of ${esc(O.name)}'s glowing Bench Players to see its stats, then send it into the Arena or choose another.</div></div>`;
    if (pd.type === 'promote') return `<div class="prompt"><h4>${P.bench.some(i => P.chars[i].status.sunk) ? 'Your Arena Player was dragged to the Bench.' : 'Your Arena Player was knocked out.'}</h4><div>Tap one of your glowing Bench Players to see its stats, then send it into the Arena or choose another.</div></div>`;
    if (pd.type === 'discardDown') {
      const n = app.sel.size;
      return `<div class="prompt"><h4>Hand limit is ${E.HAND_LIMIT}. Tap ${pd.n} card(s) below to discard.</h4>
        <button class="btn" ${n === pd.n ? on(() => act({ type: 'discardDown', cardIds: [...app.sel] })) : 'disabled'}>Discard ${n}/${pd.n}</button></div>`;
    }
    if (pd.type === 'crystal') return `<div class="prompt"><h4>${esc(xs('Crystal Ball'))}: take one card</h4><div class="cards">${pd.cards.map(c =>
      cardFace(c, '', on(() => act({ type: 'crystalPick', cardId: c.id })))).join('')}</div></div>`;
    if (pd.type === 'map') {
      const m = app.map = app.map || {};
      const ready = (!pd.cards.length || m.cardId) && (!pd.acts.length || m.actK);
      return `<div class="prompt"><h4>${esc(xs('Treasure Map'))}: take ${[pd.cards.length && '1 playing card', pd.acts.length && '1 Activity card'].filter(Boolean).join(' and ')}</h4>
        ${pd.cards.length ? `<div class="muted">Draw pile</div><div class="cards grid">${pd.cards.map(c => cardFace(c, m.cardId === c.id ? 'sel' : '', on(() => { m.cardId = c.id; render(); }))).join('')}</div>` : '<div class="muted">Your hand is full or the draw pile is empty, so no playing card.</div>'}
        ${pd.acts.length ? `<div class="muted" style="margin-top:8px">Activity pile</div><div class="cards grid">${pd.acts.map(k => actFace({ id: 'map_' + k, k }, m.actK === k ? 'sel' : '', on(() => { m.actK = k; render(); }))).join('')}</div>
          ${m.actK ? `<div class="muted">${esc(actDef(v, m.actK).name)}: ${esc(actDef(v, m.actK).text)}</div>` : ''}` : ''}
        <button class="btn" ${ready ? on(() => { const a = { type: 'mapPick', cardId: m.cardId || null, actK: m.actK || null }; app.map = null; act(a); }) : 'disabled'}>Take</button></div>`;
    }
    return '';
  }
  const isSay = l => l.startsWith(E.SAY);
  const ACT_LINES = new RegExp(`^.+ plays (?:${D.ACTIVITIES.map(a => a.name).concat(Object.keys(PWORDS.m)).join('|')}): `);
  const isActPlay = l => !isSay(l) && ACT_LINES.test(l);
  function logLine(l) { return `<div${isSay(l) ? ' class="say"' : isActPlay(l) ? ' class="actp"' : ''}>${esc(l)}</div>`; }
  // ---- from app.js: moves ----
  function pcEl(owner, iid) { return document.querySelector(`[data-drop="pc:${owner}:${iid}"]`); }
  function playHits(hits) {
    const ev = app.box || app.hold;
    if (ev && ev.src) { const s = pcEl(ev.by, ev.src); if (s && s.animate) s.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 350 }); }
    hits.forEach((h, i) => {
      SFX.play(h.amt >= 50 ? 'bigHit' : 'hit', { delay: 0.25 + i * 0.2 });
      const el = pcEl(h.owner, h.iid); if (!el || !el.animate) return;
      el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(7px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }], { duration: 420, delay: 250 + i * 200 });
      const f = document.createElement('div'); f.className = 'float'; f.textContent = '-' + h.amt; el.appendChild(f);
      f.animate([{ transform: 'translate(-50%, 0) scale(.6)', opacity: 0 }, { transform: 'translate(-50%, -6px) scale(1.2)', opacity: 1, offset: .2 }, { transform: 'translate(-50%, -26px) scale(1)', opacity: 0 }],
        { duration: 2200, delay: 250 + i * 200, fill: 'both' }).onfinish = () => f.remove();
    });
  }

  // nothing left to do? end the turn for them
  function scheduleAutoEnd() {
    clearTimeout(app.autoTm);
    const v = app.view;
    if (!v || !app.mode || !mayActNow(v) || app.box || app.coin || sheetOpen() || (drag && drag.active) || hasMoves(v)) return;
    const seq = v.seq;
    app.autoTm = setTimeout(() => {
      const w = app.view;
      if (!w || w.seq !== seq || !mayActNow(w) || app.box || sheetOpen() || hasMoves(w)) return;
      toast('No moves left, so your turn ended.');
      act({ type: 'endTurn' });
    }, 1500);
  }

  function flyIn(v, newIds, deal) {
    if (!newIds.length) return;
    const dk = $('#deckpile'), got = [];
    newIds.forEach((id, i) => {
      const el = document.querySelector(`.hand [data-cid="${id}"]`);
      if (!el || !el.animate) return;
      const c = v.players[v.me].hand.find(x => x.id === id);
      if (deal) SFX.play('deal', { delay: i * DEAL_GAP / 1000 + 0.05 });
      if (c) got.push(E.cardLabel(c));
      const b = el.getBoundingClientRect(), a = (c || deal) && dk ? dk.getBoundingClientRect() : null;
      const from = a ? `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(.6) rotate(-12deg)` : 'translateY(-30px) scale(.5)';
      el.animate([{ transform: from, opacity: .2 }, { transform: 'translateY(-18px) scale(1.2)', opacity: 1, offset: .7 }, { transform: 'none', opacity: 1 }],
        { duration: 750, delay: i * (deal ? DEAL_GAP : 160), easing: 'ease-out', fill: 'backwards' });
    });
    if (got.length && got.length <= 3) toast('You got ' + got.join(', '));
  }
  async function pickArena(iid) {
    const d = E.def(app.view.players[app.view.me].chars[iid]);
    const ok = await choose(`${d.icon} ${d.name}`, [{ label: 'Send to the Arena', value: true }],
      defStats(d));
    if (ok) act({ type: 'setupPick', iid });
  }
  // ---- from app.js: hand ----
  // ---------- playing cards ----------
  // Game settings (Dec 23): how this player likes to play. Each is 0, 1 or 2, and 0 is how the game works for everyone who never
  // looks. Kept on this device in 'pkm-set' and copied to the account by setPref(). The poker table reads the same copy.
  // sort: off, by suit, by number. attach: never ask, face cards and Aces, always. end: ask when an attack or a card is left,
  // only when a card is left, never. recap: full, short, off. acts: the Sci-fi deck's own Activity cards, or always the Classic ones.
  function prefs() { try { return JSON.parse(localStorage.getItem('pkm-set')) || {}; } catch (e) { return {}; } }
  function pref(k) { return (prefs().v || {})[k] || 0; }
  // What can this playing card do on this Player right now?
  function cardOptions(v, c, iid) {
    const P = v.players[v.me], ch = P.chars[iid], out = [];
    if (!mayActNow(v) || !ch || !alive(P).includes(iid)) return out;
    const d = E.def(ch), t = v.t;
    if (!t.playUsed || t.extraAttach > 0) out.push({ label: `Attach to ${nameOf(P, iid)}`, sub: energyNote(ch, c), value: { type: 'attach', cardId: c.id, iid } });
    if (E.isHeart(c) && (!t.playUsed || t.extraAttach > 0) && (ch.dmg || ch.status.infect)) {
      const dbl = E.heartsDouble(v, v.me), amt = E.healAmount(c, dbl);
      out.push({ label: `Heal ${nameOf(P, iid)} ${amt === Infinity ? 'fully' : 'by ' + amt}`, sub: `${hpText(ch)} · discards the card${ch.status.infect ? ' · cures its infection' : ''}${dbl && amt !== Infinity ? ' · doubled by White Wizard' : ''}`, value: { type: 'heal', cardId: c.id, iid } });
    }
    return out;
  }
  async function runCardAction(a) {
    act(a);
  }
  // tap a card: list everything it can do (dragging it onto a Player is the quick way)
  async function clickCard(c) {
    const v = app.view, P = v.players[v.me];
    const pd = v.pending[0];
    if (pd && pd.type === 'discardDown' && pd.player === v.me) {
      app.sel.has(c.id) ? app.sel.delete(c.id) : app.sel.add(c.id); render(); return;
    }
    if (pd && pd.type === 'racket' && pd.player === v.me) { const had = app.sel.has(c.id); app.sel.clear(); if (!had) app.sel.add(c.id); render(); return; }
    const mayAct = mayActNow(v), t = v.t || {};
    const items = [];
    alive(P).forEach(iid => items.push(...cardOptions(v, c, iid)));
    const why = !mayAct ? 'You can play this on your turn.'
      : !items.length ? "You've used your card play this turn."
      : 'Tip: drag the card onto one of your Players.' + (E.isHeart(c) ? ' Hearts can attach for their pips or be discarded to heal (either one uses your card play).' : '');
    const a = await choose(`${E.cardLabel(c)} (worth ${E.cardValue(c)})`, items, why);
    if (a) runCardAction(a);
  }
  function energyNote(ch, c) {
    const d = E.def(ch), et = E.energyTotals(ch);
    const add = E.cardValue(c), cls = E.inSuit(ch, c) ? add : 0;
    if (d.cls === 'royal') return `♥ ${clsName(d)}: pips ${et.total} → ${et.total + add}`;
    return `${suitSym(d.cls)} ${clsName(d)}: pips ${et.total} → ${et.total + add} (${et.cls} → ${et.cls + cls}${suitSym(d.cls)})`;
  }
  async function dropCard(c, iid) {
    const v = app.view, P = v.players[v.me];
    const opts = cardOptions(v, c, iid);
    if (!opts.length) return;
    const ask = pref('attach');
    if (opts.length === 1 && (ask === 2 || (ask === 1 && ['J', 'Q', 'K', 'A', 'JK'].includes(c.r)))) { // Settings: ask before attaching
      if (await choose(`Attach ${E.cardLabel(c)} to ${E.def(P.chars[iid]).name}?`, [{ label: 'Attach it', sub: opts[0].sub, value: true }])) runCardAction(opts[0].value);
      return;
    }
    if (opts.length === 1) return runCardAction(opts[0].value);
    const a = await choose(`${E.cardLabel(c)} on ${E.def(P.chars[iid]).name}`, opts);
    if (a) runCardAction(a);
  }

  // ---------- activity cards ----------
  // Where can this Activity card be dropped? Returns { board: true } or { keys: [...], hint }.
  function duelTargets(v, card) {
    const me = v.me, P = v.players[me], O = v.players[1 - me];
    const mine = l => l.map(i => `pc:${me}:${i}`), theirs = l => l.map(i => `pc:${1 - me}:${i}`);
    switch (card.k) {
      case 'potion': return { keys: mine(alive(P).filter(i => P.chars[i].dmg || P.chars[i].status.infect)), hint: 'one of your damaged or infected Players' };
      case 'teleport': return { keys: mine(P.arena ? P.bench.filter(i => !E.sunk(P, i)) : []), hint: 'one of your Bench Players' };
      case 'banish': return { keys: theirs(O.arena ? O.bench.filter(i => E.pullable(O, i)) : []), hint: 'an opposing Bench Player' };
      case 'dispel': return { keys: theirs(alive(O).filter(i => O.chars[i].energy.length)), hint: 'an opposing Player with attached cards' };
      case 'soullink': return { keys: mine(alive(P).filter(i => alive(P).some(j => j !== i && P.chars[j].energy.length))), hint: 'the Player who should receive the cards' };
      case 'mirror': return { keys: mine(P.arena ? [P.arena] : []), hint: 'your Arena Player' };
      case 'phoenix': return { keys: mine(P.ko), hint: 'one of your knocked-out Players' };
      case 'trap': return { keys: mine(P.arena ? [P.arena] : []), hint: 'your Arena Player' };
    }
    return { board: true };
  }
  async function duelPlayOn(card, iid) {
    const v = app.view, me = v.me, P = v.players[me], O = v.players[1 - me];
    const base = { type: 'activity', actId: card.id };
    switch (card.k) {
      case 'potion': case 'banish': return act({ ...base, iid });
      case 'teleport': return act({ ...base, to: iid });
      case 'dispel': {
        const en = O.chars[iid].energy;
        if (en.length === 1) return act({ ...base, iid, cardId: en[0].id });
        const cardId = await choose(`Discard which card from ${E.def(O.chars[iid]).name}?`, en.map(c => ({ label: E.cardLabel(c), sub: 'worth ' + E.cardValue(c), value: c.id })));
        if (cardId) act({ ...base, iid, cardId });
        return;
      }
      case 'soullink': {
        const items = [];
        alive(P).filter(i => i !== iid).forEach(i => P.chars[i].energy.forEach(c => items.push({ label: `${E.cardLabel(c)} on ${nameOf(P, i)}`, value: c.id })));
        const ids = await chooseMulti(`Move which cards to ${E.def(P.chars[iid]).name}?`, items, s => ({ ok: s.length > 0 }));
        if (ids) act({ ...base, cardIds: ids, to: iid });
        return;
      }
      case 'mirror': return act(base);
      case 'phoenix': {
        const hearts = P.hand.filter(E.isHeart);
        if (hearts.length < 2) return toast('You need 2 hearts in hand.');
        if (hearts.length === 2) return act({ ...base, iid, cardIds: hearts.map(c => c.id) });
        const ids = await chooseMulti('Discard 2 hearts', hearts.map(c => ({ label: E.cardLabel(c), value: c.id })), s => ({ ok: s.length === 2, note: `${s.length}/2 chosen` }));
        if (ids) act({ ...base, iid, cardIds: ids });
        return;
      }
      case 'glove': {
        if (!O.handCount) return toast('Your opponent has no playing cards in hand.');
        const slot = O.handCount === 1 ? 0 : await chooseFaceDown(`${xs("Thieves' Glove")}: take a card from ${O.name}`, O.handCount, "Their hand, shuffled face down. Tap one to take it.");
        if (slot !== null) act({ ...base, slot });
        return;
      }
      case 'grave': {
        if (P.hand.length >= E.HAND_LIMIT) return toast(`Your hand is full (${E.HAND_LIMIT}).`);
        if (!v.discard.length) return toast('The discard pile is empty.');
        const pile = [...v.discard].sort((x, y) => E.cardValue(y) - E.cardValue(x));
        const cardId = await choose(xs('Grave Robber') + ': take which card from the discard pile?', pile.map(c => ({ label: E.cardLabel(c), sub: 'worth ' + E.cardValue(c), value: c.id })));
        if (cardId) act({ ...base, cardId });
        return;
      }
    }
    act(base);
  }
  // tap an Activity card: read it, then play it step by step
  async function clickAct(card) {
    const v = app.view, me = v.me, P = v.players[me], O = v.players[1 - me];
    const d = actDef(v, card.k);
    const mayAct = mayActNow(v);
    const tg = actTargets(v, card);
    const ok = await choose(`${d.icon} ${d.name}`, [{ label: 'Play it', disabled: !mayAct, value: true }],
      esc(d.text) + (mayAct ? `<br>Tip: drag it onto ${tg.board ? 'the board' : tg.hint} to play it.` : '<br>You can play this on your turn.'));
    if (!ok) return;
    if (tg.board) return playActOn(card, null);
    if (!tg.keys.length) return toast(`No target right now: it needs ${tg.hint}.`);
    const owner = +tg.keys[0].split(':')[1], Q = v.players[owner];
    const iid = tg.keys.length === 1 ? tg.keys[0].split(':')[2]
      : await choose(`${d.name}: choose ${tg.hint}`, tg.keys.map(k => { const i = k.split(':')[2]; return { label: nameOf(Q, i), sub: hpText(Q.chars[i]), value: i }; }));
    if (iid) playActOn(card, iid);
  }

  // ---------- drag and drop ----------
  let drag = null;
  // Your hand shows in whatever order you dragged it into. The order lives on this device only;
  // new cards join at the right-hand end.
  function handOrder(key, list) {
    if (autoSorted(key)) { const s = sortHand(list); app.order[key] = s.map(c => c.id); return s; } // switched off later, the hand stays as it is
    const o = app.order[key] = (app.order[key] || []).filter(id => list.some(c => c.id === id));
    list.forEach(c => { if (!o.includes(c.id)) o.push(c.id); });
    return [...list].sort((a, b) => o.indexOf(a.id) - o.indexOf(b.id));
  }
  // phones: the two groups share the width so every overlapped card shows an equally wide strip (the last card of each shows whole)
  function hgrpFlex(list) { return `${Math.max(list.length, 2) - 1} 1 56px`; }
  // Sort (Dec 15): groups the hand by suit, low to high (Jokers, in games dealt before Dec 22, last). Suits alternate color so the groups stand apart.
  // It only sets the order once: cards drawn later still join at the right, and you can still drag cards around.
  const SUIT_ORDER = 'DCHSJ';
  function bySuit(list) { return [...list].sort((a, b) => SUIT_ORDER.indexOf(a.s) - SUIT_ORDER.indexOf(b.s) || E.cardValue(a) - E.cardValue(b)); }
  function byNumber(list) { return [...list].sort((a, b) => (a.r === 'JK') - (b.r === 'JK') || E.cardValue(a) - E.cardValue(b) || SUIT_ORDER.indexOf(a.s) - SUIT_ORDER.indexOf(b.s)); }
  // Settings: the hand keeps itself sorted, new cards included. Only the playing cards; Activity cards stay where you put them.
  function autoSorted(key) { return !!pref('sort') && /:h$/.test(key); }
  function sortHand(list) { return pref('sort') === 2 ? byNumber(list) : bySuit(list); }
  function sortBtn(list) {
    if (list.length < 3 || pref('sort')) return '';
    const sorted = bySuit(list);
    if (sorted.every((c, i) => c === list[i])) return '<button class="hsort" disabled>Sort</button>';
    return `<button class="hsort" aria-label="Sort your cards by suit" ${on(() => { app.order[app.view.me + ':h'] = sorted.map(c => c.id); render(); })}>Sort</button>`;
  }
  // tap an Activity card: when they are squeezed too tightly to hit the right one, list them all at a readable size first
  const ACT_TAP_MIN = 34; // px of a card that must show for a finger to pick it out
  async function tapAct(card, list) {
    const els = [...document.querySelectorAll('#app .hand .actc')].map(el => el.parentElement.getBoundingClientRect().left);
    const tight = els.some((x, i) => i && x - els[i - 1] < (desk() ? 24 : ACT_TAP_MIN));
    if (!tight) return clickAct(card);
    const v = app.view, may = mayActNow(v);
    const id = await choose('Your Activity cards', list.map(a => { const d = actDef(v, a.k); return { label: `${d.icon || '✦'} ${esc(d.name)}`, sub: esc(d.text) + (may && !actUsable(v, a) ? '<br><i>Nothing to use it on right now</i>' : ''), value: a.id }; }));
    const now = app.view && app.view.players[app.view.me].acts.find(a => a.id === id); // the game may have moved on while the list was open
    if (now) clickAct(now);
  }
  // where in the hand would the dragged card land? (null when the pointer isn't over the hand)
  function handSlot(x, y) {
    if (drag.kind === 'card' && pref('sort')) return null; // the hand sorts itself
    const at = document.elementFromPoint(x, y);
    if (!at || !at.closest('.tray')) return null;
    const self = document.querySelector(`.hand [data-drag="${drag.kind}:${drag.id}"]`); if (!self) return null;
    const all = [...self.closest('.cards').querySelectorAll('[data-drag]')], others = all.filter(el => el !== self);
    const idx = others.findIndex(el => { const r = el.getBoundingClientRect(); return x < r.left + r.width / 2; });
    const index = idx < 0 ? others.length : idx;
    return { index, moved: index !== all.indexOf(self), before: others[index] || null, last: others[others.length - 1] || null };
  }
  function markSlot(s) {
    document.querySelectorAll('.ins-l, .ins-r').forEach(el => el.classList.remove('ins-l', 'ins-r'));
    if (!s || !s.moved) return;
    if (s.before) s.before.classList.add('ins-l'); else if (s.last) s.last.classList.add('ins-r');
  }
  function dragTargets(v, kind, id) {
    const P = v.players[v.me];
    if (kind === 'card') {
      const c = P.hand.find(x => x.id === id); if (!c) return null;
      return { item: c, keys: alive(P).filter(i => cardOptions(v, c, i).length).map(i => `pc:${v.me}:${i}`), hint: 'one of your Players' };
    }
    const a = P.acts.find(x => x.id === id); if (!a) return null;
    return Object.assign({ item: a, keys: [] }, actTargets(v, a));
  }
  function markTargets() {
    document.querySelectorAll('.drop-ok, .drop-hover').forEach(el => el.classList.remove('drop-ok', 'drop-hover'));
    const b = $('.board'); if (b) b.classList.toggle('drop-board', !!(drag && drag.active && drag.t.board));
    if (!drag || !drag.active) return;
    drag.t.keys.forEach(k => { const el = document.querySelector(`[data-drop="${k}"]`); if (el) el.classList.add('drop-ok'); });
  }
  function dropTargetAt(x, y) {
    const el = document.elementFromPoint(x, y); if (!el) return null;
    const pc = el.closest('[data-drop^="pc:"]');
    if (pc && drag.t.keys.includes(pc.dataset.drop)) return pc;
    if (drag.t.board) return el.closest('[data-drop="board"]');
    return null;
  }
  function endDrag() {
    if (!drag) return;
    if (drag.ghost) drag.ghost.remove();
    if (drag.raf) cancelAnimationFrame(drag.raf);
    document.body.classList.remove('dragging');
    document.querySelectorAll('.drag-src').forEach(el => el.classList.remove('drag-src'));
    drag = null; markTargets(); markSlot(null); scheduleAutoEnd();
  }
  document.addEventListener('pointerdown', e => {
    if (e.button > 0 || drag) return;
    const el = e.target.closest('[data-drag]');
    if (!el || sheetOpen()) return;
    const [kind, id] = el.dataset.drag.split(':');
    drag = { kind, id, el, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, pid: e.pointerId, active: false };
  });
  document.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pid) return;
    drag.x = e.clientX; drag.y = e.clientY;
    if (!drag.active) {
      if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < 8) return;
      const v = app.view, P = v && v.players[v.me];
      let t = v && mayActNow(v) && dragTargets(v, drag.kind, drag.id);
      if (!t && P) { // not your turn to act: the card can still be moved around in your hand
        const item = (drag.kind === 'card' ? P.hand : P.acts).find(x => x.id === drag.id);
        if (item) t = { item, keys: [], hint: '', idle: true };
      }
      if (!t) { drag = null; return; }
      drag.t = t; drag.active = true; clearTimeout(app.autoTm);
      const r = drag.el.getBoundingClientRect();
      drag.ox = drag.x0 - r.left; drag.oy = drag.y0 - r.top;
      const g = drag.el.cloneNode(true); g.classList.add('ghost'); g.classList.remove('fresh', 'sel');
      g.removeAttribute('data-h'); g.removeAttribute('data-drag');
      g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
      document.body.appendChild(g); drag.ghost = g;
      drag.el.classList.add('drag-src'); document.body.classList.add('dragging');
      markTargets();
      const tick = () => { // scroll the page when the card is held near the top or bottom edge
        if (!drag || !drag.active) return;
        // (the hand tray is pinned to the bottom, so only scroll down once the card has left it and come back)
        const tr = $('.tray'), edge = tr ? tr.getBoundingClientRect().top : window.innerHeight;
        if (drag.y < edge - 60) drag.left = true;
        const sc = $('#app > .gmain') || window;
        if (drag.y < 70) sc.scrollBy(0, -10); else if (drag.left && drag.y > edge - 16) sc.scrollBy(0, 10);
        drag.raf = requestAnimationFrame(tick);
      };
      drag.raf = requestAnimationFrame(tick);
    }
    e.preventDefault();
    drag.ghost.style.left = (drag.x - drag.ox) + 'px'; drag.ghost.style.top = (drag.y - drag.oy) + 'px';
    document.querySelectorAll('.drop-hover').forEach(el => el.classList.remove('drop-hover'));
    const tg = dropTargetAt(drag.x, drag.y); if (tg) tg.classList.add('drop-hover');
    markSlot(tg ? null : handSlot(drag.x, drag.y));
  }, { passive: false });
  document.addEventListener('pointerup', e => {
    if (!drag || e.pointerId !== drag.pid) return;
    if (!drag.active) { drag = null; return; }
    suppressClick = Date.now();
    const d = drag, tg = dropTargetAt(e.clientX, e.clientY);
    const overHand = (() => { const el = document.elementFromPoint(e.clientX, e.clientY); return el && el.closest('.tray'); })();
    const slot = tg ? null : handSlot(e.clientX, e.clientY);
    endDrag();
    if (!tg) {
      if (slot) { // dropped back in the hand: move it to that spot
        if (slot.moved) {
          const key = app.view.me + (d.kind === 'card' ? ':h' : ':a'), o = (app.order[key] || []).filter(id => id !== d.id);
          o.splice(slot.index, 0, d.id); app.order[key] = o; render();
        }
      } else if (!overHand) toast(d.t.idle ? 'You can play cards on your turn.' : d.t.blocked ? d.t.blocked : d.t.keys.length || d.t.board ? `Drop it on ${d.t.hint || 'the board'}.` : d.kind === 'card' ? "You've used your card play this turn." : `No target right now: it needs ${d.t.hint}.`);
      return;
    }
    if (d.kind === 'card') dropCard(d.t.item, tg.dataset.drop.split(':')[2]);
    else if (d.t.board) playActOn(d.t.item, null);
    else playActOn(d.t.item, tg.dataset.drop.split(':')[2]);
  });
  document.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.pid) endDrag(); });

  // ---- from app.js: turn ----
  async function doRetreat() {
    const v = app.view, P = v.players[v.me], c = P.chars[P.arena], d = E.def(c);
    if (c.status.noRetreat && !E.slippery(c)) return toast(`${d.name} can't retreat this turn.`);
    const cost = E.retreatCost(P, c), open = P.bench.filter(i => !E.sunk(P, i)); // On the House makes it cheaper; a Player dragged under can't come back yet
    const to = await choose(`Retreat ${d.name} (${cost ? 'discard ' + retreatText(cost) : 'free'})`, open.map(i => ({ label: nameOf(P, i), sub: hpText(P.chars[i]), value: i })), 'Choose who comes in.');
    if (!to) return;
    let ids = [];
    if (cost > 0) {
      const n = cost;
      if (c.energy.length < n) return toast(`Not enough cards attached to retreat (need ${n}).`);
      if (c.energy.length === n) ids = c.energy.map(x => x.id);
      else ids = await chooseMulti(`Discard ${retreatText(n)} to retreat`, c.energy.map(x => ({ label: E.cardLabel(x), value: x.id })),
        s => ({ ok: s.length === n, note: `Selected ${s.length} of ${n}` }));
      if (!ids) return;
    }
    act({ type: 'retreat', to, cardIds: ids });
  }
  async function doHeartDraw() {
    const P = app.view.players[app.view.me];
    const ids = await chooseMulti('Trade in a poker hand', P.hand.map(c => ({ label: E.cardLabel(c), value: c.id })), s => {
      const t = E.tradeOf(s.map(id => P.hand.find(c => c.id === id)));
      return { ok: !!t, note: t ? `<b>${t.name}: draw ${t.draw} card${t.draw === 1 ? '' : 's'}</b>` : s.length ? 'Not a poker hand yet' : 'Tap the cards to trade in' };
    }, '<b>Draw 1:</b> pair, straight or flush<br><b>Draw 2:</b> three of a kind or straight flush<br><b>Draw 3:</b> four of a kind<br>Straights and flushes are 3 cards. What you trade in is discarded.');
    if (ids) act({ type: 'heartDraw', cardIds: ids });
  }
  async function confirmEnd() {
    const v = app.view, P = v.players[v.me], t = v.t;
    const skipAttack = attackReady(v), skipPlay = !t.playUsed && P.hand.length > 0;
    const ask = pref('end');
    if (ask === 2 ? false : ask === 1 ? skipPlay : skipAttack || skipPlay) {
      const ok = await choose(skipAttack && ask !== 1 ? 'End your turn without attacking?' : 'End your turn without attaching a card?', [{ label: 'End turn', value: true }]);
      if (!ok) return;
    }
    act({ type: 'endTurn' });
  }
  const tom = { last: 0, live: [], raf: 0 }, armed = () => false;
  // ---- from app.js: tomatoes ----
  function tomLayer() {
    let l = document.getElementById('tomlayer');
    if (!l) { l = document.createElement('div'); l.id = 'tomlayer'; l.setAttribute('aria-hidden', 'true'); document.body.appendChild(l); }
    return l;
  }
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  function tomFly(side, from) {
    const card = tomCard(side); if (!card) return;
    if (tom.live.length > 8) { const old = tom.live.shift(); old.el.remove(); } // keep it light
    const spot = { fx: 0.28 + Math.random() * 0.44, fy: 0.16 + Math.random() * 0.3, rot: Math.random() * 360, size: 0.5 + Math.random() * 0.14 };
    if (armed(app.view)) return mslFly(side, from, spot);
    SFX.play('toss');
    if (calm() || !from) { tomSplat(side, spot); return; }
    const t = document.createElement('img');
    t.src = iconSrc('1f345'); t.alt = ''; t.className = 'tomfly';
    tomLayer().appendChild(t);
    const dur = side !== 'mine' ? 520 : 600, t0 = performance.now(), spin = (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 300);
    const step = now => {
      const k = Math.min(1, (now - t0) / dur);
      const c = tomCard(side);
      if (!c) { t.remove(); return; }
      const r = c.getBoundingClientRect(), tx = r.left + r.width * spot.fx, ty = r.top + r.height * spot.fy;
      const arc = Math.min(160, Math.hypot(tx - from.x, ty - from.y) * 0.45);
      const x = from.x + (tx - from.x) * k, y = from.y + (ty - from.y) * k - arc * 4 * k * (1 - k);
      const s = side !== 'mine' ? 1.15 - 0.35 * k : 0.85 + 0.5 * k; // shrinks flying away from you, grows flying at you
      t.style.transform = `translate(${x - 18}px, ${y - 18}px) rotate(${spin * k}deg) scale(${s})`;
      if (k < 1) requestAnimationFrame(step); else { t.remove(); tomSplat(side, spot); }
    };
    requestAnimationFrame(step);
  }
  const SPLAT_SVG = (id, rot) => `<svg viewBox="-60 -60 120 150" class="splatsvg"><defs><radialGradient id="tg${id}" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#ff6b4a"/><stop offset=".55" stop-color="#e5322b"/><stop offset="1" stop-color="#a8151b"/></radialGradient></defs>
    <g class="drips" fill="url(#tg${id})"><path d="M-22 8 q4 0 5 10 l1 22 q0 8 -6 8 q-6 0 -5 -8 l1 -22 q1 -10 4 -10z"/><path d="M6 12 q4 0 4 9 l1 34 q0 8 -6 8 q-6 0 -5 -8 l1 -34 q1 -9 5 -9z"/><path d="M27 2 q3 0 4 7 l1 14 q0 6 -5 6 q-5 0 -4 -6 l1 -14 q1 -7 3 -7z"/></g>
    <g transform="rotate(${rot.toFixed(0)})"><path fill="url(#tg${id})" d="M0 -38 C12 -40 14 -28 24 -30 C38 -33 44 -20 36 -10 C30 -3 46 2 40 14 C34 26 20 18 12 26 C4 34 -8 32 -12 22 C-16 12 -32 22 -38 10 C-44 -2 -30 -6 -34 -16 C-38 -28 -24 -34 -16 -28 C-10 -24 -10 -37 0 -38Z"/>
    <circle cx="44" cy="-26" r="6" fill="#e5322b"/><circle cx="-46" cy="-22" r="4.5" fill="#e5322b"/><circle cx="-40" cy="30" r="5" fill="#d42a25"/><circle cx="50" cy="20" r="3.5" fill="#d42a25"/><circle cx="18" cy="-48" r="3.5" fill="#e5322b"/>
    <g fill="#ffe9a8" opacity=".9"><ellipse cx="-12" cy="-8" rx="3" ry="1.8" transform="rotate(30 -12 -8)"/><ellipse cx="6" cy="2" rx="3" ry="1.8" transform="rotate(-20 6 2)"/><ellipse cx="14" cy="-14" rx="3" ry="1.8" transform="rotate(60 14 -14)"/><ellipse cx="-4" cy="12" rx="3" ry="1.8"/><ellipse cx="-22" cy="-2" rx="2.6" ry="1.6" transform="rotate(-40 -22 -2)"/></g>
    <ellipse cx="-10" cy="-20" rx="9" ry="5" fill="#fff" opacity=".35" transform="rotate(-25 -10 -20)"/>
    <path d="M-4 -12 l4 -7 l3 7 l7 -2 l-5 6 l6 4 l-8 0 l-2 7 l-3 -7 l-7 2 l5 -6 l-6 -4z" fill="#5fae2e" opacity=".95"/></g></svg>`;
  let splatN = 0;
  function tomSplat(side, spot) {
    const card = tomCard(side); if (!card) return;
    SFX.play('splat');
    card.classList.remove('tomhit'); void card.offsetWidth; card.classList.add('tomhit');
    const box = document.createElement('div'); box.className = 'tombox';
    const sp = document.createElement('div'); sp.className = 'splat'; sp.innerHTML = SPLAT_SVG(++splatN, spot.rot);
    box.appendChild(sp);
    for (let i = 0; i < 7; i++) { // droplets flying off
      const d = document.createElement('i'); d.className = 'tomdrop';
      const a = Math.random() * Math.PI * 2, dist = 26 + Math.random() * 34;
      d.style.setProperty('--dx', Math.cos(a) * dist + 'px'); d.style.setProperty('--dy', Math.sin(a) * dist - 8 + 'px');
      d.style.setProperty('--ds', (0.5 + Math.random() * 0.8).toFixed(2));
      sp.appendChild(d);
    }
    tomLayer().appendChild(box);
    tom.live.push({ el: box, sp, side, spot, t0: performance.now() });
    if (!tom.raf) tom.raf = requestAnimationFrame(tomTick);
  }
  function tomTick(now) {
    tom.live = tom.live.filter(s => {
      const age = now - s.t0, card = tomCard(s.side);
      if (age > 3600 || !card) { s.el.remove(); return false; }
      const r = card.getBoundingClientRect(), cs = getComputedStyle(card);
      Object.assign(s.el.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: cs.borderRadius });
      const w = r.width * s.spot.size;
      if (s.burn) { // a scorch mark stays where it is: the embers cool, then it fades
        Object.assign(s.sp.style, { width: w + 'px', left: (r.width * s.spot.fx - w / 2) + 'px', top: (r.height * s.spot.fy - w / 2) + 'px', transform: `scale(${Math.min(1, 0.4 + age / 200)})`, opacity: age > 1900 ? Math.max(0, 1 - (age - 1900) / 1700) : 1 });
        const em = s.sp.querySelector('.embers'); if (em) em.style.opacity = Math.max(0, 1 - age / 1800) * (0.75 + 0.25 * Math.sin(age / 70));
        return true;
      }
      const pop = age < 180 ? 0.3 + 0.95 * (age / 180) : age < 280 ? 1.25 - 0.25 * ((age - 180) / 100) : 1;
      const sk = Math.max(0, Math.min(1, (age - 900) / 2700)), ease = sk * sk; // slow at first, then it lets go
      const slide = ease * (r.height * 0.75 + w * 0.3);
      const drip = 0.35 + Math.min(1, Math.max(0, (age - 250) / 1400)) * 0.9 + ease * 0.6; // the drips run longer as it hangs there
      const fade = age > 2700 ? Math.max(0, 1 - (age - 2700) / 900) : 1;
      Object.assign(s.sp.style, { width: w + 'px', left: (r.width * s.spot.fx - w / 2) + 'px', top: (r.height * s.spot.fy - w / 2 + slide) + 'px',
        transform: `scale(${pop * (1 + ease * 0.08)}, ${pop * (1 - ease * 0.06)})`, opacity: fade });
      const dr = s.sp.querySelector('.drips'); if (dr) dr.style.transform = `scaleY(${drip})`;
      return true;
    });
    tom.raf = tom.live.length ? requestAnimationFrame(tomTick) : 0;
  }

  // ---------- where a table differs from a duel ----------
  // The duel code looks at two sides. app.view is you against one opponent (`focus`, the one last tapped); app.all has the rest.
  const twinNote = () => ''; // Pick 3's note about two of the same Player: never at a table
  let focus = null;
  const see = () => NET ? JSON.parse(JSON.stringify(S.T)) : K.viewFor(S.T, ME), chairs = () => S.T.seats.map((x, i) => i).filter(i => i && S.T.seats[i]);
  const seat = i => S.T.seats[i], here = () => !!seat(ME) && !seat(ME).leaving, inHand = () => here() && K.active(S.T).includes(ME);
  const NOBODY = () => ({ name: S.name, hand: [], acts: [], chars: {}, arena: null, bench: [], ko: [], handCount: 0, actsCount: 0 });
  function makeView() {
    const T = see(), rv = app.fly.find(f => f.kind === 'reveal');
    if (rv) { for (const i of rv.out) if (i !== ME && !rv.shown.includes(i) && rv.snap) T.seats[i] = rv.snap.seats[i]; if (rv.snap) T.log = T.log.filter(l => l.n <= rv.snap.logN); } // no peeking at who folded
    for (const f of app.fly) if (f.kind === 'out' && !f.on && T.seats[f.seat]) T.seats[f.seat].out = false;
    const side = i => { const s = T.seats[i]; return s && s.P ? Object.assign(s.P, { name: s.name, handCount: s.P.handN, actsCount: s.P.actsN }) : Object.assign(NOBODY(), { name: s ? s.name : '' }); };
    const foes = chairs(), live = foes.filter(i => K.active(S.T).includes(i));
    if (!live.includes(focus)) focus = live[0] != null ? live[0] : foes[0];
    const mine = inHand() || (seat(ME) && seat(ME).P && seat(ME).out), P = mine ? side(ME) : NOBODY(), O = focus != null ? side(focus) : NOBODY();
    app.all = Object.fromEntries(foes.map(i => [i, side(i)])); app.live = live; app.T = T;
    app.view = { me: 0, players: [P, live.length > 1 && T.phase === 'arena' ? Object.assign({}, O, { name: 'the others' }) : O], phase: T.phase === 'arena' ? 'setup' : T.phase, turn: T.turn === ME ? 0 : 1, turnNo: T.turnNo, t: T.t || {}, seq: T.seq,
      pending: (T.pending || []).map(x => x.type === 'wait' ? { type: 'wait', player: 1 } : Object.assign({}, x, { player: 0 })), discard: T.discard, actDiscard: T.actDiscard, deckCount: T.deckN, actDeckCount: S.T.actDeck.length, log: T.log.map(l => l.m), winner: null };
    return app.view;
  }
  const against = i => Object.assign({}, app.view, { players: [app.view.players[0], app.all[i]] });
  const share = n => E.share({ tbl: { split: Math.max(1, app.live.length) } }, n);
  // Your attacks: what each opponent would take after the split ("15", or "15-20" when it differs). Theirs: what you would take.
  function liveDmg(v, owner, iid, a, where, boost) {
    if (a.effect === 'mimic') return { text: '?', cls: '', why: '' };
    const split = owner ? Math.max(1, app.live.length - (inHand() ? 0 : 1)) : app.live.length;
    const cut = n => E.share({ tbl: { split } }, n), ps = (owner ? [v] : app.live.map(against)).map(w => { let O = w.players[1 - owner], t = where === 'bench' ? O.bench[0] : null; const at = O.chars[t || O.arena];
      if (at && !at.cid) { O = Object.assign({}, O, { arena: null }); t = null; const ps2 = w.players.slice(); ps2[1 - owner] = O; w = Object.assign({}, w, { players: ps2 }); } // aimed at a face-down Player: only what is known counts
      return E.preview(w, owner, iid, a, t, boost && a.boost ? O.chars[O.arena] && O.chars[O.arena].dmg > 0 : boost); });
    if (!ps.length) return { text: plainDmg(a), cls: '', why: '' };
    if (ps[0].charging) return { text: '0', cls: 'down', why: '' };
    if (ps.every(p => !p.printed && !p.dmg)) return { text: '', cls: '', why: '' };
    const lo = Math.min(...ps.map(p => cut(p.flips ? Math.min(p.low, p.dmg) : p.dmg))), hi = Math.max(...ps.map(p => cut(p.dmg)));
    return { text: lo < hi ? lo + '-' + hi : String(hi), cls: '', why: '' };
  }
  const seatOf = iid => +iid.slice(1).split('_')[0];
  function showDetail(owner, iid) { if (owner) { focus = seatOf(iid); makeView(); } duelDetail(owner, iid); }
  const others = () => app.live.map(i => app.all[i]);
  function actUsable(v, card) {
    if (card.k === 'banish') return others().some(O => O.bench.length); if (card.k === 'glove') return v.turnNo > 1 && others().some(O => O.handCount); if (card.k === 'dispel') return others().some(O => alive(O).some(i => O.chars[i].energy.length));
    return duelUsable(v, card);
  }
  const EVERYONE = ['banish', 'dispel', 'glove']; // these land on every opponent, so they are played on the board, not on one Player
  function actTargets(v, card) { return EVERYONE.includes(card.k) ? { board: true } : duelTargets(v, card); }
  async function playActOn(card, iid) {
    const base = { type: 'activity', actId: card.id };
    if (card.k === 'glove') { const n = others().filter(O => O.handCount).length; if (!n) return toast('Nobody has a playing card in hand.');
      const slot = n === 1 ? 0 : await chooseFaceDown("Thieves' Glove: take a card", n, FAN); if (slot !== null) act({ ...base, slot }); return; }
    if (EVERYONE.includes(card.k)) return act(base);
    return duelPlayOn(card, iid);
  }
  const FAN = 'One card from each opponent, shuffled face down. Tap one to take it. The rest are discarded.';
  const TXT = { glove: 'Draws a random playing card from every opponent, face down. You take one and the rest are discarded', banish: "Every opponent's Arena Player swaps with their benched one", dispel: "Discards the highest attached card from every opponent's Arena Player",
    loaded: 'Every coin flip goes your way until your next turn comes round', mirror: 'Prevent all damage to your Arena Player until your next turn', trap: 'Secretly trap your Arena Player. Until your next turn, every Player that attacks it takes 30' };
  const actDef = (v, k) => Object.assign({}, E.ACT_BY_ID[k], TXT[k] ? { text: TXT[k] } : {});

  // The duel's attack steps, one pop-up at a time. The only change: no "hit which Player?", because everyone is hit.
  async function doAttack() {
    const v = app.view, P = v.players[0], c = P.chars[P.arena], d = E.def(c), n = app.live.length;
    const blocked = v.turnNo === 1 || v.t.sleepBlocked;
    const note = v.turnNo === 1 ? "The first player can't attack on turn 1." : v.t.sleepBlocked ? `${d.name} is ${v.t.blockWhy || 'asleep'} and can't attack this turn.` : `Attacking ends your turn.${n > 1 ? ` It hits all ${n} opponents: the number is what each one takes.` : ''}`;
    const foe = O => O.chars[O.arena], used = a => a.effect === 'possess' && others().every(O => foe(O).wasPossessed);
    const idx = await choose(`${d.icon} ${d.name} attacks`, d.attacks.map((a, i) => { const ld = liveDmg(v, 0, P.arena, a), off = E.attackOff(c, i), rest = E.resting(c, a); return {
      label: `${esc(a.name)}${affIcon(a, true)}<b class="admg r">${ld.text}</b>`,
      sub: rest ? "⏳ Can't be used two turns in a row. Ready again next turn" : off ? '👻 Switched off by Possession until it leaves the Arena' : used(a) ? '✖ Everyone has already been possessed once' : `${E.canPay(c, a) ? '✔ ' : '✖ '}${needText(c, a, d.cls)}${a.text ? ' · ' + esc(a.text) : ''}`,
      disabled: blocked || off || rest || used(a) || !E.canPay(c, a), value: String(i) }; }), note);
    if (idx === null) return;
    const action = { type: 'attack', idx: +idx }; let atk = d.attacks[+idx];
    if (atk.effect === 'mimic') {
      const list = app.live.flatMap(i => { const f = foe(app.all[i]), fd = E.def(f); return fd.attacks.map((a, k) => ({ a, i, k, fd })); });
      const m = await choose('Copy which attack?', list.map((x, j) => ({ label: `${esc(x.a.name)}${affIcon(x.a, true)}<b class="admg r">${liveDmg(v, 0, P.arena, x.a).text}</b>`, sub: `${x.fd.icon} ${esc(x.fd.name)}${x.a.text ? ' · ' + esc(x.a.text) : ''}`, disabled: x.a.effect === 'mimic' || used(x.a) || E.resting(c, x.a), value: String(j) })));
      if (m === null) return; action.mimicOf = list[+m].i; action.mimicIdx = list[+m].k; atk = list[+m].a;
    }
    if (atk.effect === 'possess') {
      const k = await choose('Switch off which attack, on every opponent?', [0, 1].map(j => ({ label: j ? 'Their second attack' : 'Their first attack', sub: others().map(O => (E.def(foe(O)).attacks[j] || { name: 'none' }).name).map(esc).join(', '), value: String(j) })));
      if (k === null) return; action.possessIdx = +k;
    }
    const benched = others().filter(O => O.bench.length);
    if (!E.uncharged(c, atk)) {
      if (atk.target === 'any' && benched.length) {
        const t = await choose('Hit which Players?', [{ label: `Arena Players<b class="admg r">${liveDmg(v, 0, P.arena, atk).text}</b>`, sub: 'Every opponent', value: 'arena' }, { label: `Benched Players<b class="admg r">${liveDmg(v, 0, P.arena, atk, 'bench').text}</b>`, sub: benched.length < n ? 'The Arena Player of anyone whose Bench is empty' : 'Every opponent', value: 'bench' }]);
        if (!t) return; action.where = t;
      }
      if (atk.effect === 'lure' && benched.length) {
        const t = await choose('Lure their benched Players into the Arena?', [{ label: 'Leave the Arena as it is', value: '-' }, { label: 'Swap every opponent', sub: 'Then the attack hits whoever comes in', value: 'y' }]);
        if (!t) return; if (t === 'y') action.pull = true;
      }
      const loot = atk.effect === 'plunder' ? others().filter(O => foe(O).energy.length).length : atk.effect === 'nightraid' ? others().filter(O => O.bench.some(i => O.chars[i].energy.length)).length : atk.effect === 'pickpocket' ? others().filter(O => O.handCount).length : 0;
      if (loot > 1) { const slot = await chooseFaceDown(`${atk.name}: take a card`, loot, FAN); if (slot === null) return; action.slot = slot; }
      if (atk.effect === 'smokebomb' && P.bench.length) {
        const t = await choose('Swap out after the attack?', [{ label: 'Stay in the Arena', value: '-' }, ...P.bench.map(i => ({ label: nameOf(P, i), sub: hpText(P.chars[i]), value: i }))]);
        if (!t) return; if (t !== '-') action.swapTo = t;
      }
      const pickCards = (k, text, pool) => chooseMulti(text, pool.map(x => ({ label: E.cardLabel(x), value: x.id })), s => ({ ok: s.length === k, note: `Selected ${s.length} of ${k}` }));
      if (atk.boostDiscard && others().some(O => foe(O).dmg > 0) && c.energy.length >= atk.boostDiscard) {
        const k = atk.boostDiscard, cards = plural(k, 'attached card');
        const p = await choose(`${atk.name}: pay for the extra damage?`, [{ label: `Discard ${cards}<b class="admg r">${liveDmg(v, 0, P.arena, atk, null, true).text}</b>`, sub: 'More against every Player that is already damaged', value: 'y' }, { label: `Keep your cards<b class="admg r">${liveDmg(v, 0, P.arena, atk).text}</b>`, value: 'n' }]);
        if (!p) return;
        if (p === 'y') { action.boost = true; if (c.energy.length > k) { const ids = await pickCards(k, `${atk.name}: discard ${cards}`, c.energy); if (!ids) return; action.payIds = ids; } }
      }
      if (atk.perDiscard && c.energy.length) {
        const p = await choose(`${atk.name}: how many attached cards to discard?`, [...Array(c.energy.length + 1).keys()].slice(E.leastDiscard(c, atk)).map(k => ({ label: `${k ? 'Discard ' + plural(k, 'card') : 'Keep your cards'}<b class="admg r">${liveDmg(v, 0, P.arena, atk, null, k).text}</b>`, value: String(k) })), `Each card you discard adds ${atk.perDiscard} damage, split between everyone.`);
        if (!p) return; const k = +p; action.extra = k;
        if (k && k < c.energy.length) { const ids = await pickCards(k, `${atk.name}: discard ${plural(k, 'attached card')}`, c.energy); if (!ids) return; action.payIds = ids; }
      }
      if (atk.discard) { const k = E.payCount(c, atk), pool = E.payable(c, atk); if (pool.length > k) { const ids = await pickCards(k, `${atk.name}: discard ${plural(k, 'attached card')}`, pool); if (!ids) return; action.payIds = ids; } }
    }
    act(action);
  }

  // ---------- moves ----------
  function go(p, a) {
    if (NET) { if (a.type === 'bet') a = Object.assign({ stage: S.T.bet && S.T.bet.stage }, a); const talk = a.type === 'say'; if (!talk && app.sent === N.ver) return null; if (!talk) app.sent = N.ver; // one move for each look at the table: a double tap is not a second move
      NET.move(a).then(e => { if (e) { if (!talk) app.sent = null; else unsaid(a.text); toast(e); } }); return null; }
    if (S.T.phase === 'bet') app.snap = see(); const r = K.apply(S.T, p, a); if (r.err) return r.err; S.T = r.T; news(); render(); return null; }
  function act(a) { held = false; app.sel.clear(); app.fresh.clear(); clearTimeout(app.autoTm); const e = go(ME, a.type === 'setupPick' ? { type: 'arena', iid: a.iid } : a); if (e) toast(e); }
  function fill() {
    const order = S.foes === 1 ? [2] : S.foes === 2 ? [1, 3] : [1, 2, 3];
    for (const i of order) if (!seat(i)) { const used = S.T.seats.filter(Boolean).map(s => s.name), free = REGULARS.filter(n => !used.includes(n)); S.T = K.apply(S.T, i, { type: 'sit', bot: true, coins: 20, name: free[Math.floor(Math.random() * free.length)] }).T; }
  }
  const sitting = () => ({ type: 'sit', name: S.name, coins: S.purse, start: S.start == null ? S.purse : S.start, wins: S.wins || 0 });
  function openTable() { if (S.purse < K.BUYIN) S.purse = 20; S.T = K.newTable(); app.fx = 0; app.logN = null; app.fly = []; app.betN = app.paidHand = app.sang = 0; S.start = S.purse; S.wins = 0; app.outs = {}; app.strip = null; app.aim = false; app.says = {}; app.chatSeen = 0; S.T = K.apply(S.T, ME, sitting()).T; fill(); go(ME, { type: 'deal' }); }
  function nextHand() {
    for (let i = 1; i < 4; i++) { const s = seat(i); if (s && (s.coins < K.BUYIN || Math.random() < 0.12)) S.T = K.apply(S.T, i, { type: 'stand' }).T; }
    fill(); app.seenLog = S.T.logN; go(S.T.seats.findIndex(Boolean), { type: 'deal' });
  }
  function getUp() { closeSheet(); if (NET) return void go(ME, { type: 'stand' }); S.purse = seat(ME).coins; S.start = seat(ME).start; S.wins = seat(ME).wins; go(ME, { type: 'stand' }); }
  function sitDown() { closeSheet(); if (NET) return void go(ME, { type: 'sit' }); if (S.purse < K.BUYIN) { S.start = (S.start || 0) + 20 - S.purse; S.purse = 20; } const e = go(ME, sitting()); if (e) toast(e); }
  function skip() {
    let T = S.T, n = 0; while (T.phase !== 'done' && n++ < 4000) { const p = T.phase === 'bet' ? T.bet.need.find(i => T.bet.pick[i] == null) : T.phase === 'arena' ? K.active(T).find(i => !T.seats[i].P.ready) : T.turn; let r = K.apply(T, p, K.bot(T, p)); if (r.err) r = K.apply(T, p, { type: 'endTurn' }); if (r.err) r = K.apply(T, p, { type: 'timeout' }); if (r.err) break; T = r.T; }
    S.T = T; app.fx = T.fx ? T.fx.id : 0; app.coin = app.pick = app.box = null; app.strip = null; app.betN = T.lastBet ? T.lastBet.n : 0; app.logN = T.logN; T.seats.forEach((s, i) => { app.outs[T.hand + ':' + i] = 1; }); app.fly = []; bank(); render();
  }

  // ---------- the clock and the computer players ----------
  let left = TURN, owner = '', thinkAt = 0;
  const pace = ms => S.fast ? ms * 0.35 : ms;
  setInterval(() => {
    const T = S.T; if (!T || document.hidden) return; const now = Date.now();
    if (NET) return online(now);
    const key = `${T.hand}:${T.phase}:${T.bet ? T.bet.stage : ''}:${T.turnNo}`;
    if (key !== owner) { owner = key; left = T.phase === 'done' ? 15 : TURN; thinkAt = now + pace(700); }
    if (app.coin || app.pick || app.box || app.strip || flying()) return; // everyone waits while a result is on screen
    const wait = inHand() && (T.phase === 'bet' ? T.bet.need.includes(ME) && T.bet.pick[ME] == null : T.phase === 'arena' ? !seat(ME).P.ready : T.phase === 'play' && T.turn === ME);
    if (wait && S.clock) { const was = Math.ceil(left); left -= 0.2; tick(); if (left < 10 && left > 0 && Math.ceil(left) !== was) SFX.play('tock', { n: was }); if (left <= 0) { if (sheetOpen()) closeSheet(); endDrag(); go(ME, { type: 'timeout' }); toast('Out of time.'); return; } }
    if (T.phase === 'done') { left -= 0.2; tick(); if (left <= 0 && !sheetOpen()) nextHand(); return; }
    if (T.phase === 'wait') { if (T.seats.filter(Boolean).length > 1) nextHand(); return; }
    if (now < thinkAt) return;
    let p = null;
    if (T.phase === 'bet') p = T.bet.need.find(i => seat(i).bot && T.bet.pick[i] == null); else if (T.phase === 'arena') p = K.active(T).find(i => seat(i).bot && !seat(i).P.ready); else if (T.turn !== ME) p = T.turn;
    if (p == null) return;
    thinkAt = now + pace(T.phase === 'play' ? 1000 : 450);
    if (go(p, K.bot(T, p)) && go(p, { type: 'endTurn' })) go(p, { type: 'timeout' });
  }, 200);
  function tick() { const all = S.T && ['done', 'wait'].includes(S.T.phase) ? (NET ? 12 : 15) : TURN; document.querySelectorAll('.clock').forEach(c => { c.firstChild.style.width = Math.max(0, left / all * 100) + '%'; c.classList.toggle('hot', left < 12 && all === TURN); }); }
  // ---------- online: what the server sends, shown one step at a time ----------
  const inbox = [], showing = () => app.coin || app.pick || app.box || app.strip || flying(); let shownAt = 0, askAt = 0;
  const myWait = T => inHand() && (T.phase === 'bet' ? T.bet.need.includes(ME) && T.bet.pick[ME] == null : T.phase === 'arena' ? !seat(ME).P.ready : T.phase === 'play' && T.turn === ME);
  function clockOf(v) { const gone = Date.now() - v.at, ms = v.left != null ? v.left : v.next; left = ms == null ? Infinity : (ms - gone) / 1000; }
  function arrived(v, fresh) { if (!fresh && S.T) { Object.assign(N, { regIn: v.regIn, at: v.at }); if (!inbox.length) clockOf(v); return; } inbox.push(v); pump(); }
  function pump() {
    if (!inbox.length || S.T && showing()) return;
    if (inbox.length > 3) inbox.splice(0, inbox.length - 1); // far behind (the phone was asleep, say): just show how things are now
    const v = inbox.shift(), T = v.T, was = S.T && myWait(S.T), first = !S.T || v.shift !== N.shift;
    if (!first && S.T.phase === 'bet') app.snap = see();
    N = v; S.T = T; S.name = NET.name; S.purse = v.wallet; clockOf(v);
    if (first) { quiet(); } else news();
    if (was && !myWait(T)) { app.sel.clear(); endDrag(); if (sheetOpen() && !$('.sheet .cpanel') && !$('.sheet .lb')) closeSheet(); } // too late for whatever was being chosen
    render(); if (inbox.length) setTimeout(pump, 60);
  }
  function online(now) {
    pump(); const T = S.T, was = Math.ceil(left); left -= 0.2; tick();
    if (myWait(T) && !showing()) { if (left < 10 && left > 0 && Math.ceil(left) !== was) SFX.play('tock', { n: was }); if (left <= 0 && left > -0.3) { if (sheetOpen()) closeSheet(); endDrag(); toast('Out of time.'); } }
    const e = $('[data-count]'); if (e) e.textContent = countdown(); talkPaint();
    // The server sends every change by itself. Ask only when the line is down, when it has been quiet for a while (a message may be lost), or when
    // a clock has run out: the player on the clock first, the others only if that didn't do it.
    const over = Math.max(-left, N.regIn != null ? (now - N.at - N.regIn) / 1000 : -1), late = myWait(T) || !here() && !chairs().length ? 1.6 : NET.me >= 0 ? 5 + 3 * NET.me : 20;
    const quiet = now - Math.max(NET.heard || 0, askAt); if (over > late && now - askAt > 4000 || !NET.live && now - askAt > 6000 || quiet > (T.phase === 'wait' || myWait(T) ? 50000 : 25000)) { askAt = now; NET.look(); }
  }
  const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function countdown() {
    if (isFinite(left)) return left > 0 ? `${S.T.hand ? 'Next hand' : 'First hand'} in ${Math.ceil(left)}` : 'Dealing…';
    if (N.regIn != null) return N.regIn - (Date.now() - N.at) > 0 ? `A Regular sits down in ${mmss(N.regIn - (Date.now() - N.at))}` : 'A Regular is on the way…';
    return 'Waiting for another player';
  }
  const COINLINE = () => N.practice ? 'Practice hand: no coins change hands. It counts when two or more players are in.' : '';
  function chairsHtml() {
    return `<div class="chairs">${Array.from({ length: N.size }, (_, k) => { const i = NET.me >= 0 ? (k - NET.me + 4) % 4 : k + 1, s = S.T.seats[i]; return `<div class="chair ${s ? '' : 'none'} ${s && i === ME ? 'me' : ''}">${s ? `${s.reg ? '🏮 ' : ''}${esc(s.name)}` : 'Empty chair'}</div>`; }).join('')}</div>${N.queue.length ? `<p class="muted">Waiting for a chair: ${N.queue.map(esc).join(', ')}</p>` : ''}`;
  }
  function waitBox() {
    if (!NET || app.T.phase !== 'wait') return '';
    return `<div class="box winner"><div class="logo">${here() ? 'Your table' : 'Motley Poker'}</div>${chairsHtml()}<p data-count>${countdown()}</p>
      <p class="muted">${N.regulars ? 'Tavern Regulars may sit here.' : 'No Regulars at this table.'} A hand costs ${N.buyin} coins at most.</p>${seatBtn()}</div>`;
  }
  const full = () => chairs().length + (seat(ME) ? 1 : 0) >= N.size;
  function seatBtn() {
    if (here()) return `<button class="btn ghost" ${on(getUp)}>Get up</button>`;
    if (N.queued) return `<p>You get a Regular's chair before the next hand.</p><button class="btn ghost" ${on(getUp)}>Never mind</button>`;
    if (full() && !S.T.seats.some(s => s && s.reg)) return `<p class="muted">Every chair is taken. You can watch.</p><button class="btn ghost" ${on(leave)}>Back to Games</button>`;
    return `<button class="btn" ${on(sitDown)}>${full() ? "Take a Regular's chair" : 'Sit down'}</button><button class="btn ghost" ${on(leave)}>Back to Games</button>`;
  }
  function leave() { closeSheet(); const go = () => { location.href = '../'; }; if (S.T && (here() || N.queued)) NET.move({ type: 'stand' }).then(go); else go(); }
  function gone(msg) { inbox.length = 0; S.T = null; app.view = null; app.fly = []; app.coin = app.pick = app.box = app.strip = null; closeSheet(); $('#overlay').className = 'overlay hidden'; app.ovKey = '';
    handlers = []; $('#app').innerHTML = `<div class="lobby"><h1 class="logo">Motley Poker</h1><div class="box"><p>${esc(msg)}</p><button class="btn" ${on(leave)}>Back to Games</button></div></div>`; }
  function quiet() { // the first look at a table, or from a different chair: nothing that already happened is news
    const T = S.T; Object.assign(app, { fx: T.fx ? T.fx.id : 0, logN: T.logN, seenLog: T.logN, betN: T.lastBet ? T.lastBet.n : 0, paidHand: T.phase === 'done' ? T.hand : 0, sang: T.phase === 'done' ? T.hand : 0, fly: [], coin: null, pick: null, box: null, strip: null, hits: null, prev: null, says: {}, aim: false, outs: {} });
    T.seats.forEach((s, i) => { if (s && s.out) app.outs[T.hand + ':' + i] = 1; }); heard(true);
  }
  const CLOCK = '<div class="clock"><i></i></div>';

  // ---------- what just happened: the duel's coin flips, face-down pick and attack box ----------
  function news() {
    const T = S.T, f = T.fx;
    const brief = f && f.id !== app.fx && f.seat !== ME && (f.kind === 'coins' || f.loot || f.kind === 'attack') && !(f.lines || []).some(l => /is knocked out!/.test(l));
    if (brief) { app.fx = f.id; // an opponent's turn goes by in a short strip over the log; a knockout still gets the full box
      const hit = {}; for (const h of f.hits || []) if (h.seat !== f.seat) hit[h.seat] = (hit[h.seat] || 0) + h.amt;
      const o = Object.keys(hit).filter(i => +i !== ME).map(i => hit[i]), span = a => Math.min(...a) === Math.max(...a) ? a[0] : Math.min(...a) + '-' + Math.max(...a), out = [];
      if (hit[ME]) out.push(`<b>You take ${hit[ME]}</b>`); if (o.length) out.push(`${hit[ME] ? (o.length > 1 ? 'the others' : 'the other') : inHand() ? 'the others' : 'everyone'} ${o.length > 1 || !hit[ME] ? 'take' : 'takes'} ${span(o)}`);
      const names = seat(ME) && seat(ME).P ? Object.values(seat(ME).P.chars).map(c => E.shortName(Object.assign({}, c, { hid: null }))) : [];
      const mark = (f.lines || []).find(l => names.some(n => l.startsWith(n + ' ')) && !/ takes \d| takes no| is dragged| steps/.test(l)); if (mark) out.push(esc(mark));
      if (f.loot) out.push(`keeps ${esc(E.cardLabel(f.loot.card))}`); if (f.coins && f.coins.length && !(f.kind === 'attack' && out.length > 2)) out.push(esc(f.coins[f.coins.length - 1].note || f.coins.map(c => c.h ? 'heads' : 'tails').join(', ')));
      if (!out.length && f.lines && f.lines[1]) out.push(esc(f.lines[1]));
      const st = app.strip = { icon: f.icon || COIN, who: seat(f.seat) ? seat(f.seat).name : '', title: f.kind === 'coins' ? f.coins[0].label : f.who ? `${f.who}: ${f.title}` : f.title, sub: out.join(' · '), full: f.kind === 'attack' ? { id: f.id, by: f.seat, icon: f.icon, lines: f.lines, src: f.src, up: 0 } : null };
      if (f.coins && f.coins.length && SFX) SFX.play('coin', { n: f.coins.length }); else if (f.loot && SFX) SFX.play('steal');
      if (f.hits) app.hits = f.hits.map(h => ({ owner: h.seat === ME ? 0 : 1, iid: h.iid, amt: h.amt }));
      setTimeout(() => { if (app.strip === st) { app.strip = null; render(); } }, pace(f.kind === 'attack' ? 2600 : 1900));
    } else if (f && f.id !== app.fx) { app.fx = f.id;
      if (f.coins && f.coins.length) { const sets = []; for (const c of f.coins) { const l = sets[sets.length - 1]; if (l && l.label === c.label && !l.note) { l.flips.push(c.h); l.note = c.note; } else sets.push({ label: c.label, flips: [c.h], note: c.note }); }
        const cn = app.coin = { id: f.id, sets }; if (SFX) SFX.play('coin', { n: f.coins.length }); setTimeout(() => { if (app.coin === cn) { app.coin = null; render(); } }, pace(3600)); }
      if (f.loot) { const pk = app.pick = { id: f.id, by: f.seat, n: f.loot.n, slot: f.loot.slot, card: f.loot.card }; if (SFX) SFX.play('deal'); setTimeout(() => { if (app.pick === pk) { app.pick = null; render(); } }, pace(4200) + (f.coins && f.coins.length ? pace(3600) : 0)); }
      if (f.kind === 'attack') { const b = app.box = { id: f.id, by: f.seat, icon: f.icon, lines: f.lines, src: f.src }; app.hits = f.hits.map(h => ({ owner: h.seat === ME ? 0 : 1, iid: h.iid, amt: h.amt })); b.up = 0; }
      if (f.kind === 'act' && f.seat !== ME) { const l = T.log.slice().reverse().find(x => / plays /.test(x.m)); if (l) toast(`${f.icon} ${l.m}`); }
    }
    bank();
    if (SFX) { const c = T.log.filter(l => app.logN != null && l.n > app.logN && (l.only == null || l.only === ME)).map(l => SFX.cueFor(l.m)).filter(Boolean); app.logN = T.logN; if (c.length) SFX.cues(c); }
  }
  // ---------- coins on the move ----------
  // Bets: everyone's coins meet in the middle of the table, then drop into the pot together. The payout: the pot spills back
  // out and runs to the winner's wallet, counting up as it lands. app.fly is the line of moves still to show; until one has
  // landed, the pot and the wallets show what they held before it.
  const flying = () => app.fly.length > 0;
  function bank() { // new bets and payouts since the last look
    const T = S.T, b = T.lastBet, res = T.phase === 'done' && T.result;
    T.seats.forEach((s, i) => { const k = T.hand + ':' + i; if (s && s.out && !app.outs[k]) { app.outs[k] = 1; app.fly.push({ kind: 'out', seat: i }); } });
    if (b && b.n !== app.betN) { app.betN = b.n;
      if (b.stage > 1 || b.out.length) app.fly.push({ kind: 'reveal', stage: b.stage, out: b.out, order: b.inn.concat(b.out).sort((x, y) => (x - T.dealer + 9) % T.seats.length - (y - T.dealer + 9) % T.seats.length), shown: [], snap: app.snap });
      if (b.inn.length) app.fly.push({ kind: 'bet', from: b.inn.slice(), each: K.COST[b.stage], total: K.COST[b.stage] * b.inn.length, got: 0 }); }
    if (res && app.paidHand !== T.hand) { app.paidHand = T.hand; if (res.win != null) app.fly.push({ kind: 'win', to: res.win, total: res.pot, got: 0 }); else app.over = false; }
  }
  // Online, a player's wallet is their own business: the others show how much they are up or down. In a practice hand everyone has the same practice coins.
  const isNet = i => NET && i !== ME && !N.practice, worth = i => { const s = S.T.seats[i]; return !s ? 0 : isNet(i) ? s.net || 0 : i === ME && NET && S.T.phase === 'wait' ? N.wallet : s.coins; };
  const money = i => { const n = purseNow(i, worth(i)); return isNet(i) ? (n > 0 ? '+' : '') + n : n; };
  const potNow = T => (T.pot || (T.phase === 'done' && T.carry) || 0) + app.fly.reduce((n, f) => n + (f.kind === 'win' ? f.total - f.got : f.kind === 'bet' ? f.got - f.total : 0), 0);
  const purseNow = (i, coins) => coins - app.fly.reduce((n, f) => n + (f.kind === 'win' && f.to === i ? f.total - f.got : 0), 0);
  function counts() { // the numbers, without redrawing the table
    const T = S.T; if (!T) return; const e = $('[data-pot]'); if (e) e.textContent = potNow(T);
    document.querySelectorAll('[data-purse]').forEach(x => { const i = +x.dataset.purse; if (T.seats[i]) x.textContent = money(i); });
  }
  const mid = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  const walletOf = i => document.querySelector(`[data-wallet="${i}"]`) || $('.topbar .who');
  const bump = el => el && el.animate && el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 220 });
  function startFly() {
    const f = app.fly[0]; if (!f || f.on || app.coin || app.pick || app.box || app.strip || !$('[data-pot]')) return;
    f.on = true; const done = () => { f.got = f.total; app.fly.shift(); app.flyEnd = Date.now(); render(); };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !document.body.animate) return done();
    const q = S.fast ? 0.55 : 1;
    if (f.kind === 'reveal') { // everyone's choice turns over, one seat at a time round the table
      const beat = (f.stage < 3 ? 260 : 620) * q; window.scrollTo({ top: 0 });
      f.order.forEach((i, k) => setTimeout(() => { f.shown.push(i); SFX.play(f.out.includes(i) ? 'fold' : 'chip'); render(); }, beat * (k + 1)));
      return void setTimeout(done, beat * f.order.length + (f.stage < 3 ? 550 : 950) * q);
    }
    if (f.kind === 'out') { // someone has lost both Players
      window.scrollTo({ top: 0 }); render(); SFX.play('boom');
      const st = document.querySelector(`[data-seat="${f.seat}"] .stamp`), bd = $('.board');
      if (st) st.animate([{ transform: 'scale(5) rotate(-24deg)', opacity: 0 }, { transform: 'scale(1.7) rotate(-9deg)', opacity: 1, offset: .22 }, { transform: 'scale(1.9) rotate(-9deg)', opacity: 1, offset: .3 }, { transform: 'scale(1.7) rotate(-9deg)', opacity: 1, offset: .85 }, { transform: 'none', opacity: 1 }], { duration: 1500 * q, easing: 'ease-in' });
      if (bd) bd.animate([0, -9, 8, -6, 5, -2, 0].map((x, n) => ({ transform: `translate(${x}px, ${n % 2 ? 4 : -3}px)` })).concat([{ transform: 'none' }]), { duration: 480, delay: 300 * q });
      return void setTimeout(done, 1550 * q);
    }
    window.scrollTo({ top: 0 });
    const pot = mid($('[data-pot]')), win = f.kind === 'win', me = innerWidth, hub = { x: me / 2, y: Math.min(innerHeight * 0.42, 330) };
    const n = win ? Math.min(f.total, 30) : f.total, box = document.createElement('div'); box.className = 'coinfly'; document.body.appendChild(box);
    const gather = 520 * q, hold = win ? 320 * q : 240 * q, run = win ? 520 * q : 420 * q, gap = (win ? Math.min(60, 900 / n) : Math.min(45, 500 / n)) * q, dest = win ? walletOf(f.to) : $('[data-pot]');
    const end = mid(dest); let landed = 0;
    if (win) SFX.play('heap'); // the pot tips over
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div'); c.className = 'flycoin'; c.textContent = COIN; box.appendChild(c);
      const from = win ? pot : mid(walletOf(f.from[Math.floor(i / f.each)]));
      const a = i * 2.4, rad = 7 + 6.5 * Math.sqrt(i), x = hub.x + Math.cos(a) * rad * 1.25, y = hub.y + Math.sin(a) * rad * 0.8; // a loose heap
      const t0 = win ? i * 14 * q : (i % f.each) * 90 * q, go = gather + n * (win ? 14 : 0) * q + hold + i * gap + (win ? 0 : (f.each - 1) * 90 * q), all = go + run;
      const at = p => `translate(${p.x - 15}px, ${p.y - 15}px)`;
      c.animate([
        { transform: at(from) + ' scale(.5)', opacity: 0, offset: 0 }, { transform: at(from) + ' scale(.8)', opacity: 1, offset: Math.min(.98, (t0 + 1) / all), easing: 'cubic-bezier(.2,.7,.3,1)' },
        { transform: `${at({ x, y })} scale(1.15) rotate(${(i % 2 ? -1 : 1) * 200}deg)`, opacity: 1, offset: Math.min(.985, (t0 + gather) / all) }, { transform: `${at({ x, y })} scale(1.15) rotate(${(i % 2 ? -1 : 1) * 200}deg)`, opacity: 1, offset: go / all, easing: 'cubic-bezier(.6,0,.8,.4)' },
        { transform: at(end) + ' scale(.7) rotate(0deg)', opacity: 1, offset: 1 }], { duration: all, fill: 'both' });
      if (!win || i % 2 === 0) SFX.play('chip', { delay: (t0 + gather) / 1000 });
      setTimeout(() => { c.remove(); landed++; f.got = Math.round(f.total * landed / n); SFX.play('chip', { pitch: 0.85 + 0.45 * landed / n }); counts(); bump(dest); if (landed === n) { SFX.play('heap'); setTimeout(() => { box.remove(); done(); }, 260 * q); } }, all);
    }
  }
  function overlayClick(k) {
    held = false;
    if (k === 'full') { app.box = app.strip && app.strip.full; app.strip = null; } else if (k === 'coin') app.coin = null; else if (k === 'pick') app.pick = null; else if (k === 'dismiss') app.box = null;
    else if (k === 'draw') { app.seenLog = S.T.logN; return act({ type: 'draw' }); } else if (k === 'pay') return act({ type: 'bet', stay: true }); else if (k === 'fold') return act({ type: 'bet', stay: false });
    render();
  }
  function renderOverlay(v) {
    let key = '', html = '', cls = 'overlay'; const T = app.T, b = T && T.bet, asked = b && inHand() && b.need.includes(ME) && !b.done.includes(ME);
    if (v && app.coin) { key = 'coin' + app.coin.id; cls += ' light';
      html = `<div class="coinbox" data-ov="coin">${app.coin.sets.map(s => { const h = s.flips.filter(Boolean).length; return `<div class="coinset"><div class="evwho">Coin flip · ${esc(s.label)}</div>
        <div class="coins${s.flips.length > 3 ? ' many' : ''}">${s.flips.map(f => `<div class="coin ${f ? 'h' : 't'}"><div class="cf ch">H</div><div class="cf ct">T</div></div>`).join('')}</div>
        <div class="coinres">${esc(s.note || (s.flips.length === 1 ? (h ? 'Heads' : 'Tails') : `${h} heads, ${s.flips.length - h} tails`))}</div></div>`; }).join('')}</div>`;
    } else if (v && app.pick) { const pk = app.pick; key = 'pick' + pk.id; cls += ' light';
      html = `<div class="coinbox pickbox" data-ov="pick"><div class="evwho">${pk.by === ME ? 'You take a card' : `${esc(seat(pk.by) ? seat(pk.by).name : '')} takes a card`}</div>
        <div class="fan">${Array.from({ length: pk.n }, (_, i) => `<div class="fcard ${i === pk.slot ? 'picked' : ''}" style="--i:${i};--mid:${(pk.n - 1) / 2}"><div class="ff fback"></div>${i === pk.slot ? `<div class="ff ffront">${cardFace(pk.card)}</div>` : ''}</div>`).join('')}</div>
        <div class="coinres">${esc(E.cardLabel(pk.card))}</div></div>`;
    } else if (v && app.box) { const ev = app.box; key = 'box' + ev.id; cls += ' light';
      if (!ev.up) { ev.up = 1; setTimeout(() => { if (app.box === ev) { app.box = null; render(); } }, pace(ev.by === ME ? 4500 : 7000)); }
      html = `<div class="evbox" data-ov="dismiss"><div class="evwho">${esc(seat(ev.by) ? seat(ev.by).name : '')} attacks</div><div class="evicon">${ev.icon || '⚔️'}</div><div class="evtitle">${esc(ev.lines[0] || '')}</div>
        ${ev.lines.slice(1).map(l => `<div class="evline">${esc(l)}</div>`).join('')}<button class="btn" data-ov="dismiss">OK</button></div>`;
    } else if (v && flying()) { key = '';
    } else if (asked && b.stage < 3) { const one = b.stage === 1, P = v.players[0]; key = `bet${T.hand}:${b.stage}`; cls += ' light';
      html = `<div class="turnbox"><div class="evwho">Hand ${T.hand}${T.pot ? ` · ${T.pot} in the pot` : ''}</div><div class="big">${one ? 'See your Players?' : 'See your hand?'}</div>
        ${one ? '<div class="evline">You are dealt 2 Players. Pay 1 coin to look at them.</div>' : `<div class="two">${Object.keys(P.chars).map(i => pcard(v, 0, i, 'big')).join('')}</div><div class="evline">Pay 1 more coin for 4 playing cards and 2 Activity cards.</div>`}
        <button class="btn bigbtn" data-ov="pay">Pay 1 ${COIN}</button><button class="btn ghost" data-ov="fold">${one ? 'Sit this hand out' : 'Fold'}</button>${CLOCK}</div>`;
    } else if (v && inHand() && needsDraw(v)) {
      const P = v.players[0], full = P.hand.length >= E.HAND_LIMIT, empty = !v.deckCount && !v.discard.length;
      const recap = T.log.filter(l => l.n > (app.seenLog || 0) && !l.m.startsWith(S.name + ' ') && !l.m.startsWith('===') && / uses .*!$| plays |knocked out|folds?\.$|out of the hand|retreats/.test(l.m)).slice(-8), notes = v.t.notes || [];
      key = 'turn' + T.hand + ':' + v.turnNo;
      html = `<div class="turnbox"><div class="big">It's your turn!</div>
        ${recap.length ? `<div class="recap"><div class="evwho">Since your last turn</div>${recap.map(l => `<div class="evline">${esc(l.m)}</div>`).join('')}</div>` : ''}
        ${notes.length ? `<div class="evwho" style="margin-top:10px">Start of your turn</div>${notes.map(l => `<div class="evline">${esc(l)}</div>`).join('')}` : ''}
        ${v.turnNo === 1 ? `<div class="evline">You go first, so you can't attack this turn. Attach a card, then end your turn.</div>` : ''}
        ${full ? `<div class="evline warn">Your hand is full (${E.HAND_LIMIT}/${E.HAND_LIMIT}), so you don't draw this turn. Play some cards!</div>` : empty ? '<div class="evline">There are no cards left to draw.</div>' : ''}
        <button class="btn bigbtn" data-ov="draw">${full || empty ? 'Start turn' : 'Draw'}</button>${CLOCK}</div>`;
    }
    const o = $('#overlay'); if (key === app.ovKey) return;
    if (key && app.aim) { app.aim = false; document.querySelectorAll('.aim, .aiming').forEach(x => x.classList.remove('aim', 'aiming')); } // a pop-up ends the aiming
    app.ovKey = key; o.className = key ? cls : 'overlay hidden'; o.innerHTML = html; tick();
    if (SFX) { if (key.startsWith('bet')) SFX.play('shuffle'); else if (key.startsWith('turn')) SFX.play('turn'); }
  }

  // ---------- drawing the table ----------
  function foeCard(i, iid, size) { const P = app.all[i], c = P.chars[iid]; return c.cid ? pcard(against(i), 1, iid, size) : `<div class="pc small fdown" data-drop="pc:1:${iid}" aria-label="Face-down Player">${benchChips(c)}</div>`; }
  function foesHtml() {
    const T = app.T, ids = chairs();
    const say = i => { const s = T.seats[i], P = app.all[i]; const rv = app.fly.find(f => f.kind === 'reveal'); if (rv && rv.order.includes(i)) return rv.shown.includes(i) ? '' : 'chosen ✓'; return !s.in ? 'waiting' : T.phase === 'bet' && T.bet.need.includes(i) ? (T.bet.done.includes(i) ? 'chosen ✓' : 'choosing…') : T.phase === 'arena' ? (P.ready ? 'ready ✓' : 'choosing…') : s.folded || s.out ? '' : null; };
    const extra = i => call(i) + bubble(i);
    const stamp = s => s.out ? '<div class="stamp">Out</div>' : s.folded ? '<div class="stamp">Folded</div>' : '';
    if (ids.length === 1) { // one opponent: exactly the duel
      const i = ids[0], s = T.seats[i], P = app.all[i], x = say(i);
      return `<div class="side opp ${s.folded || s.out ? 'gone' : ''} ${app.aim ? 'aim' : ''}" data-seat="${i}"><div class="sidehead slim"><span>${esc(s.name)}: ${x || `hand ${P.handCount} · activities ${P.actsCount}`}</span></div>${P.arena || P.ko.length ? `<div class="arena-row">${P.arena ? foeCard(i, P.arena, 'big') : ''}<div class="bench"><span class="bench-label">${esc(s.name)}'s bench</span>${P.bench.concat(P.ko).map(j => foeCard(i, j, 'small')).join('')}</div></div>` : `<div class="foes" style="--n:1"><div class="foe"><div class="fc two">${s.paid ? Object.keys(P.chars).map(j => foeCard(i, j, 'small')).join('') : ''}</div></div></div>`}${stamp(s)}${extra(i)}</div>`;
    }
    return `<div class="side opp"><div class="foes ${ids.length > 3 ? 'four' : ''}" style="--n:${ids.length || 1}">${ids.map(i => { const s = T.seats[i], P = app.all[i], x = say(i);
      return `<div class="foe ${T.phase === 'play' && T.turn === i || (T.phase === 'done' && !flying() && T.result.win === i) ? 'on' : ''} ${s.folded || s.out ? 'gone' : ''} ${app.aim && P.arena ? 'aim' : ''}" data-seat="${i}"><b class="fn">${s.reg ? '🏮 ' : ''}${esc(s.name)}</b><div class="fs"><span>${x == null ? `hand ${P.handCount} · act ${P.actsCount}` : x}</span><span data-wallet="${i}">${COIN}<span data-purse="${i}">${money(i)}</span></span></div><div class="fc ${P.arena ? '' : 'two'}">${!s.paid ? '' : (P.arena ? [P.arena, ...P.bench, ...P.ko] : Object.keys(P.chars)).map(j => foeCard(i, j, 'small')).join('')}</div>${stamp(s)}${extra(i)}</div>`; }).join('')}</div></div>`;
  }
  // the reveal's "In" and "Fold", and what somebody just said, over their seat
  function call(i) { const rv = app.fly.find(f => f.kind === 'reveal'); if (!rv || !rv.shown.includes(i)) return ''; const out = rv.out.includes(i); return `<div class="call ${out ? 'no' : ''} ${rv.shown[rv.shown.length - 1] === i ? 'new' : ''}">${out ? 'Fold' : 'In'}</div>`; }
  function bubble(i) { const b = app.says[i]; return b && b.until > Date.now() ? `<div class="bub ${i === ME ? 'me' : ''}">${esc(b.m)}</div>` : ''; }

  // ---------- table talk ----------
  function heard(quiet) { // new messages since the last look
    const l = (S.T.chat || []).filter(m => m.n > (app.chatN || 0)); app.chatN = S.T.chatN || 0; if (quiet) { app.chatSeen = app.chatN; return; }
    for (const m of l) { const b = app.says[m.seat] = { m: m.m, until: Date.now() + 4500 }; setTimeout(() => { if (app.says[m.seat] === b) { delete app.says[m.seat]; render(); } }, 4600); }
    const box = $('#chatlist'); if (l.length && box) { CK.patch(box, chatHtml()); CK.arrivals('poker', box, '[data-k]', 'data-k'); box.scrollTop = 1e6; app.chatSeen = app.chatN; }
  }
  const CK = window.MOTLEY_CHAT; // chat.js: the same message box and bubbles as the Tavern and a duel's chat
  const chatHtml = () => (S.T.chat || []).map((m, k, a) => `<div class="cmsg ${m.seat === ME ? 'mine' : 'theirs'}${k && a[k - 1].name === m.name ? ' cont' : ''}${a[k + 1] && a[k + 1].name === m.name ? '' : ' tail'}" data-k="${m.n}">${m.seat !== ME && (!k || a[k - 1].name !== m.name) ? `<span class="cwho">${esc(m.name)}</span>` : ''}<div class="cb">${esc(m.m)}</div></div>`).join('') || '<p class="muted cempty">No messages yet. Say something to the table.</p>';
  const QUICK = ['Well played!', 'Thou art bluffing', 'Have at thee!', 'The pot is mine', 'Make haste, friend', 'Alas!'];
  const REPLY = ['Bold words for one so short of coin.', 'Hush, I am thinking.', 'Say that again when thy Players are standing.', 'Ha! We shall see.', 'More ale, less talk.', 'I fold for no one. Mostly.', 'My hand is excellent. Or terrible.', 'A fair point, well made.'];
  function unsaid(text) { const i = $('#say'); if (i && !i.value) { i.value = text; CK.sync(i); } } // it didn't go out: the words go back in the box
  function talk(text) {
    const e = go(ME, { type: 'say', text }); if (e) { unsaid(text); return toast(e); }
    if (NET) return;
    const T = S.T, b = [1, 2, 3].filter(j => T.seats[j] && !T.seats[j].leaving); // the computer players answer now and then, so the talk can be tried out
    if (b.length && Math.random() < 0.6) { const j = b[Math.floor(Math.random() * b.length)], nm = T.seats[j].name; setTimeout(() => { if (S.T && S.T.seats[j] && S.T.seats[j].name === nm) go(j, { type: 'say', text: REPLY[Math.floor(Math.random() * REPLY.length)] }); }, 1300 + Math.random() * 1800); }
  }
  // Two tabs online (Ruston, Dec 29): what is said at this table, and the Tavern's own chat (tavern.js). The last one used opens first; watchers have only the Tavern
  const TAV = NET && window.POKER_TAVERN || null; let chatTab = 'table'; try { if (TAV && sessionStorage.getItem('pkm-poker-talk') === 'tavern') chatTab = 'tavern'; } catch (e) { }
  const tableNew = () => S.T && here() ? Math.max(0, (S.T.chatN || 0) - app.chatSeen) : 0, dot = n => n > 0 ? `<b class="cdot">${n > 9 ? '9+' : n}</b>` : '';
  function talkTabs() {
    const t = tableNew(), n = TAV.unread();
    return (here() ? [['table', 'Table', t]] : []).concat([['tavern', 'Tavern', n]]).map(([k, l, x]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${chatTab === k}" class="${chatTab === k ? 'on' : ''}">${l}${chatTab === k ? '' : dot(x)}</button>`).join('');
  }
  function turnNote() { const T = S.T; return T && myWait(T) ? `<b>${T.phase === 'bet' ? 'Your bet' : T.phase === 'arena' ? 'Pick your Player' : 'Your turn'}</b> ${isFinite(left) ? Math.max(0, Math.ceil(left)) + 's' : ''}` : ''; }
  function showChat() {
    if (TAV && !here()) chatTab = 'tavern';
    if (TAV) CK.setDraft('tav', { re: null }); // an answer begun in the Tavern: the words stay, but nothing can be answered from here
    const tav = TAV && chatTab === 'tavern', shut = () => { closeSheet(); render(); };
    if (TAV) TAV.open = !!tav; if (tav) TAV.read(); else app.chatSeen = S.T.chatN || 0;
    openSheet(`<div class="cpanel"><div class="cphead">${TAV ? `<div class="ptabs" role="tablist">${talkTabs()}</div>` : '<h3>Table talk</h3>'}<span class="pturn">${NET ? turnNote() : ''}</span><button class="cpx" aria-label="Close the chat" ${son(shut)}>✕</button></div>
      ${tav ? `<div class="tavern poktav"><div id="tavlist" class="chatlist">${TAV.html()}</div></div>` : `<div id="chatlist" class="chatlist">${chatHtml()}</div><div class="quick">${QUICK.map(q => `<button class="btn alt" ${son(() => talk(q))}>${esc(q)}</button>`).join('')}</div>`}
      <div class="chatin">${tav && TAV.banned ? '<p class="muted">You can read along, but not speak in the Tavern.</p>' : CK.box({ id: 'say', ph: tav ? 'Say something to the Tavern' : TAV ? 'Say something to the table' : 'Say something', max: tav ? 200 : 100, send: son(() => CK.send($('#say'))) })}</div></div>`, render);
    const p = $('#sheet .cpanel'); if (TAV) p.querySelector('.ptabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (!b || b.dataset.tab === chatTab) return; chatTab = b.dataset.tab; try { sessionStorage.setItem('pkm-poker-talk', chatTab); } catch (x) { } showChat(); };
    CK.fit(); const box = p.querySelector('.chatlist'); if (tav) { CK.gifs(box); box.addEventListener('load', e => { if (e.target.classList && e.target.classList.contains('cgif')) CK.gifLoaded(e.target, box); }, true); box.onclick = e => { const r = e.target.closest('[data-retry]'), x = e.target.closest('[data-toss]'); if (r) TAV.retry(r.dataset.retry); else if (x) TAV.toss(x.dataset.toss); }; }
    box.scrollTop = 1e6; CK.pin(box); CK.arrivals(tav ? 'poktav' : 'poker', box, '[data-k]', 'data-k');
    if ($('#say')) CK.wire($('#say'), { key: tav ? 'tav' : 'poker', send: tav ? t => { TAV.say(t); box.scrollTop = 1e6; } : talk }); // the draft is the Tavern's own: what you began to write there is still in the box
  }
  function talkPaint() { // the tabs, the clock and the Tavern's list, while the panel is open
    const p = $('#sheet:not(.hidden) .cpanel'); if (TAV && !p) TAV.open = false; if (!p || !NET) return;
    const put = (el, h) => { if (el && el._h !== h) { el._h = h; el.innerHTML = h; } }; put(p.querySelector('.pturn'), turnNote()); if (TAV) put(p.querySelector('.ptabs'), talkTabs());
  }
  if (TAV) {
    TAV.onChange = () => {
      const box = $('#sheet:not(.hidden) #tavlist'); if (box) { const end = box.scrollHeight - box.scrollTop - box.clientHeight < 60; CK.patch(box, TAV.html()); CK.gifs(box); CK.arrivals('poktav', box, '[data-k]', 'data-k'); if (end) box.scrollTop = box.scrollHeight; if (TAV.banned && $('#say')) return showChat(); }
      talkPaint(); const m = $('.midbtns'); if (m && !held) { const b = m.querySelector('.saybtn'), n = talkN(); if (b) { b.classList.toggle('unread', n > 0); b.classList.toggle('tavnew', !n && TAV.unread() > 0); const d = b.querySelector('.cdot'); if (d) d.remove(); if (n) b.insertAdjacentHTML('beforeend', dot(n)); } }
    };
    TAV.onCall = (r, me) => { if ($('#sheet:not(.hidden) #tavlist')) return SFX.play('say'); if (me) { SFX.play('say'); toast(`💬 ${r.name || 'Someone'} mentioned thee in the Tavern.`); } }; // ordinary Tavern talk makes no noise at the table
  }
  const talkN = () => tableNew() + (TAV ? TAV.calls() : 0); // the number on the button: said at the table, or to you by name. Other Tavern talk is only a small mark

  // ---------- tomatoes: tap the tomato, then whoever deserves it ----------
  function tomCard(side) { if (side === 'mine') return $('.side.mine .pc.big'); const s = document.querySelector(`[data-seat="${side}"]`); return s && (s.querySelector('.pc:not(.fdown):not(.ko)') || s.querySelector('.pc')); }
  const targetsUp = () => app.live.filter(i => app.all[i].arena && app.T.phase !== 'arena');
  function pelt(i) {
    const now = Date.now(); if (now - tom.last < 350) return; tom.last = now;
    const b = $('.tombtn'), r = b && b.getBoundingClientRect(); tomFly(String(i), r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null);
    const nm = S.T.seats[i] && S.T.seats[i].name; if (NET) NET.tom(i);
    if (nm && (!NET || S.T.seats[i].reg) && !tom.back && Math.random() < 0.45) { tom.back = true; setTimeout(() => { tom.back = false; const el = document.querySelector(`[data-seat="${i}"]`); if (!el || !tomCard('mine') || !S.T || !S.T.seats[i]) return; const q = mid(el); toast(`🍅 ${nm} hurled a tomato at thee!`); tomFly('mine', q); }, 900 + Math.random() * 1500); }
  }
  function pelted(f, t) { // online: somebody threw one
    const now = Date.now(), el = document.querySelector(`[data-seat="${f}"]`); if (!S.T || !el || !seat(f) || now - (tom['f' + f] || 0) < 300) return; tom['f' + f] = now;
    if (t === ME) { if (!tomCard('mine')) return; toast(`🍅 ${seat(f).name} hurled a tomato at thee!`); tomFly('mine', mid(el)); } else if (tomCard(String(t))) tomFly(String(t), mid(el));
  }
  function tomTap() { const up = targetsUp(); if (!up.length) return; if (up.length === 1) return pelt(up[0]); app.aim = !app.aim; render(); }
  document.addEventListener('click', e => { // while aiming, a tap on a seat throws instead of opening the card
    if (!app.aim || !e.target.closest) return; const s = e.target.closest('[data-seat]'), i = s && +s.dataset.seat;
    if (s && i !== ME && targetsUp().includes(i)) { e.stopImmediatePropagation(); e.preventDefault(); pelt(i); } else if (!e.target.closest('.tombtn')) { app.aim = false; render(); }
  }, true);
  function midBtns() {
    const T = S.T; if (!here() && !TAV) return ''; const n = talkN(), up = here() ? targetsUp().length : 0;
    return `<div class="midbtns"><button class="saybtn ${n > 0 ? 'unread' : TAV && TAV.unread() ? 'tavnew' : ''}" aria-label="${TAV ? 'Table and Tavern talk' : 'Table talk'}" ${on(showChat)}>${E.SAY}${dot(n)}</button>${up && T.phase === 'play' ? `<button class="tombtn ${app.aim ? 'aiming' : ''}" aria-label="Throw a tomato" ${on(tomTap)}>🍅</button>` : ''}</div>`;
  }

  // ---------- how the sitting is going ----------
  function tally() {
    if (NET && N.practice && !S.T.seats.some(s => s && s.net)) return '';
    const l = S.T.seats.map((s, i) => s && !s.leaving && { i, name: s.name, net: NET ? purseNow(i, s.net || 0) : purseNow(i, s.coins) - (s.start == null ? s.coins : s.start), wins: s.wins || 0 }).filter(Boolean).sort((a, b) => b.net - a.net || b.wins - a.wins);
    return `<table class="lb tally"><tr><th>Since sitting down</th><th>Pots won</th><th>Coins</th></tr>${l.map(x => `<tr class="${x.i === ME ? 'me' : ''}"><td>${esc(x.name)}</td><td>${x.wins}</td><td class="${x.net > 0 ? 'up' : x.net < 0 ? 'dn' : ''}">${x.net > 0 ? '+' : ''}${x.net}</td></tr>`).join('')}</table>`;
  }
  function showTally() { openSheet(`<h3>Tonight's tally</h3>${tally()}<p>Coins won or lost since each player sat down.${NET ? ' Practice hands are left out.' : ''}</p><button class="btn ghost" ${son(closeSheet)}>Close</button>`); }
  function betPrompt() {
    const b = app.T.bet; if (!b || b.stage < 3 || !inHand() || flying()) return '';
    if (!b.need.includes(ME) || b.done.includes(ME)) return '<div class="prompt"><h4>Waiting for the others to choose…</h4></div>';
    return `<div class="prompt"><h4>${b.stage === 3 ? 'First knockout. Stay in?' : 'Someone is out. Stay in?'}</h4><div>${plural(b.cost, 'coin')} to stay, with ${app.T.pot} in the pot. Everyone chooses at once. If you fold, you lose what you have put in.</div>
      <div class="row"><button class="btn" ${on(() => act({ type: 'bet', stay: true }))}>Pay ${b.cost} ${COIN}</button><button class="btn alt" ${on(() => act({ type: 'bet', stay: false }))}>Fold</button></div></div>`;
  }
  function endBox() {
    const T = app.T; if (T.phase !== 'done' || app.box || app.coin || app.pick || flying()) return ''; const r = T.result, won = r.win === ME, broke = here() && seat(ME).coins < K.BUYIN;
    return `<div class="box winner"><div class="logo">${r.win == null ? 'All folded' : won ? 'Victory!' : seat(ME) && seat(ME).in ? 'Defeat' : 'Hand over'}</div><p>${r.win == null ? (NET ? 'Everyone gets their coins back.' : `${r.pot} coins stay in the pot for the next hand.`) : `${esc(T.seats[r.win] ? T.seats[r.win].name : '')} takes the pot: ${plural(r.pot, 'coin')}.`}</p>${NET && COINLINE() ? `<p class="muted">${COINLINE()}</p>` : ''}${tally()}
      ${NET ? `<p data-count>${countdown()}</p>${N.queue.length ? `<p class="muted">${N.queue.map(esc).join(', ')} sits down next.</p>` : ''}${here() && N.wallet < N.buyin ? `<p class="muted">You need ${N.buyin} coins for a hand that counts. Play ranked games to earn more.</p>` : ''}${seatBtn()}${isFinite(left) ? CLOCK : ''}</div>` : `${broke ? `<p class="muted">You need ${K.BUYIN} coins to be dealt in.</p><button class="btn" ${on(() => { S.T.seats[ME].coins += 20; S.T.seats[ME].start += 20; nextHand(); })}>Take 20 more practice coins</button>` : `<button class="btn" ${on(nextHand)}>Next hand</button>`}
      <button class="btn ghost" ${on(here() ? getUp : sitDown)}>${here() ? 'Get up' : 'Sit down'}</button>${CLOCK}</div>`}`;
  }
  function save() { if (NET) return; try { localStorage.setItem('motley-poker2', JSON.stringify(S)); } catch (e) { } }
  // Other players act while your finger is down. Redrawing then would swallow the tap or the drag, so the redraw waits until you let go.
  let held = false, stale = false;
  document.addEventListener('pointerdown', () => { held = true; }, true);
  for (const e of ['pointerup', 'pointercancel']) document.addEventListener(e, () => setTimeout(() => { held = false; if (stale) render(); }, 30), true);
  function render() {
    if (held && S.T && app.view) { stale = true; return; }
    stale = false;
    if (tipFor && !document.contains(tipFor)) hideTip();
    save(); handlers = []; clearTimeout(app.autoTm);
    if (S.T) heard();
    if (!S.T) { app.view = null; app.T = null; renderOverlay(null); return NET ? void ($('#app').innerHTML = '<div class="lobby"><h1 class="logo">Motley Poker</h1><p class="muted">Finding your table…</p></div>') : room(); }
    const v = makeView(), T = app.T, P = v.players[0], me = seat(ME), mine = inHand(), may = mine && mayActNow(v), t = v.t, first = v.turnNo === 1, playing = v.phase === 'play' && mine;
    const ids = [...P.hand, ...P.acts].map(c => c.id); let newIds = app.prev && app.prev.hand === T.hand ? ids.filter(i => !app.prev.ids.has(i)) : [], dealt = ids.length && (!app.prev || app.prev.hand !== T.hand || !app.prev.ids.size);
    app.prev = { hand: T.hand, ids: new Set(ids) }; if (!dealt) newIds.forEach(i => app.fresh.add(i));
    const hand = handOrder('0:h', P.hand), acts = handOrder('0:a', P.acts), act2 = T.phase === 'play' ? T.seats[T.turn] : null, one = chairs();
    const right = one.length === 1 ? T.seats[one[0]] : act2 && T.turn !== ME ? act2 : null;
    let html = `<div class="topbar"><div data-seat="0" ${on(showTally)} class="who ${playing && T.turn === ME ? 'on' : ''}"><b>${NET && !here() ? 'Watching' : esc(S.name)}</b><small data-wallet="0">${COIN} <span data-purse="0">${me ? money(ME) : S.purse}</span></small>${call(ME)}${bubble(ME)}</div><div class="vs">${N.practice ? 'practice' : 'pot'}<span class="potn" data-pot>${potNow(S.T)}</span></div>
      <div ${on(showTally)} class="who ${act2 && T.turn !== ME ? 'on' : ''}"><b>${right ? esc(right.name) : (NET && (!here() || T.phase === 'wait') ? one.length + (seat(ME) ? 1 : 0) + ' at the table' : plural(one.length, 'foe'))}</b><small ${right && one.length === 1 ? `data-wallet="${one[0]}"` : ''}>${right ? `${COIN} <span ${one.length === 1 ? `data-purse="${one[0]}"` : ''}>${money(T.seats.indexOf(right))}</span>` : T.hand ? `hand ${T.hand}` : 'not started'}</small></div><button class="link menu" aria-label="Menu" ${on(menu)}>☰</button></div>`;
    html += `${endBox()}${waitBox()}<div class="board ${NET && T.phase === 'wait' ? 'bare' : ''}" data-drop="board">${foesHtml()}<div class="mid"><div class="deckpile" id="deckpile" title="Draw pile"><b>${v.deckCount}</b><span>deck</span></div>${app.strip ? `<div class="logstrip strip" data-ov="${app.strip.full ? 'full' : 'x'}"><span class="si">${app.strip.icon}</span><div><small>${esc(app.strip.who)}</small><b>${esc(app.strip.title)}</b><em>${app.strip.sub}</em></div></div>` : app.aim ? '<div class="logstrip strip"><span class="si">🍅</span><div><b>Who gets the tomato?</b><em>Tap a player. Tap the tomato again to stop.</em></div></div>' : `<div class="logstrip" ${on(showLog)}>${T.log.slice(-4).map(l => logLine(l.m)).join('')}</div>`}${midBtns()}</div>`;
    html += betPrompt() + (mine && (v.phase === 'setup' || (v.pending[0] && v.pending[0].player === 0)) ? renderPrompt(v) : '');
    if (NET && ['wait', 'done'].includes(T.phase)) html += '';
    else if (NET && !here()) html += `<div class="prompt"><h4>You're watching.</h4>${seatBtn()}</div>`;
    else if (!here()) html += `<div class="prompt"><h4>You're watching.</h4><div>Sit down and you're dealt into the next hand.</div><button class="btn" style="margin-top:8px" ${on(sitDown)}>Sit down</button></div>`;
    else if (T.phase !== 'done' && !mine && !flying()) html += `<div class="prompt"><h4>${me.out ? 'Both your Players are out.' : me.folded ? 'You folded.' : "You're in from the next hand."}</h4><div class="row">${NET ? '' : `<button class="btn" ${on(skip)}>Skip to the end</button>`}<button class="btn alt" ${on(getUp)}>Get up</button></div></div>`;
    if (P.arena || P.ko.length) html += `<div class="side mine ${T.seats[ME] && T.seats[ME].out ? 'gone' : ''}" ${T.seats[ME] && T.seats[ME].out ? 'data-seat="0"' : ''}>${T.seats[ME] && T.seats[ME].out ? '<div class="stamp">Out</div>' : ''}<div class="arena-row">${P.arena ? pcard(v, 0, P.arena, 'big') : ''}<div class="bench"><span class="bench-label">Your bench</span>${P.bench.map(i => pcard(v, 0, i, 'small')).join('')}${P.ko.map(i => pcard(v, 0, i, 'small')).join('')}${P.bench.some(i => P.chars[i].hid) ? '<span class="benchnote">Face down to everyone else</span>' : ''}</div></div></div>`;
    html += `</div><div class="tray ${NET && (!here() || T.phase === 'wait') ? 'hidden' : ''}">`;
    if (playing && T.turn === ME && t.drawn !== false) html += CLOCK;
    const ready = may && attackReady(v), playLeft = (!t.playUsed || t.extraAttach > 0) && P.hand.length > 0, nudge = may && !ready && !playLeft, yours = playing && T.turn === ME;
    const info = !mine ? '' : v.phase === 'setup' ? (P.ready ? 'Waiting for the others…' : 'Choose your Arena Player above.') : v.phase !== 'play' ? '' : !yours ? `Waiting for ${esc(act2.name)}…` : !may ? '' : nudge ? (first ? "You go first, so there's no attack this turn. " : 'No attack ready. ') + 'End your turn when you are done.'
      : (t.playUsed ? (t.extraAttach ? `Extra card play available (${t.extraAttach})` : 'Card play used') : 'Drag a card onto one of your Players to attach it') + (t.rage ? ` · Rage +${t.rage}` : '') + (first ? ' · No attack on the first turn' : '');
    html += `<div class="actions"><button class="${ready ? 'primary' : ''}" ${may && !first && !t.sleepBlocked ? on(doAttack) : 'disabled'}>Attack${first && yours ? '<small>not on turn 1</small>' : t.sleepBlocked && yours ? `<small>${t.blockWhy || 'asleep'}</small>` : ''}</button>
      <button ${may && P.bench.length && !t.retreated ? on(doRetreat) : 'disabled'}>Retreat</button>${may ? teleporters(v).map(i => `<button ${on(() => doTeleportIn(i))}>Teleport<small>${esc(E.def(P.chars[i]).name)}</small></button>`).join('') : ''}
      <button ${may && E.hasDrawSet(P.hand) && !t.heartDraw ? on(doHeartDraw) : 'disabled'}>Draw</button><button class="${nudge ? 'go' : ''}" ${may ? on(() => confirmEnd()) : 'disabled'}>End turn</button></div><div class="playinfo">${info}</div>`;
    html += `<div class="hand"><div class="hgrp" style="flex:${hgrpFlex(hand)}"><h5>Cards ${hand.length}/${E.HAND_LIMIT}${sortBtn(hand)}</h5><div class="cards">${hand.map(c => cardFace(c, (app.sel.has(c.id) ? 'sel ' : '') + (app.fresh.has(c.id) ? 'fresh' : ''), `data-drag="card:${c.id}" ${on(() => clickCard(c))}`)).join('') || `<span class="muted">${['bet', 'arena'].includes(T.phase) && T.turnNo === 0 ? 'Dealt after the second coin' : 'Empty'}</span>`}</div></div>
      <div class="hgrp" style="flex:${hgrpFlex(acts)}"><h5>Activity ${acts.length}</h5><div class="cards">${acts.map(a => actFace(a, app.fresh.has(a.id) ? 'fresh' : '', `data-drag="act:${a.id}" ${on(() => tapAct(a, acts))}`)).join('') || '<span class="muted">None</span>'}</div></div></div></div>`;
    const y = window.scrollY; $('#app').innerHTML = html; window.scrollTo(0, y); tick();
    renderOverlay(v); if (dealt) flyIn(v, ids, true); else flyIn(v, newIds);
    if (app.hits && (app.box || app.strip) && !app.coin && !app.pick) { playHits(app.hits); app.hits = null; }
    if (drag && drag.active) markTargets();
    if (mine && !flying()) scheduleAutoEnd();
    startFly();
    if (T.phase === 'done' && !flying() && !app.box && app.sang !== T.hand) { app.sang = T.hand; if (me && me.in) SFX.play(T.result.win === ME ? 'win' : 'lose'); }
  }
  function showLog() { openSheet(`<h3>Table log</h3><div class="logfull">${app.T.log.map(l => logLine(l.m)).join('')}</div><button class="btn ghost" ${son(closeSheet)}>Close</button>`); const p = $('#sheet .sheet-panel'); p.scrollTop = p.scrollHeight; }
  function room() {
    $('#app').innerHTML = `<div class="lobby"><h1 class="logo">Motley Poker</h1><p class="tag" style="text-transform:none;letter-spacing:0;font-size:14px">Two Players each. The last one standing takes the pot.</p><div class="suits"><span>♠</span><span class="r">♥</span><span>♣</span><span class="r">♦</span></div>
      <div class="box"><h3>Your name</h3><input id="pname" maxlength="16" value="${esc(S.name)}"><h3 style="margin-top:16px">Opponents</h3><div class="seg">${[1, 2, 3].map(n => `<button class="btn ${S.foes === n ? '' : 'alt'}" ${on(() => { S.foes = n; render(); })}>${n}</button>`).join('')}</div>
      <button class="btn" ${on(openTable)}>Open a table</button><button class="btn ghost" ${on(rules)}>How it works</button></div><p class="muted">A test table against the computer. The coins are practice coins, not your real ones.</p></div>`;
    $('#pname').oninput = e => { S.name = e.target.value.trim() || 'Player'; save(); };
  }
  function rules() { openSheet(`<h3>How it works</h3><ul><li><b>1 coin</b> to see your two Players.</li><li><b>1 more</b> to see your hand: 4 playing cards and 2 Activity cards.</li><li><b>1 more</b> to stay in after the first knockout.</li><li><b>2 more</b> to stay in once somebody has lost both Players.</li><li>Everyone bets at the same time. The last one in takes the pot.</li><li><b>Poker hands hit harder:</b> a pair or a run of 3 attached to your Player adds 20 to its attack (before the split), three of a kind or a suited run 30, four of a kind 40.</li><li><b>Trade in a hand:</b> once a turn, tap Draw to swap a poker hand you are holding for new cards. A pair, straight or flush draws 1, three of a kind or a straight flush draws 2, four of a kind draws 3.</li></ul>
    <ul><li>Attacks hit everyone. The damage is split evenly, rounded up to the next 5.</li><li>Anything else an attack does hits everyone in full.</li><li>Steals pull a card from every opponent, face down. The thief takes one and the rest are discarded.</li><li>You have ${TURN} seconds. Miss a turn and it just ends. Miss a bet and you fold.</li><li>Benched Players stay face down until they enter the Arena.</li></ul><p>Everything else is a normal duel.</p><button class="btn ghost" ${son(closeSheet)}>Close</button>`); }
  function menu() {
    if (NET) return openSheet(`<h3>Table</h3>${S.T ? chairsHtml() : ''}<button class="opt" ${son(here() || N.queued ? getUp : sitDown)}>${here() ? 'Get up from the table' : N.queued ? 'Give up your place in line' : 'Sit down'}</button><button class="opt" ${son(leave)}>${here() ? 'Get up and go back to Games' : 'Back to Games'}</button><button class="opt" ${son(showTally)}>Tonight's tally</button><button class="opt" ${son(rules)}>How it works</button><button class="opt" ${son(() => { SFX.setMuted(!SFX.muted()); menu(); })}>Sound: ${SFX.muted() ? 'off' : 'on'}</button><button class="btn ghost" ${son(closeSheet)}>Close</button>`);
    openSheet(`<h3>Table</h3><button class="opt" ${son(here() ? getUp : sitDown)}>${here() ? 'Get up from the table' : 'Sit down'}</button><button class="opt" ${son(showTally)}>Tonight's tally</button><button class="opt" ${son(rules)}>How it works</button><button class="opt" ${son(() => { S.clock = !S.clock; left = TURN; save(); tick(); menu(); })}>${TURN} second timer: ${S.clock ? 'on' : 'off'}</button><button class="opt" ${son(() => { S.fast = !S.fast; save(); menu(); })}>Computer players: ${S.fast ? 'fast' : 'normal speed'}</button><button class="opt" ${son(() => { SFX.setMuted(!SFX.muted()); menu(); })}>Sound: ${SFX.muted() ? 'off' : 'on'}</button><button class="opt" ${son(() => { if (seat(ME)) S.purse = seat(ME).coins; closeSheet(); S.T = null; app.strip = null; app.aim = false; app.fly = []; app.coin = app.pick = app.box = null; render(); })}>Close this table</button><button class="btn ghost" ${son(closeSheet)}>Back to the table</button>`); }

  const iconSrc = c => ICON_DATA[c] || '../emoji/' + c + '.webp';

  // ---------- icons: the same swap emoji.js does ----------
  const keys = Object.keys(ICON_MAP).sort((a, b) => b.length - a.length), RE = new RegExp(keys.map(k => Array.from(k).map(c => c + '\ufe0f?').join('')).join('|'), 'gu');
  function swap(n) { const t = n.nodeValue; if (!t || !n.parentNode || /^(SCRIPT|STYLE|INPUT|TITLE)$/.test(n.parentNode.nodeName)) return; RE.lastIndex = 0; if (!RE.test(t)) return; RE.lastIndex = 0;
    const f = document.createDocumentFragment(); let at = 0, m; while ((m = RE.exec(t))) { if (m.index > at) f.appendChild(document.createTextNode(t.slice(at, m.index))); const c = ICON_MAP[m[0].replace(/\ufe0f/g, '')], i = document.createElement('img'); i.className = 'emo'; i.alt = m[0]; i.draggable = false; i.src = ICON_DATA[c] || '../emoji/' + c + '.webp'; f.appendChild(i); at = m.index + m[0].length; }
    if (at < t.length) f.appendChild(document.createTextNode(t.slice(at))); n.parentNode.replaceChild(f, n); }
  function walk(r) { if (r.nodeType === 3) return swap(r); if (r.nodeType !== 1) return; const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT), l = []; let n; while ((n = w.nextNode())) l.push(n); l.forEach(swap); }
  new MutationObserver(ms => ms.forEach(m => m.type === 'characterData' ? swap(m.target) : m.addedNodes.forEach(walk))).observe(document.body, { childList: true, subtree: true, characterData: true });

  function boot(d) { let was = d && d.foes ? d : null; if (!was) try { was = JSON.parse(localStorage.getItem('motley-poker2')); } catch (e) { } if (was && was.foes) S = Object.assign(S, was); if (S.T && S.T.v !== 1) S.T = null; if (S.T) { app.fx = S.T.fx ? S.T.fx.id : 0; app.logN = S.T.logN; app.seenLog = S.T.logN; app.betN = S.T.lastBet ? S.T.lastBet.n : 0; app.paidHand = app.sang = S.T.phase === 'done' ? S.T.hand : 0; S.T.seats.forEach((s, i) => { if (s && s.out) app.outs[S.T.hand + ':' + i] = 1; if (s && s.start == null) s.start = s.coins; }); heard(true); } render(); }
  if (NET) { Object.assign(NET, { onView: arrived, onGone: gone, onTom: pelted, onLost: () => toast("Can't reach the server. Trying again…") }); render(); NET.start().then(() => { if (NET.sitError) toast(NET.sitError); }); window.__poker = { get S() { return S; }, get N() { return N; }, app, render, inbox }; return; }
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => S);
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
  window.__poker = { get S() { return S; }, app, render };
})();
