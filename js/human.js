/* Corpo humano real: malha base hm08 do MakeHuman (CC0, makehumancommunity/makehuman) + alvos oficiais (CC0)
   de gênero, musculatura e proporções. As glândulas, órgãos e vasos são ancorados em marcos medidos
   nas articulações e na superfície da própria malha, então ficam no lugar certo nos dois sexos. */
window.HUMAN = function (THREE, MD) {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const SRC = 'https://cdn.jsdelivr.net/gh/makehumancommunity/makehuman@a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/';
  const RECIPE = { // pesos dos alvos (a média das três etnias é o padrão neutro do MakeHuman)
    // corpo padrão do MakeHuman, sem alvos de musculatura extra
    m: [['african-male-young', 1 / 3], ['asian-male-young', 1 / 3], ['caucasian-male-young', 1 / 3]],
    f: [['african-female-young', 1 / 3], ['asian-female-young', 1 / 3], ['caucasian-female-young', 1 / 3]],
  };
  let base = null; const tcache = {}, cache = {};
  async function getText(url) { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return r.text(); }
  async function loadBase() {
    if (base) return base;
    const txt = await getText(SRC + '3dobjs/base.obj'), V = [], groups = {}; let g = '';
    for (const line of txt.split('\n')) {
      if (line[0] === 'v' && line[1] === ' ') { const a = line.split(/\s+/); V.push(+a[1], +a[2], +a[3]); }
      else if (line.startsWith('g ')) g = line.slice(2).trim();
      else if (line[0] === 'f') (groups[g] ||= []).push(line.slice(2).trim().split(/\s+/).map(s => parseInt(s, 10) - 1));
    }
    return (base = { V: Float32Array.from(V), groups });
  }
  async function target(name) {
    if (tcache[name]) return tcache[name];
    const o = [];
    for (const l of (await getText(SRC + 'targets/macrodetails/' + name + '.target')).split('\n')) { if (!l || l[0] === '#') continue; const a = l.trim().split(/\s+/); if (a.length === 4) o.push(+a[0], +a[1], +a[2], +a[3]); }
    return (tcache[name] = Float32Array.from(o));
  }
  let SCALE = null; // mesma escala para os dois sexos (a mulher fica naturalmente um pouco mais baixa)

  async function load(sex, msg = () => {}) {
    if (cache[sex]) return cache[sex];
    msg('Baixando a malha anatômica…');
    const B = await loadBase(); const P = Float32Array.from(B.V);
    msg('Aplicando musculatura e proporções…');
    const ts = await Promise.all(RECIPE[sex].map(([n]) => target(n)));
    ts.forEach((t, k) => { const w = RECIPE[sex][k][1]; for (let i = 0; i < t.length; i += 4) { const q = t[i] * 3; P[q] += t[i + 1] * w; P[q + 1] += t[i + 2] * w; P[q + 2] += t[i + 3] * w; } });
    // escala e posição: pés no chão, linha média em x = 0
    const body = B.groups.body, used = new Uint8Array(P.length / 3); body.forEach(f => f.forEach(i => used[i] = 1));
    let ymin = 1e9, ymax = -1e9; for (let i = 0; i < used.length; i++) if (used[i]) { ymin = Math.min(ymin, P[i * 3 + 1]); ymax = Math.max(ymax, P[i * 3 + 1]); }
    if (SCALE === null) SCALE = 3.6 / (sex === 'm' ? (ymax - ymin) : (ymax - ymin) * 1.075);
    const pel = centroid(B.groups['joint-pelvis'], P);
    for (let i = 0; i < P.length; i += 3) { P[i] *= SCALE; P[i + 1] = (P[i + 1] - ymin) * SCALE; P[i + 2] = (P[i + 2] - pel[2]) * SCALE; }
    const idx = []; [...body, ...(B.groups['helper-l-eye'] || []), ...(B.groups['helper-r-eye'] || [])] // corpo + globos oculares
      .forEach(q => q.length === 4 ? idx.push(q[0], q[1], q[2], q[0], q[2], q[3]) : idx.push(q[0], q[1], q[2]));
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    geo.userData.shared = true;
    const LM = landmarks(sex, P, B.groups, used);
    return (cache[sex] = { geo, LM });
  }
  function centroid(faces, P) { const ids = new Set(faces.flat()); const c = [0, 0, 0]; ids.forEach(i => { c[0] += P[i * 3]; c[1] += P[i * 3 + 1]; c[2] += P[i * 3 + 2]; }); return c.map(x => x / ids.size); }

  /* ---------- Marcos anatômicos medidos na malha ---------- */
  function landmarks(sex, P, G, used) {
    const J = n => V3(...centroid(G[n], P));
    // sonda de superfície: z máximo (frente) ou mínimo (costas) numa faixa de altura perto de x0
    const probe = (y, x0 = 0, dx = 0.035, dy = 0.012, front = true) => { let z = front ? -1e9 : 1e9; for (let i = 0; i < used.length; i++) { if (!used[i]) continue; const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2]; if (Math.abs(py - y) < dy && Math.abs(px - x0) < dx) z = front ? Math.max(z, pz) : Math.min(z, pz); } return z; };
    const L = {}, side = (n, s) => J(`joint-${s > 0 ? 'l' : 'r'}-${n}`);
    const eyes = J('joint-l-eye').add(J('joint-r-eye')).multiplyScalar(0.5);
    const clav = J('joint-l-clavicle').add(J('joint-r-clavicle')).multiplyScalar(0.5), jaw = J('joint-jaw');
    const sp3 = J('joint-spine-3'), sp2 = J('joint-spine-2'), hipL = side('upper-leg', 1), hipR = side('upper-leg', -1);
    // encéfalo: hipófise na sela turca (≈ 1 cm abaixo do centro dos olhos, ≈ 5,5 cm atrás); hipotálamo logo acima
    L.pit = V3(0, eyes.y - 0.022, eyes.z - 0.12); L.hypo = V3(0, L.pit.y + 0.036, L.pit.z - 0.012);
    L.palate = V3(0, L.pit.y - 0.075, eyes.z - 0.03);
    // pescoço: tireoide ≈ 3 cm acima da fúrcula, sob a pele; traqueia atrás dela; cartilagem tireóidea acima
    const thyY = clav.y + 0.075, nf = probe(thyY, 0, 0.03), nfc = probe(thyY + 0.085, 0, 0.03);
    L.thy = V3(0, thyY, nf - 0.042); L.tracheaZ = nf - 0.06; L.cart = V3(0, thyY + 0.085, nfc - 0.03);
    L.tracheaTop = thyY + 0.14; L.tracheaBot = clav.y - 0.12;
    // abdome: L1 ≈ junta spine-3; rins entre T12 e L3, a ~6 cm da pele das costas
    const kY = sp3.y - 0.02, back = probe(kY, 0, 0.06, 0.015, false), front = probe(kY, 0, 0.06, 0.015, true);
    L.kidney = [-1, 1].map(s => V3(s * 0.155, kY, back + 0.12)); L.kidneyH = 0.16;
    L.adrenal = L.kidney.map(k => V3(k.x * 0.94, k.y + L.kidneyH / 2 + 0.008, k.z));
    const pY = sp3.y + 0.01, pb = probe(pY, 0, 0.06, 0.015, false), pf = probe(pY, 0, 0.06, 0.015, true);
    L.panc = V3(0.02, pY, pb + 0.42 * (pf - pb));
    L.liver = V3(-0.13, sp3.y + 0.13, (pb + pf) / 2 + 0.04); L.spleen = V3(0.24, sp3.y + 0.1, pb + 0.12);
    // tórax: coração entre a fúrcula e L1, atrás do esterno, levemente à esquerda
    const hY = clav.y - 0.47 * (clav.y - sp3.y); L.heart = V3(0.045, hY, probe(hY, 0, 0.04) - 0.13);
    L.breast = V3(0.12, hY + 0.06, probe(hY + 0.06, 0.12, 0.04) - 0.02);
    // pelve
    // pelve menor, na metade anterior: útero logo atrás da bexiga/sínfise púbica e ovários acima da virilha,
    // ~3–4 cm abaixo do nível das cristas ilíacas (nunca na região glútea)
    const uY = (hipL.y + hipR.y) / 2 + 0.07, uf = probe(uY, 0, 0.05, 0.015, true);
    L.uterus = V3(0, uY - 0.055, uf - 0.1); L.ovary = [-1, 1].map(s => V3(s * 0.105, uY + 0.025, uf - 0.085));
    // virilha: menor y da malha perto da linha média; bolsa escrotal logo abaixo, à frente
    let cy = 1e9; for (let i = 0; i < used.length; i++) if (used[i] && Math.abs(P[i * 3]) < 0.02 && P[i * 3 + 1] > 1) cy = Math.min(cy, P[i * 3 + 1]);
    const pubF = probe(cy + 0.07, 0, 0.04, 0.03);
    L.crotchY = cy; L.scrotum = V3(0, cy - 0.005, pubF - 0.035); L.testis = [-1, 1].map(s => V3(s * 0.022, cy - 0.01, pubF - 0.035)); L.inguinal = [-1, 1].map(s => V3(s * 0.075, cy + 0.16, pubF - 0.02));
    // esqueleto para os vasos
    L.clav = clav; L.jaw = jaw; L.eyes = eyes; L.sp3 = sp3; L.sp2 = sp2;
    for (const s of [-1, 1]) { const k = s > 0 ? 'L' : 'R'; L['S' + k] = side('shoulder', s); L['E' + k] = side('elbow', s); L['W' + k] = side('hand', s); L['H' + k] = side('upper-leg', s); L['K' + k] = side('knee', s); L['A' + k] = side('ankle', s); }
    L.aortaZ = back + 0.1; L.bifY = (hipL.y + hipR.y) / 2 + 0.17;
    L.sex = sex;
    // estimativas originais: usadas para ajustar o atlas BodyParts3D a este corpo
    L.est = { pit: L.pit.clone(), cart: L.cart.clone(), kidney: L.kidney.map(v => v.clone()), testis: L.testis.map(v => v.clone()) };
    // pontos usados pelas animações (fluxo hormonal e câmera)
    L.points = {
      hipotalamo: L.hypo, hipofise: L.pit, tireoide: L.thy, paratireoides: V3(0, L.thy.y, L.thy.z - 0.025),
      suprarrenais: L.adrenal[1], pancreas: L.panc, ovarios: L.ovary[1], testiculos: L.testis[1].clone().setX(0),
      coracao: L.heart, figado: L.liver, rins: L.kidney[0], utero: L.uterus, mamas: L.breast,
      ossos: L.HR.clone().lerp(L.KR, 0.5), musculos: L.HL.clone().lerp(L.KL, 0.45).add(V3(0, 0, 0.06)), celulas: L.SL.clone().lerp(L.EL, 0.5),
    };
    return L;
  }

  /* ---------- Glândulas (textura N64 + destaque) ancoradas nos marcos ---------- */
  const { CR, sweep, lathe, displace, smoothR, blob, organMat } = MD;
  const at = (m, p, rz = 0) => { m.position.copy(p); m.rotation.z = rz; return m; };
  const ctx = (color, opacity = 0.22) => { const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, clearcoat: 0.4, transparent: true, opacity, depthWrite: false }); m.userData.base = opacity; return m; };
  const rel = (o, pts) => CR(pts.map(([x, y, z]) => [o.x + x, o.y + y, o.z + z]));
  // usa as posições reais dos órgãos do atlas como âncoras (tireoide, animações, cordão espermático)
  function adoptReal(L, R) {
    const A = R.anchors;
    Object.assign(L, { pit: A.pit.clone(), hypo: A.hypo.clone(), thy: A.thy.clone(), cart: A.cart.clone(), tracheaZ: A.tracheaZ, adrenal: A.adrenal, panc: A.panc, kidney: A.kidney, liver: A.liver, spleen: A.spleen });
    if (A.testis) { L.testis = A.testis; L.scrotum = A.testis[0].clone().lerp(A.testis[1], 0.5).add(V3(0, 0.005, 0.004)); }
    L.palate = V3(0, L.pit.y - 0.075, L.pit.z + 0.09);
    const pts = L.points; Object.assign(pts, { hipotalamo: L.hypo, hipofise: L.pit, tireoide: L.thy, paratireoides: V3(0, L.thy.y, L.thy.z - 0.025), suprarrenais: L.adrenal[1], pancreas: L.panc, rins: L.kidney[0], figado: L.liver });
    if (A.testis) pts.testiculos = L.scrotum.clone();
  }
  function glandParts(key, L, R) {
    const real = R?.glands[key];
    if (real && key === 'hipofise') { const p = L.pit; const sella = at(new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.0055, 20, 64, Math.PI), ctx(0xe8e0cc, 0.45)), p.clone().add(V3(0, -0.02, 0))); sella.rotation.set(0, Math.PI / 2, Math.PI); return [...real, sella]; }
    if (real && key === 'testiculos') return [...real, ...glandParts('cordao', L)];
    if (real) return [...real];
    switch (key) {
      case 'cordao': { // bolsa escrotal translúcida + cordões espermáticos até o canal inguinal
        const out = [at(new THREE.Mesh(blob(1, [0.052, 0.058, 0.046], 0.002, 25, 7, 48), ctx(0x7fb3ff, 0.16)), L.scrotum)];
        L.testis.forEach((t, k) => { const s = k ? 1 : -1, ing = L.inguinal[k];
          out.push(new THREE.Mesh(sweep(CR([[t.x, t.y + 0.028, t.z], [t.x + s * 0.012, t.y + 0.08, t.z + 0.005], [ing.x * 0.8, ing.y - 0.04, ing.z], [ing.x, ing.y, ing.z]]), () => 0.006, { seg: 32, radial: 12 }), ctx(0xcbd5e1, 0.4))); });
        return out;
      }
      case 'hipotalamo': return [at(new THREE.Mesh(blob(1, [0.044, 0.024, 0.038], 0.0035, 45, 2), organMat('hipotalamo')), L.hypo)];
      case 'hipofise': {
        const p = L.pit, st = new THREE.Mesh(sweep(rel(p, [[0, 0.032, -0.012], [0, 0.017, -0.006], [0, 0.006, -0.002]]), () => 0.0065, { seg: 16, radial: 20 }), organMat('neuro'));
        const sella = at(new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.0055, 20, 64, Math.PI), ctx(0xe8e0cc, 0.5)), p.clone().add(V3(0, -0.016, -0.004))); sella.rotation.set(0, Math.PI / 2, Math.PI);
        const palate = at(new THREE.Mesh(blob(1, [0.05, 0.008, 0.045], 0.001, 30, 1, 32), ctx(0xf1c6cc, 0.18)), L.palate);
        return [st, at(new THREE.Mesh(blob(1, [0.025, 0.019, 0.021], 0.0022, 70, 3), organMat('adeno')), p.clone().add(V3(0, 0, 0.012))),
          at(new THREE.Mesh(blob(1, [0.018, 0.017, 0.016], 0.0018, 70, 4), organMat('neuro')), p.clone().add(V3(0, 0.002, -0.016))), sella, palate];
      }
      case 'tireoide': {
        const m = organMat('tireoide', { repeat: 1.5 }), t = L.thy, out = [];
        for (const s of [-1, 1]) {
          const g = lathe([[0, 0], [0.016, 0.006], [0.027, 0.028], [0.029, 0.052], [0.022, 0.08], [0.009, 0.1], [0, 0.104]], 64); g.scale(1, 1, 0.75); displace(g, 0.0018, 60, s + 5);
          out.push(at(new THREE.Mesh(g, m), t.clone().add(V3(s * 0.034, -0.05, -0.012)), -s * 0.2));
        }
        out.push(new THREE.Mesh(sweep(rel(t, [[-0.028, -0.024, 0.006], [0, -0.03, 0.014], [0.028, -0.024, 0.006]]), smoothR([[0, 0.014], [0.5, 0.01], [1, 0.014]]), { seg: 32, radial: 24, sx: 0.7 }), m));
        out.push(at(new THREE.Mesh(blob(1, [0.04, 0.03, 0.022], 0.001, 20, 3, 48), ctx(0xd8e6f0, 0.3)), L.cart));
        return out;
      }
      case 'paratireoides': return [[-0.04, 0.03], [0.04, 0.03], [-0.038, -0.03], [0.038, -0.03]].map(([x, y], i) => at(new THREE.Mesh(blob(1, [0.01, 0.012, 0.008], 0.001, 120, i), organMat('paratireoides')), V3(x, L.thy.y + y, L.thy.z - 0.03)));
      case 'suprarrenais': return L.adrenal.flatMap((a, k) => {
        const s = k ? 1 : -1, g = new THREE.SphereGeometry(1, 48, 36), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setY(i, y < 0 ? y * 0.25 : y); const t = 1 - Math.max(0, y) * 0.55; p.setX(i, p.getX(i) * t); p.setZ(i, p.getZ(i) * t); }
        g.scale(0.042, 0.04, 0.022); displace(g, 0.0025, 60, s);
        return [at(new THREE.Mesh(g, organMat('cortex', { opacity: 0.8 })), a, s * 0.3), at(new THREE.Mesh(blob(1, [0.016, 0.014, 0.01], 0.0012, 90, s + 3), organMat('medula')), a.clone().add(V3(0, 0.012, 0)))];
      });
      case 'pancreas': {
        const p = L.panc, g = sweep(rel(p, [[-0.12, -0.03, 0.02], [-0.06, -0.01, 0.015], [0.02, 0.01, 0.0], [0.11, 0.035, -0.03], [0.19, 0.07, -0.06]]), smoothR([[0, 0.048], [0.18, 0.04], [0.35, 0.03], [0.75, 0.024], [1, 0.012]]), { seg: 96, radial: 40, sy: 0.68 });
        displace(g, 0.005, 55, 9);
        const duo = new THREE.Mesh(sweep(rel(p, [[-0.06, 0.04, 0.035], [-0.14, 0.035, 0.035], [-0.17, -0.03, 0.035], [-0.14, -0.095, 0.035], [-0.05, -0.085, 0.025]]), () => 0.017, { seg: 48, radial: 24 }), ctx(0xf2b8a0, 0.25));
        return [new THREE.Mesh(g, organMat('pancreas', { repeat: 2 })), duo, at(new THREE.Mesh(blob(1, [0.04, 0.07, 0.03], 0.003, 20, 4, 48), ctx(0xc0506a, 0.25)), L.spleen)];
      }
      case 'ovarios': return L.ovary.flatMap((o, k) => {
        const s = k ? 1 : -1, u = L.uterus;
        return [at(new THREE.Mesh(blob(1, [0.028, 0.017, 0.019], 0.0025, 90, s + 10), organMat('ovarios')), o, s * 0.4),
          new THREE.Mesh(sweep(CR([[s * 0.035, u.y + 0.115, u.z], [s * 0.065, u.y + 0.125, u.z - 0.005], [o.x * 1.05, o.y + 0.035, o.z], [o.x * 1.15, o.y + 0.01, o.z]].map(a => a)), smoothR([[0, 0.007], [0.8, 0.006], [1, 0.011]]), { seg: 32, radial: 16 }), ctx(0xf5b2aa, 0.5))];
      });
      case 'testiculos': {
        const out = [at(new THREE.Mesh(blob(1, [0.052, 0.058, 0.046], 0.002, 25, 7, 48), ctx(0x7fb3ff, 0.16)), L.scrotum)]; // bolsa escrotal translúcida
        L.testis.forEach((t, k) => {
          const s = k ? 1 : -1, g = lathe([[0, 0], [0.013, 0.004], [0.019, 0.017], [0.02, 0.032], [0.014, 0.046], [0, 0.05]], 48); g.scale(1, 1, 0.85); displace(g, 0.0012, 80, s + 11); g.translate(0, -0.025, 0);
          out.push(at(new THREE.Mesh(g, organMat('testiculos')), t, s * 0.12));
          out.push(new THREE.Mesh(sweep(CR([[t.x + s * 0.006, t.y + 0.025, t.z - 0.01], [t.x + s * 0.012, t.y + 0.005, t.z - 0.016], [t.x + s * 0.01, t.y - 0.02, t.z - 0.016]]), smoothR([[0, 0.007], [0.4, 0.006], [1, 0.005]]), { seg: 24, radial: 16 }), organMat('neuro')));
          const ing = L.inguinal[k]; // cordão espermático até o canal inguinal
          out.push(new THREE.Mesh(sweep(CR([[t.x, t.y + 0.028, t.z], [t.x + s * 0.012, t.y + 0.08, t.z + 0.005], [ing.x * 0.8, ing.y - 0.04, ing.z], [ing.x, ing.y, ing.z]]), () => 0.006, { seg: 32, radial: 12 }), ctx(0xcbd5e1, 0.4)));
        });
        return out;
      }
    }
    return [];
  }

  /* ---------- Órgãos de contexto (sem textura, discretos) ---------- */
  function contextOrgans(L, R) {
    const o = {}, lv = L.liver;
    if (R) Object.assign(o, R.ctx);
    o.figado ||= [new THREE.Mesh(displace(sweep(rel(lv, [[-0.14, -0.06, -0.04], [-0.02, 0.02, 0.0], [0.13, 0.04, 0.0], [0.23, 0.03, -0.02]]), smoothR([[0, 0.05], [0.35, 0.085], [0.75, 0.05], [1, 0.02]]), { seg: 64, radial: 40, sy: 0.75 }), 0.005, 30, 12), ctx(0x9a3f30, 0.12))];
    o.rins ||= L.kidney.map((k, i) => { const s = i ? 1 : -1;
      return new THREE.Mesh(displace(sweep(CR([[k.x - s * 0.005, k.y + 0.075, k.z], [k.x + s * 0.025, k.y, k.z], [k.x - s * 0.003, k.y - 0.075, k.z]]), smoothR([[0, 0.02], [0.2, 0.037], [0.8, 0.037], [1, 0.02]]), { seg: 48, radial: 32, sy: 0.72 }), 0.0018, 50, s + 13), ctx(0xb8584a, 0.32)); });
    const heart = new THREE.SphereGeometry(1, 48, 36); heart.scale(0.06, 0.075, 0.055);
    { const p = heart.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 + Math.max(0, y) * 4)); } }
    o.coracao = [at(new THREE.Mesh(displace(heart, 0.003, 40, 14), ctx(0xc0303a, 0.12)), L.heart, -0.5)];
    if (L.sex === 'f') o.utero = [at(new THREE.Mesh(lathe([[0, 0], [0.018, 0.01], [0.032, 0.05], [0.044, 0.09], [0.04, 0.115], [0, 0.125]], 64), ctx(0xd98a88, 0.35)), L.uterus)];
    o.traqueia ||= [new THREE.Mesh(sweep(CR([[0, L.tracheaBot, L.tracheaZ - 0.01], [0, L.thy.y, L.tracheaZ], [0, L.tracheaTop, L.tracheaZ + 0.005]]), () => 0.02, { seg: 40, radial: 28 }), ctx(0xdbe4ee, 0.22))];
    return o;
  }

  /* ---------- Vasos principais seguindo o esqueleto da malha ---------- */
  function vessels(L, R) {
    if (R) return limbVessels(L, R);
    const C = a => new THREE.CatmullRomCurve3(a.map(p => p.isVector3 ? p : V3(...p)));
    const h = L.heart, arch = V3(0.0, L.clav.y - 0.04, h.z - 0.03), az = L.aortaZ;
    const art = [[C([h, V3(0.03, h.y + 0.13, h.z - 0.02), arch, V3(0.03, arch.y - 0.06, az), V3(0.025, L.sp3.y, az), V3(0.012, L.bifY, az + 0.01)]), 0.014]];
    const vein = [[C([V3(-0.03, L.bifY, az + 0.01), V3(-0.045, L.sp3.y, az + 0.005), V3(-0.04, h.y - 0.08, h.z - 0.06), h.clone().add(V3(-0.04, 0, 0))]), 0.014]];
    for (const s of [-1, 1]) {
      const k = s > 0 ? 'L' : 'R', S = L['S' + k], E = L['E' + k], W = L['W' + k], Hp = L['H' + k], K = L['K' + k], A = L['A' + k];
      art.push([C([arch.clone().add(V3(s * 0.012, 0, 0)), V3(s * 0.045, L.thy.y, L.tracheaZ - 0.01), V3(s * 0.05, L.jaw.y, L.jaw.z - 0.13), V3(s * 0.04, L.eyes.y - 0.03, L.pit.z)]), 0.0065]);
      art.push([C([arch.clone().add(V3(s * 0.02, 0.01, 0)), V3(s * 0.17, L.clav.y + 0.02, L.clav.z - 0.03), S.clone().add(V3(-s * 0.03, -0.03, 0.01)), E, W]), 0.0055]);
      art.push([C([V3(0.012, L.bifY, az + 0.01), V3(s * 0.07, L.bifY - 0.12, az + 0.05), Hp.clone().add(V3(-s * 0.02, -0.04, 0.05)), K.clone().add(V3(0, 0, -0.03)), A.clone().add(V3(0, 0.06, -0.01))]), 0.0075]);
      art.push([C([V3(0.02, L.kidney[0].y, az), V3(L.kidney[s > 0 ? 1 : 0].x * 0.8, L.kidney[0].y, L.kidney[0].z)]), 0.005]);
      vein.push([C([V3(s * 0.05, L.eyes.y - 0.06, L.pit.z), V3(s * 0.06, L.thy.y, L.tracheaZ - 0.02), V3(s * 0.04, L.clav.y - 0.04, h.z - 0.02), h.clone().add(V3(-0.03, 0.06, 0))]), 0.0065]);
      vein.push([C([V3(-0.03, L.bifY, az + 0.01), V3(s * 0.065, L.bifY - 0.13, az + 0.05), Hp.clone().add(V3(-s * 0.005, -0.04, 0.04)), K.clone().add(V3(s * 0.015, 0, -0.05)), A.clone().add(V3(0, 0.06, -0.03))]), 0.007]);
    }
    return { art, vein };
  }

  // vasos dos membros: continuam das pontas reais (subclávias e ilíacas externas do atlas) até mão e pé
  function limbVessels(L, R) {
    const C = a => new THREE.CatmullRomCurve3(a), E = R.ends, art = [], vein = [];
    for (const s of [-1, 1]) {
      const k = s > 0 ? 'L' : 'R', S = L['S' + k], El = L['E' + k], W = L['W' + k], K = L['K' + k], A = L['A' + k];
      art.push([C([E['sub' + k], S.clone().add(V3(-s * 0.03, -0.04, 0.01)), El.clone().add(V3(0, 0, 0.01)), W]), 0.0055]);
      vein.push([C([E['sv' + k], S.clone().add(V3(-s * 0.035, -0.05, -0.01)), El.clone().add(V3(s * 0.01, 0, -0.01)), W.clone().add(V3(0, 0.02, -0.01))]), 0.006]);
      art.push([C([E['eia' + k], E['eia' + k].clone().add(V3(0, -0.12, 0.01)), K.clone().add(V3(0, 0, -0.03)), A.clone().add(V3(0, 0.06, -0.01))]), 0.0075]);
      vein.push([C([E['eiv' + k], E['eiv' + k].clone().add(V3(s * 0.005, -0.12, 0.0)), K.clone().add(V3(s * 0.015, 0, -0.05)), A.clone().add(V3(0, 0.06, -0.03))]), 0.007]);
    }
    return { art, vein, meshes: [...R.art, ...R.vein] };
  }
  return { load, glandParts, contextOrgans, vessels, adoptReal, ctx };
};
