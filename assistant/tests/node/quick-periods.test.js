// Periods, exact times and relative months in the quick-add line, in both languages and on either interface language.
'use strict';
const { app } = require('./load');
const keys = ['title', 'start_date', 'due_date', 'start_time', 'end_time', 'estimate_hours'];
const read = (a, line, wanted, skip = new Set()) => {
  const r = a.get('parseQuick')(line, skip);
  const select = o => Object.fromEntries(keys.map(k => [k, o[k]]));
  same(`quick period: ${line}`, select(r), select(wanted));
  return r;
};
for (const lang of ['en', 'fr']) {
  const a = app({ now: '2027-01-06T10:00:00', lang });
  a.run('state.spaces = [{ id: 1, name: "General", slug: "general" }]');
  const periods = [
    ['Réunion du 3 au 5 février', 'Réunion', '2027-02-03', '2027-02-05'],
    ['Réunion du 28 janvier au 2 février', 'Réunion', '2027-01-28', '2027-02-02'],
    ['Réunion 3-5 février', 'Réunion', '2027-02-03', '2027-02-05'],
    ['Meeting from 3 to 5 March', 'Meeting', '2027-03-03', '2027-03-05'],
    ['Meeting from Jan 28 to Feb 2', 'Meeting', '2027-01-28', '2027-02-02'],
    ['Meeting March 3-5', 'Meeting', '2027-03-03', '2027-03-05'],
    ['Réunion du lundi au mercredi', 'Réunion', '2027-01-11', '2027-01-13'],
    ['Meeting from monday to wednesday', 'Meeting', '2027-01-11', '2027-01-13'],
    ['Réunion du mercredi au lundi', 'Réunion', '2027-01-13', '2027-01-18'],
    ['Réunion du 3 au 5 février 2028', 'Réunion', '2028-02-03', '2028-02-05'],
    ['Réunion du 3 au 5 janvier', 'Réunion', '2028-01-03', '2028-01-05'],
    ['Réunion du 5 au 7 janvier', 'Réunion', '2027-01-05', '2027-01-07'],
    ['Réunion du 28 décembre au 2 janvier', 'Réunion', '2027-12-28', '2028-01-02'],
    ['Réunion du 28 décembre au 2 janvier 2028', 'Réunion', '2027-12-28', '2028-01-02'],
  ];
  for (const [line, title, start_date, due_date] of periods) read(a, line, { title, start_date, due_date });
  for (const line of ['Réunion du 5 au 3 février', 'Réunion du 30 au 31 février', 'Read chapters 3 to 5', 'Acheter 3 à 5 pommes', 'Appeler le 12-14 rue Haute']) {
    read(a, line, { title: line });
  }
  read(a, 'Réunion du 3 au 5 février', { title: 'Réunion du 3 au 5 février' }, new Set(['date']));
  read(a, 'Meeting from Jan 28 to Feb 2', { title: 'Meeting from Jan 28 to Feb 2' }, new Set(['date']));
  read(a, 'Réunion du 3 au 5 février de 14h à 16h', { title: 'Réunion du 3 au 5 février', start_time: '14:00', end_time: '16:00' }, new Set(['date']));

  const ranges = [
    ['rdv de 14h à 16h', 'rdv', '14:00', '16:00'],
    ['rdv de 14h30 à 16h', 'rdv', '14:30', '16:00'],
    ['rdv 14h-16h', 'rdv', '14:00', '16:00'],
    ['Meeting from 2pm to 4pm', 'Meeting', '14:00', '16:00'],
    ['Meeting from 14:00 to 16:00', 'Meeting', '14:00', '16:00'],
    ['rdv entre 14h et 16h30', 'rdv', '14:00', '16:30'],
    ['Meeting between 2pm and 4pm', 'Meeting', '14:00', '16:00'],
  ];
  for (const [line, title, start_time, end_time] of ranges) read(a, line, { title, due_date: '2027-01-06', start_time, end_time });
  read(a, 'rdv de 14h à 16h', { title: 'rdv de 14h à 16h' }, new Set(['time']));
  for (const [line, title] of [['rdv midi', 'rdv'], ['rdv à midi', 'rdv'], ['Meeting noon', 'Meeting'], ['Meeting at noon', 'Meeting']]) {
    read(a, line, { title, due_date: '2027-01-06', start_time: '12:00' });
  }

  for (const [line, title, start_time] of [
    ['Réunion dans 2 heures', 'Réunion', '12:00'], ['Réunion dans 2h', 'Réunion', '12:00'],
    ['Réunion dans 30 minutes', 'Réunion', '10:30'], ['Meeting in 2 hours', 'Meeting', '12:00'],
    ['Meeting in 30 min', 'Meeting', '10:30'],
  ]) read(a, line, { title, due_date: '2027-01-06', start_time });

  for (const [line, title] of [['Tâche fin du mois', 'Tâche'], ['Task end of the month', 'Task'], ['Task end of month', 'Task'], ['Tâche à la fin du mois', 'Tâche'], ['Tâche en fin du mois', 'Tâche'], ['Task at the end of the month', 'Task'], ['Task by the end of month', 'Task']]) {
    read(a, line, { title, due_date: '2027-01-31' });
  }
  for (const line of ['Tâche mois prochain', 'Tâche le mois prochain', 'Task next month']) read(a, line, { title: line.startsWith('Tâche') ? 'Tâche' : 'Task', due_date: '2027-02-01' });
  read(a, 'Tâche dans 2 mois', { title: 'Tâche', due_date: '2027-03-06' });
  read(a, 'Task in 2 months', { title: 'Task', due_date: '2027-03-06' });

  const both = read(a, 'Réunion du 3 au 5 février de 14h à 16h', { title: 'Réunion', start_date: '2027-02-03', due_date: '2027-02-05', start_time: '14:00', end_time: '16:00' });
  check(`quick period (${lang}): one date chip shows both days and the time`, both.chips.length === 1 && both.chips[0].kind === 'date' && both.chips[0].text.includes('3') && both.chips[0].text.includes('5') && both.chips[0].text.includes('14:00') && both.chips[0].text.includes('16:00'), JSON.stringify(both.chips));
  const body = a.get('quickAddBody')(both, { space: 1 });
  check(`quick period (${lang}): quickAdd sends the start and respects their order`, body.start_date === '2027-02-03' && body.due_date === '2027-02-05');
  const backwards = a.get('quickAddBody')({ title: 'x', start_date: '2027-02-05', due_date: '2027-02-03', tags: [] }, {});
  check(`quick period (${lang}): quickAdd never sends a start after the due date`, backwards.start_date === undefined);
}
const late = app({ now: '2027-01-06T23:30:00', lang: 'fr' });
read(late, 'Meeting in 2 hours', { title: 'Meeting', due_date: '2027-01-07', start_time: '01:30' });
read(late, 'Réunion dans 30 minutes', { title: 'Réunion', due_date: '2027-01-07', start_time: '00:00' });
const clamp = app({ now: '2026-12-31T10:00:00', lang: 'en' });
read(clamp, 'Task in 2 months', { title: 'Task', due_date: '2027-02-28' });
read(clamp, 'Tâche dans 2 mois', { title: 'Tâche', due_date: '2027-02-28' });
const crossing = app({ now: '2028-01-01T10:00:00', lang: 'en' });
read(crossing, 'Réunion du 28 décembre au 2 janvier', { title: 'Réunion', start_date: '2027-12-28', due_date: '2028-01-02' });
const past = app({ now: '2027-03-01T10:00:00', lang: 'fr' });
read(past, 'Réunion du 28 janvier au 2 février', { title: 'Réunion', start_date: '2028-01-28', due_date: '2028-02-02' });
const leap = app({ now: '2028-02-10T10:00:00', lang: 'en' });
read(leap, 'Task end of month', { title: 'Task', due_date: '2028-02-29' });
read(leap, 'Task in 2 months', { title: 'Task', due_date: '2028-04-10' });
