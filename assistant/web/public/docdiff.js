/* 1.98.0 (docs/design/explorateur.md, task 4.1): the difference between the open document and the assistant's version of
   it, change by change, to accept or refuse each one. Lines are compared (the longest common subsequence, after the
   lines both start and end with are set aside); in a change of as many lines as it replaces, the words that differ
   are marked. Loaded with app.js, used by its assistant panel (assistPropose). */
(() => {
  'use strict';
  /** The shortest list of lines taken out and put in (Myers, O(N·D)) between a[s..s+n) and b[s..s+m); in reverse order,
      or null when more than maxD lines would change. */
  function shortest(a, b, s, n, m, maxD) {
    const ids = new Map(), id = x => { let v = ids.get(x); if (v === undefined) ids.set(x, v = ids.size); return v; };
    const A = new Int32Array(n), B = new Int32Array(m);
    for (let i = 0; i < n; i++) A[i] = id(a[s + i]);
    for (let j = 0; j < m; j++) B[j] = id(b[s + j]);
    const off = maxD + 1, V = new Int32Array(2 * maxD + 3), trace = []; let found = -1;
    for (let d = 0; d <= maxD && found < 0; d++) {
      trace.push(V.slice(off - d, off + d + 1));
      for (let k = -d; k <= d; k += 2) {
        let x = k === -d || (k !== d && V[off + k - 1] < V[off + k + 1]) ? V[off + k + 1] : V[off + k - 1] + 1, y = x - k;
        while (x < n && y < m && A[x] === B[y]) { x++; y++; }
        V[off + k] = x;
        if (x >= n && y >= m) { found = d; break; }
      }
    }
    if (found < 0) return null;
    const r = []; let x = n, y = m;
    for (let d = found; d > 0; d--) {
      const sv = trace[d], k = x - y, down = k === -d || (k !== d && sv[k - 1 + d] < sv[k + 1 + d]);
      const pk = down ? k + 1 : k - 1, px = sv[pk + d], py = px - pk, mx = down ? px : px + 1;
      while (x > mx) { r.push('e'); x--; }
      r.push(down ? 'a' : 'd'); x = px; y = py;
    }
    while (x > 0) { r.push('e'); x--; }
    return r;
  }
  /** a, b: arrays of lines. The changes: { at: index in a, del: lines of a taken out, add: lines of b put in }. */
  function hunks(a, b) {
    let s = 0, ea = a.length, eb = b.length;
    while (s < ea && s < eb && a[s] === b[s]) s++;
    while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
    const n = ea - s, m = eb - s, ops = []; // 'e' same, 'd' taken out, 'a' put in
    if (n * m > 4e6) { // too long for the table: the shortest script (Myers), or one change for the middle if it is long
      const r = n && m ? shortest(a, b, s, n, m, 1000) : null;
      if (r) for (let q = r.length - 1; q >= 0; q--) ops.push(r[q]);
      else {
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
   * lines differently (a conflict), the side `prefer` names wins there. Returns { text, conflicts, dropped } (dropped: the changes of the side that lost, as hunks gives them).
   */
  function merge3(base, mine, theirs, prefer = 'mine') {
    const B = base.split('\n');
    const all = [...hunks(B, mine.split('\n')).map(h => ({ ...h, side: 'mine' })), ...hunks(B, theirs.split('\n')).map(h => ({ ...h, side: 'theirs' }))]
      .sort((x, y) => x.at - y.at || x.del.length - y.del.length);
    const end = h => h.at + h.del.length;
    const groups = [];
    let reach = 0; // the end of the farthest change of the last place
    for (const h of all) { // changes that touch each other, one after the other, make one place
      const g = groups[groups.length - 1];
      if (g && (h.at === g[g.length - 1].at || h.at < reach)) { g.push(h); reach = Math.max(reach, end(h)); }
      else { groups.push([h]); reach = end(h); }
    }
    const keep = [], dropped = []; let conflicts = 0;
    for (const g of groups) {
      const sides = new Set(g.map(h => h.side));
      if (sides.size === 1) { keep.push(...g); continue; }
      const same = g.length === 2 && g[0].at === g[1].at && g[0].del.join('\n') === g[1].del.join('\n') && g[0].add.join('\n') === g[1].add.join('\n');
      if (same) { keep.push(g[0]); continue; } // both made the same change
      conflicts++;
      keep.push(...g.filter(h => h.side === prefer));
      dropped.push(...g.filter(h => h.side !== prefer));
    }
    keep.sort((x, y) => x.at - y.at);
    dropped.sort((x, y) => x.at - y.at);
    return { text: apply(B, keep, keep.map(() => true)).join('\n'), conflicts, dropped: dropped.map(({ at, del, add }) => ({ at, del, add })) };
  }
  window.TalixioDiff = { hunks, apply, words, merge3 };
})();
