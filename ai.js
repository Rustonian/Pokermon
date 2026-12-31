// Motley52 computer opponent. Looks only at what a player could see: its own hand and the board.
// next(st, p) returns ONE action for player p; the app applies it and asks again.
(function (root) {
  const E = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : root.POKERMON;
  const { BY_ID, cardValue, isHeart, energyTotals, canPay, healAmount, HAND_LIMIT } = E;
  const CLASSES = E.DATA.CLASSES;
  const def = E.def; // the game's own names (a Christmas game's attacks go by their Christmas names)
  const hpLeft = c => def(c).hp - c.dmg;
  const alive = P => [P.arena, ...P.bench].filter(Boolean).map(i => P.chars[i]);
  const fits = (card, c) => def(c).cls === 'royal' || E.inSuit(c, card);
  const maxBy = (arr, f) => arr.reduce((b, x) => (b === null || f(x) > f(b)) ? x : b, null);

  function estimate(st, atk, me, target, inArena, boost) {
    const sure = st.players[me.owner].loaded > 0; // our Loaded Coin: every flip goes our way
    const doomed = !sure && st.players[1 - me.owner].loaded > 0; // theirs: every flip of ours lands tails
    const odds = sure ? 1 : doomed ? 0 : 0.5;
    if (atk.effect === 'extinction') return target.status.mirror ? 0 : hpLeft(target) * (E.abil(target, 'ghost') || E.abil(target, 'street_rat') ? 0.5 : 1);
    if (E.uncharged(me, atk)) return 0; // a charge-up attack does nothing on the turn it charges
    let d = atk.effect === 'triplesnap' ? (atk.plus || 0) + (E.snapMax(atk) - (atk.plus || 0)) * odds : atk.effect === 'fate' ? 80 * odds : atk.dmg + (atk.flipBonus ? atk.flipBonus * odds : 0);
    d += E.pairBonus(me, atk); // Righteous Hand
    if (boost) d += atk.perDiscard ? atk.perDiscard * boost : atk.boost;
    if (atk.perOwnEnergy) d += Math.min(atk.perOwnEnergy * me.energy.length, Math.max(0, (atk.maxDmg || Infinity) - d));
    if (atk.perFoeEnergy) d += atk.perFoeEnergy * target.energy.length;
    if (E.sureCoins(me, atk)) d = E.snapMax(atk);
    const own = st.players[me.owner];
    for (const x of E.handBonus(own, me, atk, target, null)) d += x.n;
    if (atk.perFoeFace) d += atk.perFoeFace * Math.round(st.players[target.owner].hand.length * 0.23); // the odds, not a look at the hand
    if (d > 0) for (const x of E.doubles(me, atk)) d *= 2;
    if (d <= 0) return 0;
    if (E.abil(target, 'grendel') && !me.faced && !sure) d *= doomed ? 0 : 0.5; // Dread: the first attack on him is a coin flip
    d += st.t.rage || 0;
    if (def(me).lastNerve && hpLeft(me) <= def(me).nerveAt) d += def(me).lastNerve; // Stressed Mom's Last Nerve
    d += E.benchBoost(st.players[me.owner], me); // Rudolph's Light the Way
    for (const x of E.powerBonus(own, me, st.t)) d += x.n;
    if (atk.perHeart) d += atk.perHeart * me.energy.filter(isHeart).length;
    if (def(me).feud && target.cid === def(me).feud.vs) d += def(me).feud.n; // Undead Barbarian's Blood Feud
    { const e = E.edgeOver(me, target); if (e) d += e.more; const t = E.edgeOver(target, me); if (t) d -= t.less; } // Quantum Encryption, Under the Hood
    if (E.lastOne(own, me)) d += def(me).lastStand.more; // Last of Their Kind
    if (E.lastOne(st.players[target.owner], target)) d -= def(target).lastStand.armor;
    if (inArena && CLASSES[def(me).cls].beats === def(target).cls) d += E.CLASS_BONUS;
    if (me.status.curse) d -= 20;
    if (target.status.mirror && inArena) return 0;
    if (target.status.shell) d -= target.status.shell;
    if (def(target).armor) d -= def(target).armor; // Volcano's Rock Solid
    if (!inArena) d -= E.benchSum(st.players[target.owner], 'benchArmor'); // Hunchback's Sanctuary
    const bd = E.bonded(st.players[target.owner], target); if (bd) d -= bd.armor; // Command Ship, Destiny
    return Math.max(0, E.share(st, d)); // split between the opponents at a poker table
  }

  function bestAttack(st, p) {
    const P = st.players[p], O = st.players[1 - p];
    const me = P.arena && P.chars[P.arena], foe = O.arena && O.chars[O.arena];
    if (!me || !foe || st.turnNo === 1 || st.t.sleepBlocked) return null;
    let best = null;
    const consider = (action, atk) => {
      const targets = E.targets(O, me, atk).map(i => O.chars[i]), open = O.bench.filter(i => !E.hidden(O, O.chars[i]));
      for (const t of targets) for (const boost of (atk.perDiscard ? [...Array(me.energy.length + 1).keys()].slice(E.leastDiscard(me, atk)) : atk.boostDiscard && t.dmg > 0 && me.energy.length >= atk.boostDiscard ? [false, true] : [false])) {
        const d = estimate(st, atk, me, t, t === foe, boost);
        let score = d + (d >= hpLeft(t) ? 100 : 0);
        if (boost) score -= atk.perDiscard ? 22 * boost : 8 * atk.boostDiscard; // the extra damage costs cards (Hammer Punch: only worth it for a knockout)
        if (atk.discard) score -= 4 * atk.discard;
        const IMM = { infect: 'infect', pestilence: 'infect', plague: 'infect', poison: 'poison', burn: 'burn', sleep: 'sleep' };
        if (['infect', 'pestilence', 'poison', 'burn', 'sleep', 'curse', 'noretreat', 'nightraid', 'plunder', 'shellup', 'benchsplash', 'twinbite'].includes(atk.effect) && !(IMM[atk.effect] && E.immune(t, IMM[atk.effect]))) score += 12;
        if (atk.effect === 'overclock') score += 22;
        if (atk.healPick && alive(P).some(c => c.dmg >= 20)) score += 10;
        if (['mark', 'undo', 'racket'].includes(atk.effect)) score += 10;
        if (atk.effect === 'train') score += 14;
        if (atk.effect === 'rewind') score += (E.rewinds(st, p)[0] || { n: 0 }).n / 2;
        if (atk.healAll) score += alive(P).filter(c => c.dmg).length * 6;
        if (atk.recharge || atk.pairDiscard || atk.foeDiscard) score += atk.recharge ? -15 : 4;
        if (E.uncharged(me, atk)) score += hpLeft(me) > 50 ? 48 : 10; // charging is worth a turn while he is healthy enough to live to use it
        if (atk.drain && d > 0) score += Math.min(atk.drain, me.dmg) / 2;
        if (atk.selfHeal) score += Math.min(atk.selfHeal, me.dmg) / 2;
        if (d > 0 && def(t).thorns) score -= def(t).thorns >= hpLeft(me) ? 200 : def(t).thorns / 2;
        if (d >= hpLeft(t) && def(t).lastLaugh) score -= def(t).lastLaugh >= hpLeft(me) ? 150 : def(t).lastLaugh / 2;
        if (atk.effect === 'undertow' && t === foe && d < hpLeft(t) && O.bench.length) score += 10 + 4 * foe.energy.length; // sends a loaded-up attacker to the Bench
        if (atk.effect === 'dazzle') score += def(foe).attacks.some(x => canPay(foe, x) && (x.dmg > 0 || x.effect === 'triplesnap' || x.effect === 'fate')) ? 30 : 5; // a coin flip to cost them their attack
        let possessIdx = null;
        if (atk.effect === 'possess') { // switch off the most dangerous attack the target can pay for
          if (foe.wasPossessed) continue;
          const threat = x => x.effect === 'triplesnap' ? E.snapMax(x) / 2 : x.effect === 'fate' ? 40 : x.dmg + (x.flipBonus || 0) / 2 + (x.effect ? 5 : 0);
          const fa = def(foe).attacks, ready = fa.map((x, i) => i).filter(i => canPay(foe, fa[i]));
          possessIdx = maxBy(ready.length ? ready : fa.map((x, i) => i), i => threat(fa[i]));
          score += ready.length ? 12 + threat(fa[possessIdx]) / 2 : 6; // a ready big attack is worth more than a small hit
        }
        if (['mend', 'feast', 'rally'].includes(atk.effect) && alive(P).some(c => c.dmg >= 20)) score += 25;
        const self = atk.selfDmg ? atk.selfDmg : atk.effect === 'self20' ? 20 : atk.effect === 'self30' ? 30 : atk.selfPerHeart ? atk.selfPerHeart * me.energy.filter(isHeart).length : 0;
        if (self) score -= self >= hpLeft(me) ? 200 : self / 2;
        if (atk.effect === 'stealxmas') { // once per game: worth it once it takes at least two decent cards
          const plan = E.stealPlan(st, p, me), worth = plan.reduce((n, x) => n + cardValue(x.card), 0);
          score += plan.length >= 2 && worth >= 16 ? 20 + worth : -50;
        }
        if (atk.effect === 'plague') score += 20 * O.bench.filter(i => !O.chars[i].status.infect).length + (foe.status.infect ? 0 : 12); // poison that keeps ticking on their Bench
        if (atk.selfKO) score -= (d >= hpLeft(t) && !O.bench.length) ? 0 : alive(P).length === 1 ? 500 : 70; // it costs the attacker; never as the last Player unless it wins
        let hurt = null;
        if (atk.ownBenchPick && P.bench.length) { // Tyranny: the healthiest Bench Player pays
          hurt = maxBy(P.bench, i => hpLeft(P.chars[i]));
          score -= atk.ownBenchPick >= hpLeft(P.chars[hurt]) ? 60 : atk.ownBenchPick / 2;
        }
        if (atk.ownBench) for (const i of P.bench) score -= atk.ownBench >= hpLeft(P.chars[i]) ? 60 : atk.ownBench / 2;
        const a = Object.assign({}, action);
        if (boost) { if (atk.perDiscard) a.extra = boost; else a.boost = true; }
        if (hurt) a.hurt = hurt;
        if (atk.effect === 'overclock') { // the Player whose best ready attack hits hardest gets the boost
          const best = c => Math.max(0, ...def(c).attacks.filter(x => canPay(c, x)).map(x => x.dmg || 0));
          a.ally = maxBy(alive(P), c => best(c) + (c === me ? -5 : 0)).iid;
        }
        if (possessIdx !== null) a.possessIdx = possessIdx;
        if (atk.target === 'any' || t !== foe) a.target = t.iid;
        if (atk.effect === 'twinbite' && open.length) a.target2 = maxBy(open, i => -hpLeft(O.chars[i]));
        if (atk.effect === 'nightraid') { // take the most valuable energy card on their Bench
          const loot = O.bench.flatMap(i => O.chars[i].energy);
          if (loot.length) a.stealId = maxBy(loot, cardValue).id;
        }
        if (!best || score > best.score) best = { action: a, score, dmg: d, ko: d >= hpLeft(t) };
      }
    };
    def(me).attacks.forEach((atk, idx) => {
      if (!canPay(me, atk) || E.attackOff(me, idx) || E.resting(me, atk) || E.spent(me, atk)) return;
      if (atk.effect === 'mimic') def(foe).attacks.forEach((c, mi) => { if (c.effect !== 'mimic' && !E.resting(me, c) && !E.spent(me, c)) consider({ type: 'attack', idx, mimicIdx: mi }, c); });
      else consider({ type: 'attack', idx }, atk);
    });
    return best;
  }

  // the cheapest attack this Player can't pay for yet
  function wanted(c) { return def(c).attacks.filter(a => !canPay(c, a)).sort((x, y) => x.total - y.total)[0] || null; }

  function cardPlay(st, p) {
    const P = st.players[p], T = st.t, me = P.arena && P.chars[P.arena];
    if (!P.hand.length || !me) return null;
    // heal a hurt Arena Player: with the smallest heart that covers the damage, else the biggest one held
    if ((!T.playUsed || T.extraAttach > 0) && me.dmg >= 40) {
      const hs = P.hand.filter(isHeart).sort((a, b) => cardValue(a) - cardValue(b)), amt = c => healAmount(c, E.heartsDouble(st, p));
      const h = hs.find(c => amt(c) >= me.dmg) || hs[hs.length - 1];
      if (h && Math.min(amt(h), me.dmg) >= 30) return { type: 'heal', cardId: h.id, iid: me.iid };
    }
    // any heal cures an infection: spend the smallest heart on the infected Player with the least HP left
    if (!T.playUsed || T.extraAttach > 0) {
      const sick = alive(P).filter(c => c.status.infect), h = P.hand.filter(isHeart).sort((a, b) => cardValue(a) - cardValue(b))[0];
      if (sick.length && h) return { type: 'heal', cardId: h.id, iid: maxBy(sick, c => -hpLeft(c)).iid };
    }
    if (T.playUsed && !(T.extraAttach > 0)) return null;
    const mine = alive(P);
    const cards = P.hand;
    const tgt = wanted(me) ? me : (maxBy(mine.filter(c => c !== me && wanted(c)), c => energyTotals(c).total * 2 + hpLeft(c)) || me);
    const want = wanted(tgt), e = energyTotals(tgt);
    const needCls = want ? want.min - e.cls > 0 : false;
    const card = maxBy(cards, c => cardValue(c) + (needCls && fits(c, tgt) ? 100 : 0) + (fits(c, tgt) ? 5 : 0) - (isHeart(c) && !tgt.w ? 3 : 0));
    return { type: 'attach', cardId: card.id, iid: tgt.iid };
  }

  // The draw trade: worth it when fresh cards should beat the ones it costs. Only one card is played a turn, so the best
  // cards in hand count most and the fifth or sixth hardly at all. A card nobody has seen is worth about 9.
  const SOON = [1, 0.75, 0.55, 0.4, 0.3, 0.2, 0.12, 0.08, 0.05];
  function trade(st, p) {
    const P = st.players[p], T = st.t;
    if (T.heartDraw || P.hand.length < 2 || !P.arena) return null;
    const mine = alive(P), hurt = mine.some(c => c.dmg >= 30), need = mine.filter(wanted);
    const worth = c => cardValue(c) + (need.some(x => fits(c, x)) ? 3 : 0) + (isHeart(c) && hurt ? 3 : 0);
    const sum = vs => vs.sort((a, b) => b - a).reduce((n, v, i) => n + v * (SOON[i] || 0), 0);
    const now = sum(P.hand.map(worth));
    const gain = t => sum(P.hand.filter(c => !t.cards.includes(c)).map(worth).concat(Array(t.draw).fill(9))) - now;
    const best = maxBy(E.trades(P.hand), gain);
    return best && gain(best) > 0 ? { type: 'heartDraw', cardIds: best.cards.map(c => c.id) } : null;
  }

  // Mage's Teleport: a free rescue when the Arena Player is nearly out and no knockout is on offer
  function teleportIn(st, p, atk) {
    const P = st.players[p], me = P.arena && P.chars[P.arena];
    if (!me || st.t.retreated || (atk && atk.ko) || hpLeft(me) > 30 || (def(me).leaveHurt || 0) >= hpLeft(me)) return null;
    const m = P.bench.map(i => P.chars[i]).find(c => def(c).benchTeleport && hpLeft(c) >= 50 && !E.sunk(P, c.iid));
    return m ? { type: 'teleportIn', iid: m.iid } : null;
  }
  // Possessed with its better attack switched off: retreat to shake it off, when someone on the Bench can fight
  function shakeOff(st, p, atk) {
    const P = st.players[p], me = P.arena && P.chars[P.arena];
    if (!me || !me.status.possessed || st.t.retreated || me.status.noRetreat || (atk && atk.ko)) return null;
    const off = def(me).attacks[me.status.possessed - 1], cost = E.retreatCost(P, me);
    if ((def(me).leaveHurt || 0) >= hpLeft(me)) return null; // No Way Out
    if (!off || !canPay(me, off) || (atk && atk.dmg >= off.dmg) || me.energy.length < cost) return null;
    const t = maxBy(P.bench.map(i => P.chars[i]).filter(c => !E.sunk(P, c.iid) && def(c).attacks.some(x => x.dmg > 0 && canPay(c, x))), c => energyTotals(c).total * 2 + hpLeft(c));
    if (!t) return null;
    return { type: 'retreat', to: t.iid, cardIds: [...me.energy].sort((a, b) => cardValue(a) - cardValue(b)).slice(0, cost).map(c => c.id) };
  }
  // Fuzzy Sidekick's Partners: hand his card to the Arena Player when it makes an attack ready that wasn't
  function partners(st, p) {
    const P = st.players[p], me = P.arena && P.chars[P.arena], f = E.partner(P);
    if (!me || !f || f === me || st.t.partners || !f.energy.length) return null;
    const unpaid = def(me).attacks.filter(x => x.total && !canPay(me, x));
    const c = f.energy.find(x => unpaid.some(k => canPay(Object.assign({}, me, { energy: me.energy.concat(x) }), k)));
    return c ? { type: 'partners', from: f.iid, to: me.iid, cardId: c.id } : null;
  }
  function activity(st, p, atk) {
    const P = st.players[p], O = st.players[1 - p], T = st.t;
    const me = P.arena && P.chars[P.arena], foe = O.arena && O.chars[O.arena];
    const hearts = P.hand.filter(isHeart);
    for (const card of P.acts) {
      const base = { type: 'activity', actId: card.id };
      switch (card.k) {
        case 'potion': { const t = maxBy(alive(P).filter(c => c.dmg >= 40 || c.status.infect), c => c.dmg + (c.status.infect ? 100 : 0)); if (t) return { ...base, iid: t.iid }; break; }
        case 'chest': if (P.hand.length <= HAND_LIMIT - 2 && (st.deck.length || st.discard.length)) return base; break;
        case 'crystal': if (P.hand.length < HAND_LIMIT && (st.deck.length || st.discard.length)) return base; break;
        case 'glove': if (st.turnNo > 1 && O.hand.length > 0) return base; break;
        case 'surge': if (T.playUsed && !T.extraAttach && P.hand.length >= 2 && alive(P).some(wanted)) return base; break;
        case 'dispel': if (foe && foe.energy.length) return { ...base, iid: foe.iid, cardId: maxBy(foe.energy, cardValue).id }; break;
        case 'rage': if (atk && atk.dmg > 0 && !atk.ko) return base; break;
        case 'teleport': {
          if (me && (def(me).leaveHurt || 0) >= hpLeft(me)) break; // No Way Out
          if (!me || hpLeft(me) > 30 || T.retreated) break;
          const t = maxBy(P.bench.map(i => P.chars[i]).filter(c => hpLeft(c) >= 60 && !E.sunk(P, c.iid)), c => energyTotals(c).total * 2 + hpLeft(c));
          if (t) return { ...base, to: t.iid }; break;
        }
        case 'banish': {
          if (!me || !foe || !atk || atk.ko) break;
          const raw = Math.max(0, ...def(me).attacks.filter(a => canPay(me, a)).map(a => a.dmg));
          const t = O.bench.map(i => O.chars[i]).find(c => hpLeft(c) <= raw && E.pullable(O, c.iid));
          if (t) return { ...base, iid: t.iid }; break;
        }
        case 'mirror': if (me && hpLeft(me) <= 50) return base; break;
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
          const dodge = (E.abil(me, 'ghost') || E.abil(me, 'street_rat') || E.abil(me, 'zombie_cat_herd')) && hpLeft(me) <= 60;
          if (flips || dodge) return base; break;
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
      if (st.draft.picks) { // Pick 3 and Pick 5: the whole team at once. A little luck in the scores, so it isn't the same team every game
        const team = [], luck = {}; for (const id of st.draft.pool) luck[id] = Math.random() * 24;
        while (team.length < st.draft.size) { const id = maxBy(st.draft.pool.filter(x => !team.includes(x)), x => score(x) + luck[x]); team.push(id); mine.push(BY_ID[id].cls); }
        return { type: 'draftTeam', cids: team };
      }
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
        return { type: 'promote', iid: maxBy(W.bench.filter(i => !E.sunk(W, i) && (W === P || E.pullable(W, i, true))), i => sgn * (energyTotals(W.chars[i]).total * 2 + hpLeft(W.chars[i]))) };
      }
      if (pd.type === 'map') {
        const me = P.arena && P.chars[P.arena];
        const c = maxBy(pd.cards, x => cardValue(x) + (me && fits(x, me) ? 5 : 0));
        const order = ['potion', 'phoenix', 'mirror', 'chest', 'rage', 'dispel', 'trap', 'surge'];
        const k = order.find(x => pd.acts.includes(x)) || pd.acts[0];
        return { type: 'mapPick', cardId: c ? c.id : null, actK: k || null };
      }
      if (pd.type === 'racket') { // pay with a small card, or with any card when the hit would finish the Player
        const low = maxBy(P.hand, c => -cardValue(c)), c = P.chars[pd.iid];
        return { type: 'racket', cardId: low && (cardValue(low) <= 6 || (c && hpLeft(c) <= pd.n)) ? low.id : null };
      }
      if (pd.type === 'crystal') return { type: 'crystalPick', cardId: maxBy(pd.cards, cardValue).id };
      if (pd.type === 'discardDown') return { type: 'discardDown', cardIds: [...P.hand].sort((a, b) => cardValue(a) - cardValue(b)).slice(0, pd.n).map(c => c.id) };
    }
    if (st.t.drawn === false) return { type: 'draw' };
    const play = cardPlay(st, p);
    if (play) return play;
    const swap = trade(st, p); if (swap) return swap;
    const share = partners(st, p); if (share) return share;
    const atk = bestAttack(st, p);
    return activity(st, p, atk) || teleportIn(st, p, atk) || shakeOff(st, p, atk) || (atk && atk.action) || { type: 'endTurn' };
  }

  const api = { next };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.POKERMON_AI = api;
})(typeof window !== 'undefined' ? window : globalThis);
