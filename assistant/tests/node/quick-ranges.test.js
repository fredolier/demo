// Periods, hour ranges, relative moments and month boundaries in the quick-add line (web/app/110-tasks-today.js).
'use strict';
const { app } = require('./load');

const appAt = (now, lang = 'en') => {
  const a = app({ now, lang });
  a.run("state.spaces = [{ id: 1, name: 'General', slug: 'general' }]");
  return a;
};
const brief = r => ({ title: r.title, start_date: r.start_date, due_date: r.due_date, start_time: r.start_time, end_time: r.end_time, estimate_hours: r.estimate_hours });

for (const lang of ['en', 'fr']) {
  const parse = appAt('2027-01-06T10:00:00', lang).get('parseQuick');
  const read = (line, wanted, skip) => {
    const r = parse(line, skip), seen = Object.fromEntries(Object.keys(wanted).map(k => [k, brief(r)[k]]));
    same(`quick ${lang}: ${line}`, seen, wanted);
    return r;
  };
  const period = (line, title, start, due) => {
    const r = read(line, { title, start_date: start, due_date: due, start_time: undefined, end_time: undefined, estimate_hours: undefined });
    check(`period chip (${lang}): ${line}`, r.chips.length === 1 && r.chips[0].kind === 'date' && r.chips[0].text.includes(String(+start.slice(8))) && r.chips[0].text.includes(String(+due.slice(8))) && !r.chips[0].text.includes(':'), JSON.stringify(r.chips));
  };

  // 1. several days
  period('réunion du 3 au 5 février', 'réunion', '2027-02-03', '2027-02-05');
  period('du 28 janvier au 2 février', '', '2027-01-28', '2027-02-02');
  period('3-5 février', '', '2027-02-03', '2027-02-05');
  period('from 3 to 5 March', '', '2027-03-03', '2027-03-05');
  period('from Jan 28 to Feb 2', '', '2027-01-28', '2027-02-02');
  period('March 3-5', '', '2027-03-03', '2027-03-05');
  period('du lundi au mercredi', '', '2027-01-11', '2027-01-13');
  period('from monday to wednesday', '', '2027-01-11', '2027-01-13');
  period('du 3 au 5 février 2028', '', '2028-02-03', '2028-02-05');
  period('du 28 décembre au 2 janvier', '', '2027-12-28', '2028-01-02');
  period('le 3-5 février', '', '2027-02-03', '2027-02-05');

  const bad1 = parse('réunion du 5 au 3 février');
  same(`backwards period (${lang})`, brief(bad1), { title: 'réunion du 5 au 3 février', start_date: undefined, due_date: undefined, start_time: undefined, end_time: undefined, estimate_hours: undefined });
  const bad2 = parse('réunion du 30 au 31 février');
  same(`missing day period (${lang})`, brief(bad2), { title: 'réunion du 30 au 31 février', start_date: undefined, due_date: undefined, start_time: undefined, end_time: undefined, estimate_hours: undefined });
  check(`no chip on bad period (${lang})`, bad1.chips.length === 0 && bad2.chips.length === 0, JSON.stringify([bad1.chips, bad2.chips]));

  const withTime = read('réunion du 3 au 5 février de 14h à 16h', { title: 'réunion', start_date: '2027-02-03', due_date: '2027-02-05', start_time: '14:00', end_time: '16:00', estimate_hours: undefined });
  check(`period with time chip (${lang})`, withTime.chips.length === 1 && withTime.chips[0].kind === 'date' && withTime.chips[0].text.includes('14:00–16:00'), JSON.stringify(withTime.chips));

  // 2. hours
  const hours = (line, title, a, b) => read(line, { title, due_date: '2027-01-06', start_date: undefined, start_time: a, end_time: b, estimate_hours: undefined });
  hours('de 14h à 16h', '', '14:00', '16:00');
  hours('de 14h30 à 16h', '', '14:30', '16:00');
  hours('14h-16h', '', '14:00', '16:00');
  hours('from 2pm to 4pm', '', '14:00', '16:00');
  hours('from 14:00 to 16:00', '', '14:00', '16:00');
  hours('entre 14h et 16h30', '', '14:00', '16:30');
  hours('between 2pm and 4pm', '', '14:00', '16:00');
  hours('rdv de 14h à 16h', 'rdv', '14:00', '16:00');
  const noon1 = read('déjeuner à midi', { title: 'déjeuner', due_date: '2027-01-06', start_time: '12:00', end_time: undefined });
  const noon2 = read('lunch at noon', { title: 'lunch', due_date: '2027-01-06', start_time: '12:00', end_time: undefined });
  read('midi', { title: '', due_date: '2027-01-06', start_time: '12:00', end_time: undefined });
  read('noon', { title: '', due_date: '2027-01-06', start_time: '12:00', end_time: undefined });
  check(`noon chips (${lang})`, noon1.chips[0]?.kind === 'date' && noon2.chips[0]?.kind === 'date', JSON.stringify([noon1.chips, noon2.chips]));

  // 3. relative moments
  const rel = (line, a) => read(line, { title: '', due_date: '2027-01-06', start_date: undefined, start_time: a, end_time: undefined, estimate_hours: undefined });
  rel('dans 2 heures', '12:00');
  rel('dans 2h', '12:00');
  rel('dans 30 minutes', '10:30');
  rel('in 2 hours', '12:00');
  rel('in 30 min', '10:30');

  // 4. month boundaries
  for (const line of ['fin du mois', 'end of the month', 'end of month']) {
    read(line, { title: '', due_date: '2027-01-31', start_date: undefined, start_time: undefined });
  }
  read('Réunion à la fin du mois', { title: 'Réunion', due_date: '2027-01-31' });
  read('Meeting by the end of the month', { title: 'Meeting', due_date: '2027-01-31' });
  for (const line of ['mois prochain', 'le mois prochain', 'next month']) {
    read(line, { title: '', due_date: '2027-02-01', start_date: undefined, start_time: undefined });
  }
  read('dans 2 mois', { title: '', due_date: '2027-03-06', start_date: undefined });
  read('in 2 months', { title: '', due_date: '2027-03-06', start_date: undefined });

  // 5. look-alikes stay in the title
  for (const line of ['Read chapters 3 to 5', 'Acheter 3 à 5 pommes', 'Appeler le 12-14 rue Haute']) {
    const r = read(line, { title: line, start_date: undefined, due_date: undefined, start_time: undefined, end_time: undefined, estimate_hours: undefined });
    check(`look-alike has no chip (${lang}): ${line}`, r.chips.length === 0, JSON.stringify(r.chips));
  }

  // 6. skip
  const skippedDate = parse('du 3 au 5 février', new Set(['date']));
  same(`skip date on period (${lang})`, brief(skippedDate), { title: 'du 3 au 5 février', start_date: undefined, due_date: undefined, start_time: undefined, end_time: undefined, estimate_hours: undefined });
  const skippedDateOnly = parse('du 3 au 5 février de 14h à 16h', new Set(['date']));
  same(`skip date keeps time (${lang})`, brief(skippedDateOnly), { title: 'du 3 au 5 février', start_date: undefined, due_date: undefined, start_time: '14:00', end_time: '16:00', estimate_hours: undefined });
  const skippedTime = parse('du 3 au 5 février de 14h à 16h', new Set(['time']));
  same(`skip time keeps days (${lang})`, brief(skippedTime), { title: 'de 14h à 16h', start_date: '2027-02-03', due_date: '2027-02-05', start_time: undefined, end_time: undefined, estimate_hours: undefined });
}

