// Copies the rules (data.js, engine.js, ai.js) into the tavern-keeper function and writes their fingerprint,
// so the Tavern Regulars play by exactly the rules on the site. Run it, then redeploy tavern-keeper, whenever
// any of the three files changes:   node tools/sync-keeper.js
// tests/run.js fails while the copies are out of date.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'supabase/functions/tavern-keeper/rules');
const FILES = ['data.js', 'engine.js', 'ai.js'];
function hash() { return crypto.createHash('sha256').update(FILES.map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n/*--*/\n')).digest('hex'); }
if (require.main === module) {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of FILES) fs.copyFileSync(path.join(ROOT, f), path.join(OUT, f));
  fs.writeFileSync(path.join(OUT, 'hash.ts'), `// made by tools/sync-keeper.js: the fingerprint of data.js, engine.js and ai.js as copied here\nexport const RULES_HASH = '${hash()}';\n`);
  console.log('tavern-keeper rules synced:', hash().slice(0, 12));
}
module.exports = { hash, FILES, OUT };
