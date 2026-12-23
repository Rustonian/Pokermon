// made by tools/sync-poker.js: the rules as of commit 2f08239, baked into the function when it is deployed
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@2f08239d1c64960dab43e19f6001f9d1ce39c07a/data.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@2f08239d1c64960dab43e19f6001f9d1ce39c07a/engine.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@2f08239d1c64960dab43e19f6001f9d1ce39c07a/ai.js';
import 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@2f08239d1c64960dab43e19f6001f9d1ce39c07a/poker/poker.js';
export const RULES_HASH = '37532a47c9ff310971f643d3ace983fbd0ef20df50c5d960131dd6bbb64a36c6';
// deno-lint-ignore no-explicit-any
export const K = (globalThis as any).MOTLEY_POKER, E = (globalThis as any).POKERMON;
