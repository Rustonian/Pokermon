// Motley52 app: lobby, online play (PeerJS), and the game board.
(function () {
  const E = window.POKERMON, D = E.DATA, AI = window.POKERMON_AI;
  const ACCT = window.POKERMON_ACCT || { enabled: false, uid: () => null };
  const CK = window.MOTLEY_CHAT; // chat.js: the message box, sending, typing and gestures shared by the Tavern and a game's chat
  const CR = window.POKERMON_CREST;
  const SFX = window.POKERMON_SFX || { play() { }, cues() { }, cueFor() { return null; }, muted: () => true, setMuted() { }, supported: false };
  const PREFIX = 'pokermon-v1-';
  const PEER_OPTS = { debug: 1, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }] } };
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PUSH = window.POKERMON_PUSH || { state: () => 'none', enable: () => Promise.reject(new Error('Notifications could not load. Reload and try again.')), disable: () => Promise.resolve(), signingOut: () => Promise.resolve(), sync() { }, badge() { }, clear() { } };
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { } },
  };

  // ---------- look: card style and table ----------
  // One table (cards sitting on it), two card styles, six table tops. Both can be changed on the
  // home screen or from the in-game menu.
  // Colorblind cards: white lettering on dark cards, and every suit has its own color
  // (diamonds blue, clubs green, spades amber, hearts white).
  const CARDS = [['classic', 'Classic'], ['cb', 'Colorblind']];
  // Themes (Ruston, Dec 22): four plain felts for everyone, and the Space Bar, which is unlocked.
  const FELTS = [['green', 'Green felt', '#1f6b48'], ['red', 'Red felt', '#7c2736'], ['blue', 'Blue felt', '#1f5282'], ['midnight', 'Black felt', '#1b1d22']];
  // The Christmas table: red felt with falling snow (.snow in style.css). It is only offered while the Christmas deck is
  // dealt (SEASON in data.js), and everyone starts on it then, whatever table they had. A table picked during the season
  // is kept apart (pkm-felt-xmas), so when the season ends each player is back on the table they had before it.
  const XFELT = ['xmas', 'Christmas felt, with snow', '#a5161f'];
  // The summer table (Ruston, Dec 23): all of June, while the summer deck is dealt, and by the same rules as the Christmas one. A sunny
  // lagoon with pool floats drifting by and the tide on the sand (.beach in style.css, pictures by tools/make-beach.py).
  const JFELT = ['summer', 'Summer lagoon, with the tide coming in', '#0f7386'];
  const SEASON_FELT = { xmas: XFELT, summer: JFELT }, seasonFelt = () => SEASON_FELT[E.season()];
  const felts = () => (seasonFelt() ? [seasonFelt(), ...FELTS] : FELTS);
  const feltKey = () => (seasonFelt() ? 'pkm-felt-' + seasonFelt()[0] : 'pkm-felt');
  // Themes that are earned. Each is an item, 'table:<id>'. The Space Bar and the Sci-fi deck ('deck:space') are a gift for finishing
  // 25 ranked games, won or lost (Ruston, Dec 23). Neither is sold. The count and the goal come with the wallet (section 51 of schema.sql).
  const SPACE_FELTS = [['space', 'Space Bar', '#0b0a24']];
  const FELT_NOTE = { space: 'More than a background. The Tavern becomes the Cantina, with a new menu of 52 cosmic drinks in place of the draughts.' };
  // what this account owns, as last heard from the database (loadWallet), so the right look is there the moment the page opens
  const ownedNow = () => store.get('pkm-owned') || [];
  const ownsFelt = f => !SPACE_FELTS.some(x => x[0] === f) || ownedNow().includes('table:' + f);
  function ownedHeard(owned) {
    const was = JSON.stringify(ownedNow()), felt = curFelt(), mine = (owned || []).filter(x => /^(table|deck):/.test(x)).sort();
    if (JSON.stringify(mine) === was) return;
    store.set('pkm-owned', mine);
    if (curFelt() !== felt) applyTheme();
    if ((!app.mode || app.view) && !sheetOpen()) render();
  }
  // The day the Sci-fi deck came out. Before it nothing about the deck shows.
  const DECK_DAY = Date.parse('2026-12-01T00:00:00-06:00'); // open from the release on: it goes out the morning after the tournament ends (Ruston, Dec 23)
  const deckOut = () => Date.now() >= DECK_DAY;
  const walletMine = () => (signedIn() && shop.w && shop.uid === ACCT.uid() ? shop.w : null);
  const spaceGoal = () => { const w = walletMine(); return (w && w.space_goal) || 25; };
  // how close you are: a bar and a line. Empty until the count is known.
  function spaceProgress() {
    const w = walletMine(), goal = spaceGoal(); if (!w || w.ranked == null) return '<p class="muted">One moment…</p>';
    const n = Math.min(w.ranked, goal), left = goal - n;
    return `<div class="deckprog" role="progressbar" aria-label="Ranked games" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${n}"><i style="width:${n / goal * 100}%"></i></div>
      <p class="spcount"><b>${n} of ${goal} ranked games</b><br>${left > 0 ? `${left} more to go. Wins and losses both count.` : 'You made it! Your gift is on its way to the Games tab.'}</p>
      <p class="muted">A game is ranked when it is the first one you start against that player that day. Tournament matches and games against the computer don't count.</p>`;
  }
  const allFelts = () => (deckOut() ? felts().concat(SPACE_FELTS) : felts());
  // People who were on the old dark Terminal skin start on Colorblind cards, the closest thing to it.
  function curCards() { const c = store.get('pkm-cards'); return CARDS.some(x => x[0] === c) ? c : store.get('pkm-skin') === 'terminal' ? 'cb' : 'classic'; }
  const feltOf = f => allFelts().find(x => x[0] === f) || felts()[0];
  function curFelt() { const f = store.get(feltKey()), L = allFelts(); return L.some(x => x[0] === f) && ownsFelt(f) ? f : L[0][0]; }
  // On the Space Bar background you drink at the Cantina instead of the Tavern (Ruston, Dec 22): the same room and the same chat for
  // everyone, but on your screen it has the Cantina's name, colors and menu, and every Tavern mug is a martini glass (barSeen).
  // The room is the Cantina and whoever keeps it the Cantina Owner (Ruston, Jan 1 2027; they were the Space Bar and the Bartender).
  // The theme that brings it is still called Space Bar.
  const cosmic = () => curFelt() === 'space';
  // a line of screen text that names the Tavern, as the bar you are in. Never used on what a player typed.
  function barTxt(t) { return cosmic() ? t.replace(/Tavern Keeper|Tavern Keep\b/g, 'Cantina Owner').replace(/Tavern/g, 'Cantina') : t; }
  // pick a table. The Space Bar's is not part of Christmas or summer, so it is kept when the season ends.
  function setFelt(f) {
    const was = cosmic();
    store.set(feltKey(), f); if (SPACE_FELTS.some(x => x[0] === f)) store.set('pkm-felt', f);
    applyTheme();
    if (was !== cosmic() && app.mode && app.view) render(); // the Tavern beside the board and the tab bar change with it
  }
  function applyTheme() {
    const fl = feltOf(curFelt()), de = document.documentElement;
    de.dataset.theme = 'felt';
    de.dataset.cards = curCards();
    de.dataset.felt = fl[0];
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = fl[2];
  }
  applyTheme();
  // a page left open over the midnight the season starts or ends changes its table by itself
  setInterval(() => { if (document.documentElement.dataset.felt !== curFelt()) applyTheme(); }, 30000);
  function cardsPicker(reg, after) {
    return `<div class="themes">${CARDS.map(c => `<button class="opt ${curCards() === c[0] ? 'on' : ''}" ${reg(() => { store.set('pkm-cards', c[0]); applyTheme(); after(); })}>${c[1]}</button>`).join('')}</div>`;
  }
  function feltPicker(reg, after) {
    return `<div class="felts">${allFelts().map(f => `<button class="fsw ${f[0]} ${curFelt() === f[0] ? 'on' : ''}${ownsFelt(f[0]) && !feltWrapped(f[0]) ? '' : ' lock'}" style="--c:${f[2]}" aria-label="${f[1]}" title="${f[1]}" ${reg(() => { if (!ownsFelt(f[0]) || feltWrapped(f[0])) return feltSheet(f[0], after); setFelt(f[0]); after(); })}>${ownsFelt(f[0]) && !feltWrapped(f[0]) ? '' : `<i class="lk">${feltWrapped(f[0]) ? '🎁' : '🔒'}</i>`}</button>`).join('')}</div>
      <p class="muted" style="margin:6px 0 0">${feltOf(curFelt())[1]}${cosmic() ? ': it takes the place of the Tavern' : ''}</p>`;
  }
  // a picture of a background, for its shop sheet and its gift
  function feltArt(f) {
    if (f !== 'space') return `<div class="feltart fsw ${f}" style="--c:${feltOf(f)[2]}"></div>`;
    return `<div class="feltart sbart"><b>The Space Bar</b><span>${['electricsheep', 'lasertini', 'greentini'].map(d => mugHtml(d, 1, 52)).join('')}</span></div>`;
  }
  // a locked theme: what it is and how to earn it
  function feltSheet(f, after) {
    const [, name] = feltOf(f), back = () => after();
    if (!signedIn()) return toast('Sign in to unlock themes.');
    if (feltWrapped(f)) return toast('That one is still wrapped. Open your gift on the Games tab.');
    const draw = err => openSheet(`<div class="feltsheet"><h3>🔒 ${esc(name)}</h3>${feltArt(f)}<p>${FELT_NOTE[f] || ''}</p>
        <p><b>Play ${spaceGoal()} ranked games to unlock it.</b> The Sci-fi deck comes with it.</p>${err ? `<p class="status">${esc(err)}</p>` : spaceProgress()}
        <button class="btn ghost" ${son(back)}>Back</button></div>`);
    draw(); const tok = sheetTok; loadWallet(true).then(() => { if (sheetTok === tok && sheetOpen()) draw(); }, e => { if (sheetTok === tok && sheetOpen()) draw(e.message); });
  }
  function lookPicker(reg, after) { return `<p style="margin:14px 0 0">Cards</p>${cardsPicker(reg, after)}`; } // themes are at the top of Settings, and at the bottom of Customize

  // ---------- teams setting ----------
  // Classic deals each player 5 Players at random. In Pick 3 and Pick 5 both players choose their own team at the same
  // time. Whoever starts the game decides. (Pick 5 took the place of Wild Hearts on Dec 30: Ruston, so that mode doesn't confuse anyone.)
  const TEAMS = [['random', 'Classic', 'Each player is dealt 5 Players at random.'],
    ['pick3', 'Pick 3', 'A shorter game. You both choose your 3 Players at the same time, and start with 2 Activity cards instead of 3.'],
    ['pick', 'Pick 5', 'A full game with a team you choose. You both choose your 5 Players at the same time.']];
  function curTeams() { const t = store.get('pkm-teams'); return TEAMS.some(x => x[0] === t) ? t : 'random'; }
  function teamSize(v) { return v && v.size || 5; }
  function teamsPicker(reg, after) {
    return `<div class="themes">${TEAMS.map(t => `<button class="opt ${curTeams() === t[0] ? 'on' : ''}" ${reg(() => { store.set('pkm-teams', t[0]); after(); })}>${t[1]}</button>`).join('')}</div><p class="muted">${TEAMS.find(t => t[0] === curTeams())[2]}</p>`;
  }
  // ---------- decks ----------
  // Classic is everyone's. The Sci-fi deck is owned ('deck:space', section 34 of schema.sql): a gift for finishing 25 ranked games, never
  // sold. Classic is dealt unless the challenger picks the Sci-fi deck for a challenge or a gauntlet;
  // both players play it, owner or not. Every other game started in the Christmas season is dealt the Christmas deck.
  const SB = window.MOTLEY_SPACE; // its badges and drinks (space.js)
  const deckWrapped = () => giftsDue().some(g => g.deck); // still in its gift: open that first
  const hasDeck = () => signedIn() && deckOut() && ownedNow().includes('deck:space') && !deckWrapped();
  // Classic is always the one already chosen on the challenge, gauntlet and practice sheets (Ruston, Dec 23: no default deck to pick yet).
  // Another deck picked on a sheet is for that game only: closeSheet forgets it.
  // The Motley Deck is yours once a card you minted is approved (Ruston, Dec 29; motley_ok in the database). Both players play it, unlocked or not
  const hasMotley = () => { const w = walletMine(); return mintOk() && !!w && w.motley !== false; };
  let deckOnce = null;
  function curDeck() { return deckOnce === 'motley' ? (hasMotley() ? 'motley' : 'classic') : hasDeck() && deckOnce || 'classic'; }
  const deckTag = g => g && g.deck === 'space' ? ' · 🛸 Sci-fi deck' : g && g.deck === 'motley' ? ' · 🎭 Motley Deck' : '';
  // ---------- the Motley Deck ----------
  // On its way to being made by players only: every minted card has taken the place of the Classic Player most like it (motleySwaps in engine.js; no Sci-fi). The minted ones are in the database, so they are fetched
  // before a game is dealt from it. The game then carries its own copies (st.cards), and nothing is fetched while it is played.
  // You can deal it once a card of yours is in it (hasMotley); hidden until minting opens (the feature card_minting).
  const motley = { cards: null, at: 0 };
  const motleyFresh = () => !!motley.cards && Date.now() - motley.at < 5 * 6e4;
  async function loadMotley() { if (!motleyFresh()) { motley.cards = E.addCards(await ACCT.motleyCards()); motley.at = Date.now(); } return motley.cards; }
  // Pick 3 and Pick 5: the cards these two players minted themselves are always among the ones to pick from (Ruston, Dec 26)
  async function loadOwn(ids) { const k = (ids || []).filter(Boolean).sort().join(); if (motley.ownOf !== k || Date.now() - motley.ownAt > 6e4) { motley.own = k ? await ACCT.motleyOwn(k.split(',')) : []; motley.ownOf = k; motley.ownAt = Date.now(); } return motley.own; }
  // your own cards, to put first when you pick a team
  function loadMine() { const me = ACCT.uid(); if (!me || motley.mineOf === me && Date.now() - motley.mineAt < 6e4) return; motley.mineOf = me; motley.mineAt = Date.now(); ACCT.motleyOwn([me]).then(l => { const was = (motley.mine || []).join(); motley.mine = l; if (l.join() !== was) render(); }, () => { }); }
  const loadDeal = ids => Promise.all([loadMotley(), loadOwn(ids)]);
  const dealReady = ids => motleyFresh() && motley.ownOf === (ids || []).filter(Boolean).sort().join() && Date.now() - motley.ownAt < 6e4;
  // "Classic · 🛸 Sci-fi deck": how a game, challenge or gauntlet is set up
  function gameName(g) { return modeName(g.teams) + deckTag(g); }
  // the deck step of the challenge, gauntlet and computer game sheets. `again` redraws the sheet it is on.
  function deckPicker(again) {
    if (!signedIn() || !deckOut()) return '';
    const cur = curDeck(), b = (k, l, sub) => `<button class="opt ${cur === k ? 'on' : ''}" ${son(() => { deckOnce = k; again(); })}>${l}<small>${sub}</small></button>`;
    return `<p class="step">Deck</p><div class="themes decks">${b('classic', holiday() ? '🎄 Christmas' : 'Classic deck', 'Fantasy Players')}${hasDeck() ? b('space', '🛸 Sci-fi deck', 'Space Players')
      : `<button class="opt" ${son(() => showDeck(again))}>${deckWrapped() ? '🎁' : '🔒'} Sci-fi deck<small>${deckWrapped() ? 'Open your gift first' : `Play ${spaceGoal()} ranked games`}</small></button>`}${!mintOk() ? '' : hasMotley() ? b('motley', '🎭 Motley Deck', 'Made by players') : `<button class="opt" ${son(() => showMotley(again))}>🔒 Motley Deck<small>Mint a card</small></button>`}</div>`;
  }
  // the Sci-fi deck: what it is, how to play it, and how close you are to earning it
  function showDeck(back) {
    back = typeof back === 'function' ? back : null;
    const faces = ['sb_kaiju', 'sb_kill_bot', 'sb_emperor', 'sb_little_green_men', 'sb_space_cowboy', 'sb_mothership'].map(id => E.BY_ID[id].icon);
    const draw = err => { const own = hasDeck(), wrapped = deckWrapped(); openSheet(`<div class="deckshow"><h3>${own ? '🛸' : wrapped ? '🎁' : '🔒'} The Sci-fi deck</h3>
      <div class="deckfaces">${faces.map(f => `<span>${f}</span>`).join('')}</div>
      ${own ? '' : wrapped ? '<p><b>Yours is still wrapped.</b> Open your gift on the Games tab.</p>' : `<p><b>Play ${spaceGoal()} ranked games to unlock it.</b> The Space Bar theme comes with it.</p>${err ? `<p class="status">${esc(err)}</p>` : spaceProgress()}`}
      <p>A whole new set of ${E.SPACE.length} Players in four classes: ♦ Tech, ♣ Cosmic, ♠ Outlaw and ♥ Crew.${own ? ' It is yours.' : ''}</p>
      <p><b>How you play it:</b> choose it when you challenge someone or throw down a gauntlet, and you both play it. You can practice with it against the computer too. It counts on the leaderboard and pays coins. It has ${SB.SPACE_BADGES.length} badges of its own, not the Classic ones.</p>
      ${own ? `<button class="btn" ${son(spaceVsCpu)}>Try it against the computer</button>` : '<p class="muted">You don\'t need to own it to play it: anyone who does can challenge you with it.</p>'}
      <button class="btn alt" ${son(() => showSpaceCards(() => showDeck(back)))}>See all ${E.SPACE.length} cards</button>
      <button class="btn ghost" ${son(back || closeSheet)}>${back ? 'Back' : 'Close'}</button></div>`); };
    draw(); if (hasDeck() || !signedIn()) return;
    const tok = sheetTok; loadWallet(true).then(() => { if (sheetTok === tok && sheetOpen()) draw(); }, e => { if (sheetTok === tok && sheetOpen()) draw(e.message); });
  }
  function spaceVsCpu() { closeSheet(); startCpu(false, 'space'); }
  function showDeckCards(k) {
    if (k === 'space') return showSpaceCards();
    if (k === 'motley') return showMotley();
    openSheet(`<div class="detail"><h3>${holiday() ? '🎄 The Christmas deck' : 'The Classic deck'}</h3>${rosterHtml(false, false)}<button class="btn ghost" ${son(closeSheet)}>Close</button></div>`);
  }
  // how far the deck is from being all player made, and who replaced whom, the newest first
  function motleyProgress() {
    const l = motley.cards; if (!l && !signedIn()) return ''; if (!l) return `<p class="muted" role="status">${motley.err ? esc(motley.err) : 'Counting the cards…'}</p>`;
    const sw = E.motleySwaps(l), size = E.REGULAR.length, n = Object.values(sw).filter(Boolean).length, left = size - n;
    const rows = l.filter(d => sw[d.id]).reverse().map(d => { const o = E.BY_ID[sw[d.id]]; return `<div class="mswap"><span><i>${d.icon}</i><b>${esc(d.name)}</b></span><small>replaced ${o.icon} ${esc(o.name)}</small></div>`; }).join('');
    return `<div class="mprog"><b>${left ? `${n} of ${size} cards made by players` : 'Every card is made by players!'}</b><div class="mbar"><i style="width:${Math.round(n / size * 100)}%"></i></div>${left ? `<small>${left} Classic Player${left === 1 ? ' is' : 's are'} still filling in.</small>` : ''}</div>${rows ? `<details class="mswaps"><summary>Who replaced whom</summary>${rows}</details>` : ''}`;
  }
  function showMotley(back) { // what the Motley Deck is, from the shelf on the You page or a deck picker
    back = typeof back === 'function' ? back : null; const own = hasMotley();
    if (!motleyFresh() && signedIn()) { motley.err = ''; loadMotley().catch(e => { motley.err = e.message; }).then(() => { const el = sheetOpen() && $('#sheet .mprogbox'); if (el) el.innerHTML = motleyProgress(); }); }
    openSheet(`<div class="deckshow"><h3>${own ? '🎭' : '🔒'} The Motley Deck</h3>${own ? '' : '<p><b>Mint a card to unlock it.</b> It is yours once your card is approved.</p>'}<p>The deck made by its players. Each newly minted card takes the place of a similar Classic Player, until every card in it was made by a player.</p>
      <div class="mprogbox">${motleyProgress()}</div>
      <p>In Pick 3 and Pick 5 you can always choose a card you minted yourself.</p><p>${own ? 'Deal it when you challenge someone or throw down a gauntlet.' : 'You can still play it before that: anyone who has it can challenge you with it.'}</p>
      ${own ? `<button class="btn" ${son(() => { closeSheet(); startCpu(false, 'motley'); })}>Practice against the computer</button>` : app.mode ? '' : `<button class="btn" ${son(() => showMint())}>⚒️ Go to the Mint</button>`}
      <button class="btn alt" ${son(() => { closeSheet(); app.libDeck = 'minted'; setLibrary('characters'); })}>See the minted cards</button><button class="btn ghost" ${son(back || closeSheet)}>${back ? 'Back' : 'Close'}</button></div>`);
  }
  function showSpaceCards(back) {
    openSheet(`<div class="detail"><h3>🛸 The Sci-fi deck</h3>${rosterHtml(false, true)}<button class="btn ghost" ${son(back || closeSheet)}>${back ? 'Back' : 'Close'}</button></div>`);
  }

  // ---------- Christmas ----------
  // The Christmas deck (SKINS and SEASON in data.js): the regular deck, with a few Players under Christmas names and
  // icons and a few Christmas-only Players added. Every game started December 16 through 25 (Central time) is dealt from it (but see decks, above), and so is every
  // Christmas Tournament game. A game keeps the deck it was dealt until it ends.
  const XMAS = { slug: 'xmas-2026', dates: E.DATA.SEASON.xmas.dates };
  function holiday() { return E.season() === 'xmas'; }
  // ---------- Summer ----------
  // The summer deck (SKINS.summer in data.js): the Sci-fi deck with 21 Players in their summer clothes and six more that only come out then.
  // Every Sci-fi game started in June is dealt from it, and so is every Summer Tournament game. The tournament comes back each June by
  // itself: the database makes it, announces it and runs it (section 53 of schema.sql). Nothing here needs a date or a year.
  const SUN = '🌞⛱', summery = () => E.season() === 'summer';
  const tourSun = t => !!t && (t.trophy === 'sun' || t.deck === 'space'); // a tournament, or a game of one: is it the summer kind?
  const tourIco = t => t.hosted || t.tskin === false ? '🏰' : tourSun(t) ? SUN : '🎄'; // a player-hosted one, summer or Christmas; t may also be a game
  const sumNames = () => E.DATA.SKINS.summer.only.map(id => E.BY_ID[id].name).join(', ').replace(/, ([^,]*)$/, ' and $1').replace(/^The /, 'the ').replace(/, The /g, ', the ').replace(' and The ', ' and the ');
    // In a Christmas game, the Classic names of Activity cards and abilities in fixed screen text become the Christmas ones.
  const XWORDS = (() => { const m = {}; for (const a of E.DATA.ACTIVITIES) m[a.name] = E.act({ xmas: true }, a.id).name;
    for (const p of E.REGULAR) if (p.ability) { const k = p.ability.split(':')[0]; m[k] = E.abilName({ xmas: true }, k); }
    const keys = Object.keys(m).filter(k => m[k] !== k).sort((a, b) => b.length - a.length);
    return { m, n: keys.length, re: new RegExp('\\b(' + keys.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b', 'g') }; })();
  // and in a Space Bar game, the Space Bar's names for the Activity cards
  const SWORDS = { m: Object.fromEntries(E.DATA.ACTIVITIES.map(a => [a.name, E.act({ space: true }, a.id).name])), re: new RegExp('\\b(' + E.DATA.ACTIVITIES.map(a => a.name).join('|') + ')\\b', 'g') };
  // Settings > How you play > Activity cards (Ruston, Dec 22): someone who doesn't want to learn a second set of names can have the Classic
  // Activity cards in Space Bar games too. Only this screen changes: the game, its rules and the other player's screen don't.
  // `app.view` puts every line of the game (log, pop-ups, recap, coin flips) through plainView, so nothing can be missed one by one.
  const plainActs = () => pref('acts') === 1;
  const actDef = (v, k) => E.act(v && v.space && plainActs() ? null : v, k);
  const PWORDS = (() => { const m = Object.fromEntries(Object.entries(SWORDS.m).map(([k, x]) => [x, k])); return { m, re: new RegExp('\\b(' + Object.keys(m).join('|') + ')\\b', 'g') }; })();
  const PICONS = Object.fromEntries(E.DATA.ACTIVITIES.map(a => [E.act({ space: true }, a.id).icon, a.icon]));
  const plainTxt = t => typeof t === 'string' && !t.startsWith(E.SAY) ? t.replace(PWORDS.re, k => PWORDS.m[k]) : t;
  const plainOut = t => app.view && app.view.space && plainActs() ? plainTxt(t) : t;
  function plainView(v) {
    if (!v || !v.space || !plainActs()) return v;
    const L = a => Array.isArray(a) ? a.map(plainTxt) : a, o = Object.assign({}, v, { log: L(v.log), turnLog: L(v.turnLog) });
    if (v.t) o.t = Object.assign({}, v.t, { recap: L(v.t.recap), notes: L(v.t.notes) });
    if (v.event) o.event = Object.assign({}, v.event, { icon: PICONS[v.event.icon] || v.event.icon, lines: L(v.event.lines) });
    if (v.coins && v.coins.sets) o.coins = Object.assign({}, v.coins, { sets: v.coins.sets.map(x => Object.assign({}, x, { label: plainTxt(x.label) })) });
    return o;
  }
  function actsChanged() {
    if (app.view && app.rawView) { app.view = app.rawView; app.logPrev = app.view.log && app.view.log.slice(); } // the same lines under other names are not news
  }
  function xs(t) {
    if (app.view && app.view.space) return plainActs() ? t : String(t).replace(SWORDS.re, k => SWORDS.m[k]);
    return app.view && app.view.xmas && XWORDS.n ? String(t).replace(XWORDS.re, k => XWORDS.m[k]) : t;
  }
  // xmas: true for a tournament game; left out, the season decides
  // deck: 'space' deals the Sci-fi deck, in the Christmas season too, unless it is a tournament game; 'motley' the Motley Deck (call loadDeal first)
  function freshGame(names, teams, xmas, deck) { return E.newGame(names, Math.random, { teams: teams || curTeams(), xmas: xmas == null ? holiday() && deck !== 'space' && deck !== 'motley' : !!xmas, space: deck === 'space' || deck === 'summer', summer: deck === 'summer' || (deck === 'space' && summery()), motley: deck === 'motley', cards: motley.cards, own: motley.own }); } // Dec 10: tournament games no longer deal a guaranteed Christmas Player first (the engine still knows how: opts.gift)

  const app = { mode: null, code: null, name: store.get('pkm-name') || '', state: null, view: null, seat: 0,
    peer: null, conn: null, status: '', sel: new Set(), retry: null,
    seenEvent: null, box: null, boxTm: null, seenCoin: null, coin: null, coinTm: null, seenPick: null, seenPeek: null, peek: null, pick: null, pickTm: null, cpuTm: null, ovKey: '', prev: null, fresh: new Set(), hits: null, order: {}, logPrev: null, cues: [], overSnd: false, autoTm: null, ready: false, wait: false, dealing: false, dealNow: false, dealTm: null,
    reports: {}, rec: null, recFor: null };
  // the game as this screen shows it: see plainView
  { let shown = null; app.rawView = null; Object.defineProperty(app, 'view', { get: () => shown, set: v => { app.rawView = v; shown = plainView(v); } }); }

  // ---------- click handlers ----------
  let handlers = [];
  const TIPS = '.abil, .abtx, .sti, .tro, .rkd, .aff[data-tip]'; // anything with a data-tip explanation
  const on = fn => { handlers.push(fn); return `data-h="${handlers.length - 1}"`; };
  // sheet buttons use their own registry so a board re-render can't break an open sheet
  let sheetH = [], sheetTok = 0;
  const son = fn => { sheetH.push(fn); return `data-s="${sheetH.length - 1}"`; };
  let suppressClick = 0; // set when a drag ends, so the drop doesn't also count as a tap
  document.addEventListener('click', e => {
    if (Date.now() - suppressClick < 80) return;
    const tg = e.target.closest('#tip [data-go]'); // "Think you can beat it?" under an Arcade trophy's score
    if (tg) { const to = tg.dataset.go; hideTip(); closeSheet(); goArcade(to); return; }
    const tl = e.target.closest('#tip [data-lib]'); // "See the cards" under a deck
    if (tl) { const k = tl.dataset.lib; hideTip(); showDeckCards(k); return; }
    const pk = e.target.closest('.yshelf [data-pick]'); if (pk) { pickTrophy(pk); return; } // more trophies than the leaderboard holds: tap the one to show
    const ab = e.target.closest(TIPS);
    if (ab) { tipFor === ab && tipTap ? hideTip() : showTip(ab, true); return; } // tap the star instead of hovering
    hideTip();
    const s = e.target.closest('[data-s]');
    if (s) { if (!s.disabled) { const fn = sheetH[+s.dataset.s]; if (fn) fn(e); } return; }
    const ov = e.target.closest('[data-ov]');
    if (ov) { overlayClick(ov.dataset.ov); return; }
    const mug = e.target.closest('.who .bmugs[data-bu]'); // a drink beside a name at the top of a game
    if (mug) { mugSheet(mug.dataset.bu); return; }
    const el = e.target.closest('[data-h]');
    if (el && !el.disabled) { const fn = handlers[+el.dataset.h]; if (fn) fn(e); }
  });

  // ability star and status icons: hover (or tap) one on a Player card to read what it means
  let tipFor = null, tipTm = 0, tipTap = false;
  function showTip(el, timed) {
    let t = $('#tip');
    if (!t) { t = document.createElement('div'); t.id = 'tip'; t.className = 'tip'; document.body.appendChild(t); }
    t.textContent = el.dataset.tip; t.classList.remove('hidden'); tipFor = el; tipTap = !!timed;
    // an Arcade trophy, tapped: the score, and a way to that machine (a hover tip can't be reached, so it stays words only)
    const go = false; // (Dec 31) the Tavern's cabinet button is the only way to the Arcade, so a trophy's tip is words only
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

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast.tm); toast.tm = setTimeout(() => t.classList.add('hidden'), 2600);
  }
  function setStatus(s) { app.status = s; }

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

  // ---------- lobby ----------
  function params() { return new URLSearchParams(location.search); }
  function refreshLobby() { render(); }
  // Home screen: your name and crest at the top (tap for your profile), the title, two buttons (Play and the Tavern),
  // then your games (the tournament first) and a few text links. Everything about starting a game lives in the Play sheet.
  function renderLobby() {
    handlers = [];
    if (landDue()) return renderLand();
    const join = (params().get('join') || '').toUpperCase();
    if (!join && signedIn()) return renderGamesTab();
    const res = join ? [] : resumables();
    const mine = join ? 0 : myTurnCount();
    $('#app').innerHTML = `<div class="lobby">
      ${join ? '' : homeTop()}
      <h1 class="logo">Motley52</h1>
      <div class="tag">A card battle for two</div>
      <p class="pitch">Build a team of fantasy fighters, power their attacks with traditional playing cards, and knock out your opponent's team before they get yours.</p>
      <div class="suits"><span class="sS">♠</span><span class="r sH">♥</span><span class="sC">♣</span><span class="r sD">♦</span></div>
      <div class="home">
        ${join ? '' : `<button class="link learn" ${on(showTeach)}>New? Learn to play</button>`}
        <button class="btn" ${on(() => join ? showInvite() : needAcct(() => showPlay(), 'play'))}>${join ? 'Answer the challenge' : 'Play'}${mine ? `<small>${mine} game${mine === 1 ? ' is' : 's are'} waiting on you</small>` : res.length ? '<small>you have a game in progress</small>' : ''}</button>
        ${join ? '' : tavernBtn()}
      </div>
      ${join ? '' : gamesHtml()}
      <div class="toplinks"><button class="link" ${on(showRules)}>Game rules</button>${ACCT.enabled ? ` · <button class="link lbl" ${on(showLeaderboard)}>${trophyIco()}Leaderboard</button>` : ''}</div>
      ${installBtn()}${pushBtn()}
      <div class="footlinks"><button class="link" ${on(showSkins)}>Colors</button> · <button class="link" ${on(showFeedback)}>Send feedback</button></div>
      <div class="footlinks legal"><a href="/privacy.html">Privacy</a> · <a href="/terms.html">Terms</a></div>
    </div>`;
  }

  // ---------- gifts (gift.js) ----------
  // Everything a player has to unwrap waits in the notice box on the Games tab (noticeBox) until they tap it; nothing opens by
  // itself (Ruston, Dec 22, 2026): the Sci-fi deck and the Space Bar theme (25 ranked games, Dec 23), any other item with how = 'gift' in
  // crest_items, and every trophy they win. The database hands a trophy over the moment it is won;
  // this is only the unwrapping.
  // gifts.seen: what has been opened, { key: place }, from gifts_seen (section 50 of schema.sql) so it holds on every device,
  // with a copy on this one in case a save fails. null until loaded: nothing shows before that.
  const gifts = { uid: null, seen: null, ts: [], items: [], got: {}, at: 0, busy: false }; // got: { item: when it was given }
  const GIFTS_FROM = Date.parse('2026-12-01T00:00:00-06:00'); // trophies from before this were never wrapped
  // Gifts and news wait until they are opened or cleared, or for 30 days from the day they were given or went out (Ruston, Dec 23).
  // Whatever was inside is the player's either way: only the unwrapping goes.
  const NOTICE_DAYS = 30, fresh = at => !(Date.now() - Date.parse(at) > NOTICE_DAYS * 864e5);
  const DECK_GIFT = 'deck:space', feltGift = f => 'item:table:' + f;
  const feltWrapped = f => giftsDue().some(g => g.felt === f);
  const giftId = g => g.deck ? DECK_GIFT : g.felt ? feltGift(g.felt) : trophyKey(g) + g.place;
  const giftStore = () => 'pkm-gifts-' + ACCT.uid();
  const giftsOk = () => !!window.MOTLEY_GIFT && signedIn() && gifts.uid === ACCT.uid() && !!gifts.seen;
  // An Arcade trophy is only held while the score stands, so its key is the machine and the place last shown is remembered.
  const trophyKey = y => y.held ? 'arcade:' + y.kind : y.board ? 'board:' + y.board : `cup:${y.kind}:${y.at || ''}`;
  function giftSeen(key, place) {
    if (!giftsOk() || gifts.seen[key] === place) return;
    gifts.seen[key] = place; store.set(giftStore(), gifts.seen);
    ACCT.giftSeen(key, place).catch(() => { }); // tried again at the next load
  }
  function loadGifts(force) {
    if (!window.MOTLEY_GIFT || !signedIn() || !ACCT.giftsSeen) return;
    const me = ACCT.uid();
    if (gifts.uid !== me) Object.assign(gifts, { uid: me, seen: null, ts: [], items: [], got: {}, at: 0, busy: false });
    if (gifts.busy || (!force && Date.now() - gifts.at < 60000)) return;
    const started = gifts.at = Date.now(); gifts.busy = true;
    if (said.uid !== me) Object.assign(said, { uid: me, rows: [], last: 0 });
    Promise.all([ACCT.giftsSeen(), ACCT.playerProfile(me), ACCT.itemsGiven().catch(() => null), ACCT.keeperSaid ? ACCT.keeperSaid(said.last, KEEPER_FROM).catch(() => null) : null]).then(([db, p, items, word]) => {
      if (gifts.uid !== me || ACCT.uid() !== me) return;
      keeperTake(word);
      syncPrefs(me, db, started);
      const mine = {};
      for (const k of Object.keys(mine)) if (k.startsWith('set:')) delete mine[k]; // the settings have a copy of their own
      gifts.busy = false; if (items) { gifts.items = items.map(x => x.item); gifts.got = Object.fromEntries(items.map(x => [x.item, x.at])); } gifts.ts = (p && p.trophies) || []; gifts.seen = Object.assign({}, mine, db);
      for (const k of Object.keys(mine)) if (!(k in db)) ACCT.giftSeen(k, mine[k]).catch(() => { });
      // The Arcade: a place lost, or held since before gifts, is noted without a gift. Winning it back is a gift again.
      const held = gifts.ts.filter(y => y.held), has = held.map(trophyKey);
      for (const k of Object.keys(gifts.seen)) if (k.startsWith('arcade:') && gifts.seen[k] && !has.includes(k)) giftSeen(k, 0);
      for (const y of held) { const last = gifts.seen[trophyKey(y)] || 0; if (last ? y.place > last : !(Date.parse(y.at) >= GIFTS_FROM)) giftSeen(trophyKey(y), y.place); }
      store.set(giftStore(), gifts.seen);
      if (noticeKey() !== gifts.drawn && !app.mode && !app.page) render();
    }).catch(() => { if (gifts.uid === me) gifts.busy = false; }); // not reachable: tried again in a minute
  }
  // Game settings follow the account: one 'set:...' row each beside the gifts (gifts_seen holds 0 to 3). A change that has not
  // been saved yet is listed in `todo` and wins over what the account says.
  let prefAt = 0;
  function savePrefs(p) { store.set('pkm-set', p); }
  function setPref(k, n) {
    const me = ACCT.uid() || null, was = prefs(), p = was.uid === me || !was.uid ? was : {};
    savePrefs({ uid: me, v: Object.assign({}, p.v, { [k]: n }), todo: [...new Set([...(p.todo || []), k])] });
    prefAt = Date.now(); pushPref(k);
  }
  function pushPref(k) {
    const me = ACCT.uid(), n = pref(k); if (!signedIn() || !ACCT.giftSeen) return;
    ACCT.giftSeen('set:' + k, n).then(() => {
      if (gifts.uid === me && gifts.seen) gifts.seen['set:' + k] = n;
      const p = prefs(); if (p.uid === me && pref(k) === n) savePrefs(Object.assign({}, p, { todo: (p.todo || []).filter(x => x !== k) }));
    }, () => { }); // tried again at the next load
  }
  function syncPrefs(me, db, from) {
    if (from < prefAt) return; // changed here while the account's copy was on its way
    const p = prefs(), own = p.uid === me || !p.uid, todo = own ? p.todo || [] : [], v = {};
    for (const g of Object.keys(db)) if (g.startsWith('set:')) v[g.slice(4)] = db[g];
    for (const k of todo) v[k] = (p.v || {})[k] || 0;
    const was = JSON.stringify(Object.entries(own && p.v || {}).filter(x => x[1]).sort());
    savePrefs({ uid: me, v, todo }); todo.forEach(pushPref);
    if (app.mode && app.view && JSON.stringify(Object.entries(v).filter(x => x[1]).sort()) !== was) { actsChanged(); render(); } // opened straight into a game
  }
  setInterval(() => { if (!app.mode && !app.page && document.visibilityState !== 'hidden') loadGifts(); }, 60000);
  // what is still wrapped, in the order it opens: a thank-you (coal, and then the good ones), the Sci-fi deck and its theme, then trophies, oldest first
  function giftsDue() {
    if (!giftsOk()) return [];
    const open = y => { const last = gifts.seen[trophyKey(y)]; return fresh(y.at) && (y.held ? !last || y.place < last : last == null && Date.parse(y.at) >= GIFTS_FROM); };
    const ts = gifts.ts.filter(open).sort((a, b) => (b.thanks ? 1 : 0) - (a.thanks ? 1 : 0) || Date.parse(a.at) - Date.parse(b.at));
    const deck = deckOut() && gifts.items.includes(DECK_GIFT) && gifts.seen[DECK_GIFT] == null && fresh(gifts.got[DECK_GIFT]) ? [{ deck: true }] : [];
    const felts = deckOut() ? gifts.items.filter(i => i.startsWith('table:') && fresh(gifts.got[i])).map(i => ({ felt: i.slice(6) })).filter(g => SPACE_FELTS.some(x => x[0] === g.felt) && gifts.seen[feltGift(g.felt)] == null) : [];
    return ts.filter(y => y.thanks).concat(deck, felts, ts.filter(y => !y.thanks));
  }
  function openGift() {
    const g = giftsDue()[0]; if (!g) return render();
    if (g.thanks) showThanksGift(g); else if (g.deck) showDeckGift(); else if (g.felt) showFeltGift(g.felt); else showTrophyGift(g);
  }
  // When the Christmas Tournament is over its row makes way for a box that congratulates the three winners, until the player clears it
  // (Ruston, Dec 23). Kept with the gifts, so clearing holds on every device; before those have loaded, and for a visitor who isn't
  // signed in, it is kept in this device's copy, which loadGifts() saves to the account.
  const winKey = t => 'winners:' + (t.slug || t.id), winStore = () => signedIn() ? giftStore() : 'pkm-gifts-guest';
  const winCleared = t => [signedIn() && gifts.uid === ACCT.uid() && gifts.seen, store.get(winStore())].some(s => s && s[winKey(t)] != null);
  function clearWinners(t) {
    if (giftsOk()) giftSeen(winKey(t), 1); else store.set(winStore(), Object.assign({}, store.get(winStore()), { [winKey(t)]: 1 }));
    render();
  }
  function winnersBox(t) {
    const top = (t.podium || []).slice().sort((a, b) => a.place - b.place).slice(0, 3);
    if (!top.length || winCleared(t) || Date.now() >= winEnds(t)) return '';
    return `<div class="nwin"><div class="nwhead"><strong>🎉 Congrats to the winners!</strong><small>${tourIco(t)} ${esc(t.name)}</small></div>
      <div class="nwpod">${top.map(y => `<div class="nwp p${y.place}"><span class="nwt">${trophyIcon(t.trophy, y.place)}</span><b${y.name.length > 11 ? ' class="long"' : ''}>${esc(y.name)}</b><small>${['Champion', 'Runner-up', 'Third place'][y.place - 1]}</small></div>`).join('')}</div>
      <div class="nwbtns"><button class="link" ${on(openTourney)}>See the final bracket</button><button class="nwclear" ${on(() => clearWinners(t))}>Clear</button></div></div>`;
  }
  // when it goes for anyone who never clears it: 2026's at midnight as December 27 begins, Central (Ruston, Dec 23); later ones 3 days after the last match
  function winEnds(t) { return t.slug === XMAS.slug ? Date.parse('2026-12-27T00:00:00-06:00') : t.ended_at ? Date.parse(t.ended_at) + 3 * 864e5 : Infinity; }
  document.addEventListener('click', e => { if (!e.target.closest('[data-replay]')) return;
    ACCT.tarpitReplay().then(() => { closeSheet(); if (app.mode) leave(); setPage(null); gifts.uid = null; loadGifts(true); render(); toast('Wrapped up again. Look in the notice box.'); }, err => toast(err.message)); });
  // locks the Sci-fi deck and the Space Bar again, or hands them over as if the 25th ranked game was just played (tarpit_scifi)
  document.addEventListener('click', e => { if (!e.target.closest('[data-scifi]')) return;
    ACCT.tarpitScifi().then(async said => { closeSheet(); if (app.mode) leave(); gifts.uid = null; if (ACCT.profile) ACCT.profile.fav_deck = null; await loadWallet(true).catch(() => { }); setPage(said.startsWith('Locked') ? 'you' : null); loadGifts(true); render(); toast(said); }, err => toast(err.message)); });
  // shows the 2027 Summer Tournament or the 2027 Christmas Tournament, open to join (tarpit_tourney)
  document.addEventListener('click', async e => { if (!e.target.closest('[data-tourney]')) return;
    const to = await choose('What time of year is it?', [{ label: '📅 An ordinary day', sub: 'No tournament, no season', value: 'none' }, { label: '🌞 Summer', sub: 'June, with the Summer Tournament open', value: 'summer' }, { label: '🎄 Christmas', sub: 'December, with the Christmas Tournament open', value: 'xmas' }]);
    if (to) ACCT.tarpitSeason(to).then(said => { closeSheet(); try { localStorage.setItem('tarpit-season2', to); } catch (e) { } toast(said); setTimeout(() => location.reload(), 1800); }, err => toast(err.message)); });
  // opens the Mint for this account, or locks it as for someone short of 25 ranked games (tarpit_mint)
  document.addEventListener('click', e => { if (!e.target.closest('[data-tmint]')) return;
    ACCT.tarpitMint().then(async said => { closeSheet(); if (app.mode) leave(); await loadWallet(true).catch(() => { }); setPage('you'); render(); window.scrollTo(0, 0); toast(said); }, err => toast(err.message)); });
  const giftDone = () => { if (!app.mode) render(); };
  // the button that goes on to the next gift, when there is one. It is counted after this one is out of the way.
  const nextGift = left => left > 0 ? [[left === 1 ? 'There is another gift for thee' : `There are ${left} more gifts for thee`, '', openGift]] : [];
  function showThanksGift(y) {
    const victor = gifts.ts.some(t => t.kind === 'xmas' && !t.thanks && t.at.slice(0, 4) === y.at.slice(0, 4)); // the top three get coal as well, and then their tree
    const more = nextGift(giftsDue().length - 1);
    window.MOTLEY_GIFT.show({
      look: 'pine', title: 'Thank you for playing!', sub: 'A gift for everyone who fought in our Christmas Tournament.',
      prize: artBig(trophyIcon(y.kind, y.place)), won: 'A lump of coal!',
      text: victor ? "Truly, thank you for playing. The tournament would not have been the same without thee. Everyone gets coal this year, even the victors."
        : "Truly, thank you for playing. The tournament would not have been the same without thee. As for thy performance... better luck next year!",
      buttons: more.concat([['See my Trophy Cabinet', more.length ? 'alt' : '', () => { you.tab = 'stats'; navGo('you'); }], ['Huzzah!', 'alt', giftDone]]),
      play: (n, o) => SFX.play(n, o),
      onOpen: () => { giftSeen(trophyKey(y), y.place); },
      onLater: giftDone,
    });
  }
  function showTrophyGift(y) {
    const xmas = y.kind === 'xmas', n = y.place - 1, month = y.board && String(y.board).includes('-');
    const won = y.held ? ['High score!', 'Second best score!', 'Third best score!'][n] : month ? 'Player of the month!'
      : y.board ? ['Champion of the year!', 'Runner-up of the year!', 'Third in the year!'][n] : [xmas ? 'Christmas Champion!' : y.kind === 'sun' ? 'Summer Champion!' : 'Champion!', 'Runner-up!', 'Third place!'][n];
    const more = nextGift(giftsDue().length - 1);
    window.MOTLEY_GIFT.show({
      look: 'pine', title: 'A gift for a victor', sub: y.held ? 'Thou hast earned this one in the Arcade.' : y.board ? 'Thou hast earned this one on the leaderboard.' : `Thou hast earned this one in the ${esc(y.name || 'tournament')}.`,
      prize: artBig(trophyIcon(y.kind, y.place)), won,
      text: `${esc(trophyTip(y))}. ${y.held ? 'The trophy stands in your Trophy Cabinet for as long as your score holds.' : 'The trophy stands in your Trophy Cabinet for all to see.'}`,
      buttons: more.concat([['See my Trophy Cabinet', more.length ? 'alt' : '', () => { you.tab = 'stats'; navGo('you'); }], ['Huzzah!', 'alt', giftDone]]),
      play: (n, o) => SFX.play(n, o),
      onOpen: () => { giftSeen(trophyKey(y), y.place); },
      onLater: giftDone, // still wrapped: it stays in the box
    });
  }
  // the Sci-fi deck: earned with the 25th ranked game
  function showDeckGift() {
    const more = nextGift(giftsDue().length - 1), cards = [`See all ${E.SPACE.length} cards`, 'alt', () => { giftDone(); showSpaceCards(); }];
    window.MOTLEY_GIFT.show({
      title: 'A gift for a veteran', sub: `Thou hast fought ${spaceGoal()} ranked games.`,
      cards: ['sb_space_cowboy', 'sb_kill_bot', 'sb_kaiju', 'sb_mothership', 'sb_emperor'].map(id => demoCard(id)),
      won: 'The Sci-fi deck is yours!', text: `A whole new set of ${E.SPACE.length} Players to battle with. Choose the Sci-fi deck when you start a challenge, and you both play with it. It can't be bought, only earned.`,
      buttons: (more.length ? more : [['Try it against the computer', '', spaceVsCpu]]).concat([cards, ['Huzzah!', 'alt', giftDone]]),
      play: (n, o) => SFX.play(n, o),
      onOpen: () => { giftSeen(DECK_GIFT, 1); if (!ownedNow().includes(DECK_GIFT)) ownedHeard(ownedNow().concat(DECK_GIFT)); },
      onLater: giftDone,
    });
  }
  // a theme. The Space Bar's goes with the Sci-fi deck and says what it does; any other says what it is.
  function showFeltGift(f) {
    const bar = f === 'space', name = feltOf(f)[1], more = nextGift(giftsDue().length - 1).map(b => [b[0], 'alt', b[2]]);
    const mine = () => { if (!ownsFelt(f)) ownedHeard(ownedNow().concat('table:' + f)); };
    const use = () => { mine(); setFelt(f); if (bar && !more.length) navGo('tavern'); else giftDone(); toast(bar ? 'Welcome to the Cantina.' : `${name} is on.`); };
    window.MOTLEY_GIFT.show({
      title: bar ? 'A place to play it' : 'A gift for thee', sub: bar ? 'Something to match your new Sci-fi deck.' : 'A new theme for your table.',
      prize: feltArt(f), won: bar ? 'The Cantina is open!' : `${esc(name)} is yours!`,
      text: bar ? `The Space Bar theme, to match your Sci-fi deck. While you use it, the Cantina replaces the Tavern and pours its own menu of ${SB.SPACE_DRINKS.length} cosmic drinks. Same room, same friends.` : `${FELT_NOTE[f] || ''} Change it any time in Settings.`,
      buttons: [[bar && !more.length ? 'Take me to the Cantina' : 'Use this theme', '', use]].concat(more, [['Keep the one I have', 'alt', () => { giftDone(); toast('It is in Settings, under Theme, whenever you want it.'); }]]),
      play: (n, o) => SFX.play(n, o),
      onOpen: () => { giftSeen(feltGift(f), 1); mine(); },
      onLater: giftDone,
    });
  }
  // ---------- the notice box ----------
  // One box near the top of the Games tab for whatever is going on: gifts to unwrap, news, tournaments. A row for each, and
  // no box at all when there is nothing.
  const giftSvg = `<svg class="ngift" viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="21" width="34" height="23" rx="3" fill="#2c8a56"/><rect x="4" y="14" width="40" height="9" rx="2.5" fill="#37a267"/>
    <path d="M21 14h6v30h-6z" fill="#f6c945"/><path d="M24 14C15 14 9 10 12 5.5c3-4 10 1 12 8.5 2-7.5 9-12.5 12-8.5 3 4.5-3 8.5-12 8.5z" fill="none" stroke="#f6c945" stroke-width="3.2" stroke-linejoin="round"/></svg>`;
  const nrow = (cls, tile, title, sub, tag, go) => `<button class="nrow ${cls}" ${on(go)}><span class="xtile">${tile}</span><span class="xtxt"><strong>${title}</strong><small>${sub}</small>${tag ? `<em>${tag}</em>` : ''}</span></button>`;
  const noticeKey = () => { const t = tourOf(HOUSE); return giftsDue().map(giftId).join() + '|' + newsDue().map(n => n.id).join() + '|' + (t && (winCleared(t) || (t.status === 'done' && Date.now() >= winEnds(t))) ? 1 : 0); };
  function noticeBox() {
    loadGifts();
    gifts.drawn = noticeKey(); // what is on screen: loadGifts draws it again once that has changed, a date gone by included
    const n = giftsDue().length, rows = [];
    if (n) rows.push(nrow('gift', giftSvg, n === 1 ? 'You have a gift' : `You have ${n} gifts`, 'Tap to open', '', openGift));
    for (const x of newsDue()) rows.push(nrow('', x.ico, x.title, x.line, '', x.show));
    const h = tourOf(HOUSE), t = tourneyRow(), beach = t && tourSun(h) && h.status !== 'done'; if (t) rows.push(t);
    return rows.length ? `<div class="gsec tsec">${rows.map(r => `<div class="nbox${beach && r === t ? ' beachy' : holiday() ? ' xmas' : summery() ? ' june' : ''}">${r}</div>`).join('')}</div>` : ''; // each one a button of its own (Ruston, Dec 23)
  }
  // ---------- Games tab: the signed-in home screen ----------
  // A small title bar (name and coins), one New duel button, the tournament, then your games sorted into
  // what needs you, what is waiting on them, what you sent, what has gone quiet and what is finished.
  // Everything else (the Tavern, ranks, your profile and settings) lives in the tab bar at the bottom.
  const STALE_MS = 2 * 864e5; // a link game nobody joined for 2 days has gone quiet
  const FIN_SHOW = 3; // finished games shown before "Show more"
  const hideKey = () => 'pkm-hidden-' + (ACCT.uid() || '');
  function hiddenGames() { return store.get(hideKey()) || []; }
  function hideGames(ids) { store.set(hideKey(), hiddenGames().concat(ids).slice(-300)); }
  // A saved game's row is dealt again on a rematch, so "Clear" hides one finished game (row id plus that game's gid),
  // never the row: the rematch on it shows again (Dec 13 bug: a cleared game hid every later rematch with that player).
  function hideKeyOf(g) { return g.id + ':' + ((g.meta && g.meta.gid) || g.updated_at); }
  function isHidden(g, hid) { return g.status === 'over' && hid.includes(hideKeyOf(g)); }
  // pinned games (Dec 11): a pin button on each game in play keeps that game in the desktop menu whether or not it is my move.
  // Kept on this device, per account. A pinned game that ends or disappears simply drops out of the menu.
  const PINNED_MAX = 5;
  const pinKey = () => 'pkm-pinned-' + (ACCT.uid() || '');
  function pinnedIds() { return store.get(pinKey()) || []; }
  function isPinned(id) { return pinnedIds().includes(id); }
  const PIN_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="currentColor" d="M15.6 2.3a1 1 0 0 0-1.5.2L10.6 7.6 6.3 8.4a1 1 0 0 0-.5 1.7l3.3 3.3-5.4 6.9a.6.6 0 0 0 .9.9l6.9-5.4 3.3 3.3a1 1 0 0 0 1.7-.5l.8-4.3 5.1-3.5a1 1 0 0 0 .2-1.5z"/></svg>';
  function togglePin(id) {
    let ids = pinnedIds();
    if (ids.includes(id)) ids = ids.filter(x => x !== id);
    else {
      // games that have ended or gone make room first
      if (cloud.list) ids = ids.filter(x => cloud.list.some(g => g.id === x && g.status === 'active'));
      if (ids.length >= PINNED_MAX) return toast(`You can pin up to ${PINNED_MAX} games. Unpin one first.`);
      ids.push(id);
    }
    store.set(pinKey(), ids);
    document.querySelectorAll('.gpin').forEach(b => { const o = ids.includes(b.dataset.gid); b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); b.title = o ? 'Unpin from the menu bar' : 'Pin to the menu bar'; });
    pinsPaint();
  }
  // the row with its pin button on the right (desktop only, since only the desktop menu shows pins)
  function pinWrap(g, row) {
    if (!desk() || g.status !== 'active') return row;
    const o = isPinned(g.id);
    return `<div class="growp">${row}<button class="gpin${o ? ' on' : ''}" data-gid="${esc(g.id)}" aria-pressed="${o}" aria-label="Pin this game to the menu bar" title="${o ? 'Unpin from the menu bar' : 'Pin to the menu bar'}" ${on(() => togglePin(g.id))}>${PIN_SVG}</button></div>`;
  }
  function gameRow(g) {
    const seat = gameSeat(g), opp = seat ? g.host_name : g.guest_name, mine = myMove(g);
    if (chalIn(g)) return `<div class="opt on chal">⚔️ ${esc(g.host_name)} challenged you
      <small>${gameName(g)} · ${ago(g.created_at)} · ${chalExpires(g)}</small>
      <div class="pair"><button class="btn" ${on(() => acceptChallenge(g))}>Accept</button><button class="btn ghost" ${on(() => dropChallenge(g))}>Decline</button></div></div>`;
    if (isChal(g)) return `<button class="opt grow" ${on(() => showChallenge(g))}>vs ${esc(g.guest_name)}
      <small>⚔️ Challenge sent · ${gameName(g)} · ${chalExpires(g)}</small></button>`;
    if (g.status === 'waiting') return `<div class="opt grow wrow"><span>New game<small>Invite link · code ${esc(g.code)} · ${ago(g.updated_at)}</small></span>
      <span class="wact"><button class="dbtn" ${on(() => openGame(g.id))}>Open</button><button class="dbtn" ${on(() => cancelWaiting(g))}>Cancel</button></span></div>`;
    const what = g.status === 'over' ? (g.winner === seat ? '🏆 You won' : 'You lost')
      : mine ? (g.turn_no ? '▶ Your turn' : '▶ Ready to start') : tooSoon(g) ? opensText(g) : g.waiting_on == null ? 'Starting…' : 'Their turn';
    const oppId = seat ? g.host : g.guest;
    const counts = g.status === 'active' && !g.tourney && oppId && !(g.meta && g.meta.unranked) ? gameCounts(oppId, g.meta && g.meta.gid, beganAt(g.meta, g)) : null;
    const rkTag = counts == null ? '' : counts ? ' · 🏆 Ranked' : ' · Friendly';
    return pinWrap(g, `<button class="opt grow ${mine ? 'on' : ''} ${g.status === 'over' ? 'done' : ''}" ${on(() => openGame(g.id))}>${g.tourney ? tourIco(g) + ' ' : ''}${opp ? 'vs ' + esc(opp) : 'New game'}
      <small>${g.tourney ? tourWhat(g) + ' · ' : ''}${what}${rkTag}${tooSoon(g) ? '' : ' · ' + ago(g.updated_at)}</small></button>`);
  }
  function cancelWaiting(g) {
    ACCT.gameDelete(g.id).then(() => { toast('Game cancelled.'); if (cloud.list) cloud.list = cloud.list.filter(x => x.id !== g.id); render(); loadGames(true); }, e => toast(e.message));
  }
  function gameGroups() {
    const hid = hiddenGames(), now = Date.now();
    const list = (cloud.list || []).filter(g => (!isChal(g) || chalOpen(g)) && !isHidden(g, hid));
    const quiet = g => g.status === 'waiting' && now - new Date(g.updated_at).getTime() > STALE_MS;
    const by = (a, b) => new Date(b.updated_at) - new Date(a.updated_at);
    return {
      needs: list.filter(g => chalIn(g) || myMove(g)).sort((a, b) => (chalIn(b) ? 1 : 0) - (chalIn(a) ? 1 : 0) || by(a, b)),
      theirs: list.filter(g => g.status === 'active' && !myMove(g) && !tooSoon(g)).sort(by),
      soon: list.filter(tooSoon).sort((a, b) => new Date(a.opens) - new Date(b.opens)),
      sent: list.filter(g => chalOut(g) || (g.status === 'waiting' && !quiet(g))).sort(by),
      quiet: list.filter(quiet).sort(by),
      done: list.filter(g => g.status === 'over').sort(by),
    };
  }
  function gSection(title, rows, extra) {
    return rows.length ? `<div class="gsec"><h4>${title}<span class="gcount">${rows.length}</span>${extra || ''}</h4>${rows.map(gameRow).join('')}</div>` : '';
  }
  function renderGamesTab() {
    loadGames(); loadTourney(false, HOUSE); loadHosted();
    const res = resumables(), G = gameGroups();
    const fin = G.done.slice(0, app.finAll ? G.done.length : FIN_SHOW);
    const any = G.needs.length + G.theirs.length + G.soon.length + G.sent.length + G.quiet.length + G.done.length;
    const coins = shop.w && shop.uid === ACCT.uid() ? num(shop.w.coins) : '…';
    const finExtra = `<button class="glink" ${on(() => { hideGames(G.done.map(hideKeyOf)); app.finAll = false; render(); toast('Finished games cleared.'); })}>Clear</button>`;
    const dk = desk(); // desktop: Play and the tournament on the left, your games on the right
    $('#app').innerHTML = `<div class="lobby gtab">${dk ? '<div class="gleft">' : ''}
      <div class="gtop"><h1 class="logo mini">Motley52</h1>${infoDot()}<button class="coinpill" aria-label="Your wallet" ${on(() => showWallet())}><span class="wbag">💰</span>🪙 <span class="gcoinn">${coins}</span></button></div>
      <button class="btn newduel" ${on(() => showPlay())}>⚔️ Play${G.needs.length ? `<small>${G.needs.length} ${G.needs.length === 1 ? 'game needs' : 'games need'} you</small>` : '<small>find a match, challenge a friend, or practice</small>'}</button>
      ${dk ? noticeBox() + hostedTiles() : ''}${dk ? `${installBtn()}${pushBtn()}</div><div class="gright"><h3 class="ghead">Your games</h3>` : ''}
      ${res.length ? `<div class="gsec"><h4>On this device</h4>${res.map(r => `<button class="opt grow on" ${on(r.run)}>${esc(r.label)}<small>${esc(r.sub || 'Game in progress')}</small></button>`).join('')}</div>` : ''}
      ${dk ? '' : noticeBox() + hostedTiles()}
      ${cloud.list ? '' : '<p class="muted">Loading your games…</p>'}
      ${gSection('Needs you', G.needs)}
      <div id="gaunts">${gauntRows()}</div>
      ${gSection('Waiting on them', G.theirs)}
      ${gSection('Coming up', G.soon)}
      ${gSection('Sent', G.sent)}
      ${gSection('Gone quiet', G.quiet, '<span class="gnote">nobody joined</span>')}
      ${G.done.length ? `<div class="gsec done"><h4>Finished<span class="gcount">${G.done.length}</span>${finExtra}</h4>${fin.map(gameRow).join('')}
        ${G.done.length > FIN_SHOW ? `<button class="glink more" ${on(() => { app.finAll = !app.finAll; render(); })}>${app.finAll ? 'Show fewer' : `Show ${G.done.length - FIN_SHOW} more`}</button>` : ''}</div>` : ''}
      ${cloud.list && !any ? `<div class="gempty"><p>No games yet.</p><button class="link" ${on(showTeach)}>New? Learn to play</button></div>` : ''}
      ${dk ? '</div>' : `${installBtn()}${pushBtn()}`}
      <button class="btn alt teachbtn" ${on(showTeach)}>📜 Teach me to play</button>
      <button class="btn alt fbbtn" ${on(showFeedback)}>💬 Send feedback</button>
      <button class="btn alt infobtn" ${on(() => openInfo())}>🃏 Game Info</button>
    </div>`;
    withNav();
    if (!app.newsTm && (needsTour() || giftDue())) maybeNews();
    if (CR && !shop.w) loadWallet().then(w => { document.querySelectorAll('.gcoinn').forEach(el => { el.textContent = num(w.coins); }); loadHosted(); }, () => { });
  }

  // ---------- tab bar ----------
  // Shown on every page outside a game once you are signed in: Games, the Tavern, Ranks and You.
  // It sits at the end of #app and sticks to the bottom of the screen (in the Tavern it is the last row of the room).
  // Game Info (everything about how the game works) is a page of its own, opened from the Games tab, so Games stays lit there
  const INFO_PAGES = ['learn', 'rules', 'characters', 'activities'];
  function tabOf(page) { return !page || page === 'tourney' || page === 'tourneys' || INFO_PAGES.includes(page) ? 'games' : page === 'tavern' ? 'tavern' : page === 'you' || page === 'mint' ? 'you' : 'ranks'; }
  // also on the "Your room code" screen of a saved game that is still waiting for a friend (nothing to lose by leaving it)
  function waitRoom() { return app.mode === 'cloud' && !app.view; }
  function navOn() { return signedIn() && (!app.mode || waitRoom()); }
  function navDots() { return { games: myTurnCount(), tavern: tavCalls() + duelsWaiting(), you: frIn() + mintDotN() }; }
  // a quick way to Game Info, just left of the coins: at the top of Games on a phone, in the menu on a computer (Ruston, Dec 30)
  const infoDot = () => `<button class="infodot" aria-label="Game Info" title="Game Info" ${on(() => openInfo())}><span>i</span></button>`;
  function navHtml(inGame) {
    if (!(inGame ? signedIn() : navOn())) return '';
    const cur = inGame ? null : waitRoom() ? 'games' : tabOf(app.page), d = navDots(), dk = desk();
    const ico = { games: '⚔️', tavern: cosmic() ? '🍸' : '🍺', ranks: trophyIco(), you: '🛡️' };
    const tabs = [['games', 'Games'], ['tavern', barTxt('Tavern')], ['ranks', 'Ranks']].concat(dk ? [] : [['you', 'You']]);
    // desktop: You sits at the far right as your crest, name and coins; a click on any of it opens your profile
    const me = dk ? ACCT.uid() : null, prof = dk ? { id: me, username: ACCT.profile.username, crest: ACCT.profile.crest } : null;
    const meBtn = dk ? `<button class="tab navme ${cur === 'you' ? 'on' : ''}" data-tab="you" aria-label="Your profile" ${on(() => navGo('you'))}>${crestOf(prof, 30)}<span class="nmn">${esc(prof.username)}</span><span class="nmc" role="button" title="Your wallet" aria-label="Your wallet" ${on(() => showWallet())}><span class="wbag">💰</span>🪙 <span class="gcoinn">${shop.w && shop.uid === me ? num(shop.w.coins) : '…'}</span></span><i class="tdot${d.you ? '' : ' hidden'}">${d.you > 9 ? '9+' : d.you || ''}</i></button>` : '';
    // desktop: the name on the left goes to the Games tab, which is the home screen
    const logo = dk ? `<button class="navlogo" title="Games" aria-label="Motley52, go to Games" ${on(() => navGo('games'))}>Motley52</button>` : '';
    return `<nav class="tabbar${inGame ? ' ingame' : ''}">${logo}${tabs.map(([k, label]) =>
      `<button class="tab ${cur === k ? 'on' : ''}" data-tab="${k}" aria-label="${label}" ${on(() => navGo(k))}><span class="ti"><span class="tic">${ico[k]}</span><i class="tdot${d[k] ? '' : ' hidden'}">${d[k] > 9 ? '9+' : d[k] || ''}</i></span><span class="tl">${label}</span></button>`).join('')}${dk ? `<span class="navpins">${navPins()}</span>` : ''}${dk && !inGame ? infoDot() : ''}${meBtn}</nav>`;
  }
  // desktop: every game waiting on my move is pinned in the menu just left of my crest, as the opponent's crest (Dec 9).
  // Games I pinned myself come first and stay put whoever's move it is (Dec 11): gold and pulsing on my move, quiet otherwise.
  // The game on screen is left out unless I pinned it. Unpinned: longest waiting first; past 5 a "+N" pin opens the Games tab.
  const PIN_MAX = 5;
  function pinGames() {
    if (!signedIn() || !cloud.list) return [];
    const ids = pinnedIds();
    return cloud.list.filter(g => myMove(g) && !ids.includes(g.id) && !(app.mode && g.id === cloud.id))
      .sort((a, b) => new Date(a.updated_at) - new Date(b.updated_at));
  }
  function keptGames() {
    if (!signedIn() || !cloud.list) return [];
    return pinnedIds().map(id => cloud.list.find(g => g.id === id)).filter(g => g && g.status === 'active');
  }
  function navPins() {
    const kept = keptGames(), list = pinGames();
    if (!kept.length && !list.length) return '';
    const shown = list.length > PIN_MAX ? list.slice(0, PIN_MAX - 1) : list, more = list.length - shown.length;
    const pin = (g, keep) => {
      const seat = gameSeat(g), oppId = seat ? g.host : g.guest, name = (seat ? g.host_name : g.guest_name) || 'a friend';
      const p = oppId ? profOf(oppId) : null, mine = myMove(g), here = !!app.mode && g.id === cloud.id;
      const face = p ? crestOf(p, 30) : `<span class="npi">${esc(name.trim().charAt(0).toUpperCase() || '?')}</span>`;
      const state = here ? 'On screen now' : mine ? `Your move · waiting ${ago(g.updated_at).replace(' ago', '')}` : tooSoon(g) ? opensText(g) : g.waiting_on == null ? 'Starting…' : `Their turn · ${ago(g.updated_at)}`;
      const tip = keep ? `Pinned · vs ${name}${g.tourney ? ' · Tournament' : ''} · ${state}` : `Your move vs ${name}${g.tourney ? ' · Tournament' : ''} · waiting ${ago(g.updated_at).replace(' ago', '')}`;
      return `<button class="npin${keep ? ' kept' : ''}${keep && !(mine && !here) ? ' idle' : ''}${here ? ' here' : ''}" data-gid="${esc(g.id)}" title="${esc(tip)}" aria-label="${esc(tip)}" ${on(() => { if (!(app.mode && g.id === cloud.id)) pinGo(g.id); })}>${face}${g.tourney ? '<i class="npt">🎄</i>' : ''}${keep ? `<i class="npk">${PIN_SVG}</i>` : ''}</button>`;
    };
    return kept.map(g => pin(g, true)).join('') + shown.map(g => pin(g, false)).join('')
      + (more ? `<button class="npin npmore" title="${more} more games waiting on your move" ${on(() => navGo('games'))}>+${more}</button>` : '');
  }
  function pinsPaint() { document.querySelectorAll('.tabbar .navpins').forEach(el => { const h = navPins(); if (el.innerHTML !== h) el.innerHTML = h; }); }
  // jump straight into that game; a live room on screen would close for both players, so that asks first
  function pinGo(id) {
    if (!app.mode) { toast('Opening game…'); return openGame(id); }
    if (app.mode === 'host' || app.mode === 'guest') {
      return openSheet(`<h3>Leave this game?</h3><p>This is a live room: leaving ends it for both of you.</p>
        <div class="pair"><button class="btn" ${son(() => { closeSheet(); leave(); openGame(id); })}>Leave</button><button class="btn ghost" ${son(closeSheet)}>Stay</button></div>`);
    }
    switchGame(id);
  }
  // a tab from inside a game (desktop keeps the menu on the board): a saved game is simply left, it waits on the Games tab;
  // a live room would close for both players, so that asks first
  function navGo(k) {
    if (!app.mode) return goTab(k);
    if (app.mode === 'host' || app.mode === 'guest') {
      return openSheet(`<h3>Leave this game?</h3><p>This is a live room: leaving ends it for both of you.</p>
        <div class="pair"><button class="btn" ${son(() => { closeSheet(); leave(); goTab(k); })}>Leave</button><button class="btn ghost" ${son(closeSheet)}>Stay</button></div>`);
    }
    leave(); goTab(k);
  }
  // joining the room here makes the Tavern tab's count work from the first page, not only after a visit (Dec 16)
  function withNav() { if (signedIn()) { tavernRoom(); loadMintDots(); } const h = navHtml(); if (h) $('#app').insertAdjacentHTML('beforeend', h); navCoins(); deskEven(); }
  // desktop: every character box (and every Activity card box) as tall as the tallest one, so the grid lines up
  // desktop game: when the window is too short for the whole board (a laptop browser with its tabs and address bar),
  // the two sides and the middle strip shrink together, down to 80%, so nothing needs scrolling (Dec 9)
  function boardFit() {
    const b = document.querySelector('#app .dgame .board'); if (!b) return;
    b.style.zoom = ''; b.style.removeProperty('--bz');
    let z = 1;
    const over = document.scrollingElement.scrollHeight - innerHeight, h = b.offsetHeight;
    if (over > 0 && h) { z = Math.max(.8, (h - over - 2) / h); b.style.zoom = z.toFixed(3); }
    // Dec 12: the board is narrower now (its left edge lines up with the logo), so on a tall window the full-size cards can be
    // a touch too wide for it: the board shrinks a few percent more until the Arena card and the Bench fit across
    let fit = 1;
    b.querySelectorAll('.arena-row').forEach(r => { if (r.scrollWidth > r.clientWidth + 1) fit = Math.min(fit, r.clientWidth / r.scrollWidth); });
    if (fit < 1) { z = Math.floor(z * fit * 1000 - 1) / 1000; b.style.zoom = z.toFixed(3); }
    if (z < 1) b.style.setProperty('--bz', z.toFixed(3)); // the middle strip uses it to keep the game log its old width
  }
  { let ft = 0; addEventListener('resize', () => { clearTimeout(ft); ft = setTimeout(() => { if (app.mode && desk()) boardFit(); }, 120); }); }
  function deskEven() {
    const boxes = [...document.querySelectorAll('#app .library .detail > .rost')];
    boxes.forEach(b => { b.style.minHeight = ''; });
    if (!desk() || !boxes.length) return;
    const h = Math.max(...boxes.map(b => b.offsetHeight));
    boxes.forEach(b => { b.style.minHeight = h + 'px'; });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(deskEven);
  { let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(deskEven, 150); }); }
  // the coins in the desktop menu fill in once the wallet has loaded
  function navCoins() {
    if (!desk() || !CR || !signedIn() || (shop.w && shop.uid === ACCT.uid())) return;
    loadWallet().then(w => document.querySelectorAll('.gcoinn').forEach(el => { el.textContent = num(w.coins); }), () => { });
  }
  // keep the little numbers on the tabs current without redrawing the page
  function navPaint() {
    const d = navDots();
    document.querySelectorAll('.tabbar .tab').forEach(b => { const n = d[b.dataset.tab], i = b.querySelector('.tdot'); if (!i) return; i.classList.toggle('hidden', !n); i.textContent = n > 9 ? '9+' : n || ''; });
    pinsPaint();
  }
  function goTab(k) {
    closeSheet();
    if (waitRoom()) { app.page = null; leave(); if (k === 'games') return; } // the game stays saved on the Games tab
    if (k === 'games') { if (app.page) setPage(null, true); else window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (k === 'tavern') return openTavern();
    if (k === 'ranks') return setPage('ranks', true);
    setPage('you', true);
  }

  // ---------- Add to home screen ----------
  // Android and desktop Chrome/Edge hand us an install prompt to fire from a tap. iPhones never do,
  // so there the button explains the Share menu. Hidden once the game is running as an installed app.
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (!app.mode && !app.page) refreshLobby(); });
  window.addEventListener('appinstalled', () => { installEvt = null; if (!app.mode && !app.page) refreshLobby(); });
  function isInstalled() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function isIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function installBtn() {
    if (isInstalled() || desk()) return ''; // no Get the app button on a computer (Dec 9): the home screen app is for phones
    const touch = isIOS() || /Android/i.test(navigator.userAgent);
    if (!installEvt && !touch) return '';
    return `<div class="install"><button class="btn alt" ${on(doInstall)}>Get the app<small>no app store required</small></button></div>`;
  }
  // The "Get the app" sheet: a jest first (there is no app store app), then how to add it to the home screen.
  // Where the browser hands us an install prompt, the sheet's button fires it; elsewhere it lists the steps.
  function doInstall() {
    const prompt = () => { const e = installEvt; installEvt = null; closeSheet(); if (!e) return; e.prompt(); if (e.userChoice) e.userChoice.then(() => { if (!app.mode && !app.page) refreshLobby(); }); };
    const steps = isIOS()
      ? ['Tap the <b>Share</b> button (the square with an arrow pointing up). In Safari it is at the bottom of the screen; in Chrome it is at the top right.', 'Scroll down and tap <b>Add to Home Screen</b>.', 'Tap <b>Add</b>. Motley52 is now on your home screen.']
      : ['Open your browser menu (the three dots).', 'Tap <b>Add to Home screen</b> or <b>Install app</b>.', 'Tap <b>Add</b> or <b>Install</b>. Motley52 is now on your home screen.'];
    openSheet(`<h3>'Tis but a jest!</h3>
      <p>There is no app. You will not find Motley52 in any app store, for we are a motley crew, and the mainstream is no place for the likes of us.</p>
      <h3 class="instead">Add to Homescreen Instead 🤌</h3>
      <p>Fear not, traveler. Your home screen will take us in. Add Motley52 there and it opens full screen, just like a proper app, with no store and no gatekeepers.</p>
      ${installEvt ? `<button class="btn" ${son(prompt)}>Add to home screen</button>` : `<ol class="steps">${steps.map(x => `<li>${x}</li>`).join('')}</ol>`}
      <p class="muted">You will sign in once more the first time you open it from the home screen.</p>
      <button class="btn ghost" ${son(closeSheet)}>Close</button>`);
  }

  // ---------- phones ----------
  // Phones play in the browser like computers do (Ruston, Dec 31; from Dec 8 to 31 the game ran only from the home screen there).
  // The home screen app is offered, never required: on the front page, the Games tab, while waiting for a friend and after a duel.
  function isPhone() { return isIOS() || /Android/i.test(navigator.userAgent); }
  function phoneWeb() { return isPhone() && !isInstalled(); }
  // the offer beside a duel: on an iPhone the turn alerts work only from the home screen, so that is the reason it gives
  function homeNudge() {
    if (!phoneWeb() || inAppBrowser()) return '';
    return `<button class="btn alt homenudge" ${on(doInstall)}>Know when it’s your turn<small>Add Motley52 to your home screen for turn alerts</small></button>`;
  }
  // ---------- desktop layout ----------
  // A wide screen with a mouse gets the desktop layout: the game spreads out with a side panel for the log
  // and chat, full cards on the Bench, and keyboard shortcuts. Phones and tablets keep the phone layout.
  const DESK_MQ = window.matchMedia ? matchMedia('(min-width: 1100px) and (min-height: 600px) and (hover: hover) and (pointer: fine)') : null;
  function desk() { return !!(DESK_MQ && DESK_MQ.matches) && !isPhone(); }
  function deskMark() { document.documentElement.classList.toggle('desk', desk()); }
  deskMark();
  if (DESK_MQ) { const f = () => { deskMark(); render(); }; if (DESK_MQ.addEventListener) DESK_MQ.addEventListener('change', f); else if (DESK_MQ.addListener) DESK_MQ.addListener(f); }
  function inAppBrowser() { return /FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly|Snapchat|LinkedInApp/i.test(navigator.userAgent); }
  const SHARE_ICO = '<svg class="lkico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M5 11v9h14v-9"/></svg>';
  // the steps for this phone and browser, on the landing page. tap: what the Install button does
  function lockHow(tap) {
    const ios = isIOS(), ua = navigator.userAgent, safari = ios && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) && !inAppBrowser();
    const step = (n, t) => `<li><span class="lknum">${n}</span><span>${t}</span></li>`;
    let how;
    if (app.lockAdded) how = '<div class="lkbox"><b>Added!</b> Open Motley52 from your home screen to play.</div>';
    else if (inAppBrowser()) how = `<div class="lkbox">You opened this inside another app, which can't add Motley52 to your home screen.
      Tap its menu (<b>•••</b> or <b>⋮</b>) and choose <b>Open in browser</b>${ios ? ' or <b>Open in Safari</b>' : ''}, then follow the steps there.</div>`;
    else if (!ios && installEvt) how = `<button class="btn lkinstall" ${tap}>Install Motley52</button>
      <p class="lksmall lkc">One tap. It opens as its own app.</p>`;
    else if (ios) how = `<div class="lkbox"><div class="lkhead">Add it in 3 taps</div><ol class="lksteps">
      ${step(1, safari ? `Tap <b>Share</b> ${SHARE_ICO} at the bottom of Safari. On newer iPhones, tap <b>•••</b> first.`
        : /CriOS/.test(ua) ? `Tap <b>Share</b> ${SHARE_ICO} at the top right of Chrome.` : `Open your browser's <b>Share</b> menu ${SHARE_ICO}.`)}
      ${step(2, 'Scroll down and tap <b>Add to Home Screen</b>.')}
      ${step(3, 'Tap <b>Add</b>, then open Motley52 from your home screen.')}</ol></div>`;
    else how = `<div class="lkbox"><div class="lkhead">Add it in 3 taps</div><ol class="lksteps">
      ${step(1, 'Open your browser menu (the three dots <b>⋮</b>).')}
      ${step(2, 'Tap <b>Add to Home screen</b> or <b>Install app</b>.')}
      ${step(3, 'Tap <b>Add</b> or <b>Install</b>, then open Motley52 from your home screen.')}</ol></div>`;
    return { how, safari };
  }
  // ---------- the landing page (landing.js) ----------
  // Shown at the plain address to a visitor who isn't signed in, on a computer or a phone. ?decks=1 shows it to anyone, at the decks.
  // Never in the home screen app, a game, or behind a link that opens something.
  const LAND_OK = /^(decks|web|utm_\w+|fbclid|gclid|ref)$/;
  function landDue() {
    if (!window.MOTLEY_LAND || app.mode || app.page || isInstalled()) return false;
    const q = params(); if ([...q.keys()].some(k => !LAND_OK.test(k))) return false;
    if (ACCT.recovery || ACCT.linkError || /access_token|error|type=/.test(location.hash)) return false; // a password reset or sign-in is being finished
    if (q.get('decks')) return true;
    if (!ACCT.enabled || ACCT.user) return false;
    if (ACCT.returning && !ACCT.ready) return false; // coming back from Google: the account is on its way
    return savedLogin() ? ACCT.ready && !ACCT.offline : true; // a login on this device: wait for the account, so a player never sees this page flash by
  }
  function savedLogin() { try { return Object.keys(localStorage).some(k => /^sb-.*-auth-token/.test(k)); } catch (e) { return false; } }
  function renderLand() {
    const phone = phoneWeb(), inGame = signedIn();
    if (!inGame) stepIn(params().get('ref') === 'dare' ? 'dare' : 'page');
    MOTLEY_LAND.show($('#app'), {
      phone, signedIn: inGame, battle: !!tryLeft(), tryIt: () => startTry(), duel: () => duelFriend(), decks: !!params().get('decks'), how: phone ? lockHow('data-l="install"').how : '',
      play: () => inGame ? location.assign(location.pathname) : needAcct(() => showPlay(), 'play'),
      sign: () => showAuth('in'), install: lockInstall, video: showLandVideo,
      list: (msg, ctx) => ACCT.feedback(msg, '', ctx),
      sheet: h => { openSheet(h); return $('#sheet .sheet-panel'); }, shut: closeSheet,
    });
  }
  // ---------- step counts (section 62 of schema.sql) ----------
  // How far newcomers get: front page, first battle, account, duel. Each step is counted once per device, as a number for the day
  // and nothing about who. Only devices that came in by the front page, a dare or an invite count, so today's players stay out of it.
  // On an iPhone the home screen app keeps its own storage, so what happens there counts as 'home' and no further.
  const stepRec = () => store.get('pkm-steps');
  function stepSend(k, src) { if (ACCT.step && !navigator.webdriver) ACCT.step(k, src, isPhone()); }
  function stepIn(src) { if (stepRec() || store.get('pkm-name')) return; store.set('pkm-steps', { src, did: ['visit'] }); stepSend('visit', src); }
  function step(k) {
    const r = stepRec(); if (!r || !r.did || r.did.includes(k)) return;
    r.did.push(k); store.set('pkm-steps', r); stepSend(k, r.src);
  }
  function stepsNow() { // looked at whenever the screen is drawn
    const r = stepRec();
    if (isInstalled()) { if (r) step('home'); else if (!store.get('pkm-name')) { store.set('pkm-steps', { src: 'home', did: ['home'] }); stepSend('home', 'home'); } }
    if (!r || r.src === 'home') return;
    // an account made in the last hour is new; signing in to an old one is not a sign-up, and that device stops counting
    if (signedIn() && !r.did.includes('signup')) {
      if (Date.now() - Date.parse(ACCT.profile.created_at || 0) < 36e5) step('signup'); else { store.set('pkm-steps', { src: 'home', did: ['home'] }); return; }
    }
    const v = app.view;
    if (app.mode === 'cloud' && v && !isReg(cloudOpp())) { step('duel'); if (v.phase === 'over') step('duel_done'); }
    if (app.guest && v && v.phase === 'over') step('fight_done');
  }
  // ---------- the first battle: against the computer, no account, phone browsers included (Dec 31) ----------
  // Three Players a side, so it is over in a few minutes, and nothing to pick: the visitor always gets the War Orc the page promised.
  // The rest come from TRY_CREW, Players whose cards read easily. It is an ordinary game vs computer otherwise, saved on this device.
  // At the end it offers a friend to fight (a free account, then a link to send).
  const TRY_CREW = ['zombie_cat_herd', 'frogzilla', 'village_idiot', 'jester', 'stressed_mom', 'goblin', 'minotaur', 'good_king', 'snapping_turtle', 'barbarian'];
  function tryLeft() { const s = store.get('pkm-solo'); return s && s.guest && s.mode === 'cpu' && s.state && s.state.phase !== 'over' ? s : null; }
  function startTry(fresh) {
    const s = !fresh && tryLeft();
    app.guest = true; step('fight');
    if (s) { resumeSolo(s); window.scrollTo(0, 0); return; }
    let st;
    if (fresh) { // "Fight the computer again": a crew by luck, and you choose who fights first
      const c = TRY_CREW.slice(); for (let i = c.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [c[i], c[j]] = [c[j], c[i]]; }
      st = E.newGame(['Challenger', 'Computer'], Math.random, { teams: 'pick3', xmas: false });
      E.apply(st, 0, { type: 'draftTeam', cids: ['orc', c[0], c[1]] }); E.apply(st, 1, { type: 'draftTeam', cids: c.slice(2, 5) });
      st.log = ['Another battle! Three Players a side, last crew standing wins.', 'Each side picks who fights first.'];
    } else st = demoDeal();
    app.box = null; endHold(); app.prev = null; app.seenEvent = 0; app.seenCoin = 0; app.seenPick = 0; app.seenPeek = 0; app.logPrev = null; app.cues = [];
    if (st.demo) app.seenCoin = null; // no coin to watch: the computer always goes first in this one
    app.xmasTest = false; app.mode = 'cpu'; app.seat = 0; app.state = st; cpuView(); window.scrollTo(0, 0);
    if (!fresh) openSheet(`<div class="trysheet"><h3>You got the orc</h3>
      <p>Knock out all three of the computer’s Players before it gets yours.</p>
      <ol><li><b>Draw</b> a card.</li><li><b>Drag</b> a card onto one of your Players to power up its attacks.</li><li><b>Attack</b> when the button lights up.</li></ol>
      <p class="trystuck">Stuck? Tap <b>💡 Show me</b>. It points at your next move. Tap it again and it makes the move for you.</p>
      <button class="btn" ${son(closeSheet)}>Let’s fight</button></div>`);
  }
  // ---------- Show me: the first battle's helper (Ruston, Jan 1 2027) ----------
  // A button where the chat button would be, in battles played without an account. One push points at a good next move: a hand
  // drags the card across, or taps the button to press. A second push, or "Do it for me" in the bubble, makes the move.
  // The first battle from the front page is the same every time (demoDeal): the same crews, hands and first draws, the War Orc
  // already in the Arena, and the computer's first two turns written down. So the first pushes teach, in order: draw, attach,
  // attack, then on the next turn retreat and bring someone in, power him up, attack. After those lessons, and in "Fight the
  // computer again", it suggests what the computer player would do in your seat (ai.js).
  // On your second turn the helper also points at the game log once, by itself: "Can't figure out what's going on? Read the game log!"
  // Nothing here touches the rules: a move made for you goes through act() like a tap. The lessons done are kept in the saved
  // battle (state.demo.did), so leaving and coming back carries on where it was.
  const DEMO = { me: ['orc', 'barbarian', 'stressed_mom'], cpu: ['white_wizard', 'zombie_cat_herd', 'snapping_turtle'],
    hand: ['KC', 'QC', '5H', '9D'], cpuHand: ['JS', '9S', '4D', '6H'],
    draws: ['3D', '8C', '2S', '7C'], // the top of the draw pile, in the order drawn: computer, you, computer, you
    acts: ['potion', 'chest'] };
  // The numbers this deal is built on (tests/run.js plays it): the orc's Club Smash leaves White Wizard on 50 of 90, Staff of Power
  // takes the orc to 50 of 110, and Barbarian's Axe Swing with War Drums (40 + 10) is exactly the knockout on your second turn.
  function demoDeal() {
    const st = E.newGame(['Challenger', 'Computer'], Math.random, { teams: 'pick3', xmas: false });
    E.apply(st, 0, { type: 'draftTeam', cids: DEMO.me }); E.apply(st, 1, { type: 'draftTeam', cids: DEMO.cpu });
    const P = st.players[0], O = st.players[1];
    const all = [...st.deck, ...P.hand, ...O.hand], take = k => all.splice(all.findIndex(c => c.r + c.s === k), 1)[0];
    P.hand = DEMO.hand.map(take); O.hand = DEMO.cpuHand.map(take);
    const top = DEMO.draws.map(take); st.deck = [...all, ...top.reverse()]; // cards are drawn from the end
    const acts = [...st.actDeck, ...P.acts], takeAct = k => acts.splice(acts.findIndex(x => x.k === k), 1)[0];
    P.acts = DEMO.acts.map(takeAct); st.actDeck = acts;
    const iid = (W, cid) => Object.keys(W.chars).find(i => E.def(W.chars[i]).id === cid), ww = iid(O, DEMO.cpu[0]), card = k => O.hand.find(c => c.r + c.s === k).id;
    st.log = ['Your first battle! Three Players a side, last crew standing wins.'];
    const tails = () => 0.99; // the computer goes first, so your first turn has an attack in it
    E.apply(st, 0, { type: 'setupPick', iid: iid(P, 'orc') }, tails); E.apply(st, 1, { type: 'setupPick', iid: ww }, tails);
    st.log = st.log.map(l => /^Coin flip: /.test(l) ? 'The computer goes first, so it can\u2019t attack on its first turn.' : l);
    st.demo = { did: {}, cpu: [{ type: 'draw' }, { type: 'attach', iid: ww, cardId: card('JS') }, { type: 'endTurn' },
      { type: 'draw' }, { type: 'attach', iid: ww, cardId: card('9S') }, { type: 'attack', idx: 1 }] };
    return st;
  }
  const coach = { tip: null, sig: '', raf: 0, t0: 0, nudgeTm: 0, logTm: 0 };
  function coachOn(v) { return !!(app.guest && app.mode === 'cpu' && app.state && v && v.phase === 'play'); }
  function coachBtn(v) { return coachOn(v) ? `<button class="saybtn coachbtn" id="coachbtn" title="Show me what to do next" aria-label="Show me what to do next" ${on(coachPush)}>💡<small>Show me</small></button>` : ''; }
  const coachSig = () => { const s = app.state; return s ? [s.phase, s.turnNo, s.turn, s.log.length, s.pending.length, s.t && s.t.drawn, s.t && s.t.playUsed, s.players[0].hand.length, s.players[0].acts.length].join('|') : ''; };
  // which lessons are behind us, whoever made the move (looked at after every move)
  function coachMark() {
    const st = app.state, d = st && st.demo, L = d && d.did;
    if (!L || st.phase !== 'play') return;
    const P = st.players[0], orc = Object.values(P.chars).find(c => E.def(c).id === 'orc');
    if (st.turnNo > 2 || (orc && orc.energy.length)) L.attach = 1;
    if (st.turnNo > 2) L.attack = 1;
    if (L.attack && st.turn === 0 && st.t.retreated && !L.retreat) { L.retreat = 1; L.rt = st.turnNo; }
    if (L.retreat && (st.turnNo > L.rt || st.t.playUsed)) L.attach2 = 1;
  }
  // the next move to show: a lesson when one is due, otherwise what the computer player would do in this seat
  function coachPlan() {
    const st = app.state, P = st.players[0], O = st.players[1], t = st.t, pd = st.pending[0], L = st.demo && st.demo.did;
    if (st.phase !== 'play') return null;
    if (app.hold || app.coin || app.wait || app.dealing || (pd ? pd.player !== 0 : st.turn !== 0)) return { key: 'wait', say: 'The computer is having its turn. Watch what it does, then it is you.' };
    const arena = P.arena && P.chars[P.arena], is = (c, id) => !!c && E.def(c).id === id, card = k => P.hand.find(c => c.r + c.s === k);
    let a = null, lesson = '';
    if (!pd && t.drawn === false) a = { type: 'draw' };
    else if (!pd && L && arena) {
      const pay = E.def(arena).attacks.findIndex((x, i) => E.canPay(arena, x) && !E.attackOff(arena, i) && !E.resting(arena, x) && !E.spent(arena, x));
      const barb = P.bench.find(i => is(P.chars[i], 'barbarian')), cost = E.retreatCost(P, arena);
      if (!L.attach && is(arena, 'orc') && !t.playUsed && card('KC')) { a = { type: 'attach', iid: P.arena, cardId: card('KC').id }; lesson = 'attach'; }
      else if (!L.attack && st.turnNo > 1 && !t.sleepBlocked && pay >= 0) { a = { type: 'attack', idx: pay }; lesson = 'attack'; }
      else if (L.attack && !L.retreat && is(arena, 'orc') && arena.dmg > 0 && !t.retreated && !t.playUsed && barb && card('QC') && arena.energy.length >= cost && !arena.status.noRetreat)
        { a = { type: 'retreat', to: barb, cardIds: arena.energy.slice().sort((x, y) => E.cardValue(x) - E.cardValue(y)).slice(0, cost).map(c => c.id) }; lesson = 'retreat'; }
      else if (L.retreat && !L.attach2 && is(arena, 'barbarian') && !t.playUsed && card('QC')) { a = { type: 'attach', iid: P.arena, cardId: card('QC').id }; lesson = 'attach'; }
    }
    if (!a) { try { a = AI.next(st, 0); } catch (e) { a = null; } }
    if (!a) return { key: 'none', say: 'Nothing to suggest right now. Try a card, or tap <b>End turn</b>.' };
    const pc = iid => `[data-drop="pc:${P.chars[iid] ? 0 : 1}:${iid}"]`, nm = c => `<b>${esc(E.def(c).name)}</b>`, lab = c => `<b>${esc(E.cardLabel(c))}</b>`;
    const tip = { key: JSON.stringify(a), action: a };
    const ghost = c => ({ ghost: E.cardLabel(c), red: c.s === 'D' || c.s === 'H' });
    switch (a.type) {
      case 'draw': return Object.assign(tip, { to: '#deckpile', say: 'Every turn starts with a new card. Tap the deck to draw.' });
      case 'attach': {
        const c = P.hand.find(x => x.id === a.cardId), ch = P.chars[a.iid], d = E.def(ch); if (!c || !ch) break;
        const need = d.attacks.filter(x => !E.canPay(ch, x)).sort((x, y) => x.total - y.total)[0], suit = { D: 'diamonds', C: 'clubs', S: 'spades', H: 'hearts' }[D.CLASSES[d.cls].suit];
        const cost = need ? ` ${esc(need.name)} needs ${need.total} pips${need.min ? `, ${need.min} of them ${suit}` : ''}, and the ${esc(E.cardLabel(c))} is worth ${E.cardValue(c)}.` : '';
        return Object.assign(tip, ghost(c), { from: `[data-drag="card:${c.id}"]`, to: pc(a.iid), say: `Drag the ${lab(c)} onto ${nm(ch)}. Attached cards are the pips that pay for attacks.${cost} You get one card play a turn.` });
      }
      case 'heal': {
        const c = P.hand.find(x => x.id === a.cardId), ch = P.chars[a.iid]; if (!c || !ch) break;
        return Object.assign(tip, ghost(c), { from: `[data-drag="card:${c.id}"]`, to: pc(a.iid), say: `${nm(ch)} is hurt. Drag the ${lab(c)} onto ${nm(ch)} and choose to heal. A heart can heal or attach, and either one is your card play for the turn.` });
      }
      case 'attack': {
        const atk = arena && E.def(arena).attacks[a.idx], foe = O.chars[a.target || O.arena]; if (!atk || !foe) break;
        return Object.assign(tip, { to: '.tray button[data-key="a"]', say: `<b>${esc(atk.name)}</b> is ready. Tap <b>Attack</b>, pick it, and hit ${nm(foe)}. Attacking ends your turn.` });
      }
      case 'retreat': {
        const inc = P.chars[a.to], d = arena && E.def(arena), n = (a.cardIds || []).length; if (!inc || !d) break;
        const aura = n < d.retreat && P.bench.find(i => E.def(P.chars[i]).retreatAura);
        return Object.assign(tip, { to: '.tray button[data-key="r"]', say: `${lesson ? `${nm(arena)} is hurt. ` : ''}Tap <b>Retreat</b> and send in ${nm(inc)}. ${n ? `It costs ${esc(d.name)} ${n} attached card${n === 1 ? '' : 's'}${aura ? `, not ${d.retreat}: that is ${esc(E.def(P.chars[aura]).name)}’s ${esc((E.def(P.chars[aura]).ability || '').split(':')[0])}` : ''}.` : 'It costs nothing.'}${d.benchBoost ? ` From the Bench, ${esc(d.boostName)} adds ${d.benchBoost} to your attacks.` : ''}` });
      }
      case 'activity': {
        const c = P.acts.find(x => x.id === a.actId), d = c && actDef(app.view, c.k); if (!d) break;
        const on1 = a.iid && (P.chars[a.iid] || O.chars[a.iid]);
        return Object.assign(tip, { ghost: d.icon || '✦', from: `[data-drag="act:${c.id}"]`, to: on1 ? pc(a.iid) : '.board', say: `Play your <b>${esc(d.name)}</b>: ${esc(d.text)}. Drag it onto ${on1 ? nm(on1) : 'the table'}. Activity cards are extra: they don't use up your card play.` });
      }
      case 'promote': { const c = P.chars[a.iid] || O.chars[a.iid]; if (!c) break; return Object.assign(tip, { to: pc(a.iid), say: `Your Arena Player is out. Tap ${nm(c)} and send them into the Arena.` }); }
      case 'heartDraw': return Object.assign(tip, { to: '.tray button[data-key="d"]', say: 'You are holding a poker hand. Tap <b>Draw</b> to trade it in for new cards.' });
      case 'endTurn': return Object.assign(tip, { to: '.tray button[data-key="e"]', say: 'Nothing more to do this turn. Tap <b>End turn</b>.' });
    }
    return Object.assign(tip, { say: 'There is a good move here. Tap <b>Do it for me</b>, then read the game log to see what it was.' });
  }
  function coachPush() {
    if (!coachOn(app.view)) return;
    step('help');
    if (coach.tip && (coach.tip.action || coach.tip.run) && coach.sig === coachSig()) return coachDo(); // the second push makes the move
    const tip = coachPlan(); if (tip) coachShow(tip);
  }
  function coachDo() {
    const t = coach.tip; coachClear(); if (!t) return;
    if (t.run) t.run(); else if (t.action && app.mode === 'cpu' && app.guest) act(t.action);
  }
  function coachLayer() {
    let l = document.getElementById('coachlayer');
    if (!l) { l = document.createElement('div'); l.id = 'coachlayer'; document.body.appendChild(l); }
    return l;
  }
  function coachShow(tip) {
    coachClear();
    const l = coachLayer(), can = !!(tip.action || tip.run);
    l.innerHTML = `${tip.to ? '<div class="cring"></div>' : ''}${tip.ghost ? `<div class="cghost${tip.red ? ' r' : ''}">${esc(tip.ghost)}</div>` : ''}${tip.to ? '<div class="chand" aria-hidden="true">👆</div>' : ''}
      <div class="cbub" role="status"><p>${tip.say}</p><div class="cbtns">${can ? `<button type="button" class="cdo">${esc(tip.doLabel || 'Do it for me')}</button>` : ''}<button type="button" class="cok">Got it</button></div></div>`;
    const b = l.querySelector('.cdo'); if (b) b.onclick = coachDo;
    l.querySelector('.cok').onclick = coachClear;
    coach.tip = tip; coach.sig = coachSig(); coach.t0 = 0;
    const btn = document.getElementById('coachbtn'); if (btn) btn.classList.remove('nudge');
    const to = tip.to && document.querySelector('#app ' + tip.to); if (to && to.scrollIntoView && !to.closest('.tray')) { try { to.scrollIntoView({ block: 'nearest' }); } catch (e) { } }
    coach.raf = requestAnimationFrame(coachFrame);
  }
  function coachClear() {
    cancelAnimationFrame(coach.raf); coach.raf = 0; coach.tip = null;
    const l = document.getElementById('coachlayer'); if (l) l.innerHTML = '';
  }
  // every frame: the ring sits on the thing to press, the hand travels to it, and the bubble keeps out of the way
  function coachFrame(ts) {
    const tip = coach.tip, l = document.getElementById('coachlayer');
    if (!tip || !l) return;
    if (!app.mode || !app.guest || sheetOpen() || !$('#overlay').classList.contains('hidden')) return coachClear(); // a pop-up or a choice is open: get out of its way
    if (!coach.t0) coach.t0 = ts;
    const q = s => s ? document.querySelector('#app ' + s) : null, to = q(tip.to), from = q(tip.from);
    const ring = l.querySelector('.cring'), hand = l.querySelector('.chand'), ghost = l.querySelector('.cghost'), bub = l.querySelector('.cbub');
    const W = window.innerWidth, H = window.innerHeight, R = to && to.getBoundingClientRect(), F = from && from.getBoundingClientRect();
    const place = (el, x, y) => { el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; };
    if (ring) { ring.style.display = R ? '' : 'none'; if (R) { place(ring, R.left - 4, R.top - 4); ring.style.width = R.width + 8 + 'px'; ring.style.height = R.height + 8 + 'px'; } }
    if (hand) {
      hand.style.display = R ? '' : 'none';
      if (R) {
        const tx = R.left + R.width / 2, ty = R.top + R.height * (F ? .5 : .6);
        let x = tx, y = ty, show = 0;
        if (F && !calm()) { // press the card, carry it across, let go, again
          const p = ((ts - coach.t0) % 2400) / 2400, fx = F.left + F.width / 2, fy = F.top + F.height * .4;
          const k = p < .18 ? 0 : p < .7 ? (p - .18) / .52 : 1, e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          x = fx + (tx - fx) * e; y = fy + (ty - fy) * e; show = p > .1 && p < .78 ? 1 : 0;
          hand.style.opacity = p > .9 ? String(Math.max(0, (1 - p) * 10)) : '1';
        } else if (!calm()) y += Math.sin((ts - coach.t0) / 260) * 5 + 5; // a tap, over and over
        place(hand, x - 14, y - 2);
        if (ghost) { ghost.style.opacity = show ? '.95' : '0'; place(ghost, x - 17, y - 50); }
      } else if (ghost) ghost.style.opacity = '0';
    }
    const bw = bub.offsetWidth, bh = bub.offsetHeight;
    let bx = (W - bw) / 2, by = (H - bh) / 2;
    if (R) {
      // above or below the thing to press (and the card being carried, when there is one), and never on top of the Show me button:
      // the second push has to land on it. Failing those, above the button, then wherever there is room
      const top = Math.min(R.top, F ? F.top : R.top), bot = Math.max(R.bottom, F ? F.bottom : R.bottom), btn = document.getElementById('coachbtn'), B = btn && btn.getBoundingClientRect();
      bx = Math.max(8, Math.min(W - bw - 8, R.left + R.width / 2 - bw / 2));
      const hits = (y, r) => !!r && r.width > 0 && bx < r.right + 6 && bx + bw > r.left - 6 && y < r.bottom + 6 && y + bh > r.top - 6;
      const fits = y => y >= 6 && y + bh <= H - 6 && !hits(y, B) && !hits(y, R) && !hits(y, F);
      const spots = [top - bh - 14, bot + 14, R.top - bh - 14, R.bottom + 14, B ? B.top - bh - 12 : -1, B ? B.bottom + 12 : -1];
      const y = spots.find(fits);
      by = y != null ? y : R.top + R.height / 2 > H / 2 ? 6 : H - bh - 6;
    }
    place(bub, Math.max(8, Math.min(W - bw - 8, bx)), Math.max(6, Math.min(H - bh - 6, by)));
    bub.style.visibility = 'visible';
    coach.raf = requestAnimationFrame(coachFrame);
  }
  // after every redraw: a tip about a move that has been made goes away, the button asks to be pushed when you sit still,
  // and the game log gets pointed at once
  function coachSync() {
    if (coach.tip && (!app.guest || coach.sig !== coachSig())) coachClear();
    clearTimeout(coach.nudgeTm);
    const v = app.view, st = app.state; if (!coachOn(v)) return;
    const mine = st.pending.length ? st.pending[0].player === 0 : st.turn === 0;
    if (mine && !coach.tip) coach.nudgeTm = setTimeout(() => { const b = document.getElementById('coachbtn'); if (b && !coach.tip) b.classList.add('nudge'); }, st.demo && st.turnNo <= 2 ? 3000 : 8000);
    const L = st.demo && st.demo.did;
    if (L && !L.log && st.turn === 0 && st.turnNo >= 4 && !coach.tip) { clearTimeout(coach.logTm); coach.logTm = setTimeout(coachLog, 900); }
  }
  function coachLog() {
    const st = app.state, L = st && st.demo && st.demo.did;
    if (!L || L.log || !coachOn(app.view) || st.turn !== 0 || coach.tip) return;
    if (sheetOpen() || !$('#overlay').classList.contains('hidden') || app.hold || app.coin || app.box) { clearTimeout(coach.logTm); coach.logTm = setTimeout(coachLog, 700); return; }
    L.log = 1; saveSolo();
    coachShow({ key: 'log', to: desk() ? '#dlog' : '.mid .logstrip', doLabel: 'Open the log', run: showLog,
      say: '<b>Can’t figure out what’s going on? Read the game log!</b> Every hit, heal and card played is written down here. This is where you really learn the ins and outs of the game.' });
  }
  // what to do next, in plain words, in the line above a first-timer's hand
  function tryTip(v, ready, playLeft) {
    const P = v.players[v.me], d = P.arena && P.chars[P.arena] && E.def(P.chars[P.arena]), suit = d && { magic: 'diamonds', brute: 'clubs', cunning: 'spades' }[d.cls];
    if (v.t.drawn === false) return 'Tap the deck to draw a card.';
    if (ready) return 'Your attack is ready. Tap <b>Attack</b>!';
    if (playLeft) return `Drag a card onto one of your Players to power up.${suit ? ` ${esc(d.name)} likes ${suit}.` : ''}`;
    return 'Nothing left to do. Tap <b>End turn</b>.';
  }
  // the way to a friend: a free account and a link to send
  function duelFriend() {
    const next = () => { if (app.mode) leave(); showPlay('host'); };
    next.go = 'host'; needAcct(next, 'duel');
  }
  function dareFriend(won) {
    const url = location.origin + '/?ref=dare', text = won ? 'I just flattened the computer at Motley52 with an orc. Bet you can’t.' : 'I just got flattened by a computer at Motley52. Avenge me.';
    const copy = () => { const t = text + ' ' + url; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Copied. Paste it to a friend.'), () => { openSheet(`<h3>Dare a friend</h3><textarea readonly rows="3" onclick="this.select()">${esc(t)}</textarea><button class="btn ghost" ${son(closeSheet)}>Close</button>`); }); };
    if (navigator.share && isPhone()) navigator.share({ title: 'Motley52', text, url }).catch(e => { if (!e || e.name !== 'AbortError') copy(); }); else copy();
  }
  function tryOver(won, gaveUp) {
    return `<div class="box winner tryover"><div class="logo">${won ? 'Victory!' : 'Defeat'}</div>
      <p>${won ? 'You flattened the computer. Now try someone who talks back.' : gaveUp ? 'The computer accepts your surrender.' : 'The computer got you. It will be insufferable about this.'}</p>
      <button class="btn" ${on(duelFriend)}>Challenge a friend<small>Make a free account and get a link to send them.</small></button>
      <button class="btn alt" ${on(() => startTry(true))}>Fight the computer again</button>
      <button class="btn alt" ${on(() => dareFriend(won))}>Dare a friend to try it</button>
      <button class="link" ${on(leave)}>Back to the front page</button></div>`;
  }
  function showLandVideo() {
    openSheet(`<div class="teach"><h3>How to play</h3>
      <video class="teachvid" src="video/teach-me.mp4?v=${TEACH_V}" poster="video/teach-me.jpg?v=${TEACH_V}" controls playsinline preload="metadata" width="720" height="1280"><track kind="captions" srclang="en" label="English" src="video/teach-me.vtt?v=${TEACH_V}"></video>
      <button class="btn ghost" ${son(closeSheet)}>Close</button></div>`);
    const p = $('#sheet video').play(); if (p && p.catch) p.catch(() => { });
  }
  function lockInstall() {
    const e = installEvt; installEvt = null; if (!e) return render();
    e.prompt();
    if (e.userChoice) e.userChoice.then(r => { if (r && r.outcome === 'accepted') app.lockAdded = true; render(); }, () => render());
  }
  window.addEventListener('appinstalled', () => { app.lockAdded = true; if (!app.mode && phoneWeb()) render(); });

  // ---------- accounts only: every game is played from an account, so it is never lost with a browser tab ----------
  function needAcct(next, why) {
    if (!ACCT.enabled || signedIn()) return next();
    if (!ACCT.ready) return toast('One moment, loading your account…');
    if (ACCT.offline) return toast("Accounts can't load right now. Check your connection and reload.");
    app.afterAuth = next; showAuth('up');
    toast(why === 'duel' ? 'Create a free account and you get a link to send your friend.' : why === 'play' ? 'Create a free account (or sign in) to play.' : 'Create a free account (or sign in) to accept.');
  }

  // ---------- invite link: ?join=CODE&from=Name lands on the challenge itself, one tap from the game ----------
  function inviteCode() { const c = (params().get('join') || '').toUpperCase(); return /^[A-Z]{4}$/.test(c) ? c : ''; }
  function inviteFrom() { return (params().get('from') || '').replace(/[^A-Za-z0-9_ ]/g, '').trim().slice(0, 16); }
  // saved: true when the room is a saved game (needs an account), false for a live room, undefined while we ask
  function showInvite(saved) {
    const c = inviteCode(); if (!c) return showPlay('join');
    if (!signedIn()) stepIn('invite');
    if (saved === undefined && app.inviteSaved && app.inviteSaved[0] === c) saved = app.inviteSaved[1];
    const nm = $('#nm'); if (nm) app.name = nm.value;
    const acct = ACCT.enabled && !ACCT.offline, needAcct = acct && !signedIn();
    const accept = () => joinCode(c);
    openSheet(`<div class="invite"><div class="swords">⚔️</div>
      <h3>${inviteFrom() ? esc(inviteFrom()) + ' hath challenged thee' : 'Thou hast been challenged'}</h3>
      <p class="olde">to ${DUEL}.<br>What say ye?</p></div>
      ${signedIn() ? `<p>Playing as <b>${esc(ACCT.profile.username)}</b></p>`
        : !acct ? `<input id="nm" maxlength="16" placeholder="Your name" value="${esc(app.name)}">` : ''}
      ${needAcct && googleOk() ? `<button class="btn gbtn" ${son(() => googleGo(c))}>${GLOGO}Accept with Google</button>
        <button class="btn alt" ${son(accept)}>Accept with email</button>`
        : `<button class="btn" ${son(accept)}>Accept the duel</button>`}
      ${needAcct ? '<p class="muted">A free account saves the game, so you can each play your turn whenever you have a minute.</p>' : ''}
      <button class="btn ghost" ${son(() => { closeSheet(); showTeach(); })}>What is this? Learn to play</button>
      <button class="link one" ${son(closeSheet)}>Not now</button>`);
    app.inviteTok = sheetTok; // the account finishing loading re-draws this sheet (ACCT.onChange)
  }
  // Google sign-in leaves the page and comes back. Remember what the player was doing so we can pick it up.
  const GLOGO = '<svg class="glogo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.2 5.5-4.7 7.2l7.6 5.9c4.4-4.1 6.9-10.1 6.9-17.6z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.500-.8-3.100-.8-4.700s.3-3.200.8-4.700l-7.900-6.100C1 16.500 0 20.100 0 24s1 7.500 2.600 10.800l7.900-6.100z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.600-5.900c-2.100 1.400-4.800 2.300-8.300 2.300-6.300 0-11.600-4.200-13.500-9.900l-7.900 6.100C6.500 42.600 14.600 48 24 48z"/></svg>';
  // Google refuses to sign anyone in from inside Instagram, Facebook and the like: those get email only
  function googleOk() { return ACCT.google && !inAppBrowser(); }
  function googleGo(join) {
    store.set('pkm-pending', { join: join || null, go: app.afterAuth && app.afterAuth.go || null, at: Date.now() });
    ACCT.signInGoogle().catch(e => { store.del('pkm-pending'); toast(e.message); });
  }
  function resumePending() {
    const p = store.get('pkm-pending'); if (!p || !ACCT.ready) return;
    const age = Date.now() - (p.at || 0);
    if (age > 15 * 60e3) return store.del('pkm-pending');
    if (!ACCT.user) { if (age > 10e3) store.del('pkm-pending'); return; } // came back without signing in
    store.del('pkm-pending');
    const next = p.join ? () => joinCode(p.join) : p.go === 'host' ? () => showPlay('host') : null; // from Challenge a friend on the landing page
    if (ACCT.profile) { if (next) next(); } else { app.afterAuth = next; showUsername(); }
  }

  // ---------- Play sheet: who you are playing, then the game mode (or a room code), then Play ----------
  const WHO = [['host', 'Play a friend', 'create a game and send them the link'],
    ['join', 'Join a friend', 'enter their room code'],
    ['cpu', 'Play vs computer', 'try it on your own']];
  function curWho() { const w = store.get('pkm-who'); return w === 'local' || WHO.some(x => x[0] === w) ? w : 'host'; }
  // ---------- New duel ----------
  // One sheet for every way to start a game when signed in. Challenge buttons elsewhere (profiles, the
  // leaderboard, a name in the Tavern) go straight to the challenge step with the player already chosen.
  function showNewDuel() {
    const res = resumables();
    openSheet(`<h3>⚔️ Play</h3>
      ${res.length ? `<div class="resume"><p>Game in progress on this device</p>
        ${res.map(r => `<button class="btn" ${son(() => { closeSheet(); r.run(); })}>${esc(r.label)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</button>`).join('')}</div>` : ''}
      <button class="opt duelopt" ${son(duelThrowSheet)}><b><img class="gico" src="emoji/beer/gauntlet.webp?v=${VER}" alt=""> Find a Match</b><small>Throw down your gauntlet in the tavern and find a challenger</small></button>
      <button class="opt duelopt" ${son(showPickPlayer)}><b>⚔️ Challenge a friend</b><small>Pick someone by name. They answer from their Games tab.</small></button>
      <button class="opt duelopt" ${son(() => showPlay('host'))}><b>🔗 Invite a friend</b><small>Get a link to text someone who isn't playing yet</small></button>
      ${featOk(HOSTED) ? `<button class="opt duelopt" ${son(() => { closeSheet(); setLibrary('tourneys', true); })}><b>🏰 Tournaments</b><small>Host your own for friends, foes or everyone, or join one</small></button>` : ''}
      ${pokerOn() ? `<button class="opt duelopt" id="playpok" ${son(pokerFromPlay)}>${pokerOpt()}</button>` : ''}
      <button class="opt duelopt" ${son(() => showPlay('cpu'))}><b>🤖 Practice vs computer</b><small>Try a team or a card on your own</small></button>
      <p class="duelmore"><button class="link" ${son(() => showPlay('join'))}>Join with a room code</button> · <button class="link" ${son(() => showPlay('local'))}>Two players, one device</button></p>
      <button class="btn ghost" ${son(closeSheet)}>Cancel</button>`);
    const tok = sheetTok; if (pokerOn()) loadPoker(); // opened before the wallet arrived, which says what is open to you: drawn again once it has
    else if (CR && !shop.w) loadWallet().then(() => { if (sheetTok === tok && (pokerOn() || featOk(HOSTED))) showNewDuel(); }, () => { });
  }
  // ---------- find a player ----------
  // Search every account by name, not only those on the leaderboard or in the Tavern. Before anything is typed it lists
  // the players you know: recent opponents, your company, then the leaderboard. Opened from the Ranks tab and the You
  // tab's Friends section, where a tap opens the same menu as a name in the Tavern (challenge, profile, draught, friend...),
  // and from Play > Challenge a friend (duel = true), where a tap goes straight to the challenge.
  const find = { q: '', hits: null, hitsFor: '', err: '', tm: 0, duel: false };
  function showPickPlayer() { showFindPlayer(true); }
  function showFindPlayer(duel, keep) {
    if (!signedIn()) return needAcct(() => showFindPlayer(duel), 'play');
    if (!keep) { find.q = ''; find.hits = null; find.hitsFor = ''; find.err = ''; }
    find.duel = !!duel;
    lbLoad(); frLoad();
    openSheet(`<div class="findp"><h3>${duel ? '⚔️ Challenge a friend' : '🔎 Find a player'}</h3>
      <input id="psearch" type="search" maxlength="16" placeholder="Search by username" aria-label="Search by username" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" value="${esc(find.q)}">
      <div id="plist" class="plist" aria-live="polite"></div></div>
      <button class="btn ghost" ${son(duel ? showNewDuel : closeSheet)}>${duel ? 'Back' : 'Close'}</button>`);
    const i = $('#psearch');
    i.oninput = () => {
      find.q = i.value; find.err = ''; findPaint();
      clearTimeout(find.tm); find.tm = setTimeout(findRun, 250);
    };
    if (!keep) i.focus(); // straight from the tap, so phones bring up the keyboard
    findPaint();
    if (find.q.trim() && find.hitsFor !== find.q.trim()) findRun();
  }
  function findRun() {
    const q = find.q.trim();
    if (!q || !$('#psearch')) return;
    ACCT.findPlayers(q).then(rows => { if (find.q.trim() !== q) return; find.hits = rows; find.hitsFor = q; find.err = ''; findPaint(); },
      e => { if (find.q.trim() !== q) return; find.err = e.message; findPaint(); });
  }
  // the players this page already knows about: shown before you type, and matched at once while the search is on its way
  function findKnown() {
    const me = ACCT.uid(), seen = new Map();
    const add = (r, x) => { if (r.id && r.id !== me) seen.set(r.id, Object.assign({}, r, seen.get(r.id), x)); };
    for (const g of cloud.list || []) add(gameSeat(g) ? { id: g.host, username: g.host_name } : { id: g.guest, username: g.guest_name }, { recent: true });
    for (const f of frMine()) if (f.status === 'friend') add({ id: f.id, username: f.username, crest: f.crest });
    for (const r of lb.rows || []) add(r);
    return seen;
  }
  function findPaint() {
    const box = $('#plist'); if (!box) return;
    const q = find.q.trim(), low = q.toLowerCase(), known = findKnown(), done = find.hitsFor === q;
    const list = new Map();
    for (const [id, r] of known) if (!low || String(r.username || '').toLowerCase().includes(low)) list.set(id, r);
    if (q && done) for (const r of find.hits || []) if (r.id !== ACCT.uid()) list.set(r.id, Object.assign({}, known.get(r.id), r));
    let rows = [...list.values()].filter(r => !isReg(r.id)); // the Regulars don't take challenges any more
    // names that start with what you typed come first, the exact name on top
    const rank = r => { const n = String(r.username || '').toLowerCase(); return n === low ? 0 : n.startsWith(low) ? 1 : 2; };
    if (low) rows.sort((a, b) => rank(a) - rank(b) || String(a.username).localeCompare(String(b.username)));
    const note = r => {
      const g = chalWith(r.id), f = frRow(r.id), out = [];
      if (g) out.push(chalIn(g) ? 'challenged you' : 'challenge sent'); else if (busyWith(r.id)) out.push('game going');
      if (f) out.push(f.status === 'friend' ? 'your ' + (KIND[f.kind] || KIND.friend)[1] : f.status === 'in' ? 'wants to join your company' : 'request sent');
      if (r.wins != null) out.push(`${r.wins}–${r.losses} ranked`);
      else if (r.recent) out.push('played recently');
      const t = out.join(' · ') || (find.duel ? 'Tap to challenge' : 'Tap to challenge or befriend');
      return t[0].toUpperCase() + t.slice(1);
    };
    const wait = q ? !done && !find.err : !lb.rows && !lb.err;
    box.innerHTML = rows.map(r => `<button class="opt prow" ${son(() => findPick(r))}>${crestOf(r, 26)}<span><b>${esc(r.username)}</b><small>${esc(note(r))}</small></span></button>`).join('')
      + (find.err && q ? `<p class="muted">${esc(find.err)}</p>` : wait ? `<p class="muted">${q ? 'Searching…' : 'Loading players…'}</p>`
        : !rows.length ? `<p class="muted">${!q ? 'Type a name to search every player.' : low === String(ACCT.profile.username).toLowerCase() ? 'That’s you.' : `No player named “${esc(q)}”. Check the spelling, or invite them from Play.`}</p>` : '');
  }
  function findPick(r) {
    const back = () => showFindPlayer(find.duel, true);
    if (!find.duel) return tavernWho(r.id, r.username, null, back);
    const g = chalWith(r.id), b = busyWith(r.id);
    if (g && chalIn(g)) return showChallenge(g);
    if (g) return toast('You already challenged ' + r.username + '.');
    if (b) { closeSheet(); return switchGame(b.id); }
    showChallengeTo(r, back);
  }
  function showPlay(who) {
    const link = (params().get('join') || '').toUpperCase();
    if (signedIn() && !link && !who) return showNewDuel();
    // keep anything already typed when the sheet is re-drawn
    const nm = $('#nm'); if (nm) app.name = nm.value;
    const cd = $('#cd'); if (cd) app.joinCode = cd.value;
    if (who) store.set('pkm-who', who); else who = link ? 'join' : curWho();
    if (link && app.joinCode == null) app.joinCode = link;
    const res = link ? [] : resumables();
    const pick = w => son(() => showPlay(w));
    const start = () => {
      if (who === 'join') {
        const c = ($('#cd').value || '').trim().toUpperCase();
        if (c.length !== 4) return toast('Enter the 4-letter room code.');
        return joinCode(c);
      }
      if (ACCT.enabled && !signedIn()) { closeSheet(); return needAcct(() => showPlay(who), 'play'); }
      go(() => { closeSheet(); who === 'cpu' ? startCpu(false, curDeck() === 'classic' ? undefined : curDeck()) : who === 'local' ? startLocal() : signedIn() ? createCloud() : startHost(randomCode(), false); });
    };
    if (signedIn() && !link) {
      const title = { host: '🔗 Invite a friend', join: 'Join with a room code', cpu: '🤖 Practice vs computer', local: 'Two players, one device' }[who] || 'Play';
      const note = { host: 'You get a link to send. The game starts when they open it and sign in.', cpu: 'Practice games are never ranked.', local: 'Pass the phone back and forth. Never ranked.' }[who] || '';
      openSheet(`<h3>${title}</h3>${note ? `<p>${note}</p>` : ''}
        ${who === 'join' ? `<p class="step">Room code</p><input id="cd" class="code" maxlength="4" placeholder="CODE" value="${esc(app.joinCode || '')}">
          <p class="muted">Your friend picked the game mode when they created the game.</p>`
          : `<p class="step">Game mode</p>${teamsPicker(son, () => showPlay(who))}${who === 'cpu' ? deckPicker(() => showPlay(who)) : ''}`}
        <button class="btn" ${son(start)}>${who === 'join' ? 'Join game' : who === 'host' ? 'Create game' : 'Play'}</button>
        <button class="btn ghost" ${son(showNewDuel)}>Back</button>`);
      return;
    }
    openSheet(`<h3>Play</h3>
      ${res.length ? `<div class="resume"><p>Game in progress</p>
        ${res.map(r => `<button class="btn" ${son(() => { closeSheet(); r.run(); })}>${esc(r.label)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</button>`).join('')}
        <button class="link" ${son(() => { store.del('pkm-solo'); store.del('pkm-last'); renderLobby(); showPlay(); })}>Forget ${res.length > 1 ? 'these games' : 'this game'}</button></div>` : ''}
      ${signedIn() ? `<p>Playing as <b>${esc(ACCT.profile.username)}</b></p>` : ACCT.enabled ? '' : `<input id="nm" maxlength="16" placeholder="Your name" value="${esc(app.name)}">`}
      ${WHO.map(w => `<button class="opt ${who === w[0] ? 'on' : ''}" ${pick(w[0])}>${w[1]}<small>${w[2]}</small></button>`).join('')}
      <button class="link one ${who === 'local' ? 'on' : ''}" ${pick('local')}>${who === 'local' ? '✔ ' : ''}Two players on one device</button>
      ${who === 'join' ? `<p class="step">Room code</p><input id="cd" class="code" maxlength="4" placeholder="CODE" value="${esc(app.joinCode || '')}">
        <p class="muted">Your friend picked the game mode when they created the game.</p>`
        : `<p class="step">Game mode</p>${teamsPicker(son, () => showPlay())}`}
      <button class="btn" ${son(start)}>${who === 'join' ? 'Join game' : who === 'host' ? 'Create game' : 'Play'}</button>
      <button class="btn ghost" ${son(closeSheet)}>Cancel</button>`);
  }

  // ---------- resume ----------
  // Solo games (vs computer, one device) are saved after every move, so leaving mid-turn is safe.
  // Online games: the host's browser already keeps the game; a guest just rejoins the room.
  function saveSolo() {
    if (app.mode !== 'cpu' && app.mode !== 'local') return;
    if (!app.state || app.state.phase === 'over') store.del('pkm-solo'); else store.set('pkm-solo', app.guest ? { mode: app.mode, state: app.state, guest: 1 } : { mode: app.mode, state: app.state });
  }
  function resumeSolo(s) {
    app.mode = s.mode; app.state = s.state; app.seat = 0; app.prev = null; app.seenEvent = null; app.seenCoin = null; app.seenPick = null; app.seenPeek = null; app.peek = null; app.logPrev = null; app.cues = [];
    refreshSolo();
  }
  function resumables() {
    const out = [], solo = store.get('pkm-solo'), last = store.get('pkm-last');
    const where = st => st.phase === 'play' ? 'turn ' + st.turnNo : st.phase === 'draft' ? 'picking teams' : 'choosing Arena Players';
    if (solo && solo.state && solo.state.players && solo.state.phase !== 'over' && (solo.mode === 'cpu' || solo.mode === 'local'))
      out.push({ label: solo.mode === 'cpu' ? 'Resume game vs computer' : 'Resume one-device game', sub: where(solo.state), run: () => resumeSolo(solo) });
    if (last && last.role === 'host') {
      const st = store.get('pkm-host-' + last.code);
      if (st && st.players && st.phase !== 'over') out.push({ label: 'Resume game ' + last.code, sub: `vs ${st.players[1].name}, ${where(st)}`, run: () => startHost(last.code, true) });
    }
    if (last && last.role === 'guest' && Date.now() - (last.at || 0) < 6 * 3600e3)
      out.push({ label: 'Rejoin game ' + last.code, sub: 'your friend needs to have it open', run: () => go(() => startGuest(last.code)) });
    return out;
  }

  // ---------- home screen sheets: quick start, cards and table, feedback ----------
  // ---------- How to play: a short walkthrough, one screen at a time, each with a "Got it" ----------
  // Not playable: it just shows real-looking cards and explains them. Opens on its own for a brand new account (with a welcome card first, see maybeNews), and from "Learn to play" links. Swipe or arrow keys flip the cards.
  // a Player card drawn the way the game draws it, from made-up state (energy cards, damage, statuses)
  function demoCard(id, o) {
    o = o || {};
    const d = E.BY_ID[id], energy = o.energy || [], c = { cid: id, energy, status: {} };
    const hp = Math.max(0, d.hp - (o.dmg || 0)), pct = hp / d.hp * 100, bar = pct > 50 ? '' : pct > 25 ? 'mid' : 'low';
    const st = (o.status || []).map(k => STATUS.find(s => s[0] === k)).map(s => `<span class="sti" role="img" aria-label="${esc(s[2])}" data-tip="${esc(s[2])}">${s[1]}</span>`).join('');
    let inner = `${clsBadge(d)}${abilBadge(d)}${st ? `<div class="stat">${st}</div>` : ''}<div class="ic">${d.icon}</div><div class="nm">${esc(d.short || d.name)}</div>`;
    if (o.size === 'small') {
      inner += `<div class="hpbar ${bar}" style="margin-top:3px;--w:${o.ko ? 0 : Math.max(12, pct).toFixed(1)}%"></div><div class="hptxt">${o.ko ? 'KO' : hp + ' HP'}</div>`;
      return `<div class="pc small ${d.cls} ${o.ko ? 'ko' : ''}">${inner}</div>`;
    }
    const et = E.energyTotals(c);
    inner += `<div class="meta"><span>${suitSym(d.cls)} ${clsName(d)}</span><span>Retreat ${retreatText(d.retreat)}</span></div>
      <div class="hpbar ${bar}" style="--w:${Math.max(12, pct).toFixed(1)}%"></div><div class="hptxt">${hp} / ${d.hp} HP</div>
      <div class="en">${energy.map(chip).join('') || '<span class="muted" style="font-size:11px">No pips</span>'}</div>
      ${energy.length ? `<div class="entot">Pips ${et.total} · ${et.cls}${suitSym(d.cls)}</div>` : ''}
      ${d.attacks.map(a => `<div class="atk ${E.canPay(c, a) ? 'ok' : ''}"><div class="atop"><span><b>${esc(a.name)}</b>${affIcon(a)}</span><strong class="admg">${plainDmg(a)}</strong></div><div class="aneed">${needText(c, a, d.cls)}</div></div>`).join('')}`;
    return `<div class="pc big ${d.cls}">${inner}</div>`;
  }
  const pcd = (r, s) => ({ r, s, id: 'demo' + r + s });
  const TOUR = [
    { t: 'The goal', h: () => `
      <p class="tlead">Be the last one standing.</p>
      <div class="tdemo"><div class="tteam"><small>Their team</small>${['orc', 'ghost', 'pixie', 'wizard', 'witch'].map((id, i) => demoCard(id, { size: 'small', ko: i > 0 })).join('')}</div>
        <div class="tteam"><small>Your team</small>${['wizard', 'orc', 'ghost', 'pixie', 'witch'].map((id, i) => demoCard(id, { size: 'small', dmg: i === 0 ? 40 : 0 })).join('')}</div></div>
      <p>You each get a team of <b>5 Players</b>. One fights in the <b>Arena</b>. The others wait on your <b>Bench</b> to take its place.</p>
      <p>Knock out every one of your opponent's Players and you win.</p>` },
    { t: 'Meet a Player', h: () => `
      <div class="tdemo">${demoCard('wizard', { energy: [pcd('9', 'D'), pcd('6', 'C')] })}</div>
      <div class="tpts">
        <div><b>♦</b><span>The suit in the corner is its <b>class</b>: ♦ Magic, ♣ Brute, ♠ Cunning, or ♥ Classless.</span></div>
        <div><b>HP</b><span>Its health. At 0 it is knocked out.</span></div>
        <div><b>50</b><span>Each <b>attack</b> shows its damage in bold, with what it needs underneath.</span></div>
        <div><b>15</b><span>Attacks unlock with <b>pips</b>: every playing card you attach adds its value. <i>Needs 15 (8♦)</i> means 15 pips in total, at least 8 of them diamonds. Fireball is ready. Black Magic Beam is at 15 of 22 pips.</span></div>
        <div><b>+${E.CLASS_BONUS}</b><span>♠ Cunning beats ♣ Brute, ♣ Brute beats ♦ Magic, ♦ Magic beats ♠ Cunning. Hit the class you beat for +${E.CLASS_BONUS} damage.</span></div>
      </div>
      <p class="muted">Card values: 2 to 10 as printed, Jack 11, Queen 12, King 13, Ace 14.</p>` },
    { t: 'Your turn', h: () => `
      <div class="tdemo trow"><div class="cards">${[pcd('9', 'D'), pcd('K', 'S'), pcd('4', 'C'), pcd('7', 'H')].map(c => cardFace(c, c.r === '9' ? 'sel' : '')).join('')}</div><span class="tarrow">➜</span>${demoCard('wizard', { size: 'small' })}</div>
      <div class="qs"><b>1</b><span>Tap <b>Draw</b> to draw a card.</span></div>
      <div class="qs"><b>2</b><span>Make <b>one card play</b>: drag a playing card onto any of your Players. It stays attached, and its pips count toward that Player's attacks. Or discard a <b>heart</b> from your hand to heal a Player instead.</span></div>
      <div class="qs"><b>3</b><span><b>Attack</b> with your Arena Player once an attack is ready. <b>Attacking ends your turn.</b> Not ready yet? Tap End turn.</span></div>
      <p class="muted">You can hold up to ${E.HAND_LIMIT} playing cards. With a full hand you don't draw, so keep playing them.</p>` },
    { t: 'Activity cards', h: () => `
      <div class="tdemo trow"><div class="cards">${['potion', 'glove', 'rage'].map(k => actFace({ k, id: 'demo-' + k })).join('')}</div></div>
      <p>The <b>blue cards</b> are one-off tricks: heal a Player, steal a card, hit harder, swap Players and more.</p>
      <div class="tpts">
        <div><b>3</b><span>You start with 3, and draw another every time one of your Players is knocked out.</span></div>
        <div><b>∞</b><span>Play <b>as many as you like</b> on your turn, on top of your one card play. Drag them onto their target, or onto the board.</span></div>
      </div>
      <p class="muted">Tap one in your hand to read it. The full list is in Game Info, on the Games tab.</p>` },
    { t: 'Extra plays', h: () => `
      <div class="tpts">
        <div><b>↩</b><span><b>Retreat</b>: swap your Arena Player with one from your Bench. You pay by discarding cards attached to it, and its card shows how many. Once per turn.</span></div>
        <div><b>🂠</b><span><b>Draw</b>: trade in a poker hand from your hand for new cards. A pair like ${chip(pcd('7', 'S'))} ${chip(pcd('7', 'H'))}, a straight or a flush (3 cards each) draws 1. Three of a kind or a straight flush draws 2, four of a kind draws 3. Once per turn. The Draw button lights up when you can.</span></div>
        <div><b>♥</b><span><b>Heal</b>: discard a heart from your hand to heal one of your Players. That is your card play for the turn. Hearts already attached to a Player can't heal.</span></div>
      </div>
      <p class="muted">Retreat and Draw don't end your turn. Only attacking or End turn does.</p>` },
    { t: 'Statuses', h: () => `
      <div class="tdemo">${demoCard('ghost', { size: 'small', dmg: 20, status: ['infect', 'curse'] })}</div>
      <p>Some attacks leave a lasting effect. It shows as an icon in the <b>top right</b> of the Player. Tap the icon in a game to read it.</p>
      <div class="tpts">${['infect', 'poison', 'sleep', 'curse', 'dazzle', 'possessed'].map(k => STATUS.find(s => s[0] === k)).map(s => `<div><b>${s[1]}</b><span>${esc(s[2])}</span></div>`).join('')}</div>` },
    { t: 'Abilities', h: () => `
      <div class="tdemo">${demoCard('pixie', { size: 'small' })}${demoCard('ghost', { size: 'small' })}</div>
      <p>A <b class="abstar">✦</b> under the class suit means that Player has an <b>Ability</b>: a power that is always on. It needs no pips and no card play.</p>
      <div class="tpts">
        <div><b>${E.BY_ID.pixie.icon}</b><span class="abline">${esc(E.BY_ID.pixie.ability)}</span></div>
        <div><b>${E.BY_ID.ghost.icon}</b><span class="abline">${esc(E.BY_ID.ghost.ability)}</span></div>
      </div>
      <p class="muted">Tap the ✦ on any Player to read its Ability.</p>` },
  ];
  // A brand new account sees the walkthrough on its own, with a welcome card in front (app.tourHello).
  const HELLO = { t: () => `Welcome to Motley52, ${(ACCT.profile && ACCT.profile.username) || app.name || 'friend'}!`, h: () => `
      <p>Thanks for joining. You are now part of a motley crew of mages, brutes and scoundrels, and we are glad to have you.</p>
      ${CR ? '<p class="purse slim hellogift"><b>🪙 10</b><small>are in your wallet to get you started. Spend them on your crest or a draught in the Tavern.</small></p>' : ''}
      <p>Here is how the game works. It takes about a minute.</p>
      <p class="godspeed">Good luck and godspeed.</p>`, go: 'Show me how to play', skip: 'Skip, I know how to play' };
  const tourSteps = () => app.tourHello ? [HELLO].concat(TOUR) : TOUR;
  const canSwipe = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  // Teach me to play: the video (video/), framed in the sheet. "Read it instead" opens the screens below, and so does a video that won't load.
  // To swap the video: replace the files in video/ and change TEACH_V, so nobody gets the old one from their browser's memory.
  const TEACH_V = 2;
  function showTeach() {
    const end = () => { app.tourHello = false; }, read = () => { end(); showQuick(0); };
    openSheet(`<div class="teach"><h3>Teach me to play</h3>
      <video class="teachvid" src="video/teach-me.mp4?v=${TEACH_V}" poster="video/teach-me.jpg?v=${TEACH_V}" controls playsinline preload="metadata" width="720" height="1280"><track kind="captions" srclang="en" label="English" src="video/teach-me.vtt?v=${TEACH_V}"></video>
      <button class="btn" ${son(() => { end(); closeSheet(); if (!app.mode) showPlay('cpu'); })}>${app.mode ? 'Back to the game' : 'Got it, let’s play'}</button>
      <div class="tnav"><button class="link" ${son(read)}>Read it instead</button><button class="link" ${son(() => { end(); closeSheet(); })}>Close</button></div></div>`, end);
    const v = $('#sheet video'), p = v.play();
    v.onerror = () => { if (v.isConnected && !$('#sheet').classList.contains('hidden')) read(); };
    if (p && p.catch) p.catch(() => { }); // a browser that won't start it by itself: the play button is there
  }
  function showQuick(step, dir) {
    const steps = tourSteps();
    step = Math.max(0, Math.min(steps.length - 1, step | 0));
    const s = steps[step], last = step === steps.length - 1;
    const end = () => { app.tourHello = false; app.tourTok = null; };
    const finish = () => { end(); closeSheet(); if (!app.mode) showPlay('cpu'); };
    const skip = () => { end(); closeSheet(); };
    const next = () => app.tourHello && step === 0 ? showTeach() : showQuick(step + 1, 'l'), back = () => showQuick(step - 1, 'r');
    openSheet(`<div class="tour ${dir === 'l' ? 'sl' : dir === 'r' ? 'sr' : ''}"><div class="tdots">${steps.map((_, i) => `<i class="${i === step ? 'on' : i < step ? 'done' : ''}"></i>`).join('')}</div>
      ${step === 0 && canSwipe ? '<p class="thint">Swipe to flip through the cards</p>' : ''}
      <h3>${esc(typeof s.t === 'function' ? s.t() : s.t)}</h3>${s.h()}
      <button class="btn" ${son(last ? finish : next)}>${last ? (app.mode ? 'Got it, back to the game' : 'Got it, let’s play') : s.go || 'Got it'}</button>
      <div class="tnav">${step ? `<button class="link" ${son(back)}>← Back</button>` : '<span></span>'}
        ${last ? `<button class="link" ${son(() => { end(); showRules(); })}>Full rules</button>` : `<button class="link" ${son(skip)}>${s.skip || 'Skip'}</button>`}</div></div>`, end);
    const panel = $('#sheet .sheet-panel');
    panel.scrollTop = 0;
    app.tourTok = sheetTok; app.tourNav = { next: last ? null : next, back: step ? back : null };
    // swipe left for the next card, right for the one before; mostly-vertical drags still scroll the sheet
    let sx = null, sy = 0;
    panel.ontouchstart = e => { if (e.touches.length !== 1) { sx = null; return; } sx = e.touches[0].clientX; sy = e.touches[0].clientY; };
    panel.ontouchend = e => {
      if (sx == null) return;
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      const f = dx < 0 ? app.tourNav.next : app.tourNav.back; if (f) f();
    };
  }
  // arrow keys flip the walkthrough on a computer
  document.addEventListener('keydown', e => {
    if (app.tourTok == null || app.tourTok !== sheetTok || !sheetOpen() || /INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) return;
    const f = e.key === 'ArrowRight' ? app.tourNav.next : e.key === 'ArrowLeft' ? app.tourNav.back : null;
    if (f) { e.preventDefault(); f(); }
  });
  function showSkins() {
    const redo = () => { if (!app.mode && !app.page) refreshLobby(); showSkins(); };
    openSheet(`<h3>Colors</h3><p>Changes how the cards look. You can also switch during a game, from the ☰ menu. Themes are in Settings once you sign in.</p>
      ${lookPicker(son, redo)}
      <button class="btn ghost" ${son(closeSheet)}>Done</button>`);
  }
  // Feedback goes to the game's database when accounts are set up. If that fails for any reason,
  // the note is handed to the phone's share sheet (or copied) so it is never lost.
  function showFeedback() {
    const keep = ($('#fb') || {}).value || '';
    const submit = e => submitForm(e.target.closest('button'), async () => {
      const msg = $('#fb').value.trim();
      if (msg.length < 3) throw new Error('Type a quick note first.');
      const v = app.view;
      const ctx = { where: app.mode ? `${app.mode} game${v ? ', ' + v.phase + (v.phase === 'play' ? ' turn ' + v.turnNo : '') : ''}` : 'home screen',
        skin: curCards() + ' cards, ' + curFelt() + ' table', screen: window.innerWidth + 'x' + window.innerHeight, ua: navigator.userAgent.slice(0, 200) };
      try { await ACCT.feedback(msg, app.name || ($('#nm') || {}).value || '', ctx); }
      catch (err) {
        const text = 'Motley52 feedback: ' + msg;
        let shared = false, copied = false;
        if (navigator.share) { try { await navigator.share({ title: 'Motley52 feedback', text }); shared = true; } catch (e2) { } }
        if (shared) { closeSheet(); return; }
        if (navigator.clipboard) { try { await navigator.clipboard.writeText(text); copied = true; } catch (e3) { } }
        throw new Error(copied ? "Couldn't send it from here, so your note was copied. Paste it in a text to whoever invited you." : "Couldn't send it right now. Please try again in a bit.");
      }
      closeSheet(); toast('Thanks! Your feedback was sent.');
    });
    openSheet(`<h3>Send feedback</h3><p>Bugs, confusing moments, cards that feel too strong or too weak: all of it helps.</p>
      <textarea id="fb" maxlength="2000" rows="5" placeholder="What happened, and what did you expect?">${esc(keep)}</textarea>
      <div id="ferr" class="ferr"></div>
      <button class="btn" ${son(submit)}>Send</button>
      <button class="btn ghost" ${son(closeSheet)}>Cancel</button>`);
  }
  function go(fn) {
    const n = signedIn() ? ACCT.profile.username : (($('#nm') || {}).value || '').trim();
    if (ACCT.enabled && !ACCT.ready) return toast('One moment, loading your account…');
    if (!n) return toast('Enter your name first.');
    app.name = n; store.set('pkm-name', n); fn();
  }
  function randomCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let s = ''; for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)]; return s; }
  // /duel/ only forwards to the game: it gives a challenge its own preview when it is texted (duel/index.html)
  function shareUrl() { return location.origin + '/duel/?join=' + app.code + (app.name ? '&from=' + encodeURIComponent(app.name) : ''); }
  // the invitation, in the voice of the game. Used for the share text, the invite sheet and the link preview.
  const DUEL = 'a duel of Magic, Cunning and Brute';
  function duelLine(from) { return (from ? from + ' hath challenged thee' : 'Thou hast been challenged') + ' to ' + DUEL + '. What say ye?'; }

  // ---------- host ----------
  function startHost(code, resume) {
    app.mode = 'host'; app.code = code; app.seat = 0;
    history.replaceState(null, '', location.pathname + '?host=' + code);
    app.state = resume ? store.get('pkm-host-' + code) : null;
    if (app.state) app.view = E.viewFor(app.state, 0);
    store.set('pkm-last', { role: 'host', code });
    setStatus('Opening room…'); render(); hostPeer(); relayStart();
  }
  function hostPeer() {
    if (app.peer) { try { app.peer.destroy(); } catch (e) { } }
    if (!window.Peer) { setStatus(''); render(); return; }
    const peer = new Peer(PREFIX + app.code, PEER_OPTS); app.peer = peer;
    peer.on('open', () => { setStatus(app.conn ? '' : (app.state ? 'Waiting for your friend to reconnect…' : '')); render(); });
    peer.on('connection', conn => {
      conn.on('open', () => {
        if (app.conn && app.conn.open && app.conn !== conn) { try { app.conn.close(); } catch (e) { } }
        app.conn = conn; setStatus(''); render();
      });
      conn.on('data', msg => { if (conn.open) app.conn = conn; onHostMsg(conn, msg); });
      conn.on('close', () => { if (app.conn === conn) { app.conn = null; setStatus('Your friend disconnected. They can rejoin with the same link.'); render(); } });
    });
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch (e) { } }, 2000); });
    peer.on('error', err => {
      if (err.type === 'unavailable-id') { setStatus('Reopening room ' + app.code + '…'); render(); setTimeout(hostPeer, 5000); }
      else if (err.type === 'browser-incompatible') { setStatus("This browser can't do online play. Try Chrome or Safari."); render(); }
      else { if (!(app.conn && app.conn.open)) { setStatus('Connection trouble (' + err.type + '), retrying…'); render(); } setTimeout(() => { if (peer.disconnected && !peer.destroyed) try { peer.reconnect(); } catch (e) { } }, 3000); }
    });
  }
  function onHostMsg(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'hello') {
      const nm = String(msg.name || 'Friend').slice(0, 16);
      const gu = typeof msg.uid === 'string' && msg.uid.length < 64 ? msg.uid : null;
      if (!app.state || app.state.phase === 'over' && msg.fresh) { app.state = freshGame([app.name, nm], app.state && app.state.teams); app.state.meta = newMeta(gu); }
      else {
        app.state.players[1].name = nm;
        const m = app.state.meta;
        if (m && app.state.phase !== 'over' && !m.uids[1]) m.uids[1] = gu;
      }
      hostChanged();
      chatSync(); if (gchat.list.length) try { conn.send({ t: 'chatlog', list: gchat.list }); } catch (e) { }
    } else if (msg.t === 'chat') {
      chatFromRoom(msg, 1);
    } else if (msg.t === 'tomato') {
      tomatoIn(app.state && app.state.players[1].name);
    } else if (msg.t === 'action' && app.state) {
      const err = E.apply(app.state, 1, msg.a);
      if (err) conn.send({ t: 'err', msg: err }); else hostChanged();
    }
  }
  function hostChanged() {
    const m = app.state.meta;
    if (m && app.state.phase !== 'over' && !m.uids[0]) m.uids[0] = ACCT.uid();
    store.set('pkm-host-' + app.code, app.state);
    if (app.conn && app.conn.open) app.conn.send({ t: 'view', v: E.viewFor(app.state, 1) });
    app.view = E.viewFor(app.state, 0); render();
  }

  // ---------- guest ----------
  function startGuest(code) {
    app.mode = 'guest'; app.code = code; app.seat = 1; app.hostAt = null;
    history.replaceState(null, '', location.pathname + '?join=' + code);
    setStatus('Connecting to room ' + code + '…'); render();
    relayStart();
    if (!window.Peer) return;
    const peer = new Peer(undefined, PEER_OPTS); app.peer = peer;
    peer.on('open', guestConnect);
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch (e) { } }, 2000); });
    peer.on('error', err => {
      if (app.conn && app.conn.open) return scheduleGuest();
      if (err.type === 'peer-unavailable') setStatus(`Can't reach room ${code} yet. Make sure your friend has the game open. Retrying…`);
      else setStatus('Connection trouble (' + err.type + '), retrying…');
      render(); scheduleGuest();
    });
  }
  function scheduleGuest() { clearTimeout(app.retry); app.retry = setTimeout(guestConnect, 4000); }
  function guestConnect() {
    if (app.conn && app.conn.open) return;
    if (!app.peer || app.peer.destroyed) return;
    if (app.pending) { try { app.pending.close(); } catch (e) { } }
    if (app.peer.disconnected) { try { app.peer.reconnect(); } catch (e) { } scheduleGuest(); return; }
    const conn = app.peer.connect(PREFIX + app.code, { reliable: true }); app.pending = conn;
    conn.on('open', () => { app.conn = conn; setStatus(''); conn.send({ t: 'hello', name: app.name, uid: ACCT.uid() }); render(); });
    conn.on('data', onGuestMsg);
    conn.on('close', () => { if (app.conn === conn) { app.conn = null; setStatus('Lost connection. Reconnecting…'); render(); scheduleGuest(); relayHello(); } });
  }
  function onGuestMsg(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'view') {
      if (msg.v.phase === 'over') store.del('pkm-last'); else store.set('pkm-last', { role: 'guest', code: app.code, at: Date.now() });
      const v = E.migrate(msg.v), at = v.clock ? v.clock.at : null; // the host stamps the clock with its own device time
      E.syncClock(v, Date.now(), app.hostAt != null && at != null ? { at: app.hostAt } : null); app.hostAt = at;
      app.view = v; render();
    }
    else if (msg.t === 'err') toast(msg.msg);
    else if (msg.t === 'chat') chatFromRoom(msg, 0);
    else if (msg.t === 'tomato') tomatoIn(app.view && app.view.players[0].name);
    else if (msg.t === 'chatlog') chatLogFromHost(msg.list);
  }

  // ---------- relay ----------
  // Backup route through the game server, for when two devices can't reach each other
  // directly (different networks, mobile data). Same messages, and the host still runs the game.
  const direct = () => !!(app.conn && app.conn.open && !app.conn.relay);
  function relayStart() {
    relayStop();
    const mode = app.mode, code = app.code;
    const ch = ACCT.channel && ACCT.channel('pkm-room-' + code);
    if (!ch) { if (ACCT.enabled && !ACCT.ready) app.relayTm = setTimeout(relayStart, 1000); return; }
    const link = { relay: true, open: false, close() { },
      send(m) { try { ch.send({ type: 'broadcast', event: mode === 'host' ? 'h' : 'g', payload: { m } }); } catch (e) { } } };
    app.relay = { ch, link, tries: 0 };
    ch.on('broadcast', { event: mode === 'host' ? 'g' : 'h' }, ({ payload }) => relayMsg(link, payload && payload.m));
    ch.subscribe(st => {
      if (!app.relay || app.relay.link !== link) return;
      const was = link.open; link.open = st === 'SUBSCRIBED';
      if (link.open && mode === 'guest') { clearTimeout(app.relayTm); app.relayTm = setTimeout(relayHello, app.view ? 0 : 4000); } // give the direct route a head start
      if (link.open && mode === 'host' && app.conn === link && app.state) link.send({ t: 'view', v: E.viewFor(app.state, 1) });
      if (was && !link.open && app.conn === link) { setStatus(mode === 'host' ? 'Connection trouble, reconnecting…' : 'Lost connection. Reconnecting…'); render(); }
    });
  }
  function relayStop() {
    clearTimeout(app.relayTm);
    if (app.relay) { try { ACCT.dropChannel(app.relay.ch); } catch (e) { } }
    app.relay = null;
  }
  // guest: say hello over the relay, and keep trying until the host answers
  function relayHello() {
    clearTimeout(app.relayTm);
    const r = app.relay;
    if (!r || app.mode !== 'guest' || direct()) return;
    if (r.link.open) { r.link.send({ t: 'hello', name: app.name, uid: ACCT.uid() }); r.tries++; }
    if (r.tries === 3 && !app.view) { setStatus(`Can't reach room ${app.code} yet. Make sure your friend has the game open, and have them reload the page if it has been open a while. Retrying…`); render(); }
    app.relayTm = setTimeout(relayHello, 4000);
  }
  function relayMsg(link, m) {
    const r = app.relay;
    if (!r || r.link !== link || !m) return;
    if (app.mode === 'host') { app.conn = link; if (app.status) { setStatus(''); render(); } return onHostMsg(link, m); }
    clearTimeout(app.relayTm); r.tries = 0;
    if (!direct()) { app.conn = link; if (app.status) setStatus(''); }
    onGuestMsg(m);
  }

  // ---------- saved games ----------
  // A game between two signed-in players lives in the database, so either of them can close the page
  // and come back, and one player can have several games going. Both devices run the rules: whoever
  // moves applies it to the saved game and writes the whole game back. A version number goes up with
  // every save, so a device that is behind can never overwrite a newer game; it takes the newer game
  // and puts its own unsaved move back on top. (Both devices can read the whole game, hands included.)
  const cloud = { id: null, row: null, ver: 0, queue: [], dirty: false, saving: false, pulling: false, ch: null, poll: null, list: null, listAt: 0, listBusy: false };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function createCloud() {
    setStatus(''); toast('Creating your game…');
    for (let i = 0; i < 6; i++) {
      try { return openCloud(await ACCT.gameCreate(randomCode(), app.name, curTeams())); }
      catch (e) { if (!e.dup) return toast(e.message); } // that room code is in use: try another
    }
    toast("Couldn't create a game. Try again.");
  }
  // the join box takes any room code: a saved game if there is one, otherwise a live room
  async function joinCode(c) {
    if (ACCT.enabled && !ACCT.ready) return toast('One moment, loading your account…');
    if (ACCT.enabled && !ACCT.offline) {
      try {
        if (signedIn()) { const id = await ACCT.gameJoin(c); if (id) { app.name = ACCT.profile.username; return openGame(id); } }
        else {
          const n = $('#nm'); if (n) app.name = n.value.trim();
          closeSheet(); app.authJoin = c; return needAcct(() => joinCode(c));
        }
      } catch (e) { if (signedIn()) return toast(e.message); }
    }
    if (ACCT.enabled && !signedIn()) return needAcct(() => joinCode(c)); // accounts only: no guest seats
    go(() => { closeSheet(); startGuest(c); });
  }
  function openGame(id) {
    const tt = Object.values(tour.cache).find(t => t && t.matches && t.matches.some(m => m.game === id)), tm = tt && tt.matches.find(m => m.game === id);
    if (tm && notYet(tm)) { toast(tt.hourly ? `That match starts at ${hourOf(tt, tm.opens)} ${tzName(tt)}.` : `That match starts ${tourDay(tt, tm.day)} at ${hourText(tt.open_hour)} ${tzName(tt)}.`); history.replaceState(null, '', location.pathname); openTourney(tt.slug); return; }
    ACCT.gameGet(id).then(row => { if (row && row.tourney && row.status === 'over' && !row.state) { history.replaceState(null, '', location.pathname); toast('That match ended at its deadline before anyone played it.'); openTourney(row.tourney); }
      else if (row && isChal(row)) { history.replaceState(null, '', location.pathname); if (!app.mode) render(); showChallenge(row); } else if (row) openCloud(row); else { toast('That game is no longer there.'); history.replaceState(null, '', location.pathname); loadGames(true); } },
      e => toast(e.message));
  }
  function openCloud(row) {
    if (app.mode) leave();
    app.mode = 'cloud'; app.code = row.code; app.seat = row.host === ACCT.uid() ? 0 : 1; app.page = null;
    app.prev = null; app.seenEvent = null; app.seenCoin = null; app.seenPick = null; app.seenPeek = null; app.peek = null; app.logPrev = null; app.cues = []; app.ready = false; app.box = null; endHold();
    cloud.id = row.id; cloud.queue = []; cloud.dirty = false;
    history.replaceState(null, '', location.pathname + '?game=' + row.id);
    closeSheet(); setStatus('');
    cloudTake(row); cloudListen(); render();
    loadGames(); // for the count of other games waiting on me, shown on the menu button
  }
  function cloudTake(row) {
    cloud.row = row; cloud.ver = row.ver; app.code = row.code; cloud.wait = row.waiting_on;
    const was = app.state && app.state.clock;
    app.state = row.state || null;
    if (app.state) E.syncClock(E.migrate(app.state), Date.now(), was); // the other device stamped the clock, or left it alone
    // both players are in but nobody has dealt yet: deal now (if both devices do, the first save wins)
    if (!app.state && row.deck === 'motley' && !dealReady([row.host, row.guest]) && row.guest && !isChal(row) && row.status !== 'over') { // fetch the minted cards, then deal
      const id = row.id, ver = row.ver;
      const again = () => { if (cloud.id === id && !app.state && cloud.ver === ver) { cloudTake(cloud.row); render(); } };
      if (motley.busy !== id) { motley.busy = id; loadDeal([row.host, row.guest]).then(() => { motley.busy = null; again(); }, e => { motley.busy = null; if (cloud.id === id) toast(e.message); setTimeout(again, 5000); }); }
    } else if (!app.state && row.guest && !isChal(row) && row.status !== 'over') {
      const house = row.tourney && row.tskin !== false; // a yearly tournament's match wears Christmas or summer clothes; a hosted one is dealt like any other game
      app.state = freshGame([row.host_name, row.guest_name], row.teams, house ? row.deck !== 'space' : null, house && row.deck === 'space' ? 'summer' : row.deck);
      app.state.meta = { gid: uuid(), uids: [row.host, row.guest], at: Date.now() };
      if (row.chal) app.state.meta.chal = true; // began as a challenge: the deck wears the challenger's crest
      if (isReg(row.host) || isReg(row.guest)) Object.assign(app.state.meta, { unranked: true, regular: true }); // a Tavern Regular: always a friendly
      // a tournament match: Christmas Players in the pool, and it never goes on the leaderboard
      if (row.tourney) Object.assign(app.state.meta, { unranked: true, tourney: row.tourney, tmatch: row.tmatch });
      cloud.dirty = true; setTimeout(cloudFlush, 0);
    }
    if (app.state) reportLast(app.state.meta);
    app.view = app.state ? E.viewFor(app.state, app.seat) : null;
  }
  // what the home screen list needs to know about a game, kept beside the saved game itself
  function cloudPatch(st) {
    const over = st.phase === 'over', pl = st.players;
    const w = over ? null : st.pending.length ? st.pending[0].player : st.phase === 'draft' ? E.drafting(st)
      : st.phase === 'setup' ? (pl[0].ready ? (pl[1].ready ? null : 1) : pl[1].ready ? 0 : 2) : st.turn;
    return { state: st, status: over ? 'over' : 'active', waiting_on: w == null ? null : w, turn_no: st.turnNo || 0, winner: over ? st.winner : null };
  }
  function cloudChanged() { app.view = E.viewFor(app.state, app.seat); cloud.dirty = true; render(); cloudFlush(); }
  async function cloudFlush() {
    if (cloud.saving || !cloud.id) return;
    cloud.saving = true;
    const id = cloud.id;
    try {
      while (cloud.dirty && cloud.id === id) {
        const n = cloud.queue.length; cloud.dirty = false;
        let saved, row;
        const patch = cloudPatch(app.state);
        try { saved = await ACCT.gameSave(id, cloud.ver, patch); if (!saved) row = await ACCT.gameGet(id); }
        catch (e) {
          if (cloud.id !== id) return;
          if (/starts at 8 AM|tournament match ended at/.test(e.message)) { // a daily tournament match outside its hours (section 10)
            toast(e.message); cloud.queue = []; const tk = cloud.row && cloud.row.tourney; leave(); openTourney(tk || undefined); return;
          }
          if (/already have another game going/.test(e.message)) { // a rematch the database refused: put the finished game back
            toast(e.message); cloud.queue = [];
            const back = await ACCT.gameGet(id).catch(() => null);
            if (cloud.id === id && back) { cloudTake(back); render(); }
            loadGames(true); return;
          }
          cloud.dirty = true; setStatus("Can't save your move right now. Retrying…"); render(); await sleep(3000); continue;
        }
        if (cloud.id !== id) return;
        const hadStatus = !!app.status; if (hadStatus) setStatus('');
        if (saved) { cloud.ver++; cloud.queue.splice(0, n); cloudPing(); keeperPoke(id, patch); turnPush(id, patch); if (cloud.row) cloud.row.ver = cloud.ver; if (hadStatus) render(); continue; }
        if (!row) { toast('That game was removed.'); leave(); return; }
        // someone saved first: take their game, then put my unsaved moves back on top of it
        const mine = cloud.queue.splice(0), had = !!row.state;
        cloud.row = row; cloud.ver = row.ver;
        if (had) {
          const was = app.state && app.state.clock;
          app.state = row.state; E.syncClock(E.migrate(app.state), Date.now(), was);
          reportLast(app.state.meta);
          for (const a of mine) if (!E.apply(app.state, app.seat, a)) { cloud.queue.push(a); cloud.dirty = true; }
          if (cloud.queue.length < mine.length) toast('The game moved on while you were playing. Take another look.');
        } else cloud.dirty = true; // they only joined: my deal still stands
        app.view = E.viewFor(app.state, app.seat); render();
      }
    } finally { cloud.saving = false; }
  }
  // look for a newer save (called when the other player says they moved, and every few seconds as a backstop)
  // moved: the other player just said they saved, so fetch the game straight away instead of asking for its version first
  async function cloudPull(moved) {
    const id = cloud.id;
    if (id && moved === true && cloud.pulling) { cloud.again = id; return; } // a check is already under way and may have missed this save: look again after it
    if (!id || cloud.saving || cloud.dirty || cloud.pulling) return;
    cloud.pulling = true;
    try {
      if (moved !== true) {
        const ver = await ACCT.gameVer(id);
        if (cloud.id !== id || cloud.saving || cloud.dirty) return;
        if (ver == null) { toast('That game was removed.'); leave(); return; }
        if (ver <= cloud.ver) return;
      }
      const row = await ACCT.gameGet(id);
      if (cloud.id !== id || cloud.saving || cloud.dirty || !row || row.ver <= cloud.ver) return;
      cloudTake(row); render();
    } catch (e) { } finally { cloud.pulling = false; const again = cloud.again; cloud.again = null; if (again && again === cloud.id) cloudPull(true); }
  }
  function cloudListen() {
    const id = cloud.id, ch = ACCT.channel && ACCT.channel('pkm-game-' + id);
    if (ch) { cloud.ch = ch; ch.on('broadcast', { event: 'v' }, m => { if (cloud.id === id && !(m && m.payload && m.payload.ver <= cloud.ver)) cloudPull(true); }); ch.on('broadcast', { event: 'c' }, () => { if (cloud.id === id) chatLoad(true); }); ch.on('broadcast', { event: 'y' }, () => { if (cloud.id === id && chatKey() === gchat.key) gtype.in('opp'); }); ch.on('broadcast', { event: 's' }, m => { if (cloud.id === id && chatKey() === gchat.key) chatSeenIn(m && m.payload && m.payload.n); }); ch.on('broadcast', { event: 't' }, m => { if (cloud.id === id) tomatoIn(m && m.payload && m.payload.n); }); ch.subscribe(); }
    clearInterval(cloud.poll);
    let tick = 0; // chat is checked every 30 seconds too, in case a live message was missed
    cloud.poll = setInterval(() => { if (document.visibilityState !== 'hidden') { cloudPull(); if (++tick % 5 === 0) chatLoad(true); } }, 6000);
  }
  // A saved move that hands the game to the other player sends them a "your turn" notification
  // (if they switched notifications on). cloud.wait is who the game was waiting on before this save.
  function theirGo(w) { return w === 1 - app.seat || w === 2; }
  // against a Tavern Regular: wake the keeper so they move now (at most every few seconds)
  let pokeAt = 0;
  function keeperPoke(id, patch) {
    if (!isReg(cloudOpp()) || patch.status !== 'active' || !theirGo(patch.waiting_on) || !ACCT.keeperPoke || Date.now() - pokeAt < 4000) return;
    pokeAt = Date.now(); ACCT.keeperPoke({ game: id });
  }
  function turnPush(id, patch) {
    const was = cloud.wait; cloud.wait = patch.waiting_on;
    if (patch.status === 'active' && theirGo(patch.waiting_on) && !theirGo(was) && ACCT.turnPush) ACCT.turnPush(id);
  }
  function cloudPing() { try { if (cloud.ch) cloud.ch.send({ type: 'broadcast', event: 'v', payload: { ver: cloud.ver } }); } catch (e) { } }
  function cloudStop() {
    clearInterval(cloud.poll); cloud.poll = null;
    if (cloud.ch) { try { ACCT.dropChannel(cloud.ch); } catch (e) { } }
    cloud.ch = null; cloud.id = null; cloud.row = null; cloud.queue = []; cloud.dirty = false; cloud.listAt = 0;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') return;
    if (app.mode === 'cloud') { cloudPull(); chatLoad(true); } else if (!app.mode) loadGames();
  });
  function cancelCloud() {
    const id = cloud.id;
    ACCT.gameDelete(id).then(() => { toast('Game cancelled.'); if (cloud.id === id) leave(); }, e => toast(e.message));
  }
  // saved games, and games against the computer (Dec 15): those used to have only "Leave game", so they could never be ended
  async function forfeitGame() {
    const st = app.state;
    const ok = await choose('Forfeit this game?', [{ label: 'Yes, forfeit', sub: `${esc(app.view.players[1 - app.seat].name)} wins the game`, value: 1 }]);
    if (!ok || !app.state || (app.mode === 'cpu' && app.state !== st)) return;
    act({ type: 'forfeit' });
  }

  // ----- the "Your games" list on the home screen -----
  function loadGames(force) {
    if (!signedIn() || ACCT.offline || cloud.listBusy || (!force && Date.now() - cloud.listAt < 8000)) return;
    cloud.listBusy = true; cloud.listAt = Date.now();
    const uid = ACCT.uid();
    ACCT.gameList().then(list => {
      cloud.listBusy = false;
      if (ACCT.uid() !== uid) return;
      list.forEach(g => { if (g.opens) g.soon = tooSoon(g); }); // so the page redraws by itself when a match opens
      const same = JSON.stringify(list) === JSON.stringify(cloud.list);
      const was = otherTurns();
      cloud.list = list; reportFinished(list); PUSH.badge(myTurnCount());
      if (!same && !app.mode && !app.page) renderLobby();
      else if (!app.mode) navPaint();
      else if (app.mode && app.view) {
        if (app.menuOpen && sheetOpen()) showMenu(); // the menu's game list is on screen: keep it current
        else if (was !== otherTurns()) render(); // the count on the menu button changed
        else pinsPaint();
      }
    }, () => { cloud.listBusy = false; });
  }
  setInterval(() => { if ((app.mode ? app.view : !app.page || signedIn()) && document.visibilityState !== 'hidden') loadGames(); }, 20000);
  function gameSeat(g) { return g.host === ACCT.uid() ? 0 : 1; }
  // a tournament match whose day hasn't come: nobody can move in it yet, so it is nobody's turn
  function tooSoon(g) { return g.status === 'active' && !!g.opens && new Date(g.opens).getTime() > tourNow(); }
  function opensText(g) {
    const d = new Date(g.opens), day = x => x.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    const when = day(d) === day(new Date()) ? 'today' : day(d) === day(new Date(Date.now() + 864e5)) ? 'tomorrow' : day(d);
    return `Starts ${when}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(':00', '')}`;
  }
  function myMove(g) { return g.status === 'active' && !tooSoon(g) && (g.waiting_on === gameSeat(g) || g.waiting_on === 2); }
  function myTurnCount() { return signedIn() && cloud.list ? cloud.list.filter(g => myMove(g) || chalIn(g)).length : 0; }
  // challenges: a saved game that has not started yet, waiting for the challenged player (the guest) to answer
  const CHAL_DAYS = 7, CHAL_MAX = 20;
  function isChal(g) { return g.status === 'challenge'; }
  function chalLeft(g) { return CHAL_DAYS * 864e5 - (Date.now() - new Date(g.created_at).getTime()); }
  function chalOpen(g) { return isChal(g) && chalLeft(g) > 0; }
  function chalIn(g) { return chalOpen(g) && g.guest === ACCT.uid(); }
  function chalOut(g) { return chalOpen(g) && g.host === ACCT.uid(); }
  function chalWith(id) { return signedIn() && cloud.list ? cloud.list.find(g => chalOpen(g) && (g.host === id || g.guest === id)) : null; }
  // one game at a time between two players (tournament matches aside): the other game in progress or open
  // challenge I have with this player, if any. The database enforces the same rule (games_pair_busy).
  function busyWith(id, skip) {
    if (!id || !signedIn() || !cloud.list) return null;
    return cloud.list.find(g => g.id !== skip && !g.tourney && (g.status === 'active' || chalOpen(g)) && (g.host === id || g.guest === id)) || null;
  }
  function cloudOpp() { const r = cloud.row; return r ? (r.host === ACCT.uid() ? r.guest : r.host) : null; }
  function chalExpires(g) { const d = Math.ceil(chalLeft(g) / 864e5); return d <= 1 ? 'expires today' : `expires in ${d} days`; }
  function modeName(t) { return t === 'wild' ? 'Wild Hearts' : (TEAMS.find(x => x[0] === t) || TEAMS[0])[1]; } // games from before Wild Hearts was retired keep its name
  function ago(iso) {
    const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' hr ago' : Math.round(m / 1440) + ' d ago';
  }
  // ----- switching games from the in-game menu -----
  // my other games that have started or are waiting for a friend (not the one on screen, not finished ones)
  function otherGames() {
    if (!signedIn() || !cloud.list) return [];
    return cloud.list.filter(g => g.id !== cloud.id && (g.status === 'active' || g.status === 'waiting'))
      .sort((a, b) => (myMove(b) ? 1 : 0) - (myMove(a) ? 1 : 0));
  }
  function otherTurns() { return otherGames().filter(myMove).length; }
  function switchHtml() {
    if (!signedIn()) return '';
    const list = otherGames(), chal = (cloud.list || []).filter(chalIn).length;
    const saved = app.mode === 'cloud';
    return `<p style="margin:0">Switch game</p>
      ${list.length ? `<div class="games switch">${list.map(g => {
        const seat = gameSeat(g), opp = seat ? g.host_name : g.guest_name, mine = myMove(g);
        const what = g.status === 'waiting' ? `Waiting for a friend to join · code ${esc(g.code)}` : mine ? '▶ Your turn' : tooSoon(g) ? opensText(g) : g.waiting_on == null ? 'Starting…' : 'Their turn';
        return `<button class="opt grow ${mine ? 'on' : ''}" ${son(() => switchGame(g.id))}>${g.tourney ? tourIco(g) + ' ' : ''}${opp ? 'vs ' + esc(opp) : 'New game'}
          <small>${what} · ${g.tourney ? 'Tournament' : gameName(g)}${tooSoon(g) ? '' : ' · ' + ago(g.updated_at)}</small></button>`;
      }).join('')}</div>
      ${saved ? '' : `<p class="muted" style="margin:6px 0 0;font-size:12px">Careful: this game isn't saved, so switching ends it.</p>`}`
      : `<p class="muted" style="margin:4px 0 0;font-size:12px">${cloud.list ? 'No other games going right now.' : 'Loading your games…'}</p>`}
      <div style="height:10px"></div>
      ${chal ? `<p class="muted" style="margin:6px 0 0;font-size:12px">⚔️ ${chal === 1 ? 'A challenge is' : chal + ' challenges are'} waiting for you on the Games tab.</p>` : ''}`;
  }
  // ---------- the Arcade (Dec 11): quiet ways in ----------
  // The Arcade is its own page (/arcade/). A saved game waits for you there and back; any other kind of game
  // (a room, the computer, pass and play) would end on leaving, so no link shows during one of those.
  // Closed since Dec 30, 2026 (Ruston: back to the base game). true brings every link back, with the rest of section 59 in schema.sql.
  // Back since Dec 31, 2026 (Ruston): the one way in is the cabinet button at the far right of the Tavern's top, right of the fiddle.
  const ARCADE_OPEN = true;
  function arcadeOk() { return ARCADE_OPEN && signedIn() && (!app.mode || app.mode === 'cloud'); }
  function goArcade(to, tries) {
    if (app.mode === 'cloud' && (cloud.saving || cloud.dirty) && (tries || 0) < 12) { // let a move on its way to the server finish saving
      if (!tries) toast('Saving your move…');
      return setTimeout(() => goArcade(to, (tries || 0) + 1), 400);
    }
    location.href = '/' + (to || 'arcade/');
  }
  // the in-game menu only points at the Arcade when no game is waiting on me: not this one, not any other
  function betweenTurns() {
    if (!arcadeOk() || app.mode !== 'cloud' || !cloud.list || otherTurns()) return false;
    const v = app.view, g = cloud.list.find(x => x.id === cloud.id);
    if (g && myMove(g)) return false;
    return !(v && v.phase !== 'over' && (v.turn === v.me || (v.pending && v.pending.length) || v.phase !== 'play'));
  }
  // let a move that is still on its way to the server finish saving before leaving this game
  function switchGame(id, tries) {
    if (app.mode === 'cloud' && (cloud.saving || cloud.dirty) && (tries || 0) < 12) {
      if (!tries) toast('Saving your move…');
      return setTimeout(() => switchGame(id, (tries || 0) + 1), 400);
    }
    app.menuOpen = false; closeSheet(); toast('Opening game…');
    openGame(id);
  }
  function gamesHtml() {
    if (!signedIn()) return noticeBox();
    loadGames();
    const list = (cloud.list || []).filter(g => !isChal(g) || chalOpen(g)); // an expired challenge just drops off
    const tb = noticeBox();
    if (!list.length) return tb;
    const rank = g => chalIn(g) ? 0 : myMove(g) ? 1 : g.status === 'active' ? 2 : g.status === 'over' ? 4 : 3;
    const rows = list.slice().sort((a, b) => rank(a) - rank(b));
    return `${tb}<div class="games"><h4>Games</h4>${rows.map(g => {
      const seat = gameSeat(g), opp = seat ? g.host_name : g.guest_name, mine = myMove(g);
      if (chalIn(g)) return `<div class="opt on chal">⚔️ ${esc(g.host_name)} challenged you
        <small>${gameName(g)} · ${ago(g.created_at)} · ${chalExpires(g)}</small>
        <div class="pair"><button class="btn" ${on(() => acceptChallenge(g))}>Accept</button><button class="btn ghost" ${on(() => dropChallenge(g))}>Decline</button></div></div>`;
      if (isChal(g)) return `<button class="opt grow" ${on(() => showChallenge(g))}>vs ${esc(g.guest_name)}
        <small>⚔️ Challenge sent · ${gameName(g)} · ${chalExpires(g)}</small></button>`;
      const what = g.status === 'waiting' ? `Waiting for a friend to join · code ${esc(g.code)}`
        : g.status === 'over' ? (g.winner === seat ? '🏆 You won' : 'You lost')
        : mine ? (g.turn_no ? '▶ Your turn' : '▶ Ready to start') : tooSoon(g) ? opensText(g) : g.waiting_on == null ? 'Starting…' : 'Their turn';
      const oppId = seat ? g.host : g.guest;
      const counts = g.status === 'active' && !g.tourney && oppId && !(g.meta && g.meta.unranked) ? gameCounts(oppId, g.meta && g.meta.gid, beganAt(g.meta, g)) : null;
      const rkTag = counts == null ? '' : counts ? ' · 🏆 Ranked' : ' · Friendly';
      return `<button class="opt grow ${mine ? 'on' : ''} ${g.status === 'over' ? 'done' : ''}" ${on(() => openGame(g.id))}>${g.tourney ? tourIco(g) + ' ' : ''}${opp ? 'vs ' + esc(opp) : 'New game'}
        <small>${g.tourney ? tourWhat(g) + ' · ' : ''}${what}${rkTag}${tooSoon(g) ? '' : ' · ' + ago(g.updated_at)}</small></button>`;
    }).join('')}</div>`;
  }
  // ranked results count once both players report. In a saved game the loser may never open the final
  // board, so finished games are also reported from the home screen list.
  // 'repeat' is a saved game that doesn't count on the leaderboard (not the first game the pair started that day): it still earns badges
  const saved = s => s === 'recorded' || s === 'repeat';
  function markReported(gid) { const r = store.get('pkm-reported') || []; if (!r.includes(gid)) { r.push(gid); store.set('pkm-reported', r.slice(-60)); } }
  function reportFinished(list) {
    const me = ACCT.uid(), done = store.get('pkm-reported') || [];
    for (const g of list) {
      const m = g.meta, seat = gameSeat(g);
      reportLast(m);
      if (g.status !== 'over' || g.winner == null || !m || m.unranked || !m.gid || !m.uids || !m.uids[0] || !m.uids[1] || m.uids[0] === m.uids[1] || m.uids[seat] !== me) continue;
      if (done.includes(m.gid) || app.reports[m.gid]) continue;
      app.reports[m.gid] = { status: 'sending', tries: 0 };
      ACCT.report(m.gid, m.uids[1 - seat], g.winner === seat, g.turn_no, statsFor(g.sum, m.uids)).then(s => { app.reports[m.gid].status = s; markReported(m.gid); if (saved(s)) app.recFor = null; },
        () => { delete app.reports[m.gid]; });
    }
  }
  // A rematch deals a new game over the finished one, so the new game carries the old result (meta.last).
  // Whoever had not opened the finished board yet reports it from here, or the result would never count.
  function lastResult(st) {
    const m = st && st.meta;
    if (!m || m.unranked || !m.gid || !m.uids || st.phase !== 'over' || (st.winner !== 0 && st.winner !== 1)) return null;
    return { gid: m.gid, uids: m.uids.slice(), winner: st.winner, turns: st.turnNo || 0, sum: st.sum || null };
  }
  function reportLast(meta) {
    const l = meta && meta.last, me = ACCT.uid(), u = l && l.uids;
    if (!l || !me || !l.gid || !u || !u[0] || !u[1] || u[0] === u[1] || (l.winner !== 0 && l.winner !== 1)) return;
    const seat = u[0] === me ? 0 : u[1] === me ? 1 : -1;
    if (seat < 0 || (store.get('pkm-reported') || []).includes(l.gid) || app.reports[l.gid]) return;
    app.reports[l.gid] = { status: 'sending', tries: 0 };
    ACCT.report(l.gid, u[1 - seat], l.winner === seat, l.turns, statsFor(l.sum, u)).then(s => { app.reports[l.gid].status = s; markReported(l.gid); if (saved(s)) { app.recFor = null; for (const x of u) if (profs[x]) profs[x].at = 0; } },
      () => { delete app.reports[l.gid]; });
  }

  // ---------- Christmas Tournament ----------
  // A 16-player double elimination bracket (section 10 of supabase/schema.sql). The database runs it: it seats every
  // match as a saved game, moves winners and losers on, and ends matches that run past their deadline. This is the
  // home screen button and the tournament page (linkable: ?tourney=1).
  // tour.slug: the tournament the page (or the game on screen) is about, by slug or id, and tour.data its state. HOUSE is the yearly
  // one (whichever the database says is current). Players host their own too (section 61 of schema.sql), so each one loaded
  // is kept in tour.cache, by slug and by id; the Games tab's box for the yearly one reads tourOf(HOUSE).
  const HOUSE = '';
  const tour = { slug: HOUSE, data: null, at: {}, busy: {}, swept: 0, cache: {} };
  const tourOf = key => tour.cache[key] || null;
  function loadTourney(force, slug) {
    const key = slug == null ? tour.slug : slug;
    if (!ACCT.enabled || !ACCT.ready || ACCT.offline || !ACCT.tourney || tour.busy[key] || (!force && Date.now() - (tour.at[key] || 0) < 15000)) return;
    tour.busy[key] = true; tour.at[key] = Date.now();
    const old = tourOf(key);
    // every few minutes, ask the database to end any match that is past its deadline (it does nothing otherwise)
    const sweep = old && old.status === 'live' && Date.now() - tour.swept > 5 * 60000 ? (tour.swept = Date.now(), ACCT.tourneySweep().catch(() => 0)) : Promise.resolve(0);
    sweep.then(() => ACCT.tourney(key)).then(t => {
      tour.busy[key] = false;
      let first = false;
      const same = JSON.stringify(Object.assign({}, t, { now: 0 })) === JSON.stringify(Object.assign({}, old, { now: 0 }));
      tour.cache[key] = t; if (t) { tour.cache[t.slug] = t; tour.cache[t.id] = t; }
      if (key === tour.slug || (t && (t.slug === tour.slug || t.id === tour.slug))) { tour.data = t; if (!t && !tour.got) first = true; tour.got = true; }
      if (t) tour.skew = new Date(t.now).getTime() - Date.now(); // the deadline runs on the database's clock
      if ((!same || first) && !app.mode && (!app.page || app.page === 'tourney')) render(); // first: a link to one that is not there
      else if (!same && app.mode && app.state && tourGame(app.state)) render(); // the midnight moon needs the match's day
    }, () => { tour.busy[key] = false; });
  }
  setInterval(() => { if (!app.mode && (!app.page || app.page === 'tourney') && document.visibilityState !== 'hidden') { loadTourney(); if (!app.page) loadTourney(false, HOUSE); } }, 20000);
  // "Winners round 2", "Losers final", "Final"
  // fit: until it starts, a tournament that sizes its bracket to the entries is shown as the bracket it would be right now
  function tourSize(t) { return !t ? 16 : t.fit ? [16, 32, 64].find(n => t.entries.length <= n) || 128 : nightOpen(t) ? (t.entries.length > 8 ? 16 : 8) : t.size || 16; }
  // a one-night tournament (schema section 64) before it starts: its format follows the head count when the bracket is drawn. Up to 8 play a
  // consolation bracket ('third'); 9 to 16 play single elimination. Shown as what it would be right now
  function nightOpen(t) { return !!(t && t.hourly && t.status === 'open' && t.entries); }
  function tourFormat(t) { return nightOpen(t) ? (t.entries.length > 8 ? 'single' : 'third') : t && t.format; }
  function matchName(id, t) {
    t = t || tour.data;
    const m = /^([WLF])(\d+)/.exec(id || ''); if (!m) return 'Match';
    const size = tourSize(t), k = Math.round(Math.log2(size)), r = +m[2];
    if (t && tourFormat(t) === 'third') { // a consolation bracket (schema section 64): the losers play on, but only for third place
      if (m[1] === 'F') return r === 3 ? 'Match for third' : 'Final';
      return m[1] === 'W' ? (r === k - 1 ? 'Semifinal' : 'Round ' + r) : 'Consolation round ' + r;
    }
    if (t && tourFormat(t) === 'single') { // single elimination: rounds, then the final and the match for third on the same day
      if (m[1] === 'F') return r === 3 ? 'Match for third' : 'Final';
      return r === k - 1 ? 'Semifinal' : r === k - 2 ? 'Quarterfinal' : 'Round ' + r;
    }
    if (m[1] === 'F') return r === 1 ? 'Final' : 'Final, deciding game';
    if (m[1] === 'W') return r === k ? 'Winners final' : 'Winners round ' + r;
    return r === 2 * (k - 1) ? 'Losers final' : 'Losers round ' + r;
  }
  // a tournament game in a list: "Tournament, winners round 1", or "Ruston's Melee, semifinal"
  function tourWhat(g) {
    const t = tourOf(g.tourney); if (!t && g.status !== 'over') loadTourney(false, g.tourney);
    return `${t && t.hosted ? esc(t.name) : 'Tournament'}${t ? ', ' + matchName(g.tmatch, t).toLowerCase() : ''}`;
  }
  function tourName(t, id) { const e = id && t.entries.find(x => x.id === id); return e ? e.name : ''; }
  function tourMine(t) { const me = ACCT.uid(); return me && t ? t.matches.filter(m => m.p1 === me || m.p2 === me) : []; }
  // when a match must be finished by, as "Mon, Dec 8, 3:00 PM"
  function tourDeadline(t, m) {
    if (t.hourly && m.due) return dueText(t, m);
    if (t.daily && m.due) return dueText(t, m) + ' ' + tourDay(t, m.day);
    const d = new Date(new Date(m.ready).getTime() + t.match_hours * 3600e3 - (tour.skew || 0));
    return d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  // ---- the daily schedule: every match has its own day, 8 AM to close_hour (10 PM) in the tournament's time zone (Central)
  const TZ_NAME = { 'America/Chicago': 'Central', 'America/New_York': 'Eastern', 'America/Denver': 'Mountain', 'America/Los_Angeles': 'Pacific' };
  function tzName(t) { return TZ_NAME[t.tz] || t.tz; }
  function hourText(h) { return h % 24 === 0 ? 'midnight' : h === 12 ? 'noon' : (h % 12) + (h < 12 ? ' AM' : ' PM'); }
  // the hour a match must be finished by: "10 PM", or "midnight" (Day 1 of the 2026 Christmas Tournament)
  function dueText(t, m) {
    if (!m || !m.due) return hourText((t && t.close_hour) || 24);
    return hourText(+new Date(m.due).toLocaleString('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: (t && t.tz) || 'America/Chicago' }));
  }
  // a one-night tournament (schema section 64): a round an hour. "8 PM" for a moment, and for the round played on "day" n
  function hourOf(t, at) { return hourText(+new Date(at).toLocaleString('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: (t && t.tz) || 'America/Chicago' })); }
  function roundAt(t, n) { return hourOf(t, Date.parse(t.hourly) + (n - 1) * 3600e3); }
  function tourHours(t) { return `${hourText(t.open_hour)} to ${hourText(t.close_hour || 24)} ${tzName(t)}`; }
  // today's matches when they end at another hour than the rest
  function tourToday(t) { const m = (t.matches || []).find(x => x.due && !notYet(x) && new Date(x.due).getTime() > tourNow()); return m && dueText(t, m) !== hourText(t.close_hour || 24) ? dueText(t, m) : ''; }
  // "Wed, Dec 10" for day n of the bracket (needs day1, so only once it has started)
  function tourDay(t, n) {
    if (!t.day1) return 'day ' + n;
    const d = new Date(t.day1 + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n - 1);
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  }
  function tourEve(t) { return tourDay(t, 0); } // the day before Day 1, when joining closes at midnight
  function tourNow() { return Date.now() + (tour.skew || 0); } // the database's clock
  function notYet(m) { return !!(m && m.opens && new Date(m.opens).getTime() > tourNow()); }
  // which rounds are played on each day: from the bracket once it exists, worked out from the size before that
  function tourDays(t) {
    const days = {};
    const add = (d, id) => { (days[d] = days[d] || []).includes(id) || days[d].push(id); };
    if (t.matches && t.matches.length) t.matches.filter(m => m.day && (m.id !== 'F2' || m.p1 || !t.matches.some(x => x.id === 'F1' && x.w))).forEach(m => add(m.day, m.b === 'F' ? m.id : m.b + m.r));
    else if (tourFormat(t) === 'single') { const k = Math.round(Math.log2(tourSize(t)));
      for (let r = 1; r < k; r++) add(r, 'W' + r);
      add(k, 'F1'); add(k, 'F3'); }
    else if (tourFormat(t) === 'third') { const k = Math.round(Math.log2(tourSize(t)));
      for (let r = 1; r < k; r++) add(r, 'W' + r);
      for (let q = 1; q <= 2 * (k - 2); q++) add(q + 1, 'L' + q);
      add(2 * k - 2, 'F1'); add(2 * k - 2, 'F3'); }
    else { const k = Math.round(Math.log2(tourSize(t)));
      for (let r = 1; r <= k; r++) add(r, 'W' + r);
      for (let q = 1; q <= 2 * (k - 1); q++) add(q + 1, 'L' + q);
      add(2 * k, 'F1'); add(2 * k + 1, 'F2'); }
    return Object.keys(days).map(Number).sort((a, b) => a - b).map(d => ({ d, rounds: days[d].sort((a, b) => (a[0] === 'W' ? 0 : a[0] === 'L' ? 1 : 2) - (b[0] === 'W' ? 0 : b[0] === 'L' ? 1 : 2)) }));
  }
  function scheduleHtml(t) {
    const me = ACCT.uid(), mineDays = new Set(tourMine(t).map(m => m.day));
    if (t.hourly) { const at = Math.floor((tourNow() - Date.parse(t.hourly)) / 3600e3) + 1;
      return `<div class="box tsched"><h3>Tonight's schedule</h3><p class="muted">A round an hour, ${tzName(t)} time. Be there on the hour: each round ends when the next one starts.${nightOpen(t) ? (t.entries.length > 8 ? ' With 9 or more in, it is single elimination.' : ' This is the schedule for up to 8. If a 9th joins, it becomes single elimination for up to 16.') : ''}</p>
        ${tourDays(t).map(x => `<div class="mrow ${me && mineDays.has(x.d) ? 'me' : ''}"><span><b>${roundAt(t, x.d)}</b>${t.status === 'live' && x.d === at ? ' · now' : ''}</span><span>${x.rounds.map(id => esc(matchName(id, t))).join(', ')}</span></div>`).join('')}</div>`; }
    const here = new Date(tourNow()).toLocaleDateString('en-CA', { timeZone: t.tz }); // today in the tournament's time zone, YYYY-MM-DD
    const today = t.day1 ? Math.round((Date.parse(here + 'T00:00:00Z') - Date.parse(t.day1 + 'T00:00:00Z')) / 864e5) + 1 : 0;
    return `<div class="box tsched"><h3>Schedule</h3>
      <p class="muted">${t.day1 ? '' : 'Day 1 is the day after the bracket fills. '}${t.fit ? 'This is for up to ' + tourSize(t) + ' players. ' : ''}One match a day, ${tourHours(t)}.${tourToday(t) ? ` Today's matches run to ${tourToday(t)}.` : ''}</p>
      ${tourDays(t).map(x => `<div class="mrow ${me && mineDays.has(x.d) ? 'me' : ''}"><span><b>${t.day1 ? esc(tourDay(t, x.d)) : 'Day ' + x.d}</b>${t.day1 && x.d === today ? ' · today' : ''}</span><span>${x.rounds.map(id => esc(matchName(id, t) + (id === 'F2' ? ' (if needed)' : ''))).join(', ')}</span></div>`).join('')}</div>`;
  }
  // ---- hourglasses and the midnight moon: tournament games show each player's turn clock as a small hourglass
  // (sand drains as time is used, and falls only for the player whose clock is running), and the time left until the match's deadline.
  // Tick in place every second, so the board is not redrawn.
  function tourGame(v) { return !!(v && v.meta && v.meta.tourney); }
  function tourMatchOf(v) {
    if (tourGame(v) && tour.slug !== v.meta.tourney && (!tour.data || tour.data.id !== v.meta.tourney)) { tour.slug = v.meta.tourney; tour.data = tourOf(v.meta.tourney); }
    const t = tour.data; if (!tourGame(v) || !t || t.id !== v.meta.tourney) { if (tourGame(v)) loadTourney(); return null; }
    return (t.matches || []).find(m => m.id === v.meta.tmatch) || null;
  }
  function clockText(ms) { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); }
  function candleState(st, seat) {
    const now = Date.now(), ms = [0, 1].map(p => E.clockMs(st, p, now));
    const full = Math.max(60 * 60e3, Math.max(ms[0], ms[1]) * 1.15); // an hour of sand, more if a player needs it
    return { ms: ms[seat], left: Math.max(0, 1 - ms[seat] / full), lit: !!(st.clock && st.clock.who === seat && st.phase !== 'over') };
  }
  // a small drawn hourglass: the top bulb holds what is left, the bottom what is used; sand falls only while running
  function hourglassSvg(left, run) {
    const H = 7.4, t = H * left, u = H * (1 - left), hw = d => 0.6 + 3.1 * d / 7.6, f = n => n.toFixed(2); // half-width of the glass d above/below the neck
    const top = t > .15 ? `<path class="sand" d="M${f(7 - hw(t))} ${f(9.6 - t)}H${f(7 + hw(t))}L7.6 9.6H6.4z"/>` : '';
    const bot = u > .15 ? `<path class="sand" d="M${f(7 - hw(7.6))} 17.6H${f(7 + hw(7.6))}L${f(7 + hw(7.6 - u))} ${f(17.6 - u)}H${f(7 - hw(7.6 - u))}z"/>` : '';
    return `<svg class="hg" viewBox="0 0 14 20" aria-hidden="true">${top}${bot}${run ? '<line class="fall" x1="7" y1="9.8" x2="7" y2="17.4"/>' : ''}
      <path d="M3 2C3 6.6 6.4 8.2 6.4 10S3 13.4 3 18h8C11 13.4 7.6 11.8 7.6 10S11 6.6 11 2z" fill="#ffffff1c" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="M1.5 1.2h11M1.5 18.8h11" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`;
  }
  function candleHtml(v, seat) {
    if (!tourGame(v) || !app.state) return '';
    const c = candleState(app.state, seat);
    return `<span class="cdl ${c.lit ? 'lit' : ''}" data-clk="${seat}" title="Time on the turn clock">${hourglassSvg(c.left, c.lit)}<em>${clockText(c.ms)}</em></span>`;
  }
  function moonLeft(v) { const m = tourMatchOf(v); return m && m.due ? new Date(m.due).getTime() - tourNow() : null; }
  function moonText(ms) { if (ms <= 0) return 'time'; const mm = Math.ceil(ms / 60e3), h = Math.floor(mm / 60);
    return h ? h + 'h ' + (mm % 60) + 'm' : mm + 'm'; }
  function moonHtml(v) {
    if (!tourGame(v) || v.phase === 'over') return '';
    const ms = moonLeft(v); if (ms == null) return '';
    return `<span class="moon ${ms < 3600e3 ? 'late' : ''}" title="The match is decided at ${dueText(tour.data, tourMatchOf(v))}"><b>🌙</b><span>${moonText(ms)}</span></span>`;
  }
  setInterval(() => {
    if (!app.mode || !app.state || !tourGame(app.state) || document.visibilityState === 'hidden') return;
    document.querySelectorAll('.cdl[data-clk]').forEach(el => {
      const c = candleState(app.state, +el.dataset.clk), hg = el.querySelector('.hg'), em = el.querySelector('em');
      el.classList.toggle('lit', c.lit); if (hg) hg.outerHTML = hourglassSvg(c.left, c.lit); if (em) em.textContent = clockText(c.ms);
    });
    const mo = document.querySelector('.moon'), ms = moonLeft(app.state);
    if (mo && ms != null) { mo.classList.toggle('late', ms < 3600e3); mo.lastElementChild.textContent = moonText(ms); }
  }, 1000);
  function midnightText(v) {
    const M = v.midnight, at = M.at || 'midnight', w = v.winner, nm = v.players[w].name, ln = v.players[1 - w].name;
    const mins = ms => { const s = Math.round(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    if (M.by === 'noshow') return `${ln} had not made a move by ${at}, so ${nm} advances.`;
    if (M.by === 'noshows') return `Neither player had made a move by ${at}, so ${nm} advances as the higher seed.`;
    return M.by === 'stall' ? `The match ran to ${at} while the game was waiting on ${ln}, so ${nm} wins.`
      : M.by === 'clock' ? `The match ran to ${at}. ${nm} wins with less time on the clock (${mins(M.n[w])} to ${mins(M.n[1 - w])}).`
      : `The match ran to ${at} with the clocks level, so ${nm} advances as the higher seed.`;
  }
  // whole days from today to a date ('YYYY-MM-DD'), both in the tournament's time zone
  function daysTo(t, ymd) {
    const here = new Date(tourNow()).toLocaleDateString('en-CA', { timeZone: t.tz || 'America/Chicago' });
    return Math.round((Date.parse(ymd + 'T00:00:00Z') - Date.parse(here + 'T00:00:00Z')) / 864e5);
  }
  // the Christmas Tournament's row in the notice box, with a tile on the left (days to go, today's day of the bracket,
  // or the tree once it is over)
  function tourneyRow() {
    if (!ACCT.enabled) return '';
    loadTourney(false, HOUSE);
    const t = tourOf(HOUSE); if (!t || t.status === 'off') return '';
    if (t.status === 'done') return winnersBox(t);
    const me = ACCT.uid(), inIt = !!me && t.entries.some(e => e.id === me);
    const live = tourMine(t).find(m => m.game && !m.w);
    let tile, sub, tag;
    if (t.status === 'open' && t.start_day) {
      const d = daysTo(t, t.start_day);
      tile = d > 0 ? `<b${d > 99 ? ' class="long"' : ''}>${d}</b><i>${d === 1 ? 'DAY' : 'DAYS'}</i>` : `<b>${tourIco(t)}</b><i>TODAY</i>`;
      sub = `${inIt ? 'You are in' : t.entries.length >= t.size ? 'Full' : 'Join now'} · starts ${esc(tourDay(t, 1))}`;
      tag = 'Top ranked players get 1st round byes. Prove thy mettle ere the bells toll!';
    } else if (t.status === 'open') {
      tile = `<b>${t.entries.length}</b><i>OF ${t.size}</i>`;
      sub = inIt ? 'You are in' : t.entries.length >= t.size ? 'Full' : 'Join now';
      tag = 'Starts the moment the bracket is full';
    } else {
      const n = t.day1 ? daysTo(t, t.day1) * -1 + 1 : 0;
      tile = n >= 1 ? `<b>${n}</b><i>DAY</i>` : `<b>${tourIco(t)}</b><i>LIVE</i>`;
      sub = live ? (notYet(live) ? `Your next match: ${esc(tourDay(t, live.day))}, ${hourText(t.open_hour)}` : `Your match is ready: ${esc(matchName(live.id, t).toLowerCase())}`) : inIt ? 'Waiting for your next match' : 'The bracket is live';
      tag = t.daily ? `Matches ${hourText(t.open_hour)} to ${tourToday(t) || hourText(t.close_hour || 24)} ${tzName(t)}` : '';
    }
    if (tourSun(t)) { // summer's own box: a striped awning, the sun peeking in, and the days counted in a life ring (.nbox.beachy)
      if (t.status === 'open' && t.start_day) tag = 'Top ranked players get 1st round byes. Bring thy sword and thy sunscreen!';
      return nrow('', tile, esc(t.name), sub, esc(tag), openTourney).replace('</button>', `<span class="bsun">${SUN}</span></button>`);
    }
    return nrow('', tile, `${tourIco(t)} ${esc(t.name)}`, sub, esc(tag), openTourney);
  }
  function setPage(page, push) {
    const n = $('#nm'); if (n) app.name = n.value;
    app.page = page; you.tab = 'stats'; lb.scope = 'month';
    history[push ? 'pushState' : 'replaceState'](null, '', location.pathname + pageQuery(page));
    render(); window.scrollTo(0, 0);
  }
  // every page has its own address, so a link (or the back button) lands on it
  function pageQuery(page) {
    return page === 'tourney' ? '?tourney=' + (tour.slug === HOUSE ? '1' : encodeURIComponent((tour.data && tour.data.slug) || tour.slug)) : page === 'tourneys' ? '?tourneys=1' : page === 'tavern' ? '?tavern=1' : page === 'mint' ? '?mint=1' : page === 'you' ? '?you=1' : page === 'ranks' ? '?ranks=1'
      : page === 'learn' ? '?info=1' : page === 'rules' ? '?info=rules' : page === 'characters' || page === 'activities' ? '?cards=' + page : '';
  }
  function pageFromUrl() {
    const q = params(), k = q.get('tourney');
    if (k) { const to = k === '1' ? HOUSE : k; if (to !== tour.slug) { tour.slug = to; tour.data = tourOf(to); tour.got = !!tour.data; } }
    return k ? 'tourney' : q.get('tourneys') ? 'tourneys' : q.get('tavern') ? 'tavern' : q.get('mint') ? 'mint' : q.get('you') ? 'you' : q.get('ranks') ? (q.get('ranks') === 'rules' ? 'rules' : 'ranks') // ?ranks=rules: where the rules were until Dec 23
      : q.get('info') ? (q.get('info') === 'rules' ? 'rules' : 'learn') : q.get('cards') ? libTab(q.get('cards')) : null;
  }
  // open a tournament's page: the one named (a slug or an id), else the yearly one
  function openTourney(key) {
    closeSheet();
    key = typeof key === 'string' ? key : HOUSE;
    if (key !== tour.slug) { tour.slug = key; tour.data = tourOf(key); tour.got = !!tour.data; }
    tour.at[key] = 0; setPage('tourney', true);
  }
  function tourneyJoin(btn) {
    if (!signedIn()) { app.afterAuth = () => { openTourney(tour.slug); }; showAuth('up'); toast('Create an account (or sign in) to join the tournament.'); return; }
    if (btn) btn.disabled = true;
    ACCT.tourneyJoin(tour.data.slug).then(s => { toast(s === 'live' ? 'You were the last one in. The bracket is live!' : 'You are in!'); loadTourney(true); loadGames(true); loadHosted(true); },
      e => { toast(e.message); loadTourney(true); if (btn) btn.disabled = false; });
  }
  async function tourneyLeave() {
    const ok = await choose('Leave the tournament?', [{ label: 'Yes, take me out', sub: 'You can join again while places are open', value: 1 }]);
    if (ok) ACCT.tourneyLeave(tour.data.slug).then(() => { toast('You are out of the tournament.'); loadTourney(true); loadHosted(true); }, e => { toast(e.message); loadTourney(true); });
  }
  // one match box in the bracket
  function matchBox(t, m) {
    const me = ACCT.uid(), mine = !!me && (m.p1 === me || m.p2 === me), live = !!m.game && !m.w;
    const row = (id, slot) => {
      const nm = tourName(t, id), won = m.w && m.w === id, lost = m.w && id && m.w !== id;
      return `<div class="mrow ${won ? 'won' : ''} ${lost ? 'lost' : ''} ${id && id === me ? 'me' : ''}"><span>${nm ? esc(nm) : m.done ? '<i>bye</i>' : '<i>to be decided</i>'}</span>${won ? '<b>✓</b>' : ''}</div>`;
    };
    const later = live && notYet(m);
    const note = m.w ? (m.ff ? (t.hourly ? 'decided by the clock' : t.daily ? 'decided at ' + dueText(t, m) : 'ended at the deadline') : !m.game ? 'bye' : '') : m.done ? '' : later ? `starts ${t.hourly ? 'at ' + roundAt(t, m.day) : esc(tourDay(t, m.day))}` : live ? (m.turn ? `▶ turn ${m.turn}` : '▶ ready to start') : t.hourly && m.day ? roundAt(t, m.day) : t.daily && m.day && t.day1 ? esc(tourDay(t, m.day)) : '';
    const tap = mine && live && !later ? on(() => { toast('Opening your match…'); openGame(m.game); }) : m.game && !later ? on(() => watchMatch(m.id)) : '';
    return `<div class="mt ${mine ? 'mine' : ''} ${live ? 'live' : ''} ${m.w ? 'over' : ''}" ${tap}>${row(m.p1, 1)}${row(m.p2, 2)}${note ? `<small>${note}</small>` : ''}</div>`;
  }
  function bracketHtml(t) {
    const col = (b, r) => { const ms = t.matches.filter(m => m.b === b && m.r === r).sort((x, y) => x.s - y.s); return ms.length ? `<div class="rnd"><h5>${esc(matchName(b + r, t).replace(/^(Winners|Losers) /, '').replace(/^./, c => c.toUpperCase()))}</h5>${ms.map(m => matchBox(t, m)).join('')}</div>` : ''; };
    const rounds = b => [...new Set(t.matches.filter(m => m.b === b).map(m => m.r))].sort((x, y) => x - y);
    const can = t.matches.some(m => m.game && !notYet(m)), brk = `brk${(t.size || 0) > 32 ? ' tall' : ''}`;
    if (t.format === 'third') { const fin = id => { const m = t.matches.find(x => x.id === id); return m ? `<div class="rnd"><h5>${esc(matchName(id, t))}</h5>${matchBox(t, m)}</div>` : ''; };
      return `${can ? '<p class="muted watchtip">👀 Tap a match to see its board and game log.</p>' : ''}<h4 class="rhead">Bracket <small>the two unbeaten players meet in the final</small></h4><div class="brk">${rounds('W').map(r => col('W', r)).join('')}${fin('F1')}</div>
      <h4 class="rhead">Consolation bracket <small>lose once and you play on for third place</small></h4><div class="brk">${rounds('L').map(r => col('L', r)).join('')}${fin('F3')}</div>`; }
    if (t.format === 'single') return `${can ? '<p class="muted watchtip">👀 Tap a match to see its board and game log.</p>' : ''}<h4 class="rhead">Bracket <small>lose once and you are out</small></h4><div class="brk">${rounds('W').map(r => col('W', r)).join('')}
      ${['F1', 'F3'].map(id => t.matches.find(m => m.id === id)).filter(Boolean).map(m => `<div class="rnd"><h5>${esc(matchName(m.id, t))}</h5>${matchBox(t, m)}</div>`).join('')}</div>`;
    const f2 = t.matches.find(m => m.id === 'F2'), fin = t.matches.filter(m => m.b === 'F' && (m.id === 'F1' || (f2 && f2.p1)));
    return `${can ? '<p class="muted watchtip">👀 Tap a match to see its board and game log.</p>' : ''}<h4 class="rhead">Winners bracket</h4><div class="${brk}">${rounds('W').map(r => col('W', r)).join('')}</div>
      <h4 class="rhead">Losers bracket <small>lose here and you are out</small></h4><div class="${brk}">${rounds('L').map(r => col('L', r)).join('')}</div>
      <h4 class="rhead">Final <small>the winners bracket champion has to be beaten twice</small></h4><div class="brk">${fin.map(m => `<div class="rnd"><h5>${esc(matchName(m.id, t))}</h5>${matchBox(t, m)}</div>`).join('')}</div>`;
  }
  // ---------- watching a tournament match ----------
  // Tap a match in the bracket: both teams, whose move it is and the game log, for anyone who can see the bracket.
  // The database sends only what both players can already see (tourney_watch, schema section 29): hands are counts.
  const watch = { id: null, tok: 0, d: null, key: '', busy: false };
  function watchOn() { return !!watch.id && watch.tok === sheetTok && sheetOpen(); }
  function watchMatch(id) {
    openSheet(`<h3>👀 ${esc(matchName(id))}</h3><p>Loading the match…</p><button class="btn ghost" ${son(closeSheet)}>Close</button>`);
    Object.assign(watch, { id, tok: sheetTok, d: null, key: '', busy: false });
    $('#sheet .sheet-panel').scrollTop = 0;
    watchLoad();
  }
  function watchLoad() {
    if (watch.busy) return; watch.busy = true;
    const tok = watch.tok, mine = () => watch.tok === tok; // a newer pop-up has its own request running
    ACCT.tourneyWatch(tour.data && tour.data.slug, watch.id).then(d => {
      if (!mine()) return; watch.busy = false; if (!watchOn()) return;
      const key = JSON.stringify(Object.assign({}, d, { now: 0 }));
      if (key !== watch.key) { watch.d = d; watch.key = key; watchDraw(); }
    }, e => { if (!mine()) return; watch.busy = false; if (watchOn() && !watch.key) { const p = $('#sheet .sheet-panel p'); if (p) p.textContent = e.message; } });
  }
  function watchPlayer(g, P, iid, arena, seat) {
    const c = P.chars[iid], d = c && E.def(c); if (!d) return '';
    const out = P.ko.includes(iid), hp = out ? 0 : Math.max(0, d.hp - c.dmg), pct = hp / d.hp * 100;
    const st = out ? '' : statusList(c).map(s => [g.xmas && E.ACT_BY_ID[s[0]] ? actDef(g, s[0]).icon : s[1], s[2]]).concat(arena && g.rage && g.turn === seat && g.phase === 'play' ? [[actDef(g, 'rage').icon, `${actDef(g, 'rage').name}: its attack this turn does ${g.rage} more`]] : [])
      .map(s => `<span class="sti" role="img" aria-label="${esc(s[1])}" data-tip="${esc(s[1])}">${s[0]}</span>`).join('') + featherIcon(c);
    return `<div class="wpl ${arena ? 'arena' : ''} ${out ? 'out' : ''}"><span class="wic">${d.icon}</span><div class="wbd">
      <div class="wnm"><b>${esc(d.short || d.name)}</b>${st}<small>${out ? 'KO' : hp + '/' + d.hp}</small></div>
      ${out ? '' : `<div class="hpbar ${pct > 50 ? '' : pct > 25 ? 'mid' : 'low'}" style="--w:${Math.max(8, pct).toFixed(1)}%"></div>`}
      ${!out && c.energy.length ? `<div class="en mini">${c.energy.map(chip).join('')}</div>` : ''}</div></div>`;
  }
  function watchDraw() {
    const t = tour.data, d = watch.d, m = t && t.matches.find(x => x.id === watch.id), g = d && d.game;
    const uid = s => d ? (s ? d.guest : d.host) : null, nm = s => tourName(t || { entries: [] }, uid(s)) || (g && g.players[s].name) || 'Player';
    const panel = $('#sheet .sheet-panel'), box = panel.querySelector('.wlog'), top = panel.scrollTop;
    const logTop = box && box.scrollHeight - box.scrollTop - box.clientHeight > 30 ? box.scrollTop : null; // reading back: stay there
    const over = !!d && d.status === 'over', win = over && d.winner != null ? nm(d.winner) : '';
    let line, body = '';
    if (!d) line = 'This match has not started yet.';
    else if (over) line = `<b>${esc(win)}</b> won${!g ? '. The match ended before anyone played it' : g.forfeit ? `. ${esc(nm(1 - d.winner))} forfeited` : g.turnNo ? ` on turn ${g.turnNo}` : ''}.`;
    else if (!g) line = 'Ready to start. Nobody has opened it yet.';
    else line = `${g.phase === 'setup' ? 'Choosing Arena Players' : `<b>Turn ${g.turnNo}</b>`} · waiting on ${d.on === 2 ? 'both players' : d.on == null ? 'the next move' : `<b>${esc(nm(d.on))}</b>`} · last move <span data-wago>${ago(d.moved)}</span>`;
    if (over && g && g.midnight) line = esc(midnightText({ midnight: g.midnight, winner: d.winner, players: [{ name: nm(0) }, { name: nm(1) }] }));
    if (g) {
      const side = s => { const P = g.players[s], bench = P.bench.filter(i => i !== P.arena && !P.ko.includes(i));
        return `<div class="wside ${!over && (d.on === s || d.on === 2) ? 'on' : ''} ${over && d.winner === s ? 'won' : ''}">
          <h4>${over && d.winner === s ? '👑 ' : ''}${esc(nm(s))}</h4>
          <p class="wsub">${P.hand} card${P.hand === 1 ? '' : 's'} · ${P.acts} Activity<br>${Object.keys(P.chars).length - P.ko.length} of ${Object.keys(P.chars).length} standing${g.clock ? ` · <span data-wclk="${s}">${clockText(E.clockMs(g, s, Date.now()))}</span>` : ''}</p>
          ${P.arena && !P.ko.includes(P.arena) ? `<h5>Arena</h5>${watchPlayer(g, P, P.arena, true, s)}` : ''}
          ${bench.length ? `<h5>${g.phase === 'setup' ? 'Team' : 'Bench'}</h5>${bench.map(i => watchPlayer(g, P, i, false, s)).join('')}` : ''}
          ${P.ko.length ? `<h5>Knocked out</h5>${P.ko.map(i => watchPlayer(g, P, i, false, s)).join('')}` : ''}</div>`; };
      const rows = g.log.map(l => { const k = l.indexOf('\u0002'); return k < 0 ? { l, at: 0 } : { l: l.slice(0, k), at: +l.slice(k + 1) || 0 }; });
      body = `<div class="wteams">${side(0)}${side(1)}</div><h4 class="wlh">Game log</h4><div class="logfull wlog">${rows.map(logFullLine).join('')}</div>`;
    }
    const me = ACCT.uid(), play = m && m.game && !over && me && (m.p1 === me || m.p2 === me) && !notYet(m);
    sheetH = [];
    panel.innerHTML = `<div class="watch"><h3>👀 ${esc(matchName(watch.id))}</h3>${g ? '' : d ? `<p><b>${esc(nm(0))}</b> vs <b>${esc(nm(1))}</b></p>` : ''}<p>${line}</p>${body}
      ${play ? `<button class="btn" ${son(() => { closeSheet(); openGame(m.game); })}>Play your match</button>` : ''}
      <button class="btn ghost" ${son(closeSheet)}>Close</button></div>`;
    panel.scrollTop = top;
    const nb = panel.querySelector('.wlog'); if (nb) nb.scrollTop = logTop == null ? nb.scrollHeight : logTop;
  }
  // while the pop-up is open: new moves every 8 seconds, and the running clock every second
  setInterval(() => {
    if (!watchOn() || document.visibilityState === 'hidden') return;
    if (!watch.d || watch.d.status !== 'over') watchLoad();
  }, 8000);
  setInterval(() => {
    const d = watch.d; if (!watchOn() || !d || !d.game || d.status === 'over') return;
    const w = $('#sheet [data-wago]'); if (w) w.textContent = ago(d.moved);
    document.querySelectorAll('#sheet [data-wclk]').forEach(el => { el.textContent = clockText(E.clockMs(d.game, +el.dataset.wclk, Date.now())); });
  }, 1000);
  function renderTourney() {
    handlers = [];
    loadTourney();
    if (tour.data && tour.data.hosted) return renderHosted();
    if (!tour.data && tour.got && tour.slug !== HOUSE) return renderNoTourney();
    const t = tour.data, me = ACCT.uid();
    const back = signedIn() ? '' : `<button class="link back" ${on(() => setPage(null))}>← Back to home</button>`;
    if (!t) { $('#app').innerHTML = `<div class="lobby library tourney">${back}<h1 class="logo">Motley52</h1><div class="tag">Tournament</div><p class="muted">${ACCT.enabled ? 'Loading the tournament…' : 'The tournament needs accounts, which are not set up here.'}</p></div>`; withNav(); return; }
    const inIt = !!me && t.entries.some(e => e.id === me), days = Math.round(t.match_hours / 24);
    const sun = tourSun(t), cup = sun ? 'sun' : 'Christmas tree';
    const rules = `<div class="box trules"><p><b>${t.fit ? 'Up to ' + t.size : t.size} players, double elimination.</b> Lose once and you drop to the losers bracket. Lose twice and you are out.</p>
      ${sun ? `<p><b>Every match is played with the Sci-fi deck, dressed for summer</b>: ${esc(sumNames())} join in, and ${Object.keys(E.DATA.SKINS.summer.players).length} of the others show up in their summer clothes. Your 5 Players are dealt at random. You don't need to own the deck to play.</p>`
      : `<p><b>Every match is a Classic game with a Christmas touch</b>: ${E.DATA.SKINS.xmas.only.map(id => E.BY_ID[id].name).join(', ').replace(/, ([^,]*)$/, ' and $1')} join the deck, and ${Object.keys(E.DATA.SKINS.xmas.players).length} of the regular Players show up in their Christmas clothes. Your 5 Players are dealt at random.</p>`}
      ${t.daily ? `<p><b>One match a day, ${tourHours(t)}.</b> The whole bracket is on a schedule, so you know your day ahead of time. Your matches show up under Your games.</p>
      ${t.start_day ? `<p><b>Starts ${esc(tourDay(t, 1))}.</b> Join by ${esc(tourEve(t))} at midnight. Seeds follow the leaderboard (unranked players after, in random order). ${t.fit ? 'The bracket has 16, 32, 64 or 128 places, the fewest that fit everyone who joins. Empty places are first-round byes for the top-ranked players.' : `If fewer than ${t.size} have joined, it starts anyway and the top-ranked players get first-round byes.`}</p>` : ''}
      <p><b>At ${hourText(t.close_hour || 24)} an unfinished match is decided.</b> If the game has been waiting on you for 10 minutes or more, you lose. Otherwise, whoever has less time on their turn clock wins. Still level, or nobody started, and the higher seed advances.</p>`
      : `<p><b>${days} day${days === 1 ? '' : 's'} a match.</b> Your matches show up under Your games. When the time runs out, whoever the game is waiting on forfeits.</p>`}
      <p class="muted">Tournament games don't count on the leaderboard. The top three win a gold, silver or bronze ${cup} for their Trophy Cabinet: ${[1, 2, 3].map(n => trophyIcon(t.trophy || 'xmas', n)).join(' ')}</p>
      ${prizeLine(t)}
      ${sun ? `<button class="link one" ${on(() => showSummerCards())}>See the summer deck</button>` : ''}
      ${holiday() && !sun ? `<button class="link one" ${on(() => openLibrary('characters'))}>See the Christmas deck</button>` : ''}</div>`;
    let body;
    if (t.status === 'off') body = `<div class="box"><p>Too few players joined, so this one was called off. It will be back next year.</p></div>`;
    else if (t.status === 'open') {
      const left = t.size - t.entries.length;
      body = `<div class="box"><h3>${t.entries.length}${t.fit ? '' : ' of ' + t.size} joined</h3>
        <p class="muted">${t.start_day ? `Starts <b>${esc(tourDay(t, 1))}</b> at ${hourText(t.open_hour)} ${tzName(t)}. Join by ${esc(tourEve(t))} at midnight.${left > 0 && !t.fit ? ' If it isn’t full by then, it starts anyway and the top-ranked players get first-round byes.' : t.fit ? ` There is room for ${t.size}.` : ''}`
          : left > 0 ? `The bracket starts by itself the moment the last ${left === 1 ? 'player joins' : left + ' players join'}.` : 'Starting…'}</p>
        <div class="tents">${t.entries.map(e => `<span class="stchip ${e.id === me ? 'me' : ''}">${esc(e.name)}</span>`).join('')}${Array.from({ length: t.fit ? 0 : Math.max(0, left) }, () => '<span class="stchip open">open</span>').join('')}</div>
        ${inIt ? `<p><b>You are in.</b> Tell your friends${t.start_day ? `: places are open until ${esc(tourEve(t))}` : ': it starts when the bracket is full'}.</p><button class="link one" ${on(tourneyLeave)}>Leave the tournament</button>`
          : `<button class="btn" ${on(e => tourneyJoin(e.target.closest('button')))}>${signedIn() ? 'Join the tournament' : 'Sign in to join'}</button>`}</div>${t.daily ? scheduleHtml(t) : ''}${rules}`;
    } else {
      const mine = tourMine(t), live = mine.find(m => m.game && !m.w), lost = mine.filter(m => m.w && m.w !== me).length;
      let you = '';
      if (t.status === 'done') you = `<div class="box winner"><div class="logo">${t.trophy ? trophyIcon(t.trophy, 1) : tourIco(t)} ${esc(t.champion_name || '')}</div><p>${t.champion === me ? 'You are the ' : ''}${sun ? 'Summer' : 'Christmas'} Champion${t.champion === me ? '!' : ''}</p>
        ${(t.podium || []).length ? `<div class="podium">${t.podium.map(y => `<span class="stchip ${y.id === me ? 'me' : ''}">${trophyIcon(t.trophy, y.place)} ${esc(y.name)}</span>`).join('')}</div>` : ''}</div>`;
      else if (live && notYet(live)) { const opp = tourName(t, live.p1 === me ? live.p2 : live.p1);
        you = `<div class="box"><h3>Your next match: vs ${esc(opp)}</h3><p>${esc(matchName(live.id))}, <b>${esc(tourDay(t, live.day))}</b>, ${hourText(t.open_hour)} to ${dueText(t, live)} ${tzName(t)}.</p>
          <button class="btn" disabled>Starts at ${hourText(t.open_hour)}</button></div>`; }
      else if (live) { const opp = tourName(t, live.p1 === me ? live.p2 : live.p1);
        you = `<div class="box"><h3>Your match: vs ${esc(opp)}</h3><p>${esc(matchName(live.id))}. Finish by <b>${esc(tourDeadline(t, live))}</b>${t.daily ? ' ' + tzName(t) : ''}.</p>
          <button class="btn" ${on(() => { toast('Opening your match…'); openGame(live.game); })}>Play your match</button></div>`; }
      else if (inIt) you = `<div class="box"><p>${lost >= 2 ? 'You are out of the tournament. Thanks for playing!' : `Waiting for your next opponent.${lost === 1 ? ' You are in the losers bracket: one more loss and you are out.' : ''}`}</p></div>`;
      body = `${you}${t.daily && t.status === 'live' ? scheduleHtml(t) : ''}<div class="detail">${bracketHtml(t)}</div>${rules}`;
    }
    $('#app').innerHTML = `<div class="lobby library tourney">${back}<h1 class="logo">Motley52</h1><div class="tag">${tourIco(t)} ${esc(t.name)}</div>${body}
      ${signedIn() ? '' : `<button class="btn ghost" ${on(() => setPage(null))}>Back to home</button>`}</div>`;
    withNav();
  }

  // ---------- player-hosted tournaments (built Dec 20, 2026; free to enter since Dec 30) ----------
  // Shown to players the feature 'hosted_tournaments' is open to (featOk): only testers until it opens. Section 61 of schema.sql has the rest.
  // Any player with a ranked game hosts one: name, game mode, a deck they own, single or double elimination, a start date and who may
  // enter: everyone with a ranked game, or their friends, their foes, or both. Free. The yearly tournaments' rails: one match a day,
  // 8 AM to 10 PM Central. Up to 32; the bracket is drawn at midnight before the start date, at the size that fits.
  // Who is a foe is a secret: only the host reads which list they picked, everyone else reads "Invite only" (the database never says more).
  // Where it shows: Play > Tournaments (renderTourneys), boxes on the Games tab (the ones you are in, plus up to 2 new ones you can put
  // away with ✕; a finished one has the ✕ too), and each tournament's own page (renderHosted). Never in the Tavern (Ruston, Dec 30).
  const HOSTED = 'hosted_tournaments';
  // the coins a hosted tournament pays by place, by how many play: the same as tourney_host_prizes() in schema.sql
  const HPRIZE = [[8, '8 to 15', [5]], [16, '16 to 31', [15, 10, 5]], [32, '32', [25, 15, 10, 5]]];
  // before it starts, all three rows; after, the one it pays
  function hPrizes(t) {
    if (t && (t.status !== 'open' || t.hourly)) { const z = t.prizes || {}, n = ['1', '2', '3', '4'].map(k => +z[k] || 0).filter(x => x);
      return `<p>${n.length ? `<b>Prizes:</b> 🪙 ${n.join(' · ')}${n.length > 1 ? `, for the top ${n.length === 3 ? 'three' : 'four'}` : ' for the champion'}.` : 'Fewer than 8 played, so it pays no coins.'}</p>`; }
    return `<table class="hprize"><caption>Coin prizes, paid by the game</caption><thead><tr><th scope="col">Players</th>${['1st', '2nd', '3rd', '4th'].map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead>
      <tbody>${HPRIZE.map(r => `<tr><th scope="row">${r[1]}</th>${[0, 1, 2, 3].map(i => `<td>${r[2][i] ? `🪙 ${r[2][i]}` : ''}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  const HVIS = [['both', 'Friends and foes'], ['friends', 'Just friends'], ['foes', 'Just foes'], ['public', 'Everyone']];
  const hWho = t => t.visibility === 'public' ? 'Open to everyone' : t.visibility === 'both' ? 'Friends and foes' : t.visibility === 'friends' ? 'Friends only' : t.visibility === 'foes' ? 'Foes only' : 'Invite only';
  const hl = { list: null, at: 0, busy: false, marking: false };
  function loadHosted(force) {
    if (!featOk(HOSTED) || !ACCT.tourneyList || hl.busy || (!force && Date.now() - hl.at < 30000)) return;
    const me = ACCT.uid(); hl.busy = true; hl.at = Date.now();
    ACCT.tourneyList().then(l => {
      hl.busy = false; if (ACCT.uid() !== me) return;
      const same = JSON.stringify(l) === JSON.stringify(hl.list); hl.list = l || [];
      if (!same && !app.mode && (!app.page || app.page === 'tourneys')) render();
    }, () => { hl.busy = false; });
  }
  setInterval(() => { if (document.visibilityState !== 'hidden' && !app.mode && featOk(HOSTED)) loadHosted(); }, 60000);
  const hLive = t => t.status === 'open' || t.status === 'live';
  // new to you: open, you may enter, not joined, never put away
  const hFresh = t => t.status === 'open' && t.can && !t.joined && !t.mine && !t.dismissed;
  function hostedMarkSeen() {
    const ids = (hl.list || []).filter(t => hFresh(t) && !t.seen).map(t => t.id); if (!ids.length || hl.marking) return;
    hl.marking = true;
    ACCT.tourneyMark(ids, false).then(() => { hl.marking = false; }, () => { hl.marking = false; });
  }
  function hostedDismiss(t) {
    t.dismissed = true; if (!hLive(t)) t.away = true; render(); // away: put away after it ended (a finished one's X)
    ACCT.tourneyMark([t.id], true).catch(() => { });
    toast('Put away. It is still under Play, Tournaments.');
  }
  function hDate(ymd) { return ymd ? new Date(ymd + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : ''; }
  function hHow(t) { return t.hourly ? `${gameName(t)} · One night, a round an hour` : `${gameName(t)} · ${t.format === 'single' ? 'Single' : 'Double'} elimination`; }
  function hWhen(t) {
    if (t.status === 'off') return 'Called off';
    if (t.status === 'done') return t.champion_name ? `Won by ${t.champion_name}` : 'Finished';
    if (t.hourly && t.status === 'live') { const n = t.next; return n && n.game ? (notYet(n) ? `Your next match: ${hourOf(t, n.opens)}` : 'Your match is ready') : 'Under way'; }
    if (t.hourly && t.status === 'open') return `Tonight at ${hourOf(t, t.hourly)} Central`;
    if (t.status === 'live') { const n = t.next; return n && n.game ? (notYet(n) ? `Your next match: ${hDate(new Date(n.opens).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }))}` : 'Your match is ready') : 'Under way'; }
    const d = t.start_day ? daysTo({ tz: 'America/Chicago' }, t.start_day) : 0;
    return `Starts ${hDate(t.start_day)}${d > 0 ? ` · ${d} day${d === 1 ? '' : 's'}` : ''}`;
  }
  // one tournament in a list: name, host, what it is and when
  function hostedRow(t, x) {
    const tag = !hLive(t) ? '' : t.mine ? 'Yours' : t.joined ? 'You are in' : t.invited && t.status === 'open' ? 'Invited' : '';
    return `<div class="hostrow${hFresh(t) && !t.seen ? ' new' : ''}"><button class="hmain" ${on(() => openTourney(t.slug))}>
      <span class="hcrest">${crestOf({ id: t.host, username: t.host_name || '?', crest: t.host_crest }, 34)}</span>
      <span class="htxt"><b>${esc(t.name)}${tag ? ` <em class="htag">${tag}</em>` : ''}</b><small>${t.mine ? 'Hosted by you' : 'Hosted by ' + esc(t.host_name || 'someone')} · ${t.players}${t.status === 'open' ? ' of ' + (t.cap || 32) : ''} players</small>
        <small>${esc(hHow(t))}</small><small class="hwhen">${esc(hWhen(t))}</small></span></button>${x ? `<button class="hx" aria-label="${hLive(t) ? 'Not interested' : 'Put away'}" title="${hLive(t) ? 'Not interested' : 'Put away'}" ${on(() => hostedDismiss(t))}>✕</button>` : ''}</div>`;
  }
  // the Games tab: tournaments you are in or host (always; a finished one for 3 days, or until its ✕ puts it away: Ruston, Jan 1 2027),
  // then up to 2 new ones you could join. Nothing at all otherwise
  function hostedTiles() {
    if (!featOk(HOSTED) || !hl.list) return '';
    const mine = hl.list.filter(t => (t.joined || t.mine) && (hLive(t) || (t.status === 'done' && !t.away && Date.now() - Date.parse(t.ended_at) < 3 * 864e5)));
    const fresh = hl.list.filter(hFresh).sort((a, b) => (b.invited - a.invited) || (a.start_day < b.start_day ? -1 : 1));
    if (!mine.length && !fresh.length) return '';
    return `<div class="gsec hsec"><h4>Tournaments</h4>${mine.map(t => hostedRow(t, !hLive(t))).join('')}${fresh.slice(0, 2).map(t => hostedRow(t, true)).join('')}
      ${fresh.length > 2 ? `<button class="glink more" ${on(() => setLibrary('tourneys', true))}>See ${fresh.length - 2} more</button>` : ''}</div>`;
  }
  // Play, Tournaments: host one, and every one you can see
  function renderTourneys() {
    const early = ACCT.enabled && !ACCT.ready, wait = early || (signedIn() && !(shop.w && shop.uid === ACCT.uid())); // whether this player may see it is in the wallet, once they are signed in
    if (wait && !early) loadWallet().then(() => { loadHosted(true); if (!app.mode && app.page === 'tourneys') render(); }, () => { });
    if (!wait && !featOk(HOSTED)) return setPage(null);
    loadHosted();
    let body = '<p class="muted">Loading the tournaments…</p>';
    if (!wait && hl.list) {
      setTimeout(hostedMarkSeen, 1500);
      const L = hl.list, hosting = L.find(t => t.mine && hLive(t));
      const sec = (title, list) => list.length ? `<h4 class="rhead">${title}</h4>${list.map(t => hostedRow(t, false)).join('')}` : '';
      const free = t => t.status === 'open' && t.can && !t.joined && !t.mine;
      const invited = L.filter(t => free(t) && t.invited), open = L.filter(t => free(t) && !t.invited), inIt = L.filter(t => (t.joined || t.mine) && hLive(t));
      const on2 = L.filter(t => t.status === 'live' && !t.joined && !t.mine), done = L.filter(t => !hLive(t));
      body = `${hosting ? '<p class="muted">You can host again once yours is over.</p>' : `<button class="btn" ${on(showHostSheet)}>🏰 Host a tournament</button>`}
        ${sec('Yours', inIt)}${sec('You are invited', invited)}${sec('Open to everyone', open)}${sec('Being played', on2)}${sec('Finished', done)}
        ${L.length ? '' : '<p class="muted">None right now. Host the first one!</p>'}
        <p class="muted htip">Free to enter. With 8 or more players it pays coins. One match a day, 8 AM to 10 PM Central. Tournament games don't count on the leaderboard.</p>`;
    }
    $('#app').innerHTML = `<div class="lobby library tourneys"><button class="link back" ${on(() => setLibrary(null, true))}>← Games</button><h2 class="ptitle">🏰 Tournaments</h2><div class="hosted">${body}</div></div>`;
    withNav();
  }
  // a link to one that is not there any more, or not for this player
  function renderNoTourney() {
    $('#app').innerHTML = `<div class="lobby library tourney"><button class="link back" ${on(() => setLibrary(null, true))}>← Games</button><h2 class="ptitle">Tournament</h2>
      <div class="box"><p>${signedIn() ? 'That tournament is not here.' : 'Sign in to see this tournament.'}</p>${signedIn() ? '' : `<button class="btn" ${on(() => { const k = tour.slug; app.afterAuth = () => openTourney(k); showAuth('up'); })}>Sign in or create an account</button>`}</div></div>`;
    withNav();
  }
  // the host sheet: everything on one screen
  function showHostSheet() {
    if (!featOk(HOSTED)) return;
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
    const plus = n => { const d = new Date(today + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    const f = { name: (ACCT.profile.username || 'My') + "'s Melee", teams: 'random', deck: 'classic', format: 'double', start: plus(3), visibility: 'both', enter: true, busy: false, err: '' };
    const opt = (k, v, label, sub) => `<button class="opt ${f[k] === v ? 'on' : ''}" aria-pressed="${f[k] === v}" ${son(() => { keep(); f[k] = v; draw(); })}>${label}${sub ? `<small>${sub}</small>` : ''}</button>`;
    const keep = () => { const n = $('#hname'), d = $('#hstart'), e = $('#henter'); if (n) f.name = n.value; if (d && d.value) f.start = d.value; if (e) f.enter = e.checked; };
    const count = k => frMine().filter(x => x.status === 'friend' && (k === 'both' || (x.kind || 'friend') === (k === 'foes' ? 'foe' : 'friend'))).length;
    const say = k => { if (k === 'public') return 'anyone with a ranked game'; const c = count(k); return c ? `${c} player${c === 1 ? '' : 's'}` : 'nobody yet'; };
    frLoad();
    async function go() {
      keep(); if (f.busy) return; f.busy = true; f.err = ''; draw();
      try {
        const sl = await ACCT.tourneyHost(f);
        SFX.play('good'); toast('Thy tournament is posted!'); hl.at = 0; loadHosted(true);
        closeSheet(); openTourney(sl);
      } catch (e) { f.busy = false; f.err = e.message; draw(); }
    }
    function draw() {
      const decks = [['classic', 'Classic deck']].concat(hasDeck() ? [['space', '🛸 Sci-fi deck']] : [], hasMotley() ? [['motley', '🎭 Motley Deck']] : []);
      const top = $('#sheet .sheet-panel') ? $('#sheet .sheet-panel').scrollTop : 0;
      openSheet(`<div class="hostsheet"><h3>🏰 Host a tournament</h3>
        <p class="step" id="hnamel">Name</p><input id="hname" aria-labelledby="hnamel" class="tin" maxlength="40" value="${esc(f.name)}" autocomplete="off">
        <p class="step">Who can join</p><div class="themes hvis">${HVIS.map(([k, l]) => opt('visibility', k, l, say(k))).join('')}</div>
        <p class="muted">${f.visibility === 'public' ? 'It shows on the Games page for everyone with a ranked game.' : `They are invited, and see only "Invite only". Nobody learns who you call a foe.${count(f.visibility) < 3 ? ' It takes 4 players, so add more under You, Friends.' : ''}`}</p>
        <p class="step">Game mode</p><div class="themes">${TEAMS.map(x => opt('teams', x[0], x[1])).join('')}</div>
        ${decks.length > 1 ? `<p class="step">Deck</p><div class="themes decks">${decks.map(d => opt('deck', d[0], d[1])).join('')}</div><p class="muted">Every match is dealt from it. Players don't need to own it.</p>` : ''}
        <p class="step">Format</p><div class="themes">${opt('format', 'double', 'Double elimination', 'lose twice, you are out')}${opt('format', 'single', 'Single elimination', 'lose once, you are out')}</div>
        <p class="step" id="hstartl">First day</p><input id="hstart" aria-labelledby="hstartl" class="tin" type="date" min="${plus(2)}" max="${plus(30)}" value="${f.start}">
        <p class="muted">Joining closes at midnight before. It takes 4 to 32 players. With fewer than 4 it is called off.</p>
        ${hPrizes()}<p class="muted">Free to enter. You get 🪙 5 for hosting when 8 or more play.</p>
        <label class="hchk"><input id="henter" type="checkbox" ${f.enter ? 'checked' : ''}> I'll play in it too</label>
        ${f.err ? `<p class="status">${esc(f.err)}</p>` : ''}
        <button class="btn" ${f.busy ? 'disabled' : ''} ${son(go)}>${f.busy ? 'Posting…' : 'Post the tournament'}</button>
        <button class="btn ghost" ${son(closeSheet)}>Not now</button></div>`);
      const p = $('#sheet .sheet-panel'); if (p) p.scrollTop = top;
    }
    draw();
  }
  async function hostedCancel(t) {
    const ok = await choose(`Call off ${t.name}?`, [{ label: 'Yes, call it off', sub: 'Everyone who joined is told', value: 1 }]);
    if (ok) ACCT.tourneyHostCancel(t.slug).then(() => { toast('Called off.'); loadTourney(true); loadHosted(true); }, e => toast(e.message));
  }
  // a hosted tournament's page
  function renderHosted() {
    const t = tour.data, me = ACCT.uid(), inIt = !!me && t.entries.some(e => e.id === me), host = !!me && t.host === me, n = t.entries.length;
    const cap = t.cap || 32, from = t.hourly ? hourOf(t, t.hourly) : '';
    const rules = t.hourly ? `<div class="box trules">
      <p><b>${esc(gameName(t))}, one night only.</b> A round an hour from ${from} ${tzName(t)}. ${t.status === 'open' ? `The format follows the head count at ${from}. <b>Up to 8:</b> lose once and you drop to the consolation bracket, where you play on for third place. <b>9 to 16:</b> single elimination, so one loss and you are out, and the two semifinal losers play for third.`
        : t.format === 'single' ? 'Single elimination: one loss and you are out. The two semifinal losers play for third place.' : 'Lose once and you drop to the consolation bracket, where you play on for third place. The two unbeaten players meet in the final.'}</p>
      <p><b>Be there on the hour.</b> If you have not made a move 15 minutes into a round, you forfeit it. When the hour is up, an unfinished match is decided: if the game has been waiting on you for 10 minutes or more, you lose. Otherwise, whoever has less time on their turn clock wins.</p>
      <p><b>4 to ${cap} players.</b> Joining closes at ${from}, when the bracket is drawn. Seeds follow the leaderboard, and top seeds get first-round byes. With fewer than 4 it is called off.</p>
      ${hPrizes(t)}
      ${t.trophy && TROPHIES[t.trophy] ? `<p class="ttroph"><b>Trophies:</b> the top three take home the ${TROPHIES[t.trophy].name} in gold, silver and bronze. <span>${[1, 2, 3].map(i => trophyIcon(t.trophy, i)).join('')}</span></p>` : ''}
      <p class="muted">Open to everyone, new players too. Tournament games don't count on the leaderboard.</p></div>` : `<div class="box trules">
      <p><b>${esc(hHow(t))}.</b> ${t.format === 'single' ? 'Lose once and you are out. The two semifinal losers play for third place.' : 'Lose once and you drop to the losers bracket. Lose twice and you are out.'}</p>
      ${t.deck === 'space' ? `<p>Every match is dealt from the Sci-fi deck. <button class="link" ${on(() => showSpaceCards())}>See the cards</button></p>` : t.deck === 'motley' ? '<p>Every match is dealt from the Motley Deck: the cards players have minted, with Classic Players filling in until there are enough.</p>' : ''}
      <p><b>One match a day, ${tourHours(t)}.</b> At ${hourText(t.close_hour || 22)} an unfinished match is decided: if the game has been waiting on you for 10 minutes or more, you lose. Otherwise, whoever has less time on their turn clock wins.</p>
      <p><b>4 to 32 players.</b> The bracket is drawn at midnight before the first day. Seeds follow the leaderboard, and top seeds get first-round byes.</p>
      ${hPrizes(t)}
      <p class="muted">${hWho(t)}${host && t.visibility !== 'public' ? ' (only you can see this; the others read "Invite only")' : ''}. Tournament games don't count on the leaderboard.</p></div>`;
    const share = `<button class="btn alt" ${on(() => shareHosted(t))}>🔗 Share the link</button>`;
    let body;
    if (t.status === 'off') body = `<div class="box"><h3>Called off</h3><p>${n < 4 ? 'Fewer than 4 joined.' : 'The host called it off.'}</p></div>`;
    else if (t.status === 'open') {
      const left = Math.max(0, 4 - n);
      body = `<div class="box"><h3>${t.hourly ? `Tonight at ${from} ${tzName(t)}` : `Starts ${esc(tourDay(t, 1))}, ${hourText(t.open_hour)} ${tzName(t)}`}</h3><p class="muted">${n} of ${cap} joined${left ? ` · ${left} more needed to play` : ''}</p>
        <div class="tents">${t.entries.map(e => `<span class="stchip ${e.id === me ? 'me' : ''}">${esc(e.name)}</span>`).join('') || '<span class="muted">Nobody yet.</span>'}</div>
        ${inIt ? `<p><b>You are in.</b> ${t.hourly ? `Be here at ${from}. Others can join until then.` : `Others can join until ${esc(tourEve(t))} at midnight.`}</p>` : n >= cap ? '<p>Full.</p>' : !me || t.can ? `<button class="btn" ${on(e => tourneyJoin(e.target.closest('button')))}>Join</button>` : '<p>This one is invite only.</p>'}
        ${host || inIt ? share : ''}${inIt ? `<button class="link one" ${on(tourneyLeave)}>Leave the tournament</button>` : ''}
        ${host ? `<button class="link one danger" ${on(() => hostedCancel(t))}>Call it off</button>` : ''}</div>${t.hourly ? scheduleHtml(t) : ''}${rules}`;
    } else {
      const mine = tourMine(t), live = mine.find(m => m.game && !m.w), lost = mine.filter(m => m.w && m.w !== me).length;
      let you = '';
      if (t.status === 'done') you = `<div class="box winner"><div class="logo">🏆 ${esc(t.champion_name || '')}</div><p>${t.champion === me ? `You won ${esc(t.name)}!` : 'Champion'}</p>
        ${(t.places || []).length ? `<div class="podium">${t.places.filter(y => y.place < 4 || (t.prizes || {})[4]).map(y => { const c = +(t.prizes || {})[y.place] || 0; return `<span class="stchip ${y.id === me ? 'me' : ''}">${['🥇', '🥈', '🥉', '4th'][y.place - 1]} ${esc(y.name)}${c ? ` · 🪙 ${c}` : ''}</span>`; }).join('')}</div>` : ''}</div>`;
      else if (live && notYet(live)) { const opp = tourName(t, live.p1 === me ? live.p2 : live.p1);
        const at = t.hourly ? hourOf(t, live.opens) : hourText(t.open_hour);
        you = `<div class="box"><h3>Your next match: vs ${esc(opp)}</h3><p>${esc(matchName(live.id, t))}, ${t.hourly ? `<b>${at}</b>` : `<b>${esc(tourDay(t, live.day))}</b>, ${at}`} to ${dueText(t, live)} ${tzName(t)}.</p><button class="btn" disabled>Starts at ${at}</button></div>`; }
      else if (live) { const opp = tourName(t, live.p1 === me ? live.p2 : live.p1);
        you = `<div class="box"><h3>Your match: vs ${esc(opp)}</h3><p>${esc(matchName(live.id, t))}. Finish by <b>${esc(tourDeadline(t, live))}</b> ${tzName(t)}.</p>
          <button class="btn" ${on(() => { toast('Opening your match…'); openGame(live.game); })}>Play your match</button></div>`; }
      else if (inIt && t.format === 'third') you = `<div class="box"><p>${mine.some(m => m.w && m.w !== me && m.b !== 'W') ? 'You are out of the tournament. Thanks for playing!' : `Waiting for your next opponent.${lost === 1 ? ' You are in the consolation bracket, playing for third place.' : ''}`}</p></div>`;
      else if (inIt) you = `<div class="box"><p>${lost >= (t.format === 'single' ? 1 : 2) && !mine.some(m => m.id === 'F3' && !m.w) ? 'You are out of the tournament. Thanks for playing!' : `Waiting for your next opponent.${lost === 1 && t.format !== 'single' ? ' You are in the losers bracket: one more loss and you are out.' : ''}`}</p></div>`;
      body = `${you}${t.status === 'live' ? scheduleHtml(t) : ''}<div class="detail">${bracketHtml(t)}</div>${rules}`;
    }
    $('#app').innerHTML = `<div class="lobby library tourney hostedpage">${signedIn() ? `<button class="link back" ${on(() => setLibrary('tourneys', true))}>← Tournaments</button>` : `<button class="link back" ${on(() => setPage(null))}>← Back to home</button>`}
      <h2 class="ptitle">${esc(t.name)}</h2><div class="tag">Hosted by ${esc(t.host_name || 'someone')}</div>${body}</div>`;
    withNav();
  }
  function shareHosted(t) {
    const url = location.origin + location.pathname + '?tourney=' + encodeURIComponent(t.slug);
    const text = `${ACCT.profile.username} calls thee to ${t.name}, a Motley52 tournament. What say ye?`;
    if (navigator.share) { try { return Promise.resolve(navigator.share({ title: t.name, text, url })).catch(e => { if (!e || e.name !== 'AbortError') copyInvite(text + ' ' + url); }); } catch (e) { } }
    copyInvite(text + ' ' + url);
  }

  // ---------- local practice ----------
  function startLocal() {
    app.mode = 'local'; app.state = freshGame([app.name, 'Player 2']); app.seat = 0; localView();
  }
  function localView() {
    const st = app.state;
    if (st.pending.length) app.seat = st.pending[0].player;
    else if (st.phase === 'draft') app.seat = E.toDraft(st, 0) ? 0 : 1;
    else if (st.phase === 'setup') app.seat = st.players[0].ready ? 1 : 0;
    else if (st.phase === 'play') app.seat = st.turn;
    saveSolo(); app.view = E.viewFor(st, app.seat); render();
  }

  // ---------- vs computer ----------
  // xmasTest (admins only, from the menu): a computer game dealt from the Christmas deck whatever the date, to try it out
  // deck: 'space' for a Space Bar game (picked on the practice sheet, or from the gift and the deck's page)
  function startCpu(xmasTest, deck) {
    if (deck === 'motley' && !dealReady([ACCT.uid()])) { loadDeal([ACCT.uid()]).then(() => startCpu(xmasTest, deck), e => toast(e.message)); return; }
    app.xmasTest = !!xmasTest;
    app.mode = 'cpu'; app.seat = 0; app.state = freshGame([app.name, 'Computer'], null, xmasTest ? true : deck ? false : null, deck); cpuView();
  }
  function cpuView() { coachMark(); saveSolo(); app.view = E.viewFor(app.state, 0); render(); }
  function cpuDue() {
    const st = app.state;
    if (app.mode !== 'cpu' || !st || st.phase === 'over') return false;
    if (st.phase === 'draft') return E.toDraft(st, 1);
    if (st.phase === 'setup') return !st.players[1].ready;
    return st.pending.length ? st.pending[0].player === 1 : st.turn === 1;
  }
  // the computer makes one move at a time, with a pause so you can follow along
  function scheduleCpu() {
    clearTimeout(app.cpuTm);
    if (!cpuDue() || app.box || app.hold || app.peek || app.coin || app.wait || app.dealing) return;
    app.cpuTm = setTimeout(() => {
      if (!cpuDue() || app.box || app.hold || app.peek || app.coin || app.wait || app.dealing) return;
      const st = app.state;
      // the first battle: the computer's first two turns are written down (demoDeal). Anything that no longer fits ends the script
      const sc = app.guest && st.demo && st.demo.cpu && st.demo.cpu.length ? st.demo.cpu : null;
      let err = sc ? E.apply(st, 1, sc[0]) : 'none';
      if (sc) { if (err) st.demo.cpu = []; else sc.shift(); }
      if (err) err = E.apply(st, 1, AI.next(st, 1));
      if (err) err = E.apply(st, 1, { type: 'endTurn' });
      if (err) E.apply(st, 1, { type: 'draw' });
      cpuView();
    }, app.state.phase === 'setup' ? 300 : app.state.phase === 'draft' && !app.state.draft.picks ? 900 : 1100);
  }
  function refreshSolo() { if (app.mode === 'cpu') cpuView(); else localView(); }

  // ---------- acting ----------
  function act(a) {
    app.sel.clear(); app.fresh.clear(); clearTimeout(app.autoTm);
    if (app.mode === 'guest') {
      if (!app.conn || !app.conn.open) return toast('Not connected right now.');
      app.conn.send({ t: 'action', a });
    } else if (app.mode === 'cloud') {
      if (!app.state) return;
      const err = E.apply(app.state, app.seat, a);
      if (err) return toast(plainOut(err));
      cloud.queue.push(a); cloudChanged();
    } else {
      const err = E.apply(app.state, app.seat, a);
      if (err) return toast(plainOut(err));
      if (app.mode === 'host') hostChanged(); else refreshSolo();
    }
  }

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
  function liveDmg(v, owner, iid, a, targetIid, boost) {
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
  function actUsable(v, card) {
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
  function showDetail(owner, iid) {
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

  // ---------- rendering ----------
  // Phones, in a game (Dec 22): the page itself never scrolls. The board scrolls in its own space (.gmain) and the hand and
  // the tab bar sit below it. They used to be stuck to the bottom of a scrolling page, and an iPhone could lose hold of
  // them (the keyboard closing is one way) until the app was closed: the bar then moved with the board.
  // A class set here, not a :has() rule, so it can't be left over from another screen.
  function phoneGame() { return !!(app.mode && app.view) && !desk(); }
  function phoneGameWrap(top) {
    const a = $('#app'), tr = a.querySelector(':scope > .tray'); if (!tr) return;
    const g = document.createElement('div'); g.className = 'gmain';
    while (a.firstChild !== tr) g.appendChild(a.firstChild);
    a.insertBefore(g, tr); g.scrollTop = top;
  }
  // an iPhone slides the page up for the keyboard and sometimes leaves it there: put it back
  function pageHome() {
    const t = document.activeElement;
    if (!document.documentElement.classList.contains('pgame') || (t && /^(INPUT|TEXTAREA)$/.test(t.tagName))) return;
    const vv = window.visualViewport; if (window.scrollY || (vv && vv.offsetTop > 0 && vv.scale === 1)) window.scrollTo(0, 0);
  }
  document.addEventListener('focusout', () => [60, 350, 800].forEach(ms => setTimeout(pageHome, ms)));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden') setTimeout(pageHome, 100); });
  if (window.visualViewport) visualViewport.addEventListener('resize', () => setTimeout(pageHome, 60));
  document.addEventListener('scroll', e => { if (e.target.classList && e.target.classList.contains('gmain')) hideTip(); }, { capture: true, passive: true });
  function render() {
    if (navigator.onLine === false || document.getElementById('offbar')) offBar();
    if (shotHold()) return;
    if (tipFor && !document.contains(tipFor)) hideTip();
    document.documentElement.classList.toggle('pgame', phoneGame());
    document.documentElement.classList.toggle('land', landDue());
    handlers = []; stepsNow();
    if (signedIn()) { tavernRoom(); whereTell(); } // online for everyone's list, on every page and in games
    clearTimeout(app.autoTm);
    if ((app.mode ? !tav.sheet && !miniTavOn() : app.page !== 'tavern') && tav.feed) tavernStop();
    if (window.Music) Music.here((!app.mode && (app.page === 'tavern' || app.page === 'mint') && signedIn()) || (desk() && !!app.mode)); // the Tavern's music plays in the room itself, and beside the board on a computer where its fiddle button is (Dec 9)
    if (!app.mode) { renderOverlay(null); return app.page === 'tourney' ? renderTourney() : app.page === 'tavern' ? renderTavern() : app.page === 'mint' ? renderMint() : app.page === 'you' ? renderYou() : app.page ? renderLibrary() : renderLobby(); }
    const v = app.view;
    const statusHtml = app.status ? `<div class="status">${esc(app.status)}</div>` : '';
    if (!v) {
      renderOverlay(null);
      if (app.mode === 'cloud') {
        const r = cloud.row || {}, mine = r.host === ACCT.uid();
        $('#app').innerHTML = `<div class="lobby wroom"><h1 class="logo">Motley52</h1>${statusHtml}
          ${r.guest ? `<div class="box"><h3>Starting</h3><p class="muted">Setting up your game with ${esc(mine ? r.guest_name : r.host_name)}…</p></div>`
          : `<div class="box"><h3>Your room code</h3><div class="bigcode">${esc(app.code)}</div>
          <p class="muted">Send your friend this link. They sign in (or create a free account) and the game starts.</p>
          <p class="muted">Game mode: <b>${modeName(r.teams)}</b></p>
          <input readonly value="${esc(shareUrl())}" onclick="this.select()">
          <button class="btn" ${on(shareLink)}>Share link</button></div>
          ${!r.guest ? homeNudge() : ''}
          <p class="muted">This game is saved to your account. You can close this page: it will be on your Games tab when your friend joins.</p>`}
          <button class="link" ${on(leave)}>Back to home</button>
          ${!r.guest && mine ? ` · <button class="link" ${on(cancelCloud)}>Cancel this game</button>` : ''}</div>`;
        withNav();
      } else if (app.mode === 'host') {
        $('#app').innerHTML = `<div class="lobby"><h1 class="logo">Motley52</h1>${statusHtml}
          <div class="box"><h3>Your room code</h3><div class="bigcode">${esc(app.code)}</div>
          <p class="muted">Send your friend this link. The game starts as soon as they join.</p>
          <p class="muted">Game mode: <b>${modeName(curTeams())}</b></p>
          <input readonly value="${esc(shareUrl())}" onclick="this.select()">
          <button class="btn" ${on(shareLink)}>Share link</button></div>
          <p class="muted">Keep this page open while you play.</p>
          <button class="link" ${on(leave)}>Back</button></div>`;
      } else {
        $('#app').innerHTML = `<div class="lobby"><h1 class="logo">Motley52</h1>${statusHtml}
          <div class="box"><h3>Room</h3><div class="bigcode">${esc(app.code)}</div><p class="muted">Waiting for the game…</p></div>
          <button class="link" ${on(leave)}>Back</button></div>`;
      }
      return;
    }
    const me = v.me, P = v.players[me], O = v.players[1 - me];
    const myTurn = v.phase === 'play' && v.turn === me;
    const pend = v.pending[0];
    const mayAct = mayActNow(v);

    // new attack / activity since the last render?
    const ev = v.event;
    if (!ev) app.seenEvent = 0;
    else if (app.seenEvent === null) app.seenEvent = ev.id; // first view after a reload: don't replay old news
    else if (ev.id !== app.seenEvent) { app.seenEvent = ev.id; onEvent(v, ev); }

    const cn = v.coins;
    if (!cn) app.seenCoin = 0;
    else if (app.seenCoin === null) app.seenCoin = cn.id;
    else if (cn.id !== app.seenCoin) {
      app.seenCoin = cn.id; app.coin = cn; clearTimeout(app.coinTm);
      SFX.play('coin', { n: cn.sets.reduce((n, s) => n + s.flips.length, 0) });
      app.coinTm = setTimeout(() => { if (app.coin === cn) { app.coin = null; render(); } }, 3600);
    }
    // a card taken from a face-down hand (Thieves' Glove, Pickpocket): both players see the fan with that card turned over
    const pk = v.pick;
    if (!pk) app.seenPick = 0;
    else if (app.seenPick === null) app.seenPick = pk.id;
    else if (pk.id !== app.seenPick) {
      app.seenPick = pk.id; app.pick = pk; clearTimeout(app.pickTm);
      SFX.play('deal');
      app.pickTm = setTimeout(() => { if (app.pick === pk) { app.pick = null; render(); } }, 4200);
    }

    // a look at the other hand (Peek, Read the Table): only the player who looked gets this, and it stays up until they tap
    const pe = v.peek;
    if (app.seenPeek === null) app.seenPeek = pe ? pe.id : 0;
    else if (pe && pe.id !== app.seenPeek) { app.seenPeek = pe.id; app.peek = pe; }

    // sounds: every new line in the log gets its sound (both players see the same log, so both hear it)
    if (!app.logPrev) app.overSnd = v.phase === 'over'; // first view after a reload: stay quiet about old news
    else {
      const pl = app.logPrev; let k = 0;
      while (k < pl.length && !pl.slice(k).every((l, i) => v.log[i] === l)) k++; // the log drops old lines, so line up the overlap
      for (const l of v.log.slice(pl.length - k)) { const c = SFX.cueFor(l); if (c) app.cues.push(c); }
      if (v.phase !== 'over') app.overSnd = false;
      else if (!app.overSnd) { app.overSnd = true; app.cues.push(app.mode === 'local' || v.winner === me ? 'win' : 'lose'); }
    }
    app.logPrev = v.log.slice();

    // The opening hands stay in the deck until teams are chosen and the coin is flipped. Then a
    // "Ready?" pop-up comes up, and saying yes deals your cards from the draw pile into your hand.
    if (v.phase === 'draft' || v.phase === 'setup') app.ready = false;
    else if (!app.ready && !(v.phase === 'play' && v.turnNo === 1 && (v.turn !== me || v.t.drawn === false))) app.ready = true; // came back to a game already under way
    const undealt = v.phase === 'draft' || v.phase === 'setup' || (v.phase === 'play' && !app.ready);
    app.wait = v.phase === 'play' && !app.ready;
    const myHand = undealt ? [] : handOrder(me + ':h', P.hand), myActs = undealt ? [] : handOrder(me + ':a', P.acts); // in the order you arranged them

    // which cards are new in my hand since the last render?
    const ids = [...P.hand.map(c => c.id), ...P.acts.map(a => a.id)];
    let newIds = [];
    if (app.prev && app.prev.seat === me) newIds = ids.filter(id => !app.prev.ids.has(id));
    app.prev = { seat: me, ids: new Set(ids) };
    if (undealt || app.dealNow) newIds = [];
    newIds.forEach(id => app.fresh.add(id));

    const whose = v.phase === 'draft' ? E.drafting(v) : v.phase !== 'play' ? null : pend ? pend.player : v.turn; // who has to act right now
    let html = `<div class="topbar">
      <div class="who ${whose === me ? 'on' : ''} ${tourGame(v) ? 'tg' : ''}" ${whoTap(v, me)}><b>${whoCrest(v, me)}<span class="wn">${esc(P.name)}</span></b>${whoStat(v, me)}${candleHtml(v, me)}</div>
      <div class="vs">${rankBadge(v)}${moonHtml(v) || (v.phase === 'draft' ? 'draft' : v.phase === 'setup' ? 'setup' : v.phase === 'over' ? 'over' : 'vs')}</div>
      <div class="who ${whose === 1 - me ? 'on' : ''} ${tourGame(v) ? 'tg' : ''}" ${whoTap(v, 1 - me)}><b>${whoCrest(v, 1 - me)}<span class="wn">${esc(O.name)}</span></b>${whoStat(v, 1 - me)}${candleHtml(v, 1 - me)}</div>
      ${barBtn()}</div>${statusHtml}`;

    html += `<div class="board" data-drop="board">`;
    // opponent side
    html += `<div class="side opp">${undealt ? '' : `<div class="sidehead slim"><span>${esc(O.name)}: hand ${O.handCount} · activities ${O.actsCount}</span></div>`}`;
    if (v.phase === 'draft') html += `<p class="muted">${v.draft.picks ? (v.draft.picks[1 - me] ? `${esc(O.name)}'s team is in.` : `${esc(O.name)} is choosing a team…`) : v.draft.turn === me ? `${esc(O.name)} is waiting for your pick.` : `${esc(O.name)} is picking…`}</p>`;
    else if (v.phase === 'setup') html += `${v.draft ? `<div class="dteam">${teamChips(O)}</div>` : ''}<p class="muted">${O.ready ? `${esc(O.name)} has chosen an Arena Player.` : `${esc(O.name)} is choosing an Arena Player…`}</p>`;
    else html += `<div class="arena-row">${O.arena ? pcard(v, 1 - me, O.arena, 'big') : '<div class="pc big" style="--cc:#555"><p class="muted">Choosing…</p></div>'}
      <div class="bench"><span class="bench-label">${esc(O.name)}'s bench</span>${O.bench.map(i => pcard(v, 1 - me, i, benchSize())).join('')}
      ${O.ko.map(i => pcard(v, 1 - me, i, benchSize())).join('')}</div></div>`;
    html += `</div>`;

    // draw pile + log strip
    html += desk() ? deskMid(v, deckPile(v, v.deckCount + (undealt ? P.hand.length + O.handCount : 0))) // computers: the log and the chat sit between the two sides (Dec 9)
      : `<div class="mid">${deckPile(v, v.deckCount + (undealt ? P.hand.length + O.handCount : 0))}
      <div class="logstrip" ${on(showLog)}>${logItems(v).slice(-5).map(logRow).join('')}</div>${midBtns(v)}</div>`;

    // prompts
    html += renderPrompt(v);

    // my side
    if (v.phase !== 'setup' && v.phase !== 'draft') {
      html += `<div class="side mine">
        <div class="arena-row">${P.arena ? pcard(v, me, P.arena, 'big') : '<div class="pc big" style="--cc:#555"><p class="muted">Empty</p></div>'}
        <div class="bench"><span class="bench-label">Your bench</span>${P.bench.map(i => pcard(v, me, i, benchSize())).join('')}
        ${P.ko.map(i => pcard(v, me, i, benchSize())).join('')}</div></div></div>`;
    }
    html += `</div>`; // .board

    html += `<div class="tray">`; // pinned to the bottom of the screen so your cards are always in reach
    if (v.phase === 'play') {
      const hearts = P.hand.filter(E.isHeart);
      const t = v.t, first = v.turnNo === 1, ready = mayAct && attackReady(v);
      const playLeft = (!t.playUsed || t.extraAttach > 0) && P.hand.length > 0;
      const nudgeEnd = mayAct && !ready && !playLeft; // nothing big left to do: point at End turn
      let info;
      if (pend && pend.type === 'racket' && pend.player === me) info = 'Pay with a card from your hand, or take the hit.';
      else if (!myTurn) info = 'Waiting for ' + esc(O.name) + '…';
      else if (!mayAct) info = '';
      else if (nudgeEnd) info = (first ? "You go first, so there's no attack this turn. " : ready ? '' : 'No attack ready. ') + 'End your turn when you are done.';
      else info = (t.playUsed ? (t.extraAttach ? `Extra card play available (${t.extraAttach})` : 'Card play used') : 'Drag a card onto one of your Players to attach it') + (t.rage ? ` · Rage +${t.rage}` : '') + (first ? ' · No attack on the first turn' : '');
      if (app.guest && (mayAct || needsDraw(v))) info = tryTip(v, ready && !first, playLeft);
      html += `<div class="actions">
        <button data-key="a" class="${ready ? 'primary' : ''}" ${mayAct && !first && !t.sleepBlocked ? on(doAttack) : 'disabled'}>Attack${kbd('A')}${first && myTurn ? '<small>not on turn 1</small>' : t.sleepBlocked && myTurn ? `<small>${t.blockWhy || 'asleep'}</small>` : ''}</button>
        <button data-key="r" ${mayAct && P.bench.length && !t.retreated ? on(doRetreat) : 'disabled'}>Retreat${kbd('R')}</button>
        ${(tp => tp.length ? `<button ${on(() => doTeleportIn(tp[0]))}>${esc(tpName(v, tp[0]))}<small>${esc(E.def(P.chars[tp[0]]).name)}</small></button>` : '')(mayAct ? teleporters(v) : [])}
        ${mayAct && sharable(v).length ? `<button ${on(doPartners)}>Partners<small>move a card</small></button>` : ''}
        <button data-key="d" ${mayAct && E.hasDrawSet(P.hand) && !t.heartDraw ? on(doHeartDraw) : 'disabled'}>Draw${kbd('D')}</button>
        <button data-key="e" class="${nudgeEnd ? 'go' : ''}" ${mayAct ? on(() => confirmEnd()) : 'disabled'}>End turn${kbd('E')}</button></div>
        <div class="playinfo">${info}</div>${desk() && !chatOn(v) ? `<div class="ttom">${tomBtn(v)}</div>` : ''}`;
    } else {
      // picking teams, choosing Arena Players, game over: the same bar stays in place, greyed out, so the bottom of the screen never jumps
      const info = v.phase === 'draft' && v.draft.picks ? (v.draft.picks[me] ? `Waiting for ${esc(O.name)}…` : (t => t.length < v.draft.size ? `Choose your team above: ${t.length} of ${v.draft.size}` : `<button class="btn" ${on(() => act({ type: 'draftTeam', cids: t.slice() }))}>Lock in my team</button>`)(myDraft(v))) : v.phase === 'draft' ? (v.draft.turn === me ? 'Pick a Player for your team above.' : `Waiting for ${esc(O.name)} to pick…`)
        : v.phase === 'setup' ? (P.ready ? `Waiting for ${esc(O.name)}…` : 'Choose your Arena Player above.') : '';
      html += `<div class="actions">${[['a', 'Attack', 'A'], ['r', 'Retreat', 'R'], ['d', 'Draw', 'D'], ['e', 'End turn', 'E']].map(([k, l, K]) =>
        `<button data-key="${k}" disabled>${l}${kbd(K)}</button>`).join('')}</div>
        <div class="playinfo">${info}</div>${desk() && !chatOn(v) ? `<div class="ttom">${tomBtn(v)}</div>` : ''}`;
    }

    // hand
    const dragOk = 'data-drag'; // always draggable: you can rearrange your hand even when it isn't your turn
    html += `<div class="hand"><div class="hgrp" style="flex:${hgrpFlex(myHand)}"><h5>Cards ${myHand.length}/${E.HAND_LIMIT}${sortBtn(myHand)}</h5><div class="cards">${myHand.map(c =>
      cardFace(c, (app.sel.has(c.id) ? 'sel ' : '') + (app.fresh.has(c.id) ? 'fresh' : ''), `${dragOk}="card:${c.id}" ${on(() => clickCard(c))}`)).join('') || `<span class="muted">${undealt ? 'Dealt when the battle starts' : 'Empty'}</span>`}</div></div>
      <div class="hgrp" style="flex:${hgrpFlex(myActs)}"><h5>Activity ${myActs.length}</h5><div class="cards">${myActs.map(a =>
      actFace(a, app.fresh.has(a.id) ? 'fresh' : '', `${dragOk}="act:${a.id}" ${on(() => tapAct(a, myActs))}`)).join('') || (undealt ? '' : '<span class="muted">None</span>')}</div></div></div></div>`;

    if (v.phase === 'over') {
      const won = v.winner === me;
      const gaveUp = /forfeits\./.test(v.log[v.log.length - 1] || '');
      const other = app.mode === 'cloud' ? busyWith(cloudOpp(), cloud.id) : null;
      html = app.guest ? tryOver(won, gaveUp) + html : `<div class="box winner"><div class="logo">${won ? 'Victory!' : 'Defeat'}</div><p>${v.midnight ? esc(midnightText(v)) : gaveUp ? esc(v.players[1 - v.winner].name) + ' forfeited the game.' : v.limit ? esc(limitText(v)) : esc(v.players[v.winner].name) + ` knocked out all ${teamSize(v)} Players.`}</p>
        ${v.meta && v.meta.tourney ? '' : other ? `<p class="muted">You and ${esc(v.players[1 - me].name)} already have ${isChal(other) ? 'an open challenge' : 'another game going'}, so there is no rematch here.</p>
          <button class="btn" ${on(() => switchGame(other.id))}>${isChal(other) ? (chalIn(other) ? 'Answer the challenge' : 'See your challenge') : 'Go to that game'}</button>`
          : app.mode !== 'guest' ? `<button class="btn" ${on(rematch)}>Rematch</button>` : '<p class="muted">The host can start a rematch.</p>'}
        ${app.mode === 'cloud' ? homeNudge() : ''}
        ${shotHtml(v)}
        ${rankNote(v)}
        <button class="btn ghost" ${on(leave)}>${app.mode === 'cloud' ? 'Back to home' : 'Leave'}</button>
        <button class="link" ${on(showFeedback)}>Send feedback</button></div>` + html;
      maybeReport(v); firstGame(v);
    }
    const keep = deskKeep(), gm = $('#app > .gmain'), gtop = gm ? gm.scrollTop : 0;
    if (desk()) html = `${navHtml(true)}<div class="dgame${app.guest ? ' dguest' : ''}"><div class="dmain">${html}</div>${deskSide(v)}</div>`;
    $('#app').innerHTML = html;
    if (desk()) navCoins();
    else { const tr = $('#app .tray'), nh = navHtml(true); if (tr && nh) tr.insertAdjacentHTML('beforeend', nh); phoneGameWrap(gtop); } // phones: Games, Tavern, Ranks, You under your hand (Dec 9)
    deskRestore(keep);
    if (desk()) { handFan(); miniTavWire(keep); boardFit(); }
    shotWire(v);

    renderOverlay(v);
    if (app.dealNow) { app.dealNow = false; flyIn(v, ids, true); } else flyIn(v, newIds);
    if (app.cues.length && !app.coin) { SFX.cues(app.cues); app.cues = []; } // wait for a coin flip to finish, like the hits do
    if (app.hits && !app.coin) {
      playHits(app.hits);
      if (app.hold) { clearTimeout(app.holdTm); app.holdTm = setTimeout(() => { endHold(); if (app.mode && app.view) { renderOverlay(app.view); scheduleAutoEnd(); scheduleCpu(); } }, 1300 + 200 * app.hits.length); }
      app.hits = null;
    }
    if (drag && drag.active) markTargets();
    coachSync();
    scheduleAutoEnd(); scheduleCpu();
  }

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

  // ---------- overlays: turn start and "what just happened" ----------
  function onEvent(v, ev) {
    if (ev.type === 'activity') { if (app.mode !== 'local' && ev.by !== v.me) toast(`${ev.icon || ''} ${ev.lines[0]}`); return; }
    app.hits = (ev.hits || []).slice(); clearTimeout(app.boxTm);
    if (pref('recap')) { // Settings: no attack box. The headline goes by as a small note while the hits land, and then comes the Draw pop-up
      app.box = null; app.hold = ev; toast(`${ev.icon || '⚔️'} ${ev.lines[0] || ''} ${hitSum(ev)}`); return;
    }
    app.box = ev;
    // the player who made the move doesn't need to dismiss their own news
    if (app.mode !== 'local' && ev.by === v.me) app.boxTm = setTimeout(() => { if (app.box === ev) { app.box = null; render(); } }, 4500);
  }
  const hitSum = ev => { const n = (ev.hits || []).reduce((s, h) => s + h.amt, 0); return n ? n + ' damage.' : 'No damage.'; };
  function endHold() { clearTimeout(app.holdTm); app.hold = null; }
  // the moves listed on the turn pop-up. Short: there was no attack box, so the attack's line says what it did as well
  function recapLines(v) {
    const ev = v.event, l = v.t.recap || [];
    return !pref('recap') || !ev || ev.type !== 'attack' || ev.by === v.me ? l : l.map((x, i) => i === l.lastIndexOf(ev.lines[0]) ? `${x} ${hitSum(ev)}` : x);
  }
  function overlayClick(k) {
    if (k === 'coin') { clearTimeout(app.coinTm); app.coin = null; render(); }
    else if (k === 'pick') { clearTimeout(app.pickTm); app.pick = null; render(); }
    else if (k === 'peek') { app.peek = null; render(); }
    else if (k === 'dismiss') { clearTimeout(app.boxTm); app.box = null; render(); }
    else if (k === 'log') showLog();
    else if (k === 'draw') act({ type: 'draw' });
    else if (k === 'ready') {
      const v = app.view, n = v.players[v.me].hand.length + v.players[v.me].acts.length;
      app.ready = true; app.dealNow = true; app.dealing = true;
      clearTimeout(app.dealTm);
      app.dealTm = setTimeout(() => { app.dealing = false; render(); }, n * DEAL_GAP + 1100); // hold the turn pop-up until the last card lands
      render();
    }
  }
  function renderOverlay(v) {
    let key = '', html = '', cls = 'overlay';
    if (v && app.coin) {
      key = 'coin' + app.coin.id; cls += ' light';
      html = `<div class="coinbox" data-ov="coin">${app.coin.sets.map(s => {
        const h = s.flips.filter(Boolean).length;
        return `<div class="coinset"><div class="evwho">Coin flip · ${esc(s.label)}</div>
          <div class="coins${s.flips.length > 3 ? ' many' : ''}">${s.flips.map(f => `<div class="coin ${f ? 'h' : 't'}"><div class="cf ch">H</div><div class="cf ct">T</div></div>`).join('')}</div>
          <div class="coinres">${esc(s.note || (s.flips.length === 1 ? (h ? 'Heads' : 'Tails') : `${h} heads, ${s.flips.length - h} tails`))}</div></div>`;
      }).join('')}</div>`;
    } else if (v && app.pick) {
      const pk = app.pick, mine = pk.by === v.me, who = esc(v.players[pk.by].name), from = esc(v.players[1 - pk.by].name);
      key = 'pick' + pk.id; cls += ' light';
      html = `<div class="coinbox pickbox" data-ov="pick"><div class="evwho">${app.mode === 'local' ? `${who} takes a card from ${from}` : mine ? `You take a card from ${from}` : `${who} takes one of your cards`}</div>
        <div class="fan${pk.n > 6 ? ' many' : ''}">${Array.from({ length: pk.n }, (_, i) => i === pk.slot
          ? `<div class="fcard picked" style="--i:${i};--mid:${(pk.n - 1) / 2}"><div class="ff fback${app.view && app.view.xmas ? " candy" : ""}"></div><div class="ff ffront">${cardFace(pk.card)}</div></div>`
          : `<div class="fcard" style="--i:${i};--mid:${(pk.n - 1) / 2}"><div class="ff fback${app.view && app.view.xmas ? " candy" : ""}"></div></div>`).join('')}</div>
        <div class="coinres">${esc(E.cardLabel(pk.card))}</div></div>`;
    } else if (v && app.peek) {
      const pe = app.peek;
      key = 'peek' + pe.id;
      html = `<div class="turnbox peekbox"><div class="evwho">${esc(pe.name)}</div><div class="big">${esc(v.players[1 - v.me].name)}'s hand</div>
        <div class="cards grid">${pe.cards.map(c => cardFace(c)).join('') || '<span class="muted">No cards in hand</span>'}</div>
        <button class="btn bigbtn" data-ov="peek">Got it</button></div>`;
    } else if (v && app.box) {
      const ev = app.box, who = v.players[ev.by].name;
      key = 'box' + ev.id; cls += ' light';
      html = `<div class="evbox" data-ov="dismiss"><div class="evwho">${esc(who)} attacks</div>
        <div class="evicon">${ev.icon || '⚔️'}</div>
        <div class="evtitle">${esc(ev.lines[0] || '')}</div>
        ${ev.lines.slice(1).map(l => `<div class="evline">${esc(l)}</div>`).join('')}
        <button class="btn" data-ov="dismiss">OK</button></div>`;
    } else if (v && app.wait) {
      const first = v.players[v.turn].name;
      key = 'ready' + v.me; cls += ' light';
      html = `<div class="turnbox">${v.space ? '<div class="evwho">🛸 The Sci-fi deck</div>' : v.motley ? '<div class="evwho">🎭 The Motley Deck</div>' : ''}<div class="big">Ready to battle?</div>
        <div class="evline">${v.turn === v.me && app.mode !== 'local' ? 'You go first.' : esc(first) + ' goes first.'}</div>
        <button class="btn bigbtn" data-ov="ready">${app.mode === 'local' ? esc(first) + ' is ready' : 'Ready!'}</button></div>`;
    } else if (v && (app.dealing || app.hold)) {
      key = '';
    } else if (v && needsDraw(v)) {
      const P = v.players[v.me], full = P.hand.length >= E.HAND_LIMIT, empty = !v.deckCount && !v.discard.length;
      const did = recapLines(v), list = did.length && pref('recap') !== 2;
      key = 'turn' + v.turnNo + ':' + v.me + ':' + v.seq;
      html = `<div class="turnbox"><div class="big">${app.mode === 'local' ? esc(P.name) + "'s turn" : "It's your turn!"}</div>
        ${list ? `<div class="recap"><div class="evwho">What ${esc(v.players[1 - v.me].name)} did</div>${did.map(l => `<div class="evline${isSay(l) ? ' say' : ''}">${esc(l)}</div>`).join('')}</div>` : ''}
        ${(v.t.notes || []).length && list ? '<div class="evwho" style="margin-top:10px">Start of your turn</div>' : ''}
        ${(v.t.notes || []).map(l => `<div class="evline">${esc(l)}</div>`).join('')}
        ${v.turnNo === 1 ? `<div class="evline">You go first, so you can't attack this turn. Attach a card, then end your turn.</div>` : ''}
        ${v.turnNo > E.TURN_LIMIT - 10 ? `<div class="evline warn">Turn ${v.turnNo} of ${E.TURN_LIMIT}. The game ends after turn ${E.TURN_LIMIT}: most Players left wins, then most HP.</div>` : ''}
        ${full ? `<div class="evline warn">Your hand is full (${E.HAND_LIMIT}/${E.HAND_LIMIT}), so you don't draw this turn. Play some cards!</div>` : empty ? `<div class="evline">There are no cards left to draw.</div>` : ''}
        <button class="btn bigbtn" data-ov="draw">${full || empty ? 'Start turn' : 'Draw'}</button>
        ${did.length && !list ? '<button class="link whatdid" data-ov="log">What happened?</button>' : ''}</div>`;
    }
    const o = $('#overlay');
    if (key === app.ovKey) return;
    app.ovKey = key; o.className = key ? cls : 'overlay hidden'; o.innerHTML = html;
    if (key.startsWith('ready')) SFX.play('shuffle'); else if (key.startsWith('turn')) SFX.play('turn');
  }

  // newly drawn cards fly from the draw pile into the hand
  const DEAL_GAP = 230; // ms between cards in the opening deal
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

  // ---------- pick your team ----------
  function teamChips(P) {
    return Object.values(P.chars).map(c => { const d = E.def(c); return `<button class="dchip ${d.cls}" ${on(() => showPick(d.id, d))}>${d.icon} ${esc(d.short || d.name)}</button>`; }).join('');
  }
  function defStats(d) {
    return `${suitSym(d.cls)} ${clsName(d)} · ${d.hp} HP · Retreat ${retreatText(d.retreat)}<br>${d.attacks.map(a => `<b>${esc(a.name)}</b>${affIcon(a, true)} ${dmgText(a)} · ${costText(a, d.cls)}${a.text ? ': ' + esc(a.text) : ''}`).join('<br>')}${d.ability ? '<br><span class="abline"><b>Ability.</b> ' + esc(d.ability) + '</span>' : ''}`;
  }
  // Pick 3 and Pick 5: the Players you have tapped so far, kept here until you lock them in (one list per game and seat)
  function myDraft(v) {
    const P = v.players[v.me], k = v.me + ':' + [...P.hand, ...P.acts].map(c => c.id).join();
    if (!app.team || app.team.k !== k) app.team = { k, ids: [] };
    return app.team.ids;
  }
  async function showDraft(cid) {
    const v = app.view, d = E.defOf(v, cid), dr = v.draft, open = v.phase === 'draft' && dr.picks && !dr.picks[v.me], team = open ? myDraft(v) : [], has = team.includes(cid), full = open && team.length >= dr.size;
    const ok = await choose(`${d.icon} ${d.name}`, !open ? [] : has ? [{ label: 'Take off my team', value: true }] : full ? [] : [{ label: 'Add to my team', value: true }],
      defStats(d) + (full && !has ? `<br><br>You already have ${dr.size}. Take one off first.` : ''));
    if (!ok || app.view.phase !== 'draft' || !app.view.draft.picks || myDraft(app.view) !== team) return;
    if (has) team.splice(team.indexOf(cid), 1); else if (team.length < dr.size && !team.includes(cid)) team.push(cid);
    render();
  }
  // both of you took the same Player: say who has which color
  function twinNote(v) {
    const mine = Object.values(v.players[v.me].chars).filter(c => c.twin); if (!mine.length) return '';
    const theirs = Object.values(v.players[1 - v.me].chars);
    return `<div class="muted" style="margin-top:6px">${mine.map(c => { const o = theirs.find(x => x.cid === c.cid), d = E.def(c); return `You both picked ${esc(d.short || d.name)}. <span class="twin">Yours ${d.icon} Theirs ${E.def(o).icon}</span>`; }).join('<br>')}</div>`;
  }
  // tap a Player during the draft: read its card, and take it if it's your pick and it's still free
  async function showPick(cid, own) {
    const v = app.view, d = own || E.defOf(v, cid);
    const free = v.phase === 'draft' && v.draft.pool.includes(cid), mine = free && v.draft.turn === v.me;
    const ok = await choose(`${d.icon} ${d.name}`, mine ? [{ label: 'Pick for my team', value: true }] : [],
      defStats(d) + (v.phase !== 'draft' ? '' : free ? (mine ? '' : `<br><br>It's ${esc(v.players[1 - v.me].name)}'s pick right now.`) : '<br><br>Already taken.'));
    if (ok) act({ type: 'draftPick', cid });
  }

  async function pickArena(iid) {
    const d = E.def(app.view.players[app.view.me].chars[iid]);
    const ok = await choose(`${d.icon} ${d.name}`, [{ label: 'Send to the Arena', value: true }],
      defStats(d));
    if (ok) act({ type: 'setupPick', iid });
  }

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
      : 'Tip: drag the card onto one of your Players.' + (E.isHeart(c) ? ' A heart in your hand can attach for its pips or be discarded to heal. Either one is your card play for the turn.' : '');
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
  function actTargets(v, card) {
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
  async function playActOn(card, iid) {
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

  // ---------- attack / retreat / end ----------
  async function doAttack() {
    const v = app.view, me = v.me, P = v.players[me], O = v.players[1 - me];
    const c = P.chars[P.arena], d = E.def(c);
    const note = v.turnNo === 1 ? "The first player can't attack on turn 1." : v.t.sleepBlocked ? `${d.name} is ${v.t.blockWhy || 'asleep'} and can't attack this turn.` : 'Attacking ends your turn.';
    const blocked = v.turnNo === 1 || v.t.sleepBlocked;
    const foe = O.chars[O.arena], fd = E.def(foe);
    const used = a => a.effect === 'possess' && foe.wasPossessed; // Possession works once on each opposing Player
    const idx = await choose(`${d.icon} ${d.name} attacks`, d.attacks.map((a, i) => { const ld = liveDmg(v, me, P.arena, a), off = E.attackOff(c, i), rest = E.resting(c, a), gone = E.spent(c, a); return {
      label: `${esc(a.name)}${affIcon(a, true)}<b class="admg r ${ld.cls}">${ld.text}</b>`,
      sub: gone ? '✖ Already used. Once per game' : rest ? "⏳ Can't be used two turns in a row. Ready again next turn" : off ? '👻 Switched off by Possession until it leaves the Arena' : used(a) ? `✖ ${esc(fd.short || fd.name)} has already been possessed once` : `${E.canPay(c, a) ? '✔ ' : '✖ '}${needText(c, a, d.cls)}${a.text ? ' · ' + esc(a.text) : ''}`,
      disabled: blocked || off || rest || gone || used(a) || !E.canPay(c, a), value: String(i) }; }), note);
    if (idx === null) return;
    const action = { type: 'attack', idx: +idx };
    let atk = d.attacks[+idx];
    if (atk.effect === 'mimic') {
      const m = await choose(`Copy which of ${fd.name}'s attacks?`, fd.attacks.map((a, i) => ({ label: `${esc(a.name)}${affIcon(a, true)} ${a.dmg ? '· ' + liveDmg(v, me, P.arena, a).text : ''}`, sub: E.spent(c, a) ? '✖ Already used. Once per game' : E.resting(c, a) ? "⏳ Can't be used two turns in a row" : used(a) ? `${esc(fd.short || fd.name)} has already been possessed once` : a.text ? esc(a.text) : '', disabled: a.effect === 'mimic' || used(a) || E.resting(c, a) || E.spent(c, a), value: String(i) })));
      if (m === null) return;
      action.mimicIdx = +m; atk = fd.attacks[+m];
    }
    if (atk.effect === 'possess') {
      const k = await choose(`Switch off which of ${fd.short || fd.name}'s attacks?`, fd.attacks.map((a, i) => ({ label: `${esc(a.name)}${affIcon(a, true)}<b class="admg r">${plainDmg(a)}</b>`,
        sub: `${E.canPay(foe, a) ? 'Ready to use' : 'Not enough pips yet'}${a.text ? ' · ' + esc(a.text) : ''}`, value: String(i) })));
      if (k === null) return;
      action.possessIdx = +k;
    }
    const hits = E.targets(O, c, atk); // the Arena Player, the Bench too for some attacks, and any Player this one has marked
    if (atk.target === 'any' || hits.length > 1) {
      const t = await choose('Hit which Player?', hits.map(i => ({ label: `${nameOf(O, i)}<b class="admg r">${liveDmg(v, me, P.arena, atk, i).text}</b>`, sub: hpText(O.chars[i]), value: i })));
      if (!t) return; action.target = t;
    }
    if (atk.effect === 'lure' && O.bench.some(i => E.pullable(O, i))) {
      const t = await choose('Lure which Player into the Arena?', [{ label: `Leave ${nameOf(O, O.arena)} in the Arena`, sub: hpText(foe), value: '-' },
        ...O.bench.filter(i => E.pullable(O, i)).map(i => ({ label: nameOf(O, i), sub: hpText(O.chars[i]), value: i }))]); // not one that can't be caught
      if (!t) return; if (t !== '-') action.pull = t;
    }
    if (atk.effect === 'nightraid') { // pick the energy card to steal from the opposing Bench
      const loot = O.bench.flatMap(i => O.chars[i].energy.map(x => ({ label: E.cardLabel(x), sub: `on ${nameOf(O, i)}`, value: x.id })));
      if (loot.length) {
        const t = await choose(`${atk.name}: steal which attached card?`, loot, 'It moves onto your Arena Player.');
        if (!t) return; action.stealId = t;
      }
    }
    if (atk.effect === 'pickpocket' && O.handCount > 1) { // take a card from the opponent's hand, face down
      const slot = await chooseFaceDown(`${atk.name}: take a card from ${O.name}`, O.handCount, "Their hand, shuffled face down. Tap one to take it.");
      if (slot === null) return; action.slot = slot;
    }
    if (atk.effect === 'smokebomb' && P.bench.length) {
      const t = await choose('Swap out after the attack?', [{ label: `Stay in the Arena`, value: '-' },
        ...P.bench.filter(i => !E.sunk(P, i)).map(i => ({ label: nameOf(P, i), sub: hpText(P.chars[i]), value: i }))]);
      if (!t) return; if (t !== '-') action.swapTo = t;
    }
    if (atk.ownBenchPick && P.bench.length) {
      const t = await choose(`${atk.name} also does ${atk.ownBenchPick} to one of your own Bench Players`, P.bench.map(i => ({ label: nameOf(P, i), sub: hpText(P.chars[i]), value: i })));
      if (!t) return; action.hurt = t;
    }
    if (atk.effect === 'rewind') {
      const list = E.rewinds(v, me);
      if (list.length > 1) { const t = await choose(`${atk.name}: heal which Player?`, list.map(x => ({ label: `${nameOf(P, x.c.iid)}<b class="admg r">+${x.n}</b>`, sub: hpText(x.c), value: x.c.iid })), 'It heals by the damage that Player took last turn.'); if (!t) return; action.healIid = t; }
    }
    if (atk.effect === 'overclock' || atk.healPick) { // Overclock and Monkey Wrench: one of your own Players
      const mine = [P.arena, ...P.bench].filter(Boolean);
      if (mine.length > 1) {
        const t = await choose(atk.effect === 'overclock' ? `${atk.name}: whose next attack does ${atk.boostAlly || 30} more?` : `${atk.name}: heal which Player?`,
          mine.map(i => ({ label: nameOf(P, i), sub: hpText(P.chars[i]), value: i })));
        if (!t) return; action.ally = t;
      }
    }
    const seconds = O.bench.filter(i => !E.hidden(O, O.chars[i]));
    if (atk.effect === 'twinbite' && seconds.length) {
      const t = await choose(atk.second ? `Second hit (${atk.second}) on…` : 'Second bite (30) on…', seconds.map(i => ({ label: nameOf(O, i), sub: hpText(O.chars[i]), value: i })));
      if (!t) return; action.target2 = t;
    }
    const aim = action.target ? O.chars[action.target] : foe, aimd = E.def(aim);
    if (atk.boostDiscard && aim.dmg > 0 && c.energy.length >= atk.boostDiscard) { // optional extra damage, paid in whole cards
      const n = atk.boostDiscard, cards = `${n} attached card${n === 1 ? '' : 's'}`;
      const pick = await choose(`${atk.name}: pay for the extra damage?`, [
        { label: `Discard ${cards}<b class="admg r">${liveDmg(v, me, P.arena, atk, aim.iid, true).text}</b>`, sub: `${esc(aimd.name)} is already damaged`, value: 'y' },
        { label: `Keep your cards<b class="admg r">${liveDmg(v, me, P.arena, atk, aim.iid).text}</b>`, value: 'n' }]);
      if (!pick) return;
      if (pick === 'y') {
        action.boost = true;
        if (c.energy.length > n) {
          const ids = await chooseMulti(`${atk.name}: discard ${cards}`, c.energy.map(x => ({ label: E.cardLabel(x), value: x.id })), s => ({ ok: s.length === n, note: `Selected ${s.length} of ${n}` }));
          if (!ids) return; action.payIds = ids;
        }
      }
    }
    if (atk.perDiscard && c.energy.length) { // Hammer Punch: you choose how many attached cards to throw in, perDiscard more damage each
      const opts = [...Array(c.energy.length + 1).keys()].slice(E.leastDiscard(c, atk)).map(k => ({ label: `${k ? 'Discard ' + k + ' card' + (k === 1 ? '' : 's') : 'Keep your cards'}<b class="admg r">${liveDmg(v, me, P.arena, atk, aim.iid, k).text}</b>`, value: String(k) }));
      const pick = await choose(`${atk.name}: how many attached cards to discard?`, opts, `Each card you discard adds ${atk.perDiscard} damage.`);
      if (!pick) return;
      const k = +pick; action.extra = k;
      if (k && k < c.energy.length) {
        const ids = await chooseMulti(`${atk.name}: discard ${k} attached card${k === 1 ? '' : 's'}`, c.energy.map(x => ({ label: E.cardLabel(x), value: x.id })), s => ({ ok: s.length === k, note: `Selected ${s.length} of ${k}` }));
        if (!ids) return; action.payIds = ids;
      }
    }
    if (atk.discard) { // discard cost: pick whole cards, never points
      const n = E.payCount(c, atk), pool = E.payable(c, atk);
      if (pool.length > n) {
        const ids = await chooseMulti(`${atk.name}: discard ${n} ${atk.discardClass ? suitSym(d.cls) + ' ' : ''}attached card${n === 1 ? '' : 's'}`,
          pool.map(x => ({ label: E.cardLabel(x), value: x.id })), s => ({ ok: s.length === n, note: `Selected ${s.length} of ${n}` }));
        if (!ids) return; action.payIds = ids;
      }
    }
    act(action);
  }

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

  // the draw trade: a poker hand from your hand for new cards (TRADES and tradeOf in engine.js)
  async function doHeartDraw() {
    const P = app.view.players[app.view.me];
    const ids = await chooseMulti('Trade in a poker hand', P.hand.map(c => ({ label: E.cardLabel(c), value: c.id })), s => {
      const t = E.tradeOf(s.map(id => P.hand.find(c => c.id === id)));
      return { ok: !!t, note: t ? `<b>${t.name}: draw ${t.draw} card${t.draw === 1 ? '' : 's'}</b>` : s.length ? 'Not a poker hand yet' : 'Tap the cards to trade in' };
    }, '<b>Draw 1:</b> pair, straight or flush<br><b>Draw 2:</b> three of a kind or straight flush<br><b>Draw 3:</b> four of a kind<br>Straights and flushes are 3 cards. What you trade in is discarded.');
    if (ids) act({ type: 'heartDraw', cardIds: ids });
  }
  // only ask "are you sure" when ending would skip something worth doing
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

  function showLog() {
    // same order as the strip on the game screen: oldest at the top, newest at the bottom, opened at the newest
    openSheet(`<h3>Game log</h3><div class="logfull">${logItems(app.view).map(logFullLine).join('')}</div><button class="btn ghost" ${son(closeSheet)}>Close</button>`);
    const p = $('#sheet .sheet-panel'); p.scrollTop = p.scrollHeight;
  }
  // ---------- chat ----------
  // One message per turn, on your own turn. It is a line in the game log, so both players see it there
  // and the other player gets it in their "what they did" recap.
  const isSay = l => l.startsWith(E.SAY);
  // Activity card plays are blue in the log (Dec 15): any "X plays <card>: ..." line, told by its wording so games
  // already going get it too. The Sci-fi deck's names count as well; if the Christmas deck ever gets its own
  // log lines again (parked in data.js), they need matching here.
  const ACT_LINES = new RegExp(`^.+ plays (?:${D.ACTIVITIES.map(a => a.name).concat(Object.keys(PWORDS.m)).join('|')}): `);
  const isActPlay = l => !isSay(l) && ACT_LINES.test(l);
  function logLine(l) { return `<div${isSay(l) ? ' class="say"' : isActPlay(l) ? ' class="actp"' : ''}>${esc(l)}</div>`; }
  // the full log: a line that ended a turn shows the time it was sent, on the right (the date too if not today)
  function logTime(ms) {
    if (!ms) return '';
    const d = new Date(ms), now = new Date();
    const t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return d.toDateString() === now.toDateString() ? t : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + t;
  }
  // a log row: a game line, or a beer line (glog.beer, shown in the log but never part of the game itself)
  function logRow(it) { return it.beer ? `<div class="beer">${esc(it.l)}</div>` : logLine(it.l); }
  function logFullLine(it) {
    const t = logTime(it.at);
    if (!t) return logRow(it);
    return `<div class="${it.beer ? 'beer ' : isSay(it.l) ? 'say ' : isActPlay(it.l) ? 'actp ' : ''}stamped"><span>${esc(it.l)}</span><span class="lt">${t}</span></div>`;
  }
  // ---------- live chat in a game ----------
  // Either player can talk at any time, on either turn. Chat lives beside the game, never inside it, so a
  // message can't clash with a move. A saved game keeps its chat in the database (game_say, section 13 of
  // schema.sql), where it belongs to the two players: it carries on into every later game between them; a live room sends it straight between the two devices. Not in games against the computer.
  // (The old one-line-per-turn chat still shows in the log of games that used it.)
  const CHAT_MAX = 200;
  const gchat = { key: null, list: [], unread: 0, open: false, busy: false, again: false, rx: [], rxLoaded: false, pick: null, seenBy: 0, told: 0 };
  function chatKey() { return app.mode === 'cloud' && cloud.id ? 'c:' + cloud.id : (app.mode === 'host' || app.mode === 'guest') && app.code ? 'r:' + app.code : null; }
  // the last message seen on this device: one mark per opponent for saved games (the chat runs through all of them)
  const chatSeenKey = k => 'pkm-chatseen-' + (k && k[0] === 'c' && cloudOpp() ? 'p:' + ACCT.uid() + ':' + cloudOpp() : k);
  const chatRoomKey = k => 'pkm-chat-' + k;
  function chatTidy(t) { return Array.from(String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, CHAT_MAX).join('').trim(); }
  // the chat for the game on screen: switches over (and loads) when the game changes
  function chatSync() {
    const k = chatKey();
    if (k === gchat.key) return;
    gchat.key = k; gchat.list = []; gchat.unread = 0; gchat.open = false; gchat.loaded = false; gchat.rx = []; gchat.rxLoaded = false; gchat.pick = null; gchat.seenBy = 0; gchat.told = 0; gtype.clear();
    if (!k) return;
    if (k[0] === 'r') { gchat.list = store.get(chatRoomKey(k)) || []; chatCount(); }
    else chatLoad();
  }
  // unread: messages from the other player newer than the last one seen on this device
  function chatCount() {
    const seen = store.get(chatSeenKey(gchat.key)) || 0;
    gchat.unread = gchat.open ? 0 : gchat.list.filter(m => !chatMine(m) && m.n > seen).length;
  }
  function chatMarkSeen() { const last = gchat.list[gchat.list.length - 1]; if (last && gchat.key) store.set(chatSeenKey(gchat.key), last.n); gchat.unread = 0; chatSeenTell(); }
  function chatMine(m) { return m.c ? m.u === ACCT.uid() : m.s === app.seat; }
  // "Seen" (Dec 22, saved games): with the chat on screen, the other player is told how far you have read. Kept in
  // game_chat_seen (section 40 of schema.sql) and sent straight to their screen through the game's channel
  function chatCast(event, payload) { try { if (cloud.ch) cloud.ch.send({ type: 'broadcast', event, payload: payload || {} }); } catch (e) { } }
  function chatSeenTell() {
    if (!gchat.open || document.visibilityState === 'hidden' || !gchat.key || gchat.key[0] !== 'c' || !ACCT.gameSeen) return;
    const last = gchat.list.filter(m => m.c && !chatMine(m)).pop(); if (!last || last.n <= gchat.told) return;
    gchat.told = last.n; chatCast('s', { n: last.n }); ACCT.gameSeen(cloud.id, last.n).catch(() => { });
  }
  function chatSeenIn(n) { if (typeof n === 'number' && n > gchat.seenBy) { gchat.seenBy = n; chatDraw(); } }
  // ask how far they have read, only while my message is the last word and not seen yet
  function chatSeenLoad(k) {
    const last = gchat.list[gchat.list.length - 1];
    if (!last || !last.c || !chatMine(last) || last.n <= gchat.seenBy || !ACCT.gameSeenBy) return;
    ACCT.gameSeenBy(cloudOpp()).then(n => { if (gchat.key === k) chatSeenIn(n); }, () => { });
  }
  // who is typing: a word through the game's channel, never stored
  const gtype = CK.typers(() => chatCast('y'), () => chatDraw());
  // a saved game's chat from the database. quiet: a refresh, so news from the other player gets a toast
  function chatLoad(quiet) {
    const k = gchat.key, id = cloud.id, opp = cloudOpp();
    if (!k || k[0] !== 'c' || !opp) return;
    if (gchat.busy) { gchat.again = true; return; }
    gchat.busy = true;
    ACCT.gameChat(ACCT.uid(), opp).then(rows => {
      gchat.busy = false;
      if (gchat.key !== k) return;
      const before = gchat.list.length ? gchat.list[gchat.list.length - 1].n : 0, first = !gchat.loaded;
      gchat.loaded = true;
      const top = rows.length ? rows[rows.length - 1].id : 0, late = gchat.list.filter(m => m.c && m.n > top && chatMine(m) && Date.now() - m.at < 15000); // sent after this answer was on its way
      gchat.list = rows.map(r => ({ c: 1, n: r.id, u: r.user_id, name: r.name, body: r.body, at: Date.parse(r.created_at), re: r.re || null })).concat(late);
      // first time here since the chat began to carry over: what was said in earlier games is not news
      if (store.get(chatSeenKey(k)) == null) store.set(chatSeenKey(k), Math.max(store.get('pkm-chatseen-' + k) || 0, ...rows.filter(r => r.game !== id).map(r => r.id)));
      const fresh = gchat.list.filter(m => m.n > before && !chatMine(m));
      if (fresh.length) gtype.clear();
      chatArrived(quiet && !first ? fresh : []);
      chatRxLoad(k, quiet); chatSeenLoad(k);
      if (gchat.again) { gchat.again = false; chatLoad(quiet); }
    }, () => { gchat.busy = false; if (gchat.again) { gchat.again = false; chatLoad(quiet); } });
  }
  // the list changed: redraw what shows it, and tell the player about new messages from the other side
  function chatArrived(fresh) {
    if (gchat.open) chatMarkSeen(); else chatCount();
    if (gchat.key && gchat.key[0] === 'r') store.set(chatRoomKey(gchat.key), gchat.list.slice(-100));
    chatDraw();
    const m = fresh[fresh.length - 1];
    if (m && !gchat.open) { toast(gifUrl(m.body) ? `💬 ${m.name} sent a GIF` : `💬 ${m.name}: ${m.body}`); SFX.play('say'); }
    else if (m) SFX.play('say');
  }
  // live rooms: a message from the other device, or the host's whole chat when a guest (re)joins
  function chatFromRoom(m, seat) {
    chatSync();
    const body = chatTidy(m && m.body);
    if (!body || !gchat.key) return;
    const n = Math.max(Date.now(), (gchat.list.length ? gchat.list[gchat.list.length - 1].n : 0) + 1);
    const nm = app.view && app.view.players[seat] ? app.view.players[seat].name : 'Friend';
    const msg = { n, s: seat, name: String(nm).slice(0, 16), body, at: Date.now() };
    gchat.list.push(msg); gchat.list = gchat.list.slice(-100);
    chatArrived(seat === app.seat ? [] : [msg]);
  }
  function chatLogFromHost(list) {
    chatSync();
    if (!Array.isArray(list) || !gchat.key) return;
    const before = gchat.list.length ? gchat.list[gchat.list.length - 1].n : 0;
    gchat.list = list.slice(-100).filter(m => m && typeof m.n === 'number' && (m.s === 0 || m.s === 1)).map(m => ({ n: m.n, s: m.s, name: String(m.name || '').slice(0, 16), body: chatTidy(m.body), at: m.at || m.n }));
    chatArrived(gchat.list.filter(m => m.n > before && !chatMine(m)));
  }
  // Sending (Dec 22): the message shows at once and goes out in the background, one at a time, so the box is free for the
  // next one. (It used to stay in the box until the server answered, and emptying the box then took whatever you had
  // typed since with it.) One queue per chat; one that fails stays in the chat with Try again and Delete.
  const gq = {};
  function chatQ() {
    const k = gchat.key; if (!k) return null;
    return gq[k] || (gq[k] = CK.queue({
      lastId: () => { if (gchat.key !== k) return Infinity; const l = gchat.list[gchat.list.length - 1]; return l ? l.n : gchat.loaded || k[0] === 'r' ? 0 : Infinity; },
      post: it => {
        if (it.gid) return ACCT.gameSay(it.gid, it.text, it.re && it.re.id).then(id => { if (cloud.id === it.gid) chatCast('c'); return id; });
        if (gchat.key !== k || !(app.conn && app.conn.open)) return Promise.reject(new Error('Not connected right now.'));
        app.conn.send({ t: 'chat', body: it.text }); chatFromRoom({ body: it.text }, app.seat);
        return Promise.resolve(null);
      },
      arrived: it => it.gid ? ACCT.gameChat(ACCT.uid(), it.opp).then(rows => rows.some(r => r.user_id === ACCT.uid() && r.id > it.after && r.body === it.text)) : Promise.resolve(false),
      landed: (it, id) => {
        if (gchat.key !== k || !it.gid) return;
        if (id && !gchat.list.some(m => m.n === id)) {
          gchat.list.push({ c: 1, n: id, u: ACCT.uid(), name: ACCT.profile ? ACCT.profile.username : 'You', body: it.text, at: Date.now(), re: it.re && it.re.id });
          gchat.list.sort((a, b) => a.n - b.n); CK.known('g:' + k, id);
        }
        chatLoad();
      },
      changed: toEnd => { if (gchat.key === k) chatDraw(toEnd); }
    }));
  }
  function chatSend(text, re) {
    const body = chatTidy(text), q = chatQ(); if (!body || !q) return;
    gtype.sent();
    q.push(body, re, app.mode === 'cloud' ? { gid: cloud.id, opp: cloudOpp() } : {});
  }
  // the message box of the chat on screen: words kept per chat, typing told to the other player
  function chatWire(i) { CK.wire(i, { key: gchat.key, send: chatSend, input: () => { if (chatRxOn()) gtype.say(i.value); } }); }
  // a message in a few words, for the strip over the box and the quote on an answer
  function chatSnip(body) { return gifUrl(body) ? 'GIF' : String(body || '').length > 90 ? String(body).slice(0, 88) + '…' : String(body || ''); }
  // the message an answer is about, on top of it (tap to go there)
  function chatQuote(id, who, body) { return `<button type="button" class="cquote"${id ? ` data-jump="${id}"` : ''}><b>${esc(who)}</b><span>${esc(body)}</span></button>`; }
  function chatReOf(m) {
    if (!m.re) return '';
    const o = gchat.list.find(x => x.n === m.re); if (!o) return chatQuote(0, 'Earlier', 'A message further back');
    return chatQuote(o.n, chatMine(o) ? 'You' : o.name, chatSnip(o.body));
  }
  function chatReply(id) { const m = gchat.list.find(x => x.n === id); if (!m) return; gchat.pick = null; chatDraw(); CK.replyTo($('#say') || $('#dsay'), { id, who: chatMine(m) ? 'yourself' : m.name, body: chatSnip(m.body) }); }
  function copyText(t) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Copied.'), () => toast("Couldn't copy that.")); }
  // from a quote to the message it is about
  function chatJump(box, id) {
    const el = box && box.querySelector(`[data-k="${id}"]`); if (!el) return toast('That message is no longer here.');
    el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('cflash'); void el.offsetWidth; el.classList.add('cflash');
  }
  // Reply and Copy, under the reactions on a message you hold (phones). Computers have a small Reply arrow beside the reactions
  const actRow = '<span class="cacts"><button type="button" data-reply>' + CK.ICO.reply + 'Reply</button><button type="button" data-copy>Copy</button></span>';
  const actIco = '<button type="button" class="rxb crpl" data-reply title="Reply" aria-label="Reply">' + CK.ICO.reply + '</button>';
  function chatOn(v) { return !!(v && chatKey()); }
  function sayBtn(v) {
    chatSync();
    if (!chatOn(v)) return '';
    const n = gchat.unread;
    return `<button class="saybtn${n ? ' unread' : ''}${gtype.ids().length ? ' typing' : ''}" title="Chat" aria-label="Chat${n ? `, ${n} new` : ''}" ${on(showChat)}>${E.SAY}${n ? `<b class="cdot">${n > 9 ? '9+' : n}</b>` : ''}</button>`;
  }
  function chatTime(ms) { return logTime(ms); }
  // ---------- GIFs in a game's chat (Dec 18), from KLIPY ----------
  // A GIF button beside Send opens a picker (trending, or search) that floats above the chat. Tapping one sends it
  // as an ordinary message, "[gif] <url>", so the database, reactions, rematches and live rooms need nothing new.
  // Only https addresses on klipy.com are ever shown as pictures; anything else stays plain text.
  // Rating capped at PG-13 (game chat has no word filter). Off until a key is set in config.js (klipyKey).
  const GIF_TAG = '[gif] ';
  const GIF_RE = /^\[gif\] (https:\/\/(?:[a-z0-9-]+\.)*klipy\.com\/[A-Za-z0-9\-._~\/%?=&]+)$/; // klipy.com and its subdomains only
  const gifKey = () => ((window.POKERMON_CONFIG || {}).klipyKey || '').trim();
  const gifOn = () => !!gifKey();
  function gifUrl(body) { const m = GIF_RE.exec(String(body || '')); return m ? m[1] : null; }
  function chatBody(m) { const u = gifUrl(m.body); return u ? `<img class="cgif" src="${esc(u)}" alt="GIF" decoding="async">` : esc(m.body); }
  const gif = { open: false, q: '', items: [], busy: false, err: '', seq: 0, timer: null, btn: null };
  function gifCid() { let c = store.get('pkm-gifcid'); if (!c) { c = Math.random().toString(36).slice(2) + Date.now().toString(36); store.set('pkm-gifcid', c); } return c; }
  // the best small picture of one KLIPY item for a size (sm or md), webp first
  function gifPick(it, size) {
    const f = it && (it.file || it.files); if (!f) return null;
    for (const s of size === 'md' ? ['md', 'sm', 'hd', 'xs'] : ['sm', 'xs', 'md']) {
      const v = f[s]; if (!v) continue;
      for (const k of ['webp', 'gif']) { const x = v[k]; if (x && x.url && GIF_RE.test(GIF_TAG + x.url) && (GIF_TAG + x.url).length <= CHAT_MAX) return { url: x.url, w: +x.width || 0, h: +x.height || 0 }; }
    }
    return null;
  }
  function gifFetch() {
    const q = gif.q.trim(), n = ++gif.seq;
    const base = 'https://api.klipy.com/api/v1/' + encodeURIComponent(gifKey()) + '/gifs/' + (q ? 'search' : 'trending');
    const qs = new URLSearchParams({ per_page: '24', rating: 'pg-13', customer_id: gifCid(), locale: 'en_US' }); if (q) qs.set('q', q);
    gif.busy = true; gif.err = ''; gifDraw();
    fetch(base + '?' + qs).then(r => r.ok ? r.json() : Promise.reject(new Error('GIFs are not answering right now.'))).then(j => {
      if (n !== gif.seq) return;
      const list = (j && j.data && (j.data.data || j.data)) || [];
      gif.items = (Array.isArray(list) ? list : []).filter(it => !it.type || it.type === 'gif').map(it => ({ th: gifPick(it, 'sm'), send: gifPick(it, 'sm') || gifPick(it, 'md'), t: String(it.title || 'GIF').slice(0, 60) })).filter(x => x.th && x.send);
      gif.busy = false; gifDraw();
    }, () => { if (n !== gif.seq) return; gif.busy = false; gif.items = []; gif.err = 'GIFs are not answering right now. Try again in a moment.'; gifDraw(); });
  }
  function gifBtn(sheet) { return gifOn() ? `<button class="gifbtn" type="button" title="Send a GIF" aria-label="Send a GIF" aria-expanded="${gif.open}" ${(sheet ? son : on)(gifToggle)}>GIF</button>` : ''; }
  function gifToggle(e) { if (gif.open) gifShut(); else gifOpen(e && e.target && e.target.closest ? e.target.closest('.gifbtn') : null); }
  function gifPanel() { let p = document.getElementById('gifpick'); if (!p) { p = document.createElement('div'); p.id = 'gifpick'; p.className = 'gifpick hidden'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Pick a GIF'); document.body.appendChild(p); } return p; }
  function gifOpen(btn) {
    if (!gifOn() || !chatOn(app.view)) return;
    gif.open = true; gif.btn = btn || null;
    const p = gifPanel();
    p.innerHTML = `<div class="gifhead"><input id="gifq" placeholder="Search GIFs" autocomplete="off" enterkeyhint="search" maxlength="50"><button class="link gifx" aria-label="Close" type="button">✕</button></div>
      <div id="gifgrid" class="gifgrid"></div><div class="gifby">Powered by KLIPY</div>`;
    p.classList.remove('hidden');
    const i = p.querySelector('#gifq'); i.value = gif.q;
    i.oninput = () => { gif.q = i.value; clearTimeout(gif.timer); gif.timer = setTimeout(gifFetch, 350); };
    i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(gif.timer); gifFetch(); } else if (e.key === 'Escape') gifShut(); };
    p.querySelector('.gifx').onclick = gifShut;
    p.querySelector('#gifgrid').onclick = e => { const b = e.target.closest('[data-gi]'); if (b) gifSend(+b.dataset.gi); };
    gifPlace(); gifFetch();
    document.querySelectorAll('.gifbtn').forEach(b => b.setAttribute('aria-expanded', 'true'));
    if (desk()) { try { i.focus({ preventScroll: true }); } catch (e) { } }
  }
  function gifShut() {
    gif.open = false; gif.seq++; clearTimeout(gif.timer);
    const p = document.getElementById('gifpick'); if (p) { p.classList.add('hidden'); p.innerHTML = ''; }
    document.querySelectorAll('.gifbtn').forEach(b => b.setAttribute('aria-expanded', 'false'));
  }
  // float just above the chat's message box (the button may have been redrawn: find the one on screen)
  function gifPlace() {
    const p = document.getElementById('gifpick'); if (!p || !gif.open) return;
    const b = (gif.btn && gif.btn.isConnected ? gif.btn : null) || document.querySelector('#sheet .gifbtn') || document.querySelector('#app .gifbtn');
    const row = b && b.closest('.chatin');
    if (!row) { gifShut(); return; }
    const r = row.getBoundingClientRect(), w = Math.min(340, window.innerWidth - 16);
    p.style.width = w + 'px';
    p.style.left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) + 'px';
    p.style.bottom = Math.max(8, window.innerHeight - r.top + 6) + 'px';
  }
  window.addEventListener('resize', gifPlace);
  // a GIF in the chat finished loading: keep the chat pinned to the bottom if it was there
  document.addEventListener('load', e => { const t = e.target; if (!t || !t.classList || !t.classList.contains('cgif')) return; const box = t.closest('#chatlist'); if (box && !desk()) return CK.gifLoaded(t, box); if (box && box.scrollHeight - box.scrollTop - box.clientHeight < t.offsetHeight + 80) box.scrollTop = box.scrollHeight; }, true);
  document.addEventListener('click', e => {
    if (!gif.open || !e.target.closest) return;
    if (e.target.closest('#gifpick') || e.target.closest('.gifbtn')) return;
    gifShut();
  });
  document.addEventListener('keydown', e => { if (gif.open && e.key === 'Escape') gifShut(); });
  function gifDraw() {
    const g = document.getElementById('gifgrid'); if (!g) return;
    if (gif.err) { g.innerHTML = `<p class="muted gifmsg">${esc(gif.err)}</p>`; return; }
    if (gif.busy && !gif.items.length) { g.innerHTML = '<p class="muted gifmsg">Finding GIFs…</p>'; return; }
    if (!gif.items.length) { g.innerHTML = `<p class="muted gifmsg">No GIFs for “${esc(gif.q.trim())}”.</p>`; return; }
    g.innerHTML = '<div class="gifcols">' + gif.items.map((x, i) => `<button class="gift" type="button" data-gi="${i}" title="${esc(x.t)}" aria-label="${esc(x.t)}"${x.th.w && x.th.h ? ` style="aspect-ratio:${x.th.w}/${x.th.h}"` : ''}><img src="${esc(x.th.url)}" alt="" loading="lazy" decoding="async"></button>`).join('') + '</div>';
  }
  function gifSend(i) {
    const x = gif.items[i]; if (!x) return;
    const box = $('#say') || $('#dsay'), key = box && box._ckey, re = key && CK.draft(key).re;
    gifShut(); chatSend(GIF_TAG + x.send.url, re);
    if (re) { CK.setDraft(key, { re: null }); CK.sync(box); }
  }
  function chatHtml() {
    const q = chatQ(), pend = q ? q.show(it => gchat.list.some(m => chatMine(m) && m.n > it.after && m.body === it.text)) : [];
    const opp = app.view ? app.view.players[1 - app.view.me].name : 'your opponent', typing = gtype.ids().length;
    if (!gchat.list.length && !pend.length && !typing) return `<p class="muted cempty">No messages yet. Say hello to ${esc(opp)}.</p>`;
    // Sent or Seen, only while your message is the last word
    const last = gchat.list[gchat.list.length - 1], stat = !pend.length && last && last.c && chatMine(last) ? (last.n <= gchat.seenBy ? 'Seen' : 'Sent') : '';
    const reP = it => it.re ? chatQuote(it.re.id, it.re.who === 'yourself' ? 'You' : it.re.who, it.re.body) : '';
    if (desk()) return gchat.list.map(m => { const mine = chatMine(m); return `<div class="cl ${mine ? 'mine' : ''}" data-k="${m.n}"${m.c ? ` data-cm="${m.n}"` : ''} title="${esc(chatTime(m.at))}"><b>${esc(mine ? 'You' : m.name)}</b> ${chatReOf(m)}${chatBody(m)}${chatRxHtml(m)}${stat && m === last ? `<span class="cstat">${stat}</span>` : ''}</div>`; }).join('') // computers: one line each, between the two sides
      + pend.map(it => `<div class="cl mine pend" data-k="${it.key}"><b>You</b> ${reP(it)}${chatBody({ body: it.text })}${CK.pendHtml(it)}</div>`).join('')
      + (typing ? `<div class="cl ctyp">${esc(opp)} is typing${CK.dots}</div>` : '');
    // phones: bubbles in groups (one sender, within 5 minutes), the time in the middle after a pause of 20
    const rows = gchat.list.map(m => ({ m, mine: chatMine(m), at: m.at })).concat(pend.map(it => ({ it, mine: true, at: it.at })));
    const joins = (a, b) => !!(a && b && a.mine === b.mine && Math.abs(b.at - a.at) < 5 * 6e4);
    return rows.map((r, i) => {
      const m = r.m, it = r.it, prev = rows[i - 1], body = it ? it.text : m.body, cont = joins(prev, r);
      return `${!prev || r.at - prev.at > 20 * 6e4 ? `<div class="ctime">${esc(chatTime(r.at))}</div>` : ''}<div class="cmsg ${r.mine ? 'mine' : 'theirs'}${cont ? ' cont' : ''}${joins(r, rows[i + 1]) ? '' : ' tail'}${it ? ' pend' : ''}" data-k="${it ? it.key : m.n}"${m && m.c ? ` data-cm="${m.n}"` : ''}>
        <div class="cb${gifUrl(body) ? ' cbgif' : ''}">${it ? reP(it) : chatReOf(m)}${chatBody({ body })}</div>${it ? CK.pendHtml(it) : chatRxHtml(m)}${stat && m === last ? `<span class="cstat">${stat}</span>` : ''}</div>`;
    }).join('') + (typing ? `<div class="cmsg theirs tail ctyp" aria-label="${esc(opp)} is typing"><div class="cb">${CK.dots}</div></div>` : '');
  }
  // Reactions in a game's chat (Dec 11): the Tavern's six (RX) on any message of a saved game, yours or theirs.
  // Phones: tap a bubble to open the six under it. Computers: they show at the end of the line under the pointer.
  // Chips show what is on a message (yours lit up); tapping one adds yours or takes it back. Kept in
  // game_chat_reacts (section 25 of schema.sql); the other player hears through the same ping as a message.
  // Not in live rooms, whose messages never reach the database.
  function chatRxOn() { return !!(gchat.key && gchat.key[0] === 'c' && ACCT.gameReact); }
  function chatRxHtml(m) {
    if (!m.c || !chatRxOn()) return '';
    const me = ACCT.uid(), on = gchat.rx.filter(x => x.line_id === m.n);
    const other = app.view ? app.view.players[1 - app.view.me].name : 'Your opponent';
    const chips = rxAll().map(([k, ic, lb]) => {
      const who = on.filter(x => x.kind === k); if (!who.length) return '';
      const names = who.map(x => x.user_id === me ? 'You' : other).join(', ');
      return `<button class="trx${who.some(x => x.user_id === me) ? ' on' : ''}" data-rx="${k}" title="${esc(lb + ': ' + names)}">${ic}${who.length > 1 ? `<b>${who.length}</b>` : ''}</button>`;
    }).join('');
    const bar = `<span class="rxbar" role="group" aria-label="React">${rxs().map(([k, ic, lb], i) => `<button class="rxb${i > 5 ? ' rxx' : ''}${on.some(x => x.kind === k && x.user_id === me) ? ' on' : ''}" data-rx="${k}" title="${lb}" aria-label="${lb}">${ic}</button>`).join('')}${rxPlus}${actIco}</span>`;
    return `${chips ? `<span class="treacts">${chips}</span>` : ''}${bar}${actRow}`;
  }
  // the reactions on the messages in the list. tell: a refresh, so a new one from the other player on something you said gets a toast
  function chatRxLoad(k, tell) {
    if (!chatRxOn() || !ACCT.gameReacts) return;
    const ids = gchat.list.filter(m => m.c).map(m => m.n);
    if (!ids.length) { gchat.rx = []; gchat.rxLoaded = true; return; }
    ACCT.gameReacts(ids).then(rows => {
      if (gchat.key !== k) return;
      const me = ACCT.uid(), old = gchat.rx, had = gchat.rxLoaded;
      gchat.rx = rows; gchat.rxLoaded = true;
      chatDraw();
      if (!tell || !had || gchat.open) return;
      const fresh = rows.filter(x => x.user_id !== me && !old.some(o => rxSame(o, x))).map(x => ({ x, m: gchat.list.find(m => m.n === x.line_id) })).filter(f => f.m && chatMine(f.m)).pop();
      if (!fresh) return;
      const r = rxAll().find(a => a[0] === fresh.x.kind), wb = gifUrl(fresh.m.body) ? 'your GIF' : null, body = wb || (fresh.m.body.length > 40 ? fresh.m.body.slice(0, 38) + '…' : fresh.m.body);
      toast(`${r ? r[1] : '💬'} ${fresh.m && app.view ? app.view.players[1 - app.view.me].name : 'Your opponent'} reacted to ${wb ? body : `“${body}”`}`);
    }, () => { }); // the table isn't there yet, or the network blinked: the chat still works
  }
  function chatRxSet(row, on) { gchat.rx = gchat.rx.filter(x => !rxSame(x, row)); if (on) gchat.rx.push(row); }
  // your tap: shows at once, then the database settles it (a like takes back your dislike, and the other way)
  function chatRxTap(id, kind) {
    const me = ACCT.uid(), k = gchat.key, gid = cloud.id; if (!me || !chatRxOn()) return;
    const row = { line_id: id, user_id: me, kind }, was = gchat.rx.some(x => rxSame(x, row));
    chatRxSet(row, !was);
    if (!was && (kind === 'like' || kind === 'dislike')) chatRxSet({ line_id: id, user_id: me, kind: kind === 'like' ? 'dislike' : 'like' }, false);
    gchat.pick = null; chatDraw();
    ACCT.gameReact(id, kind).then(on => {
      if (gchat.key !== k) return;
      if (on === was) { chatRxSet(row, on); chatDraw(); }
      try { if (cloud.ch && cloud.id === gid) cloud.ch.send({ type: 'broadcast', event: 'c', payload: {} }); } catch (e) { }
    }, e => { toast(e.message); if (gchat.key === k) chatRxLoad(k); });
  }
  // Try again and Delete on a message that didn't go out
  function pendClick(e, q) {
    const a = e.target.closest('[data-retry]'), b = e.target.closest('[data-toss]'); if (!q || !(a || b)) return false;
    if (a) q.retry(a.dataset.retry); else q.drop(b.dataset.toss);
    return true;
  }
  function chatPick(id) { gchat.pick = id; CK.menu($('#chatlist'), '[data-cm="?"]', id); }
  // phones: hold a bubble for the reactions, Reply and Copy; swipe it to the right to answer it
  CK.gestures({ sel: '#chatlist .cmsg[data-cm]', can: () => chatRxOn(), hold: el => { if (chatRxOn()) chatPick(+el.dataset.cm); }, swipe: el => chatReply(+el.dataset.cm) });
  // a click in a game's chat: a reaction, or (phones) the bubble itself, which opens the six under it
  function chatClick(e) {
    const msg = e.target.closest('[data-cm]'), id = msg ? +msg.dataset.cm : null;
    if (e.target.closest('[data-rxmore]')) { const me = ACCT.uid(); if (id != null) rxMore(gchat.rx.filter(x => x.line_id === id && x.user_id === me).map(x => x.kind), k => chatRxTap(id, k)); return; }
    const rb = e.target.closest('[data-rx]'); if (rb) { if (id != null) chatRxTap(id, rb.dataset.rx); return; }
    if (pendClick(e, chatQ())) return;
    const jp = e.target.closest('[data-jump]'); if (jp) return void chatJump($('#chatlist'), jp.dataset.jump);
    if (e.target.closest('[data-reply]')) { if (id != null) chatReply(id); return; }
    if (e.target.closest('[data-copy]')) { const m = gchat.list.find(x => x.n === id); if (m) copyText(gifUrl(m.body) || m.body); gchat.pick = null; chatDraw(); return; }
    if (!chatRxOn()) return;
    if (msg && !desk() && e.target.closest('.cb')) chatPick(gchat.pick === id ? null : id);
    else if (gchat.pick != null) chatPick(null);
  }
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#chatlist')) chatClick(e); });
  // redraw the open chat panel and the button's unread number, without touching what is being typed
  function chatDraw(toEnd) {
    const box = $('#chatlist');
    if (gchat.open && box) { const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 60, stay = gchat.pick != null; CK.patch(box, chatHtml()); if (!desk()) CK.gifs(box); chatNew(box); if (toEnd === true || (atEnd && !stay)) box.scrollTop = box.scrollHeight; CK.menu(box, '[data-cm="?"]', gchat.pick); }
    const b = document.querySelector('#app .saybtn');
    if (b) {
      const n = gchat.unread; b.classList.toggle('unread', !!n); b.classList.toggle('typing', !!gtype.ids().length);
      let d = b.querySelector('.cdot'); if (n) { if (!d) { d = document.createElement('b'); d.className = 'cdot'; b.appendChild(d); } d.textContent = n > 9 ? '9+' : n; } else if (d) d.remove();
    }
  }
  function chatNew(box) { if (gchat.loaded || (gchat.key && gchat.key[0] === 'r')) CK.arrivals('g:' + gchat.key, box, '[data-k]', 'data-k'); }
  function showChat() {
    const v = app.view; if (!chatOn(v)) return;
    if (desk() && $('#dsay')) { $('#dsay').focus(); return; }
    chatSync(); gchat.open = true; chatMarkSeen();
    const tok = () => sheetTok;
    const shut = () => { gchat.open = false; gifShut(); chatMarkSeen(); chatDraw(); };
    const bye = () => { shut(); closeSheet(); };
    openSheet(`<div class="cpanel"><div class="cphead"><h3>${esc(v.players[1 - v.me].name)}</h3><button class="cpx" aria-label="Close the chat" ${son(bye)}>✕</button></div>
      <div id="chatlist" class="chatlist" aria-label="Messages">${chatHtml()}</div>
      <div class="chatin">${CK.box({ id: 'say', ph: 'Message', aria: 'Message ' + v.players[1 - v.me].name, max: CHAT_MAX, tools: gifBtn(true), send: son(() => CK.send($('#say'))) })}</div></div>`, shut);
    const t0 = tok();
    CK.fit();
    const box = $('#chatlist'); CK.gifs(box); box.scrollTop = box.scrollHeight;
    CK.pin(box);
    const i = $('#say'); chatWire(i);
    // the sheet was replaced by something else (a choice popping up, a menu): the chat is no longer open
    const watch = setInterval(() => { if (tok() !== t0 || !sheetOpen()) { clearInterval(watch); if (gchat.open && tok() !== t0) shut(); } }, 500);
    if (app.mode === 'cloud') chatLoad();
    try { i.focus(); } catch (e) { }
  }
  // ---------- desktop game: the log and the chat between the two sides, a small Tavern on the right (Dec 9) ----------
  function kbd(k) { return desk() ? `<kbd class="kk" aria-hidden="true">${k}</kbd>` : ''; }
  // between the two sides: the draw pile (as tall as the boxes), the last 6 lines of the log (click for all of it), and the chat
  // (the last 5 or so, scroll for more) with the tomato just above its Send button
  function deskMid(v, pile) {
    chatSync(); // the chat button (phones) used to do this: switch to, and load, this game's chat
    const chat = chatOn(v), opp = v.players[1 - v.me].name;
    if (chat) { gchat.open = true; chatMarkSeen(); }
    return `<div class="mid dmid">${pile}
      <div class="dbox dlogbox"><div class="dhead">Game log<button class="link dfull" title="The whole game log" ${on(showLog)}>Full log ⤢</button></div>
        <div id="dlog" class="dlog" title="Click for the whole game log" ${on(showLog)}>${logItems(v).slice(-6).map(logRow).join('')}</div></div>
      ${chat ? `<div class="dbox dchat">
        <div class="dchrow"><div id="chatlist" class="chatlist" aria-label="Chat with ${esc(opp)}">${chatHtml()}</div>${(t => t ? `<div class="dtom">${t}</div>` : '')(tomBtn(v))}</div>
        <div class="chatin">${CK.box({ id: 'dsay', ph: 'Say something to ' + opp, aria: 'Message ' + opp, max: CHAT_MAX, tools: gifBtn(), send: on(() => CK.send($('#dsay'))) })}</div></div>`
      : coachOn(v) ? `<div class="dbox dchat dnochat dcoach"><button class="btn coachbig" id="coachbtn" ${on(coachPush)}>💡 Show me what to do</button><p class="muted">It points at your next move. Push it again and it makes the move for you.</p></div>`
      : `<div class="dbox dchat dnochat"><p class="muted">${app.mode === 'cpu' || app.mode === 'local' ? 'No chat in practice games.' : 'No chat in this game.'}</p></div>`}
    </div>`;
  }
  // the right column: a small Tavern (who's here, the chat, a message box); Open brings up the whole Tavern over the game
  function miniTavOn() { return desk() && !!app.mode && !!ACCT.enabled && signedIn(); }
  // the game menu button at the top right (draughts, rules, settings, forfeit, switch game): three lines again (Dec 9).
  // On a computer Order a Draught in the Tavern beside the board opens the same menu.
  function barBtn() { return `<button class="link menu barbtn" aria-label="${pour('Menu: draughts, rules, settings')}" title="${pour('Menu: draughts, rules, settings')}" ${on(showMenu)}>☰${otherTurns() ? `<i class="dot">${otherTurns()}</i>` : ''}</button>`; }
  // desktop: the Tavern beside the board keeps one width. Folded, it is the title and three buttons (Order a Draught,
  // the fiddle, Pull up a stool); pulling up a stool drops the chat down below them, "Get up" folds it again (Dec 9)
  function stoolOn() { return store.get('pkm-stool') === 1; }
  function setStool(on1) { store.set('pkm-stool', on1 ? 1 : 0); render(); }
  const KEYS = '<p class="muted dkeys">Keys: <b>A</b> attack · <b>R</b> retreat · <b>D</b> draw · <b>E</b> end turn</p>';
  const STOOL = '<svg class="stic" viewBox="0 0 32 32" width="24" height="24" aria-hidden="true"><ellipse cx="16" cy="8" rx="11" ry="3.6" fill="#c98a4b"/><path d="M5 8v2.2c0 2 4.9 3.6 11 3.6s11-1.6 11-3.6V8c0 2-4.9 3.6-11 3.6S5 10 5 8z" fill="#8a5a2b"/><path d="M8.5 12.6 6 29h2.6l2.6-15.6zM23.5 12.6 26 29h-2.6l-2.6-15.6zM14.6 13.8l-.4 15.2h3.6l-.4-15.2z" fill="#7a4d24"/><path d="M8 21.5h16" stroke="#7a4d24" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="13" cy="7.2" rx="5" ry="1.3" fill="#e2b07a" opacity=".7"/></svg>';
  function deskMusic() { if (!window.Music) return; const m = Music.toggle(); toast(bandSays(m)); render(); }
  function deskSide(v) {
    const open = stoolOn(), live = miniTavOn() && !tav.sheet, m = window.Music && Music.isOn();
    const n = miniTavOn() ? hereCount() : 0, turns = otherTurns();
    const btns = `<div class="dtbtns"><div class="dtrow">
      <button class="dtb dtbeer" title="${pour('Draughts, rules, settings and your other games')}" ${on(showMenu)}>${barIco()}<span>${pour('Order a Draught')}</span>${turns ? `<i class="dot" title="Your move in ${turns} other game${turns > 1 ? 's' : ''}">${turns}</i>` : ''}</button>${window.Music ? `<button class="tavmus dtfid${m ? ' on' : ''}" aria-pressed="${!!m}" aria-label="${m ? 'Stop the music' : 'Play some music'}" ${on(deskMusic)}>${bandIco()}</button>` : ''}</div>
      <button class="dtb dtstool${open ? ' on' : ''}" aria-expanded="${open}" ${on(() => setStool(!open))}>${STOOL}<span>${open ? 'Get up' : 'Pull up a stool'}</span></button></div>`;
    let body = '';
    if (open) {
      if (!miniTavOn()) body = `<p class="muted">${ACCT.enabled ? barTxt('Sign in to see the Tavern here while you play.') : barTxt('The Tavern needs an account.')}</p>`;
      else if (tav.sheet) body = `<p class="muted">${barTxt('The Tavern is open over the game.')}</p>`;
      else {
        const banned = tav.me && tav.me.banned;
        body = `<div class="dtavsub"><span class="tavcount">${hereText(n)}</span><button class="link dfull" title="${barTxt(pour('The whole Tavern: duels, draughts and more'))}" ${on(openTavernSheet)}>Open ⤢</button></div>
      <div class="tavwrap"><div id="tavlist" class="tavlist"></div><button id="tavnew" class="tavnew hidden">New messages ↓</button></div>
      ${banned ? `<p class="muted tban">${barTxt('You can read the Tavern, but you can no longer post here.')}</p>`
        : `<div class="tavdock"><div id="tavat" class="tavat hidden" role="listbox" aria-label="Mention a player"></div>${CK.box({ id: 'tavin', ph: barTxt('Say something in the Tavern'), sendId: 'tavsend', send: on(tavernSend) })}</div>`}`;
      }
    }
    return `<aside class="dside dtav tavern${open ? ' dopen' : ' dshut'}"><div class="dtitle">${barTxt('The Tavern')}${!open && live && n ? `<small>${n} here</small>` : ''}</div>${btns}${body}${KEYS}</aside>`;
  }
  // after each redraw: fill the small Tavern, keep its scroll and what is being typed, and keep its feed coming in
  // (the feed only listens: being in a game doesn't count you in the Tavern's "here")
  function miniTavWire(k) {
    const box = document.querySelector('#app #tavlist'); if (!box || tav.sheet) return; // only the small one beside the board, never the whole Tavern over it
    if (!tav.feed) { tavernStart(true); beerLoad(); }
    box.innerHTML = tavListHtml();
    box.scrollTop = k.tavEnd ? box.scrollHeight : k.tavTop;
    box.onclick = tavClick;
    box.onscroll = () => { if (box.scrollHeight - box.scrollTop - box.clientHeight < 80) { const n = document.querySelector('#app #tavnew'); if (n) n.classList.add('hidden'); } };
    const nw = document.querySelector('#app #tavnew'); if (nw) nw.onclick = () => { box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' }); nw.classList.add('hidden'); };
    const i = document.querySelector('#app #tavin');
    if (i) {
      CK.wire(i, { key: 'tav', send: tavernPost, input: tavTyping });
      if (k.tavFocus) { try { i.focus({ preventScroll: true }); i.setSelectionRange(k.tavS0, k.tavS1); } catch (e) { } }
    }
  }
  // your hand fans out a little, the cards overlapping, as if held
  function handFan() {
    document.querySelectorAll('#app .tray .hand .cards:not(.grid)').forEach(row => {
      const sl = [...row.children].filter(el => el.classList.contains('slot')), n = sl.length, mid = (n - 1) / 2;
      sl.forEach((el, i) => { const d = n > 1 ? (i - mid) / Math.max(mid, 1) : 0; el.style.setProperty('--fr', (d * Math.min(2.2 * mid, 8)).toFixed(2) + 'deg'); el.style.setProperty('--fy', (d * d * Math.min(1.4 * mid, 6)).toFixed(1) + 'px'); el.style.zIndex = i + 1; });
    });
  }
  // a redraw replaces the panel: keep what is being typed, the cursor, and where each list was scrolled
  function deskKeep() {
    if (!desk() && gchat.open && !document.querySelector('#sheet #chatlist')) gchat.open = false; // switched back to the phone layout
    const i = $('#dsay'), l = $('#dlog'), c = document.querySelector('#app #chatlist'), t = document.querySelector('#app #tavlist'), ti = document.querySelector('#app #tavin');
    const end = el => !el || el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    return { key: i ? i._ckey : null, focus: !!i && document.activeElement === i, s0: i ? i.selectionStart : 0, s1: i ? i.selectionEnd : 0,
      logEnd: end(l), logTop: l ? l.scrollTop : 0, chatEnd: end(c), chatTop: c ? c.scrollTop : 0,
      tavEnd: end(t), tavTop: t ? t.scrollTop : 0, tavS0: ti ? ti.selectionStart : 0, tavS1: ti ? ti.selectionEnd : 0, tavFocus: !!ti && document.activeElement === ti };
  }
  function deskRestore(k) {
    const l = $('#dlog'), c = document.querySelector('#app #chatlist'), i = $('#dsay');
    if (l) l.scrollTop = k.logEnd ? l.scrollHeight : k.logTop;
    if (c) { c.scrollTop = k.chatEnd ? c.scrollHeight : k.chatTop; chatNew(c); }
    if (i) {
      chatWire(i);
      if (k.focus && k.key === i._ckey) { try { i.focus({ preventScroll: true }); i.setSelectionRange(k.s0, k.s1); } catch (e) { } }
    }
  }
  // keyboard shortcuts in a game on a computer: A attack, R retreat, D draw, E end turn (the same as clicking the button)
  document.addEventListener('keydown', e => {
    if (!desk() || !app.mode || !app.view || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const tg = e.target || {};
    if (/INPUT|TEXTAREA|SELECT/.test(tg.tagName || '') || tg.isContentEditable || sheetOpen() || !$('#overlay').classList.contains('hidden')) return;
    const b = document.querySelector(`#app .tray button[data-key="${String(e.key).toLowerCase()}"]`);
    if (b && !b.disabled) { e.preventDefault(); b.click(); }
  });

  // ---------- tomatoes ----------
  // Tap the tomato under the chat balloon to pelt the other player's Arena Player. Looks only: it never
  // touches the game. Both screens see it (a live room sends it over the connection, a saved game over its
  // channel), and in a saved game the other player also gets a notification, at most once an hour per
  // thrower (supabase/functions/tomato-push). Against the computer it just splats.
  // Splats live in a layer on top of the page, outside #app, and follow their card every frame, so a
  // board redraw or a scroll mid-splat doesn't knock them off.
  const tom = { last: 0, inLast: 0, live: [], raf: 0, said: 0 };
  const TOM_GAP = 700; // ms between your own throws
  // In a Space Bar game the tomatoes are homing missiles: same button, same rules, a different thing to throw.
  const MISSILE = '🍅🛸', armed = v => !!(v && v.space);
  function tomOn(v) { return !!(v && v.phase === 'play' && v.players[1 - v.me].arena != null); }
  function tomBtn(v) { return tomOn(v) ? `<button class="tombtn" title="${armed(v) ? 'Fire a homing missile' : 'Throw a tomato'}" aria-label="${armed(v) ? 'Fire a homing missile' : 'Throw a tomato'} at ${esc(v.players[1 - v.me].name)}'s Arena Player" ${on(e => throwTomato(e && e.target && e.target.closest('button')))}>${armed(v) ? MISSILE : '🍅'}</button>` : ''; }
  function midBtns(v) { const a = sayBtn(v), b = tomBtn(v), c = coachBtn(v); return a || b || c ? `<div class="midbtns">${c}${a}${b}</div>` : ''; }
  const tomCard = side => document.querySelector(`#app .side.${side} .pc.big`);
  function tomLayer() {
    let l = document.getElementById('tomlayer');
    if (!l) { l = document.createElement('div'); l.id = 'tomlayer'; l.setAttribute('aria-hidden', 'true'); document.body.appendChild(l); }
    return l;
  }
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  function throwTomato(btn) {
    const v = app.view; if (!tomOn(v)) return;
    const now = Date.now(); if (now - tom.last < TOM_GAP) return;
    tom.last = now;
    if (btn) { btn.classList.remove('wind'); void btn.offsetWidth; btn.classList.add('wind'); }
    const r = btn && btn.getBoundingClientRect();
    tomFly('opp', r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null);
    // tell the other side
    if (app.mode === 'cloud' && cloud.id) {
      const id = cloud.id, nm = v.players[v.me].name;
      try { if (cloud.ch) cloud.ch.send({ type: 'broadcast', event: 't', payload: { n: String(nm).slice(0, 16) } }); } catch (e) { }
      if (ACCT.tomatoPush && now - tom.said > 5000) ACCT.tomatoPush(id).then(res => { if (res && res.sent && cloud.id === id) { tom.said = Date.now(); toast(armed(v) ? `${MISSILE} Direct hit! Word of it reached ${v.players[1 - v.me].name}.` : `🍅 Splat! Word of it reached ${v.players[1 - v.me].name}.`); } });
    } else if ((app.mode === 'host' || app.mode === 'guest') && app.conn && app.conn.open) {
      try { app.conn.send({ t: 'tomato' }); } catch (e) { }
    }
  }
  // the other player threw one at me
  function tomatoIn(name) {
    const v = app.view; if (!v || v.phase !== 'play' || v.players[v.me].arena == null) return;
    const now = Date.now(); if (now - tom.inLast < 350) return; // a flood of them: let some drop
    tom.inLast = now;
    const nm = String(name || (v.players[1 - v.me] || {}).name || 'Thy foe').slice(0, 16);
    if (!sheetOpen()) toast(armed(v) ? `${MISSILE} Incoming! ${nm} fired a homing missile at you!` : `🍅 ${nm} hurled a tomato at thee!`);
    // it comes from the other player's side of the table: the top of the screen
    const c = tomCard('mine'), r = c && c.getBoundingClientRect();
    const x = r ? r.left + r.width * (0.3 + Math.random() * 0.4) : innerWidth / 2;
    tomFly('mine', { x: x + (Math.random() - 0.5) * 160, y: -40 });
  }
  // one tomato: arcs from `from` (screen point) to a spot on the side's Arena card, then splats there
  function tomFly(side, from) {
    const card = tomCard(side); if (!card) return;
    if (tom.live.length > 8) { const old = tom.live.shift(); old.el.remove(); } // keep it light
    const spot = { fx: 0.28 + Math.random() * 0.44, fy: 0.16 + Math.random() * 0.3, rot: Math.random() * 360, size: 0.5 + Math.random() * 0.14 };
    if (armed(app.view)) return mslFly(side, from, spot);
    SFX.play('toss');
    if (calm() || !from) { tomSplat(side, spot); return; }
    const t = document.createElement('img');
    t.src = 'emoji/1f345.webp'; t.alt = ''; t.className = 'tomfly';
    tomLayer().appendChild(t);
    const dur = side === 'opp' ? 520 : 600, t0 = performance.now(), spin = (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 300);
    const step = now => {
      const k = Math.min(1, (now - t0) / dur);
      const c = tomCard(side);
      if (!c) { t.remove(); return; }
      const r = c.getBoundingClientRect(), tx = r.left + r.width * spot.fx, ty = r.top + r.height * spot.fy;
      const arc = Math.min(160, Math.hypot(tx - from.x, ty - from.y) * 0.45);
      const x = from.x + (tx - from.x) * k, y = from.y + (ty - from.y) * k - arc * 4 * k * (1 - k);
      const s = side === 'opp' ? 1.15 - 0.35 * k : 0.85 + 0.5 * k; // shrinks flying away from you, grows flying at you
      t.style.transform = `translate(${x - 18}px, ${y - 18}px) rotate(${spin * k}deg) scale(${s})`;
      if (k < 1) requestAnimationFrame(step); else { t.remove(); tomSplat(side, spot); }
    };
    requestAnimationFrame(step);
  }
  // one missile: pops up out of the button, swerves wide, locks on, then runs its target down, trailing smoke. The
  // target is looked up every frame, so it follows the card through a scroll or a redraw.
  function mslFly(side, from, spot) {
    spot.size = 0.62 + Math.random() * 0.12;
    if (calm() || !from) { mslBoom(side, spot); return; }
    SFX.play('missile');
    const put = (cls, html) => { const d = document.createElement(cls === 'mslfly' ? 'img' : 'div'); d.className = cls; if (html) d.innerHTML = html; tomLayer().appendChild(d); return d; };
    const lock = put('msllock', '<i></i><i></i><i></i><i></i>'), m = put('mslfly'); m.src = 'emoji/sa-missile.webp'; m.alt = '';
    const dur = side === 'opp' ? 1080 : 1180, t0 = performance.now(), sw = from.x > innerWidth * 0.66 ? -1 : from.x < innerWidth * 0.34 ? 1 : Math.random() < 0.5 ? -1 : 1, up = side === 'opp' ? -1 : 1;
    const wide = Math.min(innerWidth * 0.42, 230) * (0.8 + Math.random() * 0.4);
    let smoke = 0;
    const done = hit => { m.remove(); lock.remove(); if (hit) mslBoom(side, spot); };
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), c = tomCard(side);
      if (!c || !armed(app.view)) return done(false);
      const r = c.getBoundingClientRect(), tx = r.left + r.width * spot.fx, ty = r.top + r.height * spot.fy, dy = ty - from.y;
      const c1 = { x: from.x + sw * wide, y: from.y + up * Math.max(70, Math.abs(dy) * 0.3) }, c2 = { x: tx - sw * wide * 0.95, y: ty - dy * 0.22 };
      const at = q => { const e = 0.35 * q + 0.65 * q * q, a = 1 - e, wob = Math.sin(q * 15) * 9 * (1 - q) * Math.min(1, q * 5); // slow off the rail, fast at the end
        return { x: Math.max(16, Math.min(innerWidth - 16, a * a * a * from.x + 3 * a * a * e * c1.x + 3 * a * e * e * c2.x + e * e * e * tx + wob)), y: a * a * a * from.y + 3 * a * a * e * c1.y + 3 * a * e * e * c2.y + e * e * e * ty }; };
      const p = at(k), n = at(Math.min(1, k + 0.012)), b = at(Math.max(0, k - 0.012)), ang = Math.atan2(n.y - b.y, n.x - b.x);
      const s = side === 'opp' ? 1.2 - 0.25 * k : 0.85 + 0.45 * k;
      m.style.transform = `translate(${p.x - 20}px, ${p.y - 20}px) rotate(${ang * 180 / Math.PI + 45}deg) scale(${s})`; // the picture points up and to the right
      const lk = Math.min(1, k / 0.55), ls = 2.1 - 1.1 * lk;
      lock.style.transform = `translate(${tx - 26}px, ${ty - 26}px) scale(${ls}) rotate(${(1 - lk) * 90}deg)`; lock.style.opacity = Math.min(1, k * 4); lock.classList.toggle('on', lk === 1);
      if (now - smoke > 26) { // a puff of smoke from the tail
        smoke = now; const f = put('mslpuff'), z = 7 + Math.random() * 7;
        Object.assign(f.style, { left: p.x - Math.cos(ang) * 19 * s - z / 2 + 'px', top: p.y - Math.sin(ang) * 19 * s - z / 2 + 'px', width: z + 'px', height: z + 'px' });
        setTimeout(() => f.remove(), 720);
      }
      if (k < 1) requestAnimationFrame(step); else done(true);
    };
    requestAnimationFrame(step);
  }
  // the hit: a flash and a fireball over the card, sparks, a harder shake, and a scorch mark that smokes and fades
  const SCORCH_SVG = (id, rot) => `<svg viewBox="-60 -60 120 120" class="splatsvg"><defs><radialGradient id="sg${id}"><stop offset="0" stop-color="#08050c" stop-opacity=".95"/><stop offset=".45" stop-color="#1c1318" stop-opacity=".88"/><stop offset=".75" stop-color="#4a3428" stop-opacity=".5"/><stop offset="1" stop-color="#6a4a30" stop-opacity="0"/></radialGradient><filter id="sb${id}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.6"/></filter></defs>
    <g transform="rotate(${rot.toFixed(0)})"><g filter="url(#sb${id})" fill="url(#sg${id})"><ellipse rx="50" ry="44"/><ellipse cx="14" cy="-12" rx="38" ry="30"/><ellipse cx="-14" cy="13" rx="36" ry="32"/></g><g fill="#0b0710" opacity=".75"><path d="M0 -30 C16 -33 30 -20 31 -3 C33 14 20 29 3 30 C-14 32 -30 20 -30 2 C-31 -16 -17 -28 0 -30Z" filter="url(#sb${id})"/><circle cx="46" cy="-26" r="2.6"/><circle cx="-47" cy="-20" r="2"/><circle cx="-37" cy="38" r="2.8"/><circle cx="41" cy="33" r="1.8"/></g>
    <g class="embers" stroke="#ff8a30" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M-21 -11 L-9 -5 L-13 7 L-4 13"/><path d="M5 -21 L11 -8 L24 -5"/><path d="M5 9 L14 14 L12 24"/></g></g></svg>`;
  function mslBoom(side, spot) {
    const card = tomCard(side); if (!card) return;
    SFX.play('boom');
    card.classList.remove('tomhit', 'mslhit'); void card.offsetWidth; card.classList.add('mslhit');
    const r = card.getBoundingClientRect(), b = document.createElement('div'); b.className = 'mslboom';
    Object.assign(b.style, { left: r.left + r.width * spot.fx + 'px', top: r.top + r.height * spot.fy + 'px' });
    b.innerHTML = '<u></u><b></b><s></s>' + Array.from({ length: 11 }, () => { const a = Math.random() * Math.PI * 2, d = 38 + Math.random() * 48; return `<i style="--dx:${(Math.cos(a) * d).toFixed(0)}px;--dy:${(Math.sin(a) * d).toFixed(0)}px;--ds:${(0.5 + Math.random()).toFixed(2)}"></i>`; }).join('');
    tomLayer().appendChild(b); setTimeout(() => b.remove(), 900);
    const box = document.createElement('div'); box.className = 'tombox';
    const sp = document.createElement('div'); sp.className = 'splat scorch'; sp.innerHTML = SCORCH_SVG(++splatN, spot.rot); box.appendChild(sp);
    tomLayer().appendChild(box);
    tom.live.push({ el: box, sp, side, spot, burn: true, t0: performance.now() });
    if (!tom.raf) tom.raf = requestAnimationFrame(tomTick);
  }
  // the splat: a pop, a little shake of the card, droplets, then a slow slide down the card and away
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
  // timeline of a splat, in ms: pop 0-180, cling 180-900, slide 900-3600 (fading out over the last 900)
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

  // ---------- the Tavern: one chat room for every signed-in player ----------
  // The last 100 lines, live: what players say, and beer orders (section 17 of schema.sql). Since Dec 8 nothing
  // else is posted (ranked wins, badges and gauntlets used to be); old lines of those kinds stay hidden. The count of who is here is live too:
  // everyone signed in listens (the home screen shows it), and only players on the Tavern page are counted.
  // Mute is per device. Admins (chat_admins in the database) can take a line down or ban a player.
  const tav = { list: null, busy: false, feed: null, room: null, roomFor: null, here: [], me: null, crest: {}, crestAsk: new Set(), sending: false, err: '', rx: [], pick: null };
  // The Tavern Regulars (section 19 of schema.sql): ten house players who left the Tavern on Dec 29. The tavern-keeper function only plays
  // out the games they were in. The list is still fetched so those games stay friendlies and the Regulars stay out of searches and lists.
  const regs = { list: [], at: 0, busy: false, uid: null };
  function regLoad(force) {
    if (!signedIn() || !ACCT.regulars || regs.busy || (!force && regs.uid === ACCT.uid() && Date.now() - regs.at < 55000)) return;
    regs.busy = true; const uid = ACCT.uid();
    ACCT.regulars().then(l => { regs.busy = false; if (ACCT.uid() !== uid) return; const was = JSON.stringify(regs.list); regs.list = Array.isArray(l) ? l : []; regs.at = Date.now(); regs.uid = uid;
      if (was !== JSON.stringify(regs.list)) { tavernCount(); tavernDraw(); if (app.mode && !sheetOpen()) render(); } }, () => { regs.busy = false; regs.at = Date.now(); });
  }
  setInterval(() => { if (document.visibilityState !== 'hidden') regLoad(); }, 60000);
  // ---------- friends and foes (section 20 of schema.sql) ----------
  // A request, accepted by the other player, connects you. Each of you labels the other friend or foe: only a label
  // (both work the same) that only you can see. The Tavern shows beer orders from your connections. Lives in the
  // You tab's Friends section, on profiles, and in the Tavern's name menu.
  const fr = { list: null, uid: null, busy: false, at: 0 };
  function frLoad(force) {
    if (!signedIn() || !ACCT.friends || fr.busy || (!force && fr.uid === ACCT.uid() && Date.now() - fr.at < 30000)) return;
    fr.busy = true; const uid = ACCT.uid();
    ACCT.friends().then(l => {
      fr.busy = false; if (ACCT.uid() !== uid) return;
      const was = JSON.stringify(fr.list); fr.list = Array.isArray(l) ? l : []; fr.uid = uid; fr.at = Date.now();
      if (was === JSON.stringify(fr.list)) return;
      tavernDraw(); navPaint(); findPaint(); duelPaint();
      if (!app.mode && app.page === 'you') render();
    }, () => { fr.busy = false; fr.at = Date.now(); });
  }
  setInterval(() => { if (document.visibilityState !== 'hidden') frLoad(); }, 60000);
  function frMine() { return signedIn() && fr.uid === ACCT.uid() && fr.list ? fr.list.filter(f => !f.regular) : []; }
  function frRow(id) { return frMine().find(f => f.id === id) || null; }
  function frIn() { return frMine().filter(f => f.status === 'in').length; }
  function frConnected(id) { const f = frRow(id); return !!f && f.status === 'friend'; }
  const KIND = { friend: ['🤝', 'friend'], foe: ['🗡️', 'foe'] };
  // what the friend button says for this player right now: [label, note]
  function frBtn(id) {
    const f = frRow(id);
    if (!f) return ['🤝 Send a friend request', 'Their draught orders will show in your Tavern'];
    if (f.status === 'out') return ['⏳ Request sent', 'Tap to cancel'];
    if (f.status === 'in') return ['🤝 Wants to join your company', 'Accept or decline'];
    const k = KIND[f.kind] || KIND.friend;
    return [`${k[0]} Your ${k[1]}`, 'Tap to switch or remove · only you see the label'];
  }
  // the one tap for everything: send, cancel, answer, relabel or remove. after() runs when it is done (back to where you were)
  async function frAct(id, name, after) {
    const f = frRow(id);
    try {
      if (!f) {
        const k = await choose(`Send ${name} a friend request as…`, [
          { label: '🤝 A friend', sub: 'Only you see this label', value: 'friend' },
          { label: '🗡️ A foe', sub: 'Only you see this label. It works the same as a friend', value: 'foe' }]);
        if (k) { const r = await ACCT.friendRequest(id, k); toast(r === 'friend' ? `${name} is now your ${k}.` : `Request sent to ${name}.`); }
      } else if (f.status === 'out') {
        const c = await choose(`Your request to ${name}`, [{ label: 'Cancel the request', sub: 'They won’t be told', value: 'x' }]);
        if (c) { await ACCT.friendRemove(id); toast('Request cancelled.'); }
      } else if (f.status === 'in') {
        const c = await choose(`${name} wants to join your company`, [
          { label: '🤝 Accept as a friend', sub: 'Only you see this label', value: 'friend' },
          { label: '🗡️ Accept as a foe', sub: 'Only you see this label', value: 'foe' },
          { label: 'Decline', sub: 'They won’t be told', value: 'no' }]);
        if (c === 'no') { await ACCT.friendAnswer(id, false); toast('Request declined.'); }
        else if (c) { await ACCT.friendAnswer(id, true, c); toast(`${name} is now your ${c}.`); }
      } else {
        const other = f.kind === 'foe' ? 'friend' : 'foe';
        const c = await choose(name, [
          { label: `${KIND[other][0]} Make them your ${other}`, sub: 'Only you see this label', value: other },
          { label: 'Remove from your company', sub: 'You can send a new request later', value: 'rm' }]);
        if (c === 'rm') {
          const sure = await choose(`Remove ${name}?`, [{ label: 'Yes, remove', sub: 'Their draught orders stop showing in your Tavern', value: 1 }]);
          if (sure) { await ACCT.friendRemove(id); toast(`${name} is no longer in your company.`); }
        } else if (c) { await ACCT.friendLabel(id, c); toast(`${name} is now your ${c}.`); }
      }
    } catch (e) { toast(e.message); }
    frLoad(true);
    if (after) after(); else if (sheetOpen() && !app.mode && app.page === 'you') closeSheet();
  }
  // the You tab's Friends section: requests to you, your company, and requests you sent
  function frListHtml() {
    if (!fr.list || fr.uid !== ACCT.uid()) { frLoad(); return '<p class="muted">Gathering your company…</p>'; }
    const row = (f, end) => `<div class="frrow"><button class="frwho" ${on(() => showProfile(f.id))}>${crestOf(f, 26)}<span><b>${esc(f.username)}</b>
        <small>${f.status === 'friend' ? 'Tap to see their profile' : 'Sent ' + ago(f.at)}</small></span></button>${end}</div>`;
    const list = frMine(), ins = list.filter(f => f.status === 'in'), outs = list.filter(f => f.status === 'out'), conn = list.filter(f => f.status === 'friend');
    let h = findBar();
    if (ins.length) h += `<p class="step">Asking to join your company</p>` + ins.map(f => row(f, `<button class="dbtn go" ${on(() => frAct(f.id, f.username))}>Answer</button>`)).join('');
    h += `<p class="step">Your friends and foes · ${conn.length}</p>` + (conn.length ? conn.map(f => { const k = KIND[f.kind] || KIND.friend;
      return row(f, `<button class="frchip${f.kind === 'foe' ? ' foe' : ''}" ${on(() => frAct(f.id, f.username))}>${k[0]} ${k[1][0].toUpperCase() + k[1].slice(1)}</button>`); }).join('')
      : '<p class="muted">Nobody yet. Find a player by name, or tap one in the Tavern, and send a friend request. Once they accept, their draught orders show in your Tavern.</p>');
    if (outs.length) h += `<p class="step">Waiting on their answer</p>` + outs.map(f => row(f, `<button class="dbtn" ${on(() => frAct(f.id, f.username))}>Cancel</button>`)).join('');
    return h;
  }
  function isReg(id) { return !!id && regs.list.some(r => r.id === id); }
  // The Regulars' iron lantern, a status icon beside their name wherever the beers show (Dec 9): the Tavern chat,
  // who's here, their profile, the top of a game and the leaderboard. Empty for everyone else.
  // player status icons beside a name (Dec 9): a bit bigger on phones, twice the size on a computer
  function stz(h) { return Math.min(desk() ? 36 : 26, Math.round(h * (desk() ? 2 : 1.25))); }
  // the Tavern's who's here list and chat lines take a smaller size on a computer (Dec 9)
  function tsz(h) { return desk() ? 22 : stz(h); }
  function regLamp(id, h) { return isReg(id) ? `<img class="reglamp rlname" src="emoji/beer/lantern.webp?v=${VER}" style="width:${h}px;height:${h}px" alt="Tavern Regular" title="Tavern Regular">` : ''; }
  // who is online (Dec 16): every signed-in player with the app open, wherever they are in it, and never the Regulars.
  // at: 'game', 'tavern', 'arcade' or 'app'. Players in the Tavern come first, then games, then the rest
  const WHERE = { get tavern() { return barTxt('In the Tavern'); }, game: 'In a game', arcade: 'In the Arcade', app: 'Looking around' }, WHERE_ORDER = ['tavern', 'game', 'arcade', 'app'];
  function hereList() {
    const seen = new Set(), out = [];
    for (const h of tav.here) if (h.id && !seen.has(h.id) && !isReg(h.id)) { seen.add(h.id); out.push(h); }
    const n = h => WHERE_ORDER.indexOf(h.at) < 0 ? 0 : WHERE_ORDER.indexOf(h.at); // an older copy of the app only reports itself from the Tavern
    return out.sort((a, b) => n(a) - n(b) || String(a.name || '').localeCompare(String(b.name || '')));
  }
  const whereText = h => WHERE[h.at] || WHERE.tavern;
  // tell the others where I am: on joining, and whenever that changes
  function whereNow() { return app.mode ? 'game' : app.page === 'tavern' ? 'tavern' : 'app'; }
  function whereTell(force) {
    if (!tav.room || !tav.joined || !signedIn()) return;
    const at = whereNow(); if (!force && tav.where === at) return;
    tav.where = at;
    try { tav.room.track({ id: ACCT.uid(), name: ACCT.profile.username, at }); } catch (e) { }
  }
  const muteKey = () => 'pkm-mutes-' + (ACCT.uid() || '');
  function muted() { return store.get(muteKey()) || []; }
  function setMuted(id, on) { const m = muted().filter(x => x !== id); if (on) m.push(id); store.set(muteKey(), m.slice(-200)); if (ACCT.chatMute) ACCT.chatMute([id], on).catch(() => { }); }
  // keep listening to the room's count while signed in; rejoin under the new account when it changes
  function tavernRoom() {
    duelWatch(); regLoad(); frLoad();
    const me = signedIn() ? ACCT.uid() : null;
    if (me && news.uid !== me) tavPeek();
    if (me && ACCT.chatMute && muted().length && store.get('pkm-mutes-up') !== me) { store.set('pkm-mutes-up', me); ACCT.chatMute(muted(), true).catch(() => store.set('pkm-mutes-up', null)); } // mutes from before Dec 16
    if (tav.roomFor === me) return;
    if (tav.room) { try { ACCT.dropChannel(tav.room); } catch (e) { } }
    tav.room = null; tav.roomFor = me; tav.here = []; tav.joined = false;
    if (!me || !ACCT.tavernRoom) return;
    const room = ACCT.tavernRoom(list => { tav.here = list; tavernCount(); }, () => { if (tav.room !== room) return; tav.joined = true; whereTell(true); });
    tav.room = room;
  }
  // on the Tavern page: checking in, which is how an open tab knows to pour for me
  function tavernTrack(on) {
    tav.tracked = on;
    clearInterval(tav.seenTm); tav.seenTm = null;
    if (on && ACCT.tavernSeen) { tavernHere(); tav.seenTm = setInterval(tavernHere, 60000); }
    whereTell();
  }
  // say I'm in the Tavern. If someone has a tab open, that pours me a drink (once on each tab)
  function tavernHere() {
    ACCT.tavernSeen().then(r => {
      if (!r || !r.from) return;
      const n = beerName(r.beer); SFX.play('good'); beerLoad(true);
      toast(r.mine ? `${aBeer(n) === 'an' ? 'An' : 'A'} ${n} for thee, on thine own tab.` : `${cheers()} ${r.from} is buying! ${aBeer(n) === 'an' ? 'An' : 'A'} ${n} for thee.`);
    });
  }
  function hereCount() { return hereList().length; }
  // desktop: everyone in the room, listed beside the chat. A click opens the same menu as a name in the chat
  function hereRows() {
    const list = hereList();
    return list.length ? list.map(h => `<button class="hrow" data-u="${esc(h.id)}" data-n="${esc(h.name || 'Someone')}">${tavCrest(h.id, h.name)}<span class="hn">${esc(h.name || 'Someone')}${h.id === ACCT.uid() ? ' <small>you</small>' : ''}<small class="hat">${whereText(h)}</small></span>${beerChip(h.id, tsz(18))}</button>`).join('')
      : '<p class="muted">Nobody online yet.</p>';
  }
  function hereText(n) { return n ? `${n} online` : 'Nobody online yet'; }
  function tavernCount() {
    const n = hereCount();
    document.querySelectorAll('.tavcount').forEach(el => { el.textContent = hereText(n); });
    const hw = $('#tavwho'); if (hw) hw.innerHTML = hereRows();
    document.querySelectorAll('.tavwhon').forEach(el => { el.textContent = n || ''; });
    document.querySelectorAll('.tavsub').forEach(el => { el.textContent = tavSub(n); el.classList.toggle('on', !!n); });
    const d = duelsWaiting();
    document.querySelectorAll('.tavbtn').forEach(el => el.classList.toggle('duelon', !!d));
    navPaint();
  }
  // under the Tavern button: an open duel says so first (the button glows too), then who is here
  function tavSub(n) { const d = duelsWaiting(); return d ? `⚔️ ${d === 1 ? 'A duel awaits' : d + ' duels await'}${n ? ` · ${n} online` : ''}` : n ? `${n} online` : 'Pull up a stool'; }
  function tavernBtn(reg, fn) {
    if (!ACCT.enabled) return '';
    tavernRoom();
    if (!signedIn()) return '';
    const n = hereCount();
    return `<button class="btn alt tavbtn${duelsWaiting() ? ' duelon' : ''}" ${(reg || on)(fn || openTavern)}>${cosmic() ? '🍸' : '🍺'} ${barTxt('The Tavern')}<small class="tavsub${n ? ' on' : ''}">${tavSub(n)}</small></button>`;
  }
  function openTavern() {
    closeSheet();
    if (!signedIn()) { app.afterAuth = openTavern; showAuth('up'); toast('Create an account (or sign in) to enter the Tavern.'); return; }
    setPage('tavern', true);
  }
  function tavernAdd(rows) {
    const byId = new Map((tav.list || []).map(r => [r.id, r]));
    for (const r of rows) if (r && r.id != null) byId.set(r.id, r);
    // messages and everything else are capped apart, so drink orders never push a message out
    const all = [...byId.values()].filter(r => !drinkOld(r, 3 * 6e4)).sort((a, b) => a.id - b.id), says = all.filter(r => r.kind === 'say').slice(-200), rest = all.filter(r => r.kind !== 'say').slice(-100);
    tav.list = [...new Set(says.concat(rest, all.filter(pinSet)))].sort((a, b) => a.id - b.id);
    tavernCrests();
  }
  function tavernLoad() {
    if (tav.busy) return; tav.busy = true;
    ACCT.tavern().then(rows => { tav.busy = false; tav.err = ''; if (!tav.list) CK.forget('tav'); tav.list = null; tavernAdd(rows); tavernDraw(true); rxLoad(); },
      e => { tav.busy = false; tav.err = e.message; tavernDraw(); });
    ACCT.tavernMe().then(m => { const was = JSON.stringify(tav.me); tav.me = m; if (was === JSON.stringify(m)) return;
      if (app.page === 'tavern' && !app.mode) renderTavern();
      else if (miniTavOn() && !tav.sheet && !sheetOpen()) render(); // the small Tavern beside a game: the box shows, or not
      else if (tav.sheet && app.mode && $('#sheet .tsheet') && !!m.banned === !!$('#sheet .tsheet #tavin')) openTavernSheet(); // the box shows, or not, to match
    }, () => { });
  }
  // crests for the names on screen, fetched once each
  function tavernCrests() {
    const ids = [...new Set((tav.list || []).map(r => r.user_id).concat(duel.list.flatMap(d => [d.host, d.taker]), tav.rx.map(x => x.user_id)).filter(id => id && !tav.crest[id] && !tav.crestAsk.has(id)))];
    if (!ids.length) return;
    ids.forEach(id => tav.crestAsk.add(id));
    ACCT.crests(ids).then(ps => { ps.forEach(p => { tav.crest[p.id] = p; }); tavernDraw(); duelPaint(true); }, () => { });
  }
  function tavernStart(listen) { // listen: the small Tavern beside a game on a computer reads along without counting you in
    tavernRoom(); tavernTrack(!listen);
    if (!tav.feed && ACCT.tavernFeed) {
      tav.feed = ACCT.tavernFeed((r, live) => {
        const mine = r.user_id === ACCT.uid(), seen = (tav.list || []).some(x => x.id === r.id);
        if (mine) CK.known('tav', r.id); else if (live) ttype.out(r.user_id);
        if (r.kind === 'keeper') { gifts.at = 0; loadGifts(); return; } // an announcement: it goes to the notice boxes
        tavernAdd([r]); if (r.kind === 'beer') beerLoad(true); tavernDraw(mine && !seen);
        if (!seen && !mine && r.kind === 'say' && !muted().includes(r.user_id)) SFX.play('say');
      }, id => { if (id != null && tav.list) { tav.list = tav.list.filter(r => r.id !== id); tavernDraw(); } }, rxFeed);
    }
    // who is typing: a word between the people who have the Tavern's chat open, never stored
    if (!tav.talk && ACCT.channel) {
      const ch = ACCT.channel('motley-tavern-talk');
      if (ch) { tav.talk = ch; ch.on('broadcast', { event: 'y' }, m => { const id = m && m.payload && m.payload.id; if (id && id !== ACCT.uid() && !muted().includes(id) && tavTypeName(id)) ttype.in(id); }); ch.subscribe(); }
    }
    tavernLoad();
  }
  const ttype = CK.typers(() => { try { if (tav.talk) tav.talk.send({ type: 'broadcast', event: 'y', payload: { id: ACCT.uid() } }); } catch (e) { } }, () => tavernDraw());
  // the name comes from who is online, not from what was sent
  function tavTypeName(id) { const h = hereList().find(x => x.id === id); return h ? h.name : null; }
  function tavTyping(i) { ttype.say(i.value); }
  function tavernStop() {
    tavernTrack(false); ttype.clear();
    if (tav.talk) { try { ACCT.dropChannel(tav.talk); } catch (e) { } tav.talk = null; }
    if (tav.feed) { try { ACCT.dropChannel(tav.feed); } catch (e) { } tav.feed = null; }
  }
  // The Tavern Keeper speaks in the chat like anyone else (Jan 1 2027): a line of kind 'say' with no account behind it, posted by the
  // database when a listed word is said (keeper_hush). She has her own crest and a small "Behind the bar" beside her name.
  const TK_NAME = 'Tavern Keeper';
  // her crest is a draught; on the Space Bar theme she is the Cantina Owner, with a martini glass (Ruston, Jan 1 2027)
  const keeperCrest = size => CR ? CR.staff(cosmic() ? 'cantina' : 'tavern', size) : '';
  const isKeeper = r => !!r && r.kind === 'say' && !r.user_id && r.name === TK_NAME;
  const keeperTag = r => isKeeper(r) ? '<span class="ktag">Behind the bar</span>' : '';
  function tavCrest(id, name) { return !id && name === TK_NAME ? keeperCrest(26) : crestOf(tav.crest[id] || { id, username: name }, 26); }
  // the Tavern shows what players say and their beer orders (Dec 8: messages only; old win, badge and gauntlet lines stay hidden)
  // beer orders show only when they're for you, by you, or by someone in your company (friends and foes)
  // a round for the whole Tavern (data.house) shows to everyone (Dec 16)
  // ---------- talk stays (Ruston, Dec 24; it faded after five minutes on Dec 23 and 24) ----------
  // The chat holds the newest 200 messages.
  // Drink orders leave after 10 minutes (Dec 16). A message an admin pinned (tavern_pin, section 53 of schema.sql) sits first, and the
  // newest pinned one stays in sight at the top while the rest scrolls under it.
  const drinkOld = (r, extra) => r.kind === 'beer' && Date.now() - Date.parse(r.created_at) >= 10 * 60000 + (extra || 0);
  const pinSet = r => !!(r.data && r.data.pin === true), pinned = pinSet;
  // Replies sit in the chat like any other message, with a small quote of what they answer (Ruston, Dec 30; from Dec 23 they were folded
  // into threads under the first message, and an answer to an older message was easy to miss).
  // Only people talk here (Ruston, Dec 30): no results, high scores or announcements. The Tavern Keeper's word waits in the notice boxes
  // on the Games tab (keeperDue); old high score lines stay hidden.
  const tavShown = r => r.kind === 'say' || (r.kind === 'mint' && mintOk() && !!(r.data && r.data.def && E.cleanCard(r.data.def))) || (r.kind === 'beer' && ((r.data && r.data.house) || r.user_id === ACCT.uid() || (r.data && r.data.for === ACCT.uid()) || frConnected(r.user_id)));
  // a round (Dec 9): the same draught bought for someone, then for yourself, within 2 minutes, shows as one line.
  // Display only: the two pours stay two rows in the database. Paired before the friends filter, so whoever
  // could see either half sees the round.
  function tavRounds(list) {
    const out = [], used = new Set();
    list.forEach((r, i) => {
      if (used.has(r.id)) return;
      const d = r.data || {};
      if (r.kind === 'beer' && !d.tab && d.for && d.for !== r.user_id) {
        const t = Date.parse(r.created_at);
        const self = list.slice(i + 1, i + 8).find(x => x.kind === 'beer' && !used.has(x.id) && x.user_id === r.user_id
          && !(x.data && (x.data.house || x.data.tab)) && (!x.data || !x.data.for || x.data.for === r.user_id) && x.data && x.data.beer === d.beer && Date.parse(x.created_at) - t < 120000);
        if (self) { used.add(self.id); return out.push(Object.assign({}, r, { data: Object.assign({}, d, { round: true, two: !!self.data.two }) })); }
      }
      out.push(r);
    });
    return out;
  }
  // a card somebody minted: card_publish in schema.sql posts it when the card joins the deck. One line; a tap shows the whole card (Ruston, Dec 30)
  function tavMinted(r) {
    const c = r.data.def;
    return `<div class="tev tmint" data-id="${r.id}"><button type="button" data-minted>⚒️ <b>${esc(r.name || c.by || 'Someone')}</b> minted <span class="tbadge"><i>${c.icon}</i>${esc(c.name)}</span></button></div>`;
  }
  // the card itself says what its attacks do, so under it is only who the character is, in the words of whoever dreamed it up (card_about)
  function showTavMinted(r) {
    const c = r.data.def, back = tav.sheet && app.mode;
    openSheet(`<div class="mint"><h3>${esc(c.name)}</h3><div class="mintshow">${mintCard(null, c)}</div><p id="mabout" class="mabout hidden"></p>${c.ability ? `<p class="abline"><b>Ability.</b> ${esc(c.ability)}</p>` : ''}
      <p class="muted">Minted by <b>${esc(r.name || c.by || 'a player')}</b>, ${ago(r.created_at)}. It's in the Motley Deck.</p>
      <button class="btn" ${son(showMint)}>⚒️ Visit the Mint</button>
      <button class="btn ghost" ${son(back ? tavBack : closeSheet)}>${back ? barTxt('Back to the Tavern') : 'Close'}</button>
      ${signedIn() && r.data.card ? `<p class="prep"><button class="glink" ${son(() => showReport({ kind: 'card', ref: String(r.data.card).replace(/^m(\d+)r\d+$/, '$1'), name: c.name }, () => showTavMinted(r)))}>🚩 Report this card</button></p>` : ''}</div>`);
    const tok = sheetTok, put = t => { r.about = t; const el = $('#mabout'); if (tok === sheetTok && el && t) { el.textContent = t; el.classList.remove('hidden'); } };
    if (r.about != null) put(r.about); else ACCT.cardAbout(r.data.card).then(t => put(t || ''), () => { });
  }
  // The Tavern Keeper's word on a tournament, a month or a year (Dec 16): the database posts the facts as a line of kind 'keeper' and
  // recap.js writes what she says. She is the house, not an account, so her name opens nothing; the players' names do.
  // Since Dec 30 it is not in the chat: each one is a notice on the Games tab. An admin's own notice (post_notice, section 60 of
  // schema.sql) is a line of the same kind, with data.type 'notice'.
  const keeperSaid = new Map();
  function keeperTell(r) {
    if (!keeperSaid.has(r.id)) { let t = null; try { t = MOTLEY_RECAP.tell(r.data || {}, E); } catch (e) { console.error(e); } keeperSaid.set(r.id, t); }
    return keeperSaid.get(r.id);
  }
  function keeperHtml(r) {
    const t = keeperTell(r); if (!t) return '';
    const x = s => esc(s).replace(/\[\[([^|\]]*)\|([0-9a-f-]{36})\]\]/g, '<b class="tname" data-u="$2" data-n="$1">$1</b>');
    return `<div class="tkeep"><div class="tkhead"><span class="tkface tkcrest">${keeperCrest(34)}</span><span><b>${barTxt('The Tavern Keeper')}</b><small>${esc(t.head)}</small></span><span class="ttime">${esc(ago(r.created_at))}</span></div>
      <div class="ttext"><p>${x(t.intro)}</p>${t.matches.length ? `<ul class="tkm">${t.matches.map(m => `<li>${x(m)}</li>`).join('')}</ul>` : ''}
      ${t.stats.length ? `<dl class="tkstats">${t.stats.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${x(v)}</dd></div>`).join('')}</dl>` : ''}
      ${t.gone ? `<p>${x(t.gone)}</p>` : ''}${t.crown ? `<p class="tkcrown">🏆 ${x(t.crown)}</p>` : ''}
      ${t.notice ? `<p class="tkcrown">🔔 ${x(t.notice)}</p>` : ''}
      ${t.next.length ? `<p class="tknext"><b>On the morrow</b>${t.next.map(x).join('<br>')}</p>` : ''}</div></div>`;
  }
  // which ones a player still has to read: the newest word on each tournament (a day's results make way for the next day's), every
  // month's and year's results, and every admin notice. Never one from before the account was made.
  const KEEPER_FROM = '2026-12-30T12:00:00-06:00'; // what she said before this was read in the chat
  const said = { uid: null, rows: [], last: 0 };
  function keeperTake(rows) { for (const r of rows || []) if (!said.rows.some(x => x.id === r.id)) said.rows.push(r); said.last = Math.max(0, ...said.rows.map(r => r.id)); }
  function keeperDue() {
    if (!giftsOk() || said.uid !== ACCT.uid()) return [];
    const top = new Map();
    said.rows.slice().sort((a, b) => a.id - b.id).forEach(r => { const d = r.data || {}; top.set(d.type === 'notice' || d.type === 'board' ? r.id : 't:' + d.slug, r); });
    return [...top.values()].filter(r => gifts.seen['news:k' + r.id] == null && fresh(r.created_at) && Date.parse(r.created_at) > joinedAt()).reverse().map(r => {
      const d = r.data || {}, base = { id: 'k' + r.id, show: () => showKeeper(r) };
      if (d.type === 'notice') return Object.assign(base, { ico: '📣', title: esc(d.title), line: esc(chatSnip(d.text)) });
      const t = keeperTell(r); if (!t) return null;
      if (d.type === 'board') return Object.assign(base, { ico: trophyIco(), title: `The ${esc(t.head.split(' · ')[0])} results are in`, line: 'See who took the trophy' });
      return Object.assign(base, { ico: cheers(), title: esc(d.name || 'Tournament news'), line: `${esc(t.head.split(' · ').filter(s => s !== d.name).join(' · '))}. Tap to read` });
    }).filter(Boolean);
  }
  function showKeeper(r) {
    const d = r.data || {}, admin = d.type === 'notice' && admCheck();
    openSheet(`<div class="tavern tknews">${d.type === 'notice' ? `<h3>📣 ${esc(d.title)}</h3><p class="tknote">${esc(d.text)}</p>` : keeperHtml(r)}
      <button class="btn" ${son(() => { closeSheet(); newsRead('k' + r.id); })}>Got it</button>
      ${admin ? `<button class="link one" ${son(() => noticeDrop(r))}>Take it down for everyone · Admin</button>` : ''}</div>`);
    const box = $('#sheet .tknews'); if (box) box.onclick = e => { const t = e.target.closest('[data-u]'); if (t && t.dataset.u) showProfile(t.dataset.u, () => showKeeper(r)); };
  }
  function noticeDrop(r) {
    ACCT.tavernDelete(r.id).then(() => { said.rows = said.rows.filter(x => x.id !== r.id); closeSheet(); if (!app.mode) render(); toast('Taken down.'); }, e => toast(e.message));
  }
  // admins: news for everyone, so that it never has to be said in the Tavern
  function showPostNotice() {
    openSheet(`<h3>📣 Post a notice</h3><p>It shows as a box on everyone's Games tab until they tap Got it, for up to 30 days. It does not go in the Tavern.</p>
      <label class="nfield">Title<input id="ntitle" maxlength="40" placeholder="Tournament starts Sunday" autocomplete="off"></label>
      <label class="nfield">What to say<textarea id="ntext" rows="5" maxlength="600"></textarea></label>
      <button class="btn" ${son(() => {
        const t = $('#ntitle').value.trim(), x = $('#ntext').value.trim(); if (!t || !x) return toast('It needs a title and a few words.');
        const b = document.querySelector('#sheet .btn'); b.disabled = true;
        ACCT.postNotice(t, x).then(() => { closeSheet(); toast('Posted. It is on the Games tab.'); loadGifts(true); }, e => { b.disabled = false; toast(e.message); });
      })}>Post it for everyone</button><button class="btn ghost" ${son(closeSheet)}>Cancel</button>`);
  }
  // ---------- a parting shot (Ruston, Dec 30) ----------
  // When a saved game is over, either player can say one thing to the Tavern from the game over screen. It is an ordinary message that
  // carries the result (tavern_shot, section 60 of schema.sql, which takes it from the game itself) and tags the opponent. Say nothing
  // and nothing is posted.
  const shotOf = r => (r.data && r.data.shot) || null;
  const shotWord = s => `${s.wn || 'Someone'} beat ${s.ln || 'someone'}${s.quit ? ' by forfeit' : s.turns ? ` · ${s.turns} turns` : ''}${s.t ? ' · Tournament' : ''}`;
  const shotTag = r => shotOf(r) ? `<div class="tshot"><span aria-hidden="true">⚔️</span> ${esc(shotWord(shotOf(r)))}</div>` : '';
  const shot = { gid: null, busy: false, late: false };
  const shotKey = () => 'pkm-shots-' + (ACCT.uid() || ''), shotDone = gid => (store.get(shotKey()) || []).includes(gid);
  const shotGid = v => app.mode === 'cloud' && signedIn() && !!ACCT.tavernShot && v && v.phase === 'over' && !(tav.me && tav.me.banned) && (v.meta && v.meta.gid) || null;
  function shotHtml(v) {
    const gid = shotGid(v); if (!gid) return '';
    const opp = v.players[1 - v.me].name, won = v.winner === v.me;
    if (shotDone(gid)) return `<div class="shot done"><p>🍻 Said in ${barTxt('the Tavern')}.</p><button class="link" ${on(() => { leave(); openTavern(); })}>Go and see</button></div>`;
    return `<div class="shot"><b>Say something to ${barTxt('the Tavern')}</b>${CK.box({ id: 'shotin', ph: won ? 'Gloat a little' : 'Blame the cards', aria: `Say something to ${barTxt('the Tavern')} about this game`, sendId: 'shotsend', send: on(() => CK.send($('#shotin'))) })}
      <small>The result goes with it, and ${esc(opp)} gets tagged.</small></div>`;
  }
  // a redraw would close the phone's keyboard, so the screen waits while the box is in use
  const shotTyping = () => { const i = $('#shotin'); return !!i && document.activeElement === i; };
  function shotHold() { if (!shotTyping() || sheetOpen() || shotGid(app.view) !== shot.gid) return false; shot.late = true; return true; }
  function shotWire(v) {
    const i = $('#shotin'); if (!i) return; shot.gid = shotGid(v);
    CK.wire(i, { key: 'shot:' + shot.gid, send: shotSend }); i.disabled = shot.busy;
    i.onblur = () => setTimeout(() => { if (shot.late && !shotTyping()) { shot.late = false; if (app.mode) render(); } }, 350); // after the tap that took you out of the box has landed
  }
  function shotSend(text) {
    const gid = shot.gid, key = 'shot:' + gid, words = text.replace(/\s+/g, ' ').trim(); if (shot.busy || !gid || !words) return;
    shot.busy = true; const i0 = $('#shotin'); if (i0) { i0.value = words; i0.disabled = true; CK.sync(i0); }
    const end = () => { shot.busy = false; const i = $('#shotin'); if (i) { i.disabled = false; i.blur(); } shot.late = false; };
    const go = n => ACCT.tavernShot(gid, words).then(id => {
      ACCT.mentionPush(id); store.set(shotKey(), (store.get(shotKey()) || []).concat(gid).slice(-30)); CK.setDraft(key, { t: '', re: null });
      end(); if (tav.feed) ACCT.tavern().then(rows => { tavernAdd(rows); tavernDraw(true); }, () => { }); if (app.mode) render();
    }, e => {
      if (n < 6 && /still being saved|easy there/i.test(e.message)) return setTimeout(() => go(n + 1), 1500); // the last move is on its way, or they just said something
      if (/already/i.test(e.message)) { store.set(shotKey(), (store.get(shotKey()) || []).concat(gid).slice(-30)); CK.setDraft(key, { t: '', re: null }); }
      end(); toast(e.message); if (app.mode) render();
    });
    go(0);
  }
  // on top of a pinned line. Admins tap it to take the pin out
  const pinMark = r => !pinned(r) ? '' : tav.me && tav.me.admin ? '<button type="button" class="tpin" data-unpin title="Unpin">📌 Pinned<i>Unpin</i></button>' : '<span class="tpin">📌 Pinned</span>';
  async function tavPin(id, on) {
    if (!on) {
      const sure = await choose('Unpin this?', [{ label: '📌 Yes, unpin it', sub: 'It goes back to its place in the chat', value: 1 }]);
      if (tav.sheet) tavBack();
      if (!sure) return;
    }
    ACCT.tavernPin(id, on).then(() => {
      const r = (tav.list || []).find(x => x.id === id); if (r) r.data = Object.assign({}, r.data, { pin: on });
      tav.pick = null; tavernDraw(); toast(on ? 'Pinned. It stays on top until an admin unpins it.' : 'Unpinned.');
    }, e => toast(e.message));
  }
  // one sender, one after another within 5 minutes: a group
  const tavJoins = (a, b) => !!(a && b && !shotOf(b) && !pinned(a) && !pinned(b) && a.kind === 'say' && b.kind === 'say' && a.user_id === b.user_id && Date.parse(b.created_at) - Date.parse(a.created_at) < 5 * 6e4);
  function tavReOf(r) {
    const re = r.data && r.data.re; if (!re) return '';
    const o = (tav.list || []).find(x => x.id === re.id), gone = !o || muted().includes(o.user_id);
    return chatQuote(gone ? 0 : o.id, (o ? o.user_id : re.uid) === ACCT.uid() ? 'You' : re.name === TK_NAME && !(o ? o.user_id : re.uid) ? barTxt(TK_NAME) : re.name || 'Someone', gone ? 'This message is no longer here' : chatSnip(o.body));
  }
  function tavLine(r, prev, next) {
    const nm = `<b class="tname" data-u="${esc(r.user_id || '')}" data-n="${esc(r.name || '')}">${esc(isKeeper(r) ? barTxt(TK_NAME) : r.name || 'Someone')}</b>`;
    if (r.kind === 'beer') {
      const d = r.data || {}, b = beerOf(barSeen(d.beer)), forMe = !d.for || d.for === r.user_id;
      if (d.house) { // a round for the whole Tavern, or a tab left open for whoever walks in
        const dr = `<span class="tbadge">${esc(b ? b.name : pour('draught'))}</span>`;
        return `<div class="tev tbeer thouse" data-id="${r.id}">${cheers()} ${nm} ${d.cap ? `opened a tab: ${dr} for everyone here and whoever walks in next, up to ${num(d.cap)} drinks` : `bought ${barTxt('the whole Tavern')} a round of ${dr}`}</div>`;
      }
      const what = `${aBeer(b && b.name)} <span class="tbadge">${esc(b ? b.name : 'drink')}</span>`;
      const to = `<b class="tname" data-u="${esc(d.for || '')}" data-n="${esc(d.for_name || '')}">${esc(d.for_name || 'someone')}</b>`;
      if (d.round) return `<div class="tev tbeer" data-id="${r.id}">${b && b.top ? '🎄' : cheers()} ${nm} bought a round of <span class="tbadge">${esc(b ? b.name : pour('draught'))}</span> with ${to}</div>`;
      return `<div class="tev tbeer" data-id="${r.id}">${drinkIco(d.beer)} ${nm} ${forMe ? 'ordered' : 'bought ' + to} ${what}${d.tab ? ' on the tab' : ''}${d.two ? ' · now double fisting' : ''}</div>`;
    }
    if (r.kind === 'mint') return tavMinted(r);
    const mine = r.user_id === ACCT.uid(), cont = tavJoins(prev, r), it = r.pend;
    return `<div class="tmsg ${mine ? 'mine' : ''}${cont ? ' cont' : ''}${atMe(r) ? ' atme' : ''}${tavJoins(r, next) ? '' : ' tail'}${it ? ' pend' : ''}${tav.stick === r.id ? ' tstick' : ''}" data-k="${r.id}"${it ? '' : ` data-id="${r.id}"`}><span class="tcrest" data-u="${esc(r.user_id || '')}" data-n="${esc(r.name || '')}">${tavCrest(r.user_id, r.name)}</span>
      <div class="tbody">${pinMark(r)}<div class="thead">${nm}${keeperTag(r)}${regLamp(r.user_id, tsz(18))}${beerChip(r.user_id, tsz(20))}<span class="ttime">${esc(logTime(Date.parse(r.created_at)))}</span></div>${shotTag(r)}<div class="ttext">${tavReOf(r)}${tavText(r)}</div>${it ? CK.pendHtml(it) : rxHtml(r)}</div></div>`;
  }
  // Reactions (Dec 9): like, dislike, heart, a draught, a laugh and a facepalm (smh) on any message (more since Jan 1 2027, below). Under the message, one chip per kind with
  // its count (yours lit up; hover shows who). Tapping a message, or the + chip, opens the six to pick from; on a
  // computer they also show when the pointer is over the message. Tapping one again takes it back.
  // More of them (Ruston, Jan 1 2027): ❗, 🔥 and 💯 join the six on the bar, and a + at its end opens every reaction there is (rxMore), the
  // bar's nine and RX_MORE. The database knows the same names: react_kinds() in section 22 of schema.sql. Six of your own on one message at most.
  const RX = [['like', '👍', 'Like'], ['dislike', '👎', 'Dislike'], ['heart', '❤️', 'Heart'], ['beer', '🍺', 'Cheers'], ['laugh', '😂', 'Laugh'], ['smh', '🤦', 'SMH'],
    ['bang', '❗', 'Whoa'], ['fire', '🔥', 'Fire'], ['hundred', '💯', '100']];
  const RX_MORE = [['clap', '👏', 'Clap'], ['hooray', '🙌', 'Hooray'], ['pray', '🙏', 'Please'], ['flex', '💪', 'Strong'], ['shake', '🤝', 'Good game'], ['fist', '👊', 'Fist bump'],
    ['rofl', '🤣', 'Rolling'], ['phew', '😅', 'Phew'], ['cool', '😎', 'Cool'], ['loveeyes', '😍', 'Love it'], ['party', '🥳', 'Party'], ['smirk', '😏', 'Smirk'],
    ['hmm', '🤔', 'Hmm'], ['yikes', '😬', 'Yikes'], ['blush', '😳', 'Oh my'], ['scream', '😱', 'Scream'], ['mindblown', '🤯', 'Mind blown'], ['cry', '😭', 'Crying'],
    ['huff', '😤', 'Huff'], ['rage', '🤬', 'Rage'], ['sleepy', '😴', 'Snore'], ['clown', '🤡', 'Clown'], ['skull', '💀', 'Dead'], ['poop', '💩', 'Stinker'],
    ['eyes', '👀', 'Eyes'], ['crown', '👑', 'Crown'], ['trophy', '🏆', 'Champ'], ['goat', '🐐', 'The GOAT'], ['bullseye', '🎯', 'Bullseye'], ['joker', '🃏', 'Joker'],
    ['clover', '🍀', 'Lucky'], ['zap', '⚡', 'Zap'], ['heartbreak', '💔', 'Heartbreak']];
  const rxs = () => cosmic() ? RX.map(x => x[0] === 'beer' ? ['beer', '🍸', 'Cheers'] : x) : RX;
  const rxAll = () => rxs().concat(RX_MORE);
  // the + at the end of the bar, and what it opens: every reaction on one card over the page (its own, since a game's chat already sits in the sheet).
  // mine: the kinds you have on the message, lit. pick(kind) when one is tapped; a tap anywhere else, or Escape, closes it
  // .rxx: the three newest on the bar, left off it in the narrow chats beside a computer's board (they are behind the + there)
  const rxPlus = '<button type="button" class="rxb rxplus" data-rxmore title="More reactions" aria-label="More reactions">+</button>';
  function rxMoreShut() { const el = $('#rxmore'); if (el) el.remove(); }
  function rxMore(mine, pick) {
    rxMoreShut();
    const el = document.createElement('div'); el.id = 'rxmore';
    el.innerHTML = `<div class="rxm-panel" role="dialog" aria-label="More reactions"><div class="rxm-grid">${rxAll().map(([k, ic, lb]) => `<button type="button" class="rxb${mine.includes(k) ? ' on' : ''}" data-k="${k}" title="${lb}" aria-label="${lb}">${ic}</button>`).join('')}</div></div>`;
    el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b && e.target.closest('.rxm-panel')) return; rxMoreShut(); if (b) pick(b.dataset.k); });
    document.body.appendChild(el);
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') rxMoreShut(); });
  function rxHtml(r) {
    const me = ACCT.uid(), on = tav.rx.filter(x => x.line_id === r.id), can = !(tav.me && tav.me.banned);
    const chips = rxAll().map(([k, ic, lb]) => {
      const who = on.filter(x => x.kind === k); if (!who.length) return '';
      const names = who.map(x => x.user_id === me ? 'You' : (tav.crest[x.user_id] && tav.crest[x.user_id].username) || 'Someone').join(', ');
      return `<button class="trx${who.some(x => x.user_id === me) ? ' on' : ''}" data-rx="${k}" title="${esc(lb + ': ' + names)}"${can ? '' : ' disabled'}>${ic}<b>${who.length}</b></button>`;
    }).join('');
    const bar = can ? `<div class="rxbar" role="group" aria-label="React">${rxs().map(([k, ic, lb], i) => `<button class="rxb${i > 5 ? ' rxx' : ''}${on.some(x => x.kind === k && x.user_id === me) ? ' on' : ''}" data-rx="${k}" title="${lb}" aria-label="${lb}">${ic}</button>`).join('')}${rxPlus}${r.kind === 'say' ? actIco : ''}</div>${r.kind === 'say' ? tav.me && tav.me.admin && !pinned(r) ? actRow.replace('</span>', '<button type="button" data-pin>Pin</button></span>') : actRow : ''}` : '';
    return `${chips ? `<div class="treacts">${chips}${can ? '<button class="trx tradd" data-rxadd aria-label="Add a reaction">+</button>' : ''}</div>` : ''}${bar}`;
  }
  function rxLoad() {
    const ids = (tav.list || []).filter(r => r.kind === 'say').map(r => r.id);
    if (!ids.length || !ACCT.tavernReacts) return;
    ACCT.tavernReacts(ids).then(rows => { tav.rx = rows; tavernCrests(); tavernDraw(); }, () => { });
  }
  const rxSame = (a, b) => a.line_id === b.line_id && a.user_id === b.user_id && a.kind === b.kind;
  function rxSet(row, on) { tav.rx = tav.rx.filter(x => !rxSame(x, row)); if (on) tav.rx.push(row); }
  // from the live feed: someone put a reaction on, or took one back
  function rxFeed(added, row) {
    if (!row || row.line_id == null || !row.user_id) return;
    rxSet(row, added); if (added) tavernCrests(); tavernDraw();
  }
  // your tap: shows at once, then the database settles it (a like takes back your dislike, and the other way)
  function rxTap(id, kind) {
    const me = ACCT.uid(); if (!me || (tav.me && tav.me.banned) || !ACCT.tavernReact) return;
    const row = { line_id: id, user_id: me, kind }, was = tav.rx.some(x => rxSame(x, row));
    rxSet(row, !was);
    if (!was && (kind === 'like' || kind === 'dislike')) rxSet({ line_id: id, user_id: me, kind: kind === 'like' ? 'dislike' : 'like' }, false);
    tav.pick = null; tavernDraw();
    ACCT.tavernReact(id, kind).then(on => { if (on === was) { rxSet(row, on); tavernDraw(); } }, e => { toast(e.message); rxLoad(); });
  }
  // a click in the Tavern's chat (the page, the panel over a game, and the small one beside the board):
  // a reaction, a name or crest (their menu), or the message itself (opens the reactions under it)
  function tavClick(e) {
    const line = e.target.closest('[data-id]'), lid = line ? +line.dataset.id : null;
    if (e.target.closest('[data-rxmore]')) { const me = ACCT.uid(); if (lid != null) rxMore(tav.rx.filter(x => x.line_id === lid && x.user_id === me).map(x => x.kind), k => rxTap(lid, k)); return; }
    const rb = e.target.closest('[data-rx]'); if (rb) { if (lid != null) rxTap(lid, rb.dataset.rx); return; }
    if (pendClick(e, tq)) return;
    const jp = e.target.closest('[data-jump]'); if (jp) return void chatJump($('#tavlist'), jp.dataset.jump);
    if (e.target.closest('[data-reply]')) { if (lid != null) tavReply(lid); return; }
    if (e.target.closest('[data-copy]')) { const r = (tav.list || []).find(x => x.id === lid); if (r) copyText(r.body || ''); tav.pick = null; tavernDraw(); return; }
    if (e.target.closest('[data-unpin]')) { if (lid != null) tavPin(lid, false); return; }
    if (e.target.closest('[data-pin]')) { if (lid != null) tavPin(lid, true); return; }
    if (e.target.closest('[data-minted]')) { const r = (tav.list || []).find(x => x.id === lid); if (r) showTavMinted(r); return; }
    const t = e.target.closest('[data-u]');
    if (t && t.dataset.u) return tavernWho(t.dataset.u, t.dataset.n, lid);
    if (t && t.dataset.n === TK_NAME && lid != null && tav.me && tav.me.admin && isKeeper((tav.list || []).find(r => r.id === lid))) { // no profile to open: an admin can take her line down
      return void choose(barTxt(TK_NAME), [{ label: '🗑️ Delete this message', sub: 'Admin', value: 'd' }]).then(pick => {
        if (pick === 'd') ACCT.tavernDelete(lid).then(() => { tav.list = (tav.list || []).filter(r => r.id !== lid); tavernDraw(); toast('Message deleted.'); }, e => toast(e.message));
      });
    }
    if (line && line.classList.contains('tmsg') && (e.target.closest('[data-rxadd]') || e.target.closest('.ttext'))) tavPick(tav.pick === lid ? null : lid);
    else if (tav.pick != null) tavPick(null);
  }
  // Reply: the message box is ready, with the message it answers on top
  function tavReply(id) {
    const r = (tav.list || []).find(x => x.id === id); if (!r || r.kind !== 'say') return;
    tav.pick = null; tavernDraw();
    CK.replyTo($('#tavin'), { id, who: r.user_id === ACCT.uid() ? 'yourself' : r.name || 'Someone', body: chatSnip(r.body) });
  }
  const tavCan = () => !(tav.me && tav.me.banned) && !!$('#tavin');
  // phones: hold a message for the reactions, Reply and Copy; swipe it to the right to answer it
  CK.gestures({ sel: '#tavlist .tmsg[data-id]', can: tavCan, hold: el => { if (!tavCan()) return; tavPick(+el.dataset.id); }, swipe: el => tavReply(+el.dataset.id) });
  function tavListHtml() {
    if (tav.err && !tav.list) return `<p class="muted">${esc(tav.err)}</p>`;
    if (!tav.list) return '<p class="muted">Pouring you a drink…</p>';
    const mute = muted();
    const rows = tavRounds(tav.list).filter(r => tavShown(r) && !mute.includes(r.user_id) && !drinkOld(r));
    rows.sort((a, b) => pinned(b) - pinned(a) || a.id - b.id); // pinned lines on top
    tav.stick = (rows.filter(pinned).pop() || {}).id;
    const me = ACCT.uid();
    tq.show(it => tav.list.some(r => r.kind === 'say' && r.user_id === me && r.id > it.after && (it.state === 'out' || r.body === it.text))).forEach(it => rows.push({ id: it.key, kind: 'say', user_id: me, name: ACCT.profile ? ACCT.profile.username : 'You', body: it.text, created_at: new Date(it.at).toISOString(), pend: it,
      data: it.re ? { re: { id: it.re.id, name: it.re.who, uid: null } } : null }));
    const who = ttype.ids().map(tavTypeName).filter(Boolean);
    const typ = who.length ? `<div class="ttyp">${CK.dots}${who.length > 2 ? 'Several people are typing' : esc(who.join(' and ')) + (who.length > 1 ? ' are typing' : ' is typing')}</div>` : '';
    if (!rows.length && !typ) return `<p class="muted tempty">${barTxt('The Tavern is quiet. Say something and get it going.')}</p>`;
    return rows.map((r, i) => tavLine(r, rows[i - 1], rows[i + 1])).join('') + typ;
  }
  // redraw the list only, keeping what is being typed. toEnd: scroll to the newest line. Scrolled up when
  // something new comes in: a "New messages" tag shows instead of jumping
  function tavPick(id) { tav.pick = id; CK.menu($('#tavlist'), '[data-id="?"]', id); }
  function tavernDraw(toEnd) {
    const box = $('#tavlist'); if (!box) return;
    const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 80, newest = () => Math.max(0, ...[...box.querySelectorAll('[data-id]')].map(el => +el.dataset.id)), before = newest();
    CK.patch(box, tavListHtml()); if (tav.list) CK.arrivals('tav', box, '[data-k]', 'data-k');
    const tag = $('#tavnew');
    CK.menu(box, '[data-id="?"]', tav.pick);
    if (toEnd || (atEnd && tav.pick == null)) { box.scrollTop = box.scrollHeight; if (tag) tag.classList.add('hidden'); }
    else if (tag && newest() > before) tag.classList.remove('hidden');
    tavSaw();
  }
  // clear away drink orders as they turn 10 minutes old
  function drinksLeave() {
    const box = $('#tavlist'); if (!box || !tav.list || !tavOnScreen()) return;
    const old = new Set(tav.list.filter(r => drinkOld(r)).map(r => String(r.id)));
    if (old.size && [...box.querySelectorAll('.tbeer[data-id]')].some(el => old.has(el.dataset.id))) tavernDraw();
  }
  setInterval(drinksLeave, 10000);
  // ---------- what's new in the Tavern while you are elsewhere (Dec 16) ----------
  // The red bubble on the Tavern tab counts the times someone @mentioned you since you last had the chat on screen (not
  // anyone you muted), plus the gauntlets you could take up (Ruston, Dec 29). Other messages and who's here never light it (Dec 16). Asked for every 45
  // seconds; the newest message you saw is kept on this device.
  const news = { uid: null, n: 0, at: 0, busy: false, told: 0 };
  const sawKey = () => 'pkm-tavsaw-' + (ACCT.uid() || '');
  function tavCalls() { return signedIn() && news.uid === ACCT.uid() ? news.n : 0; }
  function tavOnScreen() { const b = $('#tavlist'); return !!b && b.offsetParent !== null && document.visibilityState !== 'hidden'; }
  function tavSaw() {
    if (!tav.list || !signedIn() || !tavOnScreen()) return;
    const top = Math.max(0, ...tav.list.filter(r => r.kind === 'say').map(r => r.id)), was = store.get(sawKey()) || 0;
    if (top > was) store.set(sawKey(), top);
    if (news.n) { news.n = 0; navPaint(); }
  }
  const atMe = r => !!(r.data && r.data.at && r.data.at.some(x => x.id === ACCT.uid()));
  function tavPeek(force) {
    if (!signedIn() || ACCT.offline || !ACCT.tavernSince || news.busy || document.visibilityState === 'hidden' || (!force && news.uid === ACCT.uid() && Date.now() - news.at < 40000)) return;
    const uid = ACCT.uid(), saw = store.get(sawKey());
    if (news.uid !== uid) Object.assign(news, { uid, n: 0, told: 0 });
    if (tavOnScreen()) return tavSaw();
    news.busy = true; news.at = Date.now();
    ACCT.tavernSince(saw == null ? null : saw, uid).then(rows => {
      news.busy = false; if (ACCT.uid() !== uid || tavOnScreen()) return;
      if (saw == null) return store.set(sawKey(), rows.length ? rows[0].id : 0); // first time on this device: start counting from here
      const mute = muted(), fresh = rows.filter(r => r.user_id !== uid && !mute.includes(r.user_id) && atMe(r));
      const call = fresh.find(r => r.id > news.told);
      if (call) { news.told = call.id; toast(`💬 ${call.name} mentioned thee in ${barTxt('the Tavern')}.`); }
      if (fresh.length !== news.n) { news.n = fresh.length; navPaint(); }
    }, () => { news.busy = false; });
  }
  setInterval(() => tavPeek(), 45000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden') { if (tavOnScreen()) { tavSaw(); drinksLeave(); } else tavPeek(); } });
  // ---------- @mentions (Dec 16) ----------
  // Type @ in the Tavern's box and a short list of players comes up: who is here, who spoke lately, your company, then a
  // search of everyone. The database decides who a message really mentions (tavern_mentions), so typing a name by hand works too.
  const at = { q: null, start: 0, rows: [], sel: 0, moved: false, tm: 0, found: {} };
  function atPool() {
    const seen = new Set([ACCT.uid()].concat(muted())), out = [];
    const add = (id, name) => { if (id && name && !seen.has(id)) { seen.add(id); out.push({ id, name }); } };
    (tav.list || []).filter(r => r.kind === 'say' && !isReg(r.user_id)).slice().reverse().forEach(r => add(r.user_id, (tav.crest[r.user_id] || {}).username || r.name));
    tav.here.forEach(h => add(h.id, h.name));
    frMine().filter(f => f.status === 'friend').forEach(f => add(f.id, f.username));
    hereList().forEach(h => add(h.id, h.name));
    return out;
  }
  function atClose() { clearTimeout(at.tm); at.q = null; at.rows = []; const p = $('#tavat'); if (p) { p.classList.add('hidden'); p.innerHTML = ''; } }
  function atLook() {
    const i = $('#tavin'); if (!i || !$('#tavat')) return;
    const upto = i.value.slice(0, i.selectionStart == null ? i.value.length : i.selectionStart), m = /(^|[^A-Za-z0-9_])@([A-Za-z0-9_ ]{0,16})$/.exec(upto);
    if (!m) return atClose();
    const q = m[2].toLowerCase(), was = at.q;
    at.q = q; at.start = upto.length - m[2].length - 1;
    if (was !== q) { at.sel = 0; at.moved = false; }
    atDraw();
    clearTimeout(at.tm);
    if (q && !/ $/.test(q) && !at.found[q] && at.rows.length < 4 && ACCT.findPlayers) at.tm = setTimeout(() => {
      ACCT.findPlayers(q).then(ps => { at.found[q] = ps; ps.forEach(p => { tav.crest[p.id] = tav.crest[p.id] || p; }); if (at.q === q) atDraw(); }, () => { });
    }, 250);
  }
  function atDraw() {
    const p = $('#tavat'); if (!p || at.q == null) return;
    const q = at.q, pool = atPool(), ids = new Set(pool.map(x => x.id).concat(ACCT.uid(), muted()));
    (at.found[q] || []).forEach(x => { if (!ids.has(x.id) && !isReg(x.id)) pool.push({ id: x.id, name: x.username }); });
    const starts = pool.filter(x => x.name.toLowerCase().startsWith(q)), has = / /.test(q) ? [] : pool.filter(x => !starts.includes(x) && x.name.toLowerCase().includes(q));
    at.rows = starts.concat(has).slice(0, 4);
    if (!at.rows.length) { p.classList.add('hidden'); p.innerHTML = ''; return; }
    at.sel = Math.min(at.sel, at.rows.length - 1);
    p.innerHTML = at.rows.map((x, k) => `<button type="button" role="option" aria-selected="${k === at.sel}" class="atrow${k === at.sel ? ' on' : ''}" data-k="${k}">${tavCrest(x.id, x.name)}<span>${esc(x.name)}</span></button>`).join('');
    p.classList.remove('hidden');
  }
  function atPick(k) {
    const i = $('#tavin'), r = at.rows[k]; if (!i || !r) return;
    const end = at.start + 1 + at.q.length, tail = i.value.slice(end).replace(/^ /, ''), put = i.value.slice(0, at.start) + '@' + r.name + ' ';
    if ((put + tail).length > 200) return atClose();
    i.value = put + tail; atClose(); i.focus();
    try { i.setSelectionRange(put.length, put.length); } catch (e) { }
    tavSendState();
  }
  // the keys while the list is up; true when the key was used here. Enter sends as usual once the name is typed out in full
  function atKey(e) {
    if (at.q == null || !at.rows.length) return false;
    const n = at.rows.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at.sel = (at.sel + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; at.moved = true; atDraw(); }
    else if (e.key === 'Escape') atClose();
    else if (e.key === 'Tab' || (e.key === 'Enter' && (at.moved || (at.q && !at.rows.some(x => x.name.toLowerCase() === at.q))))) atPick(at.sel);
    else return false;
    e.preventDefault(); e.stopPropagation();
    return true;
  }
  // "Mention" in a name's menu: puts them in the message box
  function atPut(name) {
    const i = $('#tavin'); if (!i) return;
    const v = i.value && !/ $/.test(i.value) ? i.value + ' ' : i.value;
    if ((v + name).length < 198) i.value = v + '@' + name + ' ';
    i.focus(); tavSendState();
  }
  // a message's text, with the players it mentions picked out (tap one for their menu)
  function tavText(r) {
    const who = (r.data && r.data.at) || [], b = r.body || '';
    if (!who.length) return esc(b);
    const byName = new Map(who.map(x => [String(x.name).toLowerCase(), x]));
    const re = new RegExp('(^|[^A-Za-z0-9_])@(' + [...byName.keys()].sort((x, y) => y.length - x.length).map(n => n.replace(/[^a-z0-9_ ]/g, '\\$&')).join('|') + ')(?![A-Za-z0-9_])', 'gi');
    let out = '', k = 0;
    b.replace(re, (all, pre, n, pos) => {
      const x = byName.get(n.toLowerCase());
      out += esc(b.slice(k, pos) + pre) + `<b class="tat${x.id === ACCT.uid() ? ' me' : ''}" data-u="${esc(x.id)}" data-n="${esc(n)}">@${esc(n)}</b>`; k = pos + all.length; return all;
    });
    return out + esc(b.slice(k));
  }
  // The Tavern takes one message every 3 seconds from a player; quicker ones wait their turn here instead of being refused
  const tq = CK.queue({
    gap: 3150,
    lastId: () => tav.list ? Math.max(0, ...tav.list.filter(r => r.kind === 'say').map(r => r.id)) : Infinity,
    post: it => ACCT.tavernSay(it.text, it.re && it.re.id),
    arrived: it => ACCT.tavern().then(rows => rows.some(r => r.kind === 'say' && r.user_id === ACCT.uid() && r.id > it.after && r.body === it.text)),
    landed: (it, id) => {
      if (id && it.text.includes('@') && ACCT.mentionPush) ACCT.mentionPush(id);
      if (id && tav.list) {
        CK.known('tav', id);
        if (!tav.list.some(r => r.id === id)) tavernAdd([{ id, kind: 'say', user_id: ACCT.uid(), name: ACCT.profile ? ACCT.profile.username : null, body: it.text, created_at: new Date().toISOString(), data: it.re ? { re: { id: it.re.id, name: it.re.who } } : null }]);
      }
      setTimeout(() => { if (app.page === 'tavern' || tav.sheet || miniTavOn()) ACCT.tavern().then(rows => { tavernAdd(rows); tavernDraw(); }, () => { }); }, 1500); // the database's own words for it (mentions, the word filter)
    },
    changed: toEnd => tavernDraw(toEnd)
  });
  function tavernPost(text, re) {
    atClose(); ttype.sent(); tq.push(text.replace(/\s+/g, ' ').trim(), re); }
  function tavernSend() { CK.send($('#tavin')); }
  // the message box after the app changed its words: Send is greyed out until there is something to send
  function tavSendState() { CK.sync($('#tavin')); }
  // back: the sheet it was opened from (Find a player), if any.
  // tapping a name or a crest: challenge them (one tap, no detour through the profile), their profile, a beer, mute
  async function tavernWho(id, name, lineId, back) {
    if (!id) return;
    const me = ACCT.uid(), admin = !!(tav.me && tav.me.admin), isMuted = muted().includes(id);
    const line = lineId && (tav.list || []).find(r => r.id === lineId);
    const items = [];
    if (id !== me && !app.mode) {
      const g = chalWith(id), p = busyWith(id);
      if (g && chalIn(g)) items.push({ label: '⚔️ Answer their challenge', sub: `${esc(name)} challenged thee`, value: 'ca' });
      else if (g) items.push({ label: '⚔️ Challenge sent', sub: 'Waiting on their answer', value: 'cw' });
      else if (p) items.push({ label: '⚔️ Back to your game', sub: `You already have a game going with ${esc(name)}`, value: 'cg' });
      else if (!isReg(id)) items.push({ label: `⚔️ Challenge ${esc(name)}`, sub: 'Ask them to a game', value: 'c' });
    }
    if (id !== me && $('#tavin')) items.push({ label: `💬 Mention ${esc(name)}`, sub: 'They get a notification if theirs are on', value: 'at' });
    items.push({ label: '👤 See profile', sub: id === me ? 'Your record, badges and favorite draught' : 'Record, badges and favorite draught', value: 'p' });
    items.push({ label: id === me ? pour('🍺 Order yourself a draught') : `${pour('🍺')} Buy ${esc(name)} ${pour('a draught')}`, sub: beerHeld(id).length >= 2 ? 'Both hands full right now' : cost(1), value: 'b' });
    if (id !== me && !isReg(id)) { const fb = frBtn(id); items.push({ label: fb[0], sub: fb[1], value: 'f' }); }
    if (id !== me) items.push({ label: isMuted ? '✅ Unblock' : '🚫 Block', sub: isMuted ? `See ${esc(name)}'s messages again` : `Hides their messages and stops their challenges`, value: 'm' });
    if (id !== me && !isReg(id)) items.push(line && line.kind === 'say' ? { label: '🚩 Report this message', sub: 'Tell the keepers of the game', value: 'r' } : { label: `🚩 Report ${esc(name)}`, sub: 'Tell the keepers of the game', value: 'r' });
    if (admin && line && line.kind === 'say') items.push(pinned(line) ? { label: '📌 Unpin this message', sub: 'Admin: it goes back to its place in the chat', value: 'n0' } : { label: '📌 Pin this message', sub: 'Admin: it stays on top', value: 'n' }, { label: '🗑️ Delete this message', sub: 'Admin', value: 'd' });
    if (admin && id !== me) items.push({ label: '⛔ Ban from the Tavern', sub: 'Admin: their messages come down and they can no longer post', value: 'u0' }, { label: '✅ Lift a ban', sub: 'Admin', value: 'u' });
    const pick = await choose(name, items);
    if (!pick && back) return back();
    if (!pick && tav.sheet) return tavBack();
    if (pick === 'c') return showChallengeTo({ id, username: name }, back);
    if (pick === 'ca') return showChallenge(chalWith(id));
    if (pick === 'cg') { const p = busyWith(id); if (p) { closeSheet(); switchGame(p.id); } return; }
    if (pick === 'p') return showProfile(id, back);
    if (pick === 'b') return beerBar(id, name);
    if (pick === 'f') return frAct(id, name, back || (tav.sheet ? tavBack : closeSheet));
    if (pick !== 'u0' && tav.sheet) tavBack();
    if (pick === 'at') atPut(name);
    else if (pick === 'cw') toast(`Your challenge to ${name} is waiting on their answer.`);
    else if (pick === 'm') { setMuted(id, !isMuted); toast(isMuted ? `${name} is unblocked.` : `${name} is blocked. Unblock them in Settings.`); tavernDraw(); duelPaint(); }
    else if (pick === 'r') showReport(line && line.kind === 'say' ? { kind: 'tavern', ref: lineId, user: id, name, said: line.body || '' } : { kind: 'player', user: id, name });
    else if (pick === 'n' || pick === 'n0') tavPin(lineId, pick === 'n');
    else if (pick === 'd') ACCT.tavernDelete(lineId).then(() => { tav.list = (tav.list || []).filter(r => r.id !== lineId); tavernDraw(); toast('Message deleted.'); }, e => toast(e.message));
    else if (pick === 'u0') {
      const sure = await choose(`Ban ${name}?`, [{ label: 'Yes, ban them', sub: 'Their Tavern messages are deleted', value: 1 }]);
      if (tav.sheet) tavBack();
      if (sure) ACCT.tavernBan(id, true).then(() => { tav.list = (tav.list || []).filter(r => !(r.kind === 'say' && r.user_id === id)); tavernDraw(); toast(`${name} is banned from the Tavern.`); }, e => toast(e.message));
    } else if (pick === 'u') ACCT.tavernBan(id, false).then(() => toast(`${name} can post in the Tavern again.`), e => toast(e.message));
  }
  function showHere() {
    const list = hereList();
    openSheet(`<h3>🟢 Online now</h3>${list.length ? list.map(h => `<button class="opt" ${son(() => { closeSheet(); showProfile(h.id); })}>${tavCrest(h.id, h.name)} ${esc(h.name || 'Someone')}${beerChip(h.id, stz(18))}${h.id === ACCT.uid() ? ' <small style="display:inline">you</small>' : ''}<small>${whereText(h)}</small></button>`).join('') : '<p>Nobody right now.</p>'}
      <button class="btn ghost" ${son(tavBack)}>${tav.sheet ? barTxt('Back to the Tavern') : 'Close'}</button>`);
  }
  function tavInfo() {
    const html = `<h3>${pour('🍺').replace('🎄', '🍺')} The Tavern</h3><p>One room for everyone signed in. Messages, draught orders${mintOk() ? ' and new cards' : ''} show here. News and announcements wait on the Games tab.</p>
      <p>The latest 200 messages stay up. Replies show what they answer: tap the quote to go there. When a game ends you can say something here, and the result goes along with it. Pinned messages stay on top. Draught orders leave after 10 minutes.</p>
      <p>To play someone, tap <b>Find a Battle</b>. It matches you with someone else in the community who is looking for a match too. The number on it is how many are waiting now. <b>${cosmic() ? 'The glass' : 'The mug'}</b> beside the message box ${cosmic() ? 'opens the menu: 52 drinks, 13 to a suit, each kind in its own glass' : cocoaTime() ? 'opens the menu: holiday drinks until Christmas is over, then the 52 draughts come back' : 'opens the draught menu: 52 draughts, 13 to a suit'}. A drink is 🪙 1 coin, drains over 30 minutes, and shows beside your name. Two at once at most.${openBar() ? ' <b>Tonight is an open bar: every drink is free until 3 AM Central.</b>' : ''}</p>
      <p>With both hands full, order again and you can <b>buy the Tavern a round</b>: one for everyone here now, or an open tab that also pours for whoever walks in over the next day, up to a limit you set. 🪙 1 a drink. Anyone with both hands full is passed over, at no cost.</p>
      ${mintOk() ? '<p>When a card a player minted joins the Motley Deck, it shows in the chat. Tap it to see it.</p>' : ''}
      ${arcadeOk() ? '<p>The <b>cabinet</b> at the top right leads to the Arcade in the back room. 🪙 1 buys 1 credit on a machine, and the three best scores on each machine hold its trophies.</p>' : ''}
      <p>Type <b>@</b> and a name to call someone over: they get a notification if theirs are on.</p>
      <p>Tap a name to challenge them, buy them ${pour('a draught')}, see their profile, send a friend request, or mute them. Draught orders show only when they're for you, from you, or from someone in your company (your friends and foes, under You). A round for the Tavern shows to everyone.</p>
      <button class="btn ghost" ${son(tavBack)}>${tav.sheet ? barTxt('Back to the Tavern') : 'Got it'}</button>`;
    const why = '<p><b>Same room, different bar.</b> You are at the Cantina because Space Bar is your theme (in Settings). Everyone on another theme sees the Tavern, and what they drink looks like a martini from here.</p>';
    openSheet(cosmic() ? barTxt(pour(html)).replace('<p>Type <b>@', why + '<p>Type <b>@') : html);
  }
  // the Tavern's room: who's here and coins, the open duels, the chat, and the bar at the bottom with the
  // gauntlet, your beer, the message box and Send. reg is on (the page) or son (a panel over a game)
  // side: the desktop page, where On tap, info and the fiddle sit under the gauntlet in the right column and the
  // count of who's here is on the Who's here list instead (Dec 9)
  function tavBodyHtml(reg, fiddle, side) {
    const banned = tav.me && tav.me.banned;
    const coins = shop.w && shop.uid === ACCT.uid() ? num(shop.w.coins) : '';
    // desktop: the three buttons, the open duels, then the fiddle
    const bar = side
      ? `<div class="tavicons">${fiddle || ''}</div>`
      : `<div class="tavbar"><button class="tavhere" ${reg(showHere)}><span class="live"></span><span class="tavcount">${hereText(hereCount())}</span></button>
        <button class="tavflt on tavcoins" aria-label="Your wallet" ${reg(showCrestFromTavern)}><span class="wbag">💰</span>🪙 <span class="tavcoinn">${coins}</span></button><button class="tavflt on tavinfo" aria-label="How the Tavern works" ${reg(tavInfo)}>ⓘ</button>${fiddle || ''}</div>`;
    const duels = `<div id="duelbox" class="duelbox">${duelBoxHtml(reg)}</div>`;
    // phones (Dec 9): no who's-here, wallet or info pills; (Dec 23) the three buttons, the open duels, then the chat
    return `${side ? `<div class="tavright">${duels}${bar}<button class="link tavhow" ${reg(tavInfo)}>ⓘ ${barTxt('How the Tavern works')}</button></div>` : duels}
      <div class="tavwrap"><div id="tavlist" class="tavlist"></div><button id="tavnew" class="tavnew hidden">New messages ↓</button></div>
      ${banned ? `<p class="muted tban">${barTxt('You can read the Tavern, but you can no longer post here.')}</p>`
        : `<div class="tavdock"><div id="tavat" class="tavat hidden" role="listbox" aria-label="Mention a player"></div><button class="tavmug" aria-label="${pour('Buy a Draught')}" title="${pour('Buy a Draught')}" ${reg(() => beerMenu())}>${myMugHtml()}</button>
          ${CK.box({ id: 'tavin', ph: side ? 'Say something' : barTxt('Message the Tavern'), sendId: 'tavsend', send: reg(tavernSend) })}</div>`}`;
  }
  function tavWire() {
    const box = $('#tavlist');
    box.onclick = tavClick;
    box.onscroll = () => { if (box.scrollHeight - box.scrollTop - box.clientHeight < 80) { const n = $('#tavnew'); if (n) n.classList.add('hidden'); } };
    const nw = $('#tavnew'); if (nw) nw.onclick = () => { box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' }); nw.classList.add('hidden'); };
    const hw = $('#tavwho'); if (hw) hw.onclick = e => { const t = e.target.closest('[data-u]'); if (t && t.dataset.u && t.dataset.u !== ACCT.uid()) tavernWho(t.dataset.u, t.dataset.n, null); else if (t) showProfile(t.dataset.u); };
    const db = $('#duelbox'); if (db) db.onclick = e => { const t = e.target.closest('[data-u]'); if (t && t.dataset.u) tavernWho(t.dataset.u, t.dataset.n, null); };
    tavernDraw(true); CK.pin(box);
    const i = $('#tavin'); if (i) { CK.wire(i, { key: 'tav', send: tavernPost, keydown: atKey, input: () => { tavTyping(i); atLook(); } }); i.onclick = atLook; i.onfocus = tavFollow; i.onblur = () => { atClose(); setTimeout(tavFollow, 50); }; }
    // tapping a name keeps the keyboard up (chat.js does the same for Send)
    const ap = $('#tavat'); if (ap) { atClose(); ap.onmousedown = e => e.preventDefault(); ap.onclick = e => { const b = e.target.closest('[data-k]'); if (b) atPick(+b.dataset.k); }; }
    if (signedIn() && CR) loadWallet().then(w => document.querySelectorAll('.tavcoinn').forEach(el => { el.textContent = num(w.coins); }), () => { }).then(() => duelPaint());
    beerLoad();
  }
  // On the page the room fills the screen: a bar at the top (Home, the name, who's here), the chat in the middle,
  // and the message bar pinned at the bottom, which rides up with the phone's keyboard (tavFit).
  function renderTavern() {
    // someone is typing and the room is the same: freshen what's around the box and leave the box alone, or the phone's
    // keyboard drops (Dec 22)
    const sig = [ACCT.uid(), desk(), !!(tav.me && tav.me.banned)].join();
    if (tav.sig === sig && $('.tavroom') && $('#tavin') && document.activeElement === $('#tavin')) { tavernCount(); duelPaint(true); tavernDraw(); return; }
    tav.sig = sig;
    handlers = [];
    const top = n => signedIn() ? `<div class="tavtop solo"><button class="tavhome tavback" ${on(() => goTab('games'))}>← Games</button><div class="tavmidt"><h1 class="tavttl">${barTxt('The Tavern')}</h1><button class="tavhn" aria-label="Who's online" ${on(showHere)}><i></i><span class="tavcount">${hereText(hereCount())}</span></button></div><span class="tavtopr">${tavMusicBtn()}</span></div>`
      : `<div class="tavtop"><button class="tavhome" ${on(() => setPage(null))}>← Home</button><h1 class="tavttl">${barTxt('The Tavern')}</h1>${n || '<span></span>'}</div>`;
    if (!signedIn()) {
      $('#app').innerHTML = `<div class="lobby library tavern tavroom">${top()}
        <p class="muted">${ACCT.enabled && !ACCT.ready ? 'One moment…' : 'Sign in to pull up a stool.'}</p>${ACCT.ready ? `<button class="btn" ${on(openTavern)}>Sign in</button>` : ''}</div>`;
      return;
    }
    tav.sheet = false;
    if (!tav.feed) tavernStart(); else { tavernRoom(); if (!tav.tracked) tavernTrack(true); }
    $('#app').innerHTML = desk()
      ? `<div class="lobby library tavern tavroom tavdesk"><div class="tavcols"><aside class="tavside"><h4>Online now <span class="tavwhon">${hereCount() || ''}</span></h4><div id="tavwho" class="tavwho">${hereRows()}</div></aside><div class="tavmid">${tavBodyHtml(on, tavMusicBtn(), true)}</div></div></div>`
      : `<div class="lobby library tavern tavroom">${top()}${tavBodyHtml(on)}</div>`;
    withNav();
    tavWire();
    tavFit();
    tavKeepAsks();
  }
  // the fiddle in the Tavern's top bar: music on or off (music.js plays the three tunes in turn; no track picking)
  const bandIco = () => cosmic() ? '🎸' : '🎻'; // the same tunes in both bars
  const bandSays = m => cosmic() ? (m ? '🎸 The band plugs in.' : '🎸 The band takes a break.') : m ? '🎻 The fiddler strikes up a tune.' : '🎻 The fiddler rests his bow.';
  function tavMusicBtn() {
    if (!window.Music) return '<span></span>';
    const m = Music.isOn();
    const arc = arcadeOk() ? `<button class="tavmus tavarc" aria-label="Visit the Arcade" title="The Arcade" ${on(tavArcade)}><img class="emo" src="emoji/arcade-cabinet.webp?v=${VER}" alt="" draggable="false"></button>` : '';
    return `<button class="tavmus${m ? ' on' : ''}" aria-pressed="${m}" aria-label="${m ? 'Stop the music' : 'Play some music'}" ${on(tavMusicToggle)}>${bandIco()}</button>${arc}`;
  }
  // the Arcade: the first tap on a device, the Tavern Keep says what is back there; after that it goes straight in
  function tavArcade() {
    if (store.get('pkm-arcade-seen') === 1) return goArcade();
    store.set('pkm-arcade-seen', 1);
    openSheet(`<h3>${cheers()} ${barTxt('The Tavern Keep')}</h3>
      <p>The back room has machines, traveler. A coin buys a credit, and the best scores win a trophy.</p>
      <div class="pair"><button class="btn" ${son(() => goArcade())}>🕹️ To the Arcade</button><button class="btn ghost" ${son(closeSheet)}>Not now</button></div>`);
  }
  // the first time someone walks into the Tavern (on this device), the Tavern Keep offers a tune. Asked once only;
  // after that the fiddle at the top is the way to change it. Saying aye is a tap, so the phone lets the music start.
  function tavKeepAsks() {
    if (!window.Music || sheetOpen()) return;
    let asked = true;
    try { asked = !!(localStorage.getItem('pkm-music-asked') || localStorage.getItem('pkm-music')); } catch (e) { }
    if (asked) return;
    try { localStorage.setItem('pkm-music-asked', '1'); } catch (e) { }
    const pick = yes => { closeSheet(); if (yes !== Music.isOn()) tavMusicToggle(); else if (!yes) toast(cosmic() ? '🎸 Tap the guitar up top whenever you want the band.' : '🎻 Tap the fiddle up top whenever ye fancy a tune.'); };
    openSheet(`<h3>${cheers()} ${barTxt('The Tavern Keep')}</h3>
      <p>Welcome, traveler! Pull up a stool and warm thy bones. Would ye like a melody while ye drink?</p>
      <div class="pair"><button class="btn" ${son(() => pick(true))}>Aye, a tune!</button><button class="btn ghost" ${son(() => pick(false))}>Nay, quiet</button></div>
      <p class="muted"><small>Change it anytime with the ${bandIco()} at the top of ${barTxt('the Tavern')}.</small></p>`);
  }
  function tavMusicToggle() {
    const m = Music.toggle();
    document.querySelectorAll('.tavmus:not(.tavarc)').forEach(b => { b.classList.toggle('on', m); b.setAttribute('aria-pressed', m); b.setAttribute('aria-label', m ? 'Stop the music' : 'Play some music'); });
    toast(bandSays(m));
  }
  // keep the room exactly over what's visible, so the message bar sits right above the keyboard. The room is pinned
  // (style.css) at the visible area's top (--tavy) and is as tall as it (--tavh): an iPhone sometimes slides the
  // visible area down the page for the keyboard instead of shrinking it, and the room now follows it there too.
  // The listeners are added once and stay for the whole visit (they used to switch off for good after you left).
  function tavFit() {
    const vv = window.visualViewport;
    if (!tav.fit) {
      tav.fit = () => {
        const root = document.documentElement;
        if (app.page !== 'tavern' || app.mode || !$('.tavroom')) { root.style.removeProperty('--tavh'); root.style.removeProperty('--tavy'); return; }
        const typing = document.activeElement === $('#tavin');
        const h = Math.min(vv ? vv.height : innerHeight, innerHeight), y = vv ? Math.max(0, vv.offsetTop) : 0;
        root.style.setProperty('--tavh', Math.round(h) + 'px');
        root.style.setProperty('--tavy', Math.round(typing ? y : 0) + 'px');
        if (!typing && window.scrollY) window.scrollTo(0, 0);
        const box = $('#tavlist'); if (box && typing) box.scrollTop = box.scrollHeight;
      };
      if (vv) { vv.addEventListener('resize', tav.fit); vv.addEventListener('scroll', tav.fit); }
      addEventListener('resize', tav.fit);
    }
    tav.fit();
  }
  // follow the keyboard as it slides up or down, in case the phone only reports its size partway through
  function tavFollow() {
    if (!tav.fit) return;
    const end = Date.now() + 700;
    const step = () => { tav.fit(); if (Date.now() < end) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  // the Tavern over a game, from the in-game menu: the game keeps going underneath, and closing drops you back on the board
  function openTavernSheet() {
    if (!signedIn() || !app.mode) return;
    tav.sheet = true;
    const side = document.querySelector('#app .dtav'); if (side && app.view) side.outerHTML = deskSide(app.view); // one chat box on screen at a time
    if (!tav.feed) tavernStart(); else { tavernRoom(); tavernTrack(true); }
    openSheet(`<div class="tavern tsheet"><div class="tshead"><h3>${barTxt('The Tavern')}</h3><button class="tsx" aria-label="Back to the game" ${son(closeSheet)}>✕</button></div>${tavBodyHtml(son)}</div>`);
    tavWire();
    // gone once no panel is open any more (a profile or a choice opened from here keeps it going), or the game is left
    clearInterval(tav.sheetTm);
    tav.sheetTm = setInterval(() => { if (!sheetOpen() || !app.mode) { clearInterval(tav.sheetTm); tav.sheet = false; if (miniTavOn()) { tavernTrack(false); render(); } else tavernStop(); } }, 700);
  }
  // after a choice made from the Tavern panel, come back to it
  function tavBack() { if (tav.sheet && app.mode) openTavernSheet(); else closeSheet(); }
  // the coin count in the Tavern opens your crest, where coins are spent (from the page; over a game it's just the count)
  function showCrestFromTavern() {
    showWallet(tav.sheet && app.mode ? openTavernSheet : null);
  }


  // ---------- beers (section 17 of schema.sql) ----------
  const VER = ((document.querySelector('script[src*="app.js?v="]') || {}).src || '').split('v=')[1] || '0'; // this build's number, for the mug files
  // A beer costs 1 coin, for yourself or anyone. It drains over 30 minutes and shows beside the drinker's name in
  // the Tavern, on their profile and at the top of a game. Two at once at most ("double fisting"). The mugs are
  // the game's own 🍺 (Fluent Emoji) in layers, with the beer recolored for each one (emoji/beer/): the mug, the
  // beer (cut off at its level), and the head of foam, which fades with the first sips.
  const { BEERS, BEER_SUITS, COCOAS, NYE, NYE_ROWS, NYE_DRINKS } = window.MOTLEY_BEERS; // 52 on tap, 13 to a suit; and the hot chocolates (beers.js)
  // While the Christmas deck is dealt the Tavern pours holiday drinks instead of beer (Dec 15): the menu, the buttons and their
  // words. It works just like a beer. What someone is already holding keeps its own name and look, and favorite draughts are
  // kept for when the beers come back. pour(t) turns "draught" into "holiday drink" in a line of screen text.
  function cocoaTime() { return E.season() === 'xmas' && !cosmic(); } // the Space Bar keeps its own menu at Christmas
  function pour(t) { return cosmic() ? t.replace(/draught/g, 'drink').replace(/Draught/g, 'Drink').replace(/🍺/g, '🍸') : cocoaTime() ? t.replace(/draughts/g, 'holiday drinks').replace(/Draughts/g, 'Holiday drinks').replace(/draught/g, 'holiday drink').replace(/Draught/g, 'Holiday Drink').replace(/🍺/g, '🎄') : t; }
  // New Year's Eve 2026 (Ruston, Dec 31): the open bar, one night only. Every drink is free and twelve more are on the menu (NYE in beers.js,
  // nye_time() in the database, which has the last word on the price).
  const openBar = () => { const t = Date.now(); return t >= Date.parse(NYE.from) && t < Date.parse(NYE.to); };
  const cost = n => openBar() ? 'Free tonight' : `🪙 ${n}`; // what n drinks cost, on a button
  const isNye = id => String(id || '').startsWith('ny_');
  const isCocoa = id => !!(beerOf(id) || {}).top;
  // the drink shown on a button: their favorite draught, or in the season the last hot chocolate you ordered (the first one for anyone else)
  function usualOf(uid, other) { if (cosmic()) return barSeen(favOf(uid)) || (other ? 'greentini' : 'lasertini'); if (!cocoaTime()) return favOf(uid) || (other ? 'stout' : 'ipa'); const c = !other && store.get('pkm-cocoa'); return isCocoa(c) ? c : 'hc_classic'; }
  const BEER_MS = 30 * 6e4;
  // The Space Bar has 52 drinks of its own (space.js), in four kinds of glass. They are ordered at the Space Bar only, for anyone (cosmic).
  const TAPS = BEERS.concat(SB.SPACE_DRINKS, NYE_DRINKS);
  const beerOf = id => TAPS.find(b => b.id === id) || COCOAS.find(b => b.id === id); // holiday drinks: Christmas only (cocoaTime)
  // at the Space Bar a Tavern drink is seen as the martini of the same card: a Nottingham Stout (A♠) is a Laser Martini (A♦), a holiday
  // drink goes by its number. Only what this screen shows; the drink itself, and what everyone else sees, stays what was poured.
  function barSeen(id) {
    const b = cosmic() && beerOf(id); if (!b || b.bar === 'space' || isNye(id)) return id;
    const rk = b.suit === 'X' ? ({ 1: 'A', 11: 'J', 12: 'Q' })[b.rank] || b.rank : b.rank;
    return SB.SPACE_DRINKS.find(d => d.suit === 'D' && d.rank === rk).id;
  }
  const barOf = id => (beerOf(id) || {}).bar || 'tavern';
  const barSuits = bar => bar === 'space' ? SB.SPACE_SECTIONS : BEER_SUITS;
  const drinkIco = d => { const id = barSeen(d); return isNye(id) ? '🥂' : barOf(id) === 'space' ? SB.SPACE_SECTIONS.find(s => s.suit === beerOf(id).suit).icon : isCocoa(id) ? '🎄' : '🍺'; };
  const canOrder = id => !!beerOf(id) && (barOf(id) !== 'space' || cosmic()) && (!isNye(id) || openBar());
  const GLASSES = { mock: [7.6, 21.6], whis: [17.9, 27], mart: [9.6, 19.4], flut: [6.2, 19.4] }; // where the drink starts and ends in each glass, of 32
  const cheers = () => cosmic() ? '🍸' : '🍻';
  const aBeer = n => /^[aeiou]/i.test(n || '') ? 'an' : 'a';
  const beerName = id => (beerOf(barSeen(id)) || { name: pour('draught') }).name;
  const beers = { list: [], at: 0, busy: null, tm: 0 };
  // every beer still in someone's hand (anyone signed in can see them), fetched at most once a minute unless forced
  function beerLoad(force) {
    if (!signedIn() || !ACCT.beers) return Promise.resolve(beers.list);
    if (!force && Date.now() - beers.at < 6e4) return Promise.resolve(beers.list);
    if (beers.busy) return beers.busy;
    return (beers.busy = ACCT.beers().then(list => {
      beers.busy = null; beers.at = Date.now();
      const was = JSON.stringify(beers.list); beers.list = list || [];
      if (was !== JSON.stringify(beers.list)) { glog.at = 0; beerPaint(true); } // a new pour: the game log looks again too
      return beers.list;
    }, () => { beers.busy = null; beers.at = Date.now(); return beers.list; }));
  }
  const beerLevel = b => Math.max(0, 1 - (Date.now() - Date.parse(b.created_at)) / BEER_MS);
  function beerHeld(uid) { return beers.list.filter(b => b.holder === uid && beerLevel(b) > 0).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)).slice(-2); }
  const beerMins = b => Math.max(1, Math.ceil((BEER_MS - (Date.now() - Date.parse(b.created_at))) / 6e4));
  function mugHtml(beer, l, h) {
    beer = barSeen(beerOf(beer) ? beer : 'ipa');
    const sd = beerOf(beer), gl = sd && (sd.glass || (sd.bar === 'space' && SB.SPACE_SECTIONS.find(s => s.suit === sd.suit).glass)), at = GLASSES[gl];
    if (at) { // a Space Bar or New Year's glass: the empty glass, the drink cut off at its level, the ice (it sinks), then the straw or olive in front
      const im = (n, st) => `<img src="emoji/beer/${n}.webp?v=${VER}"${st ? ` style="${st}"` : ''} alt="">`, low = (1 - l) * (at[1] - at[0]);
      return `<span class="mug gl-${gl}" style="width:${h}px;height:${h}px${sd.glow && l > 0 ? `;filter:drop-shadow(0 0 4px ${sd.glow}cc)` : ''}">${im(gl + '-back')}${l > 0 ? im('beer-' + sd.id, `clip-path:inset(${((at[0] + low) / 32 * 100).toFixed(1)}% 0 0 0)`) : ''}${gl === 'whis' ? im('whis-ice', `transform:translateY(${(low / 32 * 100).toFixed(1)}%)`) : ''}${im(gl + '-front')}</span>`;
    }
    const d = beerOf(beer) || {}, y = 9 + (1 - l) * 19, f = Math.max(0, Math.min(1, (l - .82) / .18)).toFixed(2), src = n => `emoji/beer/${n}.webp?v=${VER}`;
    const band = l > .03 && f < 1 ? `<i class="mband" style="top:${((y - .3) / 32 * 100).toFixed(1)}%${d.glow ? ';background:' + d.pal[3] : ''}"></i>` : '';
    if (d.top) return `<span class="mug" style="width:${h}px;height:${h}px"><img src="${src('glass')}" alt="">` // a hot chocolate: the topping floats down with the level
      + (l > 0 ? `<img src="${src('beer-' + d.id)}" style="clip-path:inset(${(y / 32 * 100).toFixed(1)}% 0 0 0)" alt=""><img src="${src('top-' + d.top)}" style="transform:translateY(${((y - 9) / 32 * 100).toFixed(1)}%)" alt="">` : '')
      + `<img src="${src('shine')}" alt=""></span>`;
    const glow = d.glow && l > 0 ? `;filter:drop-shadow(0 0 4px ${d.glow}cc)` : '';
    return `<span class="mug" style="width:${h}px;height:${h}px${glow}"><img src="${src('foam-back')}" style="opacity:${f}" alt=""><img src="${src('glass')}" alt="">`
      + (l > 0 ? `<img src="${src('beer-' + (d.id || 'ipa'))}" style="clip-path:inset(${(y / 32 * 100).toFixed(1)}% 0 0 0)" alt="">` : '')
      + `${band}<img src="${src('foam-top')}" style="opacity:${f}" alt=""><img src="${src('shine')}" alt=""></span>`;
  }
  // The mugs in a player's hands: a status icon beside their name, nothing more (Dec 8). Empty when they hold none.
  function beerChip(uid, h) {
    const held = uid ? beerHeld(uid) : [];
    if (!held.length) return '';
    return `<span class="bmugs" data-bu="${esc(uid)}" data-bh="${h}" title="${esc(held.map(b => beerName(b.beer)).join(' and '))}">${held.map(b => mugHtml(b.beer, beerLevel(b), h)).join('')}</span>`;
  }
  // your beer button in the Tavern: what's in your hands, or an empty mug with a + to order
  function myMugHtml() {
    const held = beerHeld(ACCT.uid());
    return held.length ? held.map(b => mugHtml(b.beer, beerLevel(b), held.length === 2 ? 26 : 32)).join('') + (held.length < 2 ? '<i class="mplus">+</i>' : '')
      : mugHtml(cocoaTime() ? 'hc_classic' : 'ipa', 0, 32) + '<i class="mplus">+</i>';
  }
  // ---------- beers in the game log (Dec 8) ----------
  // A beer either player of a game orders for themselves or buys the other, after the game began, gets a line in
  // that game's log: "🍺 Dru bought Ruswood a Nottingham Stout". Beers from anyone else stay out. The line is only
  // shown in the log, never saved into the game, so the engine, the bots and the turn history never see it.
  // Placement: a turn's last line carries its time (logAt), so a beer goes just before the last line of the turn
  // it was poured in, or at the end while that turn is still going. The beers table clears a day after a pour, so
  // each device keeps the lines it has seen for that game (localStorage, by game id).
  const glog = { gid: null, list: [], at: 0, busy: false };
  const glogKey = gid => 'pkm-glbeers-' + gid;
  function glogStart(v) {
    const m = v.meta || {};
    return m.at || (app.mode === 'cloud' && cloud.row && Date.parse(cloud.row.created_at)) || (v.logAt || []).find(Boolean) || Date.now();
  }
  function glogLoad(v) {
    const m = v.meta, u = m && m.uids;
    if (!ACCT.enabled || !signedIn() || !ACCT.gameBeers || !m || !m.gid || !u || !u[0] || !u[1] || u[0] === u[1]) return;
    if (glog.gid !== m.gid) {
      glog.gid = m.gid; glog.at = 0;
      try { glog.list = JSON.parse(localStorage.getItem(glogKey(m.gid)) || '[]'); } catch (e) { glog.list = []; }
    }
    if (glog.busy || Date.now() - glog.at < 30000) return;
    glog.busy = true; const gid = m.gid;
    ACCT.gameBeers(u.slice(0, 2), glogStart(v)).then(rows => {
      glog.busy = false; glog.at = Date.now();
      if (glog.gid !== gid) return;
      const seen = new Set(glog.list.map(b => b.id)), add = rows.filter(b => !seen.has(b.id));
      if (!add.length) return;
      glog.list = glog.list.concat(add.map(b => ({ id: b.id, holder: b.holder, beer: b.beer, by: b.bought_by, t: Date.parse(b.created_at) }))).sort((a, b) => a.t - b.t);
      try { localStorage.setItem(glogKey(gid), JSON.stringify(glog.list)); } catch (e) { }
      if (app.view && app.view.meta && app.view.meta.gid === gid && !sheetOpen()) render();
      else if (sheetOpen() && document.querySelector('#sheet .logfull')) showLog();
    }, () => { glog.busy = false; glog.at = Date.now(); });
  }
  function glogText(v, b) {
    const u = v.meta.uids, nm = id => { const k = u.indexOf(id); return k >= 0 && v.players[k] ? v.players[k].name : 'Someone'; };
    const n = beerName(b.beer), a = aBeer(n);
    if (b.round) return b.round === '*' ? `${cheers()} ${nm(b.by)} bought a round` : `${isCocoa(barSeen(b.beer)) ? '🎄' : cheers()} ${nm(b.by)} bought a round of ${n}`;
    return b.holder === b.by ? `${drinkIco(b.beer)} ${nm(b.by)} ordered ${a} ${n}` : `${drinkIco(b.beer)} ${nm(b.by)} bought ${nm(b.holder)} ${a} ${n}`;
  }
  // the log as rows: { l: text, at: time or 0, beer: true for a beer line }
  function logItems(v) {
    const at = v.logAt || [], rows = v.log.map((l, i) => ({ l, at: at[i] || 0 }));
    glogLoad(v);
    if (!v.meta || glog.gid !== v.meta.gid || !glog.list.length) return rows;
    const u = v.meta.uids, start = glogStart(v);
    const mine = glog.list.filter(b => b.t >= start && u.includes(b.holder) && u.includes(b.by)).map(b => Object.assign({}, b)); // copies: a round is marked on these only
    if (!mine.length) return rows;
    const ins = rows.map(() => []), tail = [];
    for (let i = 0; i < mine.length; i++) {
      const b = mine[i], n = mine[i + 1];
      if (n && n.by === b.by && n.holder !== b.holder && n.t - b.t < 120000 && !b.round) mine.splice(i + 1, 1), b.round = n.beer === b.beer ? b.beer : '*';
    }
    for (const b of mine) {
      const k = rows.findIndex(r => r.at && r.at > b.t);
      (k < 0 ? tail : ins[k]).push({ l: glogText(v, b), at: b.t, beer: true });
    }
    const out = [];
    rows.forEach((r, i) => { out.push(...ins[i], r); });
    return out.concat(tail);
  }
  // after buying a beer, look again right away (the game screen or the Tavern over it)
  function glogPoke() { glog.at = 0; if (app.view && app.mode) glogLoad(app.view); }
  // the other player's pours show up within about half a minute, even when no move is made
  setInterval(() => { if (app.mode && app.view && document.visibilityState !== 'hidden') glogLoad(app.view); }, 30000);
  // the beers drain on screen: every few seconds the mugs showing are redrawn (nothing else moves)
  function beerPaint(all) {
    document.querySelectorAll('.bmugs[data-bu]').forEach(el => { const t = document.createElement('span'); t.innerHTML = beerChip(el.dataset.bu, +el.dataset.bh); el.replaceWith(t.firstChild || document.createTextNode('')); });
    document.querySelectorAll('.tavmug').forEach(el => { el.innerHTML = myMugHtml(); });
    if (all) { tavernDraw(); if (app.mode && !sheetOpen()) render(); }
  }
  setInterval(() => { if (document.visibilityState !== 'hidden' && document.querySelector('.bmugs, .tavmug')) beerPaint(); }, 10000);

  // ---------- favorite beer (Dec 8): picked on your profile, shown there, and first on the menu ----------
  function favOf(uid) {
    if (!uid) return null;
    const f = uid === ACCT.uid() ? ACCT.profile && ACCT.profile.fav_beer
      : (tav.crest[uid] && tav.crest[uid].fav_beer) || (app.rec && app.rec.id === uid && app.rec.fav_beer);
    return beerOf(f) ? f : null;
  }
  // the favorite row on a profile: yours opens the menu to change it, someone else's buys them one
  function favRow(p, reg, back) { // back: where the drink menu returns to (Customize)
    const mine = p.id === ACCT.uid(), f = barSeen(mine ? favOf(p.id) : (beerOf(p.fav_beer) ? p.fav_beer : null));
    if (!f && !mine) return '';
    const b = beerOf(f);
    if (!signedIn()) return `<div class="favrow">${mugHtml(f, 1, 30)}<span><small>Favorite ${barOf(f) === 'space' ? 'drink' : 'draught'}</small><b>${esc(b.name)}</b></span></div>`;
    return `<button class="favrow" ${reg(() => mine ? beerMenu({ uid: p.id, name: p.username, fav: true, back }) : beerMenu(canOrder(f) ? { uid: p.id, name: p.username, pick: f, usual: f } : { uid: p.id, name: p.username }))}>
      ${f ? mugHtml(f, 1, 30) : mugHtml('ipa', 0, 30)}<span><small>Favorite ${barOf(f) === 'space' ? 'drink' : 'draught'}</small><b>${f ? esc(b.name) : 'Pick your favorite'}</b></span>
      <em>${mine ? (f ? 'Change' : 'Pick') : canOrder(f) ? `Buy ${cocoaTime() ? 'a drink' : 'one'} ${openBar() ? '· free' : '🪙 1'}` : '🛸 Cantina'}</em></button>`;
  }

  // ---------- the beer menu: 52 on tap ----------
  // One menu for every way in: ordering for yourself, buying someone a round, browsing from the Tavern, or
  // picking your favorite. One long list in four sections, one per suit, 13 beers each. The tabs stay on top and
  // scroll to a section, and light up as you scroll past one (Dec 29). Tapping a mug only picks it;
  // the button at the bottom pours it (1 coin) or saves it as your favorite, so a stray tap never spends a coin.
  // o: { uid, name, fav (picking a favorite), pick (a beer to start on) }
  const bm = { o: null, pick: null, suit: 'S', to: 0 };
  function beerBar(uid, name) { beerMenu({ uid, name }); } // the old way in
  // what a draught is for, at the top of the menu (Dec 29): just for fun, and gone in 30 minutes. The mugs are the drink on the menu.
  function beerWhy(id) {
    return `<div class="bmwhy"><p><b>All cheer, no damage.</b> ${pour('A draught')} is just for fun and never changes the game.</p>
      <div class="bmclock">${[[1, 'Poured'], [.5, '15 min'], [0, '30 min']].map(([l, t]) => `<span>${mugHtml(id, l, 40)}<small>${t}</small></span>`).join('')}</div>
      <p class="bmtis">’Tis but a short-lived festivity.</p></div>`;
  }
  function beerMenu(o) {
    if (!signedIn()) return;
    o = Object.assign({ uid: ACCT.uid(), name: ACCT.profile.username }, o);
    if (!o.fav && !o.house && beerHeld(o.uid).length >= 2) return beerFull(o.uid, o.name);
    if (o.round && beerHeld(ACCT.uid()).length >= 2) return beerFull(ACCT.uid(), ACCT.profile.username);
    const me = o.uid === ACCT.uid(), their = barSeen(o.usual || favOf(o.uid)), usual = canOrder(their) ? their : null;
    if (!o.fav && cocoaTime()) return cocoaMenu(o, me);
    // which bar: the one you are in
    const bar = cosmic() ? 'space' : 'tavern';
    const SECT = barSuits(bar), onTap = bar === 'space' ? SB.SPACE_DRINKS : BEERS;
    bm.o = o; bm.bar = bar; bm.pick = [o.pick, usual].find(x => x && barOf(x) === bar) || null;
    bm.suit = SECT[0].suit; // the menu opens at the top, on the first section
    const sym = s => E.SUIT_SYM[s], nye = openBar() && !o.fav; // the open bar's own section, above the four suits. Not when picking a favorite
    if (nye) bm.suit = 'N';
    const head = o.house ? houseHead(o.house) : o.fav ? bar === 'space' ? 'Pick your favorite. It shows on your profile and sits first on the menu.' : 'Pick thy favorite. It shows on your profile and sits first on the menu.'
      : o.round ? `A round for you and ${esc(o.name)}: the same pour for both. ${cost(2)}, and the game log says who bought it.`
      : me ? (beerHeld(o.uid).length ? 'One hand free. Pick a second pour.' : '')
      : `A round for ${esc(o.name)}. ${cost(1)}, and ${barTxt('the Tavern')} sees who bought it.`;
    const tile = b => `<button class="btile${b.id === bm.pick ? ' on' : ''}" data-b="${b.id}" data-suit="${b.suit}" ${son(() => bmPick(b.id))}>
        ${isNye(b.id) ? '' : `<span class="brank s${b.suit}">${b.rank}${sym(b.suit)}</span>`}${b.id === usual ? '<span class="bfav">★</span>' : ''}${mugHtml(b.id, 1, 40)}<span class="btn2">${esc(b.name)}</span></button>`;
    const party = nye ? `<div class="bmcat nyehead" data-suit="N"><b>New Year’s Eve</b><small>One night only</small></div>
      ${NYE_ROWS.map(([g, t]) => `<p class="nyerow">${t}</p><div class="bgrid nye">${NYE_DRINKS.filter(b => b.glass === g).map(tile).join('')}</div>`).join('')}` : '';
    openSheet(`<div class="bmenu${bar === 'space' ? ' bmspace' : ''}">
      <div class="bmhead"><h3>${bar === 'space' ? '🛸 The Cantina' : nye ? '🍺 The Tavern Bar' : '🍺 52 on Tap'}</h3>${o.fav ? '' : `<span class="barcoins"><span class="wbag">💰</span>🪙 <span class="bmcoins">${shop.w && shop.uid === ACCT.uid() ? num(shop.w.coins) : '…'}</span></span>`}</div>
      ${nye ? '<p class="openbar"><b>🥂 Open bar!</b> Every drink is free until 3 AM Central.</p>' : ''}
      ${o.fav ? '' : beerWhy(nye ? 'ny_peasant' : their || 'ipa')}
      ${head ? `<p class="bmsub">${head}</p>` : ''}
      <div class="bmtabs${nye ? ' five' : ''}">${nye ? `<button class="bmtab sN on" data-suit="N" ${son(() => bmSuit('N'))}><b>🥂</b>2027</button>` : ''}${SECT.map(s => `<button class="bmtab s${s.suit}${s.suit === bm.suit ? ' on' : ''}" data-suit="${s.suit}" ${son(() => bmSuit(s.suit))}><b>${sym(s.suit)}</b>${esc(s.short)}</button>`).join('')}</div>
      ${party}${SECT.map(s => `<p class="bmcat" data-suit="${s.suit}">${esc(s.name)}</p><div class="bgrid">${onTap.filter(b => b.suit === s.suit).map(tile).join('')}</div>`).join('')}
      <div class="bmfoot"><div id="bmsel" class="bmsel"></div>
        <div class="bmbtns"><button class="btn ghost" ${son(() => (o.back || tavBack)())}>${o.back ? 'Back' : 'Not now'}</button><button id="bmgo" class="btn" ${son(bmGo)}></button></div>
        <div id="ferr" class="ferr"></div></div></div>`);
    bmFoot();
    const pan = document.querySelector('#sheet .sheet-panel'); pan.scrollTop = 0; pan.onscroll = bmSpy;
    const mtok = sheetTok;
    if (!o.fav || !shop.w) loadWallet(true).then(w => { document.querySelectorAll('.bmcoins').forEach(el => { el.textContent = num(w.coins); }); }, () => { });
    beerLoad(true);
    // someone else's usual, when we don't know it yet
    if (!me && !usual && ACCT.crests && !tav.crestAsk.has(o.uid)) {
      const tok = sheetTok; tav.crestAsk.add(o.uid);
      ACCT.crests([o.uid]).then(ps => {
        ps.forEach(p => { tav.crest[p.id] = p; });
        const f = barSeen(favOf(o.uid));
        if (tok !== sheetTok || !f || barOf(f) !== bar || !canOrder(f)) return;
        const t = document.querySelector(`.btile[data-b="${f}"]`); if (t) { t.insertAdjacentHTML('afterbegin', '<span class="bfav">★</span>'); if (!bm.pick) bmPick(f); }
      }, () => { });
    }
  }
  // the hot chocolate menu: every one of them on a single screen, no tabs. The same footer and buttons as the beers.
  function cocoaMenu(o, me) {
    bm.o = o; bm.pick = me || o.round ? usualOf(ACCT.uid()) : null;
    const head = o.house ? houseHead(o.house) : o.round ? `One for you, one for ${esc(o.name)}. 🪙 2` : me ? (beerHeld(o.uid).length ? 'One hand free. Pick a second mug.' : 'Warm thy hands. 🪙 1 a mug.') : `A mug for ${esc(o.name)}. 🪙 1`;
    openSheet(`<div class="bmenu cocoa">
      <div class="bmhead"><h3>🎄 Holiday Cheer</h3><span class="barcoins"><span class="wbag">💰</span>🪙 <span class="bmcoins">${shop.w && shop.uid === ACCT.uid() ? num(shop.w.coins) : '…'}</span></span></div>
      <p class="bmsub">${head}</p>
      <div class="bgrid all">${COCOAS.map(b => `<button class="btile${b.id === bm.pick ? ' on' : ''}" data-b="${b.id}" ${son(() => bmPick(b.id))}><span class="brank">${b.rank}</span>${mugHtml(b.id, 1, 38)}<span class="btn2">${esc(b.name)}</span></button>`).join('')}</div>
      <div class="bmfoot"><div id="bmsel" class="bmsel"></div>
        <div class="bmbtns"><button class="btn ghost" ${son(tavBack)}>Not now</button><button id="bmgo" class="btn" ${son(bmGo)}></button></div>
        <div id="ferr" class="ferr"></div></div></div>`);
    bmFoot();
    loadWallet(true).then(w => document.querySelectorAll('.bmcoins').forEach(el => { el.textContent = num(w.coins); }), () => { });
    beerLoad(true);
  }
  // a tab: scroll to its section
  function bmSuit(s) {
    const pan = document.querySelector('#sheet .sheet-panel'), c = document.querySelector(`.bmcat[data-suit="${s}"]`), tabs = document.querySelector('.bmtabs');
    if (!c || !tabs) return;
    bmTab(s); bm.to = Date.now() + 700; // the tab tapped stays lit while the list scrolls to it
    const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    pan.scrollTo({ top: pan.scrollTop + c.getBoundingClientRect().top - pan.getBoundingClientRect().top - tabs.offsetHeight, behavior: still ? 'auto' : 'smooth' });
  }
  function bmTab(s) { bm.suit = s; document.querySelectorAll('.bmtab').forEach(t => t.classList.toggle('on', t.dataset.suit === s)); }
  // scrolling by hand: light the tab of the section at the top, or the last one at the very end
  function bmSpy() {
    const tabs = document.querySelector('.bmtabs'), cats = [...document.querySelectorAll('.bmcat[data-suit]')];
    if (!tabs || !cats.length || Date.now() < bm.to) return;
    const pan = document.querySelector('#sheet .sheet-panel'), y = tabs.getBoundingClientRect().bottom + 40;
    const at = pan.scrollTop + pan.clientHeight >= pan.scrollHeight - 4 && pan.scrollTop > 4 ? cats[cats.length - 1] : cats.filter(c => c.getBoundingClientRect().top <= y).pop() || cats[0];
    if (at.dataset.suit !== bm.suit) bmTab(at.dataset.suit);
  }
  function bmPick(id) {
    bm.pick = id;
    document.querySelectorAll('.btile').forEach(t => t.classList.toggle('on', t.dataset.b === id));
    bmFoot();
  }
  // the bottom of the menu: the beer picked, its line, and the one button
  function bmFoot() {
    const b = beerOf(bm.pick), sel = $('#bmsel'), go = $('#bmgo'), o = bm.o;
    if (!sel || !go) return;
    sel.innerHTML = b ? `${mugHtml(b.id, 1, 44)}<span><b>${esc(b.name)}</b><small>${esc(b.note)}</small></span>` : `<span class="muted">Tap a ${bm.bar === 'space' ? 'glass' : 'mug'} to pick it.</span>`;
    go.disabled = !b || (o.fav && b.id === favOf(o.uid));
    go.innerHTML = o.fav ? (b && b.id === favOf(o.uid) ? '★ Your favorite' : '★ Make it my favorite') : o.house ? (o.house.tab ? `Open the tab <small>up to 🪙 ${num(o.house.tab)}</small>` : `Pour the round <small>${cost(num(o.house.max))}</small>`) : o.round ? `Pour the round <small>${cost(2)}</small>` : `Pour it <small>${cost(1)}</small>`;
  }
  function bmGo(e) {
    const b = beerOf(bm.pick), o = bm.o; if (!b || !o) return;
    const btn = e && e.target.closest('button');
    if (o.fav) {
      if (btn) btn.disabled = true;
      return ACCT.setFavBeer(b.id).then(() => { SFX.play('good'); toast(`${b.name}: ${b.bar === 'space' ? 'your' : 'thy'} favorite.`); if (o.back) o.back(); else closeSheet(); if (app.page === 'you' && !app.mode) render(); },
        err => { if (btn) btn.disabled = false; const f = $('#ferr'); if (f) f.textContent = err.message; });
    }
    if (b.top) store.set('pkm-cocoa', b.id);
    if (o.house) return buyHouse(o.house, b, btn);
    if (o.round) return buyRound(o.uid, o.name, b, btn);
    buyBeer(o.uid, o.name, b, btn);
  }
  // a round: the same beer for your opponent, then for you (🪙 1 each). If the second pour fails, say so plainly.
  async function buyRound(uid, name, b, btn) {
    if (beers.buying) return;
    const f = $('#ferr'), say = m => { if (f) f.textContent = m; else toast(m); };
    if (shop.w && shop.uid === ACCT.uid() && shop.w.coins < 2 && !openBar()) return say('A round is 🪙 2, and you have ' + num(shop.w.coins) + '.');
    beers.buying = true; if (btn) btn.disabled = true;
    let res;
    try { res = await ACCT.buyBeer(uid, b.id); }
    catch (e) {
      beers.buying = false; if (btn) btn.disabled = false;
      if (/hands are full/i.test(e.message || '')) return beerLoad(true).then(() => beerFull(uid, name));
      return say(e.message);
    }
    try { res = await ACCT.buyBeer(ACCT.uid(), b.id); }
    catch (e) {
      beers.buying = false;
      if (shop.w && shop.uid === ACCT.uid()) shop.w.coins = res.coins;
      toast(`${name} got ${aBeer(b.name)} ${b.name}, but yours didn't pour: ${e.message}`);
      closeSheet(); glogPoke(); beerLoad(true); return;
    }
    beers.buying = false;
    if (shop.w && shop.uid === ACCT.uid()) shop.w.coins = res.coins;
    document.querySelectorAll('.tavcoinn').forEach(el => { el.textContent = num(res.coins); });
    SFX.play('good');
    toast(`${b.top ? '🎄' : cheers()} A round of ${b.name} for you and ${name}!`);
    closeSheet(); glogPoke(); beerLoad(true);
  }
  // ---------- a round for the whole Tavern (Dec 16, section 33 of schema.sql) ----------
  // Everyone on the Tavern page now, or an open tab that also pours for whoever walks in, up to a limit. The sheet asks which,
  // then the menu picks the drink. house: { max } drinks now, or { tab } the limit of a tab.
  const TAB_SIZES = [5, 10, 20];
  function houseBtn() { return `<button class="bmusual bmhouse" ${son(houseSheet)}><span class="bmhico">${cheers()}</span><span><small>For everyone</small><b>${barTxt('Buy the Tavern a round')}</b></span></button>`; }
  function houseHead(h) { return h.tab ? `One for everyone here and whoever walks in next, for a day. Up to ${num(h.tab)} drinks, 🪙 1 as each is poured.` : `One for everyone in ${barTxt('the Tavern')} now: ${num(h.max)} drink${h.max === 1 ? '' : 's'}. ${cost(num(h.max))}`; }
  async function houseSheet() {
    openSheet(`<h3>${cheers()} ${barTxt('A round for the Tavern')}</h3><p class="muted">Counting heads…</p>`);
    const tok = sheetTok; let w;
    try { w = await ACCT.roundLook(); } catch (e) { if (tok === sheetTok) { toast(e.message); tavBack(); } return; }
    if (tok !== sheetTok) return;
    if (shop.w && shop.uid === ACCT.uid()) shop.w.coins = w.coins;
    const t = w.tab, free = openBar(), short = n => !free && w.coins < n, go = house => son(() => beerMenu({ house }));
    const now = !w.others ? barTxt('Nobody else is in the Tavern right now') : !w.pours ? 'Every hand is full right now' : `${num(w.pours)} drink${w.pours === 1 ? '' : 's'}, you included if you have a free hand · ${cost(num(w.pours))}${short(w.pours) ? ' · not enough coins' : ''}`;
    openSheet(`<h3>${cheers()} ${barTxt('A round for the Tavern')}</h3><p>${free ? 'It is an open bar tonight: the round is free.' : `🪙 1 a drink. You have 🪙 ${num(w.coins)}.`} Pick the round, then the drink.</p>
      <button class="opt" ${!w.others || !w.pours || short(w.pours) ? 'disabled' : go({ max: w.pours })}>Everyone here now<small>${now}</small></button>
      ${t ? `<p><b>Your tab is open:</b> ${esc(beerName(t.beer))}, ${num(t.poured)} of ${num(t.cap)} poured.</p><button class="opt" ${son(houseClose)}>Close my tab<small>No more drinks are poured on it</small></button>`
        : free ? '' : `<p>Or open a tab: everyone here, and whoever walks in over the next day. You pay as each drink is poured.</p>
      ${TAB_SIZES.map(n => `<button class="opt" ${short(n) ? 'disabled' : go({ tab: n })}>Open a tab for ${n} drinks<small>Up to 🪙 ${n}${short(n) ? ' · not enough coins' : ''}</small></button>`).join('')}`}
      <button class="btn ghost" ${son(tavBack)}>Not now</button>`);
  }
  function houseClose() { ACCT.closeTab().then(() => { toast('Your tab is closed.'); tavBack(); }, e => toast(e.message)); }
  function buyHouse(h, b, btn) {
    if (beers.buying) return; beers.buying = true;
    if (btn) btn.disabled = true;
    ACCT.buyHouse(b.id, h.max || 0, h.tab || 0).then(res => {
      beers.buying = false;
      if (shop.w && shop.uid === ACCT.uid()) shop.w.coins = res.coins;
      document.querySelectorAll('.tavcoinn').forEach(el => { el.textContent = num(res.coins); });
      SFX.play('good');
      const p = `${num(res.n)} drink${res.n === 1 ? '' : 's'} poured`;
      toast(h.tab ? (res.tab ? `${cheers()} Your tab is open. ${p} so far.` : `${cheers()} ${p}. That was the whole tab!`) : `${cheers()} ${barTxt('A round for the Tavern')}! ${p}.`);
      tavBack(); beerLoad(true);
    }, e => {
      beers.buying = false; if (btn) btn.disabled = false;
      const f = $('#ferr'); if (f) f.textContent = e.message; else toast(e.message);
    });
  }
  // a mug tapped at the top of a game (Dec 29): what it is, how long it lasts, and that it is just for fun
  function mugSheet(uid) {
    const held = beerHeld(uid), v = app.view, u = v && v.meta && v.meta.uids, me = uid === ACCT.uid();
    if (!held.length) return showProfile(uid);
    const k = u ? u.indexOf(uid) : -1, name = me ? ACCT.profile.username : k >= 0 && v.players[k] ? v.players[k].name : 'Someone';
    openSheet(`<div class="mugsheet"><h3>${me ? 'In your hand' + (held.length > 1 ? 's' : '') : `${esc(name)} is ${held.length > 1 ? 'double fisting' : 'having a drink'}`}</h3>
      ${held.map(b => { const m = beerMins(b); return `<div class="bmsel">${mugHtml(b.beer, beerLevel(b), 48)}<span><b>${esc(beerName(b.beer))}</b><small>About ${m} minute${m === 1 ? '' : 's'} left</small></span></div>`; }).join('')}
      <p>Just for fun. It doesn’t change the game.</p>
      ${held.length < 2 && signedIn() ? `<button class="btn" ${son(() => beerMenu({ uid, name }))}>${me ? 'Pour another' : `Buy ${esc(name)} another`} <small>${cost(1)}</small></button>` : ''}
      ${me ? '' : `<button class="btn alt" ${son(() => showProfile(uid))}>See profile</button>`}
      <button class="btn ghost" ${son(closeSheet)}>Back to the game</button></div>`);
  }
  // Two at once at most: asking for a third gets this, not the menu
  function beerFull(uid, name) {
    const me = uid === ACCT.uid(), held = beerHeld(uid);
    const soon = held.length ? Math.min(...held.map(beerMins)) : 1;
    openSheet(`<div class="bfull"><div class="bfullmugs">${held.map(b => mugHtml(b.beer, beerLevel(b), 64)).join('')}</div>
      <h3>${me ? 'Both hands are full!' : `${esc(name)} is double fisting`}</h3>
      <p>${me ? 'Thou hast but two hands. Two mugs at once is the limit, even for a Brute.' : `Two mugs at once is the limit, and ${esc(name)} has both hands full.`}</p>
      <p class="muted">${me ? 'A hand frees up' : 'They’ll have a free hand'} in about ${soon} min.</p>
      ${me ? houseBtn() : ''}
      <button class="btn" ${son(tavBack)}>${me ? 'Cheers' : 'Fair enough'}</button></div>`);
  }
  function buyBeer(uid, name, b, btn) {
    if (beers.buying) return; beers.buying = true;
    if (btn) btn.disabled = true;
    ACCT.buyBeer(uid, b.id).then(res => {
      beers.buying = false;
      if (shop.w && shop.uid === ACCT.uid()) shop.w.coins = res.coins;
      document.querySelectorAll('.tavcoinn').forEach(el => { el.textContent = num(res.coins); });
      SFX.play('good');
      const two = beerHeld(uid).length === 1;
      toast(uid === ACCT.uid() ? (two ? `Double fisting! ${b.name} in the other hand.` : `Cheers! ${aBeer(b.name) === 'an' ? 'An' : 'A'} ${b.name} for thee.`) : `You bought ${name} ${aBeer(b.name)} ${b.name}.`);
      tavBack();
      glogPoke();
      beerLoad(true);
    }, e => {
      beers.buying = false; if (btn) btn.disabled = false;
      if (/hands are full/i.test(e.message || '')) return beerLoad(true).then(() => beerFull(uid, name));
      const f = $('#ferr'); if (f) f.textContent = e.message; else toast(e.message);
    });
  }

  // ---------- Tavern duels: matchmaking ----------
  // A player throws down the gauntlet: an open duel that anyone in the Tavern can take up. Taking it up
  // makes a saved game for the two of them at once (section 15 of schema.sql). Everyone signed in hears the duels live.
  // A duel is ranked when it is the pair's first game today and a friendly otherwise: the board says which.
  // Since Dec 29 a gauntlet stays down a full day and no Regular takes it up, so the challenger is often away when somebody
  // does: they get a notification (mention-push), and the game is under Your games. Until Dec 29 the challenger said yes or no first.
  const DUEL_MIN = 24 * 60, GAUNT_LIVELY = 180; // minutes a gauntlet stays down; seconds its row looks busy before it settles
  const duel = { list: [], feed: null, feedFor: null, busy: false, again: false, tm: 0, sending: false, open: false };
  const duelSeenKey = () => 'pkm-duelseen-' + (ACCT.uid() || '');
  function duelSeen(id) { return (store.get(duelSeenKey()) || []).includes(id); }
  function duelSee(id) { const v = (store.get(duelSeenKey()) || []).filter(x => x !== id); v.push(id); store.set(duelSeenKey(), v.slice(-30)); }
  function duelLeft(d) { return DUEL_MIN * 6e4 - (Date.now() - Date.parse(d.created_at)); }
  function duelOpen(d) { return !d.game && duelLeft(d) > 0; }
  function duelLeftText(d) { const m = Math.max(1, Math.ceil(duelLeft(d) / 6e4)); return m > 90 ? `${Math.round(m / 60)} hr left` : `${m} min left`; }
  // gauntlets I could take up right now: not my own, no game going between us, not refused, not from
  // someone I muted. Their number is on Find a Battle and on the Tavern tab, and makes the Tavern button glow (Ruston, Dec 29)
  function duelsFree() { const me = ACCT.uid(), m = muted(); return signedIn() ? duel.list.filter(d => duelOpen(d) && d.host !== me && (!d.block || d.block === 'week') && !m.includes(d.host)) : []; }
  function duelsWaiting() { return duelsFree().length; }
  function myDuel() { const me = ACCT.uid(); return duel.list.find(d => duelOpen(d) && d.host === me) || null; }
  // listen while signed in; a different account starts over
  function duelWatch() {
    const me = signedIn() ? ACCT.uid() : null;
    if (duel.feedFor === me) return;
    if (duel.feed) { try { ACCT.dropChannel(duel.feed); } catch (e) { } }
    Object.assign(duel, { feed: null, feedFor: me, list: [] });
    if (!me || !ACCT.duelFeed) return;
    duel.feed = ACCT.duelFeed(() => duelLoad(250));
    duelLoad();
  }
  // fetch the board, one call at a time (a change heard during a fetch fetches again after it)
  function duelLoad(wait) {
    clearTimeout(duel.tm);
    if (wait) { duel.tm = setTimeout(() => duelLoad(), wait); return; }
    if (!signedIn() || !ACCT.duels) return;
    if (duel.busy) { duel.again = true; return; }
    duel.busy = true; const uid = ACCT.uid();
    ACCT.duels().then(list => {
      duel.busy = false;
      if (ACCT.uid() !== uid) return;
      duel.list = Array.isArray(list) ? list : []; duelReact(); duelPaint();
      if (duel.again) { duel.again = false; duelLoad(); }
    }, () => { duel.busy = false; if (duel.again) { duel.again = false; duelLoad(1500); } });
  }
  // backstop for a missed live change: every 30 seconds
  setInterval(() => { if (signedIn() && duel.feed && document.visibilityState !== 'hidden') duelLoad(); }, 30000);
  // what changed for me: a gauntlet of mine was taken up, or I took one up. Either way the game is on (Ruston, Dec 29: no yes or no first)
  function duelReact() {
    const me = ACCT.uid();
    for (const d of duel.list) {
      if (!d.game || duelSeen(d.id)) continue;
      duelSee(d.id);
      if (app.mode === 'cloud' && cloud.id === d.game) continue; // already at it, from a notification
      // mine: told whenever the board still has it (an hour). Theirs: only if I just did it, not something from another device
      if (d.host === me) duelTaken(d); else if (d.taker === me && Date.now() - Date.parse(d.answered_at || d.asked_at) < 6e4) duelBegin(d);
    }
  }
  // someone took up my gauntlet: a sheet says so wherever I am, so nobody is pulled out of what they are doing
  function duelTaken(d) {
    SFX.play('good'); loadGames(true);
    const p = tav.crest[d.taker] || { id: d.taker, username: d.taker_name };
    openSheet(`<div class="duelask"><h3>⚔️ ${esc(d.taker_name)} takes up thy gauntlet!</h3>
      <div class="dcrest">${crestOf(p, 64)}</div>
      <p>The duel is on: ${esc(gameName(d))}. It's under Your games too.</p>
      <button class="btn" ${son(() => { closeSheet(); app.name = ACCT.profile.username; openGame(d.game); })}>⚔️ To arms!</button>
      <button class="btn ghost" ${son(closeSheet)}>Later</button></div>`);
  }
  // I took one up: straight in, unless I am in the middle of another game
  function duelBegin(d) {
    SFX.play('good'); loadGames(true);
    if (app.mode && !(tav.sheet && sheetOpen())) {
      openSheet(`<h3>⚔️ Your duel with ${esc(d.host_name)} is on!</h3><p>It's waiting under Your games.</p>
        <button class="btn" ${son(() => { closeSheet(); openGame(d.game); })}>To the duel</button>
        <button class="btn ghost" ${son(closeSheet)}>Later</button>`);
    } else { toast(`To arms! You face ${d.host_name}.`); closeSheet(); app.name = ACCT.profile.username; openGame(d.game); }
  }
  function duelThrowSheet() {
    const back = () => { if (tav.sheet && app.mode) openTavernSheet(); else closeSheet(); };
    if (myDuel()) { back(); toast('Your gauntlet is already down.'); if (!app.mode && app.page !== 'tavern') openTavern(); return; } // one at a time
    const go = btn => submitForm(btn, async () => { await ACCT.duelThrow(curTeams(), curDeck()); toast('Your gauntlet is down until this time tomorrow.'); back(); duelLoad(); if (!app.mode && app.page !== 'tavern') openTavern(); });
    openSheet(`<h3>🧤 Throw down the gauntlet</h3>
      <p>This is how you get matched with someone else in the community who is looking for a match too. The game starts as soon as someone accepts.</p>
      <p class="step">Game mode</p>${teamsPicker(son, duelThrowSheet)}
      ${deckPicker(duelThrowSheet)}
      <div id="ferr" class="ferr"></div>
      <button class="btn" ${son(e => go(e.target.closest('button')))}>Find a Match</button>
      <button class="btn ghost" ${son(back)}>Back</button>`);
  }
  function duelTake(d) {
    if (duel.sending) return; duel.sending = true;
    ACCT.duelAsk(d.id).then(() => { duel.sending = false; duel.open = false; if (ACCT.duelPush) ACCT.duelPush(d.id); duelLoad(); },
      e => { duel.sending = false; toast(e.message); duelLoad(); });
  }
  function duelWithdraw(d) { ACCT.duelWithdraw(d.id).then(() => { toast('Gauntlet picked back up.'); duelLoad(); }, e => toast(e.message)); }
  // my gauntlet while nobody has taken it up (Dec 16): a search with a running timer, so it never looks idle
  const GAUNT_SAY = ['Seeking a rival', 'Asking around', 'Glove is down', 'Eyeing the bar', 'Calling a duel']; // short: one line beside the clock on a computer
  function gauntSecs(d) { return Math.max(0, Math.floor((Date.now() - Date.parse(d.created_at)) / 1000)); }
  function gauntClock(d) { const s = gauntSecs(d); if (s >= 3600) return `${Math.floor(s / 3600)}h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}m`; return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  const gauntStill = d => gauntSecs(d) >= GAUNT_LIVELY; // after a few minutes the row stops moving: it may lie there all day
  function gauntSay(d) { return gauntStill(d) ? 'Your gauntlet is down' : GAUNT_SAY[Math.floor(gauntSecs(d) / 6) % GAUNT_SAY.length]; }
  function gauntNote(d) { return duelLeftText(d); }
  function gauntTick() {
    const el = $('#duelbox .gsearch'), d = el && myDuel(); if (!d) return;
    const put = (q, t) => { const x = el.querySelector(q); if (x && x.textContent !== t) x.textContent = t; };
    el.classList.toggle('still', gauntStill(d)); put('.gclock', gauntClock(d)); put('.gsay', gauntSay(d)); put('.gnote', gauntNote(d));
  }
  setInterval(gauntTick, 1000);
  // the Tavern's one button: find a battle (Ruston, Dec 30). Draughts are the mug left of the message box, the Mint is on the You tab,
  // and the Arcade's cabinet button sits at the far right of the top, right of the fiddle (Dec 31).
  function tavActs(reg) {
    const img = f => `<img class="pcoins" src="emoji/${f}.webp?v=${VER}" alt="">`, n = duelsWaiting(), drop = duelsFree().length > 0;
    const fight = drop || !(tav.me && tav.me.banned); // someone banned can't throw a gauntlet, only take one up
    // Find a Battle: a drop-down of the gauntlets there are, with their number on it. With none it goes straight to throwing one down
    if (!drop) duel.open = false;
    const battle = drop ? () => { duel.open = !duel.open; duelPaint(true); } : duelThrowSheet;
    const more = drop ? ` aria-expanded="${duel.open}" aria-label="Find a Battle, ${n} ${n === 1 ? 'gauntlet' : 'gauntlets'} down"` : '', bub = n ? `<i class="tbub">${n > 9 ? '9+' : n}</i>` : '', say = `Find a Battle${drop ? '<i class="tchev" aria-hidden="true"></i>' : ''}`;
    const list = duel.open ? battleDrop(reg) : '';
    const b = (cls, pic, l, go, x) => `<button class="tavact ${cls}"${x || ''} ${reg(go)}>${pic}<span>${l}</span></button>`, arc = false; // the Arcade's button is up by the fiddle (tavMusicBtn)
    return `<div class="tavacts">${fight ? b('battle' + (arc ? '' : ' wide'), `<span class="tpic">${img('beer/gauntlet')}${bub}</span>`, say, battle, more) : ''}${arc ? b('arcade', img('arcade-cabinet'), 'Visit Arcade', tavArcade) : ''}${list}</div>`;
  }
  // the drop-down under Find a Battle: every gauntlet I could take up, then throwing down my own
  function battleDrop(reg) {
    const rows = duelsFree().map(d => `<div class="drow"><span class="tcrest" data-u="${esc(d.host)}" data-n="${esc(d.host_name)}">${tavCrest(d.host, d.host_name)}</span>
        <span class="dtxt"><b class="tname" data-u="${esc(d.host)}" data-n="${esc(d.host_name)}">${esc(d.host_name)}</b><small>${esc(gameName(d))} · ${duelLeftText(d)}</small></span><span class="dact">${duelAct(d, reg)}</span></div>`).join('');
    const mine = myDuel() || (tav.me && tav.me.banned) ? '' : `<button class="dbtn gthrow" ${reg(() => { duel.open = false; duelPaint(true); duelThrowSheet(); })}>Throw down your own gauntlet</button>`;
    return `<div class="gdrop"><div class="gdrows">${rows}</div>${mine}</div>`;
  }
  // a tap anywhere else, or Escape, closes it
  document.addEventListener('click', e => { if (duel.open && !e.target.closest('.gdrop, .tavact.battle, #sheet:not(:has(.tsheet))')) { duel.open = false; duelPaint(true); } });
  document.addEventListener('keydown', e => { if (duel.open && e.key === 'Escape') { duel.open = false; duelPaint(true); } });
  // what I can do about someone else's gauntlet: take it up, or why not
  function duelAct(d, reg) {
    return d.block && d.block !== 'week' ? `<button class="dbtn" disabled>${d.block === 'busy' ? 'Game going' : 'Refused'}</button>`
      : (rk => `<button class="dbtn go${rk ? ' rk' : ''}" title="${rk ? 'Ranked duel' : 'Friendly duel'}" ${reg(() => duelTake(d))}>${rk ? trophyIco() : ''}Accept</button>`)(d.block !== 'week'); // the trophy marks a ranked duel (Dec 9)
  }
  // the Games tab: gauntlets thrown down by my friends and foes, and nobody else's (Ruston, Dec 29)
  function gauntRows() {
    const me = ACCT.uid(), m = muted();
    const l = signedIn() ? duel.list.filter(d => duelOpen(d) && d.host !== me && !m.includes(d.host) && frConnected(d.host)) : [];
    return l.length ? `<div class="gsec"><h4>Gauntlets down<span class="gcount">${l.length}</span></h4>${l.map(d => `<div class="opt grow wrow"><span>${(KIND[(frRow(d.host) || {}).kind] || KIND.friend)[0]} ${esc(d.host_name)}<small>${esc(gameName(d))} · ${d.block === 'week' ? 'Friendly' : '🏆 Ranked'} · ${duelLeftText(d)}</small></span>
      <span class="wact">${duelAct(d, on)}</span></div>`).join('')}</div>` : '';
  }
  // the strip above the Tavern chat: the buttons (everyone else's gauntlets drop down from the first) and my own gauntlet while it is down
  function duelBoxHtml(reg) {
    if (!signedIn()) return '';
    reg = reg || (tav.sheet && app.mode ? son : on);
    const mine = myDuel();
    let own = '';
    if (mine) own = `<div class="drow mine gsearch${gauntStill(mine) ? ' still' : ''}"><span class="gradar" aria-hidden="true"><i></i><i></i><i></i><img src="emoji/beer/gauntlet.webp?v=${VER}" alt=""></span>
      <span class="dtxt"><b><span class="gsay">${gauntSay(mine)}</span><span class="gdots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></b><small>${esc(gameName(mine))} · <span class="gnote">${gauntNote(mine)}</span></small></span>
      <span class="dact"><span class="gclock" role="timer" aria-label="Time searching">${gauntClock(mine)}</span><button class="dbtn" ${reg(() => duelWithdraw(mine))}>Pick it up</button></span></div>`;
    return tavActs(reg) + own;
  }
  // ---------- the poker room (Dec 21, 2026): Motley Poker tables ----------
  // Shown to players the feature 'motley_poker' is open to (featOk): everyone, unless it is closed in the database. The Play menu opens the
  // room: the open tables, who is at them, an empty chair to take or a table to watch, and opening one of your own, where you
  // choose how many chairs it has and whether Tavern Regulars may sit there. The table is its own page, /poker/.
  const POKER = 'motley_poker', prm = { list: null, at: 0, busy: false, size: 4, regs: true, err: '' };
  // Closed since Dec 30, 2026, like the Arcade. The poker hands and the draw trade are rules of the card game and stay.
  const POKER_OPEN = false;
  const pokerOn = () => POKER_OPEN && featOk(POKER) && !!ACCT.pokerList, inRoom = () => !!$('#pokroom');
  function loadPoker(force) {
    if (!pokerOn() || prm.busy || (!force && Date.now() - prm.at < 4000)) return;
    prm.busy = true; prm.at = Date.now();
    ACCT.pokerList().then(l => { prm.list = l; prm.err = ''; }, e => { prm.err = e.message; }).then(() => { prm.busy = false; const o = $('#playpok'); if (o) o.innerHTML = pokerOpt(); const r = $('#pokroom'); if (r) { const h = pokerTables(); if (r.dataset.sig !== prm.sig) { r.innerHTML = h; r.dataset.sig = prm.sig; } } });
  }
  setInterval(() => { if (pokerOn() && document.visibilityState !== 'hidden' && sheetOpen() && (inRoom() || ($('#playpok') && Date.now() - prm.at > 20000))) loadPoker(); }, 5000);
  const chairsLeft = t => t.size - t.seats.filter(s => s.seat != null).length, regIn = t => t.seats.some(s => s.regular);
  // the poker tables' place in the Play menu (Ruston, Dec 29; in the Tavern before that). It fills in the tables once the list arrives (loadPoker)
  function pokerOpt() {
    const l = prm.list || [], open = l.filter(t => chairsLeft(t) > 0).length, mine = l.some(t => t.mine);
    return `<b><img class="gico" src="emoji/coin-stack.webp?v=${VER}" alt=""> ${mine ? 'Back to your poker table' : 'Open a Poker Table'}</b><small>${mine ? 'You have a chair' : `Play live with up to 3 other players${open ? `. ${open} table${open === 1 ? ' has' : 's have'} an empty chair` : ''}`}</small>`;
  }
  function pokerFromPlay() { const mine = (prm.list || []).find(t => t.mine); if (mine) goPoker(mine.id); else showPoker(); }
  function goPoker(id, sit) {
    if (app.mode === 'cloud' && (cloud.saving || cloud.dirty)) toast('Saving your move…');
    try { sessionStorage.setItem('pkm-poker-look', JSON.stringify([curCards(), curFelt()])); } catch (e) { }
    location.href = `poker/?t=${id}${sit ? '&sit=1' : ''}`;
  }
  const pokerH = []; // the room redraws by itself, so its buttons are looked up here instead of piling up in the sheet's own list
  function pokerTables() {
    pokerH.length = 0; const me = ACCT.uid(), b = (cls, label, f) => { pokerH.push(f); return `<button class="dbtn ${cls}" data-p="${pokerH.length - 1}">${label}</button>`; };
    const l = (prm.list || []).slice().sort((x, y) => y.mine - x.mine || (chairsLeft(y) > 0) - (chairsLeft(x) > 0)), seated = l.some(t => t.mine);
    prm.sig = JSON.stringify([l, prm.err]);
    if (prm.err) return `<p class="muted">${esc(prm.err)}</p>`; if (!prm.list) return '<p class="muted">Looking round the room…</p>'; if (!l.length) return '<p class="muted">No tables yet. Open the first one.</p>';
    return l.map(t => { const n = chairsLeft(t), at = t.seats.filter(s => s.seat != null), sit = !seated && (n > 0 || regIn(t));
      return `<div class="ptable ${t.mine ? 'mine' : ''}"><div class="pchairs">${at.map(s => `<span class="${s.user === me ? 'me' : ''}">${s.regular ? '🏮 ' : ''}${esc(s.name)}</span>`).join('')}${'<span class="none">Empty</span>'.repeat(Math.max(0, n))}</div>
        <div class="pfoot"><small>${t.hand ? `Hand ${t.hand}` : 'Waiting to start'} · ${t.regulars ? 'Regulars welcome' : 'No Regulars'}</small><span class="dact">${t.mine ? b('go', 'Go back', () => goPoker(t.id)) : `${b('', 'Watch', () => goPoker(t.id))}${sit ? b('go', 'Sit down', () => goPoker(t.id, true)) : ''}`}</span></div></div>`; }).join('');
  }
  function showPoker() {
    openSheet(`<h3>♠ The poker room</h3><p>Two Players each, a pot in the middle, and the last one standing takes it. A hand costs 5 coins at most.</p>
      <div id="pokroom">${pokerTables()}</div><button class="btn" ${son(pokerNew)}>Open a table</button><button class="btn ghost" ${son(showNewDuel)}>Back</button>`);
    const r = $('#pokroom'); r.dataset.sig = prm.sig; r.onclick = e => { const t = e.target.closest('[data-p]'); if (t && pokerH[+t.dataset.p]) { e.stopPropagation(); pokerH[+t.dataset.p](); } }; loadPoker(true);
  }
  function pokerNew() {
    const mine = (prm.list || []).find(t => t.mine); if (mine) return goPoker(mine.id);
    const o = (on, label, sub, f) => `<button class="opt ${on ? 'on' : ''}" aria-pressed="${on}" ${son(() => { f(); pokerNew(); })}>${label}${sub ? `<small>${sub}</small>` : ''}</button>`;
    openSheet(`<h3>Open a table</h3><h4 class="phead">Chairs</h4><div class="psizes">${[2, 3, 4].map(n => o(prm.size === n, n, '', () => { prm.size = n; })).join('')}</div>
      <h4 class="phead">Tavern Regulars</h4>${o(prm.regs, '🏮 Allowed', 'One sits down after 2 minutes if there is still an empty chair, and gives it up when a player wants it', () => { prm.regs = true; })}${o(!prm.regs, 'Players only', 'You wait until someone joins you', () => { prm.regs = false; })}
      <p class="muted">Coins are only at stake when two or more players are in the hand.</p>
      <button class="btn" ${son(e => submitForm(e.target.closest('button'), async () => { const t = await ACCT.pokerOpen(prm.size, prm.regs); goPoker(t.id); }))}>Open the table</button><div id="ferr" class="ferr"></div><button class="btn ghost" ${son(showPoker)}>Back</button>`);
  }

  // redraw the strip only when something on it changed, so a button never moves under a finger for nothing
  function duelSig() {
    const me = ACCT.uid();
    return JSON.stringify([me, duel.open, muted(), !!(tav.me && tav.me.banned), duel.list.filter(d => duelOpen(d)).map(d => [d.id, d.block, d.host === me ? 0 : duelLeftText(d), d.teams, d.deck, frConnected(d.host)])]);
  }
  function duelPaint(force) {
    const box = $('#duelbox'), sig = duelSig();
    if (box && (force || box.dataset.sig !== sig || !box.innerHTML)) { box.innerHTML = duelBoxHtml(); box.dataset.sig = sig; }
    const gb = $('#gaunts'); if (gb && (force || gb.dataset.sig !== sig)) { gb.innerHTML = gauntRows(); gb.dataset.sig = sig; }
    tavernCount(); // the Tavern button glows, or stops
    tavernCrests();
  }
  // ---------- the bar (Dec 9): the beer button at the top right of a game, where the ☰ menu used to be ----------
  // Your mug (or a full one of your usual) on the button. It opens the bar: a beer for you, one for your opponent,
  // or a round for both (🪙 2, the same pour each). Below the beers: your other games, then Rules · Settings ·
  // Forfeit (or Leave). Games, the Tavern, Ranks and You are on the tab bar of the game screen.
  function barIco() {
    if (!signedIn()) return pour('<span class="barmug">🍺</span>');
    const held = beerHeld(ACCT.uid()), b = held[held.length - 1];
    return `<span class="barmug">${b ? mugHtml(b.beer, beerLevel(b), 30) : mugHtml(usualOf(ACCT.uid()), 1, 30)}</span>`;
  }
  // the other player of this game, when they have an account that isn't yours
  function barOpp() {
    const v = app.view, u = v && v.meta && v.meta.uids, me = ACCT.uid(), id = u && u[1 - app.seat];
    if (!id || id === me) return null;
    return { uid: id, name: (v.players && v.players[1 - app.seat] && v.players[1 - app.seat].name) || 'them' };
  }
  function barBeers() {
    if (!signedIn()) return pour('<p class="muted">Sign in to order draughts. ' + (openBar() ? 'Free tonight.' : '🪙 1 each.') + '</p>');
    const me = ACCT.uid(), my = ACCT.profile.username, o = barOpp();
    const row = (ico, label, sub, fn) => `<button class="opt barrow" ${son(fn)}><span class="bric">${ico}</span><span class="brl">${label}<small>${sub}</small></span><b class="brc">${openBar() ? 'Free' : `🪙 ${label.startsWith('Buy a round') ? 2 : 1}`}</b></button>`;
    return `<div class="barlist">
      ${row(mugHtml(usualOf(me), 1, 34), pour('A draught for you'), beerHeld(me).length ? 'One hand free' : 'Drains over 30 minutes', () => beerMenu({ uid: me, name: my }))}
      ${o ? row(mugHtml(usualOf(o.uid, 1), 1, 34), `Buy ${esc(o.name)} ${pour('a draught')}`, 'They see it by their name', () => beerMenu({ uid: o.uid, name: o.name }))
        + row(`<span class="brrnd">${mugHtml(usualOf(me), 1, 30)}${mugHtml(usualOf(o.uid, 1), 1, 30)}</span>`, 'Buy a round', `One for you, one for ${esc(o.name)}`, () => beerMenu({ uid: o.uid, name: o.name, round: true }))
        : pour('<p class="muted barnote">Your opponent here has no account, so the draughts are just for you.</p>')}
      </div>`;
  }
  function showMenu() {
    loadGames(); // fresh list for the game switcher (re-draws this menu if it changed)
    if (signedIn()) { beerLoad(); loadWallet().then(w => document.querySelectorAll('.bmcoins').forEach(el => { el.textContent = num(w.coins); }), () => { }); }
    const saved = app.mode === 'cloud', live = app.view && app.view.phase !== 'over';
    openSheet(`<div class="bmhead barhead"><h3>${pour('🍺')} The Bar</h3>${signedIn() ? `<span class="barcoins"><span class="wbag">💰</span>🪙 <span class="bmcoins">${shop.w && shop.uid === ACCT.uid() ? num(shop.w.coins) : '…'}</span></span>` : ''}</div>
      ${barBeers()}
      ${switchHtml()}
      ${app.mode === 'host' ? `<p>Room ${esc(app.code)}. Friends join with this link:</p><input readonly value="${esc(shareUrl())}" onclick="this.select()"><button class="btn" ${son(shareLink)}>Share link</button>` : ''}
      <div class="barlinks"><button class="link" ${son(showRules)}>Rules</button><span>·</span><button class="link" ${son(showSettings)}>⚙️ Settings</button><span>·</span><button class="link" ${son(showFeedback)}>Feedback</button><span>·</span>
        ${app.guest ? `<button class="link" ${son(() => { closeSheet(); leave(); })}>Leave</button>` : saved || app.mode === 'cpu' ? (live ? `<button class="link forfeit" ${son(forfeitGame)}>Forfeit</button>` : `<button class="link" ${son(() => { closeSheet(); leave(); })}>Back to Games</button>`)
          : `<button class="link" ${son(() => { closeSheet(); leave(); })}>Leave game</button>`}</div>
      ${saved ? '<p class="muted barfoot">This game is saved. The Games tab below takes you to your other games; this one waits for you.</p>' : app.guest ? (live ? '<p class="muted barfoot">This battle is kept on this device, so you can leave and come back to it.</p>' : '') : app.mode === 'cpu' && live ? '<p class="muted barfoot">This game is kept on this device. The Games tab takes you out of it and you can pick it up later; Forfeit ends it.</p>' : ''}`);
    app.menuOpen = true;
  }
  function rulesHtml() {
    return `<p><b>Goal:</b> knock out all of your opponent's Players (5, or 3 in a Pick 3 game). A game ends after turn ${E.TURN_LIMIT} at the latest: the player with more Players left wins, then more HP left, then less time taken.</p>
      <p><b>Game modes:</b> whoever starts the game chooses. <b>Classic</b> deals each player 5 Players at random. <b>Pick 3</b> is a shorter game: you both choose your own 3 Players at the same time, then see each other's teams. You start with 2 Activity cards instead of 3. <b>Pick 5</b> is a full-length game where you both choose your own 5 Players the same way. If you both choose the same Player, the challenger's wears a second color. Every game starts you with 4 playing cards. In every mode, you each then secretly choose an Arena Player.</p>
      <p><b>Your turn:</b> tap Draw to draw 1 card. Make one card play: drag a playing card onto any of your Players to attach it for its pips, or discard a heart from your hand to heal one of them. Play any Activity cards (drag them onto their target, or onto the board). Retreat once if you like (a Teleport Scroll or the Red Mage's Teleport counts as that retreat). Then attack (which ends your turn), or end your turn. If you have nothing left to do, your turn ends on its own.</p>
      <p><b>Pips:</b> attached cards stay. An attack needing 15 (8♦) needs 15 total pips on that Player, with at least 8 in its class suit. Hearts count toward the total only. Card values: 2–10 face value, Jack 11, Queen 12, King 13, Ace 14. ♥ Classless Players have no class: their costs are a total only, and they have no weakness and no class bonus.</p>
      <p><b>Discard costs:</b> anything you pay by discarding is counted in whole cards, never points. Retreating costs 0 to 3 of the cards attached to your Arena Player, shown on its card. A few attacks, like Rend, also discard cards after they hit.</p>
      <p><b>Poker hands:</b> if the cards attached to a Player make a poker hand, its attacks that do damage hit harder. Four of a kind +${E.pokerOf('quads')}, suited run (3 in a row, one suit) +${E.pokerOf('sflush')}, three of a kind +${E.pokerOf('trips')}, run of 3 (3 in a row, any suits) +${E.pokerOf('run')}, pair +${E.pokerOf('pair')}. Only the best hand counts. Ace is high or low, and a plain flush earns nothing extra. A Player with a hand shows 🃏 on its card.</p>
      <p><b>Trading in a hand:</b> once per turn, tap Draw to discard a poker hand from the cards you are holding and draw new ones. A pair, a straight (3 in a row) or a flush (3 of one suit) draws 1 card. Three of a kind or a straight flush draws 2. Four of a kind draws 3. Nothing is wild here, hearts included.</p>
      <p><b>Classes:</b> ♠ Cunning beats ♣ Brute, ♣ Brute beats ♦ Magic, ♦ Magic beats ♠ Cunning. Hitting the class you beat does +${E.CLASS_BONUS}. Every Player shows its class suit in the top corner of its card.</p>
      ${spaceRulesHtml()}
      <p><b>Coin flips:</b> every flip is shown to both players before its result is applied.</p>
      <p><b>Healing:</b> discard a heart from your hand to heal one of your Players 10 for every pip. A 7 of hearts heals 70, and an Ace heals 140. That is your card play for the turn, so you can't attach a card too. Hearts already attached to a Player can't be used to heal.</p>
      <p><b>Hand:</b> you can hold at most ${E.HAND_LIMIT} playing cards. If your hand is full you don't draw, so play your cards. Activity cards don't count toward the limit.</p>
      <p><b>Other:</b> when one of your Players is knocked out you draw an Activity card, and you tap a Bench Player to send it in. The first player can't attack on turn 1, and Thieves' Glove can't be played on that first turn either.</p>
      <h3 class="rulesub">✨ Effects</h3>${effectRulesHtml()}
      <h3 class="rulesub">${trophyIco()}Rankings</h3>${rankRulesHtml()}
      <h3 class="rulesub">💰 Coins</h3>${coinRulesHtml()}`;
  }
  // every status effect a Player can carry, from the same list the card icons use (the hidden Booby Trap is left out)
  function effectRulesHtml() {
    const more = { infect: ' If an infected Player goes from the Arena to the Bench, the rest of its team is infected too, one time' };
    return `<p>An effect shows as an icon on the Player's card. Tap the icon, or hover over it, to read it.</p>
      <ul class="earn fx">${STATUS.filter(s => !['trap', 'rally', 'train'].includes(s[0])).map(s => { const i = s[2].indexOf(':'); return `<li>${s[1]} <b>${esc(xs(s[2].slice(0, i)))}:</b>${esc(xs(s[2].slice(i + 1)))}.${more[s[0]] ? esc(xs(more[s[0]])) + '.' : ''}</li>`; }).join('')}</ul>`;
  }
  function showRules() {
    openSheet(`<h3>How to play</h3>
      ${rulesHtml()}
      <button class="btn alt" ${son(showRoster)}>See all characters</button>
      <button class="btn alt" ${son(() => showRoster('activities'))}>See all Activity cards</button>
      <button class="btn ghost" ${son(closeSheet)}>Close</button>`);
  }
  // ---------- card library: every character and every Activity card ----------
  // Shown two ways: as its own page from the home screen (linkable: ?cards=characters or ?cards=activities),
  // and as a sheet during a game so nobody has to leave the table.
  // every Player in the game, grouped by class
  // space: list the Sci-fi deck. Left out, it is the deck of the game being played, else the one picked on the page (app.libDeck).
  function libSpace() { return app.mode && app.view ? !!app.view.space : app.libDeck === 'space'; }
  // one Player on the list. foot: something to say under it (a minted card says who made it)
  function rosterRow(d, ranks, foot) {
    return `<div class="atkd rost ${d.cls}"><div class="h"><span class="rname"><span class="rico">${d.icon}</span>${esc(d.name)}</span><span class="rright">${ranks && rankable(d.id) ? `<span class="rrank" data-c="${d.id}">${rankTag(d.id)}</span>` : ''}<span class="rhp">${d.hp} HP</span></span></div>
      <div class="cost">${suitSym(d.cls)} ${clsName(d)} · Retreat ${retreatText(d.retreat)}</div>
      ${d.ability ? `<div class="rabil"><b>Ability.</b> ${esc(d.ability)}</div>` : ''}
      ${d.attacks.map(a => `<div class="ratk"><div class="atop"><span><b>${esc(a.name)}</b>${affIcon(a)}</span><strong class="admg">${dmgText(a)}</strong></div>
        <div class="aneed">Needs ${costText(a, d.cls)}${a.text ? ' · ' + esc(a.text) : ''}</div></div>`).join('')}${foot || ''}</div>`;
  }
  // space, summer: which deck. Left out, it is the one of the game being played, else the one picked and whatever the month says.
  // sort: 'rank' lists them best first instead of by class
  function rosterHtml(ranks, space, summer, sort) {
    if (space == null) space = libSpace();
    if (summer == null) summer = !!space && (app.mode && app.view ? !!app.view.summer : summery());
    ranks = ranks && ACCT.enabled;
    const row = d => rosterRow(d, ranks), mot = !space && app.mode && app.view && app.view.motley;
    const xm = holiday() && !space, deck = space ? (summer ? E.SUMMER : E.SPACE) : mot ? E.poolFor(app.view) : xm ? E.poolFor({ xmas: true }) : E.REGULAR; // the deck being dealt right now
    const byRank = ranks && sort === 'rank';
    if (byRank) loadCardRanks();
    const place = p => { const r = crank.data && rankable(p.id) && crank.data.byId[p.id]; return r ? r.rank : 0; };
    const groups = byRank ? (() => {
      const on = deck.filter(place).sort((a, b) => place(a) - place(b)), off = deck.filter(p => !place(p)); // no number: the Christmas-only Players
      return [`<h4 class="rhead">Best to worst <small>by how often their team wins ranked games</small></h4>`, on.length ? on.map(row).join('') : `<p class="muted">${crank.data ? 'No ranked games with this deck yet.' : 'Loading the rankings…'}</p>`,
        off.length && crank.data ? `<h4 class="rhead">Not ranked (${off.length})</h4>${off.map(row).join('')}` : ''];
    })() : ['magic', 'brute', 'cunning'].map(c => {
      const list = deck.filter(p => p.cls === c);
      return `<h4 class="rhead">${suitSym(c)} ${clsIn(c, space)} (${list.length}) <small>${CL(c).beats ? 'beats ' + clsIn(CL(c).beats, space) : ''}</small></h4>${list.map(row).join('')}`;
    });
    const free = deck.filter(p => p.cls === 'royal');
    if (free.length && !byRank) groups.push(`<h4 class="rhead">♥ ${clsIn('royal', space)} (${free.length}) <small>no class bonus, no weakness</small></h4>${free.map(row).join('')}`);
    // In the Christmas season this lists the Christmas deck; the rest of the year, the Classic one.
    if (ranks) loadCardRanks();
    const list = ranks ? `<div class="rgroups">${sortHtml(byRank ? 'rank' : 'class')}${groups.join('')}</div>` : groups.join('');
    if (space) return `${summer ? sumIntro() : ''}${spaceRulesHtml(deck.length)}${list}`;
    if (mot) return `<p>🎭 <b>The Motley Deck</b> is made by players, with Classic Players filling in until there are enough. This game was dealt from these ${deck.length}.</p>${groups.join('')}`;
    return `${xm ? `<p>🎄 <b>Christmas is on through December 25.</b> ${Object.keys(E.DATA.SKINS.xmas.players).length} Players are in their Christmas clothes, and ${deck.length - E.REGULAR.length} Christmas Players have joined the deck. Everyone is back to normal on the 26th.</p>` : ''}<p>${deck.length} Players. You are dealt 5 at random in a Classic game, and you choose your own in a Pick 3 or Pick 5 game.</p>
      ${list}`;
  }
  // Class or Rank, at the top right of the cards (Ruston, Dec 23). It is part of the list, which paintRanks redraws, so its taps are caught here
  // and only the list is redrawn. Never during a game: no rankings there
  function sortHtml(by) {
    return `<div class="libsort" role="group" aria-label="Sort by"><span aria-hidden="true">Sort by</span><div>${[['class', 'Class'], ['rank', 'Rank']].map(([k, l]) => `<button type="button" class="${by === k ? 'on' : ''}" aria-pressed="${by === k}" data-sort="${k}">${l}</button>`).join('')}</div></div>`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('.libsort [data-sort]'), l = b && b.closest('.rlist'); if (!l) return;
    app.libSort = b.dataset.sort; l.outerHTML = libraryBody('characters', true);
    const f = $(`.libsort [data-sort="${app.libSort}"]`); if (f) f.focus({ preventScroll: true });
  });
  // ---------- card rankings on the character list ----------
  // Each deck ranks its own 36 Players by how often their team won, ranked games only (card_rankings in the database,
  // E.cardRanks for the order). Christmas-only Players get no number. Shown on every
  // character list opened outside a game, never during one,
  // as a small "#4" beside each card's HP. Fetched when the page opens and once a minute while it stays open,
  // so new ranked games show up on their own. The list draws at once and the numbers fill in after.
  const crank = { data: null, at: 0, busy: false };
  function loadCardRanks() {
    if (!ACCT.enabled || crank.busy || Date.now() - crank.at < 55e3) return;
    crank.busy = true;
    ACCT.cardRankings().then(rows => { crank.data = E.cardRanks(rows); crank.at = Date.now(); },
      // asked before the accounts were ready (the page opened from its own link): the next draw asks again. Otherwise in 10 seconds
      () => { crank.at = ACCT.ready ? Date.now() - 45e3 : 0; setTimeout(() => { if ($('.rlist')) loadCardRanks(); }, 10.2e3); })
      .then(() => { crank.busy = false; paintRanks(); });
  }
  function paintRanks() {
    const l = $('.rlist'); // sorted by rank: the order can have changed too
    if (l && app.libSort === 'rank') { const h = rosterHtml(true, null, null, 'rank'); if (h !== l.innerHTML) l.innerHTML = h; return; }
    document.querySelectorAll('.rrank[data-c]').forEach(el => { el.innerHTML = rankTag(el.dataset.c); });
  }
  // every card shows its place, as "#4"
  function rankTag(id) {
    const r = crank.data && crank.data.byId[id];
    return r ? `#${r.rank}` : '';
  }
  const rankIds = new Set(E.REGULAR.concat(E.SPACE).map(p => p.id));
  function rankable(id) { return rankIds.has(id); }
  setInterval(() => { if (document.visibilityState !== 'hidden' && document.querySelector('.rrank[data-c], .rlist')) loadCardRanks(); }, 60e3);
  function activitiesHtml() {
    const total = D.ACTIVITIES.reduce((n, a) => n + a.copies, 0);
    return `<p>${D.ACTIVITIES.length} different Activity cards, ${total} in the pile. You start with 3 and draw one more each time one of your Players is knocked out. Play as many as you like on your turn.</p>
      ${D.ACTIVITIES.map(x => (app.mode ? actDef : E.act)({ space: libSpace() }, x.id)).map(a => `<div class="atkd rost actl"><div class="h"><span class="rname"><span class="rico">${a.icon}</span>${esc(a.name)}</span><span class="rhp">${a.copies} in the pile</span></div>
        <div class="atxt">${esc(a.text)}</div></div>`).join('')}`;
  }
  const sumIntro = () => `<p>${SUN} <b>The Sci-fi deck is on summer vacation.</b> ${Object.keys(E.DATA.SKINS.summer.players).length} Players are in their summer clothes, with the same numbers as ever, and ${esc(sumNames())} have joined the deck. Sci-fi games are dealt this way all through June.</p>`;
  function spaceRulesHtml(n) {
    return `<p><b>🛸 The Sci-fi deck</b> has ${n || E.SPACE.length} Players. It uses the same rules and playing cards as the Classic deck. The Activity cards do the same things under names of their own, and so do the classes: ♠ Outlaw beats ♣ Cosmic, ♣ Cosmic beats ♦ Tech, ♦ Tech beats ♠ Outlaw. ♥ Crew have no class bonus and no weakness.</p>
      <p><b>Poker hands:</b> some attacks do more for what is attached to that Player. A <b>run</b> is 3 in a row (Ace high or low), a <b>flush</b> is 3 of one suit, a <b>straight flush</b> is both with the same cards, and <b>face cards</b> are J, Q and K.</p>`;
  }
  // which deck the cards come from: both decks as icons, like the shelf on the You page (Ruston, Dec 23). Not in a game: there it is that game's own deck
  function deckTabs(reg, again, minted) { // minted: offer the minted cards too (they have no Activity cards of their own)
    if (app.mode) return '';
    const cur = app.libDeck === 'space' ? 'space' : app.libDeck === 'minted' && minted ? 'minted' : 'classic', b = (k, l) => `<button type="button" class="dkpick ${cur === k ? 'on' : ''}" aria-pressed="${cur === k}" ${reg(() => { app.libDeck = k; again(); })}>${art('deck-' + (k === 'minted' ? 'motley' : k), '')}<small>${l}</small></button>`;
    return `<div class="dkpicks" role="group" aria-label="Deck">${b('classic', 'Classic deck')}${b('space', summery() ? 'Sci-fi summer' : 'Sci-fi deck')}${minted ? b('minted', 'Minted') : ''}</div>`;
  }
  // the tabs on the Game Info page and the card sheets: words with a line under the open one
  function lineTabs(label, list, cur, reg, go) {
    return `<div class="utabs" role="tablist" aria-label="${label}">${list.map(([k, l]) => `<button type="button" class="${cur === k ? 'on' : ''}" role="tab" aria-selected="${cur === k}" ${reg(() => go(k))}>${l}</button>`).join('')}</div>`;
  }
  // ---------- the minted cards: a feed on the Characters page, newest first ----------
  const mfeed = { uid: null, at: 0, list: null, total: 0, busy: false, err: '' };
  const libMinted = tab => tab !== 'activities' && !app.mode && app.libDeck === 'minted' && mintOk();
  function loadFeed(more) {
    const me = ACCT.uid(); if (mfeed.busy) return;
    if (mfeed.uid !== me) Object.assign(mfeed, { uid: me, at: 0, list: null, total: 0, err: '' });
    if (!more && Date.now() - mfeed.at < 55e3) return;
    mfeed.busy = true; mfeed.at = Date.now();
    ACCT.mintFeed(more && mfeed.list && mfeed.list.length ? mfeed.list[mfeed.list.length - 1].id : null).then(r => {
      if (ACCT.uid() !== me) return;
      const got = r.cards.map(c => { const [def] = E.addCards([c.def]); return def ? Object.assign({}, c, { def }) : null; }).filter(Boolean);
      const seen = new Set(got.map(c => c.id)), low = r.cards.length ? r.cards[r.cards.length - 1].id : 0;
      mfeed.list = more ? (mfeed.list || []).concat(got) : got.concat((mfeed.list || []).filter(c => !seen.has(c.id) && c.id < low)); // a refresh keeps the pages already opened
      mfeed.total = r.total; mfeed.err = '';
    }, e => { mfeed.err = e.message; }).then(() => {
      mfeed.busy = false;
      if (sheetOpen() ? $('#sheet .mfeed') : $('#app .mfeed')) { if (sheetOpen()) { const p = $('#sheet .sheet-panel'), y = p.scrollTop; showRoster('characters'); $('#sheet .sheet-panel').scrollTop = y; } else render(); }
    });
  }
  function feedHtml(reg) {
    loadFeed();
    const l = mfeed.uid === ACCT.uid() ? mfeed.list : null, day = iso => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const foot = c => `<div class="mfoot">${c.maker ? `<button class="mfby" ${reg(() => showProfile(c.maker))}>${crestOf({ id: c.maker, username: c.by || '?', crest: c.crest }, 24)}<span>Minted by <b>${esc(c.by || 'a player')}</b></span></button>` : `<span class="mfby">Minted by <b>${esc(c.by || 'a player')}</b></span>`}<small title="${esc(new Date(c.at).toLocaleString())}">${day(c.at)} · ${ago(c.at)}</small></div>`;
    return `<div class="mfeed"><p>${l && mfeed.total ? `${num(mfeed.total)} card${mfeed.total === 1 ? '' : 's'} made by players, the newest first. ` : 'Cards made by players. '}Each is one of a kind, and all of them are in the Motley Deck.</p>
      <button class="btn alt" ${reg(() => showMint())}>⚒️ Make your own card</button>
      ${mfeed.err && !l ? `<p class="status">${esc(mfeed.err)}</p>` : !l ? '<p class="muted">Fetching the cards…</p>' : l.length ? l.map(c => rosterRow(c.def, false, foot(c))).join('') : '<p class="muted">Nobody has minted a card yet. Be the first!</p>'}
      ${l && l.length && l.length < mfeed.total ? `<button class="btn alt" ${mfeed.busy ? 'disabled' : reg(() => loadFeed(true))}>Show more</button>` : ''}</div>`;
  }
  const libTab = t => t === 'activities' ? 'activities' : 'characters';
  function libraryBody(tab, ranks, reg) { return tab === 'activities' ? activitiesHtml() : reg && libMinted(tab) ? feedHtml(reg) : `<div class="${ranks ? 'rlist' : ''}">${rosterHtml(ranks, null, null, ranks ? app.libSort : '')}</div>`; }
  function libraryHtml(tab, reg, setTab, ranks) {
    return `${lineTabs('Cards', [['characters', 'Character cards'], ['activities', 'Activity cards']], tab, reg, setTab)}
      ${deckTabs(reg, () => setTab(libTab(tab)), tab !== 'activities' && mintOk())}${libraryBody(tab, ranks, reg)}`;
  }
  function showRoster(tab) {
    tab = libTab(tab);
    openSheet(`<div class="detail"><h3>${tab === 'activities' ? 'Activity cards' : 'Characters'}</h3>${libraryHtml(tab, son, showRoster, !app.mode)}
      <button class="btn ghost" ${son(closeSheet)}>Close</button></div>`);
  }
  function setLibrary(tab, push) {
    const n = $('#nm'); if (n) app.name = n.value;
    app.page = tab;
    if (push == null && signedIn()) push = true;
    history[push ? 'pushState' : 'replaceState'](null, '', location.pathname + pageQuery(tab));
    render(); if (push || !tab) window.scrollTo(0, 0);
  }
  function openLibrary(tab) { setLibrary(libTab(tab), true); }
  function openInfo(tab) { setLibrary(tab || app.infoTab || 'learn', true); }
  // The Ranks tab: the player leaderboard and nothing else, this year's or this month's (Ruston, Dec 23).
  // rows: this year's board (also what Find a player reads); month: this month's, null until the database has it (Dec 18)
  const lb = { rows: null, month: null, at: 0, err: '', busy: false, scope: 'month' };
  // which board shows, 'month' or 'year'. Ranks always opens on the month (Ruston, Dec 29); the year is for that visit only (setPage)
  const lbScope = () => lb.scope === 'year' ? 'year' : 'month';
  // both boards, each row with that player's trophies (`trophies`) for the icons beside their name: { year, month }
  function lbFetch() {
    return Promise.all([ACCT.leaderboard('year'), ACCT.leaderboard('month').catch(() => null), ACCT.boardTrophies ? ACCT.boardTrophies().catch(() => ({})) : {}, ACCT.lbPicks ? ACCT.lbPicks().catch(() => ({})) : {}])
      .then(([y, m, t, k]) => { const add = rows => rows && rows.map(r => Object.assign({}, r, { trophies: (t && t[r.id]) || [], picks: k[r.id] || null })); return { year: add(y || []), month: add(m) }; });
  }
  function lbLoad(force) {
    if (!ACCT.enabled || lb.busy || (!force && Date.now() - lb.at < 30000)) return;
    lb.busy = true;
    lbFetch().then(r => { lb.busy = false; lb.at = Date.now(); lb.err = ''; lb.rows = r.year; lb.month = r.month; if (!app.mode && app.page === 'ranks') render(); findPaint(); },
      e => { lb.busy = false; lb.at = Date.now(); lb.err = e.message; if (!app.mode && app.page === 'ranks') render(); findPaint(); });
  }
  // looks like a search box; tapping it opens Find a player
  function findBar() { return `<button class="findbar" ${on(() => showFindPlayer())}><span aria-hidden="true">🔎</span> Find a player by name</button>`; }
  function renderLibrary() {
    handlers = [];
    if (!signedIn() && app.page === 'ranks') app.page = 'characters'; // signed out, the leaderboard is a sheet on the home screen
    if (app.page === 'tourneys') return renderTourneys();
    if (app.page !== 'ranks') return renderInfo();
    lbLoad();
    $('#app').innerHTML = `<div class="lobby library ranks"><div class="detail">${lb.rows ? lbBody({ year: lb.rows, month: lb.month }, on, false)
      : `${lbToggle({ month: true }, on, false)}<p class="muted">${lb.err ? esc(lb.err) : 'Loading the leaderboard…'}</p>`}</div></div>`;
    withNav();
  }
  // Game Info: the quick walkthrough, the full rules, every character (with the card rankings) and every Activity card.
  // Signed out it has a Play button at the end, for people arriving from a shared link.
  function renderInfo() {
    const page = app.infoTab = app.page, inn = signedIn();
    const body = page === 'learn' ? learnHtml() : page === 'rules' ? `<div class="rulespage">${rulesHtml()}</div>` : deckTabs(on, render, page === 'characters' && mintOk()) + libraryBody(page, true, on);
    $('#app').innerHTML = `<div class="lobby library ranks info">
      <div class="infotop"><button class="link" ${on(() => inn ? goTab('games') : setLibrary(null))}>← ${inn ? 'Games' : 'Home'}</button><h1>Game Info</h1><span></span></div>
      ${lineTabs('Game Info', [['learn', 'Quick Learn'], ['rules', 'Full Rules'], ['characters', 'Characters'], ['activities', 'Activities']], page, on, k => { if (k !== page) setLibrary(k); })}
      ${page === 'learn' ? body : `<div class="detail">${body}</div>`}
      ${inn ? '' : `<button class="btn" ${on(() => setLibrary(null))}>Play Motley52</button>`}</div>`;
    withNav();
  }
  // the same screens as "Teach me to play", one at a time on the page
  function learnHtml() {
    const n = app.learnStep = Math.max(0, Math.min(TOUR.length - 1, app.learnStep | 0)), s = TOUR[n], last = n === TOUR.length - 1;
    const go = to => () => { app.learnStep = to; render(); window.scrollTo(0, 0); };
    return `<div class="tour learnpage"><div class="tdots">${TOUR.map((_, i) => `<i class="${i === n ? 'on' : i < n ? 'done' : ''}"></i>`).join('')}</div>
      <h3>${esc(s.t)}</h3>${s.h()}
      <button class="btn" ${on(last ? () => { app.learnStep = 0; setLibrary('rules'); } : go(n + 1))}>${last ? 'Read the full rules' : `Next: ${esc(TOUR[n + 1].t)}`}</button>
      <div class="tnav">${n ? `<button class="link" ${on(go(n - 1))}>← Back</button>` : '<span></span>'}${last ? `<button class="link" ${on(go(0))}>Start over</button>` : '<span></span>'}</div></div>`;
  }
  window.addEventListener('popstate', () => { if (app.mode) return; app.page = pageFromUrl(); render(); });
  function shareLink() {
    const url = shareUrl();
    const text = duelLine(app.name);
    const both = text + ' ' + url;
    // The phone's share sheet when there is one. Anywhere it is missing or refuses (some desktop browsers,
    // in-app browsers), copy the invitation instead, so the button never does nothing.
    if (!navigator.share) return copyInvite(both);
    let p; try { p = navigator.share({ title: 'Motley52', text, url }); } catch (e) { return copyInvite(both); }
    Promise.resolve(p).catch(e => { if (!e || e.name !== 'AbortError') copyInvite(both); }); // AbortError: the player closed the share sheet
  }
  function copyInvite(text) {
    const done = () => toast('Invitation copied. Paste it in a text to your friend.');
    const old = () => {
      try {
        const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
        document.body.appendChild(t); t.select(); t.setSelectionRange(0, text.length);
        const ok = document.execCommand('copy'); t.remove(); if (ok) return done();
      } catch (e) { }
      toast("Couldn't share from here. Press and hold the link to copy it.");
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, old); else old();
  }
  function rematch() {
    // a saved game: check first that the two of us have not started another game or a challenge meanwhile
    if (app.mode === 'cloud' && !app.rematchOk) {
      if (app.rematchBusy) return; app.rematchBusy = true;
      const id = cloud.id;
      return ACCT.gameList().then(l => { if (cloud.id === id) cloud.list = l; }, () => { }).then(() => {
        app.rematchBusy = false;
        if (cloud.id !== id || !app.state || app.state.phase !== 'over') return;
        const other = busyWith(cloudOpp(), id);
        if (other) { toast(`You already have ${isChal(other) ? 'an open challenge' : 'another game going'} with ${app.view.players[1 - app.seat].name}.`); return render(); }
        app.rematchOk = true; try { rematch(); } finally { app.rematchOk = false; }
      });
    }
    app.box = null; endHold(); app.prev = null;
    if (app.mode === 'local' || app.mode === 'cpu') { app.state = freshGame([app.state.players[0].name, app.state.players[1].name], app.state.teams, app.mode === 'cpu' && app.xmasTest ? true : app.state.space || app.state.motley ? false : null, app.state.motley ? 'motley' : app.state.summer ? 'summer' : app.state.space ? 'space' : null); refreshSolo(); return; } // a Christmas test game's rematch is one too
    if (app.mode === 'cloud' && cloud.row && cloud.row.deck === 'motley' && !dealReady([cloud.row.host, cloud.row.guest])) { // the newest minted cards first
      const id = cloud.id; loadDeal([cloud.row.host, cloud.row.guest]).then(() => { if (cloud.id === id && app.state && app.state.phase === 'over') { app.rematchOk = true; try { rematch(); } finally { app.rematchOk = false; } } }, e => toast(e.message)); return;
    }
    const old = app.state.meta, last = app.mode === 'cloud' ? lastResult(app.state) : null;
    app.state = freshGame([app.state.players[0].name, app.state.players[1].name], app.state.teams, null, app.mode === 'cloud' && cloud.row ? cloud.row.deck : null); // the same deck again
    // a rematch is a challenge from whoever clicked Rematch first (the first save wins), so the deck wears their crest
    if (app.mode === 'cloud') { app.state.chal = app.seat; app.state.meta = { gid: uuid(), uids: old ? old.uids.slice() : [cloud.row.host, cloud.row.guest], chal: true, by: ACCT.uid(), at: Date.now() }; if (last) app.state.meta.last = last; if (isReg(cloudOpp())) Object.assign(app.state.meta, { unranked: true, regular: true }); cloud.queue = []; app.ready = false; return cloudChanged(); }
    app.state.meta = newMeta(old && old.uids[1]); hostChanged();
  }
  function leave() {
    try { if (app.conn) app.conn.close(); if (app.peer) app.peer.destroy(); } catch (e) { }
    relayStop(); clearTimeout(app.retry); app.pending = null;
    cloudStop();
    clearTimeout(app.autoTm); clearTimeout(app.boxTm); clearTimeout(app.coinTm); clearTimeout(app.cpuTm); clearTimeout(app.dealTm);
    app.coin = null; app.seenCoin = null; app.pick = null; app.seenPick = null; app.seenPeek = null; app.peek = null; app.ready = false; app.wait = false; app.dealing = false; app.dealNow = false;
    const guest = app.guest; app.guest = false; coachClear();
    app.mode = null; app.view = null; app.state = null; app.conn = null; app.peer = null; app.status = '';
    chatSync();
    app.box = null; endHold(); app.seenEvent = null; app.prev = null; app.fresh.clear(); app.hits = null; app.logPrev = null; app.cues = [];
    history.replaceState(null, '', location.pathname); closeSheet(); render(); if (guest) window.scrollTo(0, 0);
  }

  // ---------- accounts, history and leaderboard ----------
  function signedIn() { return !!(ACCT.enabled && ACCT.user && ACCT.profile); }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : r & 3 | 8).toString(16); });
  }
  // every online game gets an id plus both players' account ids (null for guests)
  function newMeta(guestUid) { return { gid: uuid(), uids: [ACCT.uid(), guestUid || null], at: Date.now() }; } // at: when it began (beers in the log)
  // a game is ranked when both players were signed in to different accounts
  function rankInfo(v) {
    if (!ACCT.enabled || (app.mode !== 'host' && app.mode !== 'guest' && app.mode !== 'cloud')) return null;
    const m = v.meta, u = m && m.uids;
    if (m && m.unranked) return { ranked: false, tourney: !!m.tourney, tmatch: m.tmatch }; // tournament matches never count on the leaderboard
    if (!m || !m.gid || !u || !u[0] || !u[1] || u[0] === u[1] || ACCT.uid() !== u[v.me]) return { ranked: false };
    return { ranked: true, gid: m.gid, opp: u[1 - v.me] };
  }
  // each device reports the result; the server counts it once both reports agree
  function maybeReport(v) {
    const r = rankInfo(v);
    if (!r || !r.ranked || app.reports[r.gid]) return;
    const rep = app.reports[r.gid] = { status: 'sending', tries: 0 };
    const send = () => ACCT.report(r.gid, r.opp, v.winner === v.me, v.turnNo, statsFor(v.sum, v.meta.uids)).then(s => {
      rep.status = s; rep.tries++;
      if (s === 'pending' && rep.tries < 8) setTimeout(send, 2500);
      if (saved(s)) { app.recFor = null; shop.w = null; loadRecent(true); newBadges(r.gid, rep); for (const u of v.meta.uids) if (profs[u]) profs[u].at = 0; }
      markReported(r.gid);
      if (app.mode) render();
    }, e => { rep.status = 'error'; rep.err = e.message; if (app.mode) render(); });
    send();
  }
  // ----- does this game count? The first game a pair starts each day (Central time) counts on the leaderboard. It is
  // judged by the day it began, and a ranked game that runs past midnight uses up every day it touches (pair_day_free
  // in schema.sql). The answer comes from my saved games of the last 60 days.
  const rk = { rows: null, at: 0, busy: false, uid: null };
  function loadRecent(force) {
    const me = ACCT.enabled && ACCT.uid();
    if (!me || ACCT.offline || rk.busy || (!force && rk.uid === me && Date.now() - rk.at < 60000)) return;
    rk.busy = true;
    ACCT.recentMatches(me).then(rows => {
      rk.busy = false; if (ACCT.uid() !== me) return;
      const changed = JSON.stringify(rows) !== JSON.stringify(rk.rows);
      rk.rows = rows; rk.at = Date.now(); rk.uid = me;
      if (changed) { if (app.mode && app.view) render(); else if (!app.mode && !app.page) renderLobby(); }
    }, () => { rk.busy = false; rk.at = Date.now() - 45000; });
  }
  // the day a moment falls in, Central time, as 'YYYY-MM-DD'. Matches rank_day in schema.sql.
  const RANK_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' });
  function rankDay(t) { return RANK_DAY.format(new Date(t)); }
  // when a game began: the moment it was dealt, never before its saved row was made or after now (as report_match has it)
  function beganAt(meta, row) {
    const made = row && row.created_at ? Date.parse(row.created_at) : 0;
    return Math.min(Date.now(), Math.max((meta && meta.at) || 0, made) || Date.now());
  }
  // true: this game against opp counts on the leaderboard; false: a friendly; null: not known yet.
  // began: when it started (left out: a game started now)
  function gameCounts(opp, gid, began) {
    if (isReg(opp)) return false; // a Tavern Regular: always a friendly
    loadRecent();
    if (!rk.rows || rk.uid !== ACCT.uid() || !opp) return null;
    const pair = rk.rows.filter(x => x.winner === opp || x.loser === opp);
    const self = gid && pair.find(x => x.game_id === gid);
    if (self) return !!self.ranked; // finished and saved: the database has decided
    const day = rankDay(began || Date.now());
    return !pair.some(x => x.ranked && rankDay(x.ended_at) >= day);
  }
  // the trophy in the middle of the top bar: lit when this game counts, faded when it is a friendly
  function rankBadge(v) {
    const r = rankInfo(v);
    if (!r || !r.ranked) return '';
    const c = gameCounts(r.opp, r.gid, beganAt(v.meta, app.mode === 'cloud' ? cloud.row : null)), O = esc(v.players[1 - v.me].name);
    if (c == null) return '';
    const tip = c ? `Ranked: the first game you and ${O} started that day. It counts on the leaderboard, even if it runs past midnight.`
      : `Friendly: only the first game you and ${O} start each day counts on the leaderboard. This one stays a friendly even if it runs past midnight. The next one you start tomorrow (from midnight Central) is ranked.`;
    return `<span class="rkd ${c ? '' : 'off'}" role="img" aria-label="${tip}" data-tip="${tip}">🏆</span>`;
  }
  // coins for a game (section 16): ranked win 2, ranked loss 1, unranked win 1; a forfeit pays only a ranked winner (1)
  const gameCoins = (v, ranked) => { const n = gameCoinN(v, ranked); return n ? ` 🪙 +${n} coin${n === 1 ? '' : 's'}.` : ''; };
  function gameCoinN(v, ranked) {
    const gaveUp = /forfeits\./.test(v.log[v.log.length - 1] || ''), won = v.winner === v.me;
    return gaveUp ? (won && ranked ? 1 : 0) : ranked ? (won ? 2 : 1) : (won ? 1 : 0);
  }
  function rankNote(v) {
    const r = rankInfo(v);
    if (!r) return '';
    const lb = `<button class="btn alt lbl" ${on(showLeaderboard)}>${trophyIco()}Leaderboard</button>`;
    if (r.tourney) { const tt = tourOf(r.tourney); tour.at[r.tourney] = 0;
      return `<p class="muted">${esc((tt && tt.name) || 'Tournament')}, ${esc(matchName(r.tmatch, tt).toLowerCase())}. The bracket moves on by itself. Tournament games don't count on the leaderboard.</p>
      <button class="btn" ${on(() => { leave(); openTourney(r.tourney); })}>${tt ? tourIco(tt) : '🏆'} See the bracket</button>`; }
    if (!r.ranked) return `<p class="muted">Unranked game. It counts on the leaderboard when both players are signed in before the game starts.</p>${lb}`;
    const rep = app.reports[r.gid] || { status: 'sending' };
    const O = v.players[1 - v.me];
    const txt = {
      recorded: `Ranked game saved to the leaderboard.${gameCoins(v, true)}`,
      repeat: `Game saved. Only the first game you and ${esc(O.name)} start each day counts on the leaderboard, so this one doesn't change the rankings.${gameCoins(v, false)}`,
      sending: 'Saving ranked result…',
      pending: rep.tries >= 8 ? `Waiting for ${esc(O.name)}'s device to confirm the result.` : 'Saving ranked result…',
      disputed: "This result wasn't counted because the two devices disagreed.",
      unranked: `Unranked game: ${esc(O.name)}'s account wasn't found.`,
      error: `Couldn't save the result. ${esc(rep.err || '')}`,
    }[rep.status] || '';
    const retry = rep.status === 'error' ? `<button class="btn alt" ${on(() => { delete app.reports[r.gid]; render(); })}>Try saving again</button>` : '';
    const won = (rep.badges || []).map(b => `<p class="newbdg">New badge: ${badgeLabel(b)}</p>`).join('');
    // the game that brought the 10th coin, or that opened the Mint: say so, once
    const w = rep.purse, can = rep.status === 'recorded' && w && mintOk() && !mintLeft() && !mintNext() && w.coins >= MT.COIN && (w.coins - gameCoinN(v, true) < MT.COIN || w.ranked === w.mint_goal);
    const mint = can ? `<p class="newbdg">⚒️ You can mint a card</p><button class="btn" ${on(() => { leave(); showMint(); })}>Go to the Mint · ${coinTxt(MT.COIN)}</button>` : '';
    return `<p class="muted">${txt}</p>${won}${mint}${retry}${lb}`;
  }

  function loadRecord() {
    const id = ACCT.uid();
    if (!id || app.recFor === id) return;
    app.recFor = id;
    ACCT.playerProfile(id).then(r => { if (ACCT.uid() !== id || !r) return; app.rec = r; const el = $('#rec'); if (el) el.textContent = recText(); }, () => { app.recFor = null; });
  }
  function recText() { return app.rec && app.recFor === ACCT.uid() ? `${app.rec.wins} W · ${app.rec.losses} L${profIcons(app.rec) ? ' · ' + profIcons(app.rec) : ''}` : ''; }
  // the top of the home screen: your crest and name (tap for your profile), or sign in
  function homeTop() {
    if (!ACCT.enabled) return '';
    const bar = x => `<div class="hometop">${x}</div>`;
    if (!ACCT.ready) return bar('<span class="hmme muted">Loading…</span>');
    if (!ACCT.user) return bar(`<button class="hmme" ${on(() => showAuth('in'))}><b>Sign in</b><small>or create an account</small></button>`);
    if (!ACCT.profile) return bar(`<button class="hmme" ${on(showUsername)}><b>Pick a username</b><small>one step left</small></button>`);
    loadRecord();
    return bar(`<button class="hmme" aria-label="Your profile" ${on(showAccount)}>${crestOf({ id: ACCT.uid(), username: ACCT.profile.username, crest: ACCT.profile.crest }, 34)}<span><b>${esc(ACCT.profile.username)}</b><small id="rec">${recText() || 'your profile'}</small></span></button>`);
  }
  function showAccount() { if (signedIn()) showProfile(ACCT.uid()); }
  // ---------- badges, statuses and profiles ----------
  // Badges are earned in ranked games only and handed out by the database (section 9 of supabase/schema.sql).
  // The rules live there; this list is how they are shown. BLITZ must match award_badges.
  const BLITZ = { random: 25, pick: 28, pick3: 17 };
  // artwork of our own (not an emoji), drawn the same size as an emoji: emoji/<file>.svg, shown as the picture tools/art-png.py makes
  // of it. Never show one of those SVGs directly: iPhones draw their soft shading pixelated (Ruston, Dec 23).
  const art = (file, alt) => `<img class="emo" alt="${alt}" draggable="false" src="emoji/${file}.webp?v=${VER}">`;
  const artBig = html => html.replace('.webp?', '-big.webp?'); // a trophy rising out of its gift box: 660px instead of 216
  const TIER = ['Bronze', 'Silver', 'Gold'];
  const BADGES = [
    { id: 'dumb_luck', icon: '🤪', name: 'Dumb Luck', how: 'Win with Village Idiot on your team' },
    { id: 'patient_zero', icon: '🐀', name: 'Patient Zero', how: "Street Rat's Plague infects a full Arena and Bench" },
    { id: 'not_today', icon: '💪', name: 'Not Today', how: 'Win with one Player left, at 30 HP or less' },
    { id: 'flawless', icon: '✨', name: 'Flawless', how: 'Win without losing a single Player' },
    { id: 'blitz', icon: '⚡', name: 'Blitz', how: `Win in under ${BLITZ.random} turns (${BLITZ.pick} in Pick 5, ${BLITZ.pick3} in Pick 3)` },
    { id: 'darwin_award', icon: '🪦', name: 'Darwin Award', how: "Lose the game when Village Idiot's Faceplant knocks out your last Player" },
    { id: 'rage_quit', icon: '🏳️', name: 'Rage Quit', how: 'Forfeit 5 games', of: 5, count: p => Math.min(5, p.forfeits || 0) },
    { id: 'peacock', icon: '💅', name: 'Peacock', how: 'Use Vanity Flex 3 times in one game and win' },
    { id: 'overkill', icon: '🎯', name: 'Overkill', how: 'Knock out a Player with 10 HP left using an attack that does 100 or more' },
    { id: 'bomb', icon: '💣', name: 'Bomb', how: "Knock out 2 of your opponent's Players in one turn" },
    { id: 'nuke', icon: '☢️', name: 'Nuke', how: "Knock out 3 of your opponent's Players in one turn" },
    { id: 'double_kill', icon: '✌️', name: 'Double Kill', how: "Knock out 2 of your opponent's Players with the same Player" },
    { id: 'triple_kill', icon: '🔱', name: 'Triple Kill', how: "Knock out 3 of your opponent's Players with the same Player" },
    { id: 'quadruple_kill', icon: '🍀', name: 'Quadruple Kill', how: "Knock out 4 of your opponent's Players with the same Player" },
    { id: 'squad_wipe', icon: '🧹', name: 'Squad Wipe', how: "Knock out your opponent's whole team with the same Player" },
    { id: 'perfect_game', icon: '💎', name: 'Perfect Game', how: "Win without losing a Player, with one Player knocking out your opponent's whole team" },
    { id: 'one_punch', icon: '👊', name: 'One Punch', how: 'Knock out a Player of 100 HP or more from full health with one attack' },
    { id: 'contagious', icon: '🦠', name: 'Contagious', how: 'Win a game where infection, poison or burn did 3 of your knockouts' },
    { id: 'comeback_kid', icon: '🪃', name: 'Comeback Kid', how: 'Win after being down to your last Player while your opponent still had 3 standing' },
    { id: 'against_the_odds', icon: '🎲', name: 'Against the Odds', how: "Lose 6 coin flips in one game and still win (Loaded Coin doesn't count)" },
    { id: 'field_medic', icon: '🩺', name: 'Field Medic', how: 'Heal 300 HP on your own Players in one game' },
    { id: 'sticky_fingers', icon: '🤏', name: 'Sticky Fingers', how: 'Steal 6 cards in one game' },
    { id: 'on_fire', icon: '🔥', name: 'On Fire', how: 'Win 3 ranked games in a row' },
    { id: 'blazing', icon: '🔥🟥', name: 'Blazing', how: 'Win 5 ranked games in a row' },
    { id: 'white_hot', icon: '🔥🟦', name: 'White Hot', how: 'Win 7 ranked games in a row' },
    { id: 'eternal_flame', icon: '🔥⬛', name: 'Eternal Flame', how: 'Win 10 ranked games in a row' },
    { id: 'underdog', icon: '🐕', name: 'Underdog', how: 'Win a ranked game against a player 10 or more spots above you on the leaderboard' },
    { id: 'grandmaster', icon: '👑', name: 'Grandmaster', how: 'Reach #1 on the leaderboard' },
    { id: 'double_fisting', icon: art('badge-double-fisting', 'Two mugs of ale'), name: 'Double Fisting', how: 'Win a game where you used 2 Rage Draughts in one turn' },
    { id: 'family_feud', icon: '🪓', name: 'Family Feud', how: 'Knock out the Undead Barbarian with your Barbarian' },
    { id: 'black_death', icon: '☠️', name: 'Black Death', how: "Knock out the Jolly King with Street Rat's Plague, on the hit or by its infection" },
    { id: 'davy_jones', icon: '🌊', name: 'Davy Jones', how: "Sink the Pirate Gang with your Kraken or Siren's Drowning Wave" },
    { id: 'daddy_issues', icon: '🌩️', name: 'Daddy Issues', how: 'Knock out Zeus with your Demi God' },
    { id: 'bullseye', icon: '🏹', name: 'Bullseye', how: "Knock out a Cyclops on the Bench with the Elf's Moonlit Arrow" },
    { id: 'martyr', icon: '🕊️', name: 'Martyr', how: 'Win a game where your attacker knocked out a Player and itself in one attack' },
    { id: 'tiny_but_mighty', icon: '🐜', name: 'Tiny But Mighty', how: "Knock out a Player of 100 HP or more with Pixie's Tiny Punch" },
    { id: 'lucky_dog', icon: '🐶', name: 'Lucky Dog', how: `Win more than ${E.LUCKY_DOG} coin flips in one game (Loaded Coin doesn't count)` },
    { id: 'got_em', icon: '🫵', name: "Got 'Em", how: 'Your Booby Trap knocks out the Player that attacked it' },
    { id: 'david_goliath', icon: '🪨', name: 'David and Goliath', how: 'Village Idiot knocks out a Player of 100 HP or more' },
    { id: 'scorched_earth', icon: '☄️', name: 'Scorched Earth', how: "Volcano's Eruption knocks out 2 or more Players at once" },
    { id: 'hoarder', icon: '🐿️', name: 'Hoarder', how: `Win holding ${E.HAND_LIMIT} cards` },
    { id: 'nemesis', icon: '🤺', name: 'Nemesis', how: 'Beat the same player 5 times', of: 5, count: p => Math.min(5, p.beat_most || 0) },
    { id: 'punching_bag', icon: '🥊', name: 'Punching Bag', how: 'Lose to the same player 5 times', of: 5, count: p => Math.min(5, p.lost_most || 0) },
    { id: 'flush_magic', icon: art('badge-flush-magic', 'Diamond card'), name: 'Bedazzled', how: 'Win with a team that is all Magic ♦. Classless ♥ Players are wild' },
    { id: 'flush_cunning', icon: art('badge-flush-cunning', 'Spade card'), name: 'In Spades', how: 'Win with a team that is all Cunning ♠. Classless ♥ Players are wild' },
    { id: 'flush_brute', icon: art('badge-flush-brute', 'Club card'), name: 'Club Sandwich', how: 'Win with a team that is all Brute ♣. Classless ♥ Players are wild' },
    { id: 'full_deck', icon: art('badge-full-deck', 'Deck of cards'), name: 'Playing With a Full Deck', how: 'Be in a game where the whole draw pile gets used up' },
    { id: 'bench_warmer', icon: '🛋️', name: 'Bench Warmer', how: 'Win with at least 3 Players that never left your bench' },
    { id: 'marathon', icon: '🐌', name: 'Marathon', how: 'Win a game that runs 60 turns or more' },
    { id: 'headhunter', icon: '💀', name: 'Headhunter', tiers: [10, 100, 1000], unit: 'knockouts', count: p => p.knockouts || 0 },
    { id: 'veteran', icon: '🎖️', name: 'Veteran', tiers: [10, 50, 250], unit: 'ranked games', count: p => p.classic_games != null ? p.classic_games : p.wins + p.losses },
    { id: 'collector', icon: '🃏', name: 'Collector', how: `Win with all ${E.REGULAR.length} different Players`, of: E.REGULAR.length,
      count: p => E.REGULAR.filter(d => (p.won_with || []).includes(d.id)).length },
  ];
  // the Space Bar's 52 (space.js, section 35): ids carry sb_ in the database, and a few icons are artwork of our own
  const SPACE_BADGES = SB.SPACE_BADGES.map(b => Object.assign({}, b, { id: 'sb_' + b.id, icon: { four: art('badge-four', 'The number 4'), redshirt: art('badge-redshirt', 'Red shirt') }[b.icon] || b.icon }));
  const ALL_BADGES = BADGES.concat(SPACE_BADGES);
  const badgesGot = (list, has) => list.filter(b => b.tiers ? has[b.id + '_1'] : has[b.id]).length;
  // every deck has its own badges. The Space Bar's show on your own profile, and on anyone's who has earned one
  function badgeDecks(p) {
    const has = (p && p.badges) || {}, mine = p && p.id === ACCT.uid();
    const out = [{ key: 'classic', name: 'Classic deck', list: BADGES, got: badgesGot(BADGES, has) }];
    if (mine ? hasDeck() : Object.keys(has).some(k => k.startsWith('sb_'))) out.push({ key: 'space', name: '🛸 Sci-fi deck', list: SPACE_BADGES, got: badgesGot(SPACE_BADGES, has) });
    return out;
  }
  function badgeCase(p, reg) {
    const ds = badgeDecks(p), two = ds.length > 1;
    // one deck's badges at a time, with a button for each deck, like the character list (Ruston, Dec 22)
    const cur = ds.some(d => d.key === you.bdeck) ? you.bdeck : ds[0].key;
    const flip = k => { you.bdeck = k; document.querySelectorAll('.bdeck').forEach(el => el.classList.toggle('hidden', el.dataset.deck !== k)); document.querySelectorAll('.bdecks .opt').forEach(el => el.classList.toggle('on', el.dataset.deck === k)); };
    return (two ? `<div class="themes decktabs bdecks">${ds.map(d => `<button class="opt ${d.key === cur ? 'on' : ''}" data-deck="${d.key}" ${reg(() => flip(d.key))}>${d.name}<small>${d.got} of ${d.list.length}</small></button>`).join('')}</div>` : '')
      + ds.map(d => `<div class="bdeck${d.key === cur ? '' : ' hidden'}" data-deck="${d.key}"><div class="bdgs">${d.list.map(b => badgeTile(b, p)).join('')}</div></div>`).join('')
      + `<p class="muted">Badges are earned in ranked games only${two ? ', each deck\'s in its own games' : ''}.</p>`;
  }
  const num = n => Number(n).toLocaleString('en-US');
  // a badge id from the database ("flawless", "headhunter_2") as icon and name
  function badgeLabel(id) {
    const m = /^(.*)_(\d)$/.exec(id), b = ALL_BADGES.find(x => x.id === id) || (m && ALL_BADGES.find(x => x.id === m[1] && x.tiers));
    if (!b) return esc(id);
    return `${b.icon} ${b.name}${b.tiers && m ? ' (' + TIER[m[2] - 1] + ')' : ''}`;
  }
  // Win streak flames for the status icon, biggest first: [wins in a row, icon, name]
  const STREAK_FIRES = [[50, '🔥🌈', 'Rainbow Flame'], [20, '🔥🟩', 'Green Flame'], [10, '🔥⬛', 'Eternal Flame'],
    [7, '🔥🟦', 'White Hot'], [5, '🔥🟥', 'Blazing'], [3, '🔥', 'On Fire']];
  // Statuses come and go with a player's results. `p` needs rank, ranked (players on the board) and streak.
  function statuses(p) {
    const out = [];
    if (p.rank === 1) out.push(['👑', 'Champion', 'Number 1 on the leaderboard']);
    // the flame changes color as the streak grows: 5, 7 and 10 match the Blazing, White Hot and Eternal Flame badges
    if (p.streak >= 3) {
      const f = STREAK_FIRES.find(x => p.streak >= x[0]);
      out.push([f[1], f[2], `Won ${p.streak} in a row`]);
    }
    if (p.streak <= -3) out.push(['🧊', 'Cold Streak', `Lost ${-p.streak} in a row`]);
    // (the Rabbit and Turtle pace icons were removed Dec 12, 2026; pace still shows as a number on the profile)
    return out;
  }
  // seconds as "42s", "1m 20s", "3h 5m" or "2d 4h"
  function paceText(s) {
    s = Math.round(s);
    if (s < 60) return s + 's';
    if (s < 3600) return Math.floor(s / 60) + 'm ' + (s % 60) + 's';
    if (s < 86400) return Math.floor(s / 3600) + 'h ' + Math.floor(s % 3600 / 60) + 'm';
    return Math.floor(s / 86400) + 'd ' + Math.floor(s % 86400 / 3600) + 'h';
  }
  // Rank, streak and pace for the players in the game on screen. Fetched when first needed, again every few
  // minutes, and straight after a result is saved.
  const profs = {};
  function profOf(uid) {
    const c = profs[uid] || (profs[uid] = { p: null, at: 0, busy: false });
    if (!c.busy && Date.now() - c.at > 5 * 60000) {
      c.busy = true;
      ACCT.playerProfile(uid).then(p => {
        const changed = JSON.stringify(p) !== JSON.stringify(c.p);
        c.busy = false; c.at = Date.now(); c.p = p;
        if (changed && app.mode) render();
        else if (changed) pinsPaint(); // a pinned game's opponent crest has arrived
      }, () => { c.busy = false; c.at = Date.now() - 4 * 60000; });
    }
    return c.p;
  }
  // under a name at the top of a game: "#2 👑 🔥", the things worth bragging about. A Loaded Coin in play shows here too, as a coin, until the game is over.
  function whoStat(v, seat) {
    const u = ACCT.enabled && v.meta && v.meta.uids, p = u && u[seat] ? profOf(u[seat]) : null;
    const coin = v.players[seat].loaded && v.phase !== 'over' ? `<span title="${actDef(v, 'loaded').name} in play">${actDef(v, 'loaded').icon}</span>` : '';
    if (u && u[seat]) beerLoad();
    if (u && u[seat]) regLoad();
    const t = [u && u[seat] ? regLamp(u[seat], stz(16)) : '', p ? profIcons(p) : '', u && u[seat] ? beerChip(u[seat], stz(16)) : '', coin].filter(Boolean).join(' ');
    return t ? `<span class="wst">${t}</span>` : '';
  }
  // (named apart from statusIcons above: two functions with one name left the cards without their status icons)
  function profIcons(p) { return statuses(p).map(s => s[0]).join(' '); }
  // ---------- crests ----------
  // A crest is a player's picture: shape, pattern, colors and a center (crest.js). Looks only. It shows beside
  // the name at the top of a game, on the leaderboard, on the profile and on the home screen. A player who has
  // not picked one gets a crest worked out from their account id, so nobody is blank.
  function crestOf(p, size, label) { return CR ? CR.svg(CR.clean(p.crest) || CR.defaultFor(p.id), p.username, size, label) : ''; }
  // beside a name at the top of a game between two accounts (once that player's profile has loaded)
  function whoCrest(v, seat) {
    const u = ACCT.enabled && v.meta && v.meta.uids, p = u && u[seat] ? profOf(u[seat]) : null;
    return p ? crestOf(p, 20) : '';
  }
  // The draw pile. In a game that began as a challenge, or a rematch, the deck back is the challenger's crest pattern in
  // their two crest colors, without the crest itself (the challenger is `meta.by`, who clicked Rematch first, else the host, seat 0). The count is in
  // their crest's center color with the same outline as their letter or icon. Every other game keeps the normal deck.
  // A game dealt from the Christmas deck has the candy cane back instead, challenge or not.
  function deckPile(v, n) {
    if (v.xmas) return `<div class="deckpile candy" id="deckpile" title="Draw pile"><i><b>${n}</b><span>deck</span></i></div>`;
    const u = CR && ACCT.enabled && v.meta && v.meta.chal && v.meta.uids, who = u && (u.includes(v.meta.by) ? v.meta.by : u[0]), p = who ? profOf(who) : null;
    if (!p) return `<div class="deckpile" id="deckpile" title="Draw pile"><b>${n}</b><span>deck</span></div>`;
    const c = CR.clean(p.crest) || CR.defaultFor(p.id);
    return `<div class="deckpile cr" id="deckpile" title="Draw pile: ${esc(p.username)}'s deck" style="--dk:${CR.ink(c).fill};--do:${CR.ink(c).out}">${CR.back(c)}<i><b>${n}</b><span>deck</span></i></div>`;
  }
  // a tournament's coin prizes, for its page: "Coins for the top three: 🪙 25 · 15 · 10"
  function prizeLine(t) {
    const z = t.prizes || {}, n = ['1', '2', '3'].map(k => +z[k] || 0);
    const host = t.host_name ? ` Hosted by ${esc(t.host_name)}.` : '';
    return n.some(x => x) || host ? `<p class="muted">${n.some(x => x) ? `Coins for the top three: ${coinTxt(n[0])} · ${num(n[1])} · ${num(n[2])}.` : ''}${host}</p>` : '';
  }
  // ---------- coins and crest pieces ----------
  // Coins buy crest pieces (section 16 of supabase/schema.sql). A player earns 2 for a ranked win and 1 for a ranked
  // loss (their first game against that player today), 1 for an unranked win (a later game that day); a forfeit pays only
  // a ranked winner, 1. Also 5 for hosting a tournament 8 or more play in, and a tournament's prizes by place.
  // Everyone starts with the starter crest pieces; badge symbols come with their badge (CR.SYMBOL_BADGE).
  // There is no separate shop: locked pieces are bought by tapping them on the crest page (showCrest).
  const shop = { w: null, uid: null, busy: null };
  function loadWallet(force) {
    const me = ACCT.uid(); if (!me) return Promise.reject(new Error('Sign in first.'));
    if (!force && shop.w && shop.uid === me) return Promise.resolve(shop.w);
    if (shop.busy && shop.uid === me) return shop.busy;
    shop.uid = me;
    return (shop.busy = ACCT.wallet().then(w => { shop.busy = null; if (ACCT.uid() === me) { shop.w = w; ownedHeard(w && w.owned); } return w; }, e => { shop.busy = null; throw e; }));
  }
  const coinTxt = n => `🪙 ${num(n)}`;
  // features (features and testers in schema.sql): a closed one is only there for testers
  const featOk = name => !!(signedIn() && shop.w && shop.uid === ACCT.uid() && shop.w.features && shop.w.features[name]);
  const shopItem = id => shop.w && (shop.w.items || []).find(x => x.id === id);
  const owns = id => CR.FREE.includes(id) || !!(shop.w && (shop.w.owned || []).includes(id));
  const badgeName = id => { const b = BADGES.find(x => x.id === id); return b ? b.name : id; };
  // why a piece is locked: its price, or the badge it comes with
  function lockTxt(id) {
    const it = shopItem(id);
    if (!it) return 'Not sold';
    return it.badge ? `Earn ${badgeName(it.badge)}` : coinTxt(it.price);
  }
  // a little picture of one piece, drawn on the player's own crest so they can see what it would look like
  function itemPic(id, base, name, size) {
    const [kind, k] = id.split(':');
    if (kind === 'paint') return `<span class="pswatch" style="--c:${CR.hex(k)}"></span>`;
    const c = Object.assign({}, base, { shape: { s: k }, pattern: { p: k }, symbol: { c: k } }[kind]);
    return CR.svg(c, name, size || 40);
  }
  // tapping a piece you don't own: buy it, or hear which badge it comes with. Resolves true when bought.
  function offerItem(id, back) {
    const it = shopItem(id), w = shop.w, nm = esc(CR.itemName(id)), me = ACCT.uid();
    const base = CR.clean(ACCT.profile.crest) || CR.defaultFor(me), pic = itemPic(id, base, ACCT.profile.username, 80);
    if (!it || !w) return;
    if (it.badge) {
      const b = BADGES.find(x => x.id === it.badge);
      openSheet(`<h3>${nm}</h3><div class="crbig">${pic}</div>
        <p style="text-align:center">This one can't be bought. It comes with the <b>${b ? b.icon + ' ' + esc(b.name) : esc(it.badge)}</b> badge.</p>
        ${b && b.how ? `<p class="muted" style="text-align:center">${b.how}</p>` : ''}
        <button class="btn ghost" ${son(back)}>Back</button>`, back);
      return;
    }
    let busy = false, err = '';
    const buy = async () => {
      if (busy) return; busy = true; draw();
      try {
        shop.w = await ACCT.buy(id); SFX.play('good');
        toast(`${CR.itemName(id)} is yours.`); back(id);
      } catch (e) { busy = false; err = e.message; draw(); }
    };
    function draw() {
      sheetH = [];
      const short = it.price > w.coins;
      openSheet(`<h3>${nm}</h3><div class="crbig">${pic}</div>
        <p style="text-align:center">${coinTxt(it.price)} · you have ${coinTxt(w.coins)}</p>
        ${short ? `<p class="muted" style="text-align:center">You need ${num(it.price - w.coins)} more. Play games to earn coins.</p>` : ''}
        ${err ? `<p class="status">${esc(err)}</p>` : ''}
        <button class="btn" ${busy || short ? 'disabled' : ''} ${son(buy)}>${busy ? 'Buying…' : `Buy for ${coinTxt(it.price)}`}</button>
        <button class="btn ghost" ${son(back)}>Not now</button>`, back);
    }
    draw();
  }
  // how coins are earned and spent: one list for the Wallet sheet and the Rules page, so the two never disagree
  function coinRulesHtml() {
    return `<p class="step">Earning coins</p>
      <ul class="earn"><li>🪙 10 to start with, for every new player</li>
        <li>🪙 2 for a ranked win, 1 for a ranked loss</li>
        <li>🪙 1 for a friendly win (a later game against the same player that day)</li>
        <li>🪙 1 for a ranked win by forfeit. Forfeiting, or a friendly won by forfeit, earns nothing.</li>
        ${featOk(HOSTED) ? `<li>🪙 5 for hosting a tournament that 8 or more play in</li>
        <li>🪙 Prizes in a player's tournament: 5 to the champion with 8 players, 15 · 10 · 5 with 16, 25 · 15 · 10 · 5 with 32</li>` : ''}
        <li>🪙 25 · 15 · 10 for the top three in the Christmas and Summer Tournaments</li>
        <li>Tournament games pay nothing on their own.</li></ul>
      <p class="step">Spending coins</p>
      <ul class="earn"><li>${pour('🍺 <b>Enjoy a draught</b>')} at the table: 🪙 1, or 🪙 2 for a round for you and your opponent</li>
        <li>🛡️ <b>Decorate your crest</b> with new paints, patterns, shapes and symbols, on your You page under Crest</li>
        ${mintOk() ? `<li>⚒️ <b>Mint a new Player card</b> of your own in the Mint, from ${coinTxt(MT.COIN)}. The Mint is on your You page</li>` : ''}
        ${ARCADE_OPEN ? '<li>🕹️ Arcade credits: 🪙 1 buys 1 credit on a machine</li>' : ''}</ul>
      <p class="muted">Coins can't be bought with real money.</p>`;
  }
  // the Wallet: what the 💰 opens anywhere. Your coins, how to earn them and what they buy.
  function showWallet(back) {
    const me = ACCT.uid(); if (!me) return;
    const draw = (w, err) => { sheetH = []; openSheet(`<h3 class="wallet"><span class="wbag">💰</span> Your wallet</h3>
      <div class="purse slim"><b>${w ? coinTxt(w.coins) : '🪙 …'}</b><small>${err ? esc(err) : 'only you can see this'}</small></div>
      ${coinRulesHtml()}
      ${app.mode ? '' : `<button class="btn" ${son(() => showCrest())}>🛡️ Customize</button>`}
      <button class="btn ghost" ${son(back || closeSheet)}>${back ? 'Back' : 'Close'}</button>`, back); };
    draw(shop.w && shop.uid === me ? shop.w : null);
    loadWallet(true).then(w => { if (sheetOpen() && $('#sheet .wallet')) draw(w); }, e => draw(null, e.message));
  }
  // the crest builder, opened from your own profile. Pieces you don't own show locked; tap one to buy it.
  // Customize: your crest, then the theme and your favorite draught under it (Ruston, Dec 23 and 30). draft: a crest being worked on when the drink menu was opened
  // It lives on the You page's Crest tab (Ruston, Dec 29). During a game it is a pop-up, so the game stays put
  function showCrest() {
    const me = ACCT.uid(); if (!me || !CR) return;
    if (!app.mode) { closeSheet(); if (app.page !== 'you') setPage('you', true); return youTab('crest'); }
    const draw = () => {
      const pan = $('#sheet .sheet-panel'), top = sheetOpen() && pan ? pan.scrollTop : 0;
      sheetH = []; openSheet(`<h3>Customize</h3>${crestHtml(son, draw)}<button class="btn ghost" ${son(() => showProfile(me))}>Back</button>`);
      const p2 = $('#sheet .sheet-panel'); if (p2) p2.scrollTop = top;
    };
    draw(); if (!shop.w) { const tok = sheetTok, go = () => { if (sheetTok === tok && sheetOpen()) draw(); }; loadWallet().then(go, go); }
  }
  // the crest being put together, kept until it is saved, so a look at another tab loses nothing
  const cre = { uid: null, c: null, busy: false, err: '' };
  function crestHtml(reg, draw) {
    const me = ACCT.uid(), name = ACCT.profile.username, had = CR.clean(ACCT.profile.crest) || CR.defaultFor(me);
    if (cre.uid !== me) Object.assign(cre, { uid: me, c: null, busy: false, err: '' });
    const c = cre.c || had, set = n => { cre.c = n; cre.err = ''; draw(); }, inSheet = reg === son, back = () => { if (!inSheet) closeSheet(); draw(); };
    // keep the two field colors apart
    const fix = (key, val) => {
      const n = Object.assign({}, c, { [key]: val });
      if (key === 'a' && n.a === n.b) n.b = c.a;
      if (key === 'b' && n.a === n.b) n.a = c.b;
      set(n);
    };
    // a piece: pick it when it's yours, otherwise offer it
    const tap = (key, kind, k) => reg(() => owns(kind + ':' + k) ? fix(key, k) : offerItem(kind + ':' + k, back));
    const lockTag = id => owns(id) ? '' : `<i class="lk">🔒</i>`;
    const thumbs = (key, kind, list) => `<div class="crpick">${Object.keys(list).map(k => `<button class="crb ${c[key] === k ? 'on' : ''} ${owns(kind + ':' + k) ? '' : 'lock'}" aria-label="${list[k][0]}${owns(kind + ':' + k) ? '' : ', locked'}" title="${list[k][0]}" aria-pressed="${c[key] === k}" ${tap(key, kind, k)}>${CR.svg(Object.assign({}, c, { [key]: k }), name, 34)}${lockTag(kind + ':' + k)}</button>`).join('')}</div>`;
    const swatches = (key, keys) => `<div class="felts">${keys.map(k => `<button class="fsw ${c[key] === k ? 'on' : ''} ${owns('paint:' + k) ? '' : 'lock'}" style="--c:${CR.hex(k)}" aria-label="${CR.COLORS[k][0]}${owns('paint:' + k) ? '' : ', locked'}" title="${CR.COLORS[k][0]}" aria-pressed="${c[key] === k}" ${tap(key, 'paint', k)}>${lockTag('paint:' + k)}</button>`).join('')}</div>`;
    const save = async () => {
      if (cre.busy) return; cre.busy = true; cre.err = ''; draw();
      try {
        await ACCT.setCrest(c);
        cre.busy = false; cre.c = null; if (profs[me]) profs[me].at = 0;
        toast('Crest saved.'); draw(); if (app.mode) profOf(me);
      } catch (e) { cre.busy = false; cre.err = e.message; draw(); }
    };
    const ready = !!shop.w, owned = ready ? [...CR.FREE, ...(shop.w.owned || [])] : CR.FREE, same = JSON.stringify(CR.clean(c)) === JSON.stringify(CR.clean(had)) && !!ACCT.profile.crest;
    return `<p class="step">Your crest</p>
        <div class="crbig">${CR.svg(c, name, 110, 'Your crest')}</div>
        <p class="muted" style="text-align:center">It shows beside your name. It changes nothing about how the game plays.</p>
        ${ready ? `<div class="purse slim"><b><span class="wbag">💰</span>${coinTxt(shop.w.coins)}</b><small>your coins · tap a 🔒 piece to buy it</small></div>` : '<p class="muted" style="text-align:center">Loading your pieces…</p>'}
        <p class="step">Shape</p>${thumbs('s', 'shape', CR.SHAPES)}
        <p class="step">Pattern</p>${thumbs('p', 'pattern', CR.PATTERNS)}
        <p class="step">First color · ${CR.COLORS[c.a][0]}</p>${swatches('a', Object.keys(CR.COLORS))}
        <p class="step">Second color · ${CR.COLORS[c.b][0]}</p>${swatches('b', Object.keys(CR.COLORS))}
        <p class="step">Center</p>${thumbs('c', 'symbol', CR.CENTERS)}
        <p class="step">Center color · ${CR.COLORS[c.k][0]}</p>${swatches('k', CR.INKS)}
        <p class="muted" style="margin-top:12px">The letter is always the first letter of your username. 🔒 pieces cost coins, except symbols, which come with badges.</p>
        <button class="link" ${reg(() => showWallet(back))}>💰 How to earn coins</button>
        ${cre.err ? `<p class="status">${esc(cre.err)}</p>` : ''}
        <div class="crsave"><button class="btn alt" ${reg(() => set(CR.random(owned)))}>Surprise me</button>
          <button class="btn" ${cre.busy || !ready || same || !CR.needs(c).every(owns) ? 'disabled' : ''} ${reg(save)}>${cre.busy ? 'Saving…' : same ? 'Saved' : `${CR.svg(c, name, 24)} Save crest`}</button></div>
        <p class="step">Theme</p>${feltPicker(reg, () => { if (inSheet) draw(); else back(); })}
        ${favRow({ id: me, username: name }, reg, inSheet ? () => showCrest() : null)}`;
  }
  // ---------- minting a card ----------
  // A player says what the card should be, one step at a time (showMake), the function card-make puts it together, they look at it (showMade) and send it to the admins.
  // mint.js holds the lists and the points, section 54 of schema.sql takes the coins. Hidden: only who may use card_minting sees it. What was typed lives on this device
  // until the card is ordered; the rest comes from the database.
  const MT = window.MOTLEY_MINT, MINTING = 'card_minting';
  const mintOk = () => !!MT && featOk(MINTING);
  const MSTATUS = { pending: ['Waiting', 'Waiting to be approved.'], returned: ['Sent back', 'Say what to change and send it again.'], approved: ['In the deck', 'In the Motley Deck.'], rejected: ['Turned down', 'Your coins came back.'] };
  // ranked games it takes to open the Mint (mint_goal in the database): none since Dec 29, it is open to everyone
  const mintGoal = () => { const w = walletMine(); return (w && w.mint_goal) || 0; };
  const mintLeft = () => { const w = walletMine(); return w && w.ranked != null ? Math.max(0, mintGoal() - w.ranked) : 0; };
  // the You page keeps your cards; making one happens in the Mint, off the Tavern
  function mintRow() {
    if (!mintOk()) return '';
    return `<button class="favrow deckrow" ${on(() => showMyCards())}><span class="deckico">🃏</span><span><small>Made in the Mint</small><b>My cards</b></span>${mdot.uid === ACCT.uid() && mdot.news ? reddot(mdot.news) : '<em>›</em>'}</button>`;
  }
  // what was typed so far: { step, name, about, attack1, attack2, ideas, extra }
  const mintDraft = () => { const d = store.get('pkm-make'); return d && typeof d === 'object' && ['name', 'about', 'attack1', 'attack2', 'ideas'].some(k => typeof d[k] === 'string' && d[k].trim()) ? d : null; };
  // the card as it will look on the table. Nothing says what an attack costs until it is approved.
  // marks: the picture the icon maker finished for it, while the card waits (once it is in the deck its icon has them)
  function mintCard(d, def, marks) {
    const x = def || MT.build(d, { pic: marks }), cls = def || d.wish ? x.cls : 'none';
    return `<div class="pc big mintpc ${cls}">${cls === 'none' ? '' : `<span class="clsb">${suitSym(cls)}</span>`}<div class="ic">${x.icon}</div><div class="nm">${esc(x.name)}</div>
      <div class="meta"><span>${cls === 'none' ? 'Class to come' : `${suitSym(cls)} ${CL(cls).name}`}</span><span>Retreat ${retreatText(x.retreat)}</span></div>
      <div class="hpbar" style="--w:100%"></div><div class="hptxt">${x.hp} / ${x.hp} HP</div>
      <div class="atks">${x.attacks.map(a => `<div class="atk"><div class="atop"><span><b>${esc(a.name)}</b>${affIcon(a)}</span><strong class="admg">${dmgText(a)}</strong></div>${def ? `<div class="aneed">Needs ${costText(a, x.cls)}</div>` : ''}</div>`).join('')}</div></div>`;
  }
  // what the card does, in the game's words
  function mintWords(d, def) {
    const x = def || MT.build(d);
    return `${x.ability ? `<p class="abline"><b>Ability.</b> ${esc(x.ability)}</p>` : ''}${x.attacks.map(a => `<p><b>${esc(a.name)}</b> ${dmgText(a)}${a.text ? ' · ' + esc(a.text) : ''}</p>`).join('')}`;
  }
  // ---------- the Mint: a room of its own, off the Tavern (Ruston, Dec 28) ----------
  // mroom: your cards, asked for when you walk in. In a game the same things show on a sheet, so nobody leaves the table by accident.
  // orders: cards being made, or waiting for you to look at them (my_orders). state: are the elves awake (mint_state)
  const mroom = { uid: null, at: 0, list: null, orders: [], err: '', busy: null, state: null };
  const mintSheet = () => sheetOpen() && !!$('#sheet .mhome');
  function mintLoad(force) {
    const me = ACCT.uid(); if (!me) return Promise.resolve();
    if (mroom.uid !== me) Object.assign(mroom, { uid: me, at: 0, list: null, orders: [], err: '', busy: null, state: null });
    if (mroom.busy && !force) return mroom.busy;
    if (!force && Date.now() - mroom.at < 3e4) return Promise.resolve();
    mroom.at = Date.now();
    if (mdot.news) { mdot.news = 0; ACCT.mintSeen(); navPaint(); }
    const p = mroom.busy = Promise.all([ACCT.myCards(), ACCT.mintState().catch(() => null), ACCT.myOrders(), loadWallet(true).catch(() => null)]).then(([l, st, os]) => { if (mroom.uid !== me) return;
      mroom.list = l; mroom.state = st; mroom.orders = os; mroom.err = ''; const on = os.find(o => o.state === 'making'); if (on && !elves.on) elfWatch(on); }, e => { mroom.err = e.message; })
      .then(() => { if (mroom.busy === p) mroom.busy = null; mintPaint(); });
    return p;
  }
  // draws the room again, or the sheet that stands in for it
  function mintPaint() {
    if (mintSheet()) return drawMintSheet();
    if (!app.mode && app.page === 'mint') { const y = window.scrollY; render(); window.scrollTo(0, y); }
  }
  function drawMintSheet() {
    const p = $('#sheet .sheet-panel'), y = mintSheet() && p ? p.scrollTop : 0; sheetH = [];
    openSheet(`<div class="mint mhome"><h3>⚒️ The Mint</h3>${mintRoom(son)}<button class="btn ghost" ${son(closeSheet)}>Close</button></div>`); elfTick(); if (y) $('#sheet .sheet-panel').scrollTop = y;
  }
  function showMint() {
    if (!mintOk()) return;
    mroom.at = 0;
    if (app.mode) { drawMintSheet(); mintLoad(); return; }
    closeSheet(); if (app.page === 'mint') mintLoad(true).catch(() => { }); else setPage('mint', true);
    if (app.page === 'mint') { render(); window.scrollTo(0, 0); }
  }
  function renderMint() {
    handlers = [];
    if (ACCT.ready && !signedIn()) { app.page = 'tavern'; return renderTavern(); }
    if (!mintOk()) { // straight from a link: the wallet says who may come in
      const known = signedIn() && shop.w && shop.uid === ACCT.uid();
      if (known) return goTab('you');
      $('#app').innerHTML = '<div class="lobby library mintroom"><p class="muted">One moment…</p></div>'; withNav();
      if (signedIn()) loadWallet().then(() => { if (app.page === 'mint' && !app.mode) render(); }, () => { if (app.page === 'mint' && !app.mode) goTab('you'); });
      return;
    }
    $('#app').innerHTML = `<div class="lobby library mintroom"><div class="mtop"><button class="tavhome" ${on(() => goTab('you'))}>← You</button><h1 class="tavttl">The Mint</h1><button class="coinpill" aria-label="Your wallet" ${on(() => showWallet())}>🪙 <span class="gcoinn">${num(shop.w.coins)}</span></button></div>
      <div class="mint">${mintRoom(on)}</div></div>`;
    withNav(); elfTick(); mintLoad();
  }
  const cardRow = (r, reg, back) => `<button class="favrow deckrow" ${reg(() => showMinted(r, back))}><span class="deckico">${r.def ? r.def.icon : MT.iconOf(r.draft, r.marks)}</span><span><small>${r.theme ? '🎲 ' : ''}${MSTATUS[r.status][0]}</small><b>${esc(r.draft.name)}</b></span><em>›</em></button>`;
  // Why no card can be made right now, or null. The Mint has so much money a month, in daily shares (Ruston, Dec 28)
  const dayTxt = t => { const d = new Date(t), n = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return n <= 0 ? 'later today' : n === 1 ? 'tomorrow' : n < 7 ? 'on ' + d.toLocaleDateString('en-US', { weekday: 'long' }) : 'on ' + d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }); };
  function mintShut() {
    const s = mroom.uid === ACCT.uid() ? mroom.state : null; if (!s || s.awake || (s.wakes && new Date(s.wakes) <= Date.now())) return null;
    return s.why === 'credit' || !s.wakes ? 'The elves are taking a nap. Try again later.' : `The elves are asleep. They made all they can for ${s.why === 'month' ? 'this month' : 'today'}. Back ${dayTxt(s.wakes)}.`;
  }
  // the day this player may have the next one made, or '' for now: one a week (Ruston, Dec 29)
  const mintNext = () => { const s = mroom.uid === ACCT.uid() ? mroom.state : null; return s && s.next && new Date(s.next) > Date.now() ? dayTxt(s.next) : ''; };
  const mintEvery = () => { const n = mroom.state ? mroom.state.days : 0; return !n ? '' : n === 7 ? ', one a week' : n === 1 ? ', one a day' : `, one every ${n} days`; };
  const myMade = () => mroom.uid === ACCT.uid() ? mroom.orders.filter(o => o.state === 'ready') : [];
  // a finished card that waits for you to look at it
  const madeRow = (o, reg) => { const v = o.versions[o.versions.length - 1]; return `<button class="favrow deckrow mready" ${reg(() => showMade(o))}><span class="deckico">${MT.iconOf(v.draft, v.marks)}</span><span><small>Ready for you to look at</small><b>${esc(v.draft.name)}</b></span>${reddot(1)}</button>`; };
  // what is in the room. The elves are always in, and busy when a card of yours is being made
  function mintRoom(reg) {
    const list = mroom.uid === ACCT.uid() ? mroom.list : null, local = mintDraft(), left = mintLeft(), have = walletMine() ? walletMine().coins : 0, made = myMade();
    const waiting = (list || []).filter(r => !r.theme && (r.status === 'pending' || r.status === 'returned')).length + made.filter(o => !o.request).length, short = MT.COIN - have;
    const them = `<div class="melves" aria-hidden="true"><i>🧝</i><i>🧝</i><i>🧝</i></div>`;
    if (left) { const n = mintGoal() - left; return `<div class="mshop">${them}<b class="msay">🔒 Not yet, traveler</b><p>Make a card nobody else has, with your name on it. It joins the Motley Deck for everyone to play.</p>
      <p><b>Play ${mintGoal()} ranked games to open the Mint.</b></p><div class="deckprog"><i style="width:${n / mintGoal() * 100}%"></i></div><p class="spcount"><b>${n}</b> of ${mintGoal()} ranked games played</p></div>${list && list.length ? `<p class="step">Your cards</p>${list.map(r => cardRow(r, reg)).join('')}` : ''}`; }
    const nap = elves.on ? null : mintShut(), next = mintNext();
    const start = waiting >= 3 ? '<p class="mshut">You have 3 cards waiting already. Let one through first.</p>'
      : `<button class="btn" ${reg(() => showMake(local))}>${local ? `Finish ${esc(MT.tidy(local.name) || 'your card')}` : next ? 'Write the next one' : 'Make a card'}</button>${local ? `<button class="link" ${reg(async () => { if (await choose('Start over?', [{ label: 'Yes, clear what I wrote', value: 1 }])) { store.del('pkm-make'); showMake(null); } })}>Start over</button>` : ''}`;
    return `<div class="mshop ${elves.on ? 'busy' : nap ? 'nap' : ''}">${them}${elves.on ? `<b class="msay" id="melfsay">${elfNow()}</b><button class="btn" ${reg(() => showElves())}>Watch the elves work</button>`
        : `<b class="msay">${nap ? `💤 ${nap}` : next ? `Next card ${next}` : 'Who shall we make?'}</b><p>${next ? `You've had your card for now. You can write the next one already, and it will be saved.` : nap ? 'You can write your card now and have it made when they wake up.' : `Think up a character. The elves build the card. Yours will be one of a kind.`}</p>${start}
          ${short > 0 ? `<p>A card is ${coinTxt(MT.COIN)}. You need ${coinTxt(short)} more: play a ranked game to earn some.</p>` : `<p>From ${coinTxt(MT.COIN)} a card${mintEvery()}.</p>`}`}</div>
      ${made.length ? `<p class="step">Ready</p>${made.map(o => madeRow(o, reg)).join('')}` : ''}
      ${mroom.err ? `<p class="status">${esc(mroom.err)}</p>` : list == null ? '<p class="muted">Fetching your cards…</p>' : list.length ? `<p class="step">Your cards · ${list.length}</p>${list.slice(0, 5).map(r => cardRow(r, reg)).join('')}${list.length > 5 ? `<button class="btn alt" ${reg(() => showMyCards())}>See all ${list.length}</button>` : ''}` : ''}
      ${app.mode ? '' : `<button class="btn alt" ${reg(() => { app.libDeck = 'minted'; setLibrary('characters', true); })}>🎭 Every card players have made</button>`}`;
  }
  // every card you made, from the You page
  function showMyCards() {
    const draw = () => { const l = mroom.uid === ACCT.uid() ? mroom.list : null; sheetH = [];
      openSheet(`<div class="mint mmine"><h3>🃏 My cards</h3>${mroom.err ? `<p class="status">${esc(mroom.err)}</p>` : l == null ? '<p class="muted">Fetching your cards…</p>' : l.length || myMade().length ? myMade().map(o => madeRow(o, son)).join('') + l.map(r => cardRow(r, son, showMyCards)).join('') : `<p>You haven't made a card yet. The Mint makes one from your own idea.</p>`}
        ${app.mode ? '' : `<button class="btn" ${son(() => showMint())}>⚒️ Go to the Mint</button>`}<button class="btn ghost" ${son(closeSheet)}>Close</button></div>`); };
    draw(); const tok = sheetTok; mintLoad(true).then(() => { if (sheetOpen() && sheetTok === tok && $('#sheet .mmine')) { draw(); if (!app.mode && app.page === 'you') loadMintDots(true); } });
  }
  // ---------- making a card, one step at a time (Ruston, Dec 29) ----------
  // 1 who it is, 2 the attacks' names, 3 ideas, 4 how strong, 5 look it over and pay. Only the name has to be there.
  const MSTEPS = ['Name your card', 'Name the attacks', 'Your ideas', 'How strong?', 'Look it over'], MLONG = 400;
  const MSTRONG = [['Regular', 'As strong as any other card'], ['A bit stronger', 'Room for about 20 more HP or damage'], ['Strong', 'About 40 more'], ['Very strong', 'About 60 more'], ['As strong as it gets', 'About 80 more']];
  const extraPrice = n => MT.price(MT.FREE + MT.STEP * n);
  function showMake(from) {
    const d = Object.assign({ step: 0, name: '', about: '', attack1: '', attack2: '', ideas: '', extra: 0 }, from || {});
    d.step = Math.max(0, Math.min(4, d.step | 0)); d.extra = Math.max(0, Math.min(4, d.extra | 0));
    let err = '', busy = false, agreed = false;
    const last = MSTEPS.length - 1, save = () => store.set('pkm-make', d);
    const wrong = n => n === 0 ? MT.nameWrong(d.name) : n === 1 ? MT.attackWrong(d.attack1) || MT.attackWrong(d.attack2) || (MT.tidy(d.attack1) && MT.tidy(d.attack1).toLowerCase() === MT.tidy(d.attack2).toLowerCase() ? 'The two attacks need different names.' : null) : null;
    const go = n => { err = n > d.step ? wrong(d.step) || '' : ''; if (!err) { d.step = n; save(); } draw(true); };
    const line = (k, label, ph) => `<label class="step" for="mk-${k}">${label}</label><input id="mk-${k}" data-k="${k}" class="tin" maxlength="24" value="${esc(d[k])}" placeholder="${esc(ph)}" autocomplete="off" enterkeyhint="next">`;
    const text = (k, label, ph, rows) => `<label class="step" for="mk-${k}">${label}</label><textarea id="mk-${k}" data-k="${k}" class="tin" rows="${rows}" maxlength="${MLONG}" placeholder="${esc(ph)}">${esc(d[k])}</textarea><p class="muted mcount" id="mk-${k}-n">${d[k].length} of ${MLONG}</p>`;
    function body() {
      if (d.step === 0) return `${line('name', 'Name', 'Such as Goth Baddie')}${text('about', 'Who is it?', 'Such as: moody girl who runs the school darkroom. Hates everyone, loves her cat.', 4)}
        <p class="muted">Tell us about the character: who they are, how they act, what they look like. The more you write, the closer the card gets.</p>`;
      if (d.step === 1) return `<p>Every card has two attacks. Leave one empty and the elves will name it to fit.</p>${line('attack1', 'First attack, the quick one', 'Such as Boot Stomp')}${line('attack2', 'Second attack, the big one', 'Such as Fatal Kiss')}`;
      if (d.step === 2) return `<p>Anything you want on the card. The numbers, what an attack does, what the icon looks like. Leave it empty and the elves will surprise you.</p>${text('ideas', 'Ideas and suggestions', 'Write whatever comes to mind', 5)}
        <div class="box mideas"><b>For example</b><ul><li>Really high HP with small attacks</li><li>The icon should be black lips with fangs</li><li>The second attack puts people to sleep</li><li>Fast, so it can leave the Arena easily</li></ul></div>`;
      if (d.step === 3) return `<p>A stronger card costs more coins, and its attacks need more pips. You have ${coinTxt(shop.w ? shop.w.coins : 0)}.</p>${MSTRONG.map(([l, sub], n) => `<button type="button" class="opt mopt ${d.extra === n ? 'on' : ''}" aria-pressed="${d.extra === n}" ${son(() => { d.extra = n; save(); draw(); })}><span>${l}<small>${sub}</small></span><i class="mpt">${coinTxt(extraPrice(n))}</i></button>`).join('')}`;
      const row = (n, label, val, none) => `<div class="mlook"><div><small>${label}</small><p class="${val ? '' : 'muted'}">${esc(val || none)}</p></div><button class="link" aria-label="Change: ${label}" ${son(() => go(n))}>Change</button></div>`, t = k => MT.tidy(d[k]);
      const cost = extraPrice(d.extra), have = shop.w ? shop.w.coins : 0, short = cost - have, nap = mintShut(), next = mintNext();
      return `${row(0, 'Name', t('name'), '')}${row(0, 'Who it is', t('about'), 'Left to the elves')}${row(1, 'Attacks', t('attack1') || t('attack2') ? `${t('attack1') || '(elves pick)'} and ${t('attack2') || '(elves pick)'}` : '', 'Left to the elves')}${row(2, 'Ideas', t('ideas'), 'Left to the elves')}${row(3, 'Power', `${MSTRONG[d.extra][0]}, ${cost} coins`, '')}
        <div class="box"><b>What happens next</b><ol class="mnext"><li>The elves build your card. It takes about a minute.</li><li>You see it, and can ask for one change.</li><li>You send it in. Once it's approved, it's in the Motley Deck.</li></ol></div>
        <button type="button" class="opt mopt magree ${agreed ? 'on' : ''}" role="checkbox" aria-checked="${agreed}" ${son(() => { agreed = !agreed; err = ''; draw(); })}><i>${agreed ? '✓' : ''}</i><span>${esc(MT.AGREE[1])}</span></button><p class="muted"><a class="link" href="terms.html#cards" target="_blank" rel="noopener">Read the full terms</a></p>
        <p>You pay ${coinTxt(cost)} and have ${coinTxt(have)}. If the card can't be made or gets turned down, every coin comes back.</p>${next ? `<p class="mshut">⏳ You've had your card for now${mintEvery()}. You can make this one ${next}. What you wrote is saved.</p>` : nap ? `<p class="mshut">💤 ${nap} What you wrote is saved.</p>` : ''}${err ? `<p class="status" id="mkerr" role="alert">${esc(err)}</p>` : ''}
        <button class="btn" ${busy || nap || next || !shop.w || short > 0 || !agreed || elves.on ? 'disabled' : son(order)}>${busy ? 'One moment…' : shop.w && short > 0 ? `You need ${coinTxt(short)} more` : elves.on ? 'The elves are busy with your last one' : `Make it for ${coinTxt(cost)}`}</button>`;
    }
    async function order() {
      if (busy) return; const at = [0, 1].find(n => wrong(n)); if (at != null) { d.step = at; err = wrong(at); return draw(true); }
      busy = true; err = ''; draw(); const brief = Object.fromEntries(['name', 'about', 'attack1', 'attack2', 'ideas'].map(k => [k, MT.tidy(d[k])]));
      try { const x = await ACCT.cardMake({ brief, extra: d.extra, price: extraPrice(d.extra), terms: MT.AGREE[0] }); store.del('pkm-make'); elfWatch({ id: x.order, secs: 0, brief }); mintPaint(); showElves(); loadWallet(true).then(() => { if (!mintSheet()) mintPaint(); }, () => { }); }
      catch (e) { busy = false; err = e.message; if (sheetOpen() && $('#sheet .mmake')) draw(); else toast(err); }
    }
    function draw(top) {
      const pan = $('#sheet .sheet-panel'), at = !top && sheetOpen() && pan ? pan.scrollTop : 0, n = d.step; sheetH = [];
      const empty = n === 1 ? !MT.tidy(d.attack1) && !MT.tidy(d.attack2) : n === 2 && !MT.tidy(d.ideas);
      openSheet(`<div class="mint mmake"><p class="mstepn">Step ${n + 1} of ${last + 1}</p><div class="mdots" aria-hidden="true">${MSTEPS.map((_, i) => `<i class="${i < n ? 'done' : i === n ? 'on' : ''}"></i>`).join('')}</div><h3>${MSTEPS[n]}</h3>
        ${body()}${err && n < last ? `<p class="status" id="mkerr" role="alert">${esc(err)}</p>` : ''}
        ${n < last ? `<button class="btn" id="mknext" ${son(() => go(n + 1))}>${empty ? 'Let the elves decide' : 'Next'}</button>` : ''}
        <div class="${n ? 'row2' : ''}">${n ? `<button class="btn ghost" ${busy ? 'disabled' : son(() => go(n - 1))}>Back</button>` : ''}<button class="btn ghost" ${busy ? 'disabled' : son(() => { save(); showMint(); })}>Save for later</button></div></div>`);
      // typing doesn't draw the page again, or the keyboard would close
      for (const el of document.querySelectorAll('#sheet .mmake [data-k]')) {
        el.oninput = () => { d[el.dataset.k] = el.value; save(); const c = $(`#mk-${el.dataset.k}-n`), nx = $('#mknext'), er = $('#mkerr'); if (c) c.textContent = `${el.value.length} of ${MLONG}`; if (er) er.remove();
          if (nx && (n === 1 || n === 2)) nx.textContent = (n === 1 ? MT.tidy(d.attack1) || MT.tidy(d.attack2) : MT.tidy(d.ideas)) ? 'Next' : 'Let the elves decide'; };
        if (el.tagName === 'INPUT') el.onkeydown = e => { if (e.key !== 'Enter') return; e.preventDefault(); const all = [...document.querySelectorAll('#sheet .mmake [data-k]')], nx = all[all.indexOf(el) + 1]; if (nx) nx.focus(); else go(n + 1); };
      }
      const p2 = $('#sheet .sheet-panel'); if (p2) p2.scrollTop = at;
    }
    draw(true);
    if (!shop.w || !mroom.state) mintLoad(true).then(() => { if (sheetOpen() && $('#sheet .mmake') && d.step > 2 && !busy) draw(); }, () => { });
  }
  // elves.on: the order being made. The function card-make goes on when the game is closed.
  const elves = { on: null, tok: null };
  // What the player reads meanwhile (Ruston, Dec 27): the machine elves make the card. One line of each step, picked by the order's number, so that it
  // stays the same when the sheet is opened again and differs from card to card. A nod for those who know: never name a substance here, kids play.
  const ELVES = [
    ['Knocking on the wall behind the Mint', 'Ringing the tiny bell for the machine elves', 'Sliding your coins under the door that isn\'t there', 'Asking the machine elves nicely'],
    ['The machine elves are here. All of them. At once', 'The machine elves say welcome back. You have never been here', 'The machine elves were already here', 'The machine elves are cheering. Nobody knows why'],
    ['Unfolding the workshop into its extra corners', 'Taking the lid off the room', 'Turning the workshop inside out, for the light', 'Winding up the geometry'],
    ['Singing your card into a shape', 'Reading what you wrote out loud. The room is taking notes', 'Everybody is showing everybody something. Please look at one at a time', 'Bouncing ideas off the ceiling. The ceiling has notes'],
    ['Saying its name in a language made of colors', 'Voting on your ideas. It was unanimous. It was also Tuesday', 'Whispering its name to a teapot, to see if it laughs', 'Spelling its name backwards to check for leaks'],
    ['Pouring in the hit points. Some spilled', 'Teaching it two attacks and one bad habit', 'Tightening the attacks with a very small wrench', 'Asking it who hurt it. Writing that down as a power'],
    ['Painting it with a brush that is also an elf', 'Mixing a color you haven\'t met', 'Dressing it up. It has opinions', 'Gluing on the details. Do not touch the glue'],
    ['Holding it up to the light. The light holds it back', 'Checking that it\'s real. Define real', 'Showing it to the oldest elf. He nodded, or he\'s asleep', 'Shaking it to see if anything falls out'],
    ['Folding the room back up. Mind your fingers', 'The elves are waving goodbye. Act natural', 'Remember what you saw. You won\'t', 'Putting it in your pocket from the inside'],
  ];
  const ELVES_LATE = ['One elf went back for his hat', 'Time is a circle in here. Almost done', 'They want to show you one more thing', 'The elves are reading the instructions. Finally', 'Still here. So are they'];
  const elfStep = 5; // seconds a line stays: the nine of them take about as long as a card
  function elfLines(id, s) {
    const n = Math.floor(s / elfStep), say = k => k < ELVES.length ? ELVES[k][(id * 7 + k * (1 + id % 3)) % ELVES[k].length] : ELVES_LATE[(id + k) % ELVES_LATE.length];
    return [Math.max(0, n - 3), n - 2, n - 1, n].filter((k, i, l) => k >= 0 && l.indexOf(k) === i).map(k => [say(k), k === n]);
  }
  const elfHtml = on => elfLines(on.id, Math.max(0, Date.now() - on.at) / 1e3).map(([t, now]) => `<li class="${now ? 'now' : ''}"><i aria-hidden="true">${now ? '' : '✓'}</i><span>${esc(t)}${now && !/[.?!]$/.test(t) ? '…' : ''}</span></li>`).join('');
  // the line they are on, in the room itself
  const elfNow = () => { const l = elfLines(elves.on.id, Math.max(0, Date.now() - elves.on.at) / 1e3).pop(); return esc(l[0]) + (/[.?!]$/.test(l[0]) ? '' : '…'); };
  let elfTm = null;
  function elfTick() {
    clearInterval(elfTm); if (!elves.on) return;
    elfTm = setInterval(() => { const el = elves.on && $('#melfsay'); if (!el) return clearInterval(elfTm); const h = elfNow(); if (el.innerHTML !== h && el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; } }, 500);
  }
  function showElves() {
    if (!elves.on) return showMint();
    sheetH = [];
    openSheet(`<div class="mint mwait"><h3>The machine elves are on it</h3><div class="mback"><b>${esc(elves.on.name)}</b></div><div class="melves" aria-hidden="true"><i>🧝</i><i>🧝</i><i>🧝</i></div><ul id="mluck" class="msteps" aria-hidden="true">${elfHtml(elves.on)}</ul>
      <p class="muted" role="status">It takes about a minute. You can close this and play on.</p><button class="btn ghost" ${son(closeSheet)}>Close</button></div>`);
    const on = elves.on, tok = elves.tok = sheetTok; let was = $('#mluck').innerHTML;
    const tick = setInterval(() => { const el = elves.on === on && sheetOpen() && sheetTok === tok && $('#mluck'); if (!el) return clearInterval(tick); const h = elfHtml(on); if (h !== was) { was = h; el.innerHTML = h; } }, 500);
  }
  // asks how an order is going until it is done. o: { id, secs, brief, request }
  function elfWatch(o) {
    if (elves.on && elves.on.id === o.id) return;
    const me = ACCT.uid(), on = elves.on = { id: o.id, name: (o.brief && o.brief.name) || 'Your card', at: Date.now() - (o.secs || 0) * 1e3 }, here = () => elves.on === on && sheetOpen() && sheetTok === elves.tok;
    const over = (say, show) => { const seen = here() || (!sheetOpen() && !app.mode && app.page === 'mint'); elves.on = null; mintLoad(true).then(duelPaint); mintPaint(); duelPaint(); if (seen) show(); else toast(say); };
    (async function ask() {
      if (elves.on !== on) return; if (ACCT.uid() !== me) { elves.on = null; return; }
      const l = await ACCT.myOrders().catch(() => null), x = l && l.find(y => y.id === on.id);
      if (elves.on !== on) return;
      if (x && x.state !== 'making') {
        mroom.orders = l;
        if (x.state === 'failed') return over(`${on.name} did not work out. Your coins are back.`, () => { sheetH = []; openSheet(`<div class="mint"><h3>That one didn't work out</h3><p>The elves could not make ${esc(on.name)}. Your ${coinTxt(x.paid)} are back in your wallet, and what you wrote is still here.</p><button class="btn" ${son(() => { const d = Object.assign({ step: 4, extra: x.extra }, x.brief); store.set('pkm-make', d); showMake(d); })}>Try again</button><button class="btn ghost" ${son(() => showMint())}>Back to the Mint</button></div>`); });
        if (x.state === 'sent') return over('The change did not work out. Ask for it again in the Mint.', () => showMint());
        return over(x.broke ? `The change to ${on.name} did not work out.` : `${on.name} is ready! Look at it in the Mint.`, () => showMade(x));
      }
      setTimeout(ask, 3000);
    })();
  }
  // the finished card: send it in, or ask for the one change. With two versions, either one can be sent.
  function showMade(o, reveal) {
    let at = o.versions.length - 1, err = '', busy = false, fix = null; // fix: { text, name } while a change is being written
    const first = reveal !== false; if (first) SFX.play('good');
    function draw(flip) {
      const v = o.versions[at], two = o.versions.length > 1; sheetH = [];
      if (fix) return changeSheet({ card: `<div class="mintshow">${mintCard(v.draft, null, v.marks)}</div>`, order: o.id, fix, back: () => { fix = null; draw(); } });
      openSheet(`<div class="mint mmade"><h3>${esc(v.draft.name)}!</h3>${two ? `<div class="subtabs two">${['Before', 'After your change'].map((l, i) => `<button class="opt ${at === i ? 'on' : ''}" aria-pressed="${at === i}" ${son(() => { at = i; draw(); })}>${l}</button>`).join('')}</div>` : ''}
        <div class="mintshow ${flip ? 'mreveal' : ''}">${mintCard(v.draft, null, v.marks)}</div>${mintWords(v.draft)}${v.say ? `<div class="box"><b>From the elves</b><p>${esc(v.say)}</p></div>` : ''}
        ${o.broke ? '<p class="status">The change did not work out, so your card is as it was. You can ask again.</p>' : ''}${err ? `<p class="status" role="alert">${esc(err)}</p>` : ''}
        <button class="btn" ${busy ? 'disabled' : son(send)}>${busy ? 'Sending…' : two ? 'Send this one in' : 'I love it, send it in'}</button>
        ${o.left > 0 ? `<button class="btn alt" ${busy ? 'disabled' : son(() => { fix = { text: '', name: v.draft.name }; draw(); })}>Ask for a change · 1 left</button>` : ''}
        <p class="muted">${o.left > 0 ? '' : o.request ? '' : 'You had your one change. '}Its class and what its attacks cost are settled when it's approved.</p><button class="btn ghost" ${busy ? 'disabled' : son(() => showMint())}>Decide later</button></div>`);
      const p = $('#sheet .sheet-panel'); if (p && flip) p.scrollTop = 0;
    }
    async function send() {
      busy = true; err = ''; draw();
      try { await ACCT.cardSend(o.id, at); mroom.orders = mroom.orders.filter(x => x.id !== o.id); SFX.play('good'); toast(`${o.versions[at].draft.name} is off to be approved!`); showMint(); }
      catch (e) { busy = false; err = e.message; draw(); }
    }
    draw(first);
  }
  // what should change, in the player's words. p: { card: the card as it is, order, fix: { text, name }, said: an admin's words, back }
  function changeSheet(p) {
    let err = '', busy = false;
    const draw = () => { sheetH = [];
      openSheet(`<div class="mint mfix"><h3>What should change?</h3>${p.card}${p.said ? `<div class="box"><b>A word from the mint</b><p>${esc(p.said)}</p></div>` : ''}
        <label class="step" for="mfname">Name</label><input id="mfname" class="tin" maxlength="24" value="${esc(p.fix.name)}" autocomplete="off" enterkeyhint="next">
        <label class="step" for="mftext">The change</label><textarea id="mftext" class="tin" rows="4" maxlength="${MLONG}" placeholder="Longer fangs, and make the big attack hit harder">${esc(p.fix.text)}</textarea>
        <p class="muted">${p.said ? 'Everything you don\'t mention stays as it is.' : 'You get one change, so put everything in. What you don\'t mention stays as it is.'}</p>${err ? `<p class="status" role="alert">${esc(err)}</p>` : ''}
        <button class="btn" ${busy || elves.on ? 'disabled' : son(async () => {
          err = MT.nameWrong(p.fix.name) || (!MT.tidy(p.fix.text) && MT.tidy(p.fix.name) === p.was ? 'Say what should change.' : ''); if (err) return draw();
          busy = true; draw();
          try { await ACCT.cardMake({ order: p.order, text: MT.tidy(p.fix.text), name: MT.tidy(p.fix.name) }); elfWatch({ id: p.order, secs: 0, brief: { name: MT.tidy(p.fix.name) } }); mintPaint(); showElves(); }
          catch (e) { busy = false; err = e.message; if (sheetOpen() && $('#sheet .mfix')) draw(); else toast(err); }
        })}>${busy ? 'One moment…' : elves.on ? 'The elves are busy' : 'Make the change'}</button><button class="btn ghost" ${busy ? 'disabled' : son(p.back)}>Never mind</button></div>`);
      const n = $('#mfname'), t = $('#mftext'); n.oninput = () => { p.fix.name = n.value; }; t.oninput = () => { p.fix.text = t.value; }; };
    p.was = p.fix.name; draw();
  }
  // one of your cards that was sent
  function showMinted(r, back) {
    back = back || (app.mode || app.page !== 'mint' ? () => showMint() : closeSheet);
    const back2 = !r.theme && r.status === 'returned', done = myMade().find(o => o.request === r.id);
    sheetH = [];
    openSheet(`<div class="mint"><h3>${esc(r.draft.name)}</h3><div class="mintshow">${mintCard(r.draft, r.def, r.marks)}</div>${mintWords(r.draft, r.def)}
      <p><b>${MSTATUS[r.status][0]}.</b> ${r.status === 'approved' && r.live === false ? 'Out of the deck for now.' : MSTATUS[r.status][1]}</p>
      ${r.note ? `<div class="box"><b>A word from the mint</b><p>${esc(r.note)}</p></div>` : ''}
      ${back2 && done ? `<button class="btn" ${son(() => showMade(done))}>See the changed card</button>` : back2 && r.order ? `<button class="btn" ${son(() => changeSheet({ card: `<div class="mintshow">${mintCard(r.draft, null, r.marks)}</div>`, order: r.order, said: r.note, fix: { text: '', name: r.draft.name }, back: () => showMinted(r, back) }))}>Say what to change</button>` : ''}
      ${back2 ? `<button class="btn ghost" ${son(async () => {
          if (!await choose(`Give up on ${r.draft.name}?`, [{ label: 'Yes, give it up', sub: `Your ${coinTxt(r.paid)} come back`, value: 1 }])) return showMinted(r, back);
          try { await ACCT.cardWithdraw(r.id); toast('Your coins are back in your wallet.'); loadWallet(true).catch(() => { }); } catch (e) { toast(e.message); } showMint(); })}>Give it up for the coins</button>` : ''}
      <button class="btn ghost" ${son(back)}>Back</button></div>`);
  }
  // The admin's editor for a waiting card (players used to build their cards here): the card and its power on top, one page of choices at a time under it. back: draws the approval page again.
  const MPAGES = [['look', 'Look'], ['stats', 'Body'], ['power', 'Power'], ['attacks', 'Attacks']];
  function showCardEdit(r, marks, back) {
    const d = JSON.parse(JSON.stringify(r.draft)), look = x => JSON.stringify(['icon', 'tint', 'hair', 'accent', 'art'].map(k => MT.pack(x)[k])), was = look(d);
    let page = 'look', pickFor = null, busy = false, err = '', group = Object.keys(MT.ICONS).find(g => MT.ICONS[g].some(x => x.i === MT.skinned(d.icon, 0))) || Object.keys(MT.ICONS)[0], find = '', skin = MT.skinOf(d.icon); // pickFor: [attack, 'effect' or 'drawback'] while that list is open
    const save = () => { };
    const set = fn => son(() => { fn(); err = ''; save(); draw(); });
    const go = p => son(() => { page = p; pickFor = null; draw(true); });
    const pts = n => `<i class="mpt ${n < 0 ? 'back' : ''}">${n > 0 ? '+' : ''}${n}</i>`;
    const step = (label, val, less, more) => `<div class="mstep"><b>${label}</b><button ${less || 'disabled'} aria-label="Less ${label}">−</button><strong>${val}</strong><button ${more || 'disabled'} aria-label="More ${label}">+</button></div>`;
    const opt = (sel, label, sub, n, fn, off) => `<button class="opt mopt ${sel ? 'on' : ''}" ${off ? 'disabled' : set(fn)} aria-pressed="${!!sel}"><span>${label}${sub ? `<small>${sub}</small>` : ''}</span>${n == null ? '' : pts(n)}</button>`;
    // typing changes the card without drawing the page again, or the keyboard would close
    const input = (id, val, ph, put) => { inputs.push([id, put]); return `<input id="${id}" class="tin" maxlength="24" value="${esc(val || '')}" placeholder="${esc(ph)}" autocomplete="off" enterkeyhint="done">`; };
    let inputs = [];
    // as it is, then the 12 colors. what: tint, hair or accent
    const colorRow = (name, what) => `<p class="step">${name}</p><div class="felts mtints">${[['As it is'], ...MT.COLORS].map(([n, c], i) => `<button class="fsw ${(d[what] || 0) === i ? 'on' : ''}" aria-label="${name}: ${n}" title="${n}" aria-pressed="${(d[what] || 0) === i}" ${c ? `style="background:${c}"` : ''} ${set(() => { d[what] = i; })}>${i ? '' : MT.iconOf({ icon: d.icon })}</button>`).join('')}</div>`;
    // one group of icons, or what the search found
    const iconGrid = () => { const l = find.trim() ? MT.findIcons(find) : MT.ICONS[group], now = MT.skinned(d.icon, 0);
      return l.map(x => `<button class="crb ${now === x.i ? 'on' : ''}" aria-label="${esc(x.w.split(' ').slice(0, 3).join(' '))}" aria-pressed="${now === x.i}" ${set(() => { d.icon = MT.skinned(x.i, skin); })}>${MT.iconOf({ icon: MT.skinned(x.i, skin) })}</button>`).join('') || '<p class="muted">No icon like that. Try another word.</p>'; };
    function head() {
      const n = MT.points(d), cost = MT.price(n), k = MT.steps(n), room = MT.FREE + MT.STEP * (k || 0);
      return `<div class="minttop">${mintCard(d, null, look(d) === was ? marks : null)}<div class="mintpow"><small>Power</small><b class="${cost == null ? 'over' : ''}">${n}<i> of ${cost == null ? MT.MAX : room}</i></b>
        <div class="mbar"><i style="width:${Math.min(100, n / MT.MAX * 100)}%" class="${cost == null ? 'over' : k ? 'paid' : ''}"></i><u style="left:${MT.FREE / MT.MAX * 100}%"></u></div>
        <small>${cost == null ? 'Too much for one card. Take something off.' : cost > r.paid ? `More than the ${coinTxt(r.paid)} they paid for. It costs them nothing.` : `They paid ${coinTxt(r.paid)}.`}</small></div></div>`;
    }
    function body() {
      if (page === 'look') return `<p class="step">Name</p>${input('mname', d.name, 'What is it called?', v => { d.name = v; })}
        <p class="step">Icon</p><input id="mfind" class="tin" type="search" maxlength="24" value="${esc(find)}" placeholder="Search ${num(MT.iconList().length)} icons" aria-label="Search the icons" autocomplete="off" enterkeyhint="search">
        <div class="mgroups">${Object.keys(MT.ICONS).map(g => `<button class="opt ${g === group ? 'on' : ''}" aria-pressed="${g === group}" ${son(() => { group = g; find = ''; gridAt = 0; draw(); })}>${MT.iconOf({ icon: MT.ICONS[g][0].i })} ${g}</button>`).join('')}</div>
        <div class="micons" id="micons">${iconGrid()}</div>
        ${MT.copyOf(d) ? `<div class="box"><b>This icon belongs to ${esc(MT.copyOf(d))}</b><p>Give yours another color, or ask below for something to be added.</p></div>` : ''}
        ${d.icon ? `${colorRow('Main color', 'tint')}
        ${MT.hasSkin(d.icon) ? `<p class="step">Skin</p><div class="felts mtints mskins">${[0, 1, 2, 3, 4, 5].map(n => { const now = MT.skinOf(d.icon) === n && !(d.tint && MT.partsOf(d.icon).includes('f')); return `<button class="fsw ${now ? 'on' : ''}" aria-label="${['Yellow', 'Light', 'Medium light', 'Medium', 'Medium dark', 'Dark'][n]}" aria-pressed="${now}" ${set(() => { skin = n; d.icon = MT.skinned(d.icon, n); if (MT.partsOf(d.icon).includes('f')) d.tint = 0; })}>${MT.iconOf({ icon: MT.skinned(d.icon, n) })}</button>`; }).join('')}</div>` : ''}
        ${MT.partsOf(d.icon).includes('h') ? colorRow('Hair color', 'hair') : ''}${MT.partsOf(d.icon).includes('a') ? colorRow('Accent color', 'accent') : ''}` : ''}
        <p class="step">Want something added to the icon?</p><textarea id="mart" class="tin" rows="2" maxlength="${MT.ART}" placeholder="Give the lion horns and an eyepatch">${esc(d.art || '')}</textarea>
        <p class="muted">It gets drawn when you save, if the look has changed. Small things work best: horns, a hat, fangs.</p>`;
      if (page === 'stats') return `${step('HP', d.hp, d.hp > MT.HP.min && set(() => { d.hp -= 10; }), d.hp < MT.HP.max && set(() => { d.hp += 10; }))}<p class="muted">Every 10 HP is 1 power.</p>
        <p class="step">Retreat</p><div class="themes">${[0, 1, 2, 3].map(n => `<button class="opt ${d.retreat === n ? 'on' : ''}" ${set(() => { d.retreat = n; })}>${n ? `${n} card${n > 1 ? 's' : ''}` : 'Free'}<small>${MT.RETREAT[n]} power</small></button>`).join('')}</div>
        <p class="step">Class they asked for</p><div class="themes mwish">${[[null, 'Any'], ...['magic', 'brute', 'cunning', 'royal'].map(c => [c, `${suitSym(c)} ${CL(c).name}`])].map(([c, l]) => `<button class="opt ${d.wish === c ? 'on' : ''}" ${set(() => { d.wish = c; })}>${l}</button>`).join('')}</div>
        <p class="muted">You pick the real class, and how many pips each attack needs, on the approval page.</p>`;
      if (page === 'power') return `<p>A card can have one power, or none.</p>${d.power ? `<p class="step">What it's called</p>${input('mpow', d.powerName, MT.POWERS[d.power][0], v => { d.powerName = v; })}` : ''}
        <p class="step">Pick a power</p>${opt(!d.power, 'No power', '', 0, () => { d.power = null; d.powerName = ''; })}
        ${Object.keys(MT.POWERS).map(k => { const p = MT.POWERS[k]; return opt(d.power === k, p[0], esc(p[2][0].toUpperCase() + p[2].slice(1)), p[1], () => { const old = d.power && MT.POWERS[d.power][0]; if (!MT.tidy(d.powerName) || d.powerName === old) d.powerName = p[0]; d.power = k; }); }).join('')}`;
      if (page === 'attacks' && pickFor) {
        const [i, what] = pickFor, a = d.attacks[i], L = what === 'effect' ? MT.EFFECTS : MT.DRAWBACKS;
        const pickIt = k => () => {
          if (what === 'effect') { const none = k && L[k][4]; if (none) a.dmg = 0; else if (!a.dmg) a.dmg = 30; a.effect = k; if (!MT.fits(a.effect, a.drawback, a.dmg)) a.drawback = null; } else a.drawback = k;
          pickFor = null; toTop = true;
        };
        return `<p><b>${esc(MT.tidy(a.name) || (i ? 'Second attack' : 'First attack'))}</b> · ${what === 'effect' ? 'one effect' : 'a drawback gives power back'}</p>
          ${opt(!a[what], what === 'effect' ? 'No effect' : 'No drawback', '', 0, pickIt(null))}
          ${Object.keys(L).filter(k => what === 'effect' || MT.fits(a.effect, k, a.dmg)).map(k => opt(a[what] === k, L[k][0], esc(L[k][2]) + (L[k][4] && what === 'effect' ? '. No damage of its own' : ''), what === 'effect' ? L[k][1] : -L[k][1], pickIt(k))).join('')}
          <button class="btn ghost" ${son(() => { pickFor = null; draw(true); })}>Back to the attacks</button>`;
      }
      return d.attacks.map((a, i) => { const none = a.effect && MT.EFFECTS[a.effect][4], locked = a.effect && !Object.keys(MT.DRAWBACKS).some(k => MT.fits(a.effect, k, a.dmg));
        return `<div class="box matk"><p class="step">${i ? 'Second' : 'First'} attack · ${MT.attackPoints(a)} power</p>${input('matk' + i, a.name, i ? 'The big one' : 'The quick one', v => { a.name = v; })}
          ${none ? '' : step('Damage', a.dmg, a.dmg > 10 && set(() => { a.dmg -= 10; }), a.dmg < MT.DMG.max && set(() => { a.dmg += 10; }))}
          <button class="opt mopt" ${son(() => { pickFor = [i, 'effect']; draw(true); })}><span>${a.effect ? MT.EFFECTS[a.effect][0] : 'Add an effect'}<small>${a.effect ? esc(MT.EFFECTS[a.effect][2]) : 'Burn, heal, steal, hit the Bench…'}</small></span>${a.effect ? pts(MT.EFFECTS[a.effect][1]) : '›'}</button>
          ${locked ? '' : `<button class="opt mopt" ${son(() => { pickFor = [i, 'drawback']; draw(true); })}><span>${a.drawback ? MT.DRAWBACKS[a.drawback][0] : 'Add a drawback'}<small>${a.drawback ? esc(MT.DRAWBACKS[a.drawback][2]) : 'Gives some power back'}</small></span>${a.drawback ? pts(-MT.DRAWBACKS[a.drawback][1]) : '›'}</button>`}</div>`; }).join('');
    }
    async function keep() {
      const miss = MT.missing(d); if (miss) { page = miss[0]; pickFor = null; err = miss[1]; return draw(true); }
      busy = true; err = ''; draw();
      try { await ACCT.cardEdit(r.id, r.sends, MT.pack(d)); toast('Saved.'); await back(true); } catch (e) { busy = false; err = e.message; draw(); }
    }
    let toTop = false, gridAt = 0; // gridAt: how far down the icons were, which have a scroll of their own
    function draw(top) {
      const pan = $('#sheet .sheet-panel'), at = !top && !toTop && sheetOpen() && pan ? pan.scrollTop : 0; toTop = false;
      sheetH = []; inputs = [];
      const b = body();
      openSheet(`<div class="mint">${head()}<div class="subtabs mtabs four">${MPAGES.map(([k, l]) => `<button class="opt ${page === k ? 'on' : ''}" ${go(k)}>${l}</button>`).join('')}</div>
        <div class="mbody">${b}</div>
        ${err ? `<p class="status" role="alert">${esc(err)}</p>` : ''}${pickFor ? '' : `<button class="btn" ${busy ? 'disabled' : son(keep)}>${busy ? 'Saving…' : 'Save the card'}</button><button class="btn ghost" ${busy ? 'disabled' : son(() => back(false))}>Don't save</button>`}</div>`);
      for (const [id, put] of inputs) { const el = $('#' + id); el.oninput = () => { put(el.value); save(); const t = $('#sheet .minttop'), n = document.createElement('div'); n.innerHTML = head(); t.replaceWith(n.firstElementChild); }; }
      const mf = $('#mfind'), ma = $('#mart'), gs = $('#sheet .mgroups'), gon = $('#sheet .mgroups .on'); // typing here doesn't draw the page again either
      if (mf) mf.oninput = () => { find = mf.value; $('#micons').innerHTML = iconGrid(); $('#micons').scrollTop = gridAt = 0; };
      const mg = $('#micons'); if (mg) { mg.scrollTop = gridAt; mg.onscroll = () => { gridAt = mg.scrollTop; }; }
      if (ma) ma.oninput = () => { d.art = ma.value; save(); };
      if (gon) gs.scrollLeft = gon.offsetLeft - gs.offsetLeft - 40;
      if (!top || at) { const p2 = $('#sheet .sheet-panel'); if (p2) p2.scrollTop = at; } else { const p2 = $('#sheet .sheet-panel'); if (p2) p2.scrollTop = 0; }
    }
    draw(true);
  }
  // ---------- the mint's red dots ----------
  // For an admin: cards waiting to be looked over. For a player: news about a card of their own. Both count on the You tab.
  const mdot = { uid: null, at: 0, review: null, news: 0 };
  const mintDotN = () => mdot.uid && mdot.uid === ACCT.uid() ? (mdot.review || 0) + (mdot.news || 0) : 0;
  function loadMintDots(force) {
    const me = ACCT.uid(); if (!me || !signedIn() || !ACCT.mintDots || (!force && mdot.uid === me && Date.now() - mdot.at < 55e3)) return;
    if (mdot.uid !== me) Object.assign(mdot, { review: null, news: 0 });
    mdot.uid = me; mdot.at = Date.now();
    ACCT.mintDots().then(d => {
      if (ACCT.uid() !== me) return;
      const was = mdot.review + '/' + mdot.news; mdot.review = d.review == null ? null : +d.review; mdot.news = +d.news || 0;
      if (mdot.news && mroom.at) mroom.at = 1;
      if (was !== mdot.review + '/' + mdot.news) { navPaint(); if (!app.mode && app.page === 'you' && !sheetOpen()) render(); }
    }, () => { mdot.at = Date.now() + 9 * 6e4; }); // the database may not have it yet: ask again in 10 minutes
  }
  setInterval(() => { if (document.visibilityState !== 'hidden') loadMintDots(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden') loadMintDots(); });
  const reddot = n => n ? `<i class="frdot">${n > 9 ? '9+' : n}</i>` : '';
  // the admins' way in, on the You tab
  function reviewRow() {
    if (mdot.uid !== ACCT.uid() || mdot.review == null) return '';
    return `<button class="favrow deckrow" ${on(() => showReview())}><span class="deckico">🛡️</span><span><small>The mint · Admin</small><b>Cards to approve</b></span>${mdot.review ? reddot(mdot.review) : '<em>None</em>'}</button>`;
  }
  // ---------- approving cards (admins) ----------
  // The list, then one card at a time: its class, what its attacks cost, a few hundred test games, and the three answers.
  const rev = { q: null, tab: 'waiting', ai: '', at: null }; // at: the card that is open
  // what the AI made of a card's words (the function card-check): it sorts, the admin decides
  const AIWHY = { hate: 'Hateful', sexual: 'Sexual', hidden: 'Hidden meaning', person: 'A real person', character: "Somebody else's character", brand: 'A brand', harm: 'Self-harm or real violence', private: 'Private details', other: 'Something else' };
  const aiOf = r => r.ai && r.ai.sends === r.sends ? r.ai : null;
  // the icon maker's picture for a card as it was last sent
  const picOf = r => r.pic && r.pic.sends === r.sends ? r.pic : null, picMarks = r => { const p = picOf(r); return p && p.state === 'done' ? p.marks : null; };
  const picFit = r => { const p = picOf(r); return !!picMarks(r) && !(p.seen && p.seen.clean === false); };
  const picDue = r => { const p = picOf(r), a = aiOf(r); return p ? p.state === 'ask' || p.state === 'drawing' : !!(a && a.icon && r.draft.art); };
  const aiState = r => { const a = aiOf(r); return a ? a.state : 'none'; };
  function aiBox(r) {
    const a = aiOf(r); if (r.status !== 'pending' && !(a && a.state === 'flag')) return '';
    const st = a ? a.state : 'none', why = ((a && a.why) || []).map(k => AIWHY[k]).filter(Boolean).join(', ');
    return `<div class="box aibox ${st}"><b>${st === 'flag' ? `🚩 AI flagged it${why ? ': ' + why : ''}` : st === 'clean' ? '✅ AI found nothing wrong' : st === 'checking' ? 'The AI is reading it…' : 'Not read by the AI yet'}</b>${(st === 'flag' || st === 'error') && a.note ? `<p>${esc(a.note)}</p>` : ''}</div>`;
  }
  let trialN = 0; // every test uses a card id of its own, since a version of a card never changes once the engine has seen it
  function showReview(keep) {
    let err = '';
    const draw = () => {
      const q = rev.q, list = !q ? [] : rev.tab === 'waiting' ? q.waiting : q.decided.filter(r => rev.tab === 'deck' ? r.status === 'approved' : r.status !== 'approved');
      sheetH = [];
      const tabs = [['waiting', 'Waiting', q && q.waiting.length], ['deck', 'In the deck'], ['no', 'Not approved']];
      openSheet(`<div class="mint"><h3>🛡️ Cards to approve</h3>
        <div class="subtabs three">${tabs.map(([k, l, n]) => `<button class="opt ${rev.tab === k ? 'on' : ''}" ${son(() => { rev.tab = k; draw(); })}>${l}${reddot(n)}</button>`).join('')}</div>
        ${err ? `<p class="status">${esc(err)}</p>` : !q ? '<p class="muted">Fetching the cards…</p>' : list.length ? (rev.tab === 'waiting' ? [['🚩 Flagged by the AI', x => aiState(x) === 'flag'], ['✅ Nothing found', x => aiState(x) === 'clean'], ['Not read yet', x => !['flag', 'clean'].includes(aiState(x))]] : [['', () => true]]).map(([t, f]) => [t, list.filter(f)]).filter(g => g[1].length).map(([t, l]) => (t ? `<p class="step">${t} · ${l.length}</p>` : '') + l.map(r => `<button class="favrow deckrow" ${son(() => showReviewCard(r))}><span class="deckico">${r.def ? r.def.icon : MT.iconOf(r.draft, picFit(r) && picMarks(r))}</span><span><small>${r.theme ? '🎲 ' : ''}${esc(r.by)} · ${picDue(r) && r.status === 'pending' ? 'icon being drawn' : ago(r.at)}</small><b>${esc(r.draft.name)}</b></span><em>${r.status === 'approved' ? (r.live ? `${suitSym(r.def.cls)}` : 'Out') : r.status === 'returned' ? 'Sent back' : r.status === 'rejected' ? 'Turned down' : coinTxt(r.paid)}</em></button>`).join('')).join('')
          : `<p class="muted">${rev.tab === 'waiting' ? 'Nothing is waiting. All caught up.' : rev.tab === 'deck' ? 'No minted cards in the deck yet.' : 'Nothing here.'}</p>`}
        ${rev.tab === 'waiting' && rev.ai ? `<p class="muted">${esc(rev.ai)}</p>` : ''}
        ${q ? `<p class="step">The Motley Deck today</p>${totalsHtml(MT.totals(q.cards))}` : ''}
        <button class="btn alt" ${son(() => showMintBudget())}>💰 What the Mint costs</button><button class="btn ghost" ${son(closeSheet)}>Close</button></div>`);
    };
    if (!keep) rev.tab = 'waiting';
    draw(); const tok = sheetTok;
    ACCT.mintQueue().then(q => { rev.q = q; mdot.review = q.waiting.length; mdot.at = Date.now(); navPaint(); }, e => { err = e.message; }).then(() => {
      const here = () => sheetOpen() && sheetTok === tok; if (here()) draw();
      // reads what nobody has read, and draws the icons two at a time, until there is nothing left to do
      return (async function more(n) {
        if (!rev.q || n > 6 || !rev.q.waiting.some(r => !['flag', 'clean'].includes(aiState(r)) || picDue(r))) return;
        const x = await ACCT.cardCheck(); rev.ai = x.off ? 'The AI check is off: it needs its key.' : x.noart ? 'The icon maker is off: it needs its key.' : x.broke ? "This month's money is used up, so no icons are drawn until next month. You can raise the limit under What the Mint costs." : '';
        if (x.read || x.drawn) { rev.q = await ACCT.mintQueue(); if (here()) draw(); return x.drawn || x.read ? more(n + 1) : null; }
      })(0).catch(e => { rev.ai = e.message; }).then(() => { if (here()) draw(); });
    }).catch(() => { });
  }
  // what the AI calls cost this month, the limit, and how often a player gets a card. Admins only (mint_budget)
  function showMintBudget(err, said) {
    const usd = n => '$' + Number(n || 0).toFixed(2), cents = (n, k) => k ? `about ${(n / k * 100).toFixed(1)}¢ each` : 'none yet';
    let b = null; const draw = () => { sheetH = [];
      openSheet(`<div class="mint mbud"><h3>💰 What the Mint costs</h3>${err ? `<p class="status" role="alert">${esc(err)}</p>` : said ? `<p class="muted" role="status">${esc(said)}</p>` : ''}${!b ? (err ? '' : '<p class="muted">Adding it up…</p>') : `
        <p><b>${usd(b.used)}</b> of ${usd(b.limit)} used this month</p><div class="deckprog"><i style="width:${Math.min(100, b.limit > 0 ? b.used / b.limit * 100 : 100)}%"></i></div>
        <p>Cards made: <b>${num(b.own)}</b>, ${cents(b.ownusd, b.own)}, changes included${+b.random ? `<br>Random cards before they were switched off: <b>${num(b.random)}</b>, ${cents(b.randomusd, b.random)}` : ''}</p>
        <p>${b.awake ? `The elves are awake. There is ${usd(b.room)} for new cards today, and what's left over is there tomorrow.` : b.why === 'credit' ? 'The elves are asleep: an AI account is out of credit.' : `The elves are asleep until ${esc(new Date(b.wakes).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }))}.`}</p>
        ${b.trouble ? `<div class="box"><b>Last trouble</b><p>${esc(b.trouble)}</p></div>` : ''}
        <label class="step" for="mbusd">Limit a month, in dollars</label><input id="mbusd" class="tin" type="number" inputmode="decimal" min="0" max="1000" step="1" value="${Number(b.limit)}">
        <label class="step" for="mbday">Days between cards for each player (0: no wait)</label><input id="mbday" class="tin" type="number" inputmode="numeric" min="0" max="90" step="1" value="${b.days}">
        <button class="btn" ${son(async () => { const u = parseFloat($('#mbusd').value), d = parseInt($('#mbday').value, 10);
          try { await ACCT.mintBudgetSet(isNaN(u) ? null : u, isNaN(d) ? null : d); mroom.at = 0; showMintBudget('', 'Saved.'); } catch (e) { showMintBudget(e.message); } })}>Save</button>`}
        <button class="btn ghost" ${son(() => showReview(true))}>Back</button></div>`); };
    draw(); const tok = sheetTok; ACCT.mintBudget().then(x => { b = x; }, e => { err = e.message; }).then(() => { if (sheetOpen() && sheetTok === tok) draw(); });
  }
  // cards, HP and damage of each class. pick: the class being given, which then counts this card too
  // the Motley Deck by class, with how many of its cards players made. pick: the class of the card being looked at, which `t` counts already
  function totalsHtml(t, pick) {
    return `<table class="mtot"><tr><th></th><th>Minted</th><th>HP</th><th>Damage</th></tr>${['magic', 'brute', 'cunning', 'royal'].map(k => { const x = t[k], me = k === pick;
      return `<tr class="${me ? 'on' : ''}"><td>${suitSym(k)} ${CL(k).name}</td><td>${num(x.made)}${x.made < E.MOTLEY_CLS ? ` of ${E.MOTLEY_CLS}` : ''}</td><td>${num(x.hp)}</td><td>${num(x.dmg)}</td></tr>`; }).join('')}</table>`;
  }
  const SAYNO = ['Pick a different name.', 'Tone the big attack down a little.', 'Too close to a card we already have.', 'Give it something of its own.'];
  function showReviewCard(r) {
    const d = r.draft, inDeck = r.status === 'approved', closed = r.status === 'returned' || r.status === 'rejected';
    const others = ((rev.q && rev.q.cards) || []).filter(c => !r.def || c.id !== r.def.id), best = MT.suggestClass(d, MT.totals(others));
    let cls = r.def ? r.def.cls : best, costs = r.def ? r.def.attacks.map(a => [a.total, a.min]) : MT.suggestCosts(d, cls), test = null, run = 0, busy = false, err = '', note = '', saying = null;
    let own = r.def ? !!picMarks(r) && r.def.icon.endsWith(picMarks(r)) : picFit(r), redo = null; // own: the card gets the icon maker's picture. redo: the words for another one, while they are typed
    const sound = MT.sound(d) && !!MT.iconOf(d);
    const made = id => MT.build(d, { cls, costs, id, pic: own ? picMarks(r) : null });
    // the deck with this card in it, and the Classic Player it takes the place of. A new card comes after all the others.
    function placeBox() {
      const id = r.def ? r.def.id : 'm999999999r1', all = others.concat(made(id)), out = E.motleySwaps(all)[id], o = out && E.BY_ID[out];
      return `${totalsHtml(MT.totals(all), cls)}<p class="mplace">${o ? `Takes the place of <b>${o.icon} ${esc(o.name)}</b> in the Motley Deck.` : `No Classic ${CL(cls).name} Players are left to replace. It joins the others.`}</p>`;
    }
    const change = fn => son(() => { fn(); test = null; run++; err = ''; draw(); });
    const stop = () => { run++; };
    // the icon before and after, and which one the card gets
    function iconBox() {
      const p = picOf(r); if (closed || (!p && !d.art)) return '';
      const asked = `<p class="step">The change to the icon</p><p>${esc((p && p.note) || d.art)}</p>`, wait = p && (p.state === 'ask' || p.state === 'drawing'), bad = p && p.state === 'done' && p.seen && (p.seen.clean === false || p.seen.done === false || p.seen.error);
      return `<div class="box micbox">${asked}${p && p.state === 'done' ? `<div class="mics">${[[false, 'As it was', MT.iconOf(d)], [true, 'Changed', MT.iconOf(d, p.marks)]].map(([v, l, ic]) => `<button class="opt ${own === v ? 'on' : ''}" aria-pressed="${own === v}" ${change(() => { own = v; })}><i>${ic}</i>${l}</button>`).join('')}</div>${p.seen ? `<p class="${bad ? 'status' : 'muted'}">AI: ${esc(p.seen.error || p.seen.note)}</p>` : ''}`
        : wait ? '<p class="muted" role="status">The icon is being drawn. It takes about half a minute…</p>' : p && p.state === 'error' ? `<p class="status">It didn't work: ${esc(p.error)}</p>` : '<p class="muted">Not drawn yet.</p>'}
        ${r.status !== 'pending' || wait ? '' : redo == null ? `<button class="btn alt" ${son(() => { redo = (p && p.note) || d.art || ''; draw(); })}>${p && p.state === 'done' ? 'Draw it again' : 'Draw it'}</button>`
          : `<textarea id="mredo" class="tin" rows="2" maxlength="200" aria-label="What should change on the icon">${esc(redo)}</textarea><button class="btn alt" ${son(redraw)}>Draw it with these words</button>`}</div>`;
    }
    // what the player wrote, step by step, to hold the card against
    function briefBox() {
      const b = r.brief, l = !b ? [] : [['Who it is', b.about], ['Attacks', [b.attack1, b.attack2].filter(Boolean).join(' and ')], ['Ideas', b.ideas], ['Asked to change', b.tweak]].filter(x => x[1]);
      return l.length ? `<div class="box mbrief"><b>What ${esc(r.by)} asked for</b>${l.map(([k, v]) => `<p><small>${k}</small>${esc(v)}</p>`).join('')}</div>` : '';
    }
    const mineOpen = () => sheetOpen() && $('#sheet .mrev') && rev.at === r.id;
    async function fresh() { const q = await ACCT.mintQueue(); rev.q = q; const x = q.waiting.find(y => y.id === r.id && y.sends === r.sends); if (!x) return false; const had = picMarks(r); r = x; if (picMarks(r) !== had) own = picFit(r); return true; }
    async function redraw() {
      const words = redo; err = ''; redo = null;
      try { await ACCT.cardPicAgain(r.id, r.sends, words); r.pic = { state: 'ask', sends: r.sends, note: words }; draw(); ACCT.cardCheck().catch(() => { }); waitPic(); } catch (e) { redo = words; err = e.message; draw(); }
    }
    function edit() {
      stop(); showCardEdit(r, own ? picMarks(r) : null, async saved => { if (saved) { const q = await ACCT.mintQueue(); rev.q = q; const x = q.waiting.find(y => y.id === r.id); if (x) return showReviewCard(x); return showReview(true); } draw(); });
    }
    // looks every few seconds while a picture is being drawn
    let looking = false;
    async function waitPic() {
      if (looking) return; looking = true;
      for (let i = 0; i < 40 && picDue(r) && mineOpen(); i++) { await new Promise(f => setTimeout(f, 4000)); if (!mineOpen()) break; if (!await fresh().catch(() => true)) break; if (!picDue(r) && mineOpen() && !busy) { if (!(test && test.on)) draw(); } }
      looking = false;
    }
    // a few hundred computer games, a handful at a time so the page stays alive
    function trial(n) {
      const mine = ++run, def = made(`m999999999r${++trialN}`), t = test = { n: 0, w: 0, of: n, on: true }; draw();
      (function go() {
        if (mine !== run || !sheetOpen() || !$('#sheet .mrev')) return;
        const end = Date.now() + 60;
        while (Date.now() < end && t.n < t.of) { const x = MT.trial(AI, def, others, t.n % 2); if (x == null) { t.of--; if (t.of < 1) break; } else { t.n++; t.w += x; } }
        t.on = t.n < t.of; const el = $('#mtest'); if (el) el.innerHTML = testHtml(); setTimeout(t.on ? go : draw, 0);
      })();
    }
    function testHtml() {
      if (!test) return '';
      const p = test.n ? Math.round(test.w / test.n * 100) : 0;
      return test.on ? `<p class="muted">Playing test games… ${test.n} of ${test.of}</p><div class="mbar"><i style="width:${test.n / test.of * 100}%"></i></div>`
        : `<div class="mwin ${p > 60 ? 'hi' : p < 40 ? 'lo' : 'ok'}"><b>${p}%</b><span>${p > 60 ? 'Strong. Raise the pips on its best attack.' : p < 40 ? 'Weak. Lower the pips on its best attack.' : 'Fair.'}<small>of ${test.n} computer games won with it on the team. Give or take ${Math.max(1, Math.round(100 / Math.sqrt(test.n)))}.</small></span></div>`;
    }
    function costRow(i) {
      const a = d.attacks[i], c = costs[i], s = MT.suggestCosts(d, cls)[i], same = c[0] === s[0] && c[1] === s[1];
      const put = (t, m) => change(() => { t = Math.max(0, Math.min(40, t)); costs[i] = [t, cls === 'royal' ? 0 : Math.max(0, Math.min(t, m))]; });
      const st = (label, v, lo, hi, f) => `<div class="mstep"><b>${label}</b><button ${v > lo ? f(v - 1) : 'disabled'} aria-label="Less ${label}">−</button><strong>${v}</strong><button ${v < hi ? f(v + 1) : 'disabled'} aria-label="More ${label}">+</button></div>`;
      return `<div class="box matk"><p class="step">${esc(a.name)} · ${dmgText(made('m1r1').attacks[i]) || 'no damage'}</p>
        ${st('Pips', c[0], 0, 40, v => put(v, MT.suitOf(v, cls)))}
        ${cls === 'royal' ? '' : st(`In ${suitSym(cls)}`, c[1], 0, c[0], v => put(c[0], v))}
        <p class="muted">${same ? 'As suggested.' : `Suggested: ${s[0] ? s[0] + (s[1] ? ` (${s[1]}${suitSym(cls)})` : '') : 'free'}. <button class="link" ${change(() => { costs[i] = s; })}>Use it</button>`}
          ${MT.similar(a).map(x => `<br>${x.icon} ${esc(x.card)}'s ${esc(x.attack)}: ${x.dmg || 'no damage'} for ${x.total ? x.total + (x.min ? ` (${x.min}${suitSym(x.cls)})` : '') : 'free'}`).join('')}</p></div>`;
    }
    function draw() {
      const pan = $('#sheet .sheet-panel'), at = sheetOpen() && pan && $('#sheet .mrev') ? pan.scrollTop : 0;
      sheetH = [];
      const back = son(() => { stop(); showReview(true); }), def = made('m1r1'), twin = !closed && !own && MT.copyOf(d);
      const head = `<div class="mint mrev"><div class="minttop">${mintCard(d, closed || !sound ? (r.def || null) : def)}<div class="mintpow"><small>Made by</small><b class="mby">${esc(r.by)}</b><small>${ago(r.at)} · paid ${coinTxt(r.paid)}</small><small>Power ${r.points} of ${MT.MAX}${+r.points > MT.FREE ? ' · paid for extra' : ''}</small><small>${r.theme ? `🎲 Random · ${(MT.THEMES[r.theme] || ['', 'old theme'])[1]}` : `Asked for ${d.wish ? `${suitSym(d.wish)} ${CL(d.wish).name}` : 'any class'}`}</small></div></div>${saying ? '' : briefBox() + (closed ? '' : iconBox())}`;
      if (closed) openSheet(`${head}${mintWords(d)}<p><b>${r.status === 'returned' ? 'Sent back' : 'Turned down, coins returned'}.</b></p>${r.note ? `<div class="box"><b>You said</b><p>${esc(r.note)}</p></div>` : ''}<button class="btn ghost" ${back}>Back</button></div>`);
      else if (saying) openSheet(`${head}<h3>${saying === 'back' ? 'Send it back' : 'Turn it down'}</h3><p>${saying === 'back' ? `${esc(r.by)} can change it and send it again. Their coins stay in.` : `${esc(r.by)} gets ${coinTxt(r.paid)} back.`}</p>
          <p class="step">${saying === 'back' ? 'What should change?' : 'Say why, if you like'}</p><textarea id="mnote" rows="3" maxlength="300" placeholder="They will read this">${esc(note)}</textarea>
          <div class="mchips">${SAYNO.map(s => `<button class="opt" ${son(() => { note = (note.trim() ? note.trim() + ' ' : '') + s; draw(); })}>${s}</button>`).join('')}</div>
          ${err ? `<p class="status">${esc(err)}</p>` : ''}
          <button class="btn" ${busy ? 'disabled' : son(() => answer(() => ACCT.cardDecline(r.id, r.sends, saying === 'back', note), saying === 'back' ? `${d.name} went back to ${r.by}.` : `${d.name} was turned down. ${r.by} has their coins back.`))}>${busy ? 'Sending…' : saying === 'back' ? 'Send it back' : 'Turn it down'}</button>
          <button class="btn ghost" ${son(() => { saying = null; err = ''; draw(); })}>Never mind</button></div>`);
      else openSheet(`${head}${aiBox(r)}${mintWords(d, def)}
          ${sound ? '' : '<p class="status">This card has something on it the game does not allow. Edit it, send it back or turn it down.</p>'}
          ${inDeck ? '' : `<button class="btn alt" ${son(edit)}>✏️ Edit the card</button>`}
          <p class="step">Class</p><div class="themes mwish">${['magic', 'brute', 'cunning', 'royal'].map(k => `<button class="opt ${cls === k ? 'on' : ''}" ${change(() => { const own = JSON.stringify(costs) !== JSON.stringify(MT.suggestCosts(d, cls)); cls = k; costs = own ? costs.map(c => [c[0], MT.suitOf(c[0], k)]) : MT.suggestCosts(d, k); })}>${suitSym(k)} ${CL(k).name}<small>${[k === best && 'suggested', k === d.wish && 'asked for'].filter(Boolean).join(', ') || '&nbsp;'}</small></button>`).join('')}</div>
          ${sound ? placeBox() : ''}
          <p class="step">What each attack costs</p>${costRow(0)}${costRow(1)}
          <p class="step">Test games</p><div id="mtest">${testHtml()}</div>${test && test.on ? '' : `<button class="btn alt" ${sound ? son(() => trial(400)) : 'disabled'}>${test ? 'Test it again' : 'Play 400 test games'}</button>`}
          ${err ? `<p class="status">${esc(err)}</p>` : ''}
          ${twin ? `<p class="status">This icon belongs to ${esc(twin)}. Have the change drawn and pick Changed, or send it back.</p>` : ''}
          <button class="btn mgo" ${busy || !sound || twin ? 'disabled' : son(() => answer(() => { const x = made('m1r1'); if (!E.cleanCard(x)) throw new Error('The game would not take this card. Send it back.'); return ACCT.cardApprove(r.id, r.sends, x); }, inDeck ? `${d.name} is changed, for new games.` : `${d.name} is in the Motley Deck!`))}>${busy ? 'Saving…' : inDeck ? 'Save the changes' : 'Approve it'}</button>
          ${inDeck ? `<p class="muted">Changes count in new games. Games already going keep the card they were dealt.</p><button class="btn alt" ${son(() => answer(() => ACCT.cardLive(r.id, !r.live), r.live ? `${d.name} is out of the deck.` : `${d.name} is back in the deck.`))}>${r.live ? 'Take it out of the deck' : 'Put it back in the deck'}</button>`
            : `<div class="${r.theme ? '' : 'row2'}">${r.theme ? '' : `<button class="btn alt" ${son(() => { stop(); test = test && test.on ? null : test; saying = 'back'; draw(); })}>Send it back</button>`}<button class="btn alt" ${son(() => { stop(); test = test && test.on ? null : test; saying = 'no'; draw(); })}>Turn it down</button></div>`}
          <button class="btn ghost" ${back}>Back to the list</button></div>`);
      const ta = $('#mnote'); if (ta) ta.oninput = () => { note = ta.value; };
      const tr = $('#mredo'); if (tr) tr.oninput = () => { redo = tr.value; };
      const p2 = $('#sheet .sheet-panel'); if (p2) p2.scrollTop = saying ? 0 : at;
    }
    async function answer(fn, said) {
      if (busy) return; busy = true; err = ''; stop(); if (test && test.on) test = null; draw();
      try { await fn(); motley.at = 0; mfeed.at = 0; SFX.play('good'); toast(said); loadMintDots(true); showReview(true); }
      catch (e) { busy = false; err = e.message; draw(); }
    }
    rev.at = r.id; draw(); if (r.status === 'pending' && picDue(r)) { ACCT.cardCheck().catch(() => { }); waitPic(); }
  }
  // the game summary as the database wants it: one entry per account
  // `deck` is 'space' for a Space Bar game and 'motley' for a Motley Deck one: the database keeps the Classic badges out of it
  function statsFor(sum, uids) {
    if (!sum || !sum.seats || !uids || !uids[0] || !uids[1]) return null;
    return { v: sum.v, mode: sum.mode, deck: sum.deck, forfeit: sum.forfeit, roster: sum.roster, p: { [uids[0]]: sum.seats[0], [uids[1]]: sum.seats[1] } };
  }
  // after a ranked result is saved: did this game earn me anything?
  function newBadges(gid, rep) {
    const me = ACCT.uid(); if (!me) return;
    loadWallet(true).then(w => { rep.purse = w && { coins: w.coins, ranked: w.ranked, mint_goal: w.mint_goal }; if (app.mode && mintOk()) render(); }, () => { });
    ACCT.playerProfile(me).then(p => {
      if (!p || ACCT.uid() !== me) return;
      rep.badges = Object.keys(p.badges || {}).filter(b => p.badges[b].game === gid);
      if (rep.badges.length && app.mode) render();
    }, () => { });
  }
  // in a game between two accounts, either name at the top opens that player's profile
  function whoTap(v, seat) {
    const u = ACCT.enabled && v.meta && v.meta.uids;
    return u && u[seat] ? `data-tap="1" ${on(() => showProfile(u[seat]))}` : '';
  }
  // ---------- the Trophy Cabinet ----------
  // Trophies are won in tournaments (section 10 of supabase/schema.sql) and are kept apart from badges.
  // A tournament's `trophy` names its set here; places are 1 gold, 2 silver, 3 bronze.
  // The Arcade's trophies (zombie: Trebuchet of the Dead, beer: Pizza Tavern, minotaur: Magic Labyrinth, ace: Grand Pip Falls) go to the three best scores on a
  // machine and are only in the list while the player still holds that place (`held`, with the `score`).
  const PLACE = ['Gold', 'Silver', 'Bronze'];
  const TROPHIES = { sun: { name: 'Sun', file: 'trophy-sun' }, xmas: { name: 'Christmas Tree', file: 'trophy-xmas' }, zombie: { name: 'Zombie', file: 'trophy-zombie' }, beer: { name: 'Beer', file: 'trophy-beer' }, minotaur: { name: 'Minotaur', file: 'trophy-minotaur' }, ace: { name: 'Ace', file: 'trophy-ace' }, toast: { name: 'Champagne Toast', file: 'trophy-toast' }, coal: { name: 'Lump of Coal', file: 'trophy-coal', one: true } }; // coal: the 2026 Christmas Tournament's thank you for playing
  // The leaderboard's trophies (Dec 18): the year's top three win its Chinese zodiac animal in gold, silver and bronze;
  // the month's top player wins its star sign (one trophy, one color). Same orders as year_animal() and month_sign()
  // in schema.sql and tools/make-trophies.py.
  const YEAR_ANIMALS = ['rat', 'ox', 'tiger', 'rabbit', 'dragon', 'snake', 'horse', 'goat', 'monkey', 'rooster', 'dog', 'pig'];
  const MONTH_SIGNS = ['capricorn', 'aquarius', 'pisces', 'aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius'];
  const cap = w => w[0].toUpperCase() + w.slice(1);
  for (const a of YEAR_ANIMALS) TROPHIES[a] = { name: cap(a), file: 'trophy-' + a };
  for (const g of MONTH_SIGNS) TROPHIES[g] = { name: cap(g), file: 'trophy-' + g, one: true };
  const yearAnimal = y => YEAR_ANIMALS[(((y - 2020) % 12) + 12) % 12];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  // this year and month, Central time (the boards clear at midnight Central)
  function boardNow() { const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('-').map(Number); return { y, m, d }; }
  const MONTH_TROPHIES_FROM = 2027 * 12 + 1; // January 2027: the first month with a trophy
  function trophyIcon(kind, place) {
    const k = TROPHIES[kind], m = PLACE[place - 1];
    if (k && k.one) return art(k.file, `${k.name} trophy`);
    return k && m ? art(k.file + '-' + m.toLowerCase(), `${m} ${k.name}`) : '🏆';
  }
  // how a trophy was won, read by tapping or hovering it: "2026 Christmas Tournament champion"
  const PLACED = ['champion', 'runner-up', 'third place'];
  const HELD = ['high score', 'second best score', 'third best score'];
  function trophyTip(y) {
    if (y.held) return `${y.name || 'Arcade'} ${HELD[y.place - 1] || 'high score'}: ${num(y.score || 0)}`; // "Pizza Tavern high score: 212"
    if (y.thanks) return `Lump of Coal: played in the ${y.at ? new Date(y.at).getFullYear() + ' ' : ''}${y.name || 'tournament'}`;
    if (y.board) { // the leaderboard's: "2026 Year of the Horse: leaderboard champion", "Top player of January 2027 (Capricorn)"
      const [by, bm] = String(y.board).split('-').map(Number), k = TROPHIES[y.kind];
      if (bm) return `Top player of ${MONTHS[bm - 1]} ${by}${k ? ` (${k.name})` : ''}`;
      return `${by} Year of the ${k ? k.name : cap(yearAnimal(by))}: leaderboard ${PLACED[y.place - 1] || ''}`.trim();
    }
    const yr = y.at ? new Date(y.at).getFullYear() + ' ' : ''; return `${yr}${y.name || 'Tournament'} ${PLACED[y.place - 1] || ''}`.trim();
  }
  // the cabinet shows only the trophies a player has won, as icons with no words
  // an Arcade trophy also knows its machine, so its tip can lead there ("Think you can beat it?")
  const MACHINE = { zombie: 'tavern/trebuchet/', beer: 'tavern/pizza-tavern/', minotaur: 'tavern/magic-labyrinth/', ace: 'tavern/grand-pip-falls/' };
  function trophyTile(y, mine) {
    const tip = esc(trophyTip(y)), go = y.held && MACHINE[y.kind];
    return `<span class="tro" role="img" tabindex="0" aria-label="${tip}" data-tip="${tip}"${go ? ` data-go="${go}" data-gotext="${mine ? 'Go defend it' : 'Think you can beat it?'}"` : ''}>${trophyIcon(y.kind, y.place)}</span>`;
  }
  function cabinetHtml(p) {
    const ts = p.trophies || [];
    return `<p class="step">Trophy Cabinet</p>
      ${ts.length ? `<div class="tros">${ts.map(y => trophyTile(y, p.id === ACCT.uid())).join('')}</div>` : `<p class="muted cabempty">${ARCADE_OPEN ? 'Win a tournament, top a leaderboard, or hold an Arcade high score to earn a trophy.' : 'Win a tournament or top a leaderboard to earn a trophy.'}</p>`}
      ${decksHtml(p)}`;
  }
  // The decks a player owns, on a shelf of their own under the trophies (Ruston, Dec 22): icons with no words, a tap says what it is.
  // Only here, never on the leaderboard. p.decks (player_profile) says which ones they own.
  function decksHtml(p) {
    if (p.regular || isReg(p.id)) return '';
    const has = p.badges || {}, ds = [{ key: 'classic', name: 'The Classic deck', n: E.REGULAR.length, kind: 'fantasy', list: BADGES }];
    if (deckOut() && (p.decks || []).includes('deck:space')) ds.push({ key: 'space', name: 'The Sci-fi deck', n: E.SPACE.length, kind: 'sci-fi', list: SPACE_BADGES });
    return `<p class="step">Decks</p><div class="tros decksh">${ds.map(d => {
      const tip = `${d.name}: ${d.n} ${d.kind} Players, ${badgesGot(d.list, has)} of its ${d.list.length} badges earned`;
      return `<span class="tro" role="img" tabindex="0" aria-label="${tip}" data-tip="${tip}" data-lib="${d.key}">${art('deck-' + d.key, d.name)}</span>`; }).join('')}</div>`;
  }
  // ---- your own shelves on the You page: trophies on Stats, under Match history (Ruston, Dec 30), decks on Cards (Dec 29). Decks are only shown, and challenges start
  // on Classic. Trophies are only shown too, and all of them are on the leaderboard, until there are more than
  // its row holds (TRO_MAX: one, Ruston, Dec 30). From then on each is a button: the one pushed in is the one the leaderboard shows, and tapping another swaps them.
  // Kept in profiles.lb_trophies; nothing picked yet means the best one.
  const TRO_MAX = 1, troKey = y => y.kind + ':' + (y.held ? 'arcade' : y.board || Date.parse(y.at) || '');
  function troShown(list, picks) {
    if (list.length <= TRO_MAX) return list;
    const mine = picks ? list.filter(y => picks.includes(troKey(y))) : [];
    if (mine.length) return mine.slice(0, TRO_MAX);
    const rank = y => y.thanks ? 9 : y.held ? 3 + (y.place || 1) : y.place || 1; // tournaments and boards, then the Arcade, better places first; the lump of coal last
    const best = list.slice().sort((a, b) => rank(a) - rank(b) || (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0) || (troKey(a) < troKey(b) ? -1 : 1)).slice(0, TRO_MAX);
    return list.filter(y => best.includes(y));
  }
  const TRO_NOTE = 'Tap the one trophy you want to show off on the leaderboard.';
  let troTm;
  function pickTrophy(el) {
    showTip(el, true); if (el.classList.contains('on')) return; // it is already the one on show
    document.querySelectorAll('.yshelf [data-pick]').forEach(x => { x.classList.toggle('on', x === el); x.setAttribute('aria-pressed', String(x === el)); }); SFX.play('place');
    const keys = [el.dataset.pick], me = ACCT.uid();
    ACCT.profile.lb_trophies = keys;
    clearTimeout(troTm); // saved once the tapping stops, so quick taps can't overtake each other
    troTm = setTimeout(() => { if (ACCT.uid() === me) ACCT.setLbTrophies(keys).then(() => { lb.at = 0; }, e => toast(e.message)); }, 500);
  }
  // your decks: the ones you own, and the ones still to unlock with how to do it (Ruston, Dec 29; before that only owned ones showed). The cards you made sit under them
  function shelfDecks() {
    const deck = (k, name, tip) => { const t = `${name}: ${tip}`; return `<span class="tro dk" role="img" tabindex="0" aria-label="${t}" data-tip="${t}" data-lib="${k}">${art('deck-' + k, name)}<small>${name}</small></span>`; };
    const shut = (k, name, how, go, ico) => `<button class="tro dk shut" aria-label="${name}, ${ico === '🎁' ? 'still wrapped' : 'locked'}. ${how}" ${on(go)}><span class="dkpic">${art('deck-' + k, name)}<i>${ico || '🔒'}</i></span><small>${name}</small><em>${how}</em></button>`;
    const w = walletMine(), goal = spaceGoal(), n = w && w.ranked != null ? Math.min(w.ranked, goal) : null;
    return `<p class="step">Decks</p><div class="tros decksh">${deck('classic', 'Classic deck', `${E.REGULAR.length} fantasy Players`)}${!deckOut() ? '' : hasDeck() ? deck('space', 'Sci-fi deck', `${E.SPACE.length} space Players`)
        : deckWrapped() ? shut('space', 'Sci-fi deck', 'Open your gift on the Games tab', () => showDeck(), '🎁') : shut('space', 'Sci-fi deck', `Play ${goal} ranked games${n == null ? '' : `<br>${n} of ${goal}`}`, () => showDeck())}${!mintOk() ? '' : hasMotley() ? deck('motley', 'Motley Deck', 'Made by its players')
        : shut('motley', 'Motley Deck', 'Mint a card to unlock it', () => showMotley())}</div>${mintRow()}`;
  }
  function myShelf(p) {
    const ts = (p && p.trophies) || [], many = ts.length > TRO_MAX, shown = many ? troShown(ts, ACCT.profile.lb_trophies) : [];
    const tile = y => many ? trophyTile(y, true).replace('class="tro" role="img"', `class="tro push${shown.includes(y) ? ' on' : ''}" role="button" aria-pressed="${shown.includes(y)}" data-pick="${esc(troKey(y))}"`) : trophyTile(y, true);
    return `<p class="step">Trophy Cabinet</p>${!p ? '<p class="muted">One moment…</p>' : ts.length ? `<div class="tros">${ts.map(tile).join('')}</div>${many ? `<p class="muted shnote">${TRO_NOTE}</p>` : ''}`
        : `<p class="muted cabempty">${ARCADE_OPEN ? 'Win a tournament, top a leaderboard, or hold an Arcade high score to earn a trophy.' : 'Win a tournament or top a leaderboard to earn a trophy.'}</p>`}`;
  }
  function badgeTile(b, p) {
    const has = p.badges || {};
    if (b.tiers) {
      const n = b.count(p), t = b.tiers.filter((x, i) => has[b.id + '_' + (i + 1)]).length, next = b.tiers[t];
      return `<div class="bdg ${t ? 'on t' + t : ''}"><i>${b.icon}</i><b>${b.name}${t ? ' · ' + TIER[t - 1] : ''}</b>
        <small>${next ? `${num(n)} of ${num(next)} ${b.unit}${t ? '' : ' for ' + TIER[0]}` : `${num(n)} ${b.unit}`}</small></div>`;
    }
    const on = !!has[b.id];
    return `<div class="bdg ${on ? 'on' : ''}"><i${b.cls ? ` style="color:${D.CLASSES[b.cls].color}"` : ''}>${b.icon}</i><b>${b.name}</b>
      <small>${b.how}${b.of && !on ? ` · ${b.count(p)} of ${b.of}` : ''}</small></div>`;
  }
  function profileHtml(p, fromBoard) {
    const mine = p.id === ACCT.uid(), games = p.wins + p.losses, has = p.badges || {};
    const search = typeof fromBoard === 'function', leave = search ? fromBoard : fromBoard ? showLeaderboard : closeSheet; // where the last button goes
    const st = statuses(p);
    const bds = badgeDecks(p), earned = bds.reduce((n, d) => n + d.got, 0), bdn = bds.reduce((n, d) => n + d.list.length, 0);
    const g = !mine && signedIn() ? chalWith(p.id) : null;
    const chal = mine || !signedIn() || app.mode ? ''
      : g && chalIn(g) ? `<button class="btn" ${son(() => showChallenge(g))}>⚔️ Answer their challenge</button>`
      : g ? '<p class="muted">You have an open challenge to this player.</p>'
      : p.regular ? '' : `<button class="btn" ${son(() => showChallengeTo({ id: p.id, username: p.username }))}>⚔️ Challenge</button>`;
    return `<div class="phead">${crestOf(p, 64, esc(p.username) + "'s crest")}<div><h3>${esc(p.username)}${p.regular || isReg(p.id) ? `<img class="reglamp rlname" src="emoji/beer/lantern.webp?v=${VER}" style="width:24px;height:24px" alt="Tavern Regular" title="Tavern Regular">` : ''}${beerChip(p.id, 26)}</h3>
        ${mine ? `<button class="link crlink" ${son(() => showCrest())}>Customize</button>` : ''}</div></div>
      ${st.length ? `<div class="stchips">${st.map(s => `<span class="stchip" title="${s[2]}">${s[0]} ${s[1]}</span>`).join('')}</div>` : ''}
      ${chal}
      ${!mine && !p.regular && signedIn() ? (fb => `<button class="btn alt relbtn" ${son(() => frAct(p.id, p.username, () => showProfile(p.id, fromBoard)))}>${fb[0]} <small>${fb[1]}</small></button>`)(frBtn(p.id)) : ''}
      ${favRow(p, son)}
      ${signedIn() && !mine && !p.regular ? `<p class="prep"><button class="glink" ${son(() => showReport({ kind: 'player', user: p.id, name: p.username }, () => showProfile(p.id, fromBoard)))}>🚩 Report</button> · <button class="glink" ${son(() => { const was = muted().includes(p.id); setMuted(p.id, !was); toast(was ? `${p.username} is unblocked.` : `${p.username} is blocked. Unblock them in Settings.`); tavernDraw(); duelPaint(); showProfile(p.id, fromBoard); })}>${muted().includes(p.id) ? '✅ Unblock' : '🚫 Block'}</button></p>` : ''}
      ${signedIn() && !mine ? `<button class="btn alt beerbtn" ${son(() => beerBar(p.id, p.username))}>${pour('🍺')} Buy ${esc(p.username)} ${pour('a draught')} <small>${cost(1)}</small></button>` : ''}
      ${p.regular ? `<div class="regular"><b><img class="reglamp" src="emoji/beer/lantern.webp?v=${VER}" alt="">Tavern Regular</b>${p.lore ? `<span>${esc(p.lore)}</span>` : ''}<small>One of the old house players, played by the game itself. The Regulars have left the Tavern and take no new duels.</small></div>
      <button class="btn ghost" ${son(leave)}>${search ? 'Back to search' : 'Close'}</button>` : `
      ${pstatsHtml(p)}
      ${p.vs && p.vs.wins + p.vs.losses ? `<p>You against ${esc(p.username)}: <b>${p.vs.wins} won, ${p.vs.losses} lost</b></p>` : ''}
      ${cabinetHtml(p)}
      <p class="step">Badges · ${earned} of ${bdn}</p>
      ${badgeCase(p, son)}
      ${mine ? `<button class="btn alt" ${son(showSettings)}>⚙️ Settings</button>` : ''}
      <button class="btn ghost" ${son(leave)}>${search ? 'Back to search' : fromBoard ? trophyIco() + 'Back to leaderboard' : 'Close'}</button>`}`;
  }
  function pstatsHtml(p) {
    const games = p.wins + p.losses;
    return `<div class="pstats">
        <div><b>${p.rank ? '#' + p.rank : p.stands ? '(#' + p.stands + ')' : '–'}</b><small>${p.rank ? 'of ' + p.ranked : p.stands ? 'only you see this' : p.off ? 'off the board' : 'unranked'}</small></div>
        <div><b>${p.wins}–${p.losses}</b><small>won–lost</small></div>
        <div><b>${games ? Math.round(100 * p.wins / games) + '%' : '–'}</b><small>win rate</small></div>
        <div><b>${num(p.knockouts || 0)}</b><small>knockouts</small></div>
        <div><b>${p.streak > 0 ? 'W' + p.streak : p.streak < 0 ? 'L' + -p.streak : '–'}</b><small>streak</small></div>
        <div><b>${p.pace != null ? paceText(p.pace) : '–'}</b><small>avg turn</small></div>
      </div>`;
  }

  // ---------- You tab: your profile as a page ----------
  // Your crest, name and coins at the top with the settings gear, then four tabs (Ruston, Dec 29; one long page before that).
  // It always opens on Stats.
  const YTABS = [['stats', 'Stats'], ['friends', 'Friends'], ['crest', 'Crest'], ['cards', 'Cards']];
  const you = { p: null, at: 0, busy: false, tab: 'stats', bdeck: 'classic' };
  function youTab(k) { you.tab = k; if (k === 'friends') frLoad(true); render(); window.scrollTo(0, 0); }
  // redraws the tab without moving the page under the finger
  function youAgain() { const y = window.scrollY; render(); window.scrollTo(0, y); }
  function youLoad(force) {
    const me = ACCT.uid(); if (!me || you.busy || (!force && you.p && you.p.id === me && Date.now() - you.at < 30000)) return;
    you.busy = true;
    Promise.all([ACCT.playerProfile(me), beerLoad(true)]).then(([p]) => { you.busy = false; you.at = Date.now(); if (ACCT.uid() !== me) return; you.p = p; app.rec = p; app.recFor = me; if (!app.mode && app.page === 'you') render(); },
      () => { you.busy = false; you.at = Date.now(); });
  }
  function renderYou() {
    handlers = [];
    if (!signedIn()) { app.page = null; return renderLobby(); }
    youLoad(); frLoad();
    const me = ACCT.uid(), p = you.p && you.p.id === me ? you.p : null;
    const prof = { id: me, username: ACCT.profile.username, crest: ACCT.profile.crest };
    const coins = shop.w && shop.uid === me ? num(shop.w.coins) : '…';
    const st = p ? statuses(p) : [];
    const bds = p ? badgeDecks(p) : [], earned = bds.reduce((n, d) => n + d.got, 0);
    const all = bds.reduce((n, d) => n + d.list.length, 0), cur = YTABS.some(t => t[0] === you.tab) ? you.tab : 'stats';
    const body = !p ? '<p class="muted">Loading your profile…</p>'
      : `<p class="step">Stats</p>${pstatsHtml(p)}<button class="btn alt" ${on(showHistory)}>Match history</button>
        <div class="yshelf">${myShelf(p)}</div>
        <p class="step">Badges · ${earned} of ${all}</p>${badgeCase(p, on)}
        ${admCheck() ? `<button class="btn alt" ${on(showPostNotice)}>📣 Post a notice · Admin</button><button class="btn alt" ${on(showAdminGames)}>🛡️ All games · Admin</button><button class="btn alt" ${on(showAdminFeedback)}>💬 Feedback · Admin${fbkDot()}</button><button class="btn alt" ${on(() => showSteps())}>📈 Newcomers · Admin</button><button class="btn alt" data-tourney>🗓️ Change the season · Tarpit</button><button class="btn alt" data-replay>🔁 Replay gifts and notices · Tarpit</button><button class="btn alt" data-scifi>🛸 Lock or unlock the Sci-fi deck · Tarpit</button><button class="btn alt" data-tmint>⚒️ Lock or unlock the Mint · Tarpit</button>` : ''}`;
    const dk = desk(), dots = { friends: frIn(), cards: mintDotN() };
    const tabs = `<div class="subtabs ytabs" role="tablist">${YTABS.map(([k, l]) => `<button class="opt ${cur === k ? 'on' : ''}" role="tab" aria-selected="${cur === k}" ${on(() => youTab(k))}>${l}${dots[k] ? `<i class="frdot">${dots[k] > 9 ? '9+' : dots[k]}</i>` : ''}</button>`).join('')}</div>`;
    const tabBody = () => cur === 'friends' ? frListHtml() : cur === 'crest' ? (CR ? crestHtml(on, youAgain) : '') : cur === 'cards' ? `<div class="yshelf">${shelfDecks()}${reviewRow()}</div>` : body;
    $('#app').innerHTML = `<div class="lobby youtab">${dk ? '<div class="ycols"><aside class="yleft">' : ''}
      <div class="yhead"><button class="ycrest" aria-label="Customize your crest" ${on(() => showCrest())}>${crestOf(prof, 64, 'Your crest')}</button><div class="yname"><h2>${esc(prof.username)}${beerChip(me, 28)}</h2><small>${p ? `${p.wins} W · ${p.losses} L${p.rank ? ' · #' + p.rank : p.off ? ' · off the board' + (p.stands ? ' (#' + p.stands + ')' : '') : ''}` : ''}</small></div>
        ${dk ? '' : `<button class="coinpill" aria-label="Your wallet" ${on(() => showWallet())}><span class="wbag">💰</span>🪙 <span class="gcoinn">${coins}</span></button>
        <button class="gear" aria-label="Settings" ${on(showSettings)}>⚙️</button>`}</div>
      ${st.length ? `<div class="stchips">${st.map(s => `<span class="stchip" title="${s[2]}">${s[0]} ${s[1]}</span>`).join('')}</div>` : ''}
      ${dk ? `<button class="btn alt ysets" ${on(showSettings)}>⚙️ Settings</button></aside><div class="yright">` : ''}${tabs}<div class="ybody">${tabBody()}</div>${dk ? '</div></div>' : ''}</div>`;
    withNav();
    if (CR && !shop.w) loadWallet().then(w => document.querySelectorAll('.gcoinn').forEach(el => { el.textContent = num(w.coins); })).then(() => { if (!app.mode && app.page === 'you' && !sheetOpen()) render(); }, () => { });
  }

  // ---------- settings ----------
  // One sheet for everything that is a setting: from the gear on the You tab, your profile, or the in-game menu.
  function showSettings() {
    const inGame = !!app.mode, redo = () => { if (!app.mode) render(); showSettings(); };
    openSheet(`<h3>⚙️ Settings</h3>
      ${signedIn() ? `<p class="step">Theme</p>${feltPicker(son, redo)}` : ''}
      ${signedIn() ? `<p class="step">Notices</p><div class="sets">${setRow('Emails', 'Challenges and tournament news', myEmails(), toggleEmails)}${pushRow()}</div>` : ''}
      <p class="step">How you play</p>
      <div class="sets">
        ${setPick('Turn recap', ['Pop-ups show their attack, then everything else they did', 'No attack pop-up. The Draw pop-up lists what they did', 'Only the Draw pop-up. The rest is in the game log'], 'recap', ['Full', 'Short', 'Off'])}
        ${setPick('Auto sort my hand', ['New cards join at the right. Drag them where you like', 'Keeps your cards in suits, low to high', 'Keeps your cards low to high'], 'sort', ['Off', 'By suit', 'By number'])}
        ${setPick('Ask before attaching', ['Drop a card on a Player and it is attached', 'Asks first when you drop a Jack, Queen, King or Ace', 'Asks first every time you drop a card on a Player'], 'attach', ['Off', 'Face + Ace', 'Always'])}
        ${setPick('Ask before ending turn', ['Asks if you can still attack or attach a card', 'Asks only if you can still attach a card', 'End turn always ends it right away'], 'end', ['On', 'Card left', 'Off'])}
        ${deckOut() ? setPick('Activity cards in Sci-fi games', ['The Sci-fi deck\'s own names, like Wormhole and Power Pill', 'The names you know, like Teleport Scroll and Rage Draught'], 'acts', ['Sci-fi', 'Always Classic']) : ''}
      </div>
      <p class="step">Look and sound</p>
      ${SFX.supported ? `<div class="sets">${setRow('Sound', 'Cards, hits, coin flips and chat', !SFX.muted(), () => { SFX.setMuted(!SFX.muted()); showSettings(); })}</div>` : ''}
      ${lookPicker(son, redo)}
      <p class="step">Help</p>
      <div class="row2"><button class="btn alt" ${son(() => { closeSheet(); showTeach(); })}>Learn to play</button><button class="btn alt" ${son(showFeedback)}>Send feedback</button></div>
      ${signedIn() && !inGame ? `<p class="step">Account</p><button class="btn alt" ${son(showHistory)}>Match history</button>
        <button class="btn alt" ${son(showBlocked)}>Blocked players${muted().length ? ` <small>${muted().length}</small>` : ''}</button>
        <button class="btn alt" ${son(() => { closeSheet(); signOut(); })}>Sign out</button>
        <button class="glink dellink" ${son(showDeleteAccount)}>Delete my account</button>` : ''}
      <p class="muted setlegal"><a href="/privacy.html">Privacy</a> · <a href="/terms.html">Terms</a></p>
      <button class="btn ghost" ${son(closeSheet)}>Done</button>`);
  }

  function myEmails() { return !ACCT.profile || ACCT.profile.emails !== false; }
  function toggleEmails() {
    const want = !myEmails();
    ACCT.setEmails(want).then(() => { toast(want ? 'Emails switched on.' : 'Emails switched off.'); showSettings(); }, e => toast(e.message));
  }
  // Notifications: a "your turn" notice on this phone or computer (push.js). One switch per device.
  function pushRow() {
    const s = PUSH.state();
    if (s === 'none') return '';
    if (s === 'install') return installBtn() ? setRow('Notifications', 'On iPhone and iPad these work from the home screen app. Tap to add Motley52 to your home screen, then switch them on there.', null, () => { closeSheet(); doInstall(); }, 'Set up') : '';
    if (s === 'blocked') return setRow('Notifications', "Blocked for Motley52 on this device. Allow them in your phone or browser settings, then come back.", null, null, 'Blocked');
    return setRow('Notifications', s === 'on' ? 'This device is told when it is your turn, or when someone @mentions you' : 'Get told on this device when it is your turn, or when someone @mentions you', s === 'on', e => togglePush(e.target.closest('button')));
  }
  // one line of the profile's settings: a name, a note, and an on/off switch (or a word when there is nothing to switch)
  function setRow(name, note, isOn, fn, word) {
    const end = word ? `<span class="setword">${word}</span>` : `<span class="tog${isOn ? ' on' : ''}"><i></i></span><span class="setword">${isOn ? 'On' : 'Off'}</span>`;
    return `<button type="button" class="setrow" ${word ? '' : `role="switch" aria-checked="${!!isOn}"`} ${fn ? son(fn) : 'disabled'}><span class="settxt"><b>${name}</b><small>${note}</small></span>${end}</button>`;
  }
  // a game setting with a few choices: the note under the name says what the picked one does
  function setPick(name, notes, k, words) {
    const n = pref(k);
    return `<div class="setpick" role="group" aria-label="${name}"><span class="settxt"><b>${name}</b><small>${notes[n]}</small></span><div class="segs">${words.map((w, i) =>
      `<button type="button" class="${i === n ? 'on' : ''}" aria-pressed="${i === n}" ${son(() => { if (i === n) return; setPref(k, i); if (k === 'acts') actsChanged(); if (app.mode && app.view) render(); showSettings(); })}>${w}</button>`).join('')}</div></div>`;
  }
  function togglePush(btn, after) {
    const want = PUSH.state() !== 'on';
    if (btn) btn.disabled = true;
    // no awaiting before enable(): phones only ask for permission straight from the tap
    (want ? PUSH.enable() : PUSH.disable()).then(() => toast(want ? "Notifications on. You will hear when it is your turn." : 'Notifications off on this device.'), e => toast(e.message))
      .then(() => { if (after) after(); else if (sheetOpen()) showSettings(); });
  }
  // home screen, installed app, signed in, not switched on yet: offer it once in plain sight
  function pushBtn() {
    if (!signedIn() || !isInstalled() || PUSH.state() !== 'off' || store.get('pkm-push-no') === ACCT.uid()) return '';
    return `<div class="install"><button class="btn alt" ${on(e => togglePush(e.target.closest('button'), () => { if (!app.mode && !app.page) renderLobby(); }))}>Turn on notifications<small>know when it is your turn</small></button>
      <button class="link" ${on(() => { store.set('pkm-push-no', ACCT.uid()); renderLobby(); })}>No thanks</button></div>`;
  }
  // from sw.js: a notification was tapped ('open'), or one arrived while the game was on screen ('turn')
  PUSH.onMessage = d => {
    if (d.type === 'duel') return duelLoad(); // someone took up my gauntlet, or said yes: the board brings up the rest
    if (signedIn() && (d.type === 'mention' || d.tavern)) { // an @mention: shown on screen by tavPeek; a tap on the notification goes to the Tavern
      if (d.type === 'open' && !app.mode) { if (app.page !== 'tavern') openTavern(); else tavernLoad(); }
      else if (d.type === 'open' && app.mode) openTavernSheet();
      else tavPeek(true);
      return;
    }
    if (signedIn() && d.type === 'open' && d.tourney && !d.game && !app.mode) return openTourney(d.tourney); // a hosted tournament's notice
    if (!signedIn() || !/^[0-9a-f-]{36}$/i.test(d.game || '')) return;
    if (d.type === 'tomato') { // the game on screen already saw it fly in; from another game, just say so
      if (!(app.mode === 'cloud' && cloud.id === d.game)) { toast(d.missile ? `${MISSILE} ${d.from || 'Someone'} fired a homing missile at you in another game.` : `🍅 ${d.from || 'Someone'} hurled a tomato at thee in another game.`); SFX.play(d.missile ? 'boom' : 'splat'); }
      return;
    }
    if (app.mode === 'cloud' && cloud.id === d.game) return cloudPull();
    if (d.type === 'open' && (!app.mode || app.mode === 'cloud') && !(cloud.queue.length || cloud.saving || cloud.dirty)) { closeSheet(); return openGame(d.game); }
    loadGames(true);
    if (!app.mode) return;
    const g = (cloud.list || []).find(x => x.id === d.game);
    toast(g ? `Your turn against ${gameSeat(g) ? g.host_name : g.guest_name}.` : 'It is your turn in another game.');
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden') { PUSH.clear(); PUSH.badge(myTurnCount()); } });
  function showProfile(id, fromBoard) {
    if (!ACCT.enabled || !id) return;
    frLoad();
    const shut = `<button class="btn ghost" ${son(closeSheet)}>Close</button>`;
    openSheet(`<h3>Profile</h3><p>Loading…</p>${shut}`);
    const tok = sheetTok;
    Promise.all([ACCT.playerProfile(id), beerLoad(true)]).then(([p]) => {
      if (tok !== sheetTok) return;
      if (!p) return openSheet(`<h3>Profile</h3><p>That player is no longer here.</p><button class="btn ghost" ${son(closeSheet)}>Close</button>`);
      if (id === ACCT.uid()) { app.rec = p; app.recFor = id; const el = $('#rec'); if (el) el.textContent = recText(); }
      openSheet(profileHtml(p, fromBoard));
      if (id === ACCT.uid() && CR) loadWallet(true).then(w => { const el = $('#pcoins'); if (el) el.textContent = coinTxt(w.coins); }, () => { });
    }, e => { if (tok === sheetTok) openSheet(`<h3>Profile</h3><p>${esc(e.message)}</p><button class="btn ghost" ${son(closeSheet)}>Close</button>`); });
  }

  // ---------- Report, Block, Delete my account (Jan 2 2027; section 67 of schema.sql) ----------
  // A report goes to the admin's Feedback list. what: { kind: 'player' | 'tavern' | 'chat' | 'card', user, name, ref, said }
  const WHYS = [['abuse', 'Harassment or threats'], ['hate', 'Hate or slurs'], ['sexual', 'Sexual content'], ['spam', 'Spam or scams'], ['cheat', 'Cheating'], ['other', 'Something else']];
  function showReport(what, back) {
    if (!signedIn()) return toast('Sign in to send a report.');
    const who = what.name || 'this player', card = what.kind === 'card', st = { why: null };
    const leave = back || (tav.sheet ? tavBack : closeSheet);
    const draw = () => {
      const keep = ($('#rpn') || {}).value || '';
      const send = e => submitForm(e.target.closest('button'), async () => {
        if (!st.why) throw new Error('Pick a reason first.');
        await ACCT.reportSend(what.user, what.kind, what.ref, st.why, ($('#rpn') || {}).value.trim());
        const blocked = what.user && muted().includes(what.user);
        if (!what.user || what.user === ACCT.uid() || blocked || card) { leave(); return toast('Report sent. Thank you.'); }
        const also = await choose('Report sent. Thank you.', [{ label: `🚫 Block ${esc(who)} too`, sub: 'Hides their messages and stops their challenges', value: 1 }], 'A keeper of the game reads every report.');
        if (also) { setMuted(what.user, true); tavernDraw(); duelPaint(); toast(`${who} is blocked. Unblock them in Settings.`); }
      });
      openSheet(`<h3>🚩 Report ${card ? 'this card' : what.kind === 'player' ? esc(who) : 'this message'}</h3>
        ${what.said ? `<p class="rpsaid"><b>${esc(who)}:</b> ${esc(what.said)}</p>` : ''}
        <p class="step">What is wrong?</p>
        <div class="themes rpwhy">${WHYS.filter(w => !card || w[0] !== 'cheat').map(w => `<button class="opt ${st.why === w[0] ? 'on' : ''}" ${son(() => { st.why = w[0]; draw(); })}>${w[1]}</button>`).join('')}</div>
        <textarea id="rpn" class="fbta" rows="3" maxlength="400" placeholder="Anything to add? (optional)">${esc(keep)}</textarea>
        <p id="ferr" class="ferr" role="alert"></p>
        <button class="btn" ${son(send)}>Send report</button>
        <button class="btn ghost" ${son(leave)}>Cancel</button>`);
    };
    draw();
  }
  // everyone you have blocked, with a way back (names come from the server, so the list works on a new device too)
  function showBlocked() {
    openSheet(`<h3>🚫 Blocked players</h3><p>Loading…</p><button class="btn ghost" ${son(showSettings)}>Back</button>`);
    const tok = sheetTok, ids = muted();
    Promise.all(ids.map(id => ACCT.playerProfile(id).then(p => ({ id, name: p ? p.username : null }), () => ({ id, name: null })))).then(rows => {
      if (tok !== sheetTok) return;
      const live = rows.filter(r => r.name);
      openSheet(`<h3>🚫 Blocked players</h3>
        ${live.length ? `<p class="muted">You don't see their messages, and they can't challenge you or send you a request.</p>${live.map(r => `<div class="frrow blkrow"><span><b>${esc(r.name)}</b></span><button class="btn alt sm" ${son(() => { setMuted(r.id, false); toast(`${r.name} is unblocked.`); showBlocked(); })}>Unblock</button></div>`).join('')}`
          : '<p class="muted">Nobody. To block someone, tap their name in the Tavern or open their profile.</p>'}
        <button class="btn ghost" ${son(showSettings)}>Back</button>`);
    });
  }
  function showDeleteAccount() {
    const name = ACCT.profile && ACCT.profile.username;
    const go = e => submitForm(e.target.closest('button'), async () => {
      const typed = $('#delnm').value.trim();
      if (typed.toLowerCase() !== String(name).toLowerCase()) throw new Error('Type your username exactly as shown.');
      try { await PUSH.signingOut(); } catch (err) { }
      await ACCT.deleteAccount(typed);
      PUSH.badge(0); closeSheet(); toast('Your account is deleted. Fare thee well.');
    });
    openSheet(`<h3>Delete your account</h3>
      <p>This deletes <b>${esc(name)}</b> for good: your profile, crest, coins, badges, trophies, friends, chat messages, games and results. It can't be undone, and nobody can bring it back.</p>
      <p class="muted">Cards you minted stay in the Motley Deck, without your name. Games you played leave your opponents' records too.</p>
      <p class="step">Type your username to confirm</p>
      <input id="delnm" class="fbin" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="16" placeholder="${esc(name)}">
      <p id="ferr" class="ferr" role="alert"></p>
      <button class="btn danger" ${son(go)}>Delete my account for good</button>
      <button class="btn ghost" ${son(showSettings)}>Keep my account</button>`);
  }

  function signOut() { PUSH.signingOut().then(() => ACCT.signOut()).then(() => { PUSH.badge(0); toast('Signed out.'); }); }
  // run an account action from a sheet form: disable the button, show errors inline
  async function submitForm(btn, fn) {
    const err = $('#ferr'); if (err) err.textContent = '';
    btn.disabled = true;
    try { await fn(); } catch (e) { btn.disabled = false; if ($('#ferr')) $('#ferr').textContent = e.message; else toast(e.message); }
  }
  function showAuth(mode) {
    const up = mode === 'up', keepE = ($('#ae') || {}).value || '', keepP = ($('#ap') || {}).value || '';
    const submit = e => submitForm(e.target.closest('button'), async () => {
      const email = $('#ae').value.trim(), pw = $('#ap').value;
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Enter your email address.');
      if (pw.length < 6) throw new Error('Passwords need at least 6 characters.');
      if (up) await ACCT.signUp(email, pw, $('#au').value); else await ACCT.signIn(email, pw);
      closeSheet();
      if (ACCT.profile) { toast('Welcome, ' + ACCT.profile.username + '!'); afterAuth(); } else showUsername();
    });
    openSheet(`<h3>${up ? 'Create account' : 'Sign in'}</h3>
      <p>${up ? 'Your username is what other players see on the leaderboard.' : 'Welcome back.'}</p>
      ${googleOk() ? `<button class="btn gbtn" ${son(() => googleGo(app.afterAuth ? app.authJoin : null))}>${GLOGO}Continue with Google</button><div class="or"><span>or use email</span></div>` : ''}
      ${up ? `<input id="au" maxlength="16" placeholder="Username" autocapitalize="off" autocomplete="username" value="${esc(ACCT.validName(app.name) ? app.name : '')}">` : ''}
      <input id="ae" type="email" placeholder="Email" autocomplete="email" value="${esc(keepE)}">
      <input id="ap" type="password" placeholder="${up ? 'Password (6 or more characters)' : 'Password'}" autocomplete="${up ? 'new-password' : 'current-password'}" value="${esc(keepP)}">
      <div id="ferr" class="ferr"></div>
      <button class="btn" ${son(submit)}>${up ? 'Create account' : 'Sign in'}</button>
      <button class="link" ${son(() => showAuth(up ? 'in' : 'up'))}>${up ? 'Already have an account? Sign in' : 'New here? Create an account'}</button>
      ${up ? '' : `<button class="link one" ${son(showForgot)}>Forgot your password?</button>`}
      <button class="btn ghost" ${son(() => { app.afterAuth = null; app.authJoin = null; closeSheet(); })}>Cancel</button>`);
  }
  // run whatever the player was in the middle of when they were asked to sign in (joining a saved game)
  function afterAuth() { const f = app.afterAuth; app.afterAuth = null; app.authJoin = null; if (f) f(); }
  // forgot password: email a link, which opens the game on a "choose a new password" sheet
  function showForgot() {
    const keep = ($('#ae') || {}).value || '';
    const submit = e => submitForm(e.target.closest('button'), async () => {
      const email = $('#ae').value.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Enter your email address.');
      await ACCT.resetRequest(email);
      openSheet(`<h3>Check your email</h3><p>If <b>${esc(email)}</b> has a Motley52 account, a link to choose a new password is on its way. It can take a minute, and it may land in spam.</p>
        <p class="muted">Open the link on this device and you will be asked for a new password.</p>
        <button class="btn ghost" ${son(closeSheet)}>Close</button>`);
    });
    openSheet(`<h3>Forgot your password?</h3><p>Enter the email you signed up with and we will send you a link to choose a new one.</p>
      <input id="ae" type="email" placeholder="Email" autocomplete="email" value="${esc(keep)}">
      <div id="ferr" class="ferr"></div>
      <button class="btn" ${son(submit)}>Email me a link</button>
      <button class="link" ${son(() => showAuth('in'))}>Back to sign in</button>
      <button class="btn ghost" ${son(closeSheet)}>Cancel</button>`);
  }
  function showNewPassword() {
    const submit = e => submitForm(e.target.closest('button'), async () => {
      const pw = $('#ap').value;
      if (pw.length < 6) throw new Error('Passwords need at least 6 characters.');
      if (pw !== $('#ap2').value) throw new Error('Those two passwords do not match.');
      await ACCT.setPassword(pw);
      closeSheet(); toast('Password changed. You are signed in.');
    });
    openSheet(`<h3>Choose a new password</h3><p>${ACCT.user && ACCT.user.email ? 'For ' + esc(ACCT.user.email) + '.' : ''} At least 6 characters.</p>
      <input id="ap" type="password" placeholder="New password" autocomplete="new-password">
      <input id="ap2" type="password" placeholder="New password again" autocomplete="new-password">
      <div id="ferr" class="ferr"></div>
      <button class="btn" ${son(submit)}>Save password</button>
      <button class="btn ghost" ${son(() => { ACCT.recovery = false; closeSheet(); })}>Not now</button>`);
  }
  function showUsername() {
    const submit = e => submitForm(e.target.closest('button'), async () => {
      await ACCT.setUsername($('#au').value); closeSheet(); toast('Welcome, ' + ACCT.profile.username + '!'); afterAuth();
    });
    openSheet(`<h3>Pick a username</h3><p>3 to 16 letters, numbers, spaces or underscores. Other players see it on the leaderboard.</p>
      <input id="au" maxlength="16" placeholder="Username" autocapitalize="off" value="${esc(ACCT.validName(app.name) ? app.name : ACCT.suggestName())}">
      <div id="ferr" class="ferr"></div>
      <button class="btn" ${son(submit)}>Save</button>
      <button class="btn ghost" ${son(closeSheet)}>Cancel</button>`);
  }
  // open a sheet now, fill it when the data arrives (unless the player closed it meanwhile)
  function loadSheet(title, load, body) {
    const close = `<button class="btn ghost" ${son(closeSheet)}>Close</button>`;
    openSheet(`<h3>${title}</h3><p>Loading…</p>${close}`);
    const tok = sheetTok;
    load().then(d => { if (tok === sheetTok) { openSheet(`<h3>${title}</h3>${body(d)}<button class="btn ghost" ${son(closeSheet)}>Close</button>`); } },
      e => { if (tok === sheetTok) { openSheet(`<h3>${title}</h3><p>${esc(e.message)}</p><button class="btn ghost" ${son(closeSheet)}>Close</button>`); } });
  }
  // the plain, one-color trophy that sits beside every Leaderboard link (it takes the color of the text around it)
  function trophyIco() {
    return `<svg class="lbi" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 3h10v2h3a1 1 0 0 1 1 1v2a4 4 0 0 1-4.2 4A5 5 0 0 1 13 14.9V18h3a1 1 0 0 1 1 1v2H7v-2a1 1 0 0 1 1-1h3v-3.1A5 5 0 0 1 7.2 12 4 4 0 0 1 3 8V6a1 1 0 0 1 1-1h3V3Zm0 4H5v1a2 2 0 0 0 2 2V7Zm10 3a2 2 0 0 0 2-2V7h-2v3Z"/></svg>`;
  }
  // how the leaderboard works: one list for the Ranks tab's sheet and the Rules page
  function rankRulesHtml() {
    const a = cap(yearAnimal(boardNow().y));
    return `<ul class="earn"><li><b>Your rank</b> is your number of ranked wins. Ties go to the player with fewer losses, then to whoever got to that many wins first.</li>
        <li><b>Two boards:</b> this month and this year. The month clears on the 1st and the year on January 1, at midnight Central. A game counts in the month it ends.</li>
        <li><b>Trophies:</b> the top player of each month wins that month's star sign trophy (January is Capricorn). The top three of the year win gold, silver and bronze trophies of the year's Chinese zodiac animal (${boardNow().y} is the ${a}). They're handed out at noon on the 1st, so a late result still counts, and they're yours to keep.</li>
        <li><b>Ranked games:</b> the first game you start against each player each day. A new day starts at midnight Central. If a ranked game runs past midnight, it's your ranked game for the new day too.</li>
        <li><b>Friendlies:</b> any more games you start against that player the same day (they stay friendlies even if they finish the next day), and tournament games. They're saved to your match history but don't change the rankings.</li>
        <li><b>A forfeit</b> counts as a loss.</li>
        <li><b>Badges</b> are earned in ranked games only.</li>
        <li>In a game, the 🏆 between the two names is gold when the game counts and grey when it won't.</li></ul>`;
  }
  function showRankRules(back) {
    sheetH = [];
    openSheet(`<h3><span class="lbl">${trophyIco()}How rankings work</span></h3>${rankRulesHtml()}
      <button class="btn ghost" ${son(back || closeSheet)}>${back ? 'Back to leaderboard' : 'Got it'}</button>`, back);
  }
  // have: boards already loaded (switching between month and year doesn't load them again)
  function showLeaderboard(have) {
    const t = `<span class="lbl">${trophyIco()}Leaderboard</span>`;
    if (have && have.year) { sheetH = []; openSheet(`<h3>${t}</h3>${lbBody(have, son, true)}<button class="btn ghost" ${son(closeSheet)}>Close</button>`); return; }
    loadSheet(t, lbFetch, d => lbBody(d, son, true));
  }
  // the leaderboard table: in a sheet (sheet = true, reg = son) or on the Ranks tab (reg = on)
  // The month and year boards (Dec 18): a toggle between them, and what the top of the board is playing for
  const lbSet = (d, sheet) => v => { lb.scope = v; sheet ? showLeaderboard(d) : render(); };
  function lbToggle(d, reg, sheet) {
    if (!d.month) return '';
    const sc = lbScope(), set = lbSet(d, sheet);
    return `<div class="rsecs" role="tablist" aria-label="Which leaderboard">${[['month', MONTHS[boardNow().m - 1]], ['year', boardNow().y]].map(([k, l]) =>
      `<button type="button" class="opt ${sc === k ? 'on' : ''}" role="tab" aria-selected="${sc === k}" ${reg(() => { if (sc !== k) set(k); })}>${l}</button>`).join('')}</div>`;
  }
  // The trophy the board on show is being played for, and one short line, nothing more (Ruston, Dec 23)
  function lbPrize(scope) {
    const { y, m } = boardNow(), a = yearAnimal(y), n = y * 12 + m < MONTH_TROPHIES_FROM ? 0 : m - 1, k = MONTH_SIGNS[n]; // before the first monthly trophy: January's
    return `<div class="lbprize">${scope === 'year' ? `<span>${[1, 2, 3].map(p => trophyIcon(a, p)).join('')}</span><b>${y}'s top three take the ${cap(a)} trophies</b>`
      : `<span>${trophyIcon(k, 1)}</span><b>${MONTHS[n]} winner takes the ${TROPHIES[k].name} trophy</b>`}</div>`;
  }
  function lbBody(d, reg, sheet) {
    const me = ACCT.uid(), scope = d.month ? lbScope() : 'year', rows = (scope === 'month' ? d.month : d.year) || [];
    const top = d.month ? lbToggle(d, reg, sheet) + lbPrize(scope) : '';
    if (!rows.length) return top + (scope === 'month' ? '<p>No ranked games yet this month. Win one and take the top spot.</p>' : '<p>No ranked games yet. Sign in, beat a friend, and take the top spot.</p>');
    // A player who is off the board (board_out in schema.sql) takes no number: the rest are numbered as if they weren't there.
    // The database sends such a row only to that player, so here it can only be your own. It sits where you would stand.
    let n = 0; const place = rows.map(r => r.off ? 0 : ++n), at = rows.findIndex(r => r.off && r.id === me);
    const offMe = at >= 0 || !!(me && !rows.some(r => r.id === me) && (profOf(me) || {}).off);
    const lbStat = (r, i) => profIcons({ rank: place[i], streak: r.streak });
    // everybody on one line (Ruston, Dec 29): the name gives way first, then at most TRO_MAX trophies at the end of its column, so they line up.
    // Tap or hover one to read how it was won
    const lbTro = r => { const ts = troShown(r.trophies || [], r.picks); return ts.length ? `<span class="lbtros">${ts.map(y => trophyTile(y, r.id === me)).join('')}</span>` : ''; };
    return `${top}<p class="lbnote">Ranked by wins. Only the first game you start against each player each day counts. Tap a name for their profile. <button class="link lbhow" ${reg(() => showRankRules(sheet ? showLeaderboard : null))}>ⓘ How rankings work</button></p>
      <table class="lb"><tr><th>#</th><th>Player</th><th>W</th><th>L</th><th title="Win %" aria-label="Win percentage">%</th>${me ? '<th></th>' : ''}</tr>
      ${rows.map((r, i) => `<tr class="${r.id === me ? 'me' : ''}${r.off ? ' lboff' : ''}"><td>${place[i] || '<span title="Off the board">–</span>'}</td><td><div class="lbwho">${crestOf(r, 22)}<button class="pname" ${reg(() => showProfile(r.id, sheet))}>${esc(r.username)}</button>${regLamp(r.id, stz(18))}${lbStat(r, i) ? `<span class="sti2">${lbStat(r, i)}</span>` : ''}${lbTro(r)}</div></td><td>${r.wins}</td><td>${r.losses}</td>
        <td>${Math.round(100 * r.wins / Math.max(1, r.wins + r.losses))}%</td>${me ? `<td class="act">${challengeBtn(r, reg, sheet)}</td>` : ''}</tr>`).join('')}</table>
      ${at >= 0 ? `<p class="lbnote lboffnote">Only you can see your row. You play off the board, so you hold no rank: you would stand #${place.slice(0, at).filter(Boolean).length + 1}.</p>` : ''}
      ${offMe && at < 0 ? `<p>You play off the board. Finish a ranked game${scope === 'month' ? ' this month' : ''} to see where you would stand. Only you will see it.</p>`
        : me && !rows.some(r => r.id === me) ? `<p>Play a ranked game to get on the board${scope === 'month' ? ' this month' : ''}.</p>` : ''}
      ${me ? '' : '<p>Sign in to challenge a player to a game.</p>'}`;
  }
  // ----- challenges: start a game with a player straight from the leaderboard -----
  function challengeBtn(r, reg, sheet) {
    reg = reg || son;
    if (r.id === ACCT.uid()) return '';
    // a small round button, so the row stays on one line: swords to challenge, filled in when they challenged you, an hourglass while yours waits
    const b = (cls, ico, say, go) => `<button class="chalb ${cls}" title="${say}" aria-label="${say}: ${esc(r.username)}" ${reg(go)}>${ico}</button>`, back = sheet ? showLeaderboard : null;
    const g = chalWith(r.id);
    if (g && chalIn(g)) return b('ans', '⚔️', 'Answer the challenge', () => showChallenge(g));
    if (g) return `<span class="chalb sent" role="img" title="Challenged" aria-label="Challenged">⏳</span>`;
    const p = busyWith(r.id); // already playing them: open that game instead of starting a second one
    if (p) return b('', '▶', 'Open your game', () => switchGame(p.id));
    return b('', '⚔️', 'Challenge', () => showChallengeTo(r, back));
  }
  // back: where the Back button goes (the leaderboard sheet when it was opened from there), else it just closes
  function showChallengeTo(r, back) {
    const send = btn => submitForm(btn, async () => {
      ACCT.challengeEmail(await ACCT.challenge(r.id, curTeams(), curDeck()));
      closeSheet(); toast('Challenge sent to ' + r.username + '.'); loadGames(true);
    });
    openSheet(`<h3>⚔️ Challenge ${esc(r.username)}</h3>
      <p>They accept or decline from their Games tab. A challenge stays open for ${CHAL_DAYS} days, and you can have ${CHAL_MAX} open at a time.</p>
      <p class="step">Game mode</p>${teamsPicker(son, () => showChallengeTo(r, back))}
      ${deckPicker(() => showChallengeTo(r, back))}
      <div id="ferr" class="ferr"></div>
      <button class="btn" ${son(e => send(e.target.closest('button')))}>Send challenge</button>
      <button class="btn ghost" ${son(back || closeSheet)}>${back ? 'Back' : 'Cancel'}</button>`);
  }
  // an open challenge, opened from the Your games list (or the leaderboard): answer it, or withdraw your own
  function showChallenge(g) {
    if (!chalOpen(g)) { toast('That challenge has expired.'); return loadGames(true); }
    const inb = chalIn(g);
    openSheet(`<h3>⚔️ ${inb ? esc(g.host_name) + ' challenged you' : 'Challenge to ' + esc(g.guest_name)}</h3>
      <p>Game mode: <b>${gameName(g)}</b> · sent ${ago(g.created_at)} · ${chalExpires(g)}</p>
      ${g.deck === 'space' ? `<p>🛸 <b>The Sci-fi deck:</b> ${E.SPACE.length} Players of its own. You both play it. ${`<button class="link" ${son(() => showSpaceCards(() => showChallenge(g)))}>See the cards</button>`}</p>` : g.deck === 'motley' ? '<p>🎭 <b>The Motley Deck:</b> cards that players minted, with Classic Players filling in until there are enough.</p>' : ''}
      ${inb ? `<p>Accept and the game goes into Your games like any other. Play it live or a turn at a time.</p>
        <button class="btn" ${son(() => acceptChallenge(g))}>Accept</button>
        <button class="btn ghost" ${son(() => dropChallenge(g))}>Decline</button>`
        : `<p>Waiting for ${esc(g.guest_name)} to accept or decline. The game starts when they accept.</p>
        <button class="btn ghost" ${son(() => dropChallenge(g))}>Withdraw challenge</button>`}
      <button class="btn ghost" ${son(closeSheet)}>Close</button>`);
  }
  function acceptChallenge(g) {
    if (app.chalBusy) return; app.chalBusy = true;
    ACCT.challengeAccept(g.id).then(id => { app.chalBusy = false; closeSheet(); app.name = ACCT.profile.username; openGame(id || g.id); },
      e => { app.chalBusy = false; closeSheet(); toast(e.message); loadGames(true); });
  }
  function dropChallenge(g) {
    if (app.chalBusy) return; app.chalBusy = true;
    const mine = g.host === ACCT.uid();
    ACCT.gameDelete(g.id).then(() => { toast(mine ? 'Challenge withdrawn.' : 'Challenge declined.'); },
      e => toast(e.message)).then(() => { app.chalBusy = false; closeSheet(); if (cloud.list) cloud.list = cloud.list.filter(x => x.id !== g.id); if (!app.mode && !app.page) renderLobby(); loadGames(true); });
  }
  function showHistory() {
    const me = ACCT.uid(); if (!me) return;
    loadSheet('Match history', () => ACCT.history(me), rows => {
      if (!rows.length) return '<p>No ranked games yet. Games count when you and your opponent are both signed in.</p>';
      const w = rows.filter(r => r.winner === me).length;
      return `<p>Last ${rows.length} ranked game${rows.length === 1 ? '' : 's'}: ${w} won, ${rows.length - w} lost.</p>
        ${rows.map(r => { const won = r.winner === me; return `<div class="hrow ${won ? 'w' : 'l'}"><b>${won ? 'Won' : 'Lost'}</b>
          <span>vs ${esc(won ? r.loser_name : r.winner_name)}</span>
          <small>${new Date(r.played_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}${r.turns ? ' · ' + r.turns + ' turns' : ''}</small></div>`; }).join('')}`;
    });
  }
  // the summer deck on its own, whatever the month: from the tournament page, and for admins from the You page, who can also play it.
  function showSummerCards(admin) {
    openSheet(`<div class="detail"><h3>${SUN} The summer deck</h3>${admin ? `<p>Only admins see this button. Sci-fi games are dealt this deck in June, and the Summer Tournament always is.</p><button class="btn" ${son(() => { closeSheet(); startCpu(false, 'summer'); })}>Play it against the computer</button>` : ''}
      ${rosterHtml(false, true, true)}<button class="btn ghost" ${son(closeSheet)}>Close</button></div>`);
  }
  // ---------- admin: the Christmas deck, before it is dealt ----------
  // A preview for admins only (the button sits beside All games): the regular deck wearing its Christmas names and
  // icons from data.js (SKINS), in the same layout as the character list, plus the Christmas-only Players. Nothing here
  // changes a game. A card's rules text is the Classic text with the Players' names swapped for their Christmas ones.
  function xmasCards() {
    const S = E.DATA.SKINS.xmas;
    const cards = E.REGULAR.filter(d => E.XDEF[d.id]).map(d => Object.assign({}, E.XDEF[d.id], { was: d.name })); // only the Players that change
    const only = (S.only || []).map(id => E.BY_ID[id]).filter(Boolean).map(d => Object.assign({}, d, { was: null }))
      .concat((S.extras || []).map(d => Object.assign({}, d, { was: null, unbuilt: true })));
    return { cards, only };
  }
  function showXmasDeck() {
    const X = xmasCards();
    if (!X) return openSheet(`<h3>🎄 Christmas deck</h3><p>The Christmas names have not loaded. Refresh and try again.</p><button class="btn ghost" ${son(closeSheet)}>Close</button>`);
    const row = d => `<div class="atkd rost ${d.cls}"><div class="h"><span class="rname"><span class="rico">${d.icon}</span>${esc(d.name)}</span><span class="rright"><span class="rhp">${d.hp} HP</span></span></div>
      <div class="cost">${suitSym(d.cls)} ${clsName(d)} · Retreat ${retreatText(d.retreat)}${d.was ? ' · Classic: ' + esc(d.was) : d.unbuilt ? ' · <b>not built yet</b>' : d.missing ? ' · <b>no Christmas name yet</b>' : ' · Christmas only'}</div>
      ${d.ability ? `<div class="rabil"><b>Ability.</b> ${esc(d.ability)}</div>` : ''}
      ${d.attacks.map(a => `<div class="ratk"><div class="atop"><span><b>${esc(a.name)}</b>${affIcon(a)}</span><strong class="admg">${dmgText(a)}</strong></div>
        <div class="aneed">Needs ${costText(a, d.cls)}${a.text ? ' · ' + esc(a.text) : ''}</div></div>`).join('')}</div>`;
    const groups = ['magic', 'brute', 'cunning', 'royal'].map(c => {
      const list = X.cards.filter(p => p.cls === c);
      if (!list.length) return '';
      return `<h4 class="rhead">${suitSym(c)} ${CL(c).name} (${list.length}) <small>${CL(c).beats ? 'beats ' + CL(CL(c).beats).name : 'no class bonus, no weakness'}</small></h4>${list.map(row).join('')}`;
    });
    groups.push(`<h4 class="rhead">🎄 Christmas only (${X.only.length}) <small>not in the Classic deck</small></h4>${X.only.map(row).join('')}`);
    openSheet(`<div class="detail"><h3>🎄 Christmas deck</h3>
      <p>Only admins see this. What changes in every game started ${XMAS.dates}: ${X.cards.length} regular Players go by a Christmas name and icon (same cards, same numbers), and ${X.only.length} Christmas-only Players join the deck. The other ${E.REGULAR.length - X.cards.length} Players and all the Activity cards stay as they are.</p>
      ${groups.join('')}
      <button class="btn ghost" ${son(closeSheet)}>Close</button></div>`);
  }
  // ---------- admin: every game ----------
  // For the admins in chat_admins only (Ruston). One sheet: head counts, finished games per day, the games in
  // progress, and every finished game with who won, what kind of game it was and both teams. The database
  // refuses anyone else (admin_games, schema section 24), so hiding the button is only tidiness.
  const adm = { uid: null, is: false, d: null, kind: 'all', q: '', tok: 0, busy: false };
  function admCheck() {
    const me = ACCT.uid(); if (!me || !ACCT.adminGames) return false;
    if (adm.uid !== me) {
      adm.uid = me; adm.is = !!(tav.me && tav.me.admin);
      ACCT.tavernMe().then(m => { if (ACCT.uid() !== me) return; const was = adm.is; adm.is = !!(m && m.admin); if (adm.is !== was && !app.mode && app.page === 'you' && !sheetOpen()) render(); }, () => { });
    }
    return adm.is;
  }
  const ADM_KINDS = [['all', 'All'], ['ranked', 'Ranked'], ['repeat', 'Unranked'], ['regular', 'Regulars'], ['tourney', 'Tournament'], ['open', 'Not counted']];
  const ADM_KIND_TIP = { ranked: 'Ranked', repeat: 'Unranked', regular: 'vs a Regular', tourney: 'Tournament', open: 'Not counted' };
  function admWhen(iso) { return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  function admTeam(ids, left) {
    if (!Array.isArray(ids) || !ids.length) return '<i>team not saved</i>';
    return ids.map(id => { const d = D.PLAYERS.find(p => p.id === id); return `<span class="admpl">${d ? d.icon + ' ' + esc(d.name) : esc(String(id))}</span>`; }).join('')
      + (left != null ? `<small>${left} left standing</small>` : '');
  }
  function admLiveRow(g) {
    const a = esc(g.host_name || '?'), b = esc(g.guest_name || '?');
    if (g.status === 'waiting') return `<div class="admrow"><div class="admtop"><span><b>${a}</b> opened a room</span><small>${ago(g.created_at)}</small></div><div class="admsub">Waiting for a friend to join · ${esc(modeName(g.mode))}</div></div>`;
    if (g.status === 'challenge') return `<div class="admrow"><div class="admtop"><span><b>${a}</b> challenged <b>${b}</b></span><small>${ago(g.created_at)}</small></div><div class="admsub">Not accepted yet · ${esc(modeName(g.mode))}</div></div>`;
    const on = g.waiting_on === 0 ? a : g.waiting_on === 1 ? b : g.waiting_on === 2 ? 'both players' : null;
    const stale = Date.now() - new Date(g.updated_at).getTime() > 2 * 864e5;
    return `<div class="admrow"><div class="admtop"><span><b>${a}</b> vs <b>${b}</b></span><small class="${stale ? 'stale' : ''}">moved ${ago(g.updated_at)}</small></div>
      <div class="admsub">${g.tourney ? 'Tournament' : g.regular ? 'vs a Regular' : 'Game'} · ${esc(modeName(g.mode))}${g.turn_no ? ' · turn ' + g.turn_no : ' · not dealt yet'}${on ? ' · waiting on ' + on : ''}</div></div>`;
  }
  function admDoneRow(r) {
    const t = ms => ms != null && +ms > 0 ? paceText(+ms / 1000) : null, wt = t(r.w_ms), lt = t(r.l_ms);
    return `<div class="admrow done" data-k="${esc(r.kind)}" data-n="${esc((r.w_name + ' ' + r.l_name).toLowerCase())}" ${son(e => { const el = e.target.closest('.admrow'); if (el) el.classList.toggle('open'); })}>
      <div class="admtop"><span>${r.decided ? `<b>${esc(r.w_name)}</b> beat ${esc(r.l_name)}` : `${esc(r.w_name)} vs ${esc(r.l_name)} · no result`}</span><small>${admWhen(r.at)}</small></div>
      <div class="admsub"><i class="admk ${esc(r.kind)}">${ADM_KIND_TIP[r.kind] || esc(r.kind)}</i> ${esc(modeName(r.mode))}${r.turns ? ' · ' + r.turns + ' turns' : ''}${r.forfeit ? ' · forfeit' : ''}</div>
      <div class="admmore"><div><b>${esc(r.w_name)}</b>${wt ? ` <small>clock ${wt}</small>` : ''}<p>${admTeam(r.w_team, r.w_left)}</p></div>
        <div><b>${esc(r.l_name)}</b>${lt ? ` <small>clock ${lt}</small>` : ''}<p>${admTeam(r.l_team, r.l_left)}</p></div></div></div>`;
  }
  // show only the rows that match the picked kind and the name typed in; nothing is redrawn, so the list keeps its place
  function admFilter() {
    const q = adm.q.trim().toLowerCase(); let n = 0;
    document.querySelectorAll('#sheet .admrow.done').forEach(el => { const ok = (adm.kind === 'all' || el.dataset.k === adm.kind) && (!q || el.dataset.n.includes(q)); el.style.display = ok ? '' : 'none'; if (ok) n++; });
    document.querySelectorAll('#sheet .admchips button').forEach(b => b.classList.toggle('on', b.dataset.kind === adm.kind));
    const c = $('#admcount'); if (c) c.textContent = adm.kind === 'all' && !q ? '' : `${n} shown`;
  }
  function admDraw(keep) {
    const d = adm.d; if (!d) return;
    const top = keep ? $('#sheet .sheet-panel').scrollTop : 0, s = d.stats || {}, days = s.days || [], max = Math.max(1, ...days.map(x => x.n));
    const act = d.live.filter(g => g.status === 'active'), wait = d.live.filter(g => g.status !== 'active');
    const kinds = ADM_KINDS.filter(k => k[0] === 'all' || d.done.some(r => r.kind === k[0]));
    openSheet(`<h3>🛡️ All games</h3><p>Only admins see this. Players' hands and chats are not shown.</p>
      <div class="pstats">
        <div><b>${num(s.players || 0)}</b><small>total players</small></div><div><b>${num(s.new_7d || 0)}</b><small>new this week</small></div><div><b>${num(s.active_7d || 0)}</b><small>played this week</small></div>
        <div><b>${num(s.in_progress || 0)}</b><small>in progress</small></div><div><b>${num(s.today || 0)}</b><small>finished today</small></div><div><b>${num(s.week || 0)}</b><small>finished in 7 days</small></div>
      </div>
      ${(s.newest || []).length ? `<p class="step">Newest players · ${num(s.players || 0)} in all</p>
      ${s.newest.map(p => `<div class="admrow"><div class="admtop"><span><b>${esc(p.name || '?')}</b></span><small>joined ${admWhen(p.at)}</small></div></div>`).join('')}` : ''}
      <p class="step">Finished games per day</p>
      <div class="admdays">${days.map(x => `<div title="${esc(x.d)}: ${x.n} finished, ${x.h} between players"><b>${x.n || ''}</b><i style="height:${Math.round(44 * x.n / max)}px"><u style="height:${x.n ? Math.round(100 * x.h / x.n) : 0}%"></u></i><small>${+String(x.d).slice(8)}</small></div>`).join('')}</div>
      <p class="muted admkey"><u></u> between players <i></i> against a Tavern Regular</p>
      <p class="step">In progress · ${act.length}</p>
      ${act.length ? act.map(admLiveRow).join('') : '<p>No games are being played right now.</p>'}
      ${wait.length ? `<p class="step">Waiting to start · ${wait.length}</p>${wait.map(admLiveRow).join('')}` : ''}
      <p class="step">Finished · ${num(s.total || d.done.length)} <span id="admcount"></span></p>
      <div class="admchips">${kinds.map(k => `<button data-kind="${k[0]}" ${son(() => { adm.kind = k[0]; admFilter(); })}>${k[1]}</button>`).join('')}</div>
      <input id="admq" type="search" placeholder="Find a player" autocomplete="off" value="${esc(adm.q)}">
      ${d.done.length ? d.done.map(admDoneRow).join('') : '<p>No finished games yet.</p>'}
      ${d.more ? `<button class="btn alt" ${son(admMore)}>Show older games</button>` : ''}
      <div class="row2"><button class="btn alt" ${son(() => admLoad(true))}>Refresh</button><button class="btn ghost" ${son(closeSheet)}>Close</button></div>`);
    adm.tok = sheetTok;
    const q = $('#admq'); if (q) q.oninput = () => { adm.q = q.value; admFilter(); };
    if (!kinds.some(k => k[0] === adm.kind)) adm.kind = 'all';
    admFilter();
    if (keep) $('#sheet .sheet-panel').scrollTop = top;
  }
  function admLoad(keep) {
    if (adm.busy) return; adm.busy = true;
    const tok = sheetTok;
    ACCT.adminGames(100).then(d => { adm.busy = false; if (tok !== sheetTok || !sheetOpen()) return; adm.d = d; admDraw(keep); if (keep) toast('Up to date.'); },
      e => { adm.busy = false; if (tok !== sheetTok || !sheetOpen()) return; if (keep) return toast(e.message); openSheet(`<h3>🛡️ All games</h3><p>${esc(e.message)}</p><button class="btn ghost" ${son(closeSheet)}>Close</button>`); });
  }
  function admMore() {
    const d = adm.d; if (adm.busy || !d || !d.done.length) return; adm.busy = true;
    const tok = sheetTok;
    ACCT.adminGames(100, d.done[d.done.length - 1].at).then(x => { adm.busy = false; if (tok !== sheetTok || !sheetOpen()) return;
      const have = new Set(d.done.map(r => r.gid)); d.done = d.done.concat(x.done.filter(r => !have.has(r.gid))); d.more = x.more; admDraw(true); },
      e => { adm.busy = false; toast(e.message); });
  }
  function showAdminGames() {
    adm.d = null; adm.q = ''; adm.kind = 'all'; adm.busy = false;
    openSheet(`<h3>🛡️ All games</h3><p>Loading…</p><button class="btn ghost" ${son(closeSheet)}>Close</button>`);
    admLoad(false);
  }
  // ---------- after a game: three quick questions ----------
  // Asked once per account: a new player after their first finished game, everyone else after their next one
  // (survey_start in the database decides, schema section 42).
  // Everything can be skipped. It waits for the result to sink in, and never covers another sheet.
  const LEARN = [['easy', 'Easy'], ['ok', 'Took a minute'], ['hard', 'Confusing']];
  const firstKey = () => 'pkm-first-' + ACCT.user.id;
  function firstGame(v) {
    if (!signedIn() || !['cpu', 'cloud', 'host', 'guest'].includes(app.mode) || app.firstTm || store.get(firstKey())) return;
    const who = ACCT.uid(), won = v.winner === v.me;
    const game = { kind: app.mode === 'cpu' ? 'the computer' : 'a player', mode: modeName(v.teams), won, turns: v.turnNo || 0, screen: window.innerWidth + 'x' + window.innerHeight, ua: navigator.userAgent.slice(0, 200) };
    let ok = false, asking = false, tries = 0;
    const stop = () => { clearInterval(app.firstTm); app.firstTm = null; };
    app.firstTm = setInterval(() => {
      if (ACCT.uid() !== who || ++tries > 400) return stop();
      // not in the middle of a new game, a coin flip or another pop-up
      if (asking || document.visibilityState === 'hidden' || sheetOpen() || app.coin || app.box || shotTyping() || shot.busy || (app.mode && !(app.view && app.view.phase === 'over'))) return;
      if (ok) { stop(); return showSurvey(game); }
      asking = true;
      ACCT.surveyStart().then(yes => { asking = false; store.set(firstKey(), 1); if (yes) { ok = true; game.first = yes === 'first'; } else stop(); }, stop); // not reachable: the next finished game tries again
    }, 1500);
  }
  function showSurvey(game) {
    let stars = 0, learn = '', done = false;
    const paint = () => {
      document.querySelectorAll('#sheet .svstar').forEach((b, i) => { b.classList.toggle('on', i < stars); b.setAttribute('aria-pressed', i + 1 === stars); });
      document.querySelectorAll('#sheet .svlearn button').forEach(b => { b.classList.toggle('on', b.dataset.k === learn); b.setAttribute('aria-pressed', b.dataset.k === learn); });
    };
    const skip = () => { if (done) return; done = true; ACCT.surveySend(0, '', '', game).catch(() => { }); };
    const send = e => submitForm(e.target.closest('button'), async () => {
      const note = $('#svnote').value.trim();
      if (!stars && !learn && !note) throw new Error('Answer any one of these, or tap Skip.');
      await ACCT.surveySend(stars, learn, note, game);
      done = true; closeSheet(); toast('Thank you! That helps a lot.');
    });
    openSheet(`<div class="survey"><h3>${game.first ? 'How was your first game?' : 'How are you liking Motley52?'}</h3><p>Three quick questions. Answer any you like, or skip.</p>
      <p class="step">Rate Motley52</p>
      <div class="svstars">${[1, 2, 3, 4, 5].map(n => `<button class="svstar" aria-label="${n} star${n > 1 ? 's' : ''}" ${son(() => { stars = n; paint(); })}>★</button>`).join('')}</div>
      <p class="step">How was it to learn?</p>
      <div class="svlearn">${LEARN.map(l => `<button data-k="${l[0]}" ${son(() => { learn = l[0]; paint(); })}>${l[1]}</button>`).join('')}</div>
      <p class="step">What would make it better?</p>
      <textarea id="svnote" maxlength="2000" rows="3" placeholder="Anything confusing, missing, or that you loved"></textarea>
      <div id="ferr" class="ferr"></div>
      <button class="btn" ${son(send)}>Send</button>
      <button class="btn ghost" ${son(() => { skip(); closeSheet(); })}>Skip</button></div>`, skip);
  }
  // ---------- admin: feedback ----------
  // Two tabs, for admins only (admin_feedback, schema section 42): what players answered after a game, with
  // totals, and the notes from "Send feedback", newest first. While the sheet
  // is open it looks for new notes every 20 seconds. The red count on the button is the notes no admin has opened yet;
  // it is kept in the database, so reading them on the phone clears it on the computer too.
  const fbk = { uid: null, d: null, unread: 0, at: 0, tok: -1, busy: false, tab: 'first' };
  function fbkDot() { fbkPeek(); return `<i class="frdot fbkdot" ${fbk.unread ? '' : 'hidden'}>${fbk.unread > 99 ? '99+' : fbk.unread}</i>`; }
  function fbkShow(n) { fbk.unread = n; document.querySelectorAll('.fbkdot').forEach(el => { el.hidden = !n; el.textContent = n > 99 ? '99+' : n; }); }
  // the count for the button: at most every 20 seconds, and only while the button is on the screen
  function fbkPeek() {
    const me = ACCT.uid(); if (fbk.uid !== me) { fbk.uid = me; fbk.unread = 0; fbk.at = 0; fbk.d = null; }
    if (!me || Date.now() - fbk.at < 19000) return; fbk.at = Date.now();
    ACCT.adminFeedback(1).then(d => { if (ACCT.uid() === me && !fbkOpen()) fbkShow(d.unread || 0); }, () => { });
  }
  function fbkOpen() { return sheetOpen() && fbk.tok === sheetTok; }
  setInterval(() => { if (document.visibilityState === 'hidden') return; if (fbkOpen()) fbkLoad(true); else if (document.querySelector('.fbkdot')) fbkPeek(); }, 20000);
  function fbkDevice(ua) {
    const has = r => r.test(ua);
    const os = has(/iPhone/) ? 'iPhone' : has(/iPad/) ? 'iPad' : has(/Android/) ? 'Android' : has(/Windows/) ? 'Windows' : has(/CrOS/) ? 'Chromebook' : has(/Mac OS X/) ? 'Mac' : has(/Linux/) ? 'Linux' : '';
    const br = has(/Edg/) ? 'Edge' : has(/Firefox|FxiOS/) ? 'Firefox' : has(/SamsungBrowser/) ? 'Samsung' : has(/Chrome|CriOS/) ? 'Chrome' : has(/Safari/) ? 'Safari' : '';
    return [os, br].filter(Boolean).join(' ');
  }
  function fbkRow(r) {
    const c = r.context && typeof r.context === 'object' ? r.context : {}, t = k => c[k] ? String(c[k]).slice(0, 120) : '';
    const who = r.username || r.name || 'No name';
    const bits = [r.username ? '' : 'not signed in', t('where'), fbkDevice(String(c.ua || '')), t('screen'), t('skin')].filter(Boolean);
    return `<div class="admrow fbkrow${r.read ? '' : ' new'}"><div class="admtop"><span><b>${esc(who)}</b>${r.read ? '' : ' <i class="fbknew">New</i>'}</span><small>${admWhen(r.at)}</small></div>
      <div class="fbkmsg">${esc(r.message)}</div><div class="admsub">${esc(bits.join(' · '))}</div></div>`;
  }
  const fbkStars = n => n ? `<span class="fbkst" aria-label="${n} out of 5">${'★'.repeat(n)}<u>${'★'.repeat(5 - n)}</u></span>` : '<span class="muted">no rating</span>';
  function fbkFirstRow(r) {
    const g = r.game && typeof r.game === 'object' ? r.game : {}, l = LEARN.find(x => x[0] === r.learn);
    const bits = [g.first ? 'first game' : '', l ? 'Learning: ' + l[1].toLowerCase() : '', g.kind ? `${g.won ? 'beat' : 'lost to'} ${String(g.kind).slice(0, 40)}` : '', g.mode ? String(g.mode).slice(0, 40) : '', +g.turns ? +g.turns + ' turns' : '', fbkDevice(String(g.ua || ''))].filter(Boolean);
    return `<div class="admrow fbkrow${r.read ? '' : ' new'}"><div class="admtop"><span><b>${esc(r.username)}</b> ${fbkStars(r.stars)}${r.read ? '' : ' <i class="fbknew">New</i>'}</span><small>${admWhen(r.at)}</small></div>
      ${r.note ? `<div class="fbkmsg">${esc(r.note)}</div>` : ''}<div class="admsub">${esc(bits.join(' · '))}</div></div>`;
  }
  function fbkBars(list) { // [label, count]
    const all = list.reduce((s, x) => s + x[1], 0);
    return `<div class="fbkbars">${list.map(x => `<span>${x[0]}</span><i><u style="width:${all ? Math.round(100 * x[1] / all) : 0}%"></u></i><b>${num(x[1])}</b>`).join('')}</div>`;
  }
  function fbkFirst(s) {
    if (!s || !s.asked) return '<p>Nobody has been asked yet. Each player sees three quick questions once, after a finished game.</p>';
    return `<div class="pstats"><div><b>${s.avg != null ? (+s.avg).toFixed(1) : '–'}</b><small>average stars</small></div><div><b>${num(s.answered)}</b><small>answered</small></div><div><b>${num(s.asked)}</b><small>asked</small></div></div>
      ${s.rated ? `<p class="step">Rating</p>${fbkBars([5, 4, 3, 2, 1].map(n => [n + ' ★', s.stars[n - 1]]))}` : ''}
      ${LEARN.some(l => s.learn[l[0]]) ? `<p class="step">How was it to learn?</p>${fbkBars(LEARN.map(l => [l[1], s.learn[l[0]]]))}` : ''}
      ${s.rows.length ? `<p class="step">Answers</p>${s.rows.map(fbkFirstRow).join('')}` : '<p>No answers yet.</p>'}`;
  }
  function fbkDraw(keep) {
    const d = fbk.d, s = d.first || {}, first = fbk.tab === 'first', top = keep ? $('#sheet .sheet-panel').scrollTop : 0;
    const tab = (id, label, fresh) => `<button class="${fbk.tab === id ? 'on' : ''}" ${son(() => { fbk.tab = id; fbkDraw(false); })}>${label}${fresh ? `<i class="frdot">${fresh}</i>` : ''}</button>`;
    openSheet(`<h3>💬 Feedback</h3><p>Only admins see this. New ones show up here by themselves.</p>
      <div class="admchips">${tab('first', `Ratings · ${num(s.answered || 0)}`, (s.rows || []).filter(r => !r.read).length)}${tab('notes', `Notes · ${num(d.total)}`, d.rows.filter(r => !r.read).length)}</div>
      ${first ? fbkFirst(s) : `${d.rows.length ? d.rows.map(fbkRow).join('') : '<p>No notes yet.</p>'}
      ${d.more ? `<button class="btn alt" ${son(fbkMore)}>Show older notes</button>` : ''}`}
      <button class="btn ghost" ${son(closeSheet)}>Close</button>`);
    fbk.tok = sheetTok;
    if (keep) $('#sheet .sheet-panel').scrollTop = top;
  }
  // opening the sheet counts as reading both tabs; the New marks stay until it is opened again
  function fbkSaw(d) {
    if (!d.unread) return fbkShow(0);
    const f = (d.first && d.first.rows) || [];
    ACCT.adminFeedbackRead(d.rows.length ? d.rows[0].id : 0, f.length ? f[0].at : null).then(() => { fbk.at = Date.now(); fbkShow(0); }, () => { });
  }
  function fbkLoad(again) {
    if (fbk.busy) return; fbk.busy = true;
    const tok = sheetTok;
    ACCT.adminFeedback(50).then(d => { fbk.busy = false; if (tok !== sheetTok || !sheetOpen()) return;
      if (!again) { fbk.d = d; fbk.tab = d.rows.some(r => !r.read) && !d.first.rows.some(r => !r.read) ? 'notes' : 'first'; fbkDraw(false); return fbkSaw(d); }
      const old = fbk.d, have = new Set(old.rows.map(r => r.id)), add = d.rows.filter(r => !have.has(r.id));
      if (!add.length && d.first.asked === old.first.asked && d.first.answered === old.first.answered) return;
      const fresh = new Set(old.first.rows.filter(r => !r.read).map(r => r.id));
      d.first.rows.forEach(r => { if (fresh.has(r.id)) r.read = false; });
      old.rows = add.concat(old.rows); old.total = d.total; old.first = d.first; fbkDraw(true); fbkSaw(d); },
      e => { fbk.busy = false; if (again || tok !== sheetTok || !sheetOpen()) return; openSheet(`<h3>💬 Feedback</h3><p>${esc(e.message)}</p><button class="btn ghost" ${son(closeSheet)}>Close</button>`); });
  }
  function fbkMore() {
    const d = fbk.d; if (fbk.busy || !d.rows.length) return; fbk.busy = true;
    const tok = sheetTok;
    ACCT.adminFeedback(50, d.rows[d.rows.length - 1].id).then(x => { fbk.busy = false; if (tok !== sheetTok || !sheetOpen()) return;
      d.rows = d.rows.concat(x.rows); d.more = x.more; fbkDraw(true); }, e => { fbk.busy = false; toast(e.message); });
  }
  function showAdminFeedback() {
    fbk.busy = false;
    openSheet(`<h3>💬 Feedback</h3><p>Loading…</p><button class="btn ghost" ${son(closeSheet)}>Close</button>`);
    fbkLoad(false);
  }
  // ---------- newcomers (admins): how far they get, from the step counts ----------
  const STEPS = [['visit', 'Arrived'], ['fight', 'Started a first battle'], ['help', 'Pushed Show me'], ['fight_done', 'Finished it'], ['signup', 'Made an account'], ['duel', 'Started a duel'], ['duel_done', 'Finished a duel']];
  const STEP_SRC = [['', 'Everyone'], ['page', 'Front page'], ['invite', 'Friend’s invite'], ['dare', 'Dare link']];
  async function showSteps(days, src) {
    days = days || 7; src = src || '';
    const chip = (label, isOn, fn) => `<button class="${isOn ? 'on' : ''}" aria-pressed="${isOn}" ${son(fn)}>${label}</button>`;
    openSheet(`<h3>📈 Newcomers</h3><p>Loading…</p><button class="btn ghost" ${son(closeSheet)}>Close</button>`);
    const tok = sheetTok;
    let d; try { d = await ACCT.adminSteps(days); } catch (e) { if (tok === sheetTok) { closeSheet(); toast(e.message); } return; }
    if (tok !== sheetTok) return;
    const sum = (k, phone) => d.rows.filter(r => r.step === k && (!src || r.src === src) && (phone == null || r.phone === phone)).reduce((n, r) => n + r.n, 0);
    const cell = (k, phone) => { const n = sum(k, phone), of = sum('visit', phone); return `<td><b>${num(n)}</b>${k !== 'visit' && of ? `<small>${Math.round(100 * n / of)}%</small>` : ''}</td>`; };
    openSheet(`<h3>📈 Newcomers</h3>
      <div class="stepchips">${[[1, 'Today'], [7, '7 days'], [30, '30 days'], [366, 'A year']].map(x => chip(x[1], x[0] === days, () => showSteps(x[0], src))).join('')}</div>
      <div class="stepchips">${STEP_SRC.map(x => chip(x[1], x[0] === src, () => showSteps(days, x[0]))).join('')}</div>
      <table class="steptab"><thead><tr><th></th><th>All</th><th>Phone</th><th>Computer</th></tr></thead>
      <tbody>${STEPS.map(([k, l]) => `<tr><th>${l}</th>${cell(k)}${cell(k, true)}${cell(k, false)}</tr>`).join('')}</tbody></table>
      ${src ? '' : `<p>Opened from the home screen: <b>${num(sum('home'))}</b></p>`}
      <p class="muted">Each device counts once per step, and percentages are of everyone who arrived. Someone who accepts an invite skips the first battle.${d.since ? ` Counting since ${esc(new Date(d.since + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }))}.` : ' Nothing has been counted yet.'}</p>
      <button class="btn ghost" ${son(closeSheet)}>Close</button>`);
  }
  // ---------- what's new ----------
  // Shown once to each signed-in account, the first time it lands on the home screen after an update.
  // Each piece of news is a notice of its own in the notice box, one at a time, in this order, until its Got it is pressed
  // (Ruston, Dec 22 and 23): the newest first, then the rule updates (poker hands) alone. For the next update: replace the list,
  // with new ids that start with the date.
  const NEWS = [
    { id: '2026-12-29-mint', ico: '📣', title: "What's new in Motley52", line: 'A video, and a card of your own', show: () => showNews() },
    { id: '2026-12-25-poker', ico: '📜', title: 'Rule Updates!', line: 'Poker hands are here. Tap to read', show: () => showPokerNews() }, // for whoever hasn't read it yet
  ];
  function newsDue() {
    if (!giftsOk()) return [];
    const n = NEWS.find(x => gifts.seen['news:' + x.id] == null && fresh(x.id.slice(0, 10)) && !joinedAfter(x.id)); // never to someone who joined after it went out
    return (n ? [n] : []).concat(keeperDue());
  }
  const newsRead = id => { giftSeen('news:' + id, 1); if (!app.mode) render(); };
  // the poker hands, and nothing else: what they do attached, and what they do from your hand
  function showPokerNews() {
    const mc = c => `<i class="mc${/[♥♦]/.test(c) ? ' r' : ''}">${c}</i>`, row = (cs, name, what) => `<div class="pkrow"><span class="pkc">${cs.split(' ').map(mc).join('')}</span><b>${name}</b><em>${what}</em></div>`;
    const dmg = k => '+' + E.pokerOf(k), draw = n => `draw ${n}`;
    openSheet(`<div class="detail news pknews"><h3>📜 Rule Updates!</h3><p>Poker hands now count, in two ways.</p>
      <h4 class="rhead">1. Attach them to hit harder</h4><p>When the cards attached to a Player make a poker hand, its attacks do extra damage.</p>
      ${row('8♣ 8♥', 'Pair', dmg('pair'))}${row('5♣ 6♦ 7♠', 'Run of 3', dmg('run'))}${row('9♣ 9♦ 9♠', 'Three of a kind', dmg('trips'))}${row('5♠ 6♠ 7♠', 'Suited run of 3', dmg('sflush'))}${row('J♣ J♦ J♥ J♠', 'Four of a kind', dmg('quads'))}
      <p class="muted">Only the best hand on that Player counts. A Player holding one shows 🃏 on its card.</p>
      <h4 class="rhead">2. Trade them in for new cards</h4><p>Once per turn, tap <b>Draw</b> to swap a poker hand you are holding for new cards.</p>
      ${row('8♣ 8♥', 'Pair', draw(1))}${row('5♣ 6♦ 7♠', 'Straight', draw(1))}${row('2♦ 8♦ K♦', 'Flush', draw(1))}${row('9♣ 9♦ 9♠', 'Three of a kind', draw(2))}${row('5♠ 6♠ 7♠', 'Straight flush', draw(2))}${row('J♣ J♦ J♥ J♠', 'Four of a kind', draw(3))}
      <button class="btn" ${son(() => { newsRead(NEWS[1].id); closeSheet(); })}>Got it</button></div>`); // tapped away, not acknowledged: it stays in the notice box
  }
  // Only these two, in this order (Ruston, Dec 29): the video, then the Mint. The Mint's part waits until minting is open to this player.
  function showNews() {
    const line = ([icon, txt]) => `<div class="nline"><span>${icon}</span><div>${txt}</div></div>`, done = () => newsRead(NEWS[0].id), mint = mintOk();
    openSheet(`<div class="detail news"><h3>What's new in Motley52</h3>${[
      ['🎬', '<b>Teach me to play is now a video!</b> The whole game in about three minutes. Popcorn optional.'],
      mint && ['⚒️', `<b>The Mint is open, and everyone's invited!</b> Dream up a character, any character, and our elves will forge it into a card with your name on it. From ${coinTxt(MT.COIN)}.`],
      mint && ['🎭', '<b>Mint your first card and the Motley Deck is yours:</b> every Motley card ever created, all in one gloriously unhinged deck.'],
    ].filter(Boolean).map(line).join('')}
      ${mint ? `<button class="btn" ${son(() => { done(); closeSheet(); showMint(); })}>⚒️ Take me to the Mint</button>` : ''}
      <button class="btn alt" ${son(() => { done(); closeSheet(); showTeach(); })}>🎬 Watch the video</button>
      <button class="link one" ${son(() => { done(); closeSheet(); })}>Got it</button></div>`);
  }
  // ---------- welcome (brand new accounts) ----------
  // A brand new account gets the walkthrough instead of the news, with a welcome card in front: none of the news is news
  // to someone who just joined. Shown once per account, wherever it first lands after signing up: the Games tab, another
  // tab, or straight into a game from an invite link (then it opens over the game, before their first move).
  const WELCOME_DAYS = 7; // an older account on a new device is not greeted again
  const WELCOME_SINCE = Date.parse('2026-12-05T20:00:00Z'); // when the welcome went live: accounts from before it are not greeted
  const tourKey = () => 'pkm-tour-' + ACCT.user.id;
  const joinedAt = () => Date.parse((ACCT.profile && ACCT.profile.created_at) || '') || 0;
  const isNewcomer = () => { const t = joinedAt(); return t >= WELCOME_SINCE && Date.now() - t < WELCOME_DAYS * 864e5; };
  const needsTour = () => signedIn() && isNewcomer() && !store.get(tourKey());
  // the account was made on or after the day a notice went out (its id starts with that date)
  const joinedAfter = id => { const t = joinedAt(), n = Date.parse(id.slice(0, 10)); return !!t && !!n && t >= n; };
  function showWelcomeTour() {
    store.set(tourKey(), 1);
    app.tourHello = true; showQuick(0);
  }
  // ---------- a gift of coins (Dec 15) ----------
  // Everyone from before new accounts started with 10 coins gets 10, once, with a pop-up the next time they open the game.
  // The database hands them over at that moment and only ever once, so the pop-up can't repeat on another device.
  const giftKey = () => 'pkm-gift-2026-12-' + ACCT.user.id;
  const giftDue = () => !!CR && signedIn() && !!ACCT.giftClaim && !app.giftOff && !store.get(giftKey());
  function claimGift() {
    if (app.giftBusy) return;
    const who = ACCT.uid();
    app.giftBusy = true;
    ACCT.giftClaim().then(n => {
      app.giftBusy = false;
      if (ACCT.uid() !== who) return;
      store.set(giftKey(), 1);
      if (n) showGift(n, 0); else maybeNews();
    }, () => { app.giftBusy = false; app.giftOff = true; maybeNews(); }); // not reachable: try again the next time the game opens
  }
  function showGift(n, tries) {
    // the coins are already theirs: if something opened in the meantime, wait for it to close
    if ((sheetOpen() || app.mode) && tries < 400) { setTimeout(() => showGift(n, tries + 1), 1500); return; }
    const w = shop.w; loadWallet(true).then(x => document.querySelectorAll('.gcoinn, .tavcoinn').forEach(el => { el.textContent = num(x.coins); }), () => { shop.w = w; });
    SFX.play('good');
    openSheet(`<div class="giftpop"><div class="gcoin" aria-hidden="true">🪙</div><h3>A gift of ${num(n)} coins!</h3>
      <p>For thee, with thanks for being part of our motley crew. They are already in your wallet.</p>
      <p class="muted">Dress up your crest, or buy a friend a draught in the Tavern.</p>
      <button class="btn" ${son(() => { closeSheet(); maybeNews(); })}>Huzzah!</button>
      <button class="btn ghost" ${son(() => { closeSheet(); showCrest(); })}>🛡️ Spend them on my crest</button></div>`, () => maybeNews());
  }
  // wait a moment so the sign-in sheet is out of the way; never cover another sheet.
  // The walkthrough keeps trying for a while (the player may be picking a username or a game); the coins get one try.
  function maybeNews(tries) {
    clearTimeout(app.newsTm);
    tries = tries | 0;
    app.newsTm = setTimeout(() => {
      app.newsTm = null;
      if (!signedIn() || !ACCT.ready || ACCT.recovery) return;
      if (needsTour()) {
        if (sheetOpen() || app.afterAuth || app.wantGame || app.box || app.coin || (app.mode && !app.view)) { if (tries < 60) maybeNews(tries + 1); return; }
        return showWelcomeTour();
      }
      if (app.mode || app.wantGame || app.afterAuth || sheetOpen()) return;
      if (window.MOTLEY_GIFT && MOTLEY_GIFT.isOpen()) return;
      if (giftDue()) claimGift();
    }, tries ? 1500 : 700);
  }
  // account state changed (signed in or out, username set): refresh the home screen, keeping anything typed
  ACCT.onChange = () => {
    if (ACCT.linkError && ACCT.ready && !app.linkShown) { app.linkShown = true; setTimeout(() => toast(ACCT.linkError), 400); }
    if (signedIn()) { app.name = ACCT.profile.username; store.set('pkm-name', app.name); PUSH.sync(); loadGifts(); } // loaded on any page, since the game settings come with the gifts
    else { app.rec = null; app.recFor = null; cloud.list = null; cloud.listAt = 0; }
    tour.at = {}; hl.at = 0; hl.list = null;
    if (app.mode === 'cloud' && !signedIn()) return leave();
    if (app.mode) return;
    if (app.wantGame && ACCT.ready && signedIn()) { const id = app.wantGame; app.wantGame = null; openGame(id); maybeNews(); return; }
    render();
    if (ACCT.recovery && ACCT.ready && ACCT.user && !app.pwAsked) { app.pwAsked = true; showNewPassword(); }
    else { if (app.inviteTok === sheetTok && sheetOpen()) showInvite(); resumePending(); }    maybeNews();
  };
  if (ACCT.linkError && !app.linkShown) { app.linkShown = true; setTimeout(() => toast(ACCT.linkError), 400); }

  // ---------- boot ----------
  const hostCode = (params().get('host') || '').toUpperCase();
  if (hostCode && app.name && store.get('pkm-host-' + hostCode)) startHost(hostCode, true);
  else if (params().get('local') === '1') { app.name = app.name || 'Player 1'; startLocal(); }
  else if (params().get('cpu') === '1') { app.name = app.name || 'Player 1'; startCpu(); }
  else {
    app.page = pageFromUrl(); // every page is linkable: ?tourney=1, ?tavern=1, ?ranks=1, ?you=1, ?cards=characters
    if (/^[0-9a-f-]{36}$/i.test(params().get('game') || '')) app.wantGame = params().get('game'); // a saved game: opened once the account has loaded
    render(); if (!app.page && params().get('join')) showInvite();
    if (ACCT.ready) ACCT.onChange(); // the account can finish loading before this file runs: don't miss a saved game in the address
  }
  if (!window.Peer && !ACCT.enabled) setStatus('Online play could not load. Check your connection and reload.');
  // ---------- no connection (Jan 2 2027) ----------
  // A bar across the top while the device says it is offline, with a game against the computer on offer: that one runs on the
  // device and needs no network. It goes away by itself when the connection is back, and the Games tab loads again.
  function offBar() {
    const off = navigator.onLine === false; let b = $('#offbar');
    document.body.classList.toggle('isoff', off);
    if (!off) { if (b) { b.remove(); if (!app.mode && signedIn()) { loadGames(true); render(); } } return; }
    if (!b) { b = document.createElement('div'); b.id = 'offbar'; b.setAttribute('role', 'status'); document.body.appendChild(b); b.addEventListener('click', e => { if (e.target.closest('button')) { closeSheet(); app.name = app.name || (ACCT.profile && ACCT.profile.username) || 'Player 1'; startCpu(); offBar(); } }); }
    const solo = app.mode === 'cpu' || app.mode === 'local';
    b.innerHTML = `<span>📡 <b>No connection.</b> ${solo ? 'This game needs none. Play on.' : app.mode ? 'Your move will wait until you are back.' : 'Games with friends wait until you are back.'}</span>${app.mode ? '' : '<button type="button">Play the computer</button>'}`;
    document.body.style.setProperty('--offh', b.offsetHeight + 'px');
  }
  window.addEventListener('offline', offBar); window.addEventListener('online', offBar); offBar(); app.offBar = offBar;
  window.__pokermon = app; app.act = act; app.cloud = cloud; app.refresh = () => (app.mode === "local" || app.mode === "cpu") ? refreshSolo() : render(); // for debugging
})();
