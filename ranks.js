// Motley52: the character rankings. Loaded by the site (index.html) and by tests/run.js.
// Looks only: rankings never touch the rules, so they live here and not in engine.js (the Regulars' rules don't change).
(function (root) {
  // rows: [{ card, games, wins }] from the database (card_rankings): ranked games only. The 36 Players of the Classic deck are
  // ranked 1 to 36, each number once, by the share of those games their team won (Ruston, Dec 15; before, a blend with an on-paper
  // score). Christmas-only Players get no number. A Player with no ranked game yet counts as even, one win for every loss. Same share:
  // the better wins minus losses goes first, then `paper` (data.js: what we expected of the card before anyone played it), then the name.
  function cardRanks(deck, rows) {
    const got = {}, byId = {};
    for (const r of rows || []) if (r) got[r.card] = { games: r.games | 0, wins: r.wins | 0 };
    const list = deck.map(d => { const g = got[d.id] || { games: 0, wins: 0 }; return { id: d.id, games: g.games, wins: g.wins, win: g.games ? g.wins / g.games : 0.5, up: 2 * g.wins - g.games, paper: d.paper || 0, name: d.name }; })
      .sort((a, b) => b.win - a.win || b.up - a.up || b.paper - a.paper || (a.name < b.name ? -1 : 1));
    list.forEach((r, i) => { r.rank = i + 1; byId[r.id] = r; });
    return { byId, list };
  }
  const api = { cardRanks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MOTLEY_RANKS = api;
})(typeof window !== 'undefined' ? window : globalThis);
