/* Atlas Endócrino — Matheus Trombetta & Felipe Felicetti */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;

/* ---------- Tema ---------- */
const saved = localStorage.getItem('atlas-theme');
if (saved) root.dataset.theme = saved;
$('#themeBtn').onclick = () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('atlas-theme', root.dataset.theme);
};

/* ---------- Navegação por seção ---------- */
const slides = $$('main .slide');
const names = ['Capa', 'Conceito', 'Eixo H-H', 'Mapa', 'Feedback', 'Distúrbios', 'Quiz'];
slides.forEach((s, i) => { if (i) s.dataset.num = String(i).padStart(2, '0'); });
let cur = 0;
const go = i => { cur = Math.max(0, Math.min(slides.length - 1, i)); slides[cur].scrollIntoView({ behavior: 'smooth' }); };
const io = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  cur = slides.indexOf(e.target);
  $('#secLbl').textContent = names[cur];
  $$('.nav a').forEach(a => a.classList.toggle('on', a.hash === '#' + e.target.id));
}), { threshold: .45 });
slides.forEach(s => io.observe(s));
$('#prevSec').onclick = () => go(cur - 1);
$('#nextSec').onclick = () => go(cur + 1);
addEventListener('scroll', () => {
  const h = document.body.scrollHeight - innerHeight;
  $('#progressBar').style.width = (h > 0 ? scrollY / h * 100 : 0) + '%';
}, { passive: true });
addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select')) return;
  if (['ArrowRight', 'PageDown'].includes(e.key) || (e.key === ' ' && root.classList.contains('present'))) { e.preventDefault(); go(cur + 1); }
  if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); go(cur - 1); }
});

/* ---------- Modo apresentação ---------- */
const pBtn = $('#presentBtn');
const setPresent = on => { root.classList.toggle('present', on); pBtn.setAttribute('aria-pressed', on); pBtn.textContent = on ? 'Sair' : 'Apresentar'; };
pBtn.onclick = async () => {
  const on = !root.classList.contains('present');
  setPresent(on);
  try { on ? await root.requestFullscreen?.() : document.fullscreenElement && await document.exitFullscreen(); } catch { /* tela cheia negada: segue só com o modo */ }
};
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) setPresent(false); });

/* ---------- Receptores ---------- */
$$('[data-rec]').forEach(b => b.onclick = () => {
  const k = b.dataset.rec;
  $$('[data-rec]').forEach(x => x.setAttribute('aria-selected', x === b));
  $('#recMem').toggleAttribute('hidden', k !== 'mem'); // SVG não tem a propriedade .hidden
  $('#recNuc').toggleAttribute('hidden', k !== 'nuc');
  $$('[data-rec-panel]').forEach(p => { p.hidden = p.dataset.recPanel !== k; p.classList.add('swap'); });
  $(k === 'mem' ? '#amMem' : '#amNuc').beginElement?.();
});

