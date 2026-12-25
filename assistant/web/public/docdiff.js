/* 1.98.0 (docs/design/explorateur.md, task 4.1): the difference between the open document and the assistant's version of
   it, change by change, to accept or refuse each one. Lines are compared (the longest common subsequence, after the
   lines both start and end with are set aside); in a change of as many lines as it replaces, the words that differ
   are marked. Loaded with app.js, used by its assistant panel (assistPropose). */
(() => {
  'use strict';
  const LINE_CELL_LIMIT = 4e6, SHORT_EDIT_LIMIT = 2000; // 1,000 lines taken out and as many put in
  /**
   * Myers' shortest edit script, for a long middle with few changes. The trace is capped so an arbitrary pair falls
   * back to one coarse change instead of consuming the page's memory. null means that the cap was reached.
   */
  function shortDiff(a, b, s, n, m) {
    const limit = Math.min(SHORT_EDIT_LIMIT, n + m), offset = limit + 1, v = new Int32Array(2 * limit + 3), trace = [];
    v[offset + 1] = 0;
    for (let d = 0; d <= limit; d++) {
      trace.push(v.slice());
      for (let k = -d; k <= d; k += 2) {
        let x = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]) ? v[offset + k + 1] : v[offset + k - 1] + 1;
        let y = x - k;
        while (x < n && y < m && a[s + x] === b[s + y]) { x++; y++; }
        v[offset + k] = x;
        if (x < n || y < m) continue;
        const ops = []; let xx = n, yy = m;
        for (let back = d; back > 0; back--) {
          const previous = trace[back], k0 = xx - yy;
          const before = k0 === -back || (k0 !== back && previous[offset + k0 - 1] < previous[offset + k0 + 1]) ? k0 + 1 : k0 - 1;
          const px = previous[offset + before], py = px - before;
          while (xx > px && yy > py) { ops.push('e'); xx--; yy--; }
          if (xx === px) { ops.push('a'); yy--; } else { ops.push('d'); xx--; }
        }
        while (xx > 0 && yy > 0) { ops.push('e'); xx--; yy--; }
        return ops.reverse();
      }
    }
    return null;
  }
  /** a, b: arrays of lines. The changes: { at: index in a, del: lines of a taken out, add: lines of b put in }. */
  function hunks(a, b) {
    let s = 0, ea = a.length, eb = b.length;
    while (s < ea && s < eb && a[s] === b[s]) s++;
    while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
    const n = ea - s, m = eb - s; let ops = []; // 'e' same, 'd' taken out, 'a' put in
    if (n * m > LINE_CELL_LIMIT) {
      const short = shortDiff(a, b, s, n, m);
      if (short) ops = short;
      else { // too many changes for the short script: one coarse change still applies both ways
        for (let i = 0; i < n; i++) ops.push('d');
        for (let j = 0; j < m; j++) ops.push('a');
      }
    } else {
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
   * lines differently (a conflict), the side `prefer` names wins there. Returns { text, conflicts, dropped }, where dropped
   * holds the losing changes, so that accepting the merge never makes a person's edit disappear silently.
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
      dropped.push(...g.filter(h => h.side !== prefer).map(h => ({ at: h.at, del: h.del, add: h.add })));
      keep.push(...g.filter(h => h.side === prefer));
    }
    keep.sort((x, y) => x.at - y.at);
    return { text: apply(B, keep, keep.map(() => true)).join('\n'), conflicts, dropped };
  }
  window.TalixioDiff = { hunks, apply, words, merge3 };
})();
