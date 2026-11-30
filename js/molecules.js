/* Gerador procedural de moléculas (ball-and-stick, coordenadas em Å aproximadas).
   Esteroides e aminas: esqueleto real com heteroátomos, H de OH/NH e de metilas explícitos.
   Peptídeos: sequências reais onde são curtas; proteínas grandes em representação esquemática. */
(function () {
  class Mol {
    constructor() { this.atoms = []; this.bonds = []; this.rings = []; }
    a(e, x, y, z = 0) { this.atoms.push({ e, p: [x, y, z] }); return this.atoms.length - 1; }
    b(i, j, o = 1) { this.bonds.push([i, j, o]); return this; }
    p(i) { return this.atoms[i].p; }
    // novo átomo a partir de i, na direção d (normalizada aqui), distância L
    from(i, e, d, L = 1.45, o = 1) {
      const n = Math.hypot(...d) || 1, q = this.p(i);
      const k = this.a(e, q[0] + d[0] / n * L, q[1] + d[1] / n * L, q[2] + d[2] / n * L);
      this.b(i, k, o); return k;
    }
    H(i, d) { return this.from(i, 'H', d, 1.0); }
    methyl(i, d) { // CH3 com 3 H em leque
      const c = this.from(i, 'C', d, 1.5), n = norm(d), u = perp(n), v = cross(n, u);
      for (let k = 0; k < 3; k++) { const t = k * 2.094; this.H(c, add(scale(n, 0.35), add(scale(u, Math.cos(t)), scale(v, Math.sin(t))))); }
      return c;
    }
    center() {
      const c = [0, 0, 0]; this.atoms.forEach(a => { c[0] += a.p[0]; c[1] += a.p[1]; c[2] += a.p[2]; });
      c.forEach((_, i) => c[i] /= this.atoms.length);
      let r = 0; this.atoms.forEach(a => { a.p = [a.p[0] - c[0], a.p[1] - c[1], a.p[2] - c[2]]; r = Math.max(r, Math.hypot(...a.p)); });
      this.radius = r; return this;
    }
  }
  const norm = d => { const n = Math.hypot(...d) || 1; return d.map(x => x / n); };
  const add = (a, b) => a.map((x, i) => x + b[i]);
  const sub = (a, b) => a.map((x, i) => x - b[i]);
  const scale = (a, s) => a.map(x => x * s);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const perp = n => norm(Math.abs(n[2]) < 0.9 ? cross(n, [0, 0, 1]) : cross(n, [1, 0, 0]));
  const out = (m, i, c) => sub(m.p(i), c); // direção para fora de um centro

  /* ---------- Esteroides: núcleo ciclopentanoperidrofenantreno ---------- */
  function steroid(opt) {
    const m = new Mol(), s = 1.45, h = Math.sqrt(3) * s / 2;
    const P = {
      1: [0, s], 2: [-h, s / 2], 3: [-h, -s / 2], 4: [0, -s], 5: [h, -s / 2], 10: [h, s / 2],
      6: [2 * h, -s], 7: [3 * h, -s / 2], 8: [3 * h, s / 2], 9: [2 * h, s],
      14: [4 * h, s], 13: [4 * h, 2 * s], 12: [3 * h, 2.5 * s], 11: [2 * h, 2 * s],
    };
    const dc = [4 * h + 0.998, 1.5 * s], R = 1.2334, ang = d => [dc[0] + R * Math.cos(d * Math.PI / 180), dc[1] + R * Math.sin(d * Math.PI / 180)];
    P[17] = ang(72); P[16] = ang(0); P[15] = ang(-72);
    const C = {};
    Object.entries(P).forEach(([k, [x, y]]) => { C[k] = m.a('C', x, y, ((+k) % 2 ? 0.1 : -0.1)); });
    const ringBonds = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 10], [10, 1], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [9, 11], [11, 12], [12, 13], [13, 14], [14, 8], [13, 17], [17, 16], [16, 15], [15, 14]];
    const dbl = new Set((opt.double || []).map(p => p.join('-')));
    ringBonds.forEach(([a, b]) => m.b(C[a], C[b], dbl.has(a + '-' + b) || dbl.has(b + '-' + a) ? 2 : 1));
    // anéis A, B, C (6) e D (5) do ciclopentanoperidrofenantreno
    [[1, 2, 3, 4, 5, 10], [5, 6, 7, 8, 9, 10], [8, 9, 11, 12, 13, 14], [13, 14, 15, 16, 17]].forEach(r => m.rings.push({ ids: r.map(k => C[k]), kind: opt.aromaticA && r[0] === 1 ? 'aro' : 'ster' }));
    const cA = [0, 0, 0], cC = [3 * h, 1.5 * s, 0], cD = [dc[0], dc[1], 0];
    // C3: cetona ou OH
    if (opt.c3 === 'O=') m.from(C[3], 'O', out(m, C[3], cA), 1.25, 2);
    if (opt.c3 === 'OH') { const o = m.from(C[3], 'O', out(m, C[3], cA), 1.4); m.H(o, [-0.3, -1, 0]); }
    // metilas angulares C18 e C19 (β, para cima)
    let c18 = null;
    if (opt.c18 === 'CHO') { c18 = m.from(C[13], 'C', [0.15, 0.25, 1], 1.5); m.from(c18, 'O', [0.6, 0.4, 0.5], 1.22, 2); m.H(c18, [-0.6, 0.2, 0.6]); }
    else c18 = m.methyl(C[13], [0.15, 0.25, 1]);
    if (opt.c19 !== false) m.methyl(C[10], [0.1, 0.2, 1]);
    // C11-OH
    if (opt.c11) { const o = m.from(C[11], 'O', add(out(m, C[11], cC), [0, 0, 0.9]), 1.42); m.H(o, [-0.5, 0.3, 0.6]); }
    const d17 = norm(out(m, C[17], cD));
    if (opt.c17 === 'OH') { const o = m.from(C[17], 'O', add(d17, [0, 0, 0.5]), 1.42); m.H(o, [0.8, 0.4, 0.4]); }
    if (opt.c17 === 'side') { // C20(=O)–C21
      const c20 = m.from(C[17], 'C', add(d17, [0, 0, 0.35]), 1.52);
      m.from(c20, 'O', [1, -0.2, 0.3], 1.22, 2);
      if (opt.c21 === 'OH') { const c21 = m.from(c20, 'C', [-0.2, 1, 0], 1.52); m.H(c21, [-0.7, 0.4, 0.6]); m.H(c21, [-0.7, 0.4, -0.6]); const o = m.from(c21, 'O', [0.9, 0.6, 0], 1.42); m.H(o, [0.6, 0.8, 0]); }
      else m.methyl(c20, [-0.2, 1, 0]);
      if (opt.c17a) { const o = m.from(C[17], 'O', [0.3, 0.2, -1], 1.42); m.H(o, [0.6, 0, -0.6]); }
    }
    return m.center();
  }

  /* ---------- Anel aromático ---------- */
  function ring(m, cx, cy, s = 1.39, plane = 'xy', cz = 0) {
    const ids = [];
    for (let k = 0; k < 6; k++) {
      const t = (90 - 60 * k) * Math.PI / 180, u = s * Math.cos(t), v = s * Math.sin(t);
      ids.push(plane === 'xy' ? m.a('C', cx + u, cy + v, cz) : m.a('C', cx, cy + v, cz + u));
    }
    for (let k = 0; k < 6; k++) m.b(ids[k], ids[(k + 1) % 6], k % 2 ? 1 : 2);
    m.rings.push({ ids, kind: 'aro' });
    return ids;
  }

  function catecholamine(methyl) {
    const m = new Mol(), r = ring(m, 0, 0), c = [0, 0, 0];
    [3, 4].forEach(k => { const o = m.from(r[k], 'O', out(m, r[k], c), 1.36); m.H(o, add(out(m, r[k], c), [0, 0, 0.6])); });
    [0, 2, 5].forEach(k => m.H(r[k], out(m, r[k], c)));
    const cb = m.from(r[1], 'C', [1, 0.55, 0], 1.51);
    const ob = m.from(cb, 'O', [0.2, 1, 0.4], 1.42); m.H(ob, [0.6, 0.6, 0]); m.H(cb, [0, -0.4, -1]);
    const ca = m.from(cb, 'C', [1, -0.55, 0], 1.53); m.H(ca, [0, 0.3, 1]); m.H(ca, [0, -0.8, -0.6]);
    const n = m.from(ca, 'N', [1, 0.55, 0], 1.47); m.H(n, [0.1, 0.6, 0.9]);
    if (methyl) m.methyl(n, [1, -0.55, 0]); else m.H(n, [0.6, -0.7, -0.3]);
    return m.center();
  }

  function thyronine(nI) { // T3 (3 I) ou T4 (4 I)
    const m = new Mol(), A = ring(m, 0, 0), cA = [0, 0, 0];
    [2, 4].forEach(k => m.from(A[k], 'I', out(m, A[k], cA), 2.1));
    [1, 5].forEach(k => m.H(A[k], out(m, A[k], cA)));
    const o = m.from(A[3], 'O', [0, -1, 0], 1.38);
    const cy = m.p(o)[1] - 1.39 * 2 - 0.2;
    const B = ring(m, 0, cy, 1.39, 'yz', 0); // anel externo girado 90°
    m.b(o, B[0]);
    const cB = [0, cy, 0];
    m.from(B[2], 'I', out(m, B[2], cB), 2.1);
    if (nI === 4) m.from(B[4], 'I', out(m, B[4], cB), 2.1); else m.H(B[4], out(m, B[4], cB));
    [1, 5].forEach(k => m.H(B[k], out(m, B[k], cB)));
    const oh = m.from(B[3], 'O', [0, -1, 0], 1.36); m.H(oh, [0, -0.5, 0.8]);
    // cadeia da alanina: CH2–CH(NH2)–COOH
    const cb = m.from(A[0], 'C', [0, 1, 0], 1.51); m.H(cb, [0.8, 0.3, 0.5]); m.H(cb, [-0.8, 0.3, 0.5]);
    const ca = m.from(cb, 'C', [0.85, 0.5, -0.2], 1.53); m.H(ca, [0, 0.2, -1]);
    const n = m.from(ca, 'N', [0, 1, 0.4], 1.47); m.H(n, [-0.8, 0.4, 0.3]); m.H(n, [0.6, 0.5, 0.6]);
    const cc = m.from(ca, 'C', [1, -0.4, 0], 1.52); m.from(cc, 'O', [0.6, -0.8, 0], 1.21, 2);
    const oo = m.from(cc, 'O', [0.8, 0.6, 0], 1.33); m.H(oo, [0.8, 0.3, 0]);
    return m.center();
  }

  /* ---------- Peptídeos ---------- */
  const SIDE = { G: '', A: 'C', S: 'CO', C: 'CS', T: 'CO', V: 'CC', L: 'CCC', I: 'CCC', M: 'CCSC', P: 'CC', K: 'CCCCN', R: 'CCCNCN', D: 'CCO', E: 'CCCO', N: 'CCN', Q: 'CCCN', F: 'Cr', Y: 'Cro', W: 'Cr', H: 'Ch' };
  function sidechain(m, ca, dir, aa) {
    const code = SIDE[aa] || 'C'; let prev = ca, d = dir, last = null;
    for (let k = 0; k < code.length; k++) {
      const ch = code[k];
      if (ch === 'r' || ch === 'h') { // anel aromático (6) ou imidazol (5, com N)
        const n = norm(d), u = perp(n), c0 = add(m.p(prev), scale(n, 1.5 + 1.39)), ids = [];
        const sides = ch === 'r' ? 6 : 5, R = ch === 'r' ? 1.39 : 1.2;
        for (let j = 0; j < sides; j++) {
          const t = Math.PI + j * 2 * Math.PI / sides; const p = add(c0, add(scale(n, R * Math.cos(t)), scale(u, R * Math.sin(t))));
          ids.push(m.a(ch === 'h' && (j === 2 || j === 4) ? 'N' : 'C', ...p));
        }
        for (let j = 0; j < sides; j++) m.b(ids[j], ids[(j + 1) % sides], j % 2 ? 2 : 1);
        m.b(prev, ids[0]); last = ids[3 % sides];
        if (code[k + 1] === 'o') { const o = m.from(ids[3], 'O', n, 1.36); m.H(o, n); k++; }
        break;
      }
      const e = ch === 'C' ? 'C' : ch;
      const zig = k % 2 ? perp(norm(d)) : scale(perp(norm(d)), -1);
      const nd = add(norm(dir), scale(zig, 0.45));
      const isEnd = k === code.length - 1;
      prev = m.from(prev, e, nd, e === 'S' ? 1.82 : 1.5, isEnd && e === 'O' && (aa === 'D' || aa === 'E') ? 2 : 1);
      last = prev;
    }
    return last;
  }
  // hélice α: 3,6 resíduos por volta, 1,5 Å de subida por resíduo
  function helix(m, seq, origin = [0, 0, 0], axis = [0, 1, 0], phase = 0, store) {
    const ax = norm(axis), u = perp(ax), v = cross(ax, u), res = [];
    let prevC = null;
    for (let i = 0; i < seq.length; i++) {
      const at = (off, r) => { const t = phase + (i + off) * 100 * Math.PI / 180; return add(origin, add(scale(ax, (i + off) * 1.5), add(scale(u, r * Math.cos(t)), scale(v, r * Math.sin(t))))); };
      const N = m.a('N', ...at(-0.33, 1.6)), CA = m.a('C', ...at(0, 2.3)), C = m.a('C', ...at(0.33, 1.65));
      m.b(N, CA); m.b(CA, C); if (prevC !== null) m.b(prevC, N);
      const radial = sub(m.p(C), add(origin, scale(ax, (i + 0.33) * 1.5)));
      m.from(C, 'O', add(norm(radial), scale(ax, 0.9)), 1.23, 2);
      const rd = sub(m.p(CA), add(origin, scale(ax, i * 1.5)));
      const end = sidechain(m, CA, rd, seq[i]);
      res.push({ aa: seq[i], CA, end }); prevC = C;
    }
    if (store) store.push(res);
    return res;
  }
  function ssBond(m, r1, r2) { if (r1.end != null && r2.end != null) m.b(r1.end, r2.end, 1); }
  function cyclicNonapeptide(seq) { // oxitocina / ADH: anel Cys1–Cys6 + cauda 7–9
    const m = new Mol(), res = []; let prevC = null; const R = 4.2;
    for (let i = 0; i < seq.length; i++) {
      let pos;
      if (i < 6) { const t = i * 2 * Math.PI / 6.6; pos = k => [R * Math.cos(t + k * 0.28), R * Math.sin(t + k * 0.28), (i % 2 ? 0.5 : -0.5)]; }
      else { const j = i - 5; pos = k => [R + 1.2 + (j + k * 0.33) * 2.6, -1.5 - (j % 2) * 1.2, 0.6]; }
      const N = m.a('N', ...pos(-1)), CA = m.a('C', ...pos(0)), C = m.a('C', ...pos(1));
      m.b(N, CA); m.b(CA, C); if (prevC !== null) m.b(prevC, N);
      m.from(C, 'O', [0, 0, i % 2 ? -1 : 1], 1.23, 2);
      const dir = i < 6 ? [Math.cos(i * 0.95) * 0.3, Math.sin(i * 0.95) * 0.3, 1] : [0.2, -1, 0.3];
      const end = sidechain(m, CA, i === 0 || i === 5 ? [-Math.cos(i * 0.95), -Math.sin(i * 0.95), 1.2] : dir, seq[i]);
      res.push({ aa: seq[i], end }); prevC = C;
    }
    m.from(prevC, 'N', [1, 0, 0], 1.33); // C-terminal amidado (Gly-NH2)
    ssBond(m, res[0], res[5]);
    return m.center();
  }
  function insulin() {
    const m = new Mol(), A = helix(m, 'GIVEQCCTSICSLYQLENYCN', [-5, -14, 0], [0, 1, 0]), B = helix(m, 'FVNQHLCGSHLVEALYLVCGERGFFYTPKT', [5, -22, 0], [0, 1, 0], 1.2);
    ssBond(m, A[5], A[10]); ssBond(m, A[6], B[6]); ssBond(m, A[19], B[18]); // A6–A11, A7–B7, A20–B19
    return m.center();
  }
  function bundle(n, len, seed) { // proteína globular esquemática (feixe de hélices)
    const m = new Mol(), aa = 'LKAEELLRKAEELLKQSVEALLRDFEKLY';
    for (let h = 0; h < n; h++) {
      const t = h * 2 * Math.PI / n, seq = Array.from({ length: len }, (_, i) => aa[(i * 7 + h * 5 + seed) % aa.length]).join('');
      helix(m, seq, [7 * Math.cos(t), (h % 2 ? 1 : -1) * len * 0.75, 7 * Math.sin(t)], [0, h % 2 ? -1 : 1, 0], t);
    }
    return m.center();
  }
  function glycoprotein(seed) { // subunidades α e β + glicano
    const m = new Mol();
    helix(m, 'APDVQDCPECTLQENPFFSQPGAPIL', [-5, -18, 0], [0, 1, 0]);
    helix(m, 'SKKTMLVQKNVTSESTCCVAKSYNRV', [5, 18, 0], [0, -1, 0], 2);
    // glicano: dois anéis de açúcar (C5O) ligados
    for (let g = 0; g < 2; g++) {
      const c0 = [-9, 4 + g * 4.2, 3], ids = [];
      for (let j = 0; j < 6; j++) { const t = j * Math.PI / 3; ids.push(m.a(j === 0 ? 'O' : 'C', c0[0] + 1.4 * Math.cos(t), c0[1] + 1.4 * Math.sin(t), c0[2] + (j % 2 ? 0.3 : -0.3))); }
      for (let j = 0; j < 6; j++) m.b(ids[j], ids[(j + 1) % 6]);
      [1, 2, 4].forEach(j => { const o = m.from(ids[j], 'O', [Math.cos(j * Math.PI / 3), Math.sin(j * Math.PI / 3), 0.4], 1.42); m.H(o, [0.5, 0.5, 0.5]); });
      m.glyc = ids;
    }
    return m.center();
  }
  const linear = seq => { const m = new Mol(); helix(m, seq); return m.center(); };

  const builders = {
    cortisol: () => steroid({ c3: 'O=', double: [[4, 5]], c11: true, c17: 'side', c21: 'OH', c17a: true }),
    aldosterona: () => steroid({ c3: 'O=', double: [[4, 5]], c11: true, c18: 'CHO', c17: 'side', c21: 'OH' }),
    testosterona: () => steroid({ c3: 'O=', double: [[4, 5]], c17: 'OH' }),
    progesterona: () => steroid({ c3: 'O=', double: [[4, 5]], c17: 'side' }),
    estradiol: () => steroid({ c3: 'OH', double: [[1, 2], [3, 4], [5, 10]], c19: false, c17: 'OH', aromaticA: true }),
    adrenalina: () => catecholamine(true),
    noradrenalina: () => catecholamine(false),
    t4: () => thyronine(4), t3: () => thyronine(3),
    insulina: insulin,
    glucagon: () => linear('HSQGTFTSDYSKYLDSRRAQDFVQWLMNT'),
    calcitonina: () => { const m = new Mol(), r = helix(m, 'CGNLSTCMLGTYTQDFNKFHTFPQTAIGVGAP'); ssBond(m, r[0], r[6]); return m.center(); },
    pth: () => linear('SVSEIQLMHNLGKHLNSMERVEWLRKKLQDVHNF'),
    acth: () => linear('SYSMEHFRWGKPVGKKRRPVKVYPNGAEDESAEAFPLEF'),
    ocitocina: () => cyclicNonapeptide('CYIQNCPLG'),
    adh: () => cyclicNonapeptide('CYFQNCPRG'),
    gh: () => bundle(4, 12, 1), prolactina: () => bundle(4, 12, 4),
    tsh: () => glycoprotein(1), fsh: () => glycoprotein(2), lh: () => glycoprotein(3),
  };
  const notes = {
    insulina: 'Cadeias A (21 aa) e B (30 aa) com as 3 pontes dissulfeto reais (amarelo).',
    ocitocina: 'Nonapeptídeo cíclico com ponte S–S entre Cys1 e Cys6.', adh: 'Nonapeptídeo cíclico com ponte S–S entre Cys1 e Cys6.',
    glucagon: 'Sequência real de 29 aminoácidos em hélice α.', calcitonina: 'Sequência humana de 32 aa, ponte S–S Cys1–Cys7.',
    acth: 'Sequência real de 39 aminoácidos.', pth: 'Fragmento ativo 1–34 do PTH (84 aa).',
    gh: 'Representação esquemática do feixe de 4 hélices (proteína de 191 aa).', prolactina: 'Representação esquemática do feixe de 4 hélices (199 aa).',
    tsh: 'Esquema: subunidades α e β + cadeias de açúcar (glicoproteína).', fsh: 'Esquema: subunidades α e β + cadeias de açúcar (glicoproteína).', lh: 'Esquema: subunidades α e β + cadeias de açúcar (glicoproteína).',
  };
  const cache = {};
  window.MOL = {
    build: k => (cache[k] ||= builders[k]()),
    note: k => notes[k] || 'Esqueleto real; H ligados a carbonos do anel omitidos para clareza.',
    CPK: { C: 0x3a3f47, O: 0xe5372c, N: 0x3b6cf6, H: 0xf1f5f9, S: 0xf5d020, I: 0x9b4dca },
    RADIUS: { C: 0.36, O: 0.33, N: 0.34, H: 0.19, S: 0.48, I: 0.64 }, // proporcional ao raio covalente
  };
})();