/* ---------- Eixo hipotálamo-hipófise ---------- */
const HORM = {
  ocitocina: { n: 'Oxitocina', lobe: 'neuro', alvo: 'Útero e glândulas mamárias', f: 'Provoca as contrações do útero no parto e a ejeção do leite na amamentação. Também participa do vínculo afetivo.', orig: 'Produzida no hipotálamo, armazenada e liberada pela neuro-hipófise.' },
  adh: { n: 'ADH (vasopressina)', lobe: 'neuro', alvo: 'Rins (túbulos coletores)', f: 'Aumenta a reabsorção de água e deixa a urina mais concentrada. Em doses altas contrai os vasos e eleva a pressão.', orig: 'Produzido no hipotálamo, armazenado e liberado pela neuro-hipófise.' },
  gh: { n: 'GH (somatotrofina)', lobe: 'adeno', alvo: 'Fígado, ossos, músculos', f: 'Estimula o crescimento de ossos e músculos e a síntese de proteínas, em parte via IGF-1 produzido pelo fígado.', orig: 'Liberação estimulada por GHRH e inibida por somatostatina.' },
  tsh: { n: 'TSH (tireotrofina)', lobe: 'adeno', alvo: 'Tireoide', f: 'Estimula a tireoide a produzir e liberar T3 e T4.', orig: 'Liberação estimulada pelo TRH do hipotálamo.' },
  acth: { n: 'ACTH (corticotrofina)', lobe: 'adeno', alvo: 'Córtex das suprarrenais', f: 'Estimula a produção de cortisol, o hormônio do estresse.', orig: 'Liberação estimulada pelo CRH do hipotálamo.' },
  fsh: { n: 'FSH (folículo-estimulante)', lobe: 'adeno', alvo: 'Ovários e testículos', f: 'Na mulher, faz os folículos ovarianos amadurecerem. No homem, estimula a produção de espermatozoides.', orig: 'Liberação estimulada pelo GnRH do hipotálamo.' },
  lh: { n: 'LH (luteinizante)', lobe: 'adeno', alvo: 'Ovários e testículos', f: 'Na mulher, dispara a ovulação e forma o corpo lúteo. No homem, estimula as células de Leydig a produzir testosterona.', orig: 'Liberação estimulada pelo GnRH do hipotálamo.' },
  prl: { n: 'Prolactina', lobe: 'adeno', alvo: 'Glândulas mamárias', f: 'Estimula a produção de leite após o parto.', orig: 'Liberação inibida pela dopamina do hipotálamo.' },
};
$$('.chip').forEach(c => c.onclick = () => {
  const h = HORM[c.dataset.h];
  $$('.chip').forEach(x => x.classList.toggle('on', x === c));
  $('#adeno').classList.toggle('hot', h.lobe === 'adeno');
  $('#neuro').classList.toggle('hot', h.lobe === 'neuro');
  $('#axisOut').style.opacity = h.lobe === 'adeno' ? 1 : 0;
  $('#axisOut2').style.opacity = h.lobe === 'neuro' ? 1 : 0;
  const card = $('#hCard');
  card.innerHTML = `<p class="eyebrow">${h.lobe === 'adeno' ? 'Adeno-hipófise' : 'Neuro-hipófise'}</p><h4>${h.n}</h4>
    <dl class="k"><dt>Órgão-alvo</dt><dd>${h.alvo}</dd><dt>Função</dt><dd>${h.f}</dd><dt>Controle</dt><dd>${h.orig}</dd></dl>`;
  card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap');
});

/* ---------- Mapa das glândulas ---------- */
const seesaw = `<div class="seesaw">
  <svg viewBox="0 0 400 130" role="img" aria-label="Gangorra do cálcio: calcitonina abaixa, PTH eleva">
    <path d="M190 120 L200 74 L210 120 Z" fill="var(--ink-2)"/>
    <g class="beam" id="beam">
      <rect x="40" y="66" width="320" height="8" rx="4" fill="var(--ink)"/>
      <rect x="40" y="34" width="96" height="32" rx="8" fill="var(--accent)"/><text x="88" y="55" text-anchor="middle" fill="#fff" font-size="13" font-weight="700">Calcitonina</text>
      <rect x="264" y="34" width="96" height="32" rx="8" fill="var(--accent-2)"/><text x="312" y="55" text-anchor="middle" fill="#fff" font-size="13" font-weight="700">PTH</text>
    </g>
    <text x="200" y="20" text-anchor="middle" class="lbl strong" id="caTxt">Ca²⁺ no sangue: normal</text>
  </svg>
  <div class="seesaw-ctrl"><button class="chip" data-ca="hi">Cálcio alto</button><button class="chip" data-ca="lo">Cálcio baixo</button></div></div>`;
