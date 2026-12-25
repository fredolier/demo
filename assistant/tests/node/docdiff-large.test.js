// Long texts, long lines and the merge's trace of what lost (web/public/docdiff.js).
'use strict';
const D = require('./load').app().window.TalixioDiff;
const lines = (prefix, count) => Array.from({ length: count }, (_, i) => prefix + i);
const eq = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);
const applies = (a, b, hs) => eq(D.apply(a, hs, hs.map(() => true)), b) && eq(D.apply(a, hs, hs.map(() => false)), a);

// ---- hunks: changes far apart in a long text stay small ----
const base = lines('line ', 5000);
const next = base.slice(); next[100] = 'changed 100'; next[4900] = 'changed 4900';
const hs = D.hunks(base, next);
check('large diff: two changes far apart make two one-line hunks',
  hs.length === 2 && hs[0].at === 100 && hs[0].del.length === 1 && hs[0].add.length === 1 && hs[0].add[0] === 'changed 100'
  && hs[1].at === 4900 && hs[1].del.length === 1 && hs[1].add.length === 1 && hs[1].add[0] === 'changed 4900',
  JSON.stringify(hs));
check('large diff: both ways of applying give both texts', applies(base, next, hs));

const near = base.slice(); near[200] = 'X'; near[201] = 'Y'; near[4800] = 'Z';
const hn = D.hunks(base, near);
check('large diff: adjacent changed lines are one hunk, then an unchanged line before the next',
  hn.length === 2 && hn[0].at === 200 && hn[0].del.length === 2 && hn[0].add.length === 2
  && hn[0].at + hn[0].del.length < hn[1].at, JSON.stringify(hn));
check('large diff: adjacent changes apply both ways', applies(base, near, hn));

const mixed = [...base.slice(0, 100), ...base.slice(105)];
mixed.splice(3995, 0, 'new0', 'new1', 'new2');
const hm = D.hunks(base, mixed);
check('large diff: taken out lines and put in lines are found where they are',
  hm.length === 2 && hm[0].at === 100 && hm[0].del.length === 5 && hm[0].add.length === 0
  && hm[1].at === 4000 && hm[1].del.length === 0 && hm[1].add.length === 3, JSON.stringify(hm.map(h => [h.at, h.del.length, h.add.length])));
check('large diff: taken out lines and put in lines apply both ways', applies(base, mixed, hm));

const reps = Array.from({ length: 5000 }, (_, i) => (i % 3 === 0 ? 'a' : i % 3 === 1 ? 'b' : 'c'));
const reps2 = reps.slice(); reps2[90] = 'x'; reps2[4500] = 'y';
const hr = D.hunks(reps, reps2);
check('large diff: repeated lines still give the least changes',
  hr.length === 2 && hr[0].at === 90 && hr[0].del.length === 1 && hr[0].add.length === 1
  && hr[1].at === 4500 && hr[1].del.length === 1 && hr[1].add.length === 1, JSON.stringify(hr));
check('large diff: repeated lines apply both ways', applies(reps, reps2, hr));

const big = lines('row ', 20000);
const big2 = big.slice(); for (let k = 0; k < 200; k++) big2[k * 97] = 'edited ' + k;
let t0 = Date.now();
const hb = D.hunks(big, big2);
const dt200 = Date.now() - t0;
check('large diff: 200 changes over 20,000 lines are all one-line hunks',
  hb.length === 200 && hb.every((h, i) => h.at === i * 97 && h.del.length === 1 && h.add.length === 1), String(hb.length));
check('large diff: 200 changes apply both ways', applies(big, big2, hb));
check('large diff: 200 changes over 20,000 lines under 2 seconds (' + dt200 + ' ms)', dt200 < 2000, String(dt200));

const big3 = big.slice(); for (let k = 0; k < 1000; k++) big3[k * 19] = 'edited ' + k;
t0 = Date.now();
const h1000 = D.hunks(big, big3);
const dt1000 = Date.now() - t0;
check('large diff: 1,000 replaced lines over 20,000 lines are the least changes',
  h1000.length === 1000 && h1000.every((h, i) => h.at === i * 19 && h.del.length === 1 && h.add.length === 1), String(h1000.length));
check('large diff: 1,000 changes apply both ways', applies(big, big3, h1000));
check('large diff: 1,000 changes over 20,000 lines under 6 seconds (' + dt1000 + ' ms)', dt1000 < 6000, String(dt1000));

