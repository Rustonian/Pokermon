// The words and the look of the tournament emails. Nothing here sends anything: mail() takes one row of
// tourney_mail_due() (section 27 of schema.sql) and gives back { subject, html, text }.
// Email apps ignore most CSS, so this is tables, inline styles and a few pictures from motley52.com/icons/mail.
export type Due = { tourney: string; user_id: string; kind: string; ref: string; data: Record<string, unknown> };
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
// the date of tournament day n, like "Thursday, December 17"
const dayName = (day1: string, n: number) => new Date(Date.parse(day1 + 'T12:00:00Z') + (n - 1) * 864e5)
  .toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });

type Parts = { subject: string; pic: string; alt: string; head: string; foe?: string; lines: string[]; button: string; link: string; small?: string };

function parts(d: Due, site: string): Parts {
  const x = d.data, me = String(x.name || 'duelist'), foe = x.foe ? String(x.foe) : '';
  const game = x.game ? site + '?game=' + x.game : site + '?tourney=1', page = site + '?tourney=1';
  const h = Number(x.close) || 24, end = h === 24 ? 'midnight' : h === 12 ? 'noon' : (h % 12) + (h < 12 ? ' AM' : ' PM');
  const hours = `Play any time today, 8 AM to ${end} Central. At ${end} the bells toll: if the game is waiting on thee, thou losest. Otherwise the duelist with less time on the clock wins.`;
  if (d.kind === 'start' && foe) return {
    subject: `The bracket is drawn. Thy first foe: ${foe}`, pic: 'tree', alt: 'A Christmas tree', head: `Hark, ${me}! The Christmas Tournament begins`, foe,
    lines: [`${x.players} duelists have hung their stockings by the fire. Only one shall have the golden tree.`, 'Lose once and thou still hast a chance in the losers bracket. Lose twice and it is off to bed with no pudding.'],
    button: 'To battle!', link: game, small: hours };
  if (d.kind === 'start') return {
    subject: 'A gift for thee: a first-round bye', pic: 'gift', alt: 'A wrapped present', head: `Rest ye merry, ${me}`,
    lines: ['Thou hast a first-round bye. No duel today! Put thy feet up, have some cocoa, and watch the others squabble.',
      x.next ? `Thy first duel is ${dayName(String(x.day1), Number(x.next))}. We shall send word that morning.` : 'We shall send word the morning of thy first duel.'],
    button: 'Spy on the bracket', link: page };
  if (d.kind === 'match') {
    const final = x.bracket === 'F', last = x.bracket === 'L' || (final && (Number(x.round) === 2 || !x.first));
    return {
      subject: final ? `The final! Thou facest ${foe} today` : `Today's duel: thee against ${foe}`,
      pic: final ? 'star' : last ? 'candy' : 'sled', alt: final ? 'A star' : last ? 'A lollipop' : 'A sled',
      head: final ? `This is it, ${me}. The final` : `Up, ${me}! Thou hast a duel today`, foe,
      lines: [final && Number(x.round) === 2 ? 'One loss apiece, one game left. The winner takes the golden tree.'
        : final && last ? 'Thou must beat thy foe twice for the golden tree, so win today and there is one more game tomorrow.'
        : final ? 'Win today and the golden tree is thine. Lose, and one last game decides it tomorrow.'
        : last ? 'Thou art on thy last candy cane. One more loss and thou art out, so make it count.'
        : 'Thou art still unbeaten. Keep it up and stay off the naughty list.'],
      button: 'To battle!', link: game, small: hours };
  }
  if (d.kind === 'out') return {
    subject: 'Thou fought bravely', pic: 'stocking', alt: 'A Christmas stocking', head: `Alas, ${me}`,
    lines: [`${foe || 'Thy foe'} hath knocked thee out of the Christmas Tournament. Two losses, one lump of coal, no hard feelings.`,
      'The Christmas deck is dealt in every game through December 25, so revenge is only a challenge away.'],
    button: 'Seek revenge', link: site };
  const place = Number(x.place), metal = ['', 'gold', 'silver', 'bronze'][place] || 'bronze', coins = Number(x.coins) || 0;
  return {
    subject: place === 1 ? 'Thou art the Christmas Champion!' : `The ${metal} tree is thine`, pic: 'tree-' + metal, alt: `A ${metal} Christmas tree trophy`,
    head: place === 1 ? `All hail ${me}, Christmas Champion!` : `Well fought, ${me}`,
    lines: [place === 1 ? 'Thou hast bested them all. The golden tree now stands in thy Trophy Cabinet for all to envy.'
      : `${place === 2 ? 'Second' : 'Third'} place in the Christmas Tournament. Thy ${metal} tree now stands in thy Trophy Cabinet.`,
      coins ? `There are also ${coins} coins in thy purse. Spend them wisely, or on draughts.` : 'Merry Christmas, champion of the table.'],
    button: 'Admire thy trophy', link: site };
}

