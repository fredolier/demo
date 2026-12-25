// Periods, hours, relative times and month ends in the quick-add line (web/app/110-tasks-today.js, parseQuick).
'use strict';
const { app } = require('./load');
for (const lang of ['en', 'fr']) {
  const a = app({ now: '2027-01-06T10:00:00', lang });
  const read = (line, wanted) => { const r = a.get('parseQuick')(line), seen = Object.fromEntries(Object.keys(wanted).map(k => [k, r[k]])); same(`quick dates (${lang}): ${line}`, seen, wanted); };

  // Several days: start_date and due_date, one chip of the kind date.
  read('réunion du 3 au 5 février', { title: 'réunion', start_date: '2027-02-03', due_date: '2027-02-05' });
  read('réunion du 28 janvier au 2 février', { title: 'réunion', start_date: '2027-01-28', due_date: '2027-02-02' });
  read('3-5 février', { title: '', start_date: '2027-02-03', due_date: '2027-02-05' });
  read('meeting from 3 to 5 March', { title: 'meeting', start_date: '2027-03-03', due_date: '2027-03-05' });
  read('from Jan 28 to Feb 2', { title: '', start_date: '2027-01-28', due_date: '2027-02-02' });
  read('March 3-5', { title: '', start_date: '2027-03-03', due_date: '2027-03-05' });
  read('du lundi au mercredi', { title: '', start_date: '2027-01-11', due_date: '2027-01-13' });
  read('from monday to wednesday', { title: '', start_date: '2027-01-11', due_date: '2027-01-13' });
  read('du 3 au 5 février 2028', { title: '', start_date: '2028-02-03', due_date: '2028-02-05' });
  read('du 28 décembre au 2 janvier', { title: '', start_date: '2027-12-28', due_date: '2028-01-02' });
  read('du 5 au 3 février', { title: 'du 5 au 3 février', start_date: undefined, due_date: undefined });
  read('du 30 au 31 février', { title: 'du 30 au 31 février', start_date: undefined, due_date: undefined });
  read('Read chapters 3 to 5', { title: 'Read chapters 3 to 5', due_date: undefined, start_time: undefined });
  read('Acheter 3 à 5 pommes', { title: 'Acheter 3 à 5 pommes', due_date: undefined, start_time: undefined, estimate_hours: undefined });
  read('Appeler le 12-14 rue Haute', { title: 'Appeler le 12-14 rue Haute', due_date: undefined, start_time: undefined });

  const period = a.get('parseQuick')('réunion du 3 au 5 février');
  check(`period chip (${lang})`, period.chips.length === 1 && period.chips[0].kind === 'date' && /3/.test(period.chips[0].text) && /5/.test(period.chips[0].text), JSON.stringify(period.chips));
  const skipped = a.get('parseQuick')('réunion du 3 au 5 février', new Set(['date']));
  same(`period skipped (${lang})`, [skipped.start_date, skipped.due_date], [undefined, undefined]);
  const skippedTime = a.get('parseQuick')('rdv de 14h à 16h', new Set(['time']));
  same(`hours skipped (${lang})`, [skippedTime.start_time, skippedTime.end_time, skippedTime.estimate_hours], [undefined, undefined, undefined]);
  const both = 'réunion du 3 au 5 février de 14h à 16h';
  const noDate = a.get('parseQuick')(both, new Set(['date'])), noTime = a.get('parseQuick')(both, new Set(['time']));
  same(`period and hours, date skipped (${lang})`, [noDate.start_date, noDate.due_date, noDate.start_time, noDate.end_time], [undefined, undefined, '14:00', '16:00']);
  same(`period and hours, time skipped (${lang})`, [noTime.start_date, noTime.due_date, noTime.start_time, noTime.end_time, noTime.estimate_hours], ['2027-02-03', '2027-02-05', undefined, undefined, undefined]);

  // Hours: a range, never an estimate.
  for (const [line, title, from, to] of [
    ['rdv de 14h à 16h', 'rdv', '14:00', '16:00'],
    ['de 14h30 à 16h', '', '14:30', '16:00'],
    ['14h-16h', '', '14:00', '16:00'],
    ['call from 2pm to 4pm', 'call', '14:00', '16:00'],
    ['call from 14:00 to 16:00', 'call', '14:00', '16:00'],
    ['entre 14h et 16h30', '', '14:00', '16:30'],
    ['between 2pm and 4pm', '', '14:00', '16:00'],
  ]) read(line, { title, start_time: from, end_time: to, due_date: '2027-01-06' });
  for (const [line, title] of [['déjeuner à midi', 'déjeuner'], ['lunch at noon', 'lunch'], ['midi', ''], ['noon', '']]) {
    read(line, { title, start_time: '12:00', due_date: '2027-01-06' });
  }
  const withTime = a.get('parseQuick')('réunion du 3 au 5 février de 14h à 16h');
  read('réunion du 3 au 5 février de 14h à 16h', { title: 'réunion', start_date: '2027-02-03', due_date: '2027-02-05', start_time: '14:00', end_time: '16:00' });
  check(`period chip with time (${lang})`, withTime.chips.length === 1 && withTime.chips[0].kind === 'date' && /3/.test(withTime.chips[0].text) && /5/.test(withTime.chips[0].text) && /14:00/.test(withTime.chips[0].text) && /16:00/.test(withTime.chips[0].text), JSON.stringify(withTime.chips));

  // In N hours or minutes: the day and time of that moment.
  for (const [line, time] of [['dans 2 heures', '12:00'], ['dans 2h', '12:00'], ['dans 30 minutes', '10:30'], ['in 2 hours', '12:00'], ['in 30 min', '10:30']]) {
    read(line, { title: '', due_date: '2027-01-06', start_time: time });
  }

  // Months.
  read('fin du mois', { title: '', due_date: '2027-01-31' });
  read('end of the month', { title: '', due_date: '2027-01-31' });
  read('end of month', { title: '', due_date: '2027-01-31' });
  read('le mois prochain', { title: '', due_date: '2027-02-01' });
  read('next month', { title: '', due_date: '2027-02-01' });
  read('dans 2 mois', { title: '', due_date: '2027-03-06' });
  read('in 2 months', { title: '', due_date: '2027-03-06' });
  read('Déplacement à la fin du mois', { title: 'Déplacement', due_date: '2027-01-31' });
  read('Report at the end of the month', { title: 'Report', due_date: '2027-01-31' });
  read('Report by the end of month', { title: 'Report', due_date: '2027-01-31' });
  read('Livraison en fin de mois', { title: 'Livraison', due_date: '2027-01-31' });
  read('Commande le mois prochain', { title: 'Commande', due_date: '2027-02-01' });
}

