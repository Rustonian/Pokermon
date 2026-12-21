// The same for the poker-table function (Motley Poker): it plays by data.js, engine.js, ai.js and poker/poker.js as of the commit
// that last changed them. Whenever one of them changes: commit and push, then run
//   node tools/sync-poker.js   then commit and redeploy poker-table. poker/tests.js says so while rules.ts is out of date.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'supabase/functions/poker-table/rules.ts');
const FILES = ['data.js', 'engine.js', 'ai.js', 'poker/poker.js'], REPO = 'Rustonian/pokermon';
function hash() { return crypto.createHash('sha256').update(FILES.map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n/*--*/\n')).digest('hex'); }
if (require.main === module) {
  if (execSync('git status --porcelain -- ' + FILES.join(' '), { cwd: ROOT }).toString().trim()) { console.error('Commit and push ' + FILES.join(', ') + ' first.'); process.exit(1); }
  const sha = execSync('git log -1 --format=%H -- ' + FILES.join(' '), { cwd: ROOT }).toString().trim();
  fs.writeFileSync(OUT, `// made by tools/sync-poker.js: the rules as of commit ${sha.slice(0, 7)}, baked into the function when it is deployed\n`
    + FILES.map(f => `import 'https://cdn.jsdelivr.net/gh/${REPO}@${sha}/${f}';\n`).join('')
    + `export const RULES_HASH = '${hash()}';\n// deno-lint-ignore no-explicit-any\nexport const K = (globalThis as any).MOTLEY_POKER, E = (globalThis as any).POKERMON;\n`);
  console.log('poker-table rules: commit', sha.slice(0, 7), hash().slice(0, 12));
}
module.exports = { hash, FILES, OUT };
