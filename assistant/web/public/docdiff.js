/* 1.98.0 (docs/design/explorateur.md, task 4.1): the difference between the open document and the assistant's version of
   it, change by change, to accept or refuse each one. Lines are compared (the longest common subsequence, after the
   lines both start and end with are set aside); in a change of as many lines as it replaces, the words that differ
   are marked. Loaded with app.js, used by its assistant panel (assistPropose). */
(() => {
  'use strict';
  const DP_CELLS = 4e6; // line pairs the table below can hold; beyond it the shorter search takes over
  const MAX_EDITS = 3000; // lines taken out and put in: the least changes are found up to this many
  const WORK_LIMIT = 3e8; // steps of that search before one change for the whole middle is the safer answer
  const TIME_LIMIT = 4000; // milliseconds spent in that search before it gives way, well inside the six seconds allowed

  /** a, b: arrays of lines. The changes: { at: index in a, del: lines of a taken out, add: lines of b put in }. */
  function hunks(a, b) {
    let s = 0, ea = a.length, eb = b.length;
    while (s < ea && s < eb && a[s] === b[s]) s++;
    while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
    const n = ea - s, m = eb - s;
    // small middles are compared line by line, exactly as before; wide ones by the shortest edit script
    const ops = n * m <= DP_CELLS ? table(a, b, s, n, m) : large(a, b, s, n, m);
    const out = []; let i = s, j = s, cur = null;
    for (const o of ops) {
      if (o === 'e') { cur = null; i++; j++; continue; }
      if (!cur) { cur = { at: i, del: [], add: [] }; out.push(cur); }
      if (o === 'd') cur.del.push(a[i++]); else cur.add.push(b[j++]);
    }
    return out;
  }
  /** The longest common subsequence table, cell by cell: what is compared today. */
  function table(a, b, s, n, m) {
    const ops = [], w = m + 1, L = new Uint32Array((n + 1) * w); // 'e' same, 'd' taken out, 'a' put in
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
    return ops;
  }
  /** Wide middles: lines numbered once so that comparing them is one integer, then the shortest edit script. */
  function large(a, b, s, n, m) {
    const ids = new Map(), A = new Int32Array(n), B = new Int32Array(m);
    let next = 0;
    for (let i = 0; i < n; i++) { const t = a[s + i]; let v = ids.get(t); if (v === undefined) { v = next++; ids.set(t, v); } A[i] = v; }
    for (let j = 0; j < m; j++) { const t = b[s + j]; let v = ids.get(t); if (v === undefined) { v = next++; ids.set(t, v); } B[j] = v; }
    const found = myers(A, B);
    if (found) return found;
    const ops = new Array(n + m); // too many changes to search: one change for the whole middle still applies exactly
    for (let i = 0; i < n; i++) ops[i] = 'd';
    for (let j = 0; j < m; j++) ops[n + j] = 'a';
    return ops;
  }
  /** Myers' greedy shortest edit script, keeping each step's frontier to read the path back; null when it is too long. */
  function myers(A, B) {
    const N = A.length, M = B.length, maxD = Math.min(N + M, MAX_EDITS);
    const size = 2 * maxD + 5, off = maxD + 2, V = new Int32Array(size), trace = [];
    V[off + 1] = 0;
    let found = -1, work = 0;
    const started = Date.now();
    for (let d = 0; d <= maxD && found < 0; d++) {
      if ((d & 31) === 0 && Date.now() - started > TIME_LIMIT) return null;
      for (let k = -d; k <= d; k += 2) {
        const down = k === -d || (k !== d && V[off + k - 1] < V[off + k + 1]);
        let x = down ? V[off + k + 1] : V[off + k - 1] + 1;
        const start = x; let y = x - k;
        while (x < N && y < M && A[x] === B[y]) { x++; y++; }
        V[off + k] = x;
        work += 1 + x - start;
        if (work > WORK_LIMIT) return null;
        if (x >= N && y >= M) { found = d; break; }
      }
      trace.push(V.slice(off - d, off + d + 1));
    }
    if (found < 0) return null;
    let x = N, y = M;
    const rev = [];
    for (let d = found; d > 0; d--) {
      const prev = trace[d - 1], base = d - 1, k = x - y;
      const prevK = k === -d || (k !== d && prev[base + k - 1] < prev[base + k + 1]) ? k + 1 : k - 1;
      const prevX = prev[base + prevK], prevY = prevX - prevK;
      while (x > prevX && y > prevY) { rev.push('e'); x--; y--; }
      if (x === prevX) { rev.push('a'); y--; } else { rev.push('d'); x--; }
    }
    while (x > 0 && y > 0) { rev.push('e'); x--; y--; }
    rev.reverse();
    return rev;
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
   * lines differently (a conflict), the side `prefer` names wins there, and the other side's changes are kept in
   * `dropped` ({ at, del, add }, in the order of the text). Returns { text, conflicts, dropped }.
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
      keep.push(...g.filter(h => h.side === prefer));
      for (const h of g) if (h.side !== prefer) dropped.push({ at: h.at, del: h.del, add: h.add });
    }
    keep.sort((x, y) => x.at - y.at);
    dropped.sort((x, y) => x.at - y.at);
    return { text: apply(B, keep, keep.map(() => true)).join('\n'), conflicts, dropped };
  }
  window.TalixioDiff = { hunks, apply, words, merge3 };
})();
