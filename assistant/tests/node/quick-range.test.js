// Quick-add periods, hours and month words, in either interface language, on 6 January 2027 at 10:00.
'use strict';
const { app } = require('./load');

for (const lang of ['en', 'fr']) {
  const a = app({ now: '2027-01-06T10:00:00', lang });
  a.run('state.spaces = []');
  const read = (line, wanted, skip = new Set()) => {
    const r = a.get('parseQuick')(line, skip);
    const seen = Object.fromEntries(Object.keys(wanted).map(k => [k, r[k]]));
    same(`quick range (${lang}): ${line}`, seen, wanted);
    return r;
  };
  const period = (line, title, start_date, due_date) => read(line, { title, start_date, due_date });

  period('réunion du 3 au 5 février', 'réunion', '2027-02-03', '2027-02-05');
  period('réunion du 28 janvier au 2 février', 'réunion', '2027-01-28', '2027-02-02');
  period('réunion 3-5 février', 'réunion', '2027-02-03', '2027-02-05');
  period('Meeting from 3 to 5 March', 'Meeting', '2027-03-03', '2027-03-05');
  period('Meeting from Jan 28 to Feb 2', 'Meeting', '2027-01-28', '2027-02-02');
  period('Meeting March 3-5', 'Meeting', '2027-03-03', '2027-03-05');
  period('réunion du lundi au mercredi', 'réunion', '2027-01-11', '2027-01-13');
  period('Meeting from monday to wednesday', 'Meeting', '2027-01-11', '2027-01-13');
  period('réunion du 3 au 5 février 2028', 'réunion', '2028-02-03', '2028-02-05');
  period('Meeting from Jan 28 to Feb 2 2028', 'Meeting', '2028-01-28', '2028-02-02');
  period('Meeting March 3-5 2028', 'Meeting', '2028-03-03', '2028-03-05');
  period('réunion du 28 décembre au 2 janvier 2028', 'réunion', '2027-12-28', '2028-01-02');
  period('réunion du 3 au 5 janvier', 'réunion', '2028-01-03', '2028-01-05'); // already over
  period('réunion du 5 au 7 janvier', 'réunion', '2027-01-05', '2027-01-07'); // under way
  period('réunion du 28 décembre au 2 janvier', 'réunion', '2027-12-28', '2028-01-02');

  for (const line of ['réunion du 5 au 3 février', 'réunion du 30 au 31 février']) {
    read(line, { title: line, start_date: undefined, due_date: undefined });
  }
  read('réunion du 3 au 5 février', { title: 'réunion du 3 au 5 février', start_date: undefined, due_date: undefined }, new Set(['date']));
  read('rdv de 14h à 16h', { title: 'rdv de 14h à 16h', start_time: undefined, end_time: undefined, estimate_hours: undefined }, new Set(['time']));
  read('rdv dans 2 heures', { title: 'rdv dans 2 heures', due_date: undefined, start_time: undefined, estimate_hours: undefined }, new Set(['date']));

  const timedPeriod = read('réunion du 3 au 5 février de 14h à 16h', {
    title: 'réunion', start_date: '2027-02-03', due_date: '2027-02-05', start_time: '14:00', end_time: '16:00', estimate_hours: undefined,
  });
  const fmtDay = a.get('fmtDay');
  same(`quick period chip (${lang})`, timedPeriod.chips.map(c => ({ kind: c.kind, text: c.text, kinds: c.kinds })), [
    { kind: 'date', text: `${fmtDay('2027-02-03')} – ${fmtDay('2027-02-05')} · 14:00–16:00`, kinds: ['date', 'time'] },
  ]);

  for (const [line, title, start_time, end_time] of [
    ['rdv de 14h à 16h', 'rdv', '14:00', '16:00'],
    ['rdv de 14h30 à 16h', 'rdv', '14:30', '16:00'],
    ['rdv 14h-16h', 'rdv', '14:00', '16:00'],
    ['Meeting from 2pm to 4pm', 'Meeting', '14:00', '16:00'],
    ['Meeting from 14:00 to 16:00', 'Meeting', '14:00', '16:00'],
    ['rdv entre 14h et 16h30', 'rdv', '14:00', '16:30'],
    ['Meeting between 2pm and 4pm', 'Meeting', '14:00', '16:00'],
  ]) read(line, { title, start_time, end_time, due_date: '2027-01-06', estimate_hours: undefined });

  for (const [line, title] of [['rdv midi', 'rdv'], ['rdv à midi', 'rdv'], ['Meeting noon', 'Meeting'], ['Meeting at noon', 'Meeting']]) {
    read(line, { title, start_time: '12:00', end_time: undefined, due_date: '2027-01-06', estimate_hours: undefined });
  }

  for (const [line, title, start_time] of [
    ['rdv dans 2 heures', 'rdv', '12:00'],
    ['rdv dans 2h', 'rdv', '12:00'],
    ['rdv dans 30 minutes', 'rdv', '10:30'],
    ['Meeting in 2 hours', 'Meeting', '12:00'],
    ['Meeting in 30 min', 'Meeting', '10:30'],
  ]) read(line, { title, due_date: '2027-01-06', start_time, estimate_hours: undefined });

  for (const [line, title] of [
    ['rdv fin du mois', 'rdv'], ['Meeting end of the month', 'Meeting'], ['Meeting end of month', 'Meeting'],
    ['Réunion à la fin du mois', 'Réunion'], ['Réunion en fin du mois', 'Réunion'],
    ['Meeting at the end of the month', 'Meeting'], ['Meeting by the end of the month', 'Meeting'],
  ]) read(line, { title, due_date: '2027-01-31', start_date: undefined });
  for (const [line, title] of [['rdv mois prochain', 'rdv'], ['rdv le mois prochain', 'rdv'], ['Meeting next month', 'Meeting']]) {
    read(line, { title, due_date: '2027-02-01', start_date: undefined });
  }
  read('rdv dans 2 mois', { title: 'rdv', due_date: '2027-03-06', start_date: undefined });
  read('Meeting in 2 months', { title: 'Meeting', due_date: '2027-03-06', start_date: undefined });

  for (const line of ['Read chapters 3 to 5', 'Acheter 3 à 5 pommes', 'Appeler le 12-14 rue Haute', 'Café de']) {
    read(line, { title: line, start_date: undefined, due_date: undefined, start_time: undefined, end_time: undefined, estimate_hours: undefined });
  }

  const p = a.get('parseQuick')('réunion du 3 au 5 février');
  const body = a.get('quickAddBody')(p, { status: 'todo' }, p.title);
  same(`quickAdd body (${lang})`, { title: body.title, status: body.status, start_date: body.start_date, due_date: body.due_date }, {
    title: 'réunion', status: 'todo', start_date: '2027-02-03', due_date: '2027-02-05',
  });
  const inconsistent = a.get('quickAddBody')({ title: 'rdv', tags: [], start_date: '2027-02-05' }, { due_date: '2027-02-03' }, 'rdv');
  check(`quickAdd never sends a start after its due date (${lang})`, inconsistent.start_date === undefined && inconsistent.due_date === '2027-02-03');
}

