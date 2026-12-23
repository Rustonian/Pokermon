// The words and the look of the tournament emails. Nothing here sends anything: mail() takes one row of
// tourney_mail_due() (section 27 of schema.sql) and gives back { subject, html, text }.
// Email apps ignore most CSS, so this is tables, inline styles and a few pictures from motley52.com/icons/mail.
export type Due = { tourney: string; user_id: string; kind: string; ref: string; data: Record<string, unknown> };
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
// the date of tournament day n, like "Thursday, December 17"
const dayName = (day1: string, n: number) => new Date(Date.parse(day1 + 'T12:00:00Z') + (n - 1) * 864e5)
  .toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });

type Parts = { subject: string; pic: string; alt: string; head: string; foe?: string; lines: string[]; button: string; link: string; small?: string };

// The Summer Tournament's emails (Dec 23): the same moments as the Christmas ones, and one more, 'open', when it opens in June.
function summerParts(d: Due, site: string): Parts {
  const x = d.data, me = String(x.name || 'duelist'), foe = x.foe ? String(x.foe) : '';
  const game = x.game ? site + '?game=' + x.game : site + '?tourney=1', page = site + '?tourney=1';
  const h = Number(x.close) || 24, end = h === 24 ? 'midnight' : h === 12 ? 'noon' : (h % 12) + (h < 12 ? ' AM' : ' PM');
  const hours = `Play any time today, 8 AM to ${end} Central. At ${end} the bells toll: if the game is waiting on thee, thou losest. Otherwise the duelist with less time on the clock wins.`;
  if (d.kind === 'open') return {
    subject: 'The Summer Tournament is open', pic: 'sun', alt: 'A smiling sun', head: `Summer is here, ${me}`,
    lines: [`The Summer Tournament begins ${dayName(String(x.day1), 1)}. One match a day with the Sci-fi deck in its summer clothes, and thou needst not own the deck to play.`,
      `There is room for ${x.spots || 128}, and the list comes down at midnight the night before. A gold, silver or bronze sun awaits the top three.`],
    button: 'Sign me up', link: page };
  if (d.kind === 'start' && foe) return {
    subject: `The bracket is drawn. Thy first foe: ${foe}`, pic: 'sun', alt: 'A smiling sun', head: `Hark, ${me}! The Summer Tournament begins`, foe,
    lines: [`${x.players} duelists have laid out their towels. Only one shall have the golden sun.`, 'Lose once and thou still hast a chance in the losers bracket. Lose twice and it is back to the shade with thee.'],
    button: 'To battle!', link: game, small: hours };
  if (d.kind === 'start') return {
    subject: 'A day in the shade: a first-round bye', pic: 'palm', alt: 'A swimming hole with a tire swing', head: `Put thy feet up, ${me}`,
    lines: ['Thou hast a first-round bye. No duel today! Have something cold and watch the others get sunburned.',
      x.next ? `Thy first duel is ${dayName(String(x.day1), Number(x.next))}. We shall send word that morning.` : 'We shall send word the morning of thy first duel.'],
    button: 'Spy on the bracket', link: page };
  if (d.kind === 'match') {
    const final = x.bracket === 'F', last = x.bracket === 'L' || (final && (Number(x.round) === 2 || !x.first));
    return {
      subject: final ? `The final! Thou facest ${foe} today` : `Today's duel: thee against ${foe}`,
      pic: final ? 'shades' : last ? 'ring' : 'surf', alt: final ? 'A sunburned villain in sunglasses' : last ? 'A robot lifeguard' : 'A surfer',
      head: final ? `This is it, ${me}. The final` : `Up, ${me}! Thou hast a duel today`, foe,
      lines: [final && Number(x.round) === 2 ? 'One loss apiece, one game left. The winner takes the golden sun.'
        : final && last ? 'Thou must beat thy foe twice for the golden sun, so win today and there is one more game tomorrow.'
        : final ? 'Win today and the golden sun is thine. Lose, and one last game decides it tomorrow.'
        : last ? 'Thou art in the deep end now. One more loss and thou art out, so make it count.'
        : 'Thou art still unbeaten. Keep it up, and mind the sunscreen.'],
      button: 'To battle!', link: game, small: hours };
  }
  if (d.kind === 'out') return {
    subject: 'Thou fought bravely', pic: 'truck', alt: 'An ice cream truck', head: `Alas, ${me}`,
    lines: [`${foe || 'Thy foe'} hath knocked thee out of the Summer Tournament. Two losses, one ice cream, no hard feelings.`, 'Revenge is only a challenge away.'],
    button: 'Seek revenge', link: site };
  const place = Number(x.place), metal = ['', 'gold', 'silver', 'bronze'][place] || 'bronze', coins = Number(x.coins) || 0;
  return {
    subject: place === 1 ? 'Thou art the Summer Champion!' : `The ${metal} sun is thine`, pic: 'sun-' + metal, alt: `A ${metal} sun trophy`,
    head: place === 1 ? `All hail ${me}, Summer Champion!` : `Well fought, ${me}`,
    lines: [place === 1 ? 'Thou hast bested them all. The golden sun now stands in thy Trophy Cabinet for all to envy.'
      : `${place === 2 ? 'Second' : 'Third'} place in the Summer Tournament. Thy ${metal} sun now stands in thy Trophy Cabinet.`,
      coins ? `There are also ${coins} coins in thy purse. Spend them wisely, or on draughts.` : 'Go and enjoy the sunshine, champion of the table.'],
    button: 'Admire thy trophy', link: site };
}
// the colors: page, stripe and its picture, headline, the foe's box, the line at the bottom
const LOOKS = {
  xmas: { page: '#a5161f', band: '#cf1b28', stripe: 'stripe', logo: '#f2c94c', head: '#8a121a', foe: '#14603a', foeSoft: '#cfe8da', foot: '#f7d3d0' },
  sun: { page: '#0e6f86', band: '#ff8a3d', stripe: 'awning', logo: '#ffd76a', head: '#b3420a', foe: '#0e6f86', foeSoft: '#cdeef5', foot: '#d3eef4' },
};