const GLANDS = {
  hipotalamo: { t: 'Hipotálamo', w: 'Base do encéfalo, acima da hipófise', h: [
    ['Hormônios liberadores e inibidores', 'TRH, CRH, GnRH, GHRH, somatostatina e dopamina controlam a adeno-hipófise.'],
    ['Oxitocina e ADH', 'São produzidos aqui e descem pelos axônios até a neuro-hipófise.']], note: 'Liga o sistema nervoso ao endócrino.' },
  hipofise: { t: 'Hipófise (pituitária)', w: 'Na sela turca do osso esfenoide', h: [
    ['Adeno-hipófise', 'Produz GH, TSH, ACTH, FSH, LH e prolactina.'],
    ['Neuro-hipófise', 'Armazena e libera oxitocina e ADH.']], note: 'Chamada de “glândula mestra”: comanda tireoide, suprarrenais e gônadas. Veja a seção 02.' },
  tireoide: { t: 'Tireoide', w: 'Pescoço, à frente da traqueia', h: [
    ['T3 e T4 (tiroxina)', 'Aceleram o metabolismo, o consumo de oxigênio e a produção de calor. Precisam de iodo.'],
    ['Calcitonina (células C)', 'Baixa o cálcio no sangue: guarda cálcio nos ossos.', 'b']], extra: seesaw },
  paratireoides: { t: 'Paratireoides', w: 'Quatro pequenas glândulas atrás da tireoide', h: [
    ['Paratormônio (PTH)', 'Sobe o cálcio no sangue: tira cálcio dos ossos, faz o rim reter cálcio e ativa a vitamina D para absorver mais no intestino.', 'b']], extra: seesaw, note: 'PTH e calcitonina são antagonistas: funcionam como uma gangorra.' },
  suprarrenais: { t: 'Suprarrenais (adrenais)', w: 'Sobre cada rim', split: [
    ['Córtex', [['Cortisol', 'Eleva a glicemia, combate a inflamação e ajuda a enfrentar o estresse prolongado.'], ['Aldosterona', 'Faz o rim reter sódio e água e eliminar potássio. Mantém a pressão arterial.']]],
    ['Medula', [['Adrenalina', 'Resposta de luta ou fuga: acelera o coração, dilata as pupilas e os brônquios, libera glicose.'], ['Noradrenalina', 'Contrai os vasos e eleva a pressão arterial.']]]] },
  pancreas: { t: 'Pâncreas endócrino', w: 'Atrás do estômago · glândula mista', split: [
    ['Células beta (β)', [['Insulina', 'Glicemia alta → insulina. Faz as células captarem glicose e o fígado guardá-la como glicogênio. Baixa a glicemia.']]],
    ['Células alfa (α)', [['Glucagon', 'Glicemia baixa → glucagon. Faz o fígado quebrar glicogênio e liberar glicose. Sobe a glicemia.']]]], note: 'Os dois agem nas ilhotas pancreáticas (de Langerhans), em sentidos opostos.' },
  ovarios: { t: 'Ovários', w: 'Pelve, um de cada lado do útero', h: [
    ['Estrógeno', 'Desenvolve as características sexuais femininas e espessa o endométrio na 1ª metade do ciclo.'],
    ['Progesterona', 'Feita pelo corpo lúteo. Mantém o endométrio e a gravidez.', 'b']], note: 'Controlados por FSH e LH da hipófise.' },
  testiculos: { t: 'Testículos', w: 'Bolsa escrotal', h: [
    ['Testosterona', 'Feita pelas células de Leydig. Desenvolve as características sexuais masculinas, a massa muscular e a espermatogênese.']], note: 'Controlados por FSH e LH da hipófise.' },
};
const item = ([n, d, c]) => `<div class="hitem ${c || ''}"><h5>${n}</h5><p>${d}</p></div>`;
function showGland(k, el) {
  const g = GLANDS[k];
  $$('.gland').forEach(x => x.classList.toggle('on', x === el));
  const body = g.split
    ? `<div class="split">${g.split.map(([h, l], i) => `<div><h6>${h}</h6><div class="hlist">${l.map(x => item([...x, i ? 'b' : ''])).join('')}</div></div>`).join('')}</div>`
    : `<div class="hlist">${g.h.map(item).join('')}</div>`;
  const p = $('#gPanel');
  p.innerHTML = `<p class="eyebrow">Glândula</p><h3>${g.t}</h3><p class="where">${g.w}</p>${body}${g.extra || ''}${g.note ? `<p class="muted" style="margin-top:14px">${g.note}</p>` : ''}`;
  p.classList.remove('swap'); void p.offsetWidth; p.classList.add('swap');
  $$('[data-ca]', p).forEach(b => b.onclick = () => {
    const hi = b.dataset.ca === 'hi';
    $('#beam').style.transform = `rotate(${hi ? 8 : -8}deg)`;
    $('#caTxt').textContent = hi ? 'Ca²⁺ alto → tireoide libera calcitonina → cálcio vai para o osso' : 'Ca²⁺ baixo → paratireoides liberam PTH → cálcio sai do osso';
  });
}
$$('.gland').forEach(el => {
  el.onclick = () => showGland(el.dataset.g, el);
  el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showGland(el.dataset.g, el); } };
});
$$('[data-sex]').forEach(b => b.onclick = () => {
  const f = b.dataset.sex === 'f';
  $$('[data-sex]').forEach(x => x.setAttribute('aria-pressed', x === b));
  $$('.f-only').forEach(x => x.toggleAttribute('hidden', !f));
  $$('.m-only').forEach(x => x.toggleAttribute('hidden', f));
});