// A period already over moves to next year; one under way stays in this one.
const past = app({ now: '2027-02-06T10:00:00', lang: 'en' }).get('parseQuick');
same('period over -> next year', [past('du 3 au 5 février').start_date, past('du 3 au 5 février').due_date], ['2028-02-03', '2028-02-05']);
const current = app({ now: '2027-02-04T10:00:00', lang: 'en' }).get('parseQuick');
same('period under way -> this year', [current('du 3 au 5 février').start_date, current('du 3 au 5 février').due_date], ['2027-02-03', '2027-02-05']);

// After midnight too.
const night = app({ now: '2027-01-06T23:30:00', lang: 'fr' }).get('parseQuick');
same('hours after midnight', [night('dans 2 heures').due_date, night('dans 2 heures').start_time], ['2027-01-07', '01:30']);
same('minutes after midnight', [night('in 30 min').due_date, night('in 30 min').start_time], ['2027-01-07', '00:00']);

// A shorter month takes its last day.
const jan31 = app({ now: '2027-01-31T10:00:00', lang: 'en' }).get('parseQuick');
same('one month from Jan 31', jan31('dans 1 mois').due_date, '2027-02-28');
same('two months from Jan 31', jan31('dans 2 mois').due_date, '2027-03-31');
const dec31 = app({ now: '2027-12-31T10:00:00', lang: 'en' }).get('parseQuick');
same('two months from Dec 31 in a leap year', dec31('in 2 months').due_date, '2028-02-29');
