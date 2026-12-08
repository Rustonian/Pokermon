// Points the tavern-keeper function at this build's rules (data.js, engine.js, ai.js on motley52.com) and writes
// their fingerprint, so the Tavern Regulars play by exactly the rules on the site. The function loads the three
// files from the site when it is deployed. Whenever any of them changes: merge, wait for the site to show the new
// build, then run   node tools/sync-keeper.js   and redeploy tavern-keeper. tests/run.js fails while out of date.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'supabase/functions/tavern-keeper/rules.ts');
const FILES = ['data.js', 'engine.js', 'ai.js'];
function hash() { return crypto.createHash('sha256').update(FILES.map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n/*--*/\n')).digest('hex'); }
function text(v) {
  return `// made by tools/sync-keeper.js: the rules of build ${v}, loaded from the site when the function is deployed,\n// and their fingerprint (the same files, joined, through SHA-256)\n`
    + FILES.map(f => `import 'https://motley52.com/${f}?v=${v}';\n`).join('') + `export const RULES_HASH = '${hash()}';\n`;
}
if (require.main === module) {
  const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')).v;
  fs.writeFileSync(OUT, text(v));
  console.log('tavern-keeper rules: build', v, hash().slice(0, 12));
}
module.exports = { hash, FILES, OUT };