/* ---------- Simulador de feedback ---------- */
const FB = {
  tireoide: { type: 'neg', nodes: [['Hipotálamo', 'libera TRH'], ['Hipófise', 'libera TSH'], ['Tireoide', 'libera T3 e T4'], ['Tecidos', 'metabolismo ↑']],
    meter: 'Nível de T3/T4 no sangue', back: 'inibe (−)',
    steps: [['T3/T4 caem abaixo do normal.', 20, [0]], ['O hipotálamo percebe e libera TRH.', 25, [0]], ['A hipófise responde com TSH.', 35, [1]], ['A tireoide produz mais T3 e T4.', 55, [2]], ['T3/T4 voltam ao normal e o metabolismo se ajusta.', 50, [3]], ['T3/T4 altos inibem hipotálamo e hipófise: TRH e TSH caem.', 50, [0, 1]]],
    sum: 'Feedback negativo: o resultado (T3/T4) desliga quem o produziu. O nível oscila em volta do normal.' },
  glicemia: { type: 'neg', nodes: [['Refeição', 'glicemia sobe'], ['Pâncreas (β)', 'libera insulina'], ['Fígado e músculos', 'captam glicose'], ['Sangue', 'glicemia cai']],
    meter: 'Glicemia (glicose no sangue)', back: 'desliga a insulina (−)',
    steps: [['Depois de comer, a glicemia sobe.', 85, [0]], ['As células beta detectam e liberam insulina.', 80, [1]], ['Fígado e músculos captam glicose e guardam glicogênio.', 60, [2]], ['A glicemia volta ao normal.', 50, [3]], ['Sem glicose sobrando, a insulina para. Se cair demais, as células alfa liberam glucagon.', 45, [1, 3]]],
    sum: 'Feedback negativo com dois hormônios antagonistas: insulina baixa a glicemia, glucagon sobe.' },
  parto: { type: 'pos', nodes: [['Bebê', 'pressiona o colo'], ['Neuro-hipófise', 'libera oxitocina'], ['Útero', 'contrai mais'], ['Colo do útero', 'mais pressão']],
    meter: 'Intensidade das contrações', back: 'estimula (+)',
    steps: [['A cabeça do bebê pressiona o colo do útero.', 20, [0]], ['Nervos avisam o hipotálamo, e a neuro-hipófise libera oxitocina.', 35, [1]], ['O útero contrai com mais força.', 55, [2]], ['Mais contração = mais pressão no colo.', 70, [3]], ['Mais pressão → mais oxitocina → contrações ainda mais fortes.', 90, [1, 2]], ['O ciclo só para quando o bebê nasce.', 10, [0]]],
    sum: 'Feedback positivo: o resultado aumenta o próprio estímulo até um evento final (o parto).' },
};
let fb = 'tireoide', step = 0;
function renderFB() {
  const s = FB[fb], pos = s.type === 'pos';
  s.nodes.forEach(([t, sub], i) => { $('#n' + i + 't').textContent = t; $('#n' + i + 's').textContent = sub; });
  $('#meterLbl').textContent = s.meter;
  ['#fbBack', '#fbBack2'].forEach(id => { const p = $(id); p.classList.toggle('pos', pos); p.classList.toggle('neg', !pos); p.setAttribute('marker-end', `url(#${pos ? 'arPos' : 'arNeg'})`); });
  const l = $('#fbBackLbl'); l.textContent = s.back; l.classList.toggle('posc', pos); l.classList.toggle('negc', !pos);
  $('#fbSteps').innerHTML = s.steps.map(([t], i) => `<li class="${i < step ? 'done' : i === step ? 'cur' : ''}">${t}</li>`).join('');
  const [, v, on] = s.steps[step];
  $$('.fnode').forEach((n, i) => n.classList.toggle('on', on.includes(i)));
  $('#meterBar').setAttribute('width', v * 3);
  $('#meterBar').style.fill = pos ? 'var(--accent-2)' : (v < 34 || v > 66 ? 'var(--neg)' : 'var(--accent)');
  $('#meterTxt').textContent = pos ? (v > 66 ? 'muito forte' : v > 33 ? 'aumentando' : 'fraca') : v < 34 ? 'abaixo do normal' : v > 66 ? 'acima do normal' : 'normal';
  $('#fbPrev').disabled = step === 0;
  $('#fbNext').textContent = step === s.steps.length - 1 ? 'Recomeçar ↺' : 'Próximo passo →';
  const sum = $('#fbSum'); sum.textContent = s.sum; sum.classList.toggle('pos', pos);
}
$$('[data-fb]').forEach(b => b.onclick = () => { fb = b.dataset.fb; step = 0; $$('[data-fb]').forEach(x => x.setAttribute('aria-selected', x === b)); renderFB(); });
$('#fbNext').onclick = () => { step = (step + 1) % FB[fb].steps.length; renderFB(); };
$('#fbPrev').onclick = () => { step = Math.max(0, step - 1); renderFB(); };
renderFB();