export function mail(d: Due, site = 'https://motley52.com/') {
  const p = parts(d, site), pic = site + 'icons/mail/';
  const serif = "font-family:Georgia,'Times New Roman',serif", sans = 'font-family:Arial,Helvetica,sans-serif';
  const stripe = `<tr><td height="18" bgcolor="#cf1b28" background="${pic}stripe.png" style="height:18px;line-height:18px;font-size:0;background:#cf1b28 url(${pic}stripe.png) repeat-x 0 0;background-size:36px 18px">&nbsp;</td></tr>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(p.subject)}</title></head>
<body style="margin:0;padding:0;background:#a5161f"><div style="display:none;max-height:0;overflow:hidden">${esc(p.lines[0])}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#a5161f"><tr><td align="center" style="padding:26px 12px">
<p style="${serif};font-size:26px;font-weight:bold;color:#f2c94c;margin:0 0 16px">Motley52</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#fffaf2" style="max-width:480px;background:#fffaf2;border-radius:14px;overflow:hidden">
${stripe}
<tr><td align="center" style="padding:26px 26px 28px;color:#2a1a14">
<img src="${pic}${p.pic}.png" width="96" height="96" alt="${esc(p.alt)}" style="display:block;border:0;margin:0 auto 12px">
<h1 style="${serif};font-size:25px;line-height:1.25;margin:0 0 14px;color:#8a121a">${esc(p.head)}</h1>
${p.foe ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 16px"><tr><td align="center" bgcolor="#14603a" style="background:#14603a;border-radius:10px;padding:10px 22px;color:#ffffff;${sans}"><span style="font-size:12px;color:#cfe8da">Thy foe today</span><br><b style="font-size:20px">${esc(p.foe)}</b></td></tr></table>` : ''}
${p.lines.map(l => `<p style="${serif};font-size:17px;line-height:1.5;margin:0 0 14px">${esc(l)}</p>`).join('\n')}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px auto 0"><tr><td bgcolor="#f2c94c" style="background:#f2c94c;border-radius:12px"><a href="${esc(p.link)}" style="display:inline-block;padding:14px 30px;${sans};font-size:17px;font-weight:bold;color:#1b1300;text-decoration:none">${esc(p.button)}</a></td></tr></table>
<p style="${sans};font-size:13px;line-height:1.5;color:#6b584e;margin:14px 0 0">On a phone? Open Motley52 from thy home screen.</p>
${p.small ? `<p style="${sans};font-size:13px;line-height:1.5;color:#6b584e;margin:12px 0 0">${esc(p.small)}</p>` : ''}
</td></tr>
${stripe}
</table>
<p style="${sans};font-size:12px;line-height:1.5;color:#f7d3d0;max-width:440px;margin:16px auto 0">Thou art getting this because thou joined the Christmas Tournament at motley52.com. To stop these emails, open Settings in the game and switch Emails off.</p>
</td></tr></table></body></html>`;
  const text = [p.head, p.foe ? `Thy foe today: ${p.foe}` : '', ...p.lines, `${p.button} ${p.link}`, 'On a phone? Open Motley52 from thy home screen.', p.small || '',
    'To stop these emails, open Settings in the game and switch Emails off.'].filter(Boolean).join('\n\n');
  return { subject: p.subject, html, text };
}
