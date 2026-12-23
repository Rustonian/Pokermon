// The words of the hosted tournament notices (section 36 of schema.sql). Nothing here sends anything: mail() and push() take one
// row of tourney_notice_due() and give back an email ({ subject, html, text }) or a push payload for the service worker (sw.js).
export type Due = { tourney: string; user_id: string; kind: string; ref: string; email: boolean; push: boolean; data: Record<string, unknown> };
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const MODE: Record<string, string> = { random: 'Classic', pick: 'Pick 5', pick3: 'Pick 3', wild: 'Hearts are wild' };
const hourText = (h: number) => (h % 24 === 0 ? 'midnight' : h === 12 ? 'noon' : (h % 12) + (h < 12 ? ' AM' : ' PM'));
const dayName = (ymd: string) => new Date(Date.parse(ymd + 'T12:00:00Z')).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const place = (n: number) => ['', 'first', 'second', 'third', 'fourth'][n] || 'a paid';

type Parts = { subject: string; head: string; lines: string[]; button: string; link: string; title: string; body: string };

function parts(d: Due, site: string): Parts {
  const x = d.data, me = String(x.name || 'duelist'), title = String(x.title || 'the tournament'), foe = x.foe ? String(x.foe) : 'thy foe';
  const page = site + '?tourney=' + encodeURIComponent(String(x.slug || '')), game = x.game ? site + '?game=' + x.game : page;
  const end = hourText(Number(x.close) || 22), fee = Number(x.fee) || 0, how = `${MODE[String(x.teams)] || 'Classic'}, ${x.deck === 'space' ? 'the Space Bar deck, ' : ''}${x.format === 'single' ? 'single' : 'double'} elimination`;
  switch (d.kind) {
    case 'invite': return {
      subject: `${x.host} invites thee to ${title}`, head: `A summons, ${me}`,
      lines: [`${x.host} is hosting ${title} and thou art on the list. ${how}, ${fee} coin${fee === 1 ? '' : 's'} to enter, one match a day.`,
        x.start ? `It starts ${dayName(String(x.start))}. Join by midnight the night before. The pot goes to the best of the field.` : 'The pot goes to the best of the field.'],
      button: 'See the tournament', link: page, title: `${x.host} invites thee to a tournament ⚔️`, body: `${title}: ${fee} coin${fee === 1 ? '' : 's'} to enter. What say ye?` };
    case 'eve': return {
      subject: `${title} begins on the morrow`, head: `Sharpen thy blade, ${me}`,
      lines: [`${title} begins tomorrow with ${x.players} duelists. The bracket is drawn at midnight.`, `One match a day, 8 AM to ${end} Central. We shall send word when thine is ready.`],
      button: 'See the tournament', link: page, title: `${title} begins on the morrow`, body: 'The bracket is drawn at midnight.' };
    case 'match': return {
      subject: `Today's duel in ${title}: thee against ${foe}`, head: `Up, ${me}! Thou hast a duel today`,
      lines: [`${title}: thy match against ${foe} is ready.`, `Play any time until ${end} Central. At ${end}, if the game is waiting on thee, thou losest. Otherwise the duelist with less time on the clock wins.`],
      button: 'To battle!', link: game, title: `Thy match is ready ⚔️`, body: `${title}: thee against ${foe}, until ${end} Central.` };
    case 'remind': return {
      subject: `Two hours left for thy match against ${foe}`, head: `The bells toll soon, ${me}`,
      lines: [`Thy match in ${title} against ${foe} has not begun, and it is decided at ${end} Central.`, 'Make a move before then, or the clock decides for thee.'],
      button: 'Play now', link: game, title: 'Two hours left ⏳', body: `Thy match against ${foe} is decided at ${end}.` };
    case 'host': return {
      subject: `${title} has begun`, head: `Thy tournament is under way, ${me}`,
      lines: [`${x.players} duelists, a bracket of ${x.size}, and ${x.pot} coins in the pot.`, 'Sit back and watch them squabble, or play thine own matches.'],
      button: 'See the bracket', link: page, title: `${title} has begun 🏰`, body: `${x.players} duelists, ${x.pot} coins in the pot.` };
    case 'paid': return {
      subject: `Thou hast won ${x.coins} coins in ${title}`, head: Number(x.place) === 1 ? `All hail ${me}, champion!` : `Well fought, ${me}`,
      lines: [Number(x.place) === 1 ? `Thou hast won ${title}.` : `Thou finished ${place(Number(x.place))} in ${title}.`, `${x.coins} coins are in thy purse. Spend them wisely, or on draughts.`],
      button: 'See the final bracket', link: page, title: `Thou hast won ${x.coins} coins 🪙`, body: Number(x.place) === 1 ? `Champion of ${title}!` : `${place(Number(x.place))[0].toUpperCase() + place(Number(x.place)).slice(1)} place in ${title}.` };
    default: return {
      subject: `${title} was called off`, head: `Alas, ${me}`,
      lines: [`${title} will not be played${Number(x.players) < 4 ? ': fewer than 4 joined' : ''}.`, `Thy ${fee} coin${fee === 1 ? '' : 's'} are back in thy purse.`],
      button: 'Find another tournament', link: site + '?ranks=tourneys', title: `${title} was called off`, body: 'Thine entry is refunded.' };
  }
}

