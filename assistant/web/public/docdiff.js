/* 1.98.0 (docs/design/explorateur.md, task 4.1): the difference between the open document and the assistant's version of
   it, change by change, to accept or refuse each one. Lines are compared (the longest common subsequence, after the
   lines both start and end with are set aside); in a change of as many lines as it replaces, the words that differ
   are marked. Loaded with app.js, used by its assistant panel (assistPropose). */
(() => {
  'use strict';
  const MAX_EDITS = 2400; // lines taken out plus put in that Myers' method looks for (memory: MAX_EDITS² / 2 numbers)
  /**
   * Myers' O(ND) method on the lines a[a0..a1), b[b0..b1) (as numbers): marks the lines taken out and put in, in `del` and
   * `add`, for the fewest possible. False, and nothing marked, when more than MAX_EDITS would be needed.
   */
  function myers(A, B, a0, a1, b0, b1, del, add) {
    while (a0 < a1 && b0 < b1 && A[a0] === B[b0]) { a0++; b0++; }
    while (a1 > a0 && b1 > b0 && A[a1 - 1] === B[b1 - 1]) { a1--; b1--; }
    const n = a1 - a0, m = b1 - b0;
    if (n === 0 || m === 0) { for (let i = a0; i < a1; i++) del[i] = 1; for (let j = b0; j < b1; j++) add[j] = 1; return true; }
    const max = Math.min(n + m, MAX_EDITS), off = max + 1, V = new Int32Array(2 * max + 3), trace = [];
    for (let d = 0; d <= max; d++) {
      for (let k = -d; k <= d; k += 2) {
        let x = (k === -d || (k !== d && V[off + k - 1] < V[off + k + 1])) ? V[off + k + 1] : V[off + k - 1] + 1, y = x - k;
        while (x < n && y < m && A[a0 + x] === B[b0 + y]) { x++; y++; }
        V[off + k] = x;
        if (x >= n && y >= m) {
          x = n; y = m;
          for (let e = d; e >= 1; e--) {
            const P = trace[e - 1], q = x - y, o = e - 1;
            const pk = (q === -e || (q !== e && P[q - 1 + o] < P[q + 1 + o])) ? q + 1 : q - 1;
            const px = P[pk + o], py = px - pk;
            if (pk === q + 1) add[b0 + py] = 1; else del[a0 + px] = 1;
            x = px; y = py;
          }
          return true;
        }
      }
      trace.push(V.slice(off - d, off + d + 1));
    }
    return false;
  }
  /** Marks for the middle part a[s..s+n), b[s..s+m): Myers' method; when too far apart, cut at the lines found once on each side. */
  function long(a, b, s, n, m) {
    const ids = new Map(), id = t => { let v = ids.get(t); if (v === undefined) ids.set(t, v = ids.size); return v; };
    const A = new Int32Array(n), B = new Int32Array(m);
    for (let i = 0; i < n; i++) A[i] = id(a[s + i]);
    for (let j = 0; j < m; j++) B[j] = id(b[s + j]);
    const del = new Uint8Array(n), add = new Uint8Array(m);
    if (myers(A, B, 0, n, 0, m, del, add)) return { del, add };
    const ca = new Int32Array(ids.size), cb = new Int32Array(ids.size), pos = new Int32Array(ids.size);
    for (let i = 0; i < n; i++) ca[A[i]]++;
    for (let j = 0; j < m; j++) { cb[B[j]]++; pos[B[j]] = j; }
    const cand = []; // [i, j] of the lines that are once in a and once in b
    for (let i = 0; i < n; i++) if (ca[A[i]] === 1 && cb[A[i]] === 1) cand.push([i, pos[A[i]]]);
    const tails = [], from = new Array(cand.length); // the longest run of candidates growing in both texts
    for (let c = 0; c < cand.length; c++) {
      let lo = 0, hi = tails.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cand[tails[mid]][1] < cand[c][1]) lo = mid + 1; else hi = mid; }
      from[c] = lo ? tails[lo - 1] : -1; tails[lo] = c;
    }
    const anchors = [];
    for (let c = tails.length ? tails[tails.length - 1] : -1; c >= 0; c = from[c]) anchors.push(cand[c]);
    anchors.reverse(); anchors.push([n, m]);
    let pi = 0, pj = 0;
    for (const [ai, aj] of anchors) {
      if (!myers(A, B, pi, ai, pj, aj, del, add)) { for (let i = pi; i < ai; i++) del[i] = 1; for (let j = pj; j < aj; j++) add[j] = 1; }
      pi = ai + 1; pj = aj + 1;
    }
    return { del, add };
  }
  /** a, b: arrays of lines. The changes: { at: index in a, del: lines of a taken out, add: lines of b put in }. */
  function hunks(a, b) {
    let s = 0, ea = a.length, eb = b.length;
    while (s < ea && s < eb && a[s] === b[s]) s++;
    while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
    const n = ea - s, m = eb - s, ops = []; // 'e' same, 'd' taken out, 'a' put in
    if (n * m > 4e6) { // too long for the table: the shortest script by Myers' method, coarser only past MAX_EDITS
      const marks = long(a, b, s, n, m);
      let i = 0, j = 0;
      while (i < n || j < m) {
        if (i < n && marks.del[i]) { ops.push('d'); i++; } else if (j < m && marks.add[j]) { ops.push('a'); j++; } else { ops.push('e'); i++; j++; }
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
   * lines differently (a conflict), the side `prefer` names wins there. Returns { text, conflicts, dropped }: dropped
   * holds the changes of the side that lost, { at, del, add } as hunks gives them.
   */
  function merge3(base, mine, theirs, prefer = 'mine') {
    const B = base.split('\n');
    const all = [...hunks(B, mine.split('\n')).map(h => ({ ...h, side: 'mine' })), ...hunks(B, theirs.split('\n')).map(h => ({ ...h, side: 'theirs' }))]
      .sort((x, y) => x.at - y.at || x.del.length - y.del.length);
    const groups = []; // changes that touch each other (the same lines, or inserted at the same place) make one place
    let reach = 0, last = -1; // the end of the lines the open group changes, the place of its last change
    for (const h of all) {
      if (groups.length && (h.at < reach || h.at === last)) groups[groups.length - 1].push(h); else { groups.push([h]); reach = 0; }
      reach = Math.max(reach, h.at + h.del.length); last = h.at;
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
    const bare = ({ at, del, add }) => ({ at, del, add });
    dropped.sort((x, y) => x.at - y.at);
    return { text: apply(B, keep, keep.map(() => true)).join('\n'), conflicts, dropped: dropped.map(bare) };
  }
  window.TalixioDiff = { hunks, apply, words, merge3 };
})();