{
  const a = app({ now: '2027-01-06T23:30:00', lang: 'en' });
  a.run('state.spaces = []');
  const late = a.get('parseQuick')('Meeting in 2 hours');
  same('quick relative hours cross midnight', { title: late.title, due_date: late.due_date, start_time: late.start_time, estimate_hours: late.estimate_hours }, {
    title: 'Meeting', due_date: '2027-01-07', start_time: '01:30', estimate_hours: undefined,
  });
  const early = app({ now: '2027-01-07T00:15:00', lang: 'fr' });
  early.run('state.spaces = []');
  const afterMidnight = early.get('parseQuick')('rdv dans 30 minutes');
  same('quick relative minutes after midnight', { due_date: afterMidnight.due_date, start_time: afterMidnight.start_time }, { due_date: '2027-01-07', start_time: '00:45' });
}

{
  const a = app({ now: '2027-12-30T10:00:00', lang: 'fr' });
  a.run('state.spaces = []');
  const underWay = a.get('parseQuick')('réunion du 28 décembre au 2 janvier');
  same('quick cross-year period under way stays in this period', { start_date: underWay.start_date, due_date: underWay.due_date }, { start_date: '2027-12-28', due_date: '2028-01-02' });
  const weekday = a.get('parseQuick')('Meeting from thursday to friday');
  same('quick weekday period starts after today, not on today', { start_date: weekday.start_date, due_date: weekday.due_date }, { start_date: '2028-01-06', due_date: '2028-01-07' });
}

{
  const a = app({ now: '2026-12-31T10:00:00', lang: 'en' });
  a.run('state.spaces = []');
  const clamped = a.get('parseQuick')('Meeting in 2 months');
  same('quick relative months clamp to the shorter month', { title: clamped.title, due_date: clamped.due_date }, { title: 'Meeting', due_date: '2027-02-28' });
  const next = a.get('parseQuick')('Meeting next month');
  same('quick next month crosses the year', next.due_date, '2027-01-01');
  const end = a.get('parseQuick')('Meeting end of month');
  same('quick end of month crosses the year', end.due_date, '2026-12-31');
}
