// The quick-add line of the tasks (web/app/110-tasks-today.js, parseQuick), on Wednesday 6 January 2027 at 10:00.
'use strict';
const { app } = require('./load');
for (const lang of ['en', 'fr']) {
  const a = app({ now: '2027-01-06T10:00:00', lang });
  a.run("state.spaces = [{ id: 1, name: 'General', slug: 'general' }, { id: 3, name: 'Ventes', slug: 'sales' }]");
  const read = (line, wanted) => { const r = a.get('parseQuick')(line), seen = Object.fromEntries(Object.keys(wanted).map(k => [k, r[k]])); same(`quick (${lang}): ${line}`, seen, wanted); };
  read('appeler Alex demain 9h30 #ventes p2', { title: 'appeler Alex', due_date: '2027-01-07', start_time: '09:30', space: 3, priority: 2 });
  read('Report friday 2h', { title: 'Report', due_date: '2027-01-08', estimate_hours: 2, start_time: undefined });
  read('Standup 9:00-9:15', { title: 'Standup', start_time: '09:00', end_time: '09:15', due_date: '2027-01-06' });
  read('Payer la facture le 3 février #compta', { title: 'Payer la facture', due_date: '2027-02-03', tags: ['compta'] });
  read('Read chapter 12', { title: 'Read chapter 12', due_date: undefined, start_time: undefined });
}
// periods, hour ranges, relative moments, months (Wednesday 6 January 2027, 10:00)
for (const lang of ['en', 'fr']) {
  const a = app({ now: '2027-01-06T10:00:00', lang });
  a.run("state.spaces = [{ id: 1, name: 'General', slug: 'general' }]");
  const read = (line, wanted, skip) => { const r = a.get('parseQuick')(line, skip), seen = Object.fromEntries(Object.keys(wanted).map(k => [k, r[k]])); same(`quick (${lang}): ${line}`, seen, wanted); };
  const per = (line, s, d, title = 'Réunion') => read(`Réunion ${line}`, { title, start_date: s, due_date: d, estimate_hours: undefined });
  per('du 3 au 5 février', '2027-02-03', '2027-02-05');
  per('du 28 janvier au 2 février', '2027-01-28', '2027-02-02');
  per('3-5 février', '2027-02-03', '2027-02-05');
  per('from 3 to 5 March', '2027-03-03', '2027-03-05');
  per('from Jan 28 to Feb 2', '2027-01-28', '2027-02-02');
  per('March 3-5', '2027-03-03', '2027-03-05');
  per('du lundi au mercredi', '2027-01-11', '2027-01-13');
  per('from monday to wednesday', '2027-01-11', '2027-01-13');
  per('du 3 au 5 février 2028', '2028-02-03', '2028-02-05');
  per('du 3 au 5 janvier', '2028-01-03', '2028-01-05');
  per('du 4 au 8 janvier', '2027-01-04', '2027-01-08');
  per('du 28 décembre au 2 janvier', '2027-12-28', '2028-01-02');
  per('du 28 décembre au 2 janvier 2028', '2027-12-28', '2028-01-02');
  read('Réunion du 5 au 3 février', { start_date: undefined, due_date: '2027-02-03' });
  read('Réunion du 30 au 31 février', { start_date: undefined, due_date: undefined, title: 'Réunion du 30 au 31 février' });
  read('Réunion du 3 au 5 février 14h-16h', { title: 'Réunion', start_date: '2027-02-03', due_date: '2027-02-05', start_time: '14:00', end_time: '16:00' });
  read('Réunion du 3 au 5 février', { title: 'Réunion du 3 au 5 février', start_date: undefined, due_date: undefined }, new Set(['date']));
  const chips = a.get('parseQuick')('Réunion du 3 au 5 février').chips; same('one chip', chips.length, 1); same('chip kind', chips[0].kind, 'date');
  for (const [line, s, e] of [['rdv de 14h à 16h', '14:00', '16:00'], ['rdv de 14h30 à 16h', '14:30', '16:00'], ['rdv 14h-16h', '14:00', '16:00'], ['rdv from 2pm to 4pm', '14:00', '16:00'], ['rdv from 14:00 to 16:00', '14:00', '16:00'], ['rdv entre 14h et 16h30', '14:00', '16:30'], ['rdv between 2pm and 4pm', '14:00', '16:00']])
    read(line, { title: 'rdv', start_time: s, end_time: e, estimate_hours: undefined, due_date: '2027-01-06' });
  for (const l of ['rdv midi', 'rdv à midi', 'rdv noon', 'rdv at noon']) read(l, { title: 'rdv', start_time: '12:00' });
  for (const [l, t] of [['dans 2 heures', '12:00'], ['dans 2h', '12:00'], ['dans 30 minutes', '10:30'], ['in 2 hours', '12:00'], ['in 30 min', '10:30']]) read(`appeler ${l}`, { title: 'appeler', due_date: '2027-01-06', start_time: t, estimate_hours: undefined });
  const late = app({ now: '2027-01-06T23:40:30', lang });
  same('after midnight', (r => [r.due_date, r.start_time])(late.get('parseQuick')('x in 30 min')), ['2027-01-07', '00:10']);
  read('Payer fin du mois', { title: 'Payer', due_date: '2027-01-31' });
  read('Pay by the end of the month', { title: 'Pay', due_date: '2027-01-31' });
  read('Pay end of month', { title: 'Pay', due_date: '2027-01-31' });
  read('Payer à la fin du mois', { title: 'Payer', due_date: '2027-01-31' });
  read('Payer le mois prochain', { title: 'Payer', due_date: '2027-02-01' });
  read('Pay next month', { title: 'Pay', due_date: '2027-02-01' });
  read('Pay in 2 months', { title: 'Pay', due_date: '2027-03-06' });
  read('Payer dans 2 mois', { title: 'Payer', due_date: '2027-03-06' });
  for (const l of ['Read chapters 3 to 5', 'Acheter 3 à 5 pommes', 'Appeler le 12-14 rue Haute']) read(l, { title: l, due_date: undefined, start_time: undefined, end_time: undefined, start_date: undefined });
}
const m31 = app({ now: '2027-12-31T10:00:00', lang: 'en' });
same('two months clamp', m31.get('parseQuick')('x in 2 months').due_date, '2028-02-29');
