// deno run --import-map <map> test.ts (the map points the motley52.com rules in rules.ts at this repo's files): plays Regulars against
// the computer the way the keeper does (a JSON save after every move, the player's side making the computer's moves) and checks every game finishes. Not deployed with the function.
import { E, AI, patchOf, due, choose } from './play.ts';
let done = 0, turns = 0, stuck = 0;
const N = 300;
for (let i = 0; i < N; i++) {
  const teams = ['random', 'wild', 'pick3'][i % 3], bot = i % 2, skill = [0.05, 0.2, 0.35][i % 3];
  let saved = JSON.stringify(E.newGame(['Human', 'Regular'], Math.random, { teams, xmas: i % 5 === 0, space: i % 5 === 1, gift: false }));
  for (let step = 0; step < 6000; step++) {
    const st = E.migrate(JSON.parse(saved));
    if (st.phase === 'over') break;
    const p = due(st, bot) ? bot : 1 - bot;
    if (!due(st, p)) { stuck++; break; }
    E.syncClock(st, Date.now(), null);
    let err = E.apply(st, p, p === bot ? choose(st, p, skill) : AI.next(st, p));
    if (err) err = E.apply(st, p, { type: 'endTurn' });
    if (err) err = E.apply(st, p, { type: 'draw' });
    if (err) { stuck++; console.log('stuck', i, st.phase, err); break; }
    const pt = patchOf(st);
    saved = JSON.stringify(pt.state);
  }
  const st = JSON.parse(saved);
  if (st.phase === 'over') { done++; turns += st.turnNo; }
}
console.log(`${done} of ${N} games finished, average ${Math.round(turns / Math.max(1, done))} turns, ${stuck} stuck`);
if (done !== N) Deno.exit(1);
