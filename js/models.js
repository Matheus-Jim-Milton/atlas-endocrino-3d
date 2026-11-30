/* Modelagem procedural: corpo esculpido, glândulas anatômicas com textura retrô N64 (64×64, NearestFilter),
   órgãos-alvo, placas dos anéis moleculares e componentes da célula. Recebe THREE de app.js. */
window.MODELS = function (THREE) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const CR = pts => new THREE.CatmullRomCurve3(pts.map(p => V(...p)));

  /* ---------- Ruído de valor 3D (para relevo orgânico e texturas) ---------- */
  const hash = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
  function vnoise(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
    const s = t => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf), L = (a, b, t) => a + (b - a) * t;
    const c = (i, j, k) => hash(xi + i, yi + j, zi + k);
    return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
  }
  const fbm = (x, y, z) => vnoise(x, y, z) * 0.55 + vnoise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3, z * 4.3) * 0.15;

  /* Desloca vértices ao longo da normal: superfície lobulada/orgânica */
  function displace(geo, amp, freq, seed = 0) {
    geo.computeVertexNormals();
    const p = geo.attributes.position, n = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const d = (fbm(x * freq + seed, y * freq, z * freq) - 0.5) * 2 * amp;
      p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
    }
    geo.computeVertexNormals(); return geo;
  }

  /* Varredura com raio variável ao longo de uma curva (membros, pâncreas, rins…), com tampas */
  function sweep(curve, rf, { seg = 64, radial = 32, sx = 1, sy = 1 } = {}) {
    const fr = curve.computeFrenetFrames(seg, false), pos = [], uv = [], idx = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, c = curve.getPointAt(t), N = fr.normals[i], B = fr.binormals[i], r = rf(t);
      for (let j = 0; j <= radial; j++) {
        const a = j / radial * Math.PI * 2, ca = Math.cos(a) * r * sx, sa = Math.sin(a) * r * sy;
        pos.push(c.x + N.x * ca + B.x * sa, c.y + N.y * ca + B.y * sa, c.z + N.z * ca + B.z * sa); uv.push(j / radial, t);
      }
    }
    const row = radial + 1;
    for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) { const a = i * row + j, b = a + row; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    [0, seg].forEach((i, k) => { // tampas
      const c = curve.getPointAt(i / seg), ci = pos.length / 3; pos.push(c.x, c.y, c.z); uv.push(0.5, k);
      for (let j = 0; j < radial; j++) k ? idx.push(ci, i * row + j, i * row + j + 1) : idx.push(ci, i * row + j + 1, i * row + j);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals(); return g;
  }
  const lathe = (pts, seg = 64) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.computeVertexNormals(); return g; };
  const smoothR = (stops) => t => { // interpola raios: [[t, r], ...]
    for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const [t0, r0] = stops[i - 1], [t1, r1] = stops[i], k = (t - t0) / (t1 - t0), s = k * k * (3 - 2 * k); return r0 + (r1 - r0) * s; }
    return stops[stops.length - 1][1];
  };

  /* ---------- Textura retrô N64: 64×64, cor 16 bits (RGBA5551) e dithering ordenado ---------- */
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const hex = h => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
  function n64Texture({ base, dark, light, style = 'lobule', seed = 1 }) {
    const S = 64, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), img = g.createImageData(S, S), B = hex(base), D = hex(dark), L = hex(light);
    const cells = Array.from({ length: 14 }, (_, i) => [hash(i, seed, 1) * S, hash(i, seed, 2) * S]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let n = fbm(x / 9 + seed, y / 9, seed * 0.3);
      if (style === 'lobule') { // lóbulos separados por septos (pâncreas, fígado, hipotálamo)
        let d1 = 1e9, d2 = 1e9; cells.forEach(([cx, cy]) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const d = Math.hypot(x - cx - ox, y - cy - oy); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } });
        n = n * 0.7 + Math.min(1, (d2 - d1) / 6) * 0.45 - 0.1;
      } else if (style === 'follicle') { // folículos coloidais (tireoide, paratireoide)
        const fx = (x % 11) - 5.5 + (vnoise(x / 4, y / 4, seed) - 0.5) * 4, fy = (y % 11) - 5.5;
        n = n * 0.55 + (Math.hypot(fx, fy) < 3.4 ? 0.55 : 0.05);
      } else if (style === 'stripe') { // fibras (músculo, útero, testículo, córtex)
        n = n * 0.6 + (Math.sin((y + vnoise(x / 6, y / 6, seed) * 8) * 0.9) * 0.5 + 0.5) * 0.4;
      } else if (style === 'speckle') { // ilhotas / pontilhado
        n = n * 0.8 + (hash(x, y, seed) > 0.93 ? 0.5 : 0);
      }
      n = Math.max(0, Math.min(1, n));
      const col = n < 0.5 ? D.map((v, i) => v + (B[i] - v) * n * 2) : B.map((v, i) => v + (L[i] - v) * (n - 0.5) * 2);
      const th = (BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * 8, k = (y * S + x) * 4;
      for (let i = 0; i < 3; i++) img.data[k + i] = Math.max(0, Math.min(255, Math.round((col[i] + th) / 8) * 8)); // 5 bits por canal
      img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const PAL = {
    hipotalamo: { base: 0xc98a95, dark: 0x7a3f52, light: 0xf1c6cc, style: 'lobule', seed: 2 },
    adeno: { base: 0xd2694a, dark: 0x7c2a22, light: 0xf2a37a, style: 'speckle', seed: 3 },
    neuro: { base: 0xc9a487, dark: 0x7d5a44, light: 0xe9cdb4, style: 'stripe', seed: 4 },
    tireoide: { base: 0xb2303f, dark: 0x5e1220, light: 0xf08a7a, style: 'follicle', seed: 5 },
    paratireoides: { base: 0xd99a3c, dark: 0x7c4a12, light: 0xffd38a, style: 'follicle', seed: 6 },
    cortex: { base: 0xe8b33c, dark: 0x9a6510, light: 0xffe08a, style: 'stripe', seed: 7 },
    medula: { base: 0x8b2a3a, dark: 0x3e0d18, light: 0xc85a5a, style: 'speckle', seed: 8 },
    pancreas: { base: 0xd99a5e, dark: 0x7d4a22, light: 0xf2c98e, style: 'lobule', seed: 9 },
    ovarios: { base: 0xdca8a4, dark: 0x8e5e5c, light: 0xf1cdc8, style: 'speckle', seed: 10 },
    testiculos: { base: 0xd4ae94, dark: 0x7e5e4c, light: 0xeacab2, style: 'stripe', seed: 11 },
    figado: { base: 0x8a2f24, dark: 0x40100c, light: 0xc0584a, style: 'lobule', seed: 12 },
    rim: { base: 0x9a3f30, dark: 0x4a1610, light: 0xd07a62, style: 'stripe', seed: 13 },
    coracao: { base: 0xa82a30, dark: 0x4c0c12, light: 0xe06a6a, style: 'stripe', seed: 14 },
    utero: { base: 0xcf7a78, dark: 0x7a3236, light: 0xf5b2aa, style: 'stripe', seed: 15 },
    traqueia: { base: 0xd8d2c8, dark: 0x8d8478, light: 0xfaf6ef, style: 'stripe', seed: 16 },
  };
  const texCache = {};
  function organMat(key, { opacity = 1, repeat = 1 } = {}) {
    const t = (texCache[key] ||= n64Texture(PAL[key])); const tt = repeat === 1 ? t : t.clone(); if (repeat !== 1) { tt.repeat.set(repeat, repeat); tt.needsUpdate = true; }
    // emissivo na própria cor da glândula: o sistema endócrino se destaca do corpo translúcido
    const e = PAL[key].base;
    const m = new THREE.MeshStandardMaterial({ map: tt, emissiveMap: tt, emissive: e, emissiveIntensity: 0.32, roughness: 0.55, metalness: 0.02, transparent: opacity < 1, opacity });
    m.userData.e0 = e; m.userData.ei = 0.32; return m;
  }

  /* ---------- Corpo esculpido ---------- */
  function bodyGeometries(sx) {
    const f = sx === 'f', sh = f ? 0.36 : 0.43, lx = f ? 0.16 : 0.14, out = [];
    out.push(['torso', lathe(f
      ? [[0.0, 1.47], [0.2, 1.49], [0.33, 1.56], [0.4, 1.68], [0.38, 1.8], [0.3, 1.95], [0.265, 2.06], [0.28, 2.22], [0.32, 2.4], [0.34, 2.6], [0.355, 2.76], [0.3, 2.87], [0.17, 2.93], [0.08, 2.95], [0, 2.955]]
      : [[0.0, 1.47], [0.2, 1.49], [0.3, 1.56], [0.33, 1.68], [0.32, 1.82], [0.3, 1.97], [0.3, 2.1], [0.33, 2.28], [0.38, 2.48], [0.41, 2.66], [0.42, 2.78], [0.34, 2.89], [0.18, 2.95], [0.08, 2.97], [0, 2.975]], 96), { sz: f ? 0.62 : 0.58 }]);
    out.push(['neck', sweep(CR([[0, 2.86, -0.01], [0, 3.0, 0.0], [0, 3.13, 0.02]]), smoothR([[0, 0.1], [0.5, 0.072], [1, 0.07]]), { seg: 24, radial: 32, sy: 0.92 })]);
    out.push(['head', lathe([[0, 3.06], [0.05, 3.065], [0.1, 3.1], [0.135, 3.16], [0.16, 3.23], [0.178, 3.3], [0.186, 3.37], [0.18, 3.44], [0.16, 3.5], [0.12, 3.55], [0.06, 3.58], [0, 3.585]], 64), { sz: 1.14, z: 0.015 }]);
    for (const s of [-1, 1]) {
      out.push(['shoulder', sweep(CR([[s * 0.07, 2.9, -0.01], [s * (sh * 0.6), 2.88, -0.01], [s * sh, 2.81, 0]]), smoothR([[0, 0.07], [0.6, 0.085], [1, 0.095]]), { seg: 24, radial: 32, sy: 0.85 })]);
      out.push(['arm', sweep(CR([[s * sh, 2.83, 0], [s * (sh + 0.07), 2.5, -0.02], [s * (sh + 0.1), 2.2, -0.03], [s * (sh + 0.13), 1.9, 0.0], [s * (sh + 0.15), 1.66, 0.03]]),
        smoothR([[0, 0.095], [0.12, 0.085], [0.3, 0.068], [0.5, 0.052], [0.62, 0.058], [0.85, 0.045], [1, 0.038]]), { seg: 64, radial: 32 })]);
      out.push(['hand', sweep(CR([[s * (sh + 0.15), 1.66, 0.03], [s * (sh + 0.165), 1.56, 0.04], [s * (sh + 0.17), 1.47, 0.04]]), smoothR([[0, 0.038], [0.35, 0.045], [0.8, 0.036], [1, 0.012]]), { seg: 24, radial: 24, sy: 0.48 })]);
      out.push(['leg', sweep(CR([[s * lx, 1.58, 0], [s * lx, 1.2, 0.01], [s * (lx - 0.01), 0.86, 0.02], [s * (lx - 0.015), 0.5, -0.01], [s * (lx - 0.02), 0.11, -0.02]]),
        smoothR([[0, f ? 0.15 : 0.14], [0.22, 0.12], [0.45, 0.072], [0.52, 0.068], [0.65, 0.078], [0.88, 0.05], [1, 0.042]]), { seg: 80, radial: 32 })]);
      out.push(['foot', sweep(CR([[s * (lx - 0.02), 0.1, -0.04], [s * (lx - 0.02), 0.045, 0.04], [s * (lx - 0.015), 0.03, 0.2]]), smoothR([[0, 0.045], [0.4, 0.045], [0.85, 0.04], [1, 0.015]]), { seg: 32, radial: 24, sx: 1, sy: 0.55 })]);
      if (f) { const b = new THREE.SphereGeometry(1, 48, 32); b.scale(0.105, 0.095, 0.09); b.translate(s * 0.13, 2.42, 0.15); out.push(['breast', b]); }
    }
    return out;
  }

  /* ---------- Glândulas endócrinas em coordenadas anatômicas (única coisa com textura N64 e destaque) ---------- */
  const mesh = (g, m, p, rz = 0) => { const o = new THREE.Mesh(g, m); if (p) o.position.set(...p); o.rotation.z = rz; return o; };
  const blob = (r, sc, amp, freq, seed, seg = 48) => { const g = new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)); g.scale(...sc); return displace(g, amp, freq, seed); };
  // material de contexto (não endócrino): translúcido, sem textura, sem destaque
  const ctxMat = (color, opacity = 0.22) => { const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, clearcoat: 0.4, transparent: true, opacity, depthWrite: false }); m.userData.base = opacity; return m; };
  const LM = { // marcos anatômicos usados pelas glândulas e órgãos
    hypo: [0, 3.335, 0.025], adeno: [0, 3.285, 0.06], neuro: [0, 3.287, 0.033], sella: [0, 3.27, 0.046],
    thyroidBase: 2.885, thyroidZ: 0.07, kidneyX: 0.16, kidneyTop: 2.395, kidneyZ: -0.09,
  };
  function glandParts(key, sx) {
    switch (key) {
      case 'hipotalamo': return [mesh(blob(1, [0.044, 0.024, 0.038], 0.0035, 45, 2), organMat('hipotalamo'), LM.hypo)];
      case 'hipofise': { // sela turca do esfenoide, acima da nasofaringe; infundíbulo liga ao hipotálamo
        const st = new THREE.Mesh(sweep(CR([[0, 3.318, 0.034], [0, 3.302, 0.04], [0, 3.292, 0.046]]), () => 0.0065, { seg: 16, radial: 20 }), organMat('neuro'));
        const sella = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.0055, 20, 64, Math.PI), ctxMat(0xe8e0cc, 0.5));
        sella.position.set(...LM.sella); sella.rotation.set(0, Math.PI / 2, Math.PI);
        const palate = new THREE.Mesh(blob(1, [0.05, 0.008, 0.045], 0.001, 30, 1, 32), ctxMat(0xf1c6cc, 0.18)); palate.position.set(0, 3.215, 0.1);
        return [st, mesh(blob(1, [0.025, 0.019, 0.021], 0.0022, 70, 3), organMat('adeno'), LM.adeno), mesh(blob(1, [0.018, 0.017, 0.016], 0.0018, 70, 4), organMat('neuro'), LM.neuro), sella, palate];
      }
      case 'tireoide': { // lobos em pera abraçando a traqueia, logo abaixo da cartilagem tireóidea; istmo à frente
        const m = organMat('tireoide', { repeat: 1.5 }), parts = [];
        for (const s of [-1, 1]) {
          const g = lathe([[0, 0], [0.016, 0.006], [0.027, 0.028], [0.029, 0.052], [0.022, 0.08], [0.009, 0.1], [0, 0.104]], 64);
          g.scale(1, 1, 0.75); displace(g, 0.0018, 60, s + 5);
          parts.push(mesh(g, m, [s * 0.034, LM.thyroidBase, LM.thyroidZ], -s * 0.2));
        }
        parts.push(new THREE.Mesh(sweep(CR([[-0.028, 2.912, 0.088], [0, 2.906, 0.097], [0.028, 2.912, 0.088]]), smoothR([[0, 0.014], [0.5, 0.01], [1, 0.014]]), { seg: 32, radial: 24, sx: 0.7 }), m));
        const cart = new THREE.Mesh(blob(1, [0.04, 0.03, 0.022], 0.001, 20, 3, 48), ctxMat(0xd8e6f0, 0.3)); cart.position.set(0, 3.015, 0.085); // cartilagem tireóidea
        return [...parts, cart];
      }
      case 'paratireoides': return [[-0.04, 2.965], [0.04, 2.965], [-0.038, 2.905], [0.038, 2.905]].map(([x, y], i) => mesh(blob(1, [0.01, 0.012, 0.008], 0.001, 120, i), organMat('paratireoides'), [x, y, 0.048]));
      case 'suprarrenais': { // "chapéu" sobre o polo superior de cada rim, parede posterior; córtex envolve a medula
        const parts = [];
        for (const s of [-1, 1]) {
          const g = new THREE.SphereGeometry(1, 48, 36), p = g.attributes.position;
          for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setY(i, y < 0 ? y * 0.25 : y); const t = 1 - Math.max(0, y) * 0.55; p.setX(i, p.getX(i) * t); p.setZ(i, p.getZ(i) * t); }
          g.scale(0.042, 0.04, 0.022); displace(g, 0.0025, 60, s);
          const cx = mesh(g, organMat('cortex', { opacity: 0.8 }), [s * LM.kidneyX * 0.94, LM.kidneyTop + 0.006, LM.kidneyZ], s * 0.3);
          const md = mesh(blob(1, [0.016, 0.014, 0.01], 0.0012, 90, s + 3), organMat('medula'), [s * LM.kidneyX * 0.94, LM.kidneyTop + 0.018, LM.kidneyZ]);
          parts.push(cx, md);
        }
        return parts;
      }
      case 'pancreas': { // transversal e retroperitoneal em L1–L2: cabeça na alça do duodeno (direita do paciente = −x), cauda no hilo do baço
        const g = sweep(CR([[-0.1, 2.27, 0.02], [-0.04, 2.29, 0.015], [0.04, 2.31, 0.0], [0.13, 2.335, -0.03], [0.21, 2.37, -0.06]]), smoothR([[0, 0.048], [0.18, 0.04], [0.35, 0.03], [0.75, 0.024], [1, 0.012]]), { seg: 96, radial: 40, sy: 0.68 });
        displace(g, 0.005, 55, 9);
        const duo = new THREE.Mesh(sweep(CR([[-0.04, 2.34, 0.035], [-0.12, 2.335, 0.035], [-0.15, 2.27, 0.035], [-0.12, 2.205, 0.035], [-0.03, 2.215, 0.025]]), () => 0.017, { seg: 48, radial: 24 }), ctxMat(0xf2b8a0, 0.25));
        const spleen = new THREE.Mesh(blob(1, [0.04, 0.07, 0.03], 0.003, 20, 4, 48), ctxMat(0xc0506a, 0.25)); spleen.position.set(0.25, 2.42, -0.08);
        return [mesh(g, organMat('pancreas', { repeat: 2 })), duo, spleen];
      }
      case 'ovarios': { // na pelve menor, laterais ao útero, ligados pelas tubas uterinas
        const parts = [];
        for (const s of [-1, 1]) {
          parts.push(mesh(blob(1, [0.028, 0.017, 0.019], 0.0025, 90, s + 10), organMat('ovarios'), [s * 0.11, 1.86, 0.0], s * 0.4));
          parts.push(new THREE.Mesh(sweep(CR([[s * 0.035, 1.915, 0.03], [s * 0.075, 1.925, 0.02], [s * 0.115, 1.895, 0.01], [s * 0.13, 1.87, 0.0]]), smoothR([[0, 0.007], [0.8, 0.006], [1, 0.011]]), { seg: 32, radial: 16 }), ctxMat(0xf5b2aa, 0.5)));
        }
        return parts;
      }
      case 'testiculos': { // na bolsa escrotal, com epidídimo e cordão espermático subindo ao canal inguinal
        const parts = [];
        for (const s of [-1, 1]) {
          const g = lathe([[0, 0], [0.013, 0.004], [0.019, 0.017], [0.02, 0.032], [0.014, 0.046], [0, 0.05]], 48); g.scale(1, 1, 0.85); displace(g, 0.0012, 80, s + 11);
          parts.push(mesh(g, organMat('testiculos'), [s * 0.024, 1.535, 0.08], s * 0.12));
          parts.push(new THREE.Mesh(sweep(CR([[s * 0.03, 1.585, 0.07], [s * 0.036, 1.565, 0.064], [s * 0.034, 1.54, 0.064]]), smoothR([[0, 0.007], [0.4, 0.006], [1, 0.005]]), { seg: 24, radial: 16 }), organMat('neuro')));
          parts.push(new THREE.Mesh(sweep(CR([[s * 0.026, 1.585, 0.078], [s * 0.04, 1.64, 0.085], [s * 0.065, 1.71, 0.08], [s * 0.09, 1.76, 0.07]]), () => 0.006, { seg: 32, radial: 12 }), ctxMat(0xcbd5e1, 0.4)));
        }
        return parts;
      }
    }
    return [];
  }

  /* ---------- Órgãos de contexto (não endócrinos): translúcidos e discretos; ganham opacidade quando são alvo ---------- */
  function targetOrgans(sx) {
    const o = {};
    const liver = sweep(CR([[-0.28, 2.37, 0.0], [-0.15, 2.45, 0.05], [0.0, 2.48, 0.05], [0.1, 2.47, 0.03]]), smoothR([[0, 0.05], [0.35, 0.085], [0.75, 0.05], [1, 0.02]]), { seg: 64, radial: 40, sy: 0.75 });
    o.figado = [mesh(displace(liver, 0.005, 30, 12), ctxMat(0x9a3f30, 0.12))];
    o.rins = [-1, 1].map(s => { // feijão entre T12 e L3, hilo voltado para a coluna
      const g = sweep(CR([[s * LM.kidneyX * 0.95, LM.kidneyTop - 0.01, LM.kidneyZ], [s * (LM.kidneyX + 0.025), LM.kidneyTop - 0.08, LM.kidneyZ], [s * LM.kidneyX * 0.97, LM.kidneyTop - 0.16, LM.kidneyZ]]), smoothR([[0, 0.02], [0.2, 0.037], [0.8, 0.037], [1, 0.02]]), { seg: 48, radial: 32, sy: 0.72 });
      return mesh(displace(g, 0.0018, 50, s + 13), ctxMat(0xb8584a, 0.32));
    });
    const heart = new THREE.SphereGeometry(1, 48, 36); heart.scale(0.06, 0.075, 0.055);
    { const p = heart.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 + Math.max(0, y) * 4)); } }
    o.coracao = [mesh(displace(heart, 0.003, 40, 14), ctxMat(0xc0303a, 0.12), [0.04, 2.6, 0.08], -0.5)];
    if (sx === 'f') o.utero = [mesh(lathe([[0, 0], [0.018, 0.01], [0.032, 0.05], [0.044, 0.09], [0.04, 0.115], [0, 0.125]], 64), ctxMat(0xd98a88, 0.35), [0, 1.8, 0.03])];
    o.traqueia = [new THREE.Mesh(sweep(CR([[0, 2.7, 0.045], [0, 2.86, 0.055], [0, 3.06, 0.06]]), () => 0.02, { seg: 40, radial: 28 }), ctxMat(0xdbe4ee, 0.22))];
    return o;
  }

  /* ---------- Placa chanfrada para anéis moleculares (ExtrudeGeometry com bevel) ---------- */
  function ringPlate(pts, color) {
    const c = new THREE.Vector3(); pts.forEach(p => c.add(p)); c.divideScalar(pts.length);
    const n = new THREE.Vector3(); for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y); }
    n.normalize(); const u = pts[0].clone().sub(c).normalize(), v = new THREE.Vector3().crossVectors(n, u);
    const shape = new THREE.Shape(pts.map(p => { const d = p.clone().sub(c).multiplyScalar(0.6); return new THREE.Vector2(d.dot(u), d.dot(v)); }));
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.06, bevelSegments: 4, curveSegments: 1 });
    g.translate(0, 0, -0.025); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity: 0.42, roughness: 0.15, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.1, depthWrite: false }));
    m.matrixAutoUpdate = false; m.matrix.makeBasis(u, v, n).setPosition(c); return m;
  }

  /* ---------- Célula ---------- */
  const membraneY = (x, z) => 0.16 * Math.sin(x * 0.45) * Math.cos(z * 0.4);
  function lipidTailGeometry() { // duas caudas de ácido graxo: uma reta (saturada), uma com dobra (cis-insaturada)
    const a = new THREE.TubeGeometry(CR([[-0.045, -0.1, 0], [-0.05, -0.25, 0.005], [-0.045, -0.4, -0.005], [-0.05, -0.52, 0]]), 7, 0.022, 5);
    const b = new THREE.TubeGeometry(CR([[0.045, -0.1, 0], [0.05, -0.24, 0], [0.09, -0.34, 0.01], [0.085, -0.5, 0]]), 7, 0.022, 5);
    const g = mergeGeos([a, b]); g.computeVertexNormals(); return g;
  }
  function mergeGeos(list) { // junção simples de geometrias indexadas (sem dependência extra)
    const pos = [], nor = [], idx = []; let off = 0;
    list.forEach(g => { const p = g.attributes.position.array, n = g.attributes.normal.array, I = g.index.array; pos.push(...p); nor.push(...n); for (const i of I) idx.push(i + off); off += p.length / 3; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
  }
  function helixCurve(r, h, turns, x0 = 0, z0 = 0) { const pts = []; for (let i = 0; i <= 80; i++) { const t = i / 80, a = t * turns * Math.PI * 2; pts.push(V(x0 + Math.cos(a) * r, (t - 0.5) * h, z0 + Math.sin(a) * r)); } return new THREE.CatmullRomCurve3(pts); }
  function insulinReceptor(mat, kinMat, siteMat) { // receptor tirosina-quinase em "V" invertido
    const g = new THREE.Group(), parts = { tyr: [] };
    for (const s of [-1, 1]) {
      g.add(new THREE.Mesh(new THREE.TubeGeometry(helixCurve(0.07, 1.5, 4, s * 0.22, 0), 160, 0.05, 12), mat)); // hélice α transmembrana
      const ecd = sweep(CR([[s * 0.22, 0.72, 0], [s * 0.42, 1.1, 0.05], [s * 0.66, 1.55, 0.02], [s * 0.56, 2.05, -0.02], [s * 0.26, 2.32, 0]]), smoothR([[0, 0.09], [0.25, 0.2], [0.55, 0.25], [0.8, 0.2], [1, 0.12]]), { seg: 64, radial: 40, sy: 0.8 });
      g.add(new THREE.Mesh(displace(ecd, 0.05, 3.2, s * 7), mat)); // domínio extracelular (L1–CR–L2)
      const kin = new THREE.Mesh(blob(1, [0.3, 0.24, 0.26], 0.05, 3.5, s + 20, 64), kinMat); kin.position.set(s * 0.3, -1.05, 0); g.add(kin);
      const nlobe = new THREE.Mesh(blob(1, [0.2, 0.16, 0.18], 0.035, 4, s + 30, 48), kinMat); nlobe.position.set(s * 0.28, -0.75, 0.05); g.add(nlobe);
      for (let k = 0; k < 3; k++) { const t = new THREE.Mesh(new THREE.SphereGeometry(0.05, 24, 16), siteMat.clone()); t.position.set(s * (0.48 + k * 0.05), -1.0 - k * 0.15, 0.22); g.add(t); parts.tyr.push(t); }
    }
    const site = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 16, 64), siteMat); site.position.set(0, 1.78, 0); site.rotation.x = Math.PI / 2; g.add(site); parts.site = site;
    return { group: g, parts };
  }
  function nuclearReceptor(mat, pocketMat) { // receptor de glicocorticoide: LBD + dobradiça + DBD com dedos de zinco
    const g = new THREE.Group();
    const lbd = new THREE.Mesh(blob(1, [0.42, 0.34, 0.36], 0.06, 3, 40, 64), mat); g.add(lbd);
    const pocket = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 12, 48), pocketMat); pocket.position.set(0, 0.2, 0.3); g.add(pocket);
    g.add(new THREE.Mesh(sweep(CR([[-0.3, -0.15, 0], [-0.5, -0.32, 0.05], [-0.62, -0.5, 0]]), () => 0.05, { seg: 24, radial: 16 }), mat));
    const dbd = new THREE.Mesh(blob(1, [0.2, 0.17, 0.18], 0.03, 5, 41, 48), mat); dbd.position.set(-0.72, -0.62, 0); g.add(dbd);
    for (const k of [0, 1]) { const zf = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 12, 32), pocketMat); zf.position.set(-0.78 + k * 0.14, -0.8, 0.12); g.add(zf); }
    return { group: g, pocket };
  }

  /* ---------- Corpo inteiro como UMA superfície contínua ----------
     Campo de distância (SDF): elipsoides e cones arredondados unidos com mínimo suave,
     convertido em malha por "surface nets". Sem peças sobrepostas, sem costuras internas. */
  /* Escala: 1 unidade = 50 cm (adulto de 1,80 m = 3,6). Marcos: vértice 3,6 · queixo 3,12 · fúrcula 2,86 ·
     mamilos 2,6 · plano transpilórico (L1) 2,3 · umbigo 2,16 · crista ilíaca 2,06 · virilha 1,64 · joelho 0,98 · tornozelo 0,14 */
  const LIMBS = {
    m: { S: [0.4, 2.84, -0.01], E: [0.46, 2.24, -0.04], W: [0.5, 1.72, 0.02], hip: [0.15, 1.78, 0], knee: [0.12, 0.98, 0.02], ankle: [0.11, 0.14, -0.03] },
    f: { S: [0.35, 2.82, -0.01], E: [0.41, 2.25, -0.04], W: [0.45, 1.74, 0.02], hip: [0.165, 1.8, 0], knee: [0.12, 0.98, 0.02], ankle: [0.11, 0.14, -0.03] },
  };

  function sdRoundCone(px, py, pz, a, b, r1, r2) { // Inigo Quilez, extremidades arbitrárias
    const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2], l2 = bax * bax + bay * bay + baz * baz;
    const rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
    const pax = px - a[0], pay = py - a[1], paz = pz - a[2], y = pax * bax + pay * bay + paz * baz, z = y - l2;
    const xx = pax * l2 - bax * y, xy = pay * l2 - bay * y, xz = paz * l2 - baz * y, x2 = xx * xx + xy * xy + xz * xz;
    const y2 = y * y * l2, z2 = z * z * l2, k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
  }
  function sculpt(sx) {
    const f = sx === 'f', P = [], L = LIMBS[sx];
    const E = (c, r, k = 0.04, sub = false) => P.push({ k, sub, box: [c[0] - r[0], c[1] - r[1], c[2] - r[2], c[0] + r[0], c[1] + r[1], c[2] + r[2]],
      d: (x, y, z) => { const px = (x - c[0]) / r[0], py = (y - c[1]) / r[1], pz = (z - c[2]) / r[2], k0 = Math.hypot(px, py, pz), k1 = Math.hypot(px / r[0], py / r[1], pz / r[2]); return k0 * (k0 - 1) / (k1 || 1e-6); } });
    const C = (a, b, r1, r2, k = 0.04) => { const m = Math.max(r1, r2); P.push({ k, box: [Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.min(a[2], b[2]) - m, Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m, Math.max(a[2], b[2]) + m], d: (x, y, z) => sdRoundCone(x, y, z, a, b, r1, r2) }); };
    const M = (p, s) => [p[0] * s, p[1], p[2]];
    const g = f ? 0.9 : 1; // feminino: estrutura óssea e muscular um pouco menor
    // CABEÇA: crânio, face, mandíbula, queixo, malares, nariz, orelhas e órbitas
    E([0, 3.39, -0.012], [0.148 * g + 0.01, 0.17, 0.19], 0.05);
    E([0, 3.27, 0.06], [0.112, 0.12, 0.11], 0.06);
    E([0, 3.14, 0.092], [0.042, 0.034, 0.04], 0.03);
    E([0, 3.2, 0.125], [0.036, 0.014, 0.025], 0.025); // lábios
    C([0, 3.322, 0.172], [0, 3.262, 0.205], 0.013, 0.021, 0.025); // nariz
    for (const s of [-1, 1]) {
      C(M([0.1, 3.25, 0.0], s), [0, 3.14, 0.085], 0.032, 0.03, 0.05); // ramo e corpo da mandíbula
      E(M([0.085, 3.3, 0.125], s), [0.032, 0.022, 0.03], 0.03); // malar
      E(M([0.15, 3.3, -0.005], s), [0.017, 0.05, 0.031], 0.014); // orelha
      E(M([0.052, 3.33, 0.175], s), [0.031, 0.019, 0.03], 0.024, true); // órbita
    }
    // PESCOÇO: cilindro com esternocleidomastóideos, ligado aos ombros pelo trapézio
    C([0, 3.19, -0.015], [0, 2.9, 0.0], f ? 0.082 : 0.098, f ? 0.088 : 0.108, 0.05);
    for (const s of [-1, 1]) {
      C(M([0.068, 3.17, -0.005], s), M([0.022, 2.9, 0.07], s), 0.026, 0.024, 0.035); // esternocleidomastóideo
      C([0, 3.04, -0.07], M([L.S[0] - 0.06, 2.88, -0.03], s), f ? 0.045 : 0.058, f ? 0.04 : 0.05, 0.06); // trapézio
      C(M([0.02, 2.875, 0.09], s), M([L.S[0] - 0.05, 2.9, 0.025], s), 0.016, 0.016, 0.025); // clavícula
    }
    // TRONCO: caixa torácica, abdome, pelve
    E([0, 2.6, -0.005], f ? [0.255, 0.32, 0.175] : [0.295, 0.33, 0.19], 0.08);
    E([0, 2.2, 0.0], f ? [0.205, 0.3, 0.15] : [0.24, 0.31, 0.16], 0.1);
    E([0, 1.88, -0.01], f ? [0.33, 0.21, 0.18] : [0.29, 0.2, 0.17], 0.1);
    for (const s of [-1, 1]) {
      if (f) E(M([0.115, 2.5, 0.145], s), [0.098, 0.088, 0.082], 0.035); // mama
      else E(M([0.12, 2.68, 0.12], s), [0.12, 0.075, 0.07], 0.045); // peitoral
      E(M([0.12, 1.8, -0.1], s), f ? [0.15, 0.15, 0.12] : [0.13, 0.14, 0.1], 0.05); // glúteo
      // MEMBRO SUPERIOR
      E(M([L.S[0] - 0.005, L.S[1] - 0.01, 0], s), [0.095 * g, 0.12 * g, 0.105 * g], 0.05); // deltoide
      C(M(L.S, s), M(L.E, s), 0.085 * g, 0.06 * g, 0.045);
      E(M([(L.S[0] + L.E[0]) / 2 + 0.005, (L.S[1] + L.E[1]) / 2 + 0.04, 0.035], s), [0.055 * g, 0.13, 0.06 * g], 0.04); // bíceps
      E(M([(L.S[0] + L.E[0]) / 2, (L.S[1] + L.E[1]) / 2 + 0.06, -0.05], s), [0.055 * g, 0.15, 0.055 * g], 0.04); // tríceps
      C(M(L.E, s), M(L.W, s), 0.06 * g, 0.036 * g, 0.04);
      E(M([L.E[0] + 0.012, L.E[1] - 0.13, 0.005], s), [0.055 * g, 0.13, 0.05 * g], 0.04); // massa do antebraço
      const [wx, wy, wz] = L.W, hs = f ? 0.92 : 1;
      E(M([wx + 0.012, wy - 0.1 * hs, wz + 0.01], s), [0.03, 0.1 * hs, 0.072 * hs], 0.03); // palma
      [-0.054, -0.018, 0.018, 0.054].forEach((dz, i) => C(M([wx + 0.016, wy - 0.18 * hs, wz + 0.01 + dz * hs], s), M([wx + 0.022, wy - (i === 0 || i === 3 ? 0.3 : 0.34) * hs, wz + 0.01 + dz * 1.15 * hs], s), 0.017 * hs, 0.013 * hs, 0.012));
      C(M([wx + 0.005, wy - 0.06, wz + 0.065], s), M([wx - 0.012, wy - 0.19 * hs, wz + 0.11], s), 0.021 * hs, 0.015 * hs, 0.018); // polegar
      // MEMBRO INFERIOR
      C(M(L.hip, s), M(L.knee, s), f ? 0.165 : 0.16, 0.082, 0.06);
      E(M([L.hip[0] + 0.015, 1.4, 0.04], s), f ? [0.115, 0.28, 0.11] : [0.12, 0.29, 0.115], 0.05); // quadríceps
      E(M([0.075, 1.56, 0.0], s), [0.07, 0.16, 0.085], 0.05); // adutores
      C(M(L.knee, s), M(L.ankle, s), 0.08, 0.045, 0.045);
      E(M([L.knee[0] + 0.005, 0.72, -0.04], s), f ? [0.064, 0.18, 0.068] : [0.07, 0.19, 0.075], 0.045); // panturrilha
      E(M([L.ankle[0], 0.05, -0.06], s), [0.038, 0.045, 0.048], 0.03); // calcanhar
      E(M([L.ankle[0] + 0.008, 0.042, 0.07], s), [0.048, 0.034, 0.13], 0.035); // pé
    }
    if (!f) E([0, 1.56, 0.08], [0.052, 0.058, 0.046], 0.015); // bolsa escrotal
    return P;
  }

  const bodyCache = {};
  function sdfBody(sx, h = 0.0115) {
    if (bodyCache[sx]) return bodyCache[sx];
    const P = sculpt(sx), x0 = -0.68, y0 = -0.03, z0 = -0.33;
    const nx = Math.ceil(1.36 / h) + 1, ny = Math.ceil(3.65 / h) + 1, nz = Math.ceil(0.66 / h) + 1, F = new Float32Array(nx * ny * nz).fill(1);
    const smin = (a, b, k) => { const q = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - q * q * k * 0.25; };
    for (const sub of [false, true]) P.filter(p => !!p.sub === sub).forEach(p => { // cada primitiva só toca o seu volume
      const m = p.k + 0.03, i0 = Math.max(0, Math.floor((p.box[0] - m - x0) / h)), i1 = Math.min(nx - 1, Math.ceil((p.box[3] + m - x0) / h));
      const j0 = Math.max(0, Math.floor((p.box[1] - m - y0) / h)), j1 = Math.min(ny - 1, Math.ceil((p.box[4] + m - y0) / h));
      const k0 = Math.max(0, Math.floor((p.box[2] - m - z0) / h)), k1 = Math.min(nz - 1, Math.ceil((p.box[5] + m - z0) / h));
      for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const id = i + nx * (j + ny * k), d = p.d(x0 + i * h, y0 + j * h, z0 + k * h);
        F[id] = sub ? -smin(-F[id], d, p.k) : smin(F[id], d, p.k);
      }
    });
    // surface nets: um vértice por célula cortada (média dos cruzamentos), um quad por aresta cortada
    const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
    const EDGES = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) EDGES.push([a, a | b]);
    const v = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let mask = 0;
      for (let c = 0; c < 8; c++) { v[c] = F[(i + (c & 1)) + nx * ((j + ((c >> 1) & 1)) + ny * (k + ((c >> 2) & 1)))]; if (v[c] < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue;
      let sx2 = 0, sy = 0, sz = 0, n = 0;
      for (const [a, b] of EDGES) { if ((v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]);
        sx2 += (a & 1) + (((b & 1) - (a & 1)) * t); sy += ((a >> 1) & 1) + ((((b >> 1) & 1) - ((a >> 1) & 1)) * t); sz += ((a >> 2) & 1) + ((((b >> 2) & 1) - ((a >> 2) & 1)) * t); n++; }
      cell[i + nx * (j + ny * k)] = pos.length / 3;
      pos.push(x0 + (i + sx2 / n) * h, y0 + (j + sy / n) * h, z0 + (k + sz / n) * h);
    }
    const C3 = (i, j, k) => cell[i + nx * (j + ny * k)];
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const in0 = F[i + nx * (j + ny * k)] < 0;
      if (in0 !== (F[i + 1 + nx * (j + ny * k)] < 0)) quad(C3(i, j - 1, k - 1), C3(i, j, k - 1), C3(i, j, k), C3(i, j - 1, k), in0);
      if (in0 !== (F[i + nx * (j + 1 + ny * k)] < 0)) quad(C3(i - 1, j, k - 1), C3(i - 1, j, k), C3(i, j, k), C3(i, j, k - 1), in0);
      if (in0 !== (F[i + nx * (j + ny * (k + 1))] < 0)) quad(C3(i - 1, j - 1, k), C3(i, j - 1, k), C3(i, j, k), C3(i - 1, j, k), in0);
    }
    // orientação dos triângulos pela normal do gradiente do campo
    const S = (x, y, z) => {
      const fx = Math.min(nx - 1.001, Math.max(0, (x - x0) / h)), fy = Math.min(ny - 1.001, Math.max(0, (y - y0) / h)), fz = Math.min(nz - 1.001, Math.max(0, (z - z0) / h));
      const i = fx | 0, j = fy | 0, k = fz | 0, u = fx - i, w = fy - j, t = fz - k, G = (a, b, c) => F[(i + a) + nx * ((j + b) + ny * (k + c))];
      return ((G(0, 0, 0) * (1 - u) + G(1, 0, 0) * u) * (1 - w) + (G(0, 1, 0) * (1 - u) + G(1, 1, 0) * u) * w) * (1 - t) + ((G(0, 0, 1) * (1 - u) + G(1, 0, 1) * u) * (1 - w) + (G(0, 1, 1) * (1 - u) + G(1, 1, 1) * u) * w) * t;
    };
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      const px = pos[a], py = pos[a + 1], pz = pos[a + 2];
      const gx = S(px + h, py, pz) - S(px - h, py, pz), gy = S(px, py + h, pz) - S(px, py - h, pz), gz = S(px, py, pz + h) - S(px, py, pz - h);
      if (cx * gx + cy * gy + cz * gz < 0) { const s = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = s; }
    }
    // suavização de Taubin (λ/μ): tira o "degrau" da grade sem encolher a forma
    const nv = pos.length / 3, P2 = Float32Array.from(pos), acc = new Float32Array(nv * 3), cnt = new Uint16Array(nv);
    for (let it = 0; it < 8; it++) {
      const lam = it % 2 ? -0.53 : 0.5; acc.fill(0); cnt.fill(0);
      for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
        const a = idx[t + e], b = idx[t + (e + 1) % 3];
        acc[a * 3] += P2[b * 3]; acc[a * 3 + 1] += P2[b * 3 + 1]; acc[a * 3 + 2] += P2[b * 3 + 2]; cnt[a]++;
        acc[b * 3] += P2[a * 3]; acc[b * 3 + 1] += P2[a * 3 + 1]; acc[b * 3 + 2] += P2[a * 3 + 2]; cnt[b]++;
      }
      for (let v2 = 0; v2 < nv; v2++) if (cnt[v2]) for (let c = 0; c < 3; c++) { const q = v2 * 3 + c; P2[q] += lam * (acc[q] / cnt[v2] - P2[q]); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P2, 3)); g.setIndex(idx);
    g.computeVertexNormals();
    g.userData.shared = true; bodyCache[sx] = g; return g;
  }
  /* Material do corpo: MeshPhysicalMaterial azul-marinho translúcido + borda ciano (rim) injetada no emissivo */
  function xrayMaterial() {
    const m = new THREE.MeshPhysicalMaterial({ color: 0x2a64b0, emissive: 0x041a3a, roughness: 0.34, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.3, ior: 1.4, transparent: true, opacity: 0.34, depthWrite: false });
    m.onBeforeCompile = sh => {
      sh.uniforms.uRim = { value: new THREE.Color(0x63d2ff) };
      sh.fragmentShader = 'uniform vec3 uRim;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rimF = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 2.6);
        totalEmissiveRadiance += uRim * rimF * 0.85;
        diffuseColor.a = mix(diffuseColor.a, min(1.0, diffuseColor.a * 2.6), rimF);`);
    };
    return m;
  }

  return { V, CR, sweep, lathe, displace, smoothR, blob, n64Texture, organMat, bodyGeometries, glandParts, targetOrgans, LM, ringPlate, membraneY, lipidTailGeometry, insulinReceptor, nuclearReceptor, fbm, sdfBody, xrayMaterial, LIMBS };
};
