// Periods, hour ranges, relative moments and month ends in the quick-add line
// (web/app/110-tasks-today.js, parseQuick), on Wednesday 6 January 2027 at 10:00.
'use strict';
const { app } = require('./load');

const make = (now = '2027-01-06T10:00:00', lang = 'en') => {
  const a = app({ now, lang });
  a.run("state.spaces = [{ id: 1, name: 'General', slug: 'general' }, { id: 3, name: 'Ventes', slug: 'sales' }]");
  return a;
};

for (const lang of ['en', 'fr']) {
  const a = make('2027-01-06T10:00:00', lang);
  const read = (line, wanted) => {
    const r = a.get('parseQuick')(line), seen = Object.fromEntries(Object.keys(wanted).map(k => [k, r[k]]));
    same(`periods (${lang}): ${line}`, seen, wanted);
  };

  // 1. several days
  read('réunion du 3 au 5 février', { title: 'réunion', start_date: '2027-02-03', due_date: '2027-02-05', start_time: undefined, estimate_hours: undefined });
  read('du 28 janvier au 2 février', { title: '', start_date: '2027-01-28', due_date: '2027-02-02' });
  read('3-5 février', { title: '', start_date: '2027-02-03', due_date: '2027-02-05' });
  read('from 3 to 5 March', { title: '', start_date: '2027-03-03', due_date: '2027-03-05' });
  read('from Jan 28 to Feb 2', { title: '', start_date: '2027-01-28', due_date: '2027-02-02' });
  read('March 3-5', { title: '', start_date: '2027-03-03', due_date: '2027-03-05' });
  read('du lundi au mercredi', { title: '', start_date: '2027-01-11', due_date: '2027-01-13' });
  read('from monday to wednesday', { title: '', start_date: '2027-01-11', due_date: '2027-01-13' });
  read('du vendredi au lundi', { title: '', start_date: '2027-01-08', due_date: '2027-01-11' });
  read('du 3 au 5 février 2028', { title: '', start_date: '2028-02-03', due_date: '2028-02-05' });
  read('du 28 décembre au 2 janvier', { title: '', start_date: '2027-12-28', due_date: '2028-01-02' });
  read('du 3 au 5 janvier', { title: '', start_date: '2028-01-03', due_date: '2028-01-05' });
  read('du 1 au 10 janvier', { title: '', start_date: '2027-01-01', due_date: '2027-01-10' });
  read('du 5 au 3 février', { title: 'du 5 au 3 février', start_date: undefined, due_date: undefined });
  read('du 30 au 31 février', { title: 'du 30 au 31 février', start_date: undefined, due_date: undefined });

  // 2. hours
  read('rdv de 14h à 16h', { title: 'rdv', start_time: '14:00', end_time: '16:00', estimate_hours: undefined });
  read('de 14h30 à 16h', { title: '', start_time: '14:30', end_time: '16:00', estimate_hours: undefined });
  read('14h-16h', { title: '', start_time: '14:00', end_time: '16:00', estimate_hours: undefined });
  read('meeting from 2pm to 4pm', { title: 'meeting', start_time: '14:00', end_time: '16:00', estimate_hours: undefined });
  read('from 14:00 to 16:00', { title: '', start_time: '14:00', end_time: '16:00', estimate_hours: undefined });
  read('entre 14h et 16h30', { title: '', start_time: '14:00', end_time: '16:30', estimate_hours: undefined });
  read('between 2pm and 4pm', { title: '', start_time: '14:00', end_time: '16:00', estimate_hours: undefined });
  read('midi', { title: '', start_time: '12:00', estimate_hours: undefined });
  read('à midi', { title: '', start_time: '12:00' });
  read('noon', { title: '', start_time: '12:00' });
  read('at noon', { title: '', start_time: '12:00' });
  read('Déjeuner à midi', { title: 'Déjeuner', start_time: '12:00' });
  read('Lunch at noon', { title: 'Lunch', start_time: '12:00' });
  read('Lunch noon', { title: 'Lunch', start_time: '12:00' });

  // 3. relative moments
  read('dans 2 heures', { title: '', due_date: '2027-01-06', start_time: '12:00', estimate_hours: undefined });
  read('dans 2h', { title: '', due_date: '2027-01-06', start_time: '12:00', estimate_hours: undefined });
  read('dans 30 minutes', { title: '', due_date: '2027-01-06', start_time: '10:30', estimate_hours: undefined });
  read('in 2 hours', { title: '', due_date: '2027-01-06', start_time: '12:00', estimate_hours: undefined });
  read('in 30 min', { title: '', due_date: '2027-01-06', start_time: '10:30', estimate_hours: undefined });
  read('Appeler dans 2 heures', { title: 'Appeler', due_date: '2027-01-06', start_time: '12:00' });

  // 4. month ends and next month
  read('fin du mois', { title: '', due_date: '2027-01-31' });
  read('end of the month', { title: '', due_date: '2027-01-31' });
  read('end of month', { title: '', due_date: '2027-01-31' });
  read('Réunion à la fin du mois', { title: 'Réunion', due_date: '2027-01-31' });
  read('Réunion en fin de mois', { title: 'Réunion', due_date: '2027-01-31' });
  read('Meeting at the end of the month', { title: 'Meeting', due_date: '2027-01-31' });
  read('Rendez-vous le 3 février à la mairie', { title: 'Rendez-vous à la mairie', due_date: '2027-02-03' });
  read('mois prochain', { title: '', due_date: '2027-02-01' });
  read('le mois prochain', { title: '', due_date: '2027-02-01' });
  read('next month', { title: '', due_date: '2027-02-01' });
  read('dans 2 mois', { title: '', due_date: '2027-03-06' });
  read('in 2 months', { title: '', due_date: '2027-03-06' });

  // words that only look like it
  read('Read chapters 3 to 5', { title: 'Read chapters 3 to 5', due_date: undefined, start_date: undefined, start_time: undefined, estimate_hours: undefined });
  read('Acheter 3 à 5 pommes', { title: 'Acheter 3 à 5 pommes', due_date: undefined, start_date: undefined, start_time: undefined, estimate_hours: undefined });
  read('Appeler le 12-14 rue Haute', { title: 'Appeler le 12-14 rue Haute', due_date: undefined, start_date: undefined, start_time: undefined, estimate_hours: undefined });

  // one chip of kind date for a period, with its two days and its time
  const p = a.get('parseQuick')('réunion du 3 au 5 février');
  same(`period chip (${lang})`, p.chips.map(c => c.kind), ['date']);
  check(`period chip shows both days (${lang})`, /\b3\b/.test(p.chips[0].text) && /\b5\b/.test(p.chips[0].text), p.chips[0].text);
  const pt = a.get('parseQuick')('réunion du 3 au 5 février de 14h à 16h');
  same(`period + time (${lang})`, { s: pt.start_date, d: pt.due_date, st: pt.start_time, en: pt.end_time, est: pt.estimate_hours, title: pt.title, chips: pt.chips.length },
    { s: '2027-02-03', d: '2027-02-05', st: '14:00', en: '16:00', est: undefined, title: 'réunion', chips: 1 });
  same(`period chip kinds (${lang})`, pt.chips[0].kinds, ['date', 'time']);
  check(`period chip shows the time (${lang})`, pt.chips[0].text.includes('14:00–16:00'), pt.chips[0].text);
  const hr = a.get('parseQuick')('de 14h à 16h');
  same(`hours chip (${lang})`, hr.chips.map(c => c.kind), ['date']);
  check(`hours chip shows the range (${lang})`, hr.chips[0].text.includes('14:00–16:00'));
  check(`hour range has no estimate chip (${lang})`, !hr.chips.some(c => c.kind === 'estimate'));

  // skip: a kind dismissed is not read, neither its first day nor its last
  const sk = a.get('parseQuick')('du 3 au 5 février', new Set(['date']));
  same(`skip date (${lang})`, { s: sk.start_date, d: sk.due_date, title: sk.title }, { s: undefined, d: undefined, title: 'du 3 au 5 février' });
  const sk2 = a.get('parseQuick')('réunion du 3 au 5 février de 14h à 16h', new Set(['time']));
  same(`skip time (${lang})`, { s: sk2.start_date, d: sk2.due_date, st: sk2.start_time, en: sk2.end_time, est: sk2.estimate_hours },
    { s: '2027-02-03', d: '2027-02-05', st: undefined, en: undefined, est: undefined });
  const sk3 = a.get('parseQuick')('rdv de 14h à 16h', new Set(['date']));
  same(`skip date keeps time (${lang})`, { d: sk3.due_date, st: sk3.start_time, en: sk3.end_time, est: sk3.estimate_hours },
    { d: undefined, st: '14:00', en: '16:00', est: undefined });
}

// after midnight, to the minute
{
  const a = make('2027-01-06T23:30:00', 'en');
  const r = a.get('parseQuick')('dans 2 heures');
  same('past midnight: dans 2 heures', { d: r.due_date, t: r.start_time, e: r.estimate_hours }, { d: '2027-01-07', t: '01:30', e: undefined });
  const r2 = a.get('parseQuick')('in 45 minutes');
  same('past midnight: in 45 minutes', { d: r2.due_date, t: r2.start_time }, { d: '2027-01-07', t: '00:15' });
}

// shorter month when adding months, December rollover
{
  const a = make('2026-12-31T10:00:00', 'en');
  same('dans 2 mois from Dec 31', a.get('parseQuick')('dans 2 mois').due_date, '2027-02-28');
  same('in 1 month from Dec 31', a.get('parseQuick')('in 1 month').due_date, '2027-01-31');
  same('next month in December', a.get('parseQuick')('next month').due_date, '2027-01-01');
  same('fin du mois in December', a.get('parseQuick')('fin du mois').due_date, '2026-12-31');
}