// a period already over goes to next year; one under way stays in this one
{
  const parse = appAt('2027-03-06T10:00:00').get('parseQuick');
  same('over period next year', brief(parse('du 3 au 5 février')), { title: '', start_date: '2028-02-03', due_date: '2028-02-05', start_time: undefined, end_time: undefined, estimate_hours: undefined });
  same('over cross-month next year', brief(parse('from Jan 28 to Feb 2')), { title: '', start_date: '2028-01-28', due_date: '2028-02-02', start_time: undefined, end_time: undefined, estimate_hours: undefined });
  same('over March period next year', brief(parse('March 3-5')), { title: '', start_date: '2028-03-03', due_date: '2028-03-05', start_time: undefined, end_time: undefined, estimate_hours: undefined });
}
{
  const parse = appAt('2027-02-04T10:00:00').get('parseQuick');
  same('under way period this year', brief(parse('du 3 au 5 février')), { title: '', start_date: '2027-02-03', due_date: '2027-02-05', start_time: undefined, end_time: undefined, estimate_hours: undefined });
}
{
  const parse = appAt('2027-01-01T10:00:00').get('parseQuick');
  same('year-crossing period under way', brief(parse('du 28 décembre au 2 janvier')), { title: '', start_date: '2026-12-28', due_date: '2027-01-02', start_time: undefined, end_time: undefined, estimate_hours: undefined });
}
{
  const parse = appAt('2027-01-06T23:47:00').get('parseQuick');
  same('relative after midnight', brief(parse('dans 2 heures')), { title: '', start_date: undefined, due_date: '2027-01-07', start_time: '01:47', end_time: undefined, estimate_hours: undefined });
  same('relative minutes after midnight', brief(parse('in 30 min')), { title: '', start_date: undefined, due_date: '2027-01-07', start_time: '00:17', end_time: undefined, estimate_hours: undefined });
}
{
  // months of 31 days clamp; a shorter month takes its last day
  const p1 = appAt('2027-01-31T10:00:00').get('parseQuick');
  same('two months on the 31st', brief(p1('dans 2 mois')), { title: '', start_date: undefined, due_date: '2027-03-31', start_time: undefined, end_time: undefined, estimate_hours: undefined });
  const p2 = appAt('2027-12-31T10:00:00').get('parseQuick');
  same('two months into leap February', brief(p2('in 2 months')), { title: '', start_date: undefined, due_date: '2028-02-29', start_time: undefined, end_time: undefined, estimate_hours: undefined });
  const p3 = appAt('2028-12-31T10:00:00').get('parseQuick');
  same('two months into February', brief(p3('in 2 months')), { title: '', start_date: undefined, due_date: '2029-02-28', start_time: undefined, end_time: undefined, estimate_hours: undefined });
}

