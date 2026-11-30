/* Atlas Endócrino 3D — motor da cena (Three.js + GSAP)
   Script clássico com import() dinâmico: funciona aberto direto do disco (file://) e em servidor. */
(async function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const A = window.ATLAS, MOL = window.MOL;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fail = msg => { $('#loader').classList.add('done'); $('#fail').hidden = false; console.error(msg); };

  let THREE, OrbitControls, EffectComposer, RenderPass, UnrealBloomPass, OutputPass, mergeVertices;
  try {
    $('#loaderMsg').textContent = 'Baixando Three.js…';
    [THREE, { OrbitControls }, { EffectComposer }, { RenderPass }, { mergeVertices }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
      import('three'), import('three/addons/controls/OrbitControls.js'), import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'), import('three/addons/utils/BufferGeometryUtils.js'), import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/OutputPass.js'),
    ]);
    if (!window.gsap) throw new Error('GSAP não carregou');
  } catch (e) { return fail(e); }
  const gsap = window.gsap;
  gsap.defaults({ overwrite: 'auto' }); // um novo voo de câmera substitui o anterior
  if (reduce) gsap.globalTimeline.timeScale(4);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let LM = null; // marcos anatômicos medidos na malha real (null = corpo esculpido de reserva)
  const P = k => LM?.points[k] ? LM.points[k].clone() : V(...A.points[k]);

  /* =================== Renderer, câmera, pós-processamento =================== */
  const canvas = $('#scene');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { return fail(e); }
  const mobile = innerWidth < 820;
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030712);
  scene.fog = new THREE.FogExp2(0x030712, 0.045);
  const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.01, 400);
  const HOME = { pos: V(0.9, 2.45, 6.4), target: V(0, 2.0, 0) };
  // centro óptico deslocado para a direita, para o corpo não ficar atrás do painel
  const offset = () => innerWidth > 820 ? camera.setViewOffset(innerWidth, innerHeight, -(document.body.classList.contains('collapsed') ? 30 : Math.min(228, innerWidth * 0.15)), 0, innerWidth, innerHeight) : camera.clearViewOffset();
  camera.position.copy(HOME.pos); offset();
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(HOME.target);
  controls.enableDamping = true; controls.dampingFactor = 0.07;
  controls.minDistance = 0.25; controls.maxDistance = 14;
  controls.autoRotate = !reduce; controls.autoRotateSpeed = 0.35;
  controls.addEventListener('start', () => { controls.autoRotate = false; });

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.75, 0.5, 0.32);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  scene.add(new THREE.AmbientLight(0x6fa8c8, 0.45));
  const key = new THREE.DirectionalLight(0xdff6ff, 1.6); key.position.set(3, 6, 5); scene.add(key);
  const rimA = new THREE.PointLight(0x22d3ee, 18, 12); rimA.position.set(-3, 3, -2); scene.add(rimA);
  const rimB = new THREE.PointLight(0xf59e0b, 9, 10); rimB.position.set(3, 1, -2.5); scene.add(rimB);

  /* =================== Utilidades de material =================== */
  function fresnel(color, power = 2.4, base = 0.03, strength = 1) {
    return new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color(color) }, p: { value: power }, b: { value: base }, s: { value: strength } },
      vertexShader: `varying vec3 vN; varying vec3 vV;
        void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform vec3 c; uniform float p; uniform float b; uniform float s; varying vec3 vN; varying vec3 vV;
        void main(){ float f = pow(1.-abs(dot(normalize(vN),normalize(vV))), p); float a = (b + f*0.85)*s; gl_FragColor = vec4(c*(0.25+f*1.15), a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
  }
  function glowTexture(inner = 'rgba(255,255,255,1)') {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, inner); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const GLOW = glowTexture();
  const sprite = (color, size) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(size); return s; };
  // recursos compartilhados (userData.shared) não são liberados
  const disposeTree = o => o.traverse(n => { if (!n.geometry?.userData.shared) n.geometry?.dispose?.(); (Array.isArray(n.material) ? n.material : [n.material]).forEach(m => { if (m && !m.userData.shared) m.dispose(); }); });

  /* =================== Ambiente: plataforma holográfica e poeira =================== */
  const bodyWorld = new THREE.Group(); scene.add(bodyWorld);
  {
    const disc = new THREE.Mesh(new THREE.RingGeometry(0.2, 1.6, 96, 1), new THREE.MeshBasicMaterial({ color: 0x0891b2, transparent: true, opacity: 0.12, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; bodyWorld.add(disc);
    for (let i = 1; i <= 4; i++) {
      const r = new THREE.Mesh(new THREE.RingGeometry(i * 0.38, i * 0.38 + 0.008, 128), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.5 - i * 0.08, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      r.rotation.x = -Math.PI / 2; r.position.y = 0.002; bodyWorld.add(r);
    }
    const grid = new THREE.GridHelper(30, 60, 0x0e3a4a, 0x0a2533); grid.position.y = -0.01; grid.material.transparent = true; grid.material.opacity = 0.35; bodyWorld.add(grid);
    const n = 900, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 16; pos[i * 3 + 1] = Math.random() * 7; pos[i * 3 + 2] = (Math.random() - 0.5) * 16; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dust = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x5eead4, size: 0.018, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
    dust.name = 'dust'; bodyWorld.add(dust);
  }

  /* =================== Corpo humano: uma única superfície esculpida (SDF) em estilo raio-X =================== */
  const MD = window.MODELS(THREE), HU = window.HUMAN(THREE, MD), humans = {};
  let ORG = null, atlasReady = false; const real = {}; // órgãos reais do BodyParts3D, montados por sexo
  const R = () => real[sex] || null;
  const xray = MD.xrayMaterial(); xray.userData.shared = true;
  let body = null, sex = 'f', organs = {};
  function buildBody(sx) {
    if (body) { bodyWorld.remove(body); disposeTree(body); }
    body = new THREE.Group(); body.name = 'body';
    const skin = new THREE.Mesh(humans[sx]?.geo || MD.sdfBody(sx), xray); skin.renderOrder = 5; body.add(skin);
    // órgãos de contexto: translúcidos, sem textura (a textura N64 fica só no sistema endócrino)
    organs = LM ? HU.contextOrgans(LM, R()) : MD.targetOrgans(sx);
    Object.values(organs).flat().forEach(m => { if (m.material.opacity === 0) m.visible = false; body.add(m); });
    bodyWorld.add(body);
    buildVessels(sx);
  }
  function highlightOrgan(k) {
    (organs[k] || []).forEach(m => {
      const mt = m.material, base = mt.userData.base ?? (mt.userData.base = mt.opacity);
      m.visible = true; mt.transparent = true;
      gsap.to(mt, { opacity: 0.6, duration: 0.5, onComplete: () => gsap.to(mt, { opacity: base, duration: 1.2, delay: 3 }) }); // órgão-alvo aparece sem roubar o destaque endócrino
    });
  }

  /* =================== Vasos principais: trajetos contínuos, tom discreto =================== */
  let vessels = null, flowPts = null, flowData = [];
  const artMat = new THREE.MeshStandardMaterial({ color: 0xb8384c, emissive: 0x5a1220, emissiveIntensity: 0.6, roughness: 0.5, transparent: true, opacity: 0.42, depthWrite: false });
  const veinMat = new THREE.MeshStandardMaterial({ color: 0x3e64b8, emissive: 0x14285a, emissiveIntensity: 0.6, roughness: 0.5, transparent: true, opacity: 0.36, depthWrite: false });
  artMat.userData.shared = veinMat.userData.shared = true;
  const HEART = V(0.04, 2.6, 0.07);
  function vesselCurves(sx) {
    const C = a => new THREE.CatmullRomCurve3(a.map(p => V(...p)));
    const Lm = MD.LIMBS[sx], kx = Lm.knee[0];
    const art = [ // aorta ascendente → arco → descendente (à esquerda da coluna) → bifurcação em L4
      [C([[0.04, 2.6, 0.07], [0.03, 2.74, 0.04], [0.0, 2.79, 0.0], [0.03, 2.72, -0.07], [0.025, 2.4, -0.08], [0.012, 2.06, -0.065]]), 0.014],
    ];
    const vein = [ // veia cava inferior (à direita) e superior até o átrio direito
      [C([[-0.03, 2.05, -0.055], [-0.045, 2.3, -0.075], [-0.04, 2.5, -0.03], [0.0, 2.6, 0.05]]), 0.014],
    ];
    for (const s of [-1, 1]) {
      art.push([C([[s * 0.012, 2.79, 0.0], [s * 0.045, 2.93, 0.035], [s * 0.05, 3.12, 0.03], [s * 0.042, 3.27, 0.02]]), 0.0065]); // carótida comum/interna
      art.push([C([[s * 0.025, 2.79, 0.0], [s * 0.18, 2.84, 0.0], [s * (Lm.S[0] - 0.03), Lm.S[1] - 0.04, 0.0], [s * Lm.E[0], Lm.E[1], 0.0], [s * Lm.W[0], Lm.W[1] + 0.02, Lm.W[2]]]), 0.0055]); // subclávia → braquial
      art.push([C([[0.012, 2.06, -0.065], [s * 0.07, 1.93, -0.03], [s * 0.12, 1.74, 0.04], [s * kx, 1.0, -0.03], [s * (kx - 0.01), 0.2, -0.01]]), 0.0075]); // ilíaca → femoral → poplítea
      art.push([C([[0.02, 2.3, -0.08], [s * MD.LM.kidneyX * 0.8, 2.31, -0.09]]), 0.005]); // renal
      vein.push([C([[s * 0.05, 3.22, 0.015], [s * 0.06, 3.0, 0.03], [s * 0.04, 2.8, 0.03], [-0.01, 2.66, 0.04]]), 0.0065]); // jugular → cava superior
      vein.push([C([[-0.03, 2.05, -0.055], [s * 0.065, 1.92, -0.02], [s * 0.115, 1.74, 0.03], [s * (kx + 0.015), 1.0, -0.05], [s * kx, 0.2, -0.03]]), 0.007]); // ilíaca → femoral
    }
    return { art, vein };
  }
  function buildVessels(sx) {
    if (vessels) { bodyWorld.remove(vessels); disposeTree(vessels); bodyWorld.remove(flowPts); flowPts.geometry.dispose(); }
    vessels = new THREE.Group();
    const { art, vein, meshes = [] } = LM ? HU.vessels(LM, R()) : vesselCurves(sx);
    meshes.forEach(m => vessels.add(m)); // vasos reais do tronco (atlas)
    art.forEach(([c, r]) => vessels.add(new THREE.Mesh(new THREE.TubeGeometry(c, 96, r, 12), artMat)));
    vein.forEach(([c, r]) => vessels.add(new THREE.Mesh(new THREE.TubeGeometry(c, 96, r, 12), veinMat)));
    bodyWorld.add(vessels);
    const curves = art.map(a => a[0]), n = 160, pos = new Float32Array(n * 3);
    flowData = Array.from({ length: n }, (_, i) => ({ c: curves[i % curves.length], t: Math.random(), v: 0.08 + Math.random() * 0.12 }));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    flowPts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xff8a9a, size: 0.014, map: GLOW, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    bodyWorld.add(flowPts);
  }
  const tmpV = new THREE.Vector3();
  function updateFlow(dt) {
    if (!flowPts) return;
    const a = flowPts.geometry.attributes.position.array;
    flowData.forEach((f, i) => { f.t = (f.t + f.v * dt) % 1; f.c.getPointAt(f.t, tmpV); a[i * 3] = tmpV.x; a[i * 3 + 1] = tmpV.y; a[i * 3 + 2] = tmpV.z; });
    flowPts.geometry.attributes.position.needsUpdate = true;
  }

  /* =================== Glândulas anatômicas (textura N64 só nelas e nos órgãos-alvo) =================== */
  const glands = {}; // key -> { group, mats, pulse }
  const hitTargets = [];
  function gland(keyName, glowColor, glowAt, glowSize = 0.16) {
    const g = new THREE.Group(); g.name = keyName; const mats = [];
    (LM ? HU.glandParts(keyName, LM, R()) : MD.glandParts(keyName, sex)).forEach(m => { g.add(m); if (m.material.userData.e0 !== undefined && !mats.includes(m.material)) mats.push(m.material); });
    const pulse = sprite(glowColor, glowSize); pulse.material.opacity = 0.55; pulse.position.copy(glowAt); g.add(pulse);
    const hit = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.06, glowSize * 0.45), 12, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    hit.position.copy(glowAt); hit.userData.gland = keyName; g.add(hit); hitTargets.push(hit);
    bodyWorld.add(g);
    glands[keyName] = { group: g, mats, pulse, base: glowSize, phase: Math.random() * 6 };
  }
  function buildGlands() {
    Object.values(glands).forEach(g => { bodyWorld.remove(g.group); disposeTree(g.group); }); hitTargets.length = 0;
    gland('hipotalamo', 0x22d3ee, P('hipotalamo'), 0.14);
    gland('hipofise', 0xf59e0b, P('hipofise'), 0.13);
    gland('tireoide', 0xfb7185, P('tireoide'), 0.2);
    gland('paratireoides', 0xfbbf24, P('paratireoides'), 0.1);
    gland('suprarrenais', 0xfacc15, P('suprarrenais'), 0.15);
    gland('pancreas', 0xa3e635, P('pancreas'), 0.2);
    gland('ovarios', 0xf472b6, P('ovarios'), 0.15);
    gland('testiculos', 0x60a5fa, P('testiculos'), 0.15);
  }
  const GLOW_ON = 0.8, GLOW_OFF = 0.32; // o sistema endócrino sempre se destaca; a glândula ativa, ainda mais
  function applySex(sx) {
    sex = sx; LM = humans[sx]?.LM || null;
    if (LM && atlasReady && !real[sx]) { real[sx] = ORG.build({ ...LM, pit: LM.est.pit, cart: LM.est.cart, kidney: LM.est.kidney, testis: LM.est.testis }, HU.ctx, artMat, veinMat); HU.adoptReal(LM, real[sx]); }
    buildBody(sx); buildGlands();
    glands.ovarios.group.visible = sx === 'f'; glands.testiculos.group.visible = sx === 'm';
    if (selected && glands[selected]) glands[selected].mats.forEach(m => m.emissiveIntensity = GLOW_ON);
    document.querySelectorAll('[data-sex]').forEach(b => b.setAttribute('aria-pressed', b.dataset.sex === sx));
  }
  // carrega a malha real (MakeHuman) de um sexo; se falhar (sem internet), fica o corpo esculpido de reserva
  async function loadHuman(sx, msg) { if (humans[sx]) return humans[sx]; try { humans[sx] = await HU.load(sx, msg); } catch (e) { console.warn('Malha MakeHuman indisponível; usando o corpo esculpido.', e); } return humans[sx]; }
  async function switchSex(sx, why) {
    if (sx === sex && (humans[sx] || !LM)) return;
    if (!humans[sx]) toast('Carregando a anatomia ' + (sx === 'f' ? 'feminina' : 'masculina') + '…');
    await loadHuman(sx); applySex(sx); if (why) toast(why);
  }

  /* =================== Moléculas ball-and-stick (polímero/vidro científico) =================== */
  const SPH = new THREE.SphereGeometry(1, 32, 24), CYL = new THREE.CylinderGeometry(1, 1, 1, 16, 1);
  SPH.userData.shared = CYL.userData.shared = true;
  const sci = () => new THREE.MeshPhysicalMaterial({ roughness: 0.25, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.15 });
  function moleculeObject(keyName, { plates = true } = {}) {
    const m = MOL.build(keyName), grp = new THREE.Group();
    const atoms = new THREE.InstancedMesh(SPH, sci(), m.atoms.length);
    const o = new THREE.Object3D(), col = new THREE.Color();
    m.atoms.forEach((a, i) => {
      o.position.set(...a.p); o.scale.setScalar(MOL.RADIUS[a.e] || 0.33); o.updateMatrix(); atoms.setMatrixAt(i, o.matrix);
      atoms.setColorAt(i, col.setHex(MOL.CPK[a.e] || 0xffffff));
    });
    // ligações bicolores (cada metade com a cor do seu átomo); duplas = 2 cilindros paralelos
    const sticks = [], up = new THREE.Vector3(0, 1, 0);
    m.bonds.forEach(([i, j, ord]) => {
      const a = V(...m.atoms[i].p), b = V(...m.atoms[j].p), d = b.clone().sub(a), L = d.length();
      const side = new THREE.Vector3().crossVectors(d, Math.abs(d.y / L) > 0.9 ? new THREE.Vector3(1, 0, 0) : up).normalize().multiplyScalar(0.11);
      const offs = ord === 2 ? [side, side.clone().negate()] : [new THREE.Vector3()];
      const ss = m.atoms[i].e === 'S' && m.atoms[j].e === 'S', mid = a.clone().lerp(b, 0.5), r = ord === 2 ? 0.055 : 0.085;
      offs.forEach(off => {
        sticks.push({ a: a.clone().add(off), b: mid.clone().add(off), r, c: ss ? 0xf5d020 : MOL.CPK[m.atoms[i].e] });
        sticks.push({ a: mid.clone().add(off), b: b.clone().add(off), r, c: ss ? 0xf5d020 : MOL.CPK[m.atoms[j].e] });
      });
    });
    const bonds = new THREE.InstancedMesh(CYL, sci(), sticks.length), q = new THREE.Quaternion();
    sticks.forEach((s, k) => {
      const d = s.b.clone().sub(s.a); o.position.copy(s.a).addScaledVector(d, 0.5);
      q.setFromUnitVectors(up, d.clone().normalize()); o.quaternion.copy(q); o.scale.set(s.r, d.length(), s.r); o.updateMatrix(); bonds.setMatrixAt(k, o.matrix);
      bonds.setColorAt(k, col.setHex(s.c)); o.quaternion.identity();
    });
    grp.add(atoms, bonds);
    // placas chanfradas nos anéis: hexágonos e pentágono do núcleo esteroide, anéis aromáticos
    if (plates) m.rings.forEach(r => grp.add(MD.ringPlate(r.ids.map(i => V(...m.atoms[i].p)), r.kind === 'ster' ? 0xf59e0b : 0x22d3ee)));
    grp.userData.radius = m.radius;
    return grp;
  }

  /* =================== Fluxo de hormônio: glândula → sangue → alvo =================== */
  const flights = new Set();
  function routeCurve(from, to) {
    const mid1 = from.clone().lerp(V(0, from.y, -0.05), 0.6), mid2 = to.clone().lerp(V(0, to.y, -0.05), 0.6);
    const pts = [from, mid1, (LM ? LM.heart : HEART).clone().add(V(0, 0, -0.02)), mid2, to];
    return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.4);
  }
  function emit(hKey, fromKey, toKey, n = 5, opts = {}) {
    const from = P(fromKey), to = P(toKey), curve = routeCurve(from, to);
    const trail = new THREE.Mesh(new THREE.TubeGeometry(curve, 120, 0.004, 6), new THREE.MeshBasicMaterial({ color: opts.color || 0x67e8f9, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    bodyWorld.add(trail);
    gsap.to(trail.material, { opacity: 0.7, duration: 0.6 });
    gsap.to(trail.material, { opacity: 0, duration: 1.2, delay: (opts.dur || 3.4) + n * 0.32, onComplete: () => { bodyWorld.remove(trail); trail.geometry.dispose(); trail.material.dispose(); } });
    for (let i = 0; i < n; i++) {
      const mol = moleculeObject(hKey, { plates: false }); const s = (opts.size || 0.085) / mol.userData.radius;
      mol.scale.setScalar(0.0001); mol.position.copy(from); bodyWorld.add(mol); flights.add(mol);
      const st = { t: 0 }, spin = V(Math.random(), Math.random(), Math.random()).normalize();
      gsap.to(mol.scale, { x: s, y: s, z: s, duration: 0.5, delay: i * 0.32, ease: 'back.out(2)' });
      gsap.to(st, {
        t: 1, duration: opts.dur || 3.4, delay: i * 0.32, ease: 'power1.inOut',
        onUpdate: () => { curve.getPointAt(st.t, mol.position); mol.rotateOnAxis(spin, 0.05); },
        onComplete: () => {
          gsap.to(mol.scale, { x: 0.0001, y: 0.0001, z: 0.0001, duration: 0.35, onComplete: () => { bodyWorld.remove(mol); flights.delete(mol); disposeTree(mol); } });
          if (i === n - 1) { hitFlash(to, opts.color || 0x67e8f9); highlightOrgan(toKey); }
        },
      });
    }
  }
  function hitFlash(pos, color, big = 0.35) {
    const s = sprite(color, 0.01); s.position.copy(pos); bodyWorld.add(s);
    gsap.to(s.scale, { x: big, y: big, duration: 0.5, ease: 'power2.out' });
    gsap.to(s.material, { opacity: 0, duration: 0.9, delay: 0.2, onComplete: () => { bodyWorld.remove(s); s.material.dispose(); } });
  }
  function inhibitFlash(k) { // pulso vermelho de inibição
    const s = sprite(0xff2d55, 0.01); s.position.copy(P(k)); bodyWorld.add(s);
    gsap.to(s.scale, { x: 0.5, y: 0.5, duration: 0.6, yoyo: true, repeat: 1, ease: 'sine.inOut', onComplete: () => { bodyWorld.remove(s); s.material.dispose(); } });
  }

  /* =================== Câmera cinematográfica =================== */
  function flyTo(target, dist = 0.9, dur = 1.6) {
    controls.autoRotate = false;
    const dir = camera.position.clone().sub(controls.target).normalize();
    if (dir.z < 0.35) dir.set(0.35, 0.18, 1).normalize();
    const pos = target.clone().addScaledVector(dir, dist);
    gsap.to(controls.target, { x: target.x, y: target.y, z: target.z, duration: dur, ease: 'power3.inOut' });
    gsap.to(camera.position, { x: pos.x, y: pos.y, z: pos.z, duration: dur, ease: 'power3.inOut' });
  }
  function home() { flyTo(HOME.target, HOME.pos.distanceTo(HOME.target), 1.4); }

  /* =================== Inspetor molecular (2º renderer) =================== */
  const mCanvas = $('#molCanvas');
  const mRenderer = new THREE.WebGLRenderer({ canvas: mCanvas, antialias: true, alpha: true });
  mRenderer.setPixelRatio(Math.min(devicePixelRatio, 2)); mRenderer.toneMapping = THREE.ACESFilmicToneMapping; mRenderer.toneMappingExposure = 1.1;
  const mScene = new THREE.Scene(), mCam = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
  mScene.add(new THREE.AmbientLight(0x9fb7cc, 0.35));
  const keyL = new THREE.DirectionalLight(0xfff4e6, 2.6), fillL = new THREE.DirectionalLight(0x93c5fd, 0.9), rimL = new THREE.DirectionalLight(0x22d3ee, 2.2);
  mScene.add(keyL, fillL, rimL); // luzes presas à câmera: key (frente-direita), fill (esquerda), rim (de trás)
  const mControls = new OrbitControls(mCam, mCanvas); mControls.enableDamping = true; mControls.autoRotate = !reduce; mControls.autoRotateSpeed = 1.6; mControls.enablePan = false;
  let spinT; mControls.addEventListener('start', () => { mControls.autoRotate = false; clearTimeout(spinT); });
  mControls.addEventListener('end', () => { spinT = setTimeout(() => { mControls.autoRotate = !reduce; }, 2500); });
  const placeLights = () => { const r = mCam.position.length() || 10, f = mCam.position.clone().normalize(), right = new THREE.Vector3().crossVectors(mCam.up, f).normalize().negate(), upv = mCam.up.clone();
    keyL.position.copy(f).addScaledVector(right, 0.9).addScaledVector(upv, 0.8).multiplyScalar(r); fillL.position.copy(f).addScaledVector(right, -1.2).addScaledVector(upv, -0.2).multiplyScalar(r); rimL.position.copy(f).multiplyScalar(-r).addScaledVector(upv, r * 0.6); };
  let mObj = null, inspectorOpen = false;
  const formulaHTML = f => f.replace(/([A-Z][a-z]?)(\d+)/g, '$1<sub>$2</sub>');
  function showMolecule(hKey) {
    const h = A.hormones[hKey], cls = A.classes[h.cls];
    if (mObj) { mScene.remove(mObj); disposeTree(mObj); }
    mObj = moleculeObject(hKey); mScene.add(mObj);
    const r = mObj.userData.radius; mCam.position.set(0, r * 0.3, r * 2.6); mControls.target.set(0, 0, 0); mControls.update();
    mObj.scale.setScalar(0.6); gsap.to(mObj.scale, { x: 1, y: 1, z: 1, duration: 0.8, ease: 'back.out(1.6)' });
    const insp = $('#inspector'); insp.hidden = false; inspectorOpen = true;
    insp.style.setProperty('--c', cls.color);
    $('#iName').textContent = h.name;
    const ic = $('#iClass'); ic.textContent = cls.name; ic.style.setProperty('--c', cls.color);
    $('#iMass').textContent = h.mass;
    $('#iFormula').innerHTML = /\d/.test(h.formula) && /^[A-Z]/.test(h.formula) ? formulaHTML(h.formula) : `<span style="font-size:.8em">${h.formula}</span>`;
    $('#iFrom').textContent = A.glands[h.gland].name + (h.part ? ' · ' + h.part : '') + (h.origin ? ' (produzido no hipotálamo)' : '');
    $('#iTo').textContent = A.targetName[h.target] || h.target;
    $('#iFn').textContent = h.fn; $('#iMech').textContent = h.mech; $('#iNote').textContent = MOL.note(hKey);
    resizeInspector();
  }
  function resizeInspector() { const w = mCanvas.clientWidth || 300; mRenderer.setSize(w, w, false); mCam.aspect = 1; mCam.updateProjectionMatrix(); }
  $('#inspClose').onclick = () => { $('#inspector').hidden = true; inspectorOpen = false; };

  /* =================== Seleção =================== */
  let selected = null;
  const tag = $('#tag');
  function ensureSex(gk) { const need = A.glands[gk]?.sex; if (need && need !== sex) { if (humans[need] || !humans[sex]) applySex(need); else switchSex(need); toast(`Anatomia ${need === 'f' ? 'feminina' : 'masculina'} ativada para mostrar ${A.glands[gk].name.toLowerCase()}.`); } }
  function selectGland(gk, { fly = true, play = true } = {}) {
    if (sceneMode !== 'body') setScene('body');
    ensureSex(gk); selected = gk;
    Object.entries(glands).forEach(([k, g]) => g.mats.forEach(m => gsap.to(m, { emissiveIntensity: k === gk ? GLOW_ON : GLOW_OFF, duration: 0.5 })));
    if (fly) flyTo(P(gk), gk === 'hipofise' || gk === 'hipotalamo' ? 1.0 : 1.25);
    renderGlandDetail(gk);
    if (play) { const h = A.glands[gk].hormones[0]; selectHormone(h, { fly: false }); }
  }
  function selectHormone(hKey, { fly = true } = {}) {
    const h = A.hormones[hKey]; if (sceneMode !== 'body') setScene('body');
    ensureSex(h.gland);
    const src = h.gland; // oxitocina e ADH saem da neuro-hipófise (feitos no hipotálamo)
    if (fly) { selected = h.gland; flyTo(P(src), src === 'hipofise' ? 1.0 : 1.25); Object.entries(glands).forEach(([k, g]) => g.mats.forEach(m => gsap.to(m, { emissiveIntensity: k === h.gland ? GLOW_ON : GLOW_OFF, duration: 0.5 }))); }
    let to = h.target; if ((to === 'ovarios' || to === 'utero' || to === 'mamas') && sex === 'm') to = to === 'ovarios' ? 'testiculos' : 'musculos';
    gsap.delayedCall(fly ? 1.2 : 0.2, () => emit(hKey, src, to, 6, { color: new THREE.Color(A.classes[h.cls].color).getHex() }));
    gsap.delayedCall(fly ? 2.4 : 1.4, () => { if (sceneMode === 'body' && selected === h.gland) flyTo(P(src).lerp(P(to), 0.5), 2.2, 2.2); });
    showMolecule(hKey);
    $$('.chip[data-h]').forEach(c => c.classList.toggle('on', c.dataset.h === hKey));
    const card = $('#axisCard');
    if (h.gland === 'hipofise') card.innerHTML = `<h3>${h.name}</h3><p class="impact">${h.fn}</p><p class="meta">${h.part} → ${A.targetName[h.target]}</p>`;
  }

  /* =================== Raycast: hover e clique =================== */
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  let downAt = null, hovered = null;
  function pick(e) {
    const r = canvas.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hits = ray.intersectObjects(hitTargets.filter(h => h.parent.visible), false);
    return hits[0]?.object.userData.gland || null;
  }
  canvas.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointermove', e => {
    if (sceneMode !== 'body') return;
    const g = pick(e); hovered = g; canvas.style.cursor = g ? 'pointer' : 'grab';
    if (g) { tag.hidden = false; tag.textContent = A.glands[g].name; tag.style.left = e.clientX + 'px'; tag.style.top = e.clientY + 'px'; } else tag.hidden = true;
  });
  canvas.addEventListener('pointerup', e => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6 || sceneMode !== 'body') return;
    const g = pick(e); if (g) { selectGland(g); openTab('glandulas'); }
  });

  /* =================== Modo célula =================== */
  const cellWorld = new THREE.Group(); cellWorld.position.set(80, 0, 0); cellWorld.visible = false; scene.add(cellWorld);
  const CELL = { cam: V(80 + 5, 4.6, 11), target: V(80, -1.0, 0) };
  const REC_M = V(-2.6, MD.membraneY(-2.6, 0), 0), REC_N = V(2.6, -1.7, 0.6), NUC = V(2.6, -4.1, 0);
  const SITE_Y = REC_M.y + 1.78; // sítio de ligação no domínio extracelular
  const cellParts = {};
  function buildCell() {
    // Bicamada lipídica: cabeças polares em fileiras (hexagonal), caudas hidrofóbicas para dentro, superfície levemente ondulada
    const sp = 0.34, nx = 40, nz = 25, lip = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = (i - nx / 2) * sp + (j % 2) * sp / 2, z = (j - nz / 2) * sp * 0.87;
      if (Math.hypot(x - REC_M.x, z - REC_M.z) < 0.6) continue; // espaço do receptor
      const y = MD.membraneY(x, z); lip.push([x, y + 0.62, z, 1], [x, y - 0.62, z, -1]);
    }
    const headGeo = new THREE.IcosahedronGeometry(0.13, 2); headGeo.scale(1, 0.85, 1); // 320 triângulos por cabeça
    const hm = new THREE.InstancedMesh(headGeo, new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 }), lip.length);
    const tm = new THREE.InstancedMesh(MD.lipidTailGeometry(), new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.55, metalness: 0.05 }), lip.length);
    const o = new THREE.Object3D(), col = new THREE.Color();
    lip.forEach(([x, y, z, s], i) => {
      o.position.set(x, y, z); o.rotation.set(0, 0, 0); o.updateMatrix(); hm.setMatrixAt(i, o.matrix);
      const r = Math.random(); hm.setColorAt(i, col.setHex(r < 0.72 ? 0x2b7bb5 : r < 0.9 ? 0x3aa6a0 : 0xc0617a)); // fosfatidilcolina, -etanolamina, -serina
      o.rotation.set(s > 0 ? 0 : Math.PI, Math.random() * Math.PI * 2, 0); o.updateMatrix(); tm.setMatrixAt(i, o.matrix);
    });
    cellParts.lipids = [hm, tm]; cellWorld.add(hm, tm);
    // Receptor de insulina (tirosina-quinase): hélices transmembrana, domínio extracelular em V, quinases internas
    const recMat = new THREE.MeshPhysicalMaterial({ color: 0x34d399, emissive: 0x064e3b, emissiveIntensity: 0.35, roughness: 0.3, clearcoat: 0.7 });
    const kinMat = new THREE.MeshPhysicalMaterial({ color: 0x10b981, emissive: 0x064e3b, emissiveIntensity: 0.3, roughness: 0.35, clearcoat: 0.5 });
    const siteMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 0.5 });
    const ir = MD.insulinReceptor(recMat, kinMat, siteMat); ir.group.position.copy(REC_M); cellWorld.add(ir.group);
    cellParts.kin = kinMat; cellParts.tyr = ir.parts.tyr; cellParts.site = ir.parts.site;
    // Núcleo: envelope com poros nucleares e DNA em dupla hélice
    const env = new THREE.Mesh(new THREE.SphereGeometry(1.75, 64, 48), fresnel(0x60a5fa, 1.8, 0.04, 0.42)); env.position.copy(NUC); cellWorld.add(env);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(1.6, 64, 48), new THREE.MeshPhysicalMaterial({ color: 0x1e3a8a, transparent: true, opacity: 0.16, roughness: 0.2, clearcoat: 1, depthWrite: false })); inner.position.copy(NUC); cellWorld.add(inner);
    const pores = new THREE.InstancedMesh(new THREE.TorusGeometry(0.08, 0.024, 12, 32), new THREE.MeshStandardMaterial({ color: 0x93c5fd, emissive: 0x1d4ed8, emissiveIntensity: 0.4 }), 80);
    for (let i = 0; i < 80; i++) { // distribuição de Fibonacci na esfera
      const yv = 1 - (i + 0.5) / 80 * 2, rr = Math.sqrt(1 - yv * yv), th = i * 2.39996, nrm = V(Math.cos(th) * rr, yv, Math.sin(th) * rr);
      o.position.copy(NUC).addScaledVector(nrm, 1.75); o.quaternion.setFromUnitVectors(V(0, 0, 1), nrm); o.scale.setScalar(1); o.updateMatrix(); pores.setMatrixAt(i, o.matrix);
    }
    o.quaternion.identity(); cellWorld.add(pores);
    const dna = new THREE.Group(); dna.position.copy(NUC); dna.rotation.z = Math.PI / 2;
    const s1 = [], s2 = [];
    for (let i = 0; i <= 80; i++) { const t = i / 80, y = (t - 0.5) * 2.6, a = t * Math.PI * 6; s1.push(V(Math.cos(a) * 0.32, y, Math.sin(a) * 0.32)); s2.push(V(Math.cos(a + Math.PI) * 0.32, y, Math.sin(a + Math.PI) * 0.32)); }
    const dm1 = new THREE.MeshPhysicalMaterial({ color: 0x60a5fa, emissive: 0x1d4ed8, emissiveIntensity: 0.5, clearcoat: 0.8, roughness: 0.25 }), dm2 = new THREE.MeshPhysicalMaterial({ color: 0xf472b6, emissive: 0x9d174d, emissiveIntensity: 0.5, clearcoat: 0.8, roughness: 0.25 });
    dna.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(s1), 240, 0.055, 16), dm1), new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(s2), 240, 0.055, 16), dm2));
    const rungMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0x475569, roughness: 0.4 });
    for (let i = 0; i <= 80; i += 3) { const a = s1[i], b = s2[i], d = b.clone().sub(a); const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, d.length(), 12), rungMat); rung.position.copy(a).addScaledVector(d, 0.5); rung.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); dna.add(rung); }
    cellWorld.add(dna); cellParts.dna = dna;
    // Receptor intracelular de glicocorticoide (LBD + DBD com dedos de zinco)
    const nrMat = new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, emissive: 0x92400e, emissiveIntensity: 0.35, roughness: 0.3, clearcoat: 0.7 });
    const pocketMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 0.6 });
    const nrx = MD.nuclearReceptor(nrMat, pocketMat); nrx.group.position.copy(REC_N); cellWorld.add(nrx.group);
    cellParts.nr = nrx.group; cellParts.nrMat = nrMat;
    // Citoplasma: partículas suaves
    const n = 500, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 13; pos[i * 3 + 1] = -0.9 - Math.random() * 6; pos[i * 3 + 2] = (Math.random() - 0.5) * 7; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    cellWorld.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0x5eead4, size: 0.05, map: GLOW, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })));
    const cl = new THREE.PointLight(0x22d3ee, 30, 20); cl.position.set(0, 4, 4); cellWorld.add(cl);
    const cl2 = new THREE.PointLight(0xf59e0b, 20, 16); cl2.position.set(3, -3, 4); cellWorld.add(cl2);
    const cl3 = new THREE.DirectionalLight(0xffffff, 1.2); cl3.position.set(2, 6, 8); cellWorld.add(cl3);
    // Rótulos 3D
    [['Meio extracelular', V(-5.5, 2.2, 0)], ['Bicamada fosfolipídica', V(5.4, 0.9, 2.8)], ['Citoplasma', V(-5.5, -2.2, 0)], ['Núcleo + DNA', NUC.clone().add(V(0, -2.1, 0))], ['Receptor de membrana', REC_M.clone().add(V(0, 2.7, 0))], ['Receptor intracelular', REC_N.clone().add(V(1.4, 0.5, 0))]]
      .forEach(([t, p]) => addLabel(t, p.add(cellWorld.position)));
  }
  const labels = [];
  function addLabel(text, pos) { const el = document.createElement('div'); el.className = 'lbl3d'; el.textContent = text; el.hidden = true; document.body.appendChild(el); labels.push({ el, pos }); }
  function updateLabels() {
    const show = sceneMode === 'cell';
    labels.forEach(l => {
      if (!show) { l.el.hidden = true; return; }
      tmpV.copy(l.pos).project(camera);
      const vis = tmpV.z < 1 && Math.abs(tmpV.x) < 1.1 && Math.abs(tmpV.y) < 1.1;
      l.el.hidden = !vis; if (vis) { l.el.style.left = (tmpV.x + 1) / 2 * innerWidth + 'px'; l.el.style.top = (1 - tmpV.y) / 2 * innerHeight + 'px'; }
    });
  }

  let sceneMode = 'body', cellTl = null, cellActors = [];
  function setScene(mode) {
    if (mode === sceneMode) return;
    sceneMode = mode;
    $$('[data-scene]').forEach(b => b.setAttribute('aria-pressed', b.dataset.scene === mode));
    controls.autoRotate = false;
    const goCell = mode === 'cell';
    if (goCell) { cellWorld.visible = true; scene.fog.density = 0.02; }
    const t = goCell ? CELL : HOME;
    gsap.to(controls.target, { x: t.target.x, y: t.target.y, z: t.target.z, duration: 1.8, ease: 'power3.inOut' });
    gsap.to(camera.position, { x: t.cam?.x ?? t.pos.x, y: t.cam?.y ?? t.pos.y, z: t.cam?.z ?? t.pos.z, duration: 1.8, ease: 'power3.inOut',
      onComplete: () => { bodyWorld.visible = !goCell; cellWorld.visible = goCell; if (!goCell) scene.fog.density = 0.045; } });
    controls.maxDistance = goCell ? 22 : 14;
    if (goCell) bodyWorld.visible = true; // visível durante a transição
    if (!goCell) { cellWorld.visible = true; }
    $('#hint').textContent = goCell ? 'Escala celular · escolha um tipo de receptor na aba Célula' : 'Arraste para girar · roda do mouse para zoom · botão direito para mover · toque numa glândula';
  }
  const CELL_STEPS = {
    membrana: ['A insulina (peptídeo, hidrossolúvel) chega pelo sangue e não atravessa a bicamada.', 'Ela se encaixa no domínio externo do receptor de membrana.', 'O receptor muda de forma e as quinases internas se ativam (fosforilação).', 'Uma cascata de segundos mensageiros amplifica o sinal no citoplasma.', 'Resposta rápida: vesículas com GLUT4 vão à membrana e a glicose entra na célula.'],
    nuclear: ['O cortisol (esteroide, lipossolúvel) chega pelo sangue.', 'Ele atravessa a bicamada fosfolipídica sem precisar de receptor de membrana.', 'No citoplasma, liga-se ao receptor intracelular, que muda de forma.', 'O complexo hormônio-receptor entra no núcleo e se fixa no DNA (HRE).', 'Genes são transcritos em RNAm: novas proteínas. Resposta lenta e duradoura.'],
  };
  function stepUI(kind, i) { $('#cellSteps').innerHTML = CELL_STEPS[kind].map((s, k) => `<li class="${k < i ? 'done' : k === i ? 'on' : ''}">${s}</li>`).join(''); }
  function clearCell() {
    cellTl?.kill(); cellActors.forEach(o => { cellWorld.remove(o); disposeTree(o); }); cellActors = [];
    cellParts.kin.emissiveIntensity = 0.3; cellParts.tyr.forEach(t => t.material.emissiveIntensity = 0.5); cellParts.nrMat.emissiveIntensity = 0.35; cellParts.nr.position.copy(REC_N); cellParts.nr.scale.setScalar(1);
  }
  function actor(o) { cellWorld.add(o); cellActors.push(o); return o; }
  function runCell(kind) {
    setScene('cell'); clearCell();
    $$('[data-cell]').forEach(b => b.classList.toggle('on', b.dataset.cell === kind));
    const tl = gsap.timeline(); cellTl = tl;
    if (kind === 'membrana') {
      const mol = actor(moleculeObject('insulina', { plates: false })); const s = 0.62 / mol.userData.radius; mol.scale.setScalar(s); mol.position.set(REC_M.x, 5.5, 0.4);
      tl.call(() => stepUI(kind, 0)).to(camera.position, { x: 80 + REC_M.x + 3, y: 3.6, z: 7.8, duration: 1.5, ease: 'power2.inOut' }, 0).to(controls.target, { x: 80 + REC_M.x, y: 1.0, z: 0, duration: 1.5 }, 0)
        .to(mol.position, { y: SITE_Y + 1.2, z: 0.1, duration: 2.6, ease: 'sine.inOut' }, 0.2).to(mol.rotation, { y: Math.PI * 2, duration: 2.6 }, 0.2)
        .call(() => stepUI(kind, 1)).to(mol.position, { y: SITE_Y + 0.15, z: 0, duration: 1, ease: 'back.out(1.4)' })
        .call(() => { stepUI(kind, 2); hitFlashCell(V(REC_M.x, SITE_Y, 0), 0x34d399); })
        .to(cellParts.kin, { emissiveIntensity: 1.1, duration: 0.6, yoyo: true, repeat: 3 }).to(cellParts.tyr.map(t => t.material), { emissiveIntensity: 3, duration: 0.3, stagger: 0.12 }, '<')
        .call(() => {
          stepUI(kind, 3);
          for (let i = 0; i < 14; i++) {
            const d = actor(sprite(0x34d399, 0.22)); d.position.copy(REC_M).add(V(0, -1.1, 0));
            const a = Math.random() * Math.PI * 2, r = 1.2 + Math.random() * 2.6;
            gsap.to(d.position, { x: REC_M.x + Math.cos(a) * r, y: -1.5 - Math.random() * 2.5, z: Math.sin(a) * r * 0.6, duration: 2.2, delay: i * 0.08, ease: 'power2.out' });
          }
        })
        .to(camera.position, { x: 80 + REC_M.x + 3.5, y: -4.2, z: 7.5, duration: 2.2, ease: 'power2.inOut' }).to(controls.target, { y: -1.4, duration: 2.2 }, '<')
        .call(() => {
          stepUI(kind, 4);
          for (let i = 0; i < 3; i++) {
            const v = actor(new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 14), new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 1, transparent: true, opacity: 0.75 })));
            v.position.set(REC_M.x + 1.6 + i * 0.9, -3.2, 0.4); gsap.to(v.position, { y: -0.95, duration: 2, delay: i * 0.3, ease: 'power2.inOut' });
            const glu = actor(sprite(0xfde047, 0.25)); glu.position.set(REC_M.x + 1.6 + i * 0.9, 2.4, 0.4);
            gsap.to(glu.position, { y: -2.4, duration: 2.4, delay: 2.2 + i * 0.3, ease: 'sine.inOut' });
          }
        });
    } else {
      const mol = actor(moleculeObject('cortisol')); const s = 0.6 / mol.userData.radius; mol.scale.setScalar(s); mol.position.set(REC_N.x, 5.2, 0.6);
      tl.call(() => stepUI(kind, 0)).to(camera.position, { x: 80 + REC_N.x + 3.2, y: 3.4, z: 8.5, duration: 1.5, ease: 'power2.inOut' }, 0).to(controls.target, { x: 80 + REC_N.x, y: 0, z: 0, duration: 1.5 }, 0)
        .to(mol.position, { y: 1.4, duration: 2.2, ease: 'sine.inOut' }, 0.2).to(mol.rotation, { x: Math.PI * 2, duration: 2.2 }, 0.2)
        .call(() => { stepUI(kind, 1); partMembrane(REC_N.x, 0.6); })
        .to(mol.position, { y: -0.95, duration: 1.8, ease: 'sine.inOut' })
        .call(() => stepUI(kind, 2))
        .to(camera.position, { x: 80 + REC_N.x + 2.6, y: -3.0, z: 6.2, duration: 1.4, ease: 'power2.inOut' }) // desce para o citoplasma
        .to(controls.target, { x: 80 + REC_N.x, y: -1.6, z: 0.4, duration: 1.4, ease: 'power2.inOut' }, '<')
        .to(mol.position, { x: REC_N.x, y: REC_N.y + 0.35, z: REC_N.z + 0.1, duration: 1.1, ease: 'power2.out' }, '<0.3')
        .call(() => hitFlashCell(REC_N, 0xf59e0b))
        .to(cellParts.nrMat, { emissiveIntensity: 0.9, duration: 0.5 }, '<').to(cellParts.nr.scale, { x: 1.15, y: 0.9, z: 1.15, duration: 0.5, yoyo: true, repeat: 1 }, '<')
        .call(() => stepUI(kind, 3))
        .to(controls.target, { x: 80 + NUC.x, y: -3.2, duration: 1.8, ease: 'power2.inOut' }, '+=0.2').to(camera.position, { x: 80 + NUC.x + 2.6, y: -5.2, z: 6.5, duration: 1.8, ease: 'power2.inOut' }, '<')
        .to([cellParts.nr.position, mol.position], { x: NUC.x - 0.2, y: NUC.y + 0.55, z: 0.45, duration: 2.2, ease: 'power2.inOut' }, '<')
        .call(() => { stepUI(kind, 4); hitFlashCell(NUC.clone().add(V(0, 0.4, 0.3)), 0xf472b6);
          const pts = []; for (let i = 0; i <= 30; i++) pts.push(V(NUC.x + 0.2 + i * 0.09, NUC.y + 0.3 + Math.sin(i * 0.7) * 0.15, 0.4 + i * 0.03));
          const mr = actor(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.045, 8), new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x15803d, emissiveIntensity: 1.4 })));
          mr.geometry.setDrawRange(0, 0); const st = { n: 0 }; gsap.to(st, { n: mr.geometry.index.count, duration: 2.4, ease: 'none', onUpdate: () => mr.geometry.setDrawRange(0, Math.floor(st.n / 3) * 3) });
        });
    }
  }
  function hitFlashCell(pos, color) { const s = actor(sprite(color, 0.1)); s.position.copy(pos); gsap.to(s.scale, { x: 2.4, y: 2.4, duration: 0.6 }); gsap.to(s.material, { opacity: 0, duration: 0.9, delay: 0.3 }); }
  function partMembrane(x, z) { // a passagem do esteroide abre a bicamada por um instante
    const sel = cellParts.lipids.map(im => { const out = []; for (let i = 0; i < im.count; i++) { const m = new THREE.Matrix4(); im.getMatrixAt(i, m); const px = m.elements[12], pz = m.elements[14]; if (Math.hypot(px - x, pz - z) < 0.75) out.push([i, m, V(px - x, 0, pz - z).normalize()]); } return [im, out]; });
    const st = { k: 0 }, tmpM = new THREE.Matrix4();
    gsap.to(st, { k: 1, duration: 0.8, yoyo: true, repeat: 1, repeatDelay: 1.2, ease: 'sine.inOut', onUpdate: () => sel.forEach(([im, out]) => {
      out.forEach(([i, m0, d]) => { tmpM.copy(m0); tmpM.elements[12] += d.x * 0.35 * st.k; tmpM.elements[14] += d.z * 0.35 * st.k; im.setMatrixAt(i, tmpM); });
      im.instanceMatrix.needsUpdate = true; }) });
  }

  /* =================== Simulador de retroalimentação =================== */
  const FB = {
    glicemia: { label: 'Glicemia (mg/dL)', min: 30, max: 220, band: [70, 110], v: 90, set: 90, type: '<b>Feedback negativo</b> com dois hormônios antagonistas: insulina baixa, glucagon sobe.',
      actions: [['Refeição rica em carboidratos', s => s.v += 95], ['Jejum / exercício intenso', s => s.v -= 40]],
      step(s) {
        if (s.v > s.band[1]) { emit('insulina', 'pancreas', 'figado', 2, { dur: 2.4, color: 0x34d399 }); s.v -= (s.v - s.set) * 0.24; return ['Glicemia alta → células β liberam insulina → fígado e músculos captam glicose', '#34D399']; }
        if (s.v < s.band[0]) { emit('glucagon', 'pancreas', 'figado', 2, { dur: 2.4, color: 0xf59e0b }); s.v += (s.set - s.v) * 0.26; return ['Glicemia baixa → células α liberam glucagon → fígado libera glicose', '#F59E0B']; }
        s.v += (s.set - s.v) * 0.1;
      } },
    tireoide: { label: 'T3/T4 no sangue (% do normal)', min: 0, max: 100, band: [40, 60], v: 50, set: 50, type: '<b>Feedback negativo</b>: T3/T4 altos inibem o TRH (hipotálamo) e o TSH (hipófise).',
      actions: [['Frio / maior demanda (T3/T4 caem)', s => s.v = 20], ['Excesso de T4 no sangue', s => s.v = 88]],
      step(s) {
        if (s.v < s.band[0]) { emit('tsh', 'hipofise', 'tireoide', 2, { dur: 1.8, color: 0x34d399 }); gsap.delayedCall(1.8, () => emit('t4', 'tireoide', 'celulas', 2, { dur: 2.2, color: 0x22d3ee })); s.v += 7; return ['T3/T4 baixos → hipotálamo libera TRH → hipófise libera TSH → tireoide libera T4', '#22D3EE']; }
        if (s.v > s.band[1]) { inhibitFlash('hipotalamo'); inhibitFlash('hipofise'); s.v -= 6; return ['T3/T4 altos inibem hipotálamo e hipófise (−): TRH e TSH caem', '#F43F5E']; }
        s.v += (s.set - s.v) * 0.1;
      } },
    calcio: { label: 'Cálcio no sangue (mg/dL)', min: 5, max: 14, band: [8.5, 10.5], v: 9.5, set: 9.5, dec: 1, type: '<b>Feedback negativo</b> em gangorra: calcitonina abaixa, PTH eleva o cálcio.',
      actions: [['Cálcio alto (hipercalcemia)', s => s.v = 12.6], ['Cálcio baixo (hipocalcemia)', s => s.v = 6.8]],
      step(s) {
        if (s.v > s.band[1]) { emit('calcitonina', 'tireoide', 'ossos', 2, { dur: 2.4, color: 0x22d3ee }); s.v -= (s.v - s.set) * 0.3; return ['Cálcio alto → células C da tireoide liberam calcitonina → cálcio vai para os ossos', '#22D3EE']; }
        if (s.v < s.band[0]) { emit('pth', 'paratireoides', 'ossos', 2, { dur: 2.4, color: 0xf59e0b }); emit('pth', 'paratireoides', 'rins', 1, { dur: 2.4, color: 0xf59e0b }); s.v += (s.set - s.v) * 0.3; return ['Cálcio baixo → paratireoides liberam PTH → ossos liberam cálcio e rins o retêm', '#F59E0B']; }
        s.v += (s.set - s.v) * 0.1;
      } },
    parto: { label: 'Intensidade das contrações (%)', min: 0, max: 100, band: null, v: 8, set: 8, pos: true, type: '<b class="pos">Feedback positivo</b>: o resultado aumenta o estímulo até um evento final (o nascimento).',
      actions: [['Iniciar trabalho de parto', s => { s.active = true; s.v = Math.max(s.v, 15); }], ['Reiniciar', s => { s.active = false; s.v = 8; }]],
      step(s) {
        if (!s.active) return;
        if (s.v >= 100) { s.active = false; gsap.delayedCall(2.5, () => { s.v = 8; }); hitFlash(P('utero'), 0xf472b6, 0.7); return ['Nascimento! O estímulo no colo do útero cessa e o ciclo para.', '#F472B6']; }
        emit('ocitocina', 'hipofise', 'utero', 2, { dur: 2.2, color: 0xf472b6 }); s.v = Math.min(100, s.v * 1.32 + 3);
        return ['Pressão no colo do útero → mais oxitocina → contrações mais fortes (+)', '#F472B6'];
      } },
  };
  let fbKey = 'glicemia', fbTimer = null, fbHist = [];
  function fbRender() {
    const s = FB[fbKey]; $('#fbLabel').textContent = s.label;
    $('#fbValue').textContent = s.dec ? s.v.toFixed(1) : Math.round(s.v);
    const pct = v => (v - s.min) / (s.max - s.min) * 100;
    const band = $('#fbBand'); if (s.band) { band.hidden = false; band.style.left = pct(s.band[0]) + '%'; band.style.width = pct(s.band[1]) - pct(s.band[0]) + '%'; } else band.hidden = true;
    const nd = $('#fbNeedle'); nd.style.left = `calc(${Math.max(0, Math.min(100, pct(s.v)))}% - 2px)`;
    nd.style.background = s.band && (s.v < s.band[0] || s.v > s.band[1]) ? 'var(--red)' : s.pos ? 'var(--amber)' : 'var(--cyan)';
    // sparkline
    const c = $('#fbSpark'), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
    if (s.band) { g.fillStyle = 'rgba(52,211,153,.12)'; const y1 = c.height - pct(s.band[1]) / 100 * c.height, y0 = c.height - pct(s.band[0]) / 100 * c.height; g.fillRect(0, y1, c.width, y0 - y1); }
    g.strokeStyle = s.pos ? '#F59E0B' : '#22D3EE'; g.lineWidth = 3; g.shadowColor = g.strokeStyle; g.shadowBlur = 10; g.beginPath();
    fbHist.forEach((v, i) => { const x = i / 59 * c.width, y = c.height - Math.max(0, Math.min(100, pct(v))) / 100 * c.height; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.shadowBlur = 0;
  }
  function fbLog(text, color) { const li = document.createElement('li'); li.textContent = text; li.style.setProperty('--c', color); const ul = $('#fbLog'); ul.prepend(li); while (ul.children.length > 8) ul.lastChild.remove(); }
  function fbSelect(k) {
    fbKey = k; const s = FB[k]; fbHist = Array(60).fill(s.v);
    $$('[data-fb]').forEach(b => b.setAttribute('aria-pressed', b.dataset.fb === k));
    $('#fbType').innerHTML = s.type; $('#fbLog').innerHTML = '';
    $('#fbActions').innerHTML = s.actions.map(([t], i) => `<button class="chip" data-act="${i}">${t}</button>`).join('');
    $$('[data-act]').forEach(b => b.onclick = () => { s.actions[+b.dataset.act][1](s); fbTick(); });
    if (k === 'parto') ensureSex('ovarios');
    const focus = { glicemia: ['pancreas', 'figado'], tireoide: ['hipofise', 'tireoide'], calcio: ['tireoide', 'ossos'], parto: ['hipofise', 'utero'] }[k];
    if (sceneMode !== 'body') setScene('body');
    flyTo(P(focus[0]).lerp(P(focus[1]), 0.5), 2.4, 1.6);
    fbRender();
  }
  function fbTick() { const s = FB[fbKey]; const r = s.step(s); if (r) fbLog(...r); fbHist.push(s.v); fbHist.shift(); fbRender(); }
  function fbStart() { if (!fbTimer) fbTimer = setInterval(fbTick, 1500); }
  function fbStop() { clearInterval(fbTimer); fbTimer = null; }

  /* =================== HUD: abas e conteúdo =================== */
  function openTab(t) {
    $$('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
    $$('.tab').forEach(s => s.classList.toggle('on', s.id === 't-' + t));
    if (t === 'feedback') { fbSelect(fbKey); fbStart(); } else fbStop();
    if (t === 'celula' && sceneMode !== 'cell') { setScene('cell'); stepUI('membrana', -1); }
    if (t !== 'celula' && t !== 'quiz' && sceneMode === 'cell') setScene('body');
  }
  $$('[data-tab]').forEach(b => b.onclick = () => openTab(b.dataset.tab));
  const chip = k => { const h = A.hormones[k]; return `<button class="chip" data-h="${k}" style="--c:${A.classes[h.cls].color}"><i></i>${h.name.replace(/ \(.*\)/, '')}</button>`; };
  $('#classList').innerHTML = Object.values(A.classes).map(c => `<div class="cls" style="--c:${c.color}"><b>${c.name}</b><p>${c.note}</p></div>`).join('');
  $$('.chips[data-list]').forEach(el => el.innerHTML = el.dataset.list.split(',').map(chip).join(''));
  $('#hormoneGroups').innerHTML = Object.entries(A.classes).map(([ck, c]) => `<div class="hgroup" style="--c:${c.color}"><h3>${c.name}</h3><p class="long">${c.note}</p><div class="chips">${Object.keys(A.hormones).filter(k => A.hormones[k].cls === ck).map(chip).join('')}</div></div>`).join('');
  $('#glandList').innerHTML = Object.entries(A.glands).map(([k, g]) => `<button class="gbtn" data-g="${k}">${g.name}</button>`).join('');
  $$('.gbtn').forEach(b => b.onclick = () => selectGland(b.dataset.g));
  function renderGlandDetail(gk) {
    const g = A.glands[gk];
    $$('.gbtn').forEach(b => b.classList.toggle('on', b.dataset.g === gk));
    $('#glandDetail').innerHTML = `<h3>${g.name}</h3><p class="where">${g.where}</p><p class="impact">${g.impact}</p><ul class="long">${g.points.map(t => `<li>${t}</li>`).join('')}</ul><div class="chips">${g.hormones.map(chip).join('')}</div>`;
    bindChips($('#glandDetail'));
  }
  function bindChips(root = document) { $$('.chip[data-h]', root).forEach(c => c.onclick = () => selectHormone(c.dataset.h)); }
  bindChips();
  $$('[data-cell]').forEach(b => b.onclick = () => runCell(b.dataset.cell));
  $$('[data-fb]').forEach(b => b.onclick = () => fbSelect(b.dataset.fb));
  $$('[data-scene]').forEach(b => b.onclick = () => { setScene(b.dataset.scene); if (b.dataset.scene === 'cell') openTab('celula'); });
  $$('[data-sex]').forEach(b => b.onclick = () => switchSex(b.dataset.sex));
  $('#resetCam').onclick = () => sceneMode === 'cell' ? (gsap.to(camera.position, { ...CELL.cam, duration: 1.2 }), gsap.to(controls.target, { ...CELL.target, duration: 1.2 })) : home();

  // Distúrbios: a glândula afetada acende em vermelho
  $('#cases').innerHTML = A.disorders.map((d, i) => `<details class="case" data-i="${i}"><summary><b>${d.name}</b><span class="tagx">${d.tag}</span></summary><div class="cb"><div><b>O que a pessoa sente</b>${d.sym}</div><div><b>Causa hormonal</b>${d.cause}</div><div class="long"><b>Por dentro do corpo</b>${d.fis}</div></div></details>`).join('');
  let alarm = null;
  $$('.case').forEach(c => c.addEventListener('toggle', () => {
    if (!c.open) return;
    $$('.case').forEach(o => { if (o !== c) o.open = false; });
    const d = A.disorders[+c.dataset.i], g = glands[d.gland];
    if (sceneMode !== 'body') setScene('body');
    selected = d.gland; flyTo(P(d.gland), d.gland === 'hipofise' ? 1.0 : 1.3);
    alarm?.kill(); Object.values(glands).forEach(x => x.mats.forEach(m => { m.emissive.setHex(m.userData.e0); m.emissiveIntensity = GLOW_OFF; }));
    g.mats.forEach(m => m.emissive.setHex(0xff1f4b));
    alarm = gsap.to(g.mats, { emissiveIntensity: 1.4, duration: 0.5, yoyo: true, repeat: 9, ease: 'sine.inOut', onComplete: () => g.mats.forEach(m => { m.emissive.setHex(m.userData.e0); m.emissiveIntensity = GLOW_OFF; }) });
    g.pulse.material.color.setHex(0xff1f4b); gsap.delayedCall(5, () => g.pulse.material.color.setHex(0xffffff));
  }));

  // Quiz
  let q = 0, score = 0;
  function renderQ() {
    const n = A.quiz.length;
    if (q >= n) {
      $('#qNum').textContent = 'Resultado'; $('#qScore').textContent = ''; $('#qBar').style.width = '100%'; $('#qText').textContent = '';
      // acertou tudo: agradecimento e créditos dos autores (só aparece nesse caso)
      $('#qAns').innerHTML = score === n
        ? `<div class="final perfect"><span class="big">${score}/${n}</span><p class="cheer">Turma craque em endocrinologia!</p>
            <div class="thanks"><b>Obrigado por assistir!</b><span>Matheus Luiz Carvalho Proença Trombetta</span><span>Felipe Esperança Felicetti</span><span>Claude (Anthropic)</span></div></div>`
        : `<div class="final"><span class="big">${score}/${n}</span><p>${score >= 3 ? 'Bom resultado. Revise o que errou.' : 'Vale rever as abas anteriores.'}</p></div>`;
      $('#qFeed').textContent = ''; const b = $('#qNext'); b.disabled = false; b.textContent = 'Jogar de novo ↺'; return;
    }
    const [t, opts, right, why] = A.quiz[q];
    $('#qNum').textContent = `Pergunta ${q + 1} de ${n}`; $('#qScore').textContent = `Acertos: ${score}`; $('#qText').textContent = t; $('#qBar').style.width = (q / n * 100) + '%';
    $('#qAns').innerHTML = opts.map((o, i) => `<button data-i="${i}"><span>${'ABCD'[i]}</span>${o}</button>`).join('');
    $('#qFeed').textContent = ''; const nb = $('#qNext'); nb.disabled = true; nb.textContent = q === n - 1 ? 'Ver resultado →' : 'Próxima →';
    $$('#qAns button').forEach(b => b.onclick = () => {
      const ok = +b.dataset.i === right; if (ok) score++;
      $$('#qAns button').forEach(x => { x.disabled = true; if (+x.dataset.i === right) x.classList.add('ok'); });
      if (!ok) b.classList.add('bad');
      $('#qFeed').innerHTML = `<b class="${ok ? 'ok' : 'bad'}">${ok ? 'Correto!' : 'Ainda não.'}</b> ${why}`; $('#qScore').textContent = `Acertos: ${score}`; nb.disabled = false;
    });
  }
  $('#qNext').onclick = () => { if (q >= A.quiz.length) { q = 0; score = 0; } else q++; renderQ(); };
  renderQ();

  // Referências, tela cheia, apresentação, toast
  $('#refList').innerHTML = A.refs.map(r => `<li>${r}</li>`).join('');
  $('#refsBtn').onclick = () => $('#refs').showModal();
  $('#glandDetail').innerHTML = '<p class="muted">Toque numa glândula da lista ou no corpo 3D.</p>';
  $('#collapseBtn').onclick = e => { // recolhe o painel e devolve a tela para a simulação
    const c = document.body.classList.toggle('collapsed');
    e.currentTarget.setAttribute('aria-expanded', !c); e.currentTarget.setAttribute('aria-label', c ? 'Mostrar o painel' : 'Recolher o painel');
    offset(); camera.updateProjectionMatrix();
  };
  $$('.rail [role=tab]').forEach(b => b.addEventListener('click', () => { if (document.body.classList.contains('collapsed')) $('#collapseBtn').click(); }));
  $('#fsBtn').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => toast('O navegador bloqueou a tela cheia.'));
  $('#presentBtn').onclick = e => { const on = document.body.classList.toggle('present'); e.currentTarget.setAttribute('aria-pressed', on); if (on && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); };
  const TABS = ['conceito', 'eixo', 'glandulas', 'hormonios', 'celula', 'feedback', 'disturbios', 'quiz'];
  addEventListener('keydown', e => {
    if (e.target.closest('input,textarea') || $('#refs').open) return;
    const i = TABS.findIndex(t => $('#t-' + t).classList.contains('on'));
    if (e.key === 'ArrowRight' || e.key === 'PageDown') openTab(TABS[Math.min(TABS.length - 1, i + 1)]);
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') openTab(TABS[Math.max(0, i - 1)]);
    if (/^[1-8]$/.test(e.key)) openTab(TABS[+e.key - 1]);
    if (e.key === 'Escape' && inspectorOpen) $('#inspClose').click();
  });
  let toastT; function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 3200); }

  /* =================== Montagem e loop =================== */
  $('#loaderMsg').textContent = 'Esculpindo anatomia e moléculas…';
  await new Promise(r => setTimeout(r, 30)); // deixa o texto do carregamento aparecer
  await loadHuman('f', m => { $('#loaderMsg').textContent = m; });
  applySex('f'); buildCell();
  // órgãos e vasos reais (BodyParts3D) carregam em segundo plano e substituem os modelos simples
  (async () => {
    try {
      ORG = window.ORGANS(THREE, MD, mergeVertices);
      await ORG.load((d, n) => { if (d === 1 || d % 8 === 0 || d === n) toast(`Carregando órgãos reais do atlas anatômico… ${d}/${n}`); });
      atlasReady = true; if (LM) applySex(sex); toast('Órgãos e vasos reais carregados.');
    } catch (e) { console.warn('Atlas BodyParts3D indisponível; mantendo os modelos simples.', e); }
    loadHuman(sex === 'f' ? 'm' : 'f'); // a outra anatomia carrega depois
  })();
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; offset(); camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); bloom.resolution.set(innerWidth / 2, innerHeight / 2);
    if (inspectorOpen) resizeInspector();
  });
  const clock = new THREE.Clock();
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    controls.update();
    if (bodyWorld.visible) {
      updateFlow(dt);
      // de perto, a pele holográfica fica mais transparente para não ofuscar as glândulas
      const near = THREE.MathUtils.clamp((camera.position.distanceTo(controls.target) - 0.4) / 4, 0.18, 1);
      xray.opacity = 0.16 + 0.18 * near; artMat.opacity = 0.18 + 0.24 * near; veinMat.opacity = 0.14 + 0.22 * near;
      Object.entries(glands).forEach(([k, g]) => { const s = g.base * (1 + 0.28 * Math.sin(t * 2.4 + g.phase)) * (k === selected ? 1.3 : 1); g.pulse.scale.setScalar(s); g.pulse.material.opacity = k === selected ? 0.22 : 0.3; });
      const d = bodyWorld.getObjectByName('dust'); if (d) d.rotation.y = t * 0.01;
    }
    updateLabels();
    composer.render();
    if (inspectorOpen) { mControls.update(); placeLights(); mRenderer.render(mScene, mCam); }
  }
  renderer.setAnimationLoop(frame);
  $('#loader').classList.add('done');
  window.__atlas = { frame, THREE, scene, camera, controls, selectGland, selectHormone, runCell, setScene, openTab, fbSelect, FB };
})();