const other = lines('other ', 20000);
t0 = Date.now();
const ho = D.hunks(big, other);
const dtOther = Date.now() - t0;
check('large diff: completely different 20,000 lines still apply both ways', applies(big, other, ho));
check('large diff: completely different 20,000 lines under 6 seconds (' + dtOther + ' ms)', dtOther < 6000, String(dtOther));

// ---- words on long lines ----
const w700 = Array.from({ length: 700 }, (_, i) => 'word' + (i + 1));
const x700 = w700.join(' '), y700 = w700.map((w, i) => i === 349 ? 'changed' : w).join(' ');
const [wa, wb] = D.words(x700, y700);
const ca = wa.filter(([, c]) => c).map(([t]) => t), cb = wb.filter(([, c]) => c).map(([t]) => t);
check('words: one word changed in 700 words marks only that word',
  wa.length === 1399 && wb.length === 1399 && ca.length === 1 && ca[0] === 'word350' && cb.length === 1 && cb[0] === 'changed',
  JSON.stringify([ca, cb]));

const w3000 = Array.from({ length: 3000 }, (_, i) => 'w' + (i + 1));
const x3000 = w3000.join(' '), y3000 = w3000.map((w, i) => i === 1500 ? 'other' : w).join(' ');
const [w3a, w3b] = D.words(x3000, y3000);
const c3a = w3a.filter(([, c]) => c).map(([t]) => t), c3b = w3b.filter(([, c]) => c).map(([t]) => t);
check('words: one word changed in 3,000 words marks only that word',
  c3a.length === 1 && c3a[0] === 'w1501' && c3b.length === 1 && c3b[0] === 'other', JSON.stringify([c3a, c3b]));

// ---- merge3: dropped and long texts ----
const mc = D.merge3('a\nb\nc', 'a\nX\nc', 'a\nY\nc');
check('merge: dropped holds the side that did not win',
  mc.text === 'a\nX\nc' && mc.conflicts === 1 && mc.dropped.length === 1 && mc.dropped[0].at === 1
  && mc.dropped[0].del.join('\n') === 'b' && mc.dropped[0].add.join('\n') === 'Y', JSON.stringify(mc));
const mt = D.merge3('a\nb\nc', 'a\nX\nc', 'a\nY\nc', 'theirs');
check('merge: dropped follows the side preferred',
  mt.text === 'a\nY\nc' && mt.conflicts === 1 && mt.dropped.length === 1 && mt.dropped[0].at === 1
  && mt.dropped[0].del.join('\n') === 'b' && mt.dropped[0].add.join('\n') === 'X', JSON.stringify(mt));
const mn = D.merge3('a\nb\nc\nd', 'A\nb\nc\nd', 'a\nb\nc\nD');
check('merge: dropped is empty without a conflict', mn.text === 'A\nb\nc\nD' && mn.conflicts === 0 && mn.dropped.length === 0, JSON.stringify(mn));

const multiB = lines('z', 4000), multiM = multiB.slice(), multiT = multiB.slice();
multiM[100] = 'm100'; multiT[100] = 't100'; multiM[3000] = 'm3000'; multiT[3000] = 't3000'; multiM[1500] = 'm1500';
const mm = D.merge3(multiB.join('\n'), multiM.join('\n'), multiT.join('\n'));
const wanted = multiB.slice(); wanted[100] = 'm100'; wanted[1500] = 'm1500'; wanted[3000] = 'm3000';
check('merge: dropped lists each lost change in text order',
  mm.text === wanted.join('\n') && mm.conflicts === 2 && mm.dropped.length === 2
  && mm.dropped[0].at === 100 && mm.dropped[0].add[0] === 't100'
  && mm.dropped[1].at === 3000 && mm.dropped[1].add[0] === 't3000', JSON.stringify(mm.dropped));

const longB = lines('l', 20000), longM = longB.slice(), longT = longB.slice();
longM[100] = 'm100'; longM[9000] = 'm9000'; longT[500] = 't500'; longT[19500] = 't19500';
const longWanted = longB.slice(); longWanted[100] = 'm100'; longWanted[500] = 't500'; longWanted[9000] = 'm9000'; longWanted[19500] = 't19500';
const lm = D.merge3(longB.join('\n'), longM.join('\n'), longT.join('\n'));
check('merge: changes far apart in 20,000 lines are all kept',
  lm.text === longWanted.join('\n') && lm.conflicts === 0 && lm.dropped.length === 0, JSON.stringify({ conflicts: lm.conflicts }));
