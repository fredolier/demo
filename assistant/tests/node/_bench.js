// The two 20,000-line performance cases of docdiff-long.test.js, kept apart: they build 20,000-line texts.
'use strict';
const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const lines = n => Array.from({ length: n }, (_, i) => 'line ' + i);

module.exports = (D, check) => {
  // 1. 200 changes spread over 20,000 lines: under 2 seconds.
  const base = lines(20000), b = base.slice();
  for (let k = 0; k < 200; k++) b[50 + k * 99] = 'changed ' + k;
  const t0 = Date.now(), h = D.hunks(base, b), ms = Date.now() - t0;
  check('long text: 20,000 lines, 200 changes spread under 2 seconds', ms < 2000 && h.length === 200, ms + 'ms, ' + h.length + ' changes');
  check('long text: 200 changes apply both ways', eq(D.apply(base, h, h.map(() => true)), b) && eq(D.apply(base, h, h.map(() => false)), base));

  // 2. Two unrelated 20,000-line texts: under 6 seconds, under 500 MB.
  const a = lines(20000), c = a.map((_, i) => 'entirely different ' + i);
  const t1 = Date.now(), h2 = D.hunks(a, c), ms2 = Date.now() - t1;
  const mb = process.memoryUsage().rss / (1024 * 1024);
  check('long text: two unrelated 20,000-line texts under 6 seconds', ms2 < 6000, ms2 + 'ms');
  check('long text: never more than 500 MB of memory', mb < 500, Math.round(mb) + 'MB');
  check('long text: unrelated texts still apply both ways', eq(D.apply(a, h2, h2.map(() => true)), c) && eq(D.apply(a, h2, h2.map(() => false)), a));
};
