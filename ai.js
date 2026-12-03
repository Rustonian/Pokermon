// Pokermon computer opponent. Looks only at what a player could see: its own hand and the board.
// next(st, p) returns ONE action for player p; the app applies it and asks again.
(function (root) {
  const E = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : root.POKERMON;
  const { BY_ID, cardValue, isHeart, isAscension, energyTotals, canPay, healAmount, HAND_LIMIT } = E;
  const CLASSES = E.DATA.CLASSES;
  const def = c => BY_ID[c.cid];
  const hpLeft = c => def(c).hp - c.dmg;
  const alive = P => [P.arena, ...P.bench].filter(Boolean).map(i => P.chars[i]);
  const fits = (card, c) => def(c).cls === 'royal' || card.s === 'J' || card.s === CLASSES[def(c).cls].suit;
  const maxBy = (arr, f) => arr.reduce((b, x) => (b === null || f(x) > f(b)) ? x : b, null);

  function estimate(st, atk, me, target, inArena, boost) {
    const sure = st.players[me.owner].loaded > 0; // Loaded Coin: every flip is heads
    let d = atk.effect === 'triplesnap' ? (sure ? 90 : 45) : atk.effect === 'fate' ? (sure ? 80 : 40) : atk.dmg + (atk.flipBonus ? (sure ? atk.flipBonus : atk.flipBonus / 2) : 0);
    if (boost) d += atk.boost;
    if (atk.perFoeEnergy) d += atk.perFoeEnergy * target.energy.length;
    if (d <= 0) return 0;
    d += st.t.rage || 0;
    if (atk.perHeart) d += atk.perHeart * me.energy.filter(isHeart).length;
    if (inArena && CLASSES[def(me).cls].beats === def(target).cls) d += E.CLASS_BONUS;
    if (me.status.curse) d -= 20;
    if (target.status.mirror && inArena) return 0;
    if (target.status.shell) d -= target.status.shell;
    if (E.abil(target, 'jack_c')) d -= 10;
    return Math.max(0, d);
  }

  function bestAttack(st, p) {
    const P = st.players[p], O = st.players[1 - p];
    const me = P.arena && P.chars[P.arena], foe = O.arena && O.chars[O.arena];
    if (!me || !foe || st.turnNo === 1 || st.t.sleepBlocked) return null;
    let best = null;
    const consider = (action, atk) => {
      const targets = atk.target === 'any' ? alive(O) : [foe];
      for (const t of targets) for (const boost of (atk.boostDiscard && t.dmg > 0 && me.energy.length >= atk.boostDiscard ? [false, true] : [false])) {
        const d = estimate(st, atk, me, t, t === foe, boost);
        let score = d + (d >= hpLeft(t) ? 100 : 0);
        if (boost) score -= 8 * atk.boostDiscard; // the extra damage costs a card
        if (atk.discard) score -= 4 * atk.discard;
        if (['infect', 'poison', 'burn', 'sleep', 'curse', 'noretreat', 'decree', 'nightraid', 'plunder', 'usurp', 'shellup', 'benchsplash', 'twinbite'].includes(atk.effect)) score += 12;
        let possessIdx = null;
        if (atk.effect === 'possess') { // switch off the most dangerous attack the target can pay for
          if (foe.wasPossessed) continue;
          const threat = x => x.effect === 'triplesnap' ? 45 : x.effect === 'fate' ? 40 : x.dmg + (x.flipBonus || 0) / 2 + (x.effect ? 5 : 0);
          const fa = def(foe).attacks, ready = fa.map((x, i) => i).filter(i => canPay(foe, fa[i]));
          possessIdx = maxBy(ready.length ? ready : fa.map((x, i) => i), i => threat(fa[i]));
          score += ready.length ? 12 + threat(fa[possessIdx]) / 2 : 6; // a ready big attack is worth more than a small hit
        }
        if (['mend', 'feast', 'rally'].includes(atk.effect) && alive(P).some(c => c.dmg >= 20)) score += 25;
        const self = atk.selfDmg ? atk.selfDmg : atk.effect === 'self20' ? 20 : atk.effect === 'self30' ? 30 : atk.selfPerHeart ? atk.selfPerHeart * me.energy.filter(isHeart).length : 0;
        if (self) score -= self >= hpLeft(me) ? 200 : self / 2;
        if (atk.ownBench) for (const i of P.bench) score -= atk.ownBench >= hpLeft(P.chars[i]) ? 60 : atk.ownBench / 2;
        const a = Object.assign({}, action);
        if (boost) a.boost = true;
        if (possessIdx !== null) a.possessIdx = possessIdx;
        if (atk.target === 'any') a.target = t.iid;
        if (atk.effect === 'twinbite' && O.bench.length) a.target2 = maxBy(O.bench, i => -hpLeft(O.chars[i]));
        if (!best || score > best.score) best = { action: a, score, dmg: d, ko: d >= hpLeft(t) };
      }
    };
    def(me).attacks.forEach((atk, idx) => {
      if (!canPay(me, atk) || E.attackOff(me, idx)) return;
      if (atk.effect === 'mimic') def(foe).attacks.forEach((c, mi) => { if (c.effect !== 'mimic') consider({ type: 'attack', idx, mimicIdx: mi }, c); });
      else consider({ type: 'attack', idx }, atk);
    });
    return best;
  }

  // the cheapest attack this Player can't pay for yet
  function wanted(c) { return def(c).attacks.filter(a => !canPay(c, a)).sort((x, y) => x.total - y.total)[0] || null; }

  function cardPlay(st, p) {
    const P = st.players[p], T = st.t, me = P.arena && P.chars[P.arena];
    if (!P.hand.length || !me) return null;
    // heal a badly hurt Arena Player if a heart fits
    if (!T.playUsed && me.dmg >= 50) {
      const h = P.hand.filter(isHeart).sort((a, b) => cardValue(a) - cardValue(b)).find(c => healAmount(c) <= me.dmg + 10);
      if (h) return { type: 'heal', cardId: h.id, iid: me.iid };
    }
    if (T.playUsed && !(T.extraAttach > 0)) return null;
    const mine = alive(P);
    const jack = mine.some(c => def(c).royal === 'J'), queen = mine.some(c => def(c).royal === 'Q');
    let cards = P.hand.filter(c => !((c.r === 'Q' && jack) || (c.r === 'K' && queen))); // keep Ascension cards we can use
    if (!cards.length) cards = P.hand;
    const tgt = wanted(me) ? me : (maxBy(mine.filter(c => c !== me && wanted(c)), c => energyTotals(c).total * 2 + hpLeft(c)) || me);
    const want = wanted(tgt), e = energyTotals(tgt);
    const needCls = want ? want.min - e.cls > 0 : false;
    const card = maxBy(cards, c => cardValue(c) + (needCls && fits(c, tgt) ? 100 : 0) + (fits(c, tgt) ? 5 : 0) - (isHeart(c) ? 3 : 0));
    return { type: 'attach', cardId: card.id, iid: tgt.iid };
  }

  function ascension(st, p, atk) {
    const P = st.players[p];
    for (const card of P.hand.filter(isAscension)) {
      const need = card.r === 'Q' ? 'J' : 'Q', n = card.r === 'Q' ? 1 : 2;
      const t = alive(P).find(c => def(c).royal === need && c.energy.length >= n);
      if (!t) continue;
      if (atk && (atk.ko || t.dmg < 30)) continue; // a good attack beats Ascending
      const cost = [...t.energy].sort((a, b) => cardValue(a) - cardValue(b)).slice(0, n).map(c => c.id);
      return { type: 'ascend', cardId: card.id, iid: t.iid, cardIds: cost };
    }
    return null;
  }

  // Dark Mage's Teleport: a free rescue when the Arena Player is nearly out and no knockout is on offer
  function teleportIn(st, p, atk) {
    const P = st.players[p], me = P.arena && P.chars[P.arena];
    if (!me || st.t.retreated || (atk && atk.ko) || hpLeft(me) > 30) return null;
    const m = P.bench.map(i => P.chars[i]).find(c => def(c).benchTeleport && hpLeft(c) >= 50);
    return m ? { type: 'teleportIn', iid: m.iid } : null;
  }
  // Possessed with its better attack switched off: retreat to shake it off, when someone on the Bench can fight
  function shakeOff(st, p, atk) {
    const P = st.players[p], me = P.arena && P.chars[P.arena];
    if (!me || !me.status.possessed || st.t.retreated || me.status.noRetreat || (atk && atk.ko)) return null;
    const off = def(me).attacks[me.status.possessed - 1], cost = def(me).retreat;
    if (!off || !canPay(me, off) || (atk && atk.dmg >= off.dmg) || me.energy.length < cost) return null;
    const t = maxBy(P.bench.map(i => P.chars[i]).filter(c => def(c).attacks.some(x => x.dmg > 0 && canPay(c, x))), c => energyTotals(c).total * 2 + hpLeft(c));
    if (!t) return null;
    return { type: 'retreat', to: t.iid, cardIds: [...me.energy].sort((a, b) => cardValue(a) - cardValue(b)).slice(0, cost).map(c => c.id) };
  }
  function activity(st, p, atk) {
    const P = st.players[p], O = st.players[1 - p], T = st.t;
    if (P.decree) return null;
    const me = P.arena && P.chars[P.arena], foe = O.arena && O.chars[O.arena];
    const hearts = P.hand.filter(isHeart);
    for (const card of P.acts) {
      const base = { type: 'activity', actId: card.id };
      switch (card.k) {
        case 'potion': { const t = maxBy(alive(P).filter(c => c.dmg >= 40 || c.status.infect), c => c.dmg + (c.status.infect ? 100 : 0)); if (t) return { ...base, iid: t.iid }; break; }
        case 'chest': if (P.hand.length <= HAND_LIMIT - 2 && (st.deck.length || st.discard.length)) return base; break;
        case 'crystal': if (P.hand.length < HAND_LIMIT && (st.deck.length || st.discard.length)) return base; break;
        case 'glove': if (st.turnNo > 1 && O.hand.length + O.acts.length > 0) return base; break;
        case 'surge': if (T.playUsed && !T.extraAttach && P.hand.length >= 2 && alive(P).some(wanted)) return base; break;
        case 'dispel': if (foe && foe.energy.length) return { ...base, iid: foe.iid, cardId: maxBy(foe.energy, cardValue).id }; break;
        case 'rage': if (atk && atk.dmg > 0 && !atk.ko) return base; break;
        case 'teleport': {
          if (!me || hpLeft(me) > 30) break;
          const t = maxBy(P.bench.map(i => P.chars[i]).filter(c => hpLeft(c) >= 60), c => energyTotals(c).total * 2 + hpLeft(c));
          if (t) return { ...base, to: t.iid }; break;
        }
        case 'banish': {
          if (!me || !foe || !atk || atk.ko) break;
          const raw = Math.max(0, ...def(me).attacks.filter(a => canPay(me, a)).map(a => a.dmg));
          const t = O.bench.map(i => O.chars[i]).find(c => hpLeft(c) <= raw);
          if (t) return { ...base, iid: t.iid }; break;
        }
        case 'mirror': if (me && hpLeft(me) <= 50 && P.hand.length >= 2) return { ...base, cardId: maxBy(P.hand, c => -cardValue(c)).id }; break;
        case 'map': if ((P.hand.length < HAND_LIMIT && (st.deck.length || st.discard.length)) || st.actDeck.length || st.actDiscard.length) return base; break;
        case 'grave': {
          if (P.hand.length >= HAND_LIMIT || !me) break;
          const c = maxBy(st.discard, x => cardValue(x) + (fits(x, me) ? 5 : 0));
          if (c && cardValue(c) >= 9) return { ...base, cardId: c.id }; break;
        }
        case 'trap': if (me && foe && !me.status.trap && def(foe).attacks.some(x => x.dmg > 0 && canPay(foe, x))) return base; break;
        case 'loaded': {
          if (P.loaded || !me) break;
          const flips = st.turnNo > 1 && !T.sleepBlocked && def(me).attacks.some(x => (x.effect === 'triplesnap' || x.effect === 'fate' || x.flipBonus) && canPay(me, x));
          const dodge = (E.abil(me, 'ghost') || E.abil(me, 'zombie_cat_herd')) && hpLeft(me) <= 60;
          if (flips || dodge) return base; break;
        }
        case 'coronation': {
          // a rescue: crown a badly hurt Player (full heal) when no knockout is on offer
          // (needs a Queen or King in hand: the Player becomes that card)
          if (atk && atk.ko) break;
          const t = maxBy(alive(P).filter(c => def(c).royal !== 'K' && hpLeft(c) <= 40 && c.dmg >= 30), c => -energyTotals(c).total);
          if (!t) break;
          const rc = P.hand.filter(c => isAscension(c) && P.hand.length >= 3 && !(c.r === 'Q' && def(t).royal === 'Q'))
            .sort((a, b) => cardValue(b) - cardValue(a))[0]; // a King if it can be paid for
          if (!rc) break;
          const n = 2;
          const pay = P.hand.filter(c => c !== rc).sort((a, b) => cardValue(a) - cardValue(b)).slice(0, n);
          return { ...base, iid: t.iid, royalCard: rc.id, cardIds: pay.map(c => c.id) };
        }
        case 'phoenix': if (P.ko.length && hearts.length >= 2) return { ...base, iid: maxBy(P.ko, i => def(P.chars[i]).hp), cardIds: hearts.sort((a, b) => cardValue(a) - cardValue(b)).slice(0, 2).map(c => c.id) }; break;
      }
    }
    return null;
  }

  function next(st, p) {
    const P = st.players[p];
    if (st.phase === 'draft') {
      // take the sturdiest hitter left, leaning toward suits already in hand, classes not yet on
      // the team, and Players that beat what the opponent has picked so far
      const O = st.players[1 - p], mine = Object.values(P.chars).map(c => def(c).cls), theirs = Object.values(O.chars).map(c => def(c).cls);
      const score = cid => {
        const d = BY_ID[cid], top = Math.max(0, ...d.attacks.map(a => a.dmg || 0));
        let s = d.hp / 10 + top / 5 + (d.ability ? 2 : 0);
        s += P.hand.reduce((n, card) => n + (d.cls === 'royal' || card.s === 'J' || card.s === CLASSES[d.cls].suit ? cardValue(card) : 0), 0) / (d.cls === 'royal' ? 8 : 4);
        if (!mine.includes(d.cls)) s += 4;
        s += theirs.filter(c => CLASSES[d.cls].beats === c).length * 2 - theirs.filter(c => CLASSES[c].beats === d.cls).length * 2;
        return s;
      };
      return { type: 'draftPick', cid: maxBy(st.draft.pool, score) };
    }
    if (st.phase === 'setup') {
      const score = c => P.hand.reduce((s, card) => s + (fits(card, c) ? cardValue(card) : 0), 0) / (def(c).cls === 'royal' ? 2 : 1) + def(c).hp / 10;
      return { type: 'setupPick', iid: maxBy(Object.values(P.chars), score).iid };
    }
    const pd = st.pending[0];
    if (pd && pd.player === p) {
      if (pd.type === 'promote') { // its own replacement: the strongest. Foresight (pd.of): the other side's weakest
        const W = st.players[pd.of != null ? pd.of : p], sgn = W === P ? 1 : -1;
        return { type: 'promote', iid: maxBy(W.bench, i => sgn * (energyTotals(W.chars[i]).total * 2 + hpLeft(W.chars[i]))) };
      }
      if (pd.type === 'map') {
        const me = P.arena && P.chars[P.arena];
        const c = maxBy(pd.cards, x => cardValue(x) + (me && fits(x, me) ? 5 : 0));
        const order = ['potion', 'phoenix', 'mirror', 'chest', 'rage', 'dispel', 'trap', 'surge'];
        const k = order.find(x => pd.acts.includes(x)) || pd.acts[0];
        return { type: 'mapPick', cardId: c ? c.id : null, actK: k || null };
      }
      if (pd.type === 'crystal') return { type: 'crystalPick', cardId: maxBy(pd.cards, cardValue).id };
      if (pd.type === 'discardDown') return { type: 'discardDown', cardIds: [...P.hand].sort((a, b) => cardValue(a) - cardValue(b)).slice(0, pd.n).map(c => c.id) };
    }
    if (st.t.drawn === false) return { type: 'draw' };
    const play = cardPlay(st, p);
    if (play) return play;
    const atk = bestAttack(st, p);
    return ascension(st, p, atk) || activity(st, p, atk) || teleportIn(st, p, atk) || shakeOff(st, p, atk) || (atk && atk.action) || { type: 'endTurn' };
  }

  const api = { next };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.POKERMON_AI = api;
})(typeof window !== 'undefined' ? window : globalThis);
