// made by tools/sync-poker.js: the rules as of commit 42d6760, baked into the function when it is deployed
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@42d6760e9dfe106fab8b48c4b1a137f938cb861f/data.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@42d6760e9dfe106fab8b48c4b1a137f938cb861f/engine.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@42d6760e9dfe106fab8b48c4b1a137f938cb861f/ai.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@42d6760e9dfe106fab8b48c4b1a137f938cb861f/poker/poker.js';
export const RULES_HASH = '67a7f333a9a778e6f73721d267580c292f3042cadb87c3f3f01b1a0c87df5004';
// deno-lint-ignore no-explicit-any
export const K = (globalThis as any).MOTLEY_POKER, E = (globalThis as any).POKERMON;
