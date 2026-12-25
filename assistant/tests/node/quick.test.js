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
  const P = (line, a, b, extra = {}) => read(line, { start_date: a, due_date: b, estimate_hours: undefined, ...extra });
  P('réunion du 3 au 5 février', '2027-02-03', '2027-02-05', { title: 'réunion' });
  P('du 28 janvier au 2 février x', '2027-01-28', '2027-02-02', { title: 'x' });
  P('x 3-5 février', '2027-02-03', '2027-02-05', { title: 'x' });
  P('x from 3 to 5 March', '2027-03-03', '2027-03-05', { title: 'x' });
  P('x from Jan 28 to Feb 2', '2027-01-28', '2027-02-02', { title: 'x' });
  P('x March 3-5', '2027-03-03', '2027-03-05', { title: 'x' });
  P('x du lundi au mercredi', '2027-01-11', '2027-01-13', { title: 'x' });
  P('x from monday to wednesday', '2027-01-11', '2027-01-13', { title: 'x' });
  P('x du 3 au 5 février 2028', '2028-02-03', '2028-02-05', { title: 'x' });
  P('x du 3 au 5 janvier', '2028-01-03', '2028-01-05', { title: 'x' });
  P('x du 28 décembre au 2 janvier', '2027-12-28', '2028-01-02', { title: 'x' });
  read('x du 30 au 31 février', { title: 'x du 30 au 31 février', start_date: undefined, due_date: undefined });
  read('x du 5 au 3 février', { start_date: undefined });
  read('rdv de 14h à 16h', { title: 'rdv', start_time: '14:00', end_time: '16:00', estimate_hours: undefined });
  read('rdv de 14h30 à 16h', { start_time: '14:30', end_time: '16:00' });
  read('rdv 14h-16h', { title: 'rdv', start_time: '14:00', end_time: '16:00' });
  read('x from 2pm to 4pm', { title: 'x', start_time: '14:00', end_time: '16:00' });
  read('x from 14:00 to 16:00', { start_time: '14:00', end_time: '16:00' });
  read('x entre 14h et 16h30', { title: 'x', start_time: '14:00', end_time: '16:30' });
  read('x between 2pm and 4pm', { title: 'x', start_time: '14:00', end_time: '16:00' });
  read('x à midi', { title: 'x', start_time: '12:00' });
  read('x at noon', { title: 'x', start_time: '12:00' });
  read('x cet après-midi', { title: 'x cet après-midi', start_time: undefined });
  read('x dans 2 heures', { title: 'x', due_date: '2027-01-06', start_time: '12:00', estimate_hours: undefined });
  read('x in 30 min', { title: 'x', due_date: '2027-01-06', start_time: '10:30', estimate_hours: undefined });
  read('x fin du mois', { title: 'x', due_date: '2027-01-31' });
  read('x by the end of the month', { title: 'x', due_date: '2027-01-31' });
  read('x le mois prochain', { title: 'x', due_date: '2027-02-01' });
  read('x next month', { title: 'x', due_date: '2027-02-01' });
  read('x dans 2 mois', { title: 'x', due_date: '2027-03-06' });
  read('Read chapters 3 to 5', { title: 'Read chapters 3 to 5', due_date: undefined, start_time: undefined, start_date: undefined });
  read('Acheter 3 à 5 pommes', { title: 'Acheter 3 à 5 pommes', due_date: undefined, start_time: undefined });
  read('Appeler le 12-14 rue Haute', { title: 'Appeler le 12-14 rue Haute', due_date: undefined, start_time: undefined });
  { const r = a.get('parseQuick')('x du 3 au 5 février 14h-16h'); same(`quick chip (${lang})`, [r.chips.length, r.chips[0].kind, r.chips[0].kinds], [1, 'date', ['date', 'time']]);
    const s = a.get('parseQuick')('x du 3 au 5 février', new Set(['date'])); same(`quick skip (${lang})`, [s.start_date, s.due_date], [undefined, undefined]); }
}
// midnight: 23:30 + 2 hours is the next day
{ const a = app({ now: '2026-12-31T23:30:00', lang: 'en' }); a.run('state.spaces = []');
  const r = a.get('parseQuick')('x in 2 hours'); same('quick: after midnight', [r.due_date, r.start_time], ['2027-01-01', '01:30']);
  const m = app({ now: '2027-01-31T10:00:00', lang: 'en' }); m.run('state.spaces = []');
  same('quick: 2 months, short month', m.get('parseQuick')('x in 1 month').due_date, '2027-02-28'); }
