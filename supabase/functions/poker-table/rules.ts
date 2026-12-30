// made by tools/sync-poker.js: the rules as of commit c428573, baked into the function when it is deployed
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@c428573a3623e0d8005863fde129e0760ae1d3d0/data.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@c428573a3623e0d8005863fde129e0760ae1d3d0/engine.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@c428573a3623e0d8005863fde129e0760ae1d3d0/ai.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@c428573a3623e0d8005863fde129e0760ae1d3d0/poker/poker.js';
export const RULES_HASH = '021fddd52c3af7b638a1ceb2aaff42d767571b1eabdc74c516f01a3dfa375036';
// deno-lint-ignore no-explicit-any
export const K = (globalThis as any).MOTLEY_POKER, E = (globalThis as any).POKERMON;
