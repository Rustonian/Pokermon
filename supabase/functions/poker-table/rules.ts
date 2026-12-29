// made by tools/sync-poker.js: the rules as of commit db75911, baked into the function when it is deployed
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@db759119d9fd1b8f6c912cdc132a3de025862a2b/data.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@db759119d9fd1b8f6c912cdc132a3de025862a2b/engine.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@db759119d9fd1b8f6c912cdc132a3de025862a2b/ai.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@db759119d9fd1b8f6c912cdc132a3de025862a2b/poker/poker.js';
export const RULES_HASH = '2f9ea7bd7403181d354f6d20f2320c356b8a2d48cac0565230bb12b8d981e2f3';
// deno-lint-ignore no-explicit-any
export const K = (globalThis as any).MOTLEY_POKER, E = (globalThis as any).POKERMON;
