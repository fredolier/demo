/* 1.98.0 (docs/design/explorateur.md, task 4.1): the difference between the open document and the assistant's version of
   it, change by change, to accept or refuse each one. Lines are compared (the longest common subsequence, after the
   lines both start and end with are set aside); in a change of as many lines as it replaces, the words that differ
   are marked. Loaded with app.js, used by its assistant panel (assistPropose). */
(() => {
  'use strict';
  const LCS_LIMIT = 4e6; // line pairs compared cell by cell: above, the shortest edit script is searched for
  const MAX_EDITS = 2000; // lines taken out plus put in still searched line by line (1,000 out and 1,000 in)
  /** The edit script of a[sa..sa+n) and b[sb..sb+m), 'e' same, 'd' taken out, 'a' put in; null past maxD edits.
   *  Myers' O(ND) greedy search, with a snapshot of the furthest x per diagonal after each step to walk it back. */
  function myers(a, sa, n, b, sb, m, maxD) {
    const size = 2 * maxD + 3, off = maxD + 1, trace = [];
    const V = new Int32Array(size).fill(-1);
    let D = -1;
    for (let d = 0; d <= maxD && D < 0; d++) {
      for (let k = -d; k <= d; k += 2) {
        let x = -1;
        if (d === 0) x = 0;
        else {
          const p = k - 1, q = k + 1;
          if (p >= -(d - 1) && p <= d - 1 && V[p + off] >= 0 && V[p + off] < n) x = V[p + off] + 1;
          if (q >= -(d - 1) && q <= d - 1 && V[q + off] >= 0 && V[q + off] - q < m && V[q + off] > x) x = V[q + off];
        }
        if (x < 0) { V[k + off] = -1; continue; }
        let y = x - k;
        while (x < n && y < m && a[sa + x] === b[sb + y]) { x++; y++; }
        V[k + off] = x;
        if (x === n && y === m) { D = d; break; }
      }
      trace.push(V.slice());
    }
    if (D < 0) return null;
    const ops = [];
    let x = n, y = m;
    for (let d = D; d >= 0; d--) {
      const v = trace[d], k = x - y;
      let xStart = 0, prevK = 0;
      if (d > 0) {
        const p = k - 1, q = k + 1;
        let fromRight = -1, fromDown = -1;
        if (p >= -(d - 1) && p <= d - 1 && v[p + off] >= 0 && v[p + off] < n) fromRight = v[p + off] + 1;
        if (q >= -(d - 1) && q <= d - 1 && v[q + off] >= 0 && v[q + off] - q < m) fromDown = v[q + off];
        if (fromRight >= fromDown && fromRight >= 0) { xStart = fromRight; prevK = p; } else { xStart = fromDown; prevK = q; }
      }
      const yStart = xStart - k;
      while (x > xStart && y > yStart) { ops.push('e'); x--; y--; }
      if (d > 0) {
        ops.push(prevK === k - 1 ? 'd' : 'a');
        x = v[prevK + off]; y = x - prevK;
      }
    }
    ops.reverse();
    return ops;
  }
  /** a, b: arrays of lines. The changes: { at: index in a, del: lines of a taken out, add: lines of b put in }. */
  function hunks(a, b) {
    let s = 0, ea = a.length, eb = b.length;
    while (s < ea && s < eb && a[s] === b[s]) s++;
    while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
    const n = ea - s, m = eb - s, ops = []; // 'e' same, 'd' taken out, 'a' put in
    if (n * m <= LCS_LIMIT) {
      const w = m + 1, L = new Uint32Array((n + 1) * w);
      for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
        L[i * w + j] = a[s + i] === b[s + j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
      let i = 0, j = 0;
      while (i < n && j < m) {
        if (a[s + i] === b[s + j]) { ops.push('e'); i++; j++; }
        else if (L[(i + 1) * w + j] >= L[i * w + j + 1]) { ops.push('d'); i++; }
        else { ops.push('a'); j++; }
      }
      while (i++ < n) ops.push('d');
      while (j++ < m) ops.push('a');
    } else {
      const found = myers(a, s, n, b, s, m, MAX_EDITS);
      if (found) ops.push(...found);
      else { // too many edits to search: one change for the whole middle, still exact to apply either way
        for (let i = 0; i < n; i++) ops.push('d');
        for (let j = 0; j < m; j++) ops.push('a');
      }
    }
    const out = []; let i = s, j = s, cur = null;
    for (const o of ops) {
      if (o === 'e') { cur = null; i++; j++; continue; }
      if (!cur) { cur = { at: i, del: [], add: [] }; out.push(cur); }
      if (o === 'd') cur.del.push(a[i++]); else cur.add.push(b[j++]);
    }
    return out;
  }
  /** The document with the changes accepted (ok[k] true) put in, the others left as they were. */
  function apply(a, list, ok) {
    const out = []; let i = 0;
    list.forEach((h, k) => {
      while (i < h.at) out.push(a[i++]);
      out.push(...(ok[k] ? h.add : h.del));
      i += h.del.length;
    });
    while (i < a.length) out.push(a[i++]);
    return out;
  }
  /** Two lines cut into words and spaces, each marked same or not: [[text, changed], …] for each side. */
  function words(x, y) {
    const cut = s => s.match(/[\p{L}\p{N}_]+|\s+|[^\p{L}\p{N}_\s]/gu) || [];
    const A = cut(x), B = cut(y);
    const h = hunks(A, B); let i = 0;
    const ra = [], rb = [];
    h.forEach(c => { while (i < c.at) { ra.push([A[i], false]); i++; } c.del.forEach(t => ra.push([t, true])); i += c.del.length; });
    while (i < A.length) ra.push([A[i++], false]);
    // the same for b: walk the same changes from b's side
    let ia = 0, jb = 0;
    h.forEach(c => { const same = c.at - ia; for (let k = 0; k < same; k++) rb.push([B[jb++], false]); c.add.forEach(t => { rb.push([t, true]); jb++; }); ia = c.at + c.del.length; });
    while (jb < B.length) rb.push([B[jb++], false]);
    return [ra, rb];
  }
  /**
   * 1.99.0 (task 4.2): two versions made from the same text merged (a three-way merge, by lines). base: the text both
   * started from; mine, theirs: the two versions. Changes in different places are all kept; where both changed the same
   * lines differently (a conflict), the side `prefer` names wins there, and the other side's changes are in `dropped`.
   * Returns { text, conflicts, dropped }.
   */
  function merge3(base, mine, theirs, prefer = 'mine') {
    const B = base.split('\n');
    const all = [...hunks(B, mine.split('\n')).map(h => ({ ...h, side: 'mine' })), ...hunks(B, theirs.split('\n')).map(h => ({ ...h, side: 'theirs' }))]
      .sort((x, y) => x.at - y.at || x.del.length - y.del.length);
    const end = h => h.at + h.del.length;
    const touch = (x, y) => x.at === y.at || (x.at < end(y) && y.at < end(x)); // the same lines, or inserted at the same place
    const groups = [];
    for (const h of all) { // changes that touch each other, one after the other, make one place
      const g = groups[groups.length - 1];
      if (g && g.some(x => touch(x, h))) g.push(h); else groups.push([h]);
    }
    const keep = [], dropped = []; let conflicts = 0;
    for (const g of groups) {
      const sides = new Set(g.map(h => h.side));
      if (sides.size === 1) { keep.push(...g); continue; }
      const same = g.length === 2 && g[0].at === g[1].at && g[0].del.join('\n') === g[1].del.join('\n') && g[0].add.join('\n') === g[1].add.join('\n');
      if (same) { keep.push(g[0]); continue; } // both made the same change
      conflicts++;
      for (const h of g) {
        if (h.side === prefer) keep.push(h);
        else dropped.push({ at: h.at, del: h.del, add: h.add }); // the losing text stays visible
      }
    }
    keep.sort((x, y) => x.at - y.at);
    dropped.sort((x, y) => x.at - y.at);
    return { text: apply(B, keep, keep.map(() => true)).join('\n'), conflicts, dropped };
  }
  window.TalixioDiff = { hunks, apply, words, merge3 };
})();
