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
// periods, hour ranges, "in 2 hours", months (Wednesday 6 January 2027, 10:00)
for (const lang of ['en', 'fr']) {
  const a = app({ now: '2027-01-06T10:00:00', lang });
  a.run('state.spaces = []');
  const read = (line, wanted, skip) => { const r = a.get('parseQuick')(line, skip), seen = Object.fromEntries(Object.keys(wanted).map(k => [k, r[k]])); same(`quick2 (${lang}): ${line}`, seen, wanted); };
  const per = (line, s, d, title = 'Meet') => read(line, { title, start_date: s, due_date: d, estimate_hours: undefined });
  per('Meet du 3 au 5 février', '2027-02-03', '2027-02-05');
  per('Meet du 28 janvier au 2 février', '2027-01-28', '2027-02-02');
  per('Meet 3-5 février', '2027-02-03', '2027-02-05');
  per('Meet from 3 to 5 March', '2027-03-03', '2027-03-05');
  per('Meet from Jan 28 to Feb 2', '2027-01-28', '2027-02-02');
  per('Meet March 3-5', '2027-03-03', '2027-03-05');
  per('Meet du lundi au mercredi', '2027-01-11', '2027-01-13');
  per('Meet from monday to wednesday', '2027-01-11', '2027-01-13');
  per('Meet du 3 au 5 février 2028', '2028-02-03', '2028-02-05');
  per('Meet du 3 au 5 janvier', '2028-01-03', '2028-01-05');
  per('Meet du 28 décembre au 2 janvier', '2027-12-28', '2028-01-02');
  per('Meet du 28 décembre au 2 janvier 2028', '2027-12-28', '2028-01-02');
  per('Meet from 1 to 20 January', '2027-01-01', '2027-01-20');
  per('Meet le 3 au 5 février', '2027-02-03', '2027-02-05');
  read('Meet du 5 au 3 février', { due_date: '2027-02-03', start_date: undefined, title: 'Meet du 5 au' });
  read('Meet du 30 au 31 février', { start_date: undefined, due_date: undefined });
  read('Meet du 3 au 5 février', { due_date: undefined, start_date: undefined, title: 'Meet du 3 au 5 février' }, new Set(['date']));
  read('Meet du 3 au 5 février de 14h à 16h', { title: 'Meet', start_date: '2027-02-03', due_date: '2027-02-05', start_time: '14:00', end_time: '16:00' });
  for (const [line, s, e] of [['rdv de 14h à 16h', '14:00', '16:00'], ['rdv de 14h30 à 16h', '14:30', '16:00'], ['rdv 14h-16h', '14:00', '16:00'], ['rdv from 2pm to 4pm', '14:00', '16:00'],
    ['rdv from 14:00 to 16:00', '14:00', '16:00'], ['rdv entre 14h et 16h30', '14:00', '16:30'], ['rdv between 2pm and 4pm', '14:00', '16:00'], ['rdv de 10h à midi', '10:00', '12:00']])
    read(line, { title: 'rdv', start_time: s, end_time: e, estimate_hours: undefined, due_date: '2027-01-06' });
  for (const line of ['rdv midi', 'rdv à midi', 'rdv noon', 'rdv at noon']) read(line, { title: 'rdv', start_time: '12:00', end_time: undefined });
  read('rdv de 14h à 16h', { start_time: undefined, estimate_hours: 14 }, new Set(['time']));
  for (const line of ['Call dans 2 heures', 'Call dans 2h', 'Call in 2 hours']) read(line, { title: 'Call', due_date: '2027-01-06', start_time: '12:00', estimate_hours: undefined });
  read('Call dans 30 minutes', { title: 'Call', due_date: '2027-01-06', start_time: '10:30' });
  read('Call in 30 min', { title: 'Call', due_date: '2027-01-06', start_time: '10:30' });
  read('Call in 15 hours', { due_date: '2027-01-07', start_time: '01:00' });
  for (const line of ['Report fin du mois', 'Report à la fin du mois', 'Report by the end of the month', 'Report end of month', 'Report at the end of the month']) read(line, { title: 'Report', due_date: '2027-01-31' });
  for (const line of ['Report mois prochain', 'Report le mois prochain', 'Report next month']) read(line, { title: 'Report', due_date: '2027-02-01' });
  for (const line of ['Report dans 2 mois', 'Report in 2 months']) read(line, { title: 'Report', due_date: '2027-03-06' });
  for (const line of ['Read chapters 3 to 5', 'Acheter 3 à 5 pommes', 'Appeler le 12-14 rue Haute'])
    read(line, { title: line, due_date: undefined, start_date: undefined, start_time: undefined, end_time: undefined });
  const b = app({ now: '2027-01-31T23:50:00', lang });
  b.run('state.spaces = []');
  same(`quick2 (${lang}) midnight`, (r => [r.due_date, r.start_time])(b.get('parseQuick')('x in 2 hours')), ['2027-02-01', '01:50']);
  same(`quick2 (${lang}) month end`, b.get('parseQuick')('x in 1 month').due_date, '2027-02-28');
  same(`quick2 (${lang}) chip`, a.get('parseQuick')('Meet du 3 au 5 février 14h-16h').chips.map(c => c.kinds), [['date', 'time']]);
}