/* ---------- Casos clínicos ---------- */
const CASES = [
  ['Diabetes mellitus tipo 1', 'Pâncreas', 'down', 'Insulina ↓', 'Doença autoimune: o sistema imune destrói as células beta. Falta insulina. Começa em geral na infância ou adolescência.', 'Muita sede, urina frequente, fome, perda de peso, cansaço.', 'Sem insulina a glicose não entra nas células e fica alta no sangue. O corpo queima gordura e forma cetonas, com risco de cetoacidose. Tratamento: insulina diária.'],
  ['Diabetes mellitus tipo 2', 'Pâncreas', 'down', 'Resistência à insulina', 'As células deixam de responder bem à insulina. Ligado a obesidade, sedentarismo e genética. É o tipo mais comum.', 'Sede, urina frequente, visão turva, feridas que demoram a cicatrizar. Pode não ter sintomas no início.', 'O pâncreas produz insulina, mas o efeito é fraco. Ele trabalha demais e pode se esgotar. Tratamento: dieta, exercício, remédios e, às vezes, insulina.'],
  ['Hipotireoidismo', 'Tireoide', 'down', 'T3/T4 ↓', 'A tireoide produz pouco T3/T4. Causas: tireoidite de Hashimoto (autoimune) ou falta de iodo.', 'Cansaço, frio, ganho de peso, pele seca, intestino preso, lentidão.', 'Metabolismo lento. Com T3/T4 baixos falta o feedback negativo, e o TSH sobe. Na falta de iodo a tireoide cresce (bócio).'],
  ['Hipertireoidismo', 'Tireoide', 'up', 'T3/T4 ↑', 'A tireoide produz T3/T4 demais. Causa principal: doença de Graves, em que anticorpos imitam o TSH.', 'Perda de peso, calor, coração acelerado, tremor, ansiedade, olhos saltados (exoftalmia).', 'Metabolismo acelerado. O feedback negativo baixa o TSH, mas os anticorpos continuam estimulando a glândula.'],
  ['Gigantismo', 'Hipófise', 'up', 'GH ↑ na infância', 'Excesso de GH antes do fechamento das placas de crescimento dos ossos, geralmente por tumor benigno da hipófise.', 'Altura muito acima da média, mãos e pés grandes, crescimento acelerado.', 'Com as epífises ainda abertas, os ossos longos crescem em comprimento. O excesso de IGF-1 mantém o crescimento.'],
  ['Acromegalia', 'Hipófise', 'up', 'GH ↑ no adulto', 'Excesso de GH depois do fechamento das placas de crescimento, quase sempre por tumor benigno da hipófise.', 'Mãos, pés, mandíbula, nariz e lábios aumentam. Voz grossa, dor nas juntas.', 'Os ossos longos não crescem mais em altura. Crescem em espessura os ossos da face, das mãos e dos pés, e as partes moles.'],
  ['Nanismo hipofisário', 'Hipófise', 'down', 'GH ↓ na infância', 'Falta de GH na infância por defeito ou lesão da hipófise.', 'Baixa estatura proporcional: corpo pequeno, mas com proporções normais. A inteligência é normal.', 'Sem GH, os ossos crescem pouco. Tratamento: GH sintético antes do fechamento das epífises.'],
];
$('#cases').innerHTML = CASES.map(([n, g, d, h, c, s, f]) => `<details class="case"><summary>
  <div class="tagline"><span class="pill">${g}</span><span class="pill ${d}">${h}</span></div>
  <h3>${n}</h3><span class="plus" aria-hidden="true">+</span></summary>
  <div class="body"><div><b>Causa hormonal</b>${c}</div><div><b>Sintomas</b>${s}</div><div><b>Fisiopatologia</b>${f}</div></div></details>`).join('');

