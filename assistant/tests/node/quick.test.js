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
