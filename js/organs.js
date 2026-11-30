/* Órgãos e vasos reais do BodyParts3D (segmentação de exames de um corpo humano real).
   BodyParts3D, Copyright © 2008 Life Science Integrated Database Center, licenciado sob CC BY-SA 2.1 Japão.
   Cópia usada: github.com/Kevin-Mattheus-Moerman/BodyParts3D (STL por estrutura, id FMA).
   Coordenadas do atlas: milímetros, z para cima, +x = esquerda do paciente, −y = frente. */
window.ORGANS = function (THREE, MD, mergeVertices) {
  const REV = '2c83c698788cff57f6317bddcf712e7acfbea7d8', PATH = '/assets/BodyParts3D_data/stl/';
  // GitHub primeiro: o jsDelivr recusa (403) alguns arquivos deste repositório grande
  const MIRRORS = [`https://raw.githubusercontent.com/Kevin-Mattheus-Moerman/BodyParts3D/${REV}${PATH}`, `https://cdn.jsdelivr.net/gh/Kevin-Mattheus-Moerman/BodyParts3D@${REV}${PATH}`];
  const PARTS = {
    // sistema endócrino (recebe textura N64 e destaque)
    hipofise: ['FMA13889'], hipotalamo: ['FMA62008nsn'], adrenalR: ['FMA15629'], adrenalL: ['FMA15630'], pancreas: ['FMA7198nsn'], testisR: ['FMA7211'], testisL: ['FMA7212'],
    // contexto (translúcido, sem textura)
    rimR: ['FMA7204'], rimL: ['FMA7205'], figado: ['FMA7197'], baco: ['FMA7196'], duodeno: ['FMA7206'], traqueia: ['FMA7394'], cartilagem: ['FMA55099'],
    // artérias: aorta ascendente, arco, descendente; tronco braquiocefálico, carótidas, subclávias, ramos viscerais, renais, ilíacas
    art: ['FMA3736', 'FMA3768', 'FMA3784', 'FMA3932nsn', 'FMA3941', 'FMA4058', 'FMA3953', 'FMA4694', 'FMA50737', 'FMA14749', 'FMA14750', 'FMA14752', 'FMA14753', 'FMA14765', 'FMA14766', 'FMA18806', 'FMA18807', 'FMA18809', 'FMA18810'],
    // veias: cava superior e inferior, braquiocefálicas, jugulares, subclávias, renais, ilíacas, mesentérica superior
    vein: ['FMA4720', 'FMA10951', 'FMA4751', 'FMA4761', 'FMA4754', 'FMA4762', 'FMA4755', 'FMA4763', 'FMA14335', 'FMA14336', 'FMA21387', 'FMA21388', 'FMA18885', 'FMA18886', 'FMA14332'],
  };
  const ENDS = { subR: 'FMA3953', subL: 'FMA4694', eiaR: 'FMA18806', eiaL: 'FMA18807', eivR: 'FMA18885', eivL: 'FMA18886', svR: 'FMA4755', svL: 'FMA4763' };

  /* STL binário → geometria indexada com normais suaves (sem facetas) */
  function parseSTL(buf) {
    const dv = new DataView(buf), n = dv.getUint32(80, true), pos = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) { const o = 84 + i * 50 + 12; for (let k = 0; k < 9; k++) pos[i * 9 + k] = dv.getFloat32(o + k * 4, true); }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g = mergeVertices(g, 1e-3); g.computeVertexNormals(); return g;
  }
  async function fetchPart(id) {
    for (const m of MIRRORS) { try { const r = await fetch(m + id + '.stl'); if (r.ok) return parseSTL(await r.arrayBuffer()); } catch (e) { /* tenta o próximo espelho */ } }
    throw new Error('BodyParts3D indisponível: ' + id);
  }
  let raw = null;
  async function load(progress = () => {}) {
    if (raw) return raw;
    const ids = [...new Set(Object.values(PARTS).flat())]; let done = 0; const geo = {};
    await Promise.all(ids.map(async id => { geo[id] = await fetchPart(id); progress(++done, ids.length); }));
    return (raw = geo);
  }
  const center = g => { g.computeBoundingBox(); return g.boundingBox.getCenter(new THREE.Vector3()); };
  const toUs = v => new THREE.Vector3(v.x, v.z, -v.y); // eixos do atlas → eixos da cena (mm)

  /* Ajuste por mínimos quadrados: escala uniforme + translação, a partir de pares de marcos (atlas → corpo) */
  function fit(pairs) {
    const n = pairs.length, pc = new THREE.Vector3(), qc = new THREE.Vector3();
    pairs.forEach(([p, q]) => { pc.add(p); qc.add(q); }); pc.divideScalar(n); qc.divideScalar(n);
    let num = 0, den = 0; pairs.forEach(([p, q]) => { const a = p.clone().sub(pc), b = q.clone().sub(qc); num += a.dot(b); den += a.dot(a); });
    const s = num / den, t = qc.clone().sub(pc.clone().multiplyScalar(s));
    const m = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1); // (x, z, −y)
    return { s, matrix: new THREE.Matrix4().makeTranslation(t.x, t.y, t.z).multiply(new THREE.Matrix4().makeScale(s, s, s)).multiply(m) };
  }
  // UV esférica em torno do centro (as glândulas não têm UV no STL)
  function sphericalUV(g, rep = 2) {
    const c = center(g), p = g.attributes.position, uv = new Float32Array(p.count * 2), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(c).normalize(); uv[i * 2] = (0.5 + Math.atan2(v.z, v.x) / (2 * Math.PI)) * rep; uv[i * 2 + 1] = (0.5 + Math.asin(v.y) / Math.PI) * rep; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
  }

  /* Monta tudo no referencial do corpo L (marcos medidos na malha do MakeHuman) */
  function build(L, ctxMat, artMat, veinMat) {
    const G = id => raw[id], C = id => toUs(center(G(id)));
    const pairs = [[C('FMA13889'), L.pit], [C('FMA55099'), L.cart], [C('FMA7204'), L.kidney[0]], [C('FMA7205'), L.kidney[1]]];
    if (L.sex === 'm') pairs.push([C('FMA7211'), L.testis[0]], [C('FMA7212'), L.testis[1]]);
    const F = fit(pairs);
    const place = id => { const g = G(id).clone(); g.applyMatrix4(F.matrix); g.computeVertexNormals(); g.computeBoundingBox(); return g; };
    const mesh = (id, mat) => { const m = new THREE.Mesh(place(id), mat); m.userData.fma = id; return m; };
    const tex = (id, key, opt) => { const g = sphericalUV(place(id), 3); return new THREE.Mesh(g, MD.organMat(key, opt)); };
    const ctr = m => m.geometry.boundingBox.getCenter(new THREE.Vector3());
    const out = { glands: {}, ctx: {}, art: [], vein: [], anchors: {}, ends: {} };
    out.glands.hipofise = [tex('FMA13889', 'adeno')];
    out.glands.hipotalamo = [tex('FMA62008nsn', 'hipotalamo')];
    out.glands.suprarrenais = [tex('FMA15629', 'cortex'), tex('FMA15630', 'cortex')];
    out.glands.pancreas = [tex('FMA7198nsn', 'pancreas')];
    if (L.sex === 'm') out.glands.testiculos = [tex('FMA7211', 'testiculos'), tex('FMA7212', 'testiculos')];
    out.ctx.rins = [mesh('FMA7204', ctxMat(0xb8584a, 0.32)), mesh('FMA7205', ctxMat(0xb8584a, 0.32))];
    out.ctx.figado = [mesh('FMA7197', ctxMat(0x9a3f30, 0.12))];
    out.ctx.baco = [mesh('FMA7196', ctxMat(0xc0506a, 0.2))];
    out.ctx.duodeno = [mesh('FMA7206', ctxMat(0xf2b8a0, 0.2))];
    out.ctx.traqueia = [mesh('FMA7394', ctxMat(0xdbe4ee, 0.24)), mesh('FMA55099', ctxMat(0xd8e6f0, 0.3))];
    PARTS.art.forEach(id => out.art.push(mesh(id, artMat)));
    PARTS.vein.forEach(id => out.vein.push(mesh(id, veinMat)));
    // âncoras reais para animações e para as peças procedurais (tireoide, ovários, cordão espermático)
    const A = out.anchors;
    A.pit = ctr(out.glands.hipofise[0]); A.hypo = ctr(out.glands.hipotalamo[0]);
    A.adrenal = out.glands.suprarrenais.map(ctr); A.panc = ctr(out.glands.pancreas[0]);
    A.kidney = out.ctx.rins.map(ctr); A.liver = ctr(out.ctx.figado[0]); A.spleen = ctr(out.ctx.baco[0]);
    const cart = out.ctx.traqueia[1].geometry.boundingBox, trach = out.ctx.traqueia[0].geometry.boundingBox;
    A.cart = cart.getCenter(new THREE.Vector3()); A.tracheaZ = (trach.min.z + trach.max.z) / 2;
    A.thy = new THREE.Vector3(0, cart.min.y - 0.035, A.tracheaZ + 0.022); // tireoide logo abaixo da cartilagem, abraçando a traqueia
    if (out.glands.testiculos) A.testis = out.glands.testiculos.map(ctr);
    // pontas dos vasos do tronco, para continuar os vasos dos membros
    const extreme = (id, fn) => { const p = place(id).attributes.position, v = new THREE.Vector3(); let best = null, bv = -Infinity; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const s = fn(v); if (s > bv) { bv = s; best = v.clone(); } } return best; };
    out.ends.subR = extreme(ENDS.subR, v => -v.x); out.ends.subL = extreme(ENDS.subL, v => v.x);
    out.ends.eiaR = extreme(ENDS.eiaR, v => -v.y); out.ends.eiaL = extreme(ENDS.eiaL, v => -v.y);
    out.ends.svR = extreme(ENDS.svR, v => -v.x); out.ends.svL = extreme(ENDS.svL, v => v.x);
    out.ends.eivR = extreme(ENDS.eivR, v => -v.y); out.ends.eivL = extreme(ENDS.eivL, v => -v.y);
    out.scale = F.s;
    return out;
  }
  return { load, build, PARTS };
};