/* ---------- Quiz ---------- */
const QUIZ = [
  ['Qual hormônio é armazenado na neuro-hipófise e faz os rins reabsorverem água?', ['Prolactina', 'ADH', 'Insulina', 'TSH'], 1, 'O ADH é feito no hipotálamo, guardado na neuro-hipófise e age nos túbulos coletores dos rins.'],
  ['Como um hormônio esteroide, como o cortisol, age na célula?', ['Liga-se a um receptor na membrana e gera AMPc', 'Liga-se a um receptor dentro da célula e altera genes', 'Entra pelo ducto da glândula', 'Age só no sangue'], 1, 'Esteroides são lipossolúveis: atravessam a membrana, ligam um receptor interno e ativam genes.'],
  ['Depois de uma refeição, a glicemia sobe. O que o pâncreas libera?', ['Glucagon, pelas células alfa', 'Adrenalina, pela medula', 'Insulina, pelas células beta', 'Calcitonina'], 2, 'A insulina das células beta faz as células captarem glicose e baixa a glicemia.'],
  ['Qual é um exemplo de feedback positivo?', ['TSH controlando T3 e T4', 'Insulina baixando a glicemia', 'Oxitocina nas contrações do parto', 'PTH subindo o cálcio'], 2, 'No parto, mais contração gera mais oxitocina, que gera mais contração, até o bebê nascer.'],
  ['Um adulto passa a ter mãos, pés e mandíbula maiores por excesso de GH. Qual é o distúrbio?', ['Gigantismo', 'Nanismo hipofisário', 'Hipotireoidismo', 'Acromegalia'], 3, 'Acromegalia: excesso de GH depois que as placas de crescimento já fecharam.'],
];
let q = 0, score = 0;
function renderQ() {
  if (q >= QUIZ.length) {
    $('#qNum').textContent = 'Resultado';
    $('#qText').textContent = '';
    $('#qAns').innerHTML = `<div class="final"><div class="big">${score}/${QUIZ.length}</div><p>${score === 5 ? 'Turma craque em endocrinologia!' : score >= 3 ? 'Bom resultado. Revise o que errou.' : 'Vale rever as seções anteriores.'}</p></div>`;
    $('#qFeed').textContent = '';
    const b = $('#qNext'); b.disabled = false; b.textContent = 'Jogar de novo ↺';
    return;
  }
  const [t, opts] = QUIZ[q];
  $('#qNum').textContent = `Pergunta ${q + 1} de ${QUIZ.length}`;
  $('#qScore').textContent = `Acertos: ${score}`;
  $('#qText').textContent = t;
  $('#qAns').innerHTML = opts.map((o, i) => `<button data-i="${i}"><span>${'ABCD'[i]}</span>${o}</button>`).join('');
  $('#qFeed').className = 'qfeed'; $('#qFeed').textContent = '';
  const n = $('#qNext'); n.disabled = true; n.textContent = q === QUIZ.length - 1 ? 'Ver resultado →' : 'Próxima pergunta →';
  $$('#qAns button').forEach(b => b.onclick = () => {
    const ok = +b.dataset.i === QUIZ[q][2];
    if (ok) score++;
    $$('#qAns button').forEach(x => { x.disabled = true; if (+x.dataset.i === QUIZ[q][2]) x.classList.add('ok'); });
    if (!ok) b.classList.add('bad');
    $('#qFeed').className = 'qfeed ' + (ok ? 'ok' : 'bad');
    $('#qFeed').innerHTML = `<b>${ok ? 'Correto!' : 'Ainda não.'}</b> ${QUIZ[q][3]}`;
    $('#qScore').textContent = `Acertos: ${score}`;
    n.disabled = false;
  });
}
$('#qNext').onclick = () => { if (q >= QUIZ.length) { q = 0; score = 0; } else q++; renderQ(); };
renderQ();
