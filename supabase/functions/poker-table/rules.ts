// made by tools/sync-poker.js: the rules as of commit 1c865bd, baked into the function when it is deployed
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@1c865bd3e28cab21fc82ad77da4ce8ab7d5091d0/data.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@1c865bd3e28cab21fc82ad77da4ce8ab7d5091d0/engine.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@1c865bd3e28cab21fc82ad77da4ce8ab7d5091d0/ai.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@1c865bd3e28cab21fc82ad77da4ce8ab7d5091d0/poker/poker.js';
export const RULES_HASH = '439efe95ce14355fab530eff1793053fbb27abc741453adae3a20a968ab43639';
// deno-lint-ignore no-explicit-any
export const K = (globalThis as any).MOTLEY_POKER, E = (globalThis as any).POKERMON;
