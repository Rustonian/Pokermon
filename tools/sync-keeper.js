// Points the tavern-keeper function at this build's rules (data.js, engine.js, ai.js) and writes their fingerprint,
// so the Tavern Regulars play by exactly the rules on the site. rules.ts imports the three files from the GitHub
// commit that last changed them (through cdn.jsdelivr.net, which the deploy can reach; motley52.com it can't), and
// the deploy bakes them into the function. Whenever any of them changes: merge and push, then run
//   node tools/sync-keeper.js   and redeploy tavern-keeper. tests/run.js fails while rules.ts is out of date.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'supabase/functions/tavern-keeper/rules.ts');
const FILES = ['data.js', 'engine.js', 'ai.js'];
const REPO = 'Rustonian/pokermon';
function hash() { return crypto.createHash('sha256').update(FILES.map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n/*--*/\n')).digest('hex'); }
if (require.main === module) {
  if (execSync('git status --porcelain -- ' + FILES.join(' '), { cwd: ROOT }).toString().trim()) { console.error('Commit and push data.js, engine.js and ai.js first.'); process.exit(1); }
  const sha = execSync('git log -1 --format=%H -- ' + FILES.join(' '), { cwd: ROOT }).toString().trim();
  fs.writeFileSync(OUT, `// made by tools/sync-keeper.js: the rules as of commit ${sha.slice(0, 7)}, baked into the function when it is deployed,\n// and their fingerprint (the three files, joined, through SHA-256), which the keeper checks against the live site\n`
    + FILES.map(f => `import 'https://cdn.jsdelivr.net/gh/${REPO}@${sha}/${f}';\n`).join('') + `export const RULES_HASH = '${hash()}';\n`);
  console.log('tavern-keeper rules: commit', sha.slice(0, 7), hash().slice(0, 12));
}
module.exports = { hash, FILES, OUT };
