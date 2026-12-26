// made by tools/sync-poker.js: the rules as of commit 1d38da2, baked into the function when it is deployed
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@1d38da22b7f39490969e82f4935a007256e83f1e/data.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@1d38da22b7f39490969e82f4935a007256e83f1e/engine.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@1d38da22b7f39490969e82f4935a007256e83f1e/ai.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@1d38da22b7f39490969e82f4935a007256e83f1e/poker/poker.js';
export const RULES_HASH = '3ce31bec147f7967eba99839445d50dd5f83475dc6447220eeeb6d58e7289f28';
// deno-lint-ignore no-explicit-any
export const K = (globalThis as any).MOTLEY_POKER, E = (globalThis as any).POKERMON;