function parts(d: Due, site: string): Parts {
  if (d.data.look === 'sun') return summerParts(d, site);
  const x = d.data, me = String(x.name || 'duelist'), foe = x.foe ? String(x.foe) : '';
  const game = x.game ? site + '?game=' + x.game : site + '?tourney=1', page = site + '?tourney=1';
  const h = Number(x.close) || 24, end = h === 24 ? 'midnight' : h === 12 ? 'noon' : (h % 12) + (h < 12 ? ' AM' : ' PM');
  const hours = `Play any time today, 8 AM to ${end} Central. At ${end} the bells toll: if the game is waiting on thee, thou losest. Otherwise the duelist with less time on the clock wins.`;
  if (d.kind === 'open') return {
    subject: 'The Christmas Tournament is open', pic: 'tree', alt: 'A Christmas tree', head: `Christmas is coming, ${me}`,
    lines: [`The Christmas Tournament begins ${dayName(String(x.day1), 1)}. One match a day, with the deck in its Christmas clothes.`,
      `There is room for ${x.spots || 128}, and the list comes down at midnight the night before. A gold, silver or bronze Christmas tree awaits the top three.`],
    button: 'Sign me up', link: page };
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
  const sun = d.data.look === 'sun', L = LOOKS[sun ? 'sun' : 'xmas'], title = String(d.data.title || 'Christmas Tournament');
  const p = parts(d, site), pic = site + 'icons/mail/';
  const serif = "font-family:Georgia,'Times New Roman',serif", sans = 'font-family:Arial,Helvetica,sans-serif';
  const stripe = `<tr><td height="18" bgcolor="${L.band}" background="${pic}${L.stripe}.png" style="height:18px;line-height:18px;font-size:0;background:${L.band} url(${pic}${L.stripe}.png) repeat-x 0 0;background-size:36px 18px">&nbsp;</td></tr>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(p.subject)}</title></head>
<body style="margin:0;padding:0;background:${L.page}"><div style="display:none;max-height:0;overflow:hidden">${esc(p.lines[0])}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${L.page}"><tr><td align="center" style="padding:26px 12px">
<p style="${serif};font-size:26px;font-weight:bold;color:${L.logo};margin:0 0 16px">Motley52</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#fffaf2" style="max-width:480px;background:#fffaf2;border-radius:14px;overflow:hidden">
${stripe}
<tr><td align="center" style="padding:26px 26px 28px;color:#2a1a14">
<img src="${pic}${p.pic}.png" width="96" height="96" alt="${esc(p.alt)}" style="display:block;border:0;margin:0 auto 12px">
<h1 style="${serif};font-size:25px;line-height:1.25;margin:0 0 14px;color:${L.head}">${esc(p.head)}</h1>
${p.foe ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 16px"><tr><td align="center" bgcolor="${L.foe}" style="background:${L.foe};border-radius:10px;padding:10px 22px;color:#ffffff;${sans}"><span style="font-size:12px;color:${L.foeSoft}">Thy foe today</span><br><b style="font-size:20px">${esc(p.foe)}</b></td></tr></table>` : ''}
${p.lines.map(l => `<p style="${serif};font-size:17px;line-height:1.5;margin:0 0 14px">${esc(l)}</p>`).join('\n')}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px auto 0"><tr><td bgcolor="#f2c94c" style="background:#f2c94c;border-radius:12px"><a href="${esc(p.link)}" style="display:inline-block;padding:14px 30px;${sans};font-size:17px;font-weight:bold;color:#1b1300;text-decoration:none">${esc(p.button)}</a></td></tr></table>
<p style="${sans};font-size:13px;line-height:1.5;color:#6b584e;margin:14px 0 0">On a phone? Open Motley52 from thy home screen.</p>
${p.small ? `<p style="${sans};font-size:13px;line-height:1.5;color:#6b584e;margin:12px 0 0">${esc(p.small)}</p>` : ''}
</td></tr>
${stripe}
</table>
<p style="${sans};font-size:12px;line-height:1.5;color:${L.foot};max-width:440px;margin:16px auto 0">${d.kind === 'open' ? 'Thou art getting this because thou hast an account at motley52.com.' : `Thou art getting this because thou joined the ${esc(title)} at motley52.com.`} To stop these emails, open Settings in the game and switch Emails off.</p>
</td></tr></table></body></html>`;
  const text = [p.head, p.foe ? `Thy foe today: ${p.foe}` : '', ...p.lines, `${p.button} ${p.link}`, 'On a phone? Open Motley52 from thy home screen.', p.small || '',
    'To stop these emails, open Settings in the game and switch Emails off.'].filter(Boolean).join('\n\n');
  return { subject: p.subject, html, text };
}
