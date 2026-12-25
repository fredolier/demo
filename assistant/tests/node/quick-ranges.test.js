// Natural date and time ranges in the quick-add line, in either interface language.
'use strict';
const { app } = require('./load');

for (const lang of ['en', 'fr']) {
  const a = app({ now: '2027-01-06T10:00:00', lang });
  a.run("state.spaces = [{ id: 1, name: 'General', slug: 'general' }]");
  const read = (line, wanted, skip) => {
    const r = a.get('parseQuick')(line, skip), seen = Object.fromEntries(Object.keys(wanted).map(k => [k, r[k]]));
    same(`quick range (${lang}): ${line}`, seen, wanted);
    return r;
  };
  const period = (line, start_date, due_date, title) => read(line, { title, start_date, due_date, estimate_hours: undefined });

  period('réunion du 3 au 5 février', '2027-02-03', '2027-02-05', 'réunion');
  period('réunion du 28 janvier au 2 février', '2027-01-28', '2027-02-02', 'réunion');
  period('réunion 3-5 février', '2027-02-03', '2027-02-05', 'réunion');
  period('meeting from 3 to 5 March', '2027-03-03', '2027-03-05', 'meeting');
  period('meeting from Jan 28 to Feb 2', '2027-01-28', '2027-02-02', 'meeting');
  period('meeting March 3-5', '2027-03-03', '2027-03-05', 'meeting');
  period('réunion du lundi au mercredi', '2027-01-11', '2027-01-13', 'réunion');
  period('meeting from monday to wednesday', '2027-01-11', '2027-01-13', 'meeting');
  period('réunion du 3 au 5 février 2028', '2028-02-03', '2028-02-05', 'réunion');
  period('réunion du 3 au 5 janvier', '2028-01-03', '2028-01-05', 'réunion');
  period('réunion du 5 au 7 janvier', '2027-01-05', '2027-01-07', 'réunion');
  period('réunion du 28 décembre au 2 janvier', '2027-12-28', '2028-01-02', 'réunion');

  for (const line of ['réunion du 5 au 3 février', 'réunion du 30 au 31 février']) {
    read(line, { title: line, start_date: undefined, due_date: undefined, start_time: undefined });
    read(line, { title: line, start_date: undefined, due_date: undefined }, new Set(['date']));
  }
  read('réunion du 3 au 5 février', { title: 'réunion du 3 au 5 février', start_date: undefined, due_date: undefined }, new Set(['date']));

  const timed = (line, start_time, end_time, title = 'rdv') => read(line, {
    title, due_date: '2027-01-06', start_time, end_time, estimate_hours: undefined,
  });
  timed('rdv de 14h à 16h', '14:00', '16:00');
  timed('rdv de 14h30 à 16h', '14:30', '16:00');
  timed('rdv 14h-16h', '14:00', '16:00');
  timed('rdv from 2pm to 4pm', '14:00', '16:00');
  timed('rdv from 14:00 to 16:00', '14:00', '16:00');
  timed('rdv entre 14h et 16h30', '14:00', '16:30');
  timed('rdv between 2pm and 4pm', '14:00', '16:00');
  for (const line of ['rdv midi', 'rdv à midi', 'rdv noon', 'rdv at noon']) timed(line, '12:00', undefined);

  for (const [line, start_time] of [['rdv dans 2 heures', '12:00'], ['rdv dans 2h', '12:00'], ['rdv dans 30 minutes', '10:30'], ['rdv in 2 hours', '12:00'], ['rdv in 30 min', '10:30']]) {
    read(line, { title: 'rdv', due_date: '2027-01-06', start_time, estimate_hours: undefined });
  }
  read('rdv de 14h à 16h', { title: 'rdv de 14h à 16h', start_time: undefined, end_time: undefined, estimate_hours: undefined }, new Set(['time']));
  read('rdv dans 2 heures', { title: 'rdv dans 2 heures', due_date: undefined, start_time: undefined, estimate_hours: undefined }, new Set(['date', 'time']));

  read('Réunion à la fin du mois avec Alex', { title: 'Réunion avec Alex', due_date: '2027-01-31', start_date: undefined });
  read('Meeting at the end of the month with Alex', { title: 'Meeting with Alex', due_date: '2027-01-31' });
  read('Meeting by the end of month', { title: 'Meeting', due_date: '2027-01-31' });
  read('Réunion le mois prochain', { title: 'Réunion', due_date: '2027-02-01' });
  read('Réunion mois prochain', { title: 'Réunion', due_date: '2027-02-01' });
  read('Meeting next month', { title: 'Meeting', due_date: '2027-02-01' });
  read('Réunion dans 2 mois', { title: 'Réunion', due_date: '2027-03-06' });
  read('Meeting in 2 months', { title: 'Meeting', due_date: '2027-03-06' });

  const chip = read('réunion du 3 au 5 février de 14h à 16h', {
    title: 'réunion', start_date: '2027-02-03', due_date: '2027-02-05', start_time: '14:00', end_time: '16:00', estimate_hours: undefined,
  }).chips;
  same(`quick range (${lang}): one chip for a period`, chip.map(c => ({ kind: c.kind, kinds: c.kinds })), [{ kind: 'date', kinds: ['date', 'time'] }]);
  check(`quick range (${lang}): the chip shows both days and the time`, chip[0].text.includes('3') && chip[0].text.includes('5') && chip[0].text.includes('14:00–16:00'), chip[0].text);

  for (const line of ['Read chapters 3 to 5', 'Acheter 3 à 5 pommes', 'Appeler le 12-14 rue Haute']) {
    read(line, { title: line, start_date: undefined, due_date: undefined, start_time: undefined, end_time: undefined, estimate_hours: undefined });
  }
}

{
  const a = app({ now: '2027-01-06T23:50:45' });
  const r = a.get('parseQuick')('rdv in 30 min');
  same('quick range: relative minutes cross midnight to the minute', { title: r.title, due_date: r.due_date, start_time: r.start_time, estimate_hours: r.estimate_hours },
    { title: 'rdv', due_date: '2027-01-07', start_time: '00:20', estimate_hours: undefined });
}
{
  const a = app({ now: '2027-01-01T10:00:00' });
  const r = a.get('parseQuick')('réunion du 28 décembre au 2 janvier');
  same('quick range: a cross-year period under way stays in its year', { start_date: r.start_date, due_date: r.due_date }, { start_date: '2026-12-28', due_date: '2027-01-02' });
}
{
  const a = app({ now: '2026-12-31T10:00:00' });
  for (const line of ['réunion dans 2 mois', 'meeting in 2 months']) {
    const r = a.get('parseQuick')(line);
    same(`quick range: a short month clamps the day: ${line}`, r.due_date, '2027-02-28');
  }
}
