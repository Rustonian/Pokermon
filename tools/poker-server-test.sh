#!/bin/sh
# Tests the poker-table function with this repo's own rules files. Needs deno. sh tools/poker-server-test.sh [hands]
cd "$(dirname "$0")/.." && M=$(mktemp -d)/map.json
node -e "const s=require('fs').readFileSync('supabase/functions/poker-table/rules.ts','utf8'),i={};for(const m of s.matchAll(/import '(https:[^']*pokermon@[0-9a-f]+\/([^']+))'/g))i[m[1]]='file://'+process.cwd()+'/'+m[2];require('fs').writeFileSync('$M',JSON.stringify({imports:i}))"
echo "$M" > /tmp/poker-map-path
${DENO:-deno} run --allow-all --no-check --import-map "$M" supabase/functions/poker-table/test.ts "$@"