// quickAdd sends start_date with due_date, and never a start_date after the due_date
function quickAddBody(a, line, defaults) {
  const posted = [];
  const input = { value: line };
  const chipsEl = { innerHTML: '' };
  const form = {
    className: '', innerHTML: '',
    classList: { s: new Set(), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); }, toggle(c, v) { v ? this.s.add(c) : this.s.delete(c); }, contains(c) { return this.s.has(c); } },
    querySelector: s => (s === '.qa-in' ? input : s === '.qa-chips' ? chipsEl : null),
  };
  a.window.document = {
    querySelector: () => ({ innerHTML: '', hidden: false, lastChild: { textContent: '' } }),
    createElement: () => form,
  };
  a.window.fetch = async (path, opts) => { posted.push({ path, body: JSON.parse(opts.body) }); return { ok: true, status: 200, text: async () => JSON.stringify({ card: { code: 'T-1' } }) }; };
  const qa = a.get('quickAdd')({ defaults: () => defaults, placeholder: 'x', label: 'x' });
  return qa.onsubmit({ preventDefault() {} }).then(() => posted[0]);
}

(async () => {
  const a = appAt('2027-01-06T10:00:00');
  const sent = await quickAddBody(a, 'réunion du 3 au 5 février', { space: 1 });
  same('quickAdd sends start_date', { title: sent.body.title, start_date: sent.body.start_date, due_date: sent.body.due_date }, { title: 'réunion', start_date: '2027-02-03', due_date: '2027-02-05' });
  const guarded = appAt('2027-01-06T10:00:00');
  guarded.run("parseQuick = () => ({ title: 'x', chips: [], tags: [], start_date: '2027-02-10' })");
  const fixed = await quickAddBody(guarded, 'x', { space: 1, due_date: '2027-02-05' });
  same('quickAdd drops a start_date after due_date', { start_date: fixed.body.start_date, due_date: fixed.body.due_date }, { start_date: undefined, due_date: '2027-02-05' });
})();