export function push(d: Due, site = 'https://motley52.com/') {
  const p = parts(d, site);
  return { k: 'tourney', t: p.title, b: p.body, s: String(d.data.slug || ''), g: d.data.game || null };
}

export function mail(d: Due, site = 'https://motley52.com/') {
  const p = parts(d, site);
  const serif = "font-family:Georgia,'Times New Roman',serif", sans = 'font-family:Arial,Helvetica,sans-serif';
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(p.subject)}</title></head>
<body style="margin:0;padding:0;background:#1f1a14"><div style="display:none;max-height:0;overflow:hidden">${esc(p.lines[0])}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#1f1a14"><tr><td align="center" style="padding:26px 12px">
<p style="${serif};font-size:26px;font-weight:bold;color:#f2c94c;margin:0 0 16px">Motley52</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#fbf3e2" style="max-width:480px;background:#fbf3e2;border-radius:14px;overflow:hidden;border:2px solid #b8913a">
<tr><td align="center" style="padding:26px 26px 28px;color:#2a1a14">
<p style="font-size:44px;line-height:1;margin:0 0 10px">⚔️</p>
<h1 style="${serif};font-size:25px;line-height:1.25;margin:0 0 14px;color:#6b3e12">${esc(p.head)}</h1>
${p.lines.map(l => `<p style="${serif};font-size:17px;line-height:1.5;margin:0 0 14px">${esc(l)}</p>`).join('\n')}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px auto 0"><tr><td bgcolor="#f2c94c" style="background:#f2c94c;border-radius:12px"><a href="${esc(p.link)}" style="display:inline-block;padding:14px 30px;${sans};font-size:17px;font-weight:bold;color:#1b1300;text-decoration:none">${esc(p.button)}</a></td></tr></table>
<p style="${sans};font-size:13px;line-height:1.5;color:#6b584e;margin:14px 0 0">On a phone? Open Motley52 from thy home screen.</p>
</td></tr></table>
<p style="${sans};font-size:12px;line-height:1.5;color:#cdbf9f;max-width:440px;margin:16px auto 0">Thou art getting this because of a tournament at motley52.com. To stop these emails, open Settings in the game and switch Emails off.</p>
</td></tr></table></body></html>`;
  const text = [p.head, ...p.lines, `${p.button} ${p.link}`, 'On a phone? Open Motley52 from thy home screen.', 'To stop these emails, open Settings in the game and switch Emails off.'].join('\n\n');
  return { subject: p.subject, html, text };
}
