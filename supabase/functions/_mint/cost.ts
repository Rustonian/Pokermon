// What the AIs charge, counted from what they say they used. metered(fetch) is a fetch that keeps the bill: pass its go to everything that asks an AI.
// Dollars for a million tokens, looked up Dec 28, 2026: platform.claude.com and developers.openai.com. A model that isn't here counts at the dearest price.
const CLAUDE: Record<string, [number, number]> = { 'claude-sonnet-5-6': [2, 10], 'claude-haiku-5-5': [.1, .5] }, IMAGE = { text: 5, image: 8, out: 30 };
export const LOST = { picture: .06, words: .02 }; // no answer came, or one without numbers: it may have cost this
const num = (t: string, k: string) => Number((t.match(new RegExp(`"${k}"\\s*:\\s*(\\d+)`)) || [])[1] || 0);
export function priceOf(model: string, body: string): number {
  const at = body.lastIndexOf('"usage"'); if (at < 0) return /image/.test(model) ? LOST.picture : LOST.words;
  const u = body.slice(at, at + 1500);
  if (!/image/.test(model)) { const [i, o] = CLAUDE[model] || CLAUDE['claude-sonnet-5-6']; return (num(u, 'input_tokens') * i + num(u, 'output_tokens') * o) / 1e6; }
  const d = (u.match(/"input_tokens_details"\s*:\s*\{([^}]*)\}/) || [])[1] || '', img = num(d, 'image_tokens'), txt = Math.max(0, num(u, 'input_tokens') - img);
  return (txt * IMAGE.text + img * IMAGE.image + num(u, 'output_tokens') * IMAGE.out) / 1e6;
}
export function metered(base: typeof fetch = fetch) {
  let usd = 0;
  const go = (async (url: string, o: RequestInit) => {
    const model = String(o.body instanceof FormData ? o.body.get('model') : (String(o.body).match(/"model":"([^"]+)"/) || [])[1]);
    try {
      const res = await base(url, o), body = await res.text();
      if (res.ok) usd += priceOf(model, body); // an error costs nothing
      return new Response(body, { status: res.status, headers: { 'content-type': 'application/json' } });
    } catch (e) { usd += /image/.test(model) ? LOST.picture : LOST.words; throw e; }
  }) as unknown as typeof fetch;
  return { go, usd: () => Math.round(usd * 1e5) / 1e5 };
}
