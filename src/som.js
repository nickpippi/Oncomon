// Motor de áudio chiptune do Oncomon (Web Audio API, 100% sintetizado, sem arquivos externos).
// - Trilhas sonoras em sequenciador com "lookahead" (menu, mapa, 1 por chefe, clínico, reflexão, final).
// - Jingles curtos (vitória, derrota, evolução) que silenciam a trilha enquanto tocam.
// - Efeito sonoro próprio para cada golpe do clone, cada golpe inimigo e cada animação de morte.
// O som vem LIGADO por padrão (preferência salva em localStorage) e o áudio é destravado
// automaticamente no primeiro toque/tecla do usuário (exigência dos navegadores).

const CHAVE_PREF = 'oncomon.som';

let ctx = null;
let master = null;
let busMusica = null;
let busSfx = null;
let ondas = {};
let bufRuido = null;

let ativo = lerPreferencia();
let desbloqueado = false;

let temaAtual = null;   // trilha desejada pela tela atual
let temaTocando = null; // trilha em execução
let ganhoTema = null;
let timerSeq = null;
let proxTempo = 0;
let passo = 0;
let silencioAte = 0;    // jingles empurram o início da próxima trilha

function lerPreferencia() {
  try {
    const v = localStorage.getItem(CHAVE_PREF);
    return v === null ? true : v === '1';
  } catch {
    return true;
  }
}

function salvarPreferencia() {
  try { localStorage.setItem(CHAVE_PREF, ativo ? '1' : '0'); } catch {}
}

function criarOndaPulso(c, duty) {
  const n = 40;
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  for (let i = 1; i < n; i++) {
    real[i] = (2 / (i * Math.PI)) * Math.sin(i * Math.PI * duty);
  }
  return c.createPeriodicWave(real, imag);
}

function garantirContexto() {
  if (!ativo || !desbloqueado) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.85;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    master.connect(comp);
    comp.connect(ctx.destination);
    busMusica = ctx.createGain();
    busMusica.gain.value = 0.52;
    busMusica.connect(master);
    busSfx = ctx.createGain();
    busSfx.gain.value = 0.92;
    busSfx.connect(master);
    ondas = {
      p25: criarOndaPulso(ctx, 0.25),
      p12: criarOndaPulso(ctx, 0.125)
    };
    const tam = ctx.sampleRate;
    bufRuido = ctx.createBuffer(1, tam, ctx.sampleRate);
    const d = bufRuido.getChannelData(0);
    let lfsr = 0xACE1;
    for (let i = 0; i < tam; i++) {
      const bit = ((lfsr >> 0) ^ (lfsr >> 2) ^ (lfsr >> 3) ^ (lfsr >> 5)) & 1;
      lfsr = (lfsr >> 1) | (bit << 15);
      d[i] = (lfsr & 1) ? 0.8 : -0.8;
    }
    ctx.addEventListener('statechange', () => {
      if (ctx && ctx.state === 'running' && ativo && temaAtual) {
        if (!temaTocando || !timerSeq) {
          iniciarTema(temaAtual, true);
        } else {
          proxTempo = Math.max(ctx.currentTime + 0.05, silencioAte);
          agendar();
        }
      }
    });
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function desbloquearAudio() {
  desbloqueado = true;
  if (!ativo) return;
  const c = garantirContexto();
  if (!c) return;
  if (c.state === 'suspended') {
    c.resume().then(() => {
      if (ativo && temaAtual && (!temaTocando || !timerSeq)) {
        iniciarTema(temaAtual, true);
      }
    }).catch(() => {});
  } else if (temaAtual && (!temaTocando || !timerSeq)) {
    iniciarTema(temaAtual, true);
  }
}

if (typeof window !== 'undefined') {
  for (const tipo of ['pointerdown', 'keydown', 'touchend', 'click']) {
    window.addEventListener(tipo, desbloquearAudio, { capture: true, passive: true });
  }
}

function aplicarOnda(o, tipo) {
  if (ondas[tipo]) o.setPeriodicWave(ondas[tipo]);
  else o.type = tipo;
}

// ==================== PRIMITIVAS (tempo absoluto) ====================
function tomAbs(t0, f, dur, { tipo = 'square', vol = 0.06, ate = null, vib = 0, destino = busSfx, ataque = 0.006, sustentar = false } = {}) {
  const c = ctx;
  const o = c.createOscillator();
  aplicarOnda(o, tipo);
  o.frequency.setValueAtTime(f, t0);
  if (ate) o.frequency.exponentialRampToValueAtTime(Math.max(20, ate), t0 + dur);
  let lfo = null;
  if (vib) {
    lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = 6;
    lg.gain.value = f * vib;
    lfo.connect(lg);
    lg.connect(o.frequency);
    lfo.start(t0);
    lfo.stop(t0 + dur + 0.05);
  }
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + ataque);
  if (sustentar) {
    const tDecai = t0 + Math.min(dur * 0.5, 0.12);
    const tSolta = Math.max(tDecai + 0.005, t0 + dur - 0.035);
    g.gain.linearRampToValueAtTime(vol * 0.62, tDecai);
    g.gain.setValueAtTime(vol * 0.62, tSolta);
    g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
  } else {
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }
  o.connect(g);
  g.connect(destino);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

function ruidoAbs(t0, dur, { vol = 0.08, freq = 1200, ate = null, filtro = 'bandpass', q = 1, destino = busSfx } = {}) {
  const c = ctx;
  const src = c.createBufferSource();
  src.buffer = bufRuido;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = filtro;
  f.frequency.setValueAtTime(freq, t0);
  f.Q.value = q;
  if (ate) f.frequency.exponentialRampToValueAtTime(Math.max(20, ate), t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f);
  f.connect(g);
  g.connect(destino);
  src.start(t0, Math.random() * 0.6);
  src.stop(t0 + dur + 0.05);
}

// Atalhos para efeitos (tempo relativo ao "agora")
function bip(f, dur, opts = {}) {
  tomAbs(ctx.currentTime + 0.005 + (opts.atraso || 0), f, dur, opts);
}
function chiado(dur, opts = {}) {
  ruidoAbs(ctx.currentTime + 0.005 + (opts.atraso || 0), dur, opts);
}

// ==================== NOTAÇÃO MUSICAL ====================
const NOMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midiDe(nome) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(nome);
  if (!m) return null;
  const n = NOMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return n + (Number(m[3]) + 1) * 12;
}
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

const INTERVALOS = { '': [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8], sus: [0, 5, 7] };
function acorde(nome) {
  const m = /^([A-G][#b]?)(m|dim|aug|sus)?$/.exec(nome);
  if (!m) return { raiz: 48, tons: [48, 52, 55] };
  const raiz = midiDe(`${m[1]}3`);
  return { raiz, tons: INTERVALOS[m[2] || ''].map(i => raiz + i) };
}

// [passo, semitons acima da raiz (oitava 2), duração em 16 avos]
const PADROES_BAIXO = {
  oitavas: [[0, 0, 2], [2, 12, 2], [4, 0, 2], [6, 12, 2], [8, 0, 2], [10, 12, 2], [12, 0, 2], [14, 12, 2]],
  pulso: [[0, 0, 2], [2, 0, 2], [4, 0, 2], [6, 0, 2], [8, 0, 2], [10, 0, 2], [12, 0, 2], [14, 0, 2]],
  marcha: [[0, 0, 3], [4, 7, 3], [8, 0, 3], [12, 7, 3]],
  longo: [[0, 0, 15]],
  batida: [[0, 0, 6], [6, 0, 2], [8, 7, 4], [12, 12, 4]],
  galope: [[0, 0, 1], [2, 0, 1], [3, 0, 1], [4, 0, 1], [6, 0, 1], [7, 0, 1], [8, 0, 1], [10, 0, 1], [11, 0, 1], [12, 0, 1], [14, 12, 1], [15, 7, 1]],
  caminhada: [[0, 0, 4], [4, 7, 4], [8, 12, 4], [12, 7, 4]]
};
const PADROES_ARPEJO = {
  sobe: [0, 1, 2, 3],
  vaivem: [0, 1, 2, 1],
  cascata: [3, 2, 1, 0]
};

// melodias: cada token = 1 colcheia (div 2) | "." segura a nota anterior | "-" pausa
function parseLinha(str, passosPorToken) {
  const toks = str.trim().split(/\s+/);
  const ev = [];
  let ultimo = null;
  toks.forEach((tk, i) => {
    const p = i * passosPorToken;
    if (tk === '.') {
      if (ultimo) ultimo.dur += passosPorToken;
      return;
    }
    const m = tk === '-' ? null : midiDe(tk);
    if (m === null) {
      ultimo = null;
      return;
    }
    ultimo = { passo: p, midi: m, dur: passosPorToken };
    ev.push(ultimo);
  });
  return ev;
}

// ==================== TRILHAS ====================
// Bateria: 16 caracteres por compasso (x = batida, X = acentuada, - = silêncio)
const TRILHAS = {
  // Menu: misterioso e convidativo (Dó menor)
  menu: {
    bpm: 108,
    acordes: ['Cm', 'Ab', 'Eb', 'Bb', 'Cm', 'Ab', 'Eb', 'Bb'],
    baixo: 'oitavas', volBaixo: 0.09,
    arpejo: 'sobe', volArpejo: 0.022,
    melodia: [
      'G4 . C5 . D5 Eb5 . D5', 'C5 . . Ab4 . C5 Eb5 .', 'Bb4 . G4 . Bb4 Eb5 . F5', 'D5 . . . Bb4 . - -',
      'G5 . F5 Eb5 D5 . C5 .', 'Eb5 . C5 . Ab4 . C5 .', 'G5 . F5 . Eb5 . Bb4 .', 'D5 . F5 . Bb5 . . -'
    ],
    onda: 'p25', volMelodia: 0.07,
    bateria: { k: 'x-------x-------', s: '----x-------x---', h: '--x---x---x---x-' }
  },
  // Mapa: aventura leve de caminhada (Fá maior)
  mapa: {
    bpm: 100,
    acordes: ['F', 'Dm', 'Bb', 'C', 'F', 'Dm', 'Bb', 'C'],
    baixo: 'caminhada', volBaixo: 0.09,
    arpejo: null,
    pad: true,
    melodia: [
      'F4 . A4 . C5 . A4 .', 'D5 . C5 . A4 . F4 .', 'G4 . Bb4 . D5 . C5 Bb4', 'A4 . G4 . E4 . C4 .',
      'F5 . E5 . C5 . A4 .', 'D5 . F5 . E5 D5 C5 .', 'Bb4 . D5 . F5 . D5 .', 'E5 . . . G5 . . -'
    ],
    onda: 'p12', volMelodia: 0.075,
    bateria: { k: 'x-------x-------', s: '------------x---', h: 'x---x---x---x---' }
  },
  // Barreira Epitelial: marcha ordeira das vizinhas (Lá menor)
  b1: {
    bpm: 118,
    acordes: ['Am', 'Am', 'F', 'G', 'Am', 'Dm', 'E', 'E'],
    baixo: 'marcha', volBaixo: 0.1,
    arpejo: 'vaivem', volArpejo: 0.018,
    melodia: [
      'A4 . A4 C5 E5 . C5 .', 'A4 . B4 C5 B4 . A4 .', 'F4 . A4 C5 F5 . E5 D5', 'D5 . B4 . G4 . B4 .',
      'E5 . E5 . A5 . E5 .', 'F5 . E5 D5 C5 . A4 .', 'G#4 . B4 . E5 . D5 .', 'B4 . G#4 . E4 . - -'
    ],
    onda: 'square', volMelodia: 0.06,
    bateria: { k: 'x---x---x---x---', s: '----x-------x-xx', h: '--x---x---x---x-' }
  },
  // Célula NK: patrulha rápida e tensa (Mi menor)
  b2: {
    bpm: 152,
    acordes: ['Em', 'C', 'Em', 'B', 'Em', 'C', 'Am', 'B'],
    baixo: 'galope', volBaixo: 0.09,
    arpejo: 'sobe', volArpejo: 0.02,
    melodia: [
      'E5 - E5 G5 - E5 F#5 G5', 'E5 . C5 . G4 . C5 E5', 'B5 - B5 A5 G5 F#5 E5 F#5', 'D#5 . F#5 . B4 . D#5 .',
      'E5 G5 B5 G5 E5 G5 B5 G5', 'C6 . B5 . G5 . E5 .', 'A5 G5 F#5 E5 D#5 E5 F#5 A5', 'B5 . . . D#5 . F#5 .'
    ],
    onda: 'p25', volMelodia: 0.06,
    bateria: { k: 'x--x--x-x--x--x-', s: '----x-------x---', h: 'xxxxxxxxxxxxxxxx' }
  },
  // Linfócito T: heroico e militar (Ré menor)
  b3: {
    bpm: 132,
    acordes: ['Dm', 'Bb', 'C', 'Dm', 'Dm', 'Gm', 'A', 'A'],
    baixo: 'batida', volBaixo: 0.1,
    arpejo: 'vaivem', volArpejo: 0.018,
    melodia: [
      'D5 . . A4 D5 . F5 .', 'F5 . E5 D5 Bb4 . . .', 'C5 . E5 . G5 . F5 E5', 'D5 . . . A4 . . -',
      'A5 . . F5 A5 . D6 .', 'Bb5 . A5 G5 D5 . G5 .', 'A5 . G5 . F5 . E5 .', 'C#5 . E5 . A5 . . -'
    ],
    onda: 'square', volMelodia: 0.06,
    bateria: { k: 'x-------x-x-----', s: '----x-------x-xx', h: 'x-x-x-x-x-x-x-x-' }
  },
  // Zona de Hipóxia: lenta, escura, com batida de coração (Dó menor / Réb)
  b4: {
    bpm: 80,
    acordes: ['Cm', 'Cm', 'Db', 'Db', 'Bbm', 'Bbm', 'C', 'C'],
    baixo: 'longo', volBaixo: 0.11,
    arpejo: 'cascata', volArpejo: 0.014,
    pad: true,
    melodia: [
      'C5 . . . Eb5 . . .', 'D5 . . . G4 . . .', 'Ab4 . . . F4 . . .', 'Db5 . . . C5 . . .',
      'Bb4 . . . Db5 . . .', 'F5 . . . Eb5 . Db5 .', 'E4 . . . G4 . . .', 'C5 . . . - - - -'
    ],
    onda: 'triangle', volMelodia: 0.09, vibrato: 0.012,
    bateria: { k: 'x--x------------', s: '----------------', h: '--------x-------' }
  },
  // Quimioterapia: tóxica e insistente (Sol menor)
  t1: {
    bpm: 140,
    acordes: ['Gm', 'Eb', 'Cm', 'D', 'Gm', 'Eb', 'Cm', 'D'],
    baixo: 'pulso', volBaixo: 0.1,
    arpejo: null,
    melodia: [
      'G4 G4 Bb4 G4 D5 G4 C#5 G4', 'G4 G4 Bb4 G4 Eb5 D5 Bb4 G4', 'C5 C5 Eb5 C5 G5 F5 Eb5 C5', 'D5 . F#5 . A5 . C6 .',
      'Bb5 . A5 . G5 . D5 .', 'Eb5 . G5 . Bb5 . G5 .', 'C6 . Bb5 . G5 . Eb5 .', 'F#5 . A5 . D5 . . -'
    ],
    onda: 'p12', volMelodia: 0.065,
    bateria: { k: 'x---x---x---x---', s: '----x-------x---', h: '-x-x-x-x-x-x-x-x' }
  },
  // Radioterapia: pulsos eletrônicos de feixe (Fá# menor)
  t2: {
    bpm: 128,
    acordes: ['F#m', 'D', 'A', 'E', 'F#m', 'D', 'A', 'E'],
    baixo: 'oitavas', volBaixo: 0.1,
    arpejo: 'sobe', volArpejo: 0.03,
    melodia: [
      'C#5 . . . F#5 . E5 .', 'D5 . . . A4 . . .', 'C#5 . E5 . A5 . G#5 .', 'B4 . . . G#4 . . .',
      'F#5 . G#5 . A5 . C#6 .', 'B5 . A5 . F#5 . D5 .', 'E5 . A5 . C#6 . B5 .', 'G#5 . . . E5 . . -'
    ],
    onda: 'triangle', volMelodia: 0.1,
    bateria: { k: 'x---x---x---x---', s: '----x-------x---', h: 'x-xxx-xxx-xxx-xx' }
  },
  // Imunoterapia: épica, o corpo desperta (Si menor)
  t3: {
    bpm: 138,
    acordes: ['Bm', 'G', 'D', 'A', 'Bm', 'G', 'D', 'A'],
    baixo: 'batida', volBaixo: 0.1,
    arpejo: 'vaivem', volArpejo: 0.02,
    pad: true,
    melodia: [
      'F#5 . . . B4 . D5 F#5', 'G5 . F#5 . E5 . D5 .', 'A5 . . . F#5 . D5 .', 'E5 . . . C#5 . E5 .',
      'B5 . A5 . F#5 . D5 .', 'G5 . B5 . D6 . B5 .', 'A5 . F#5 . D5 . F#5 .', 'E5 . C#5 . A4 . . -'
    ],
    onda: 'p25', volMelodia: 0.065,
    bateria: { k: 'x-----x-x-------', s: '----x-------x---', h: 'x-x-x-x-x-x-x-x-' }
  },
  // Terapia-Alvo: chefe final, intenso (Dó menor harmônico)
  t4: {
    bpm: 156,
    acordes: ['Cm', 'Ab', 'Fm', 'G', 'Cm', 'Ab', 'Fm', 'G'],
    baixo: 'galope', volBaixo: 0.1,
    arpejo: 'sobe', volArpejo: 0.022,
    melodia: [
      'C5 Eb5 G5 C6 B5 G5 Eb5 D5', 'C5 Eb5 Ab5 C6 Bb5 Ab5 G5 F5', 'F5 Ab5 C6 F6 Eb6 C6 Ab5 F5', 'G5 . B5 . D6 . F6 .',
      'Eb6 . D6 . C6 . G5 .', 'Ab5 . G5 . F5 . Eb5 .', 'F5 . G5 . Ab5 . B5 .', 'C6 . B5 . G5 . . -'
    ],
    onda: 'square', volMelodia: 0.055,
    bateria: { k: 'x-x---x-x-x---x-', s: '----x-------x---', h: 'xxxxxxxxxxxxxxxx' }
  },
  // Modo Clínico: calma para pensar (Dó maior)
  clinico: {
    bpm: 92,
    acordes: ['C', 'Am', 'F', 'G'],
    baixo: 'caminhada', volBaixo: 0.08,
    arpejo: 'vaivem', volArpejo: 0.02,
    melodia: ['E5 . . . G5 . E5 .', 'C5 . . . E5 . . .', 'A4 . C5 . F5 . E5 .', 'D5 . . . B4 . . .'],
    onda: 'triangle', volMelodia: 0.09,
    bateria: { k: 'x-------x-------', s: '----------------', h: '----x-------x---' }
  },
  // Reflexão (derrota, diagnóstico, A Virada): lenta e introspectiva (Lá menor)
  reflexao: {
    bpm: 70,
    acordes: ['Am', 'F', 'C', 'G'],
    baixo: 'longo', volBaixo: 0.08,
    arpejo: 'sobe', volArpejo: 0.018,
    pad: true,
    melodia: ['E5 . . . . . D5 .', 'C5 . . . A4 . . .', 'G4 . . . C5 . E5 .', 'D5 . . . . . - -'],
    onda: 'triangle', volMelodia: 0.085, vibrato: 0.01,
    bateria: null
  },
  // Resumo final: esperançosa (Sol maior)
  final: {
    bpm: 100,
    acordes: ['G', 'D', 'Em', 'C'],
    baixo: 'oitavas', volBaixo: 0.08,
    arpejo: null,
    pad: true,
    melodia: ['D5 . G5 . B5 . A5 G5', 'F#5 . A5 . D5 . . .', 'E5 . G5 . B5 . A5 .', 'G5 . E5 . C5 . D5 .'],
    onda: 'p25', volMelodia: 0.065,
    bateria: { k: 'x-------x-------', s: '----x-------x---', h: 'x-x-x-x-x-x-x-x-' }
  }
};

const compiladas = {};

function compilarTrilha(def) {
  const barras = def.acordes.length;
  const total = barras * 16;
  const passos = Array.from({ length: total }, () => []);
  const add = (p, n) => passos[((p % total) + total) % total].push(n);

  def.acordes.forEach((nome, b) => {
    const ac = acorde(nome);
    const base = b * 16;
    for (const [p, semi, dur] of PADROES_BAIXO[def.baixo] || PADROES_BAIXO.oitavas) {
      add(base + p, { tipo: 'tom', midi: ac.raiz - 12 + semi, dur, onda: 'triangle', vol: def.volBaixo ?? 0.09 });
    }
    if (def.arpejo) {
      const tons = [...ac.tons.map(t => t + 12), ac.raiz + 24];
      const pad = PADROES_ARPEJO[def.arpejo];
      for (let i = 0; i < 16; i++) {
        add(base + i, { tipo: 'tom', midi: tons[pad[i % pad.length]], dur: 1, onda: 'p12', vol: def.volArpejo ?? 0.02 });
      }
    }
    if (def.pad) {
      for (const t of ac.tons) {
        add(base, { tipo: 'tom', midi: t + 12, dur: 16, onda: 'triangle', vol: 0.022 });
      }
    }
    if (def.bateria) {
      for (const [chave, tipo] of [['k', 'bumbo'], ['s', 'caixa'], ['h', 'chimbal']]) {
        const padrao = def.bateria[chave] || '';
        for (let i = 0; i < 16; i++) {
          const ch = padrao[i];
          if (ch === 'x' || ch === 'X') add(base + i, { tipo, forte: ch === 'X' });
        }
      }
    }
  });

  for (const ev of parseLinha(def.melodia.join(' '), 2)) {
    add(ev.passo, { tipo: 'tom', midi: ev.midi, dur: ev.dur, onda: def.onda || 'square', vol: def.volMelodia ?? 0.06, vib: def.vibrato || 0 });
  }
  return { bpm: def.bpm, total, passos };
}

function trilhaCompilada(id) {
  if (!compiladas[id] && TRILHAS[id]) compiladas[id] = compilarTrilha(TRILHAS[id]);
  return compiladas[id];
}

function tocarPasso(n, t, dPasso, destino) {
  if (n.tipo === 'tom') {
    tomAbs(t, mtof(n.midi), Math.max(0.05, n.dur * dPasso * 0.94), {
      tipo: n.onda, vol: n.vol, destino, sustentar: true, vib: n.vib || 0, ataque: 0.008
    });
  } else if (n.tipo === 'bumbo') {
    tomAbs(t, 150, 0.14, { tipo: 'sine', vol: 0.32, ate: 42, destino, ataque: 0.002 });
  } else if (n.tipo === 'caixa') {
    ruidoAbs(t, 0.12, { vol: 0.12, freq: 1800, filtro: 'highpass', destino });
    tomAbs(t, 190, 0.08, { tipo: 'triangle', vol: 0.06, ate: 120, destino, ataque: 0.002 });
  } else if (n.tipo === 'chimbal') {
    ruidoAbs(t, 0.035, { vol: 0.045, freq: 7000, filtro: 'highpass', destino });
  }
}

function agendar() {
  if (!ctx || ctx.state !== 'running' || !temaTocando || !ganhoTema) return;
  const T = trilhaCompilada(temaTocando);
  const dPasso = 60 / T.bpm / 4;
  const agora = ctx.currentTime;
  if (proxTempo < agora) proxTempo = agora + 0.04;
  if (proxTempo < silencioAte) proxTempo = silencioAte;
  while (proxTempo < agora + 0.16) {
    for (const n of T.passos[passo % T.total]) tocarPasso(n, proxTempo, dPasso, ganhoTema);
    proxTempo += dPasso;
    passo++;
  }
}

export function somAtivo() {
  return ativo;
}

export function iniciarTema(id, forcar = false) {
  if (!id || !TRILHAS[id]) return;
  temaAtual = id;
  if (!forcar && temaTocando === id && timerSeq) return;
  const c = garantirContexto();
  if (!c) return;
  pararTema(true);
  temaTocando = id;
  passo = 0;
  ganhoTema = c.createGain();
  ganhoTema.gain.value = 1;
  ganhoTema.connect(busMusica);
  proxTempo = Math.max(c.currentTime + 0.06, silencioAte);
  agendar();
  timerSeq = setInterval(agendar, 25);
}

export function pararTema(manterDesejo = false) {
  if (timerSeq) {
    clearInterval(timerSeq);
    timerSeq = null;
  }
  if (ganhoTema && ctx) {
    const g = ganhoTema;
    const t = ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0.0001, t + 0.12);
    setTimeout(() => { try { g.disconnect(); } catch {} }, 400);
  }
  ganhoTema = null;
  temaTocando = null;
  if (!manterDesejo) temaAtual = null;
}

export function alternarSom(forcar) {
  ativo = typeof forcar === 'boolean' ? forcar : !ativo;
  salvarPreferencia();
  if (ativo) {
    desbloqueado = true;
    garantirContexto();
    tocar('selecao');
    if (temaAtual) iniciarTema(temaAtual, true);
  } else {
    pararTema(true);
  }
  return ativo;
}

// ==================== JINGLES (não repetem) ====================
const JINGLES = {
  vitoria: {
    bpm: 150, onda: 'p25',
    notas: [['C5', 0, 0.5], ['E5', 0.5, 0.5], ['G5', 1, 0.5], ['C6', 1.5, 1.5], ['A5', 3, 0.5], ['B5', 3.5, 0.5], ['C6', 4, 2]],
    baixo: [['C3', 0, 1.5], ['G3', 1.5, 1.5], ['F3', 3, 1], ['C3', 4, 2]]
  },
  derrota: {
    bpm: 76, onda: 'triangle',
    notas: [['E5', 0, 1], ['D5', 1, 1], ['C5', 2, 1], ['B4', 3, 1], ['A4', 4, 3]],
    baixo: [['A2', 0, 2], ['F2', 2, 2], ['E2', 4, 1], ['A2', 5, 2]]
  },
  evolucao: {
    bpm: 170, onda: 'square',
    notas: [['C4', 0, 0.5], ['E4', 0.5, 0.5], ['G4', 1, 0.5], ['C5', 1.5, 0.5], ['E5', 2, 0.5], ['G5', 2.5, 0.5], ['C6', 3, 0.5], ['B5', 3.5, 0.5], ['C6', 4, 3]],
    baixo: [['C3', 0, 2], ['G2', 2, 1], ['C3', 3, 1], ['C3', 4, 3]]
  }
};

function tocarJingle(id) {
  const J = JINGLES[id];
  const c = ctx;
  const t0 = c.currentTime + 0.05;
  const beat = 60 / J.bpm;
  let fim = 0;
  for (const [n, ini, dur] of J.notas) {
    tomAbs(t0 + ini * beat, mtof(midiDe(n)), dur * beat * 0.95, { tipo: J.onda, vol: 0.09, destino: busMusica, sustentar: true });
    fim = Math.max(fim, ini + dur);
  }
  for (const [n, ini, dur] of J.baixo) {
    tomAbs(t0 + ini * beat, mtof(midiDe(n)), dur * beat * 0.95, { tipo: 'triangle', vol: 0.12, destino: busMusica, sustentar: true });
  }
  silencioAte = t0 + fim * beat + 0.35;
}

// ==================== EFEITOS SONOROS ====================
const EFEITOS = {
  // ---- Interface ----
  selecao: () => { bip(587.33, 0.055, { vol: 0.04 }); bip(880, 0.065, { vol: 0.035, atraso: 0.045 }); },
  voltar: () => { bip(523.25, 0.055, { vol: 0.035 }); bip(392, 0.07, { vol: 0.035, atraso: 0.045 }); },
  transicao: () => { [293.66, 440, 587.33].forEach((f, i) => bip(f, 0.1, { tipo: 'triangle', vol: 0.05, atraso: i * 0.055 })); },
  alarme: () => { bip(740, 0.08, { vol: 0.045 }); bip(554.37, 0.09, { vol: 0.045, atraso: 0.09 }); },

  // ---- Combate genérico ----
  acerto: () => { chiado(0.09, { vol: 0.09, freq: 950 }); bip(240, 0.11, { vol: 0.06, atraso: 0.01, ate: 95 }); },
  critico: () => {
    chiado(0.15, { vol: 0.11, freq: 1600 });
    bip(784, 0.07, { vol: 0.055 });
    bip(1046.5, 0.09, { vol: 0.055, atraso: 0.06 });
    bip(310, 0.16, { tipo: 'sawtooth', vol: 0.05, atraso: 0.11, ate: 110 });
  },
  erro: () => { chiado(0.22, { vol: 0.06, freq: 500, ate: 2500, filtro: 'bandpass', q: 2 }); },
  cura: () => {
    [392, 523.25, 659.25].forEach((f, i) => bip(f, 0.12, { tipo: 'triangle', vol: 0.06, atraso: i * 0.08 }));
    bip(783.99, 0.2, { vol: 0.035, atraso: 0.24 });
  },
  buff: () => { [330, 440, 554.37].forEach((f, i) => bip(f, 0.08, { vol: 0.04, atraso: i * 0.06 })); },
  debuff: () => { [370, 293.66, 220].forEach((f, i) => bip(f, 0.1, { vol: 0.045, atraso: i * 0.075 })); },
  item: () => { bip(660, 0.06, { tipo: 'triangle', vol: 0.06 }); bip(990, 0.12, { tipo: 'triangle', vol: 0.06, atraso: 0.06 }); },
  catastrofe: () => {
    chiado(0.5, { vol: 0.12, freq: 620, ate: 120 });
    bip(440, 0.35, { tipo: 'sawtooth', vol: 0.06, ate: 82 });
    bip(311.13, 0.45, { vol: 0.05, atraso: 0.18, ate: 55 });
  },

  // ---- Golpes do clone ----
  golpe_sinal: () => {
    [330, 440, 554, 659].forEach((f, i) => bip(f, 0.06, { tipo: 'p25', vol: 0.05, atraso: i * 0.045 }));
    bip(880, 0.22, { tipo: 'square', vol: 0.045, atraso: 0.2, ate: 1400, vib: 0.02 });
  },
  golpe_freio: () => {
    chiado(0.06, { vol: 0.14, freq: 3200, filtro: 'highpass' });
    bip(1250, 0.05, { vol: 0.06 });
    bip(640, 0.28, { tipo: 'sawtooth', vol: 0.06, atraso: 0.05, ate: 110 });
    chiado(0.05, { vol: 0.1, freq: 2500, filtro: 'highpass', atraso: 0.14 });
  },
  golpe_apoptose: () => {
    bip(523.25, 0.45, { tipo: 'triangle', vol: 0.07, vib: 0.015 });
    bip(783.99, 0.45, { tipo: 'triangle', vol: 0.05, atraso: 0.06, vib: 0.015 });
    bip(1046.5, 0.55, { tipo: 'sine', vol: 0.045, atraso: 0.12, vib: 0.03 });
  },
  golpe_telomerase: () => {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => bip(f, 0.12, { tipo: 'triangle', vol: 0.055, atraso: i * 0.06 }));
    chiado(0.3, { vol: 0.025, freq: 8000, filtro: 'highpass', atraso: 0.2 });
  },
  golpe_vasos: () => {
    chiado(0.45, { vol: 0.08, freq: 250, ate: 1400, filtro: 'lowpass' });
    [0.12, 0.2, 0.27, 0.36, 0.42].forEach((a, i) => bip(500 + i * 120, 0.07, { tipo: 'sine', vol: 0.06, atraso: a, ate: 900 + i * 150 }));
  },
  golpe_pdl1: () => {
    bip(988, 0.13, { tipo: 'square', vol: 0.055 });
    bip(740, 0.2, { tipo: 'square', vol: 0.055, atraso: 0.14 });
    bip(120, 0.12, { tipo: 'sine', vol: 0.12, atraso: 0.14, ate: 60 });
  },
  golpe_warburg: () => {
    chiado(0.4, { vol: 0.06, freq: 900, q: 3 });
    for (let i = 0; i < 8; i++) bip(170 + (i % 3) * 60, 0.05, { tipo: 'triangle', vol: 0.07, atraso: i * 0.045, ate: 320 + (i % 2) * 80 });
  },
  golpe_plasticidade: () => {
    bip(1568, 0.55, { tipo: 'sine', vol: 0.05, ate: 700, vib: 0.01 });
    bip(2093, 0.45, { tipo: 'triangle', vol: 0.03, atraso: 0.08, ate: 1046 });
    chiado(0.5, { vol: 0.03, freq: 6500, filtro: 'highpass' });
  },
  golpe_invasao: () => {
    chiado(0.28, { vol: 0.18, freq: 700, ate: 140, filtro: 'lowpass' });
    bip(220, 0.32, { tipo: 'sawtooth', vol: 0.08, ate: 55 });
    bip(110, 0.32, { tipo: 'square', vol: 0.06, atraso: 0.05, ate: 40 });
  },
  golpe_necrose: () => {
    bip(140, 0.55, { tipo: 'sawtooth', vol: 0.07, ate: 60 });
    bip(147, 0.55, { tipo: 'sawtooth', vol: 0.06, ate: 57 });
    chiado(0.35, { vol: 0.08, freq: 400, filtro: 'lowpass', atraso: 0.1 });
  },

  // ---- Golpes dos adversários ----
  inimigo_contato: () => { bip(170, 0.16, { vol: 0.09, ate: 70 }); chiado(0.08, { vol: 0.1, freq: 450, filtro: 'lowpass' }); bip(170, 0.12, { vol: 0.06, atraso: 0.16, ate: 80 }); },
  inimigo_caderina: () => {
    bip(900, 0.04, { vol: 0.05 });
    bip(900, 0.04, { vol: 0.05, atraso: 0.08 });
    bip(320, 0.18, { tipo: 'triangle', vol: 0.08, atraso: 0.12, ate: 150 });
    chiado(0.05, { vol: 0.08, freq: 2400, filtro: 'highpass', atraso: 0.12 });
  },
  inimigo_ausente: () => { bip(400, 0.5, { tipo: 'sine', vol: 0.05, ate: 1700 }); bip(1700, 0.08, { vol: 0.045, atraso: 0.52 }); bip(1700, 0.08, { vol: 0.045, atraso: 0.64 }); },
  inimigo_perforina: () => { bip(2100, 0.13, { vol: 0.05, ate: 600 }); chiado(0.12, { vol: 0.1, freq: 3200, atraso: 0.03 }); },
  inimigo_granzima: () => { chiado(0.2, { vol: 0.15, freq: 1600, ate: 300 }); bip(320, 0.28, { tipo: 'sawtooth', vol: 0.08, atraso: 0.03, ate: 80 }); },
  inimigo_antigeno: () => { [0, 0.09, 0.18].forEach(a => bip(1320, 0.05, { vol: 0.045, atraso: a })); bip(1760, 0.18, { vol: 0.05, atraso: 0.27 }); },
  inimigo_disparo: () => { bip(1900, 0.22, { vol: 0.07, ate: 180 }); chiado(0.14, { vol: 0.12, freq: 900, filtro: 'lowpass', atraso: 0.06 }); },
  inimigo_clonal: () => { [392, 494, 587, 784, 988].forEach((f, i) => { bip(f, 0.07, { tipo: 'triangle', vol: 0.05, atraso: i * 0.07 }); bip(f * 1.5, 0.05, { tipo: 'p12', vol: 0.025, atraso: i * 0.07 + 0.035 }); }); },
  inimigo_acido: () => { chiado(0.55, { vol: 0.11, freq: 2600, ate: 5000, filtro: 'highpass' }); for (let i = 0; i < 5; i++) bip(140 + i * 25, 0.06, { tipo: 'triangle', vol: 0.06, atraso: 0.05 + i * 0.08, ate: 260 }); },
  inimigo_pressao: () => { bip(62, 0.55, { tipo: 'sawtooth', vol: 0.09, ate: 44 }); chiado(0.55, { vol: 0.09, freq: 220, filtro: 'lowpass' }); },
  inimigo_mitose: () => { bip(1000, 0.06, { vol: 0.06 }); bip(520, 0.22, { tipo: 'sawtooth', vol: 0.07, atraso: 0.05, ate: 100 }); chiado(0.1, { vol: 0.09, freq: 1300, atraso: 0.04 }); },
  inimigo_toxicidade: () => { for (let i = 0; i < 5; i++) bip(220 - i * 12, 0.09, { tipo: 'triangle', vol: 0.07, atraso: i * 0.07, ate: 120, vib: 0.05 }); chiado(0.4, { vol: 0.05, freq: 500, q: 4 }); },
  inimigo_dsb: () => { bip(2400, 0.36, { tipo: 'sawtooth', vol: 0.045, ate: 2700, vib: 0.05 }); chiado(0.15, { vol: 0.16, freq: 2200, filtro: 'highpass', atraso: 0.32 }); bip(180, 0.15, { vol: 0.06, atraso: 0.32, ate: 60 }); },
  inimigo_radicais: () => { [0, 0.05, 0.13, 0.17, 0.26, 0.31].forEach((a, i) => chiado(0.03, { vol: 0.12, freq: 3500 + i * 400, filtro: 'highpass', atraso: a })); },
  inimigo_antipd1: () => { [660, 880, 1320].forEach((f, i) => bip(f, 0.07, { tipo: 'p25', vol: 0.05, atraso: i * 0.07 })); bip(150, 0.15, { tipo: 'sine', vol: 0.12, atraso: 0.22, ate: 60 }); },
  inimigo_linfocitos: () => { bip(200, 0.35, { vol: 0.06, ate: 850 }); chiado(0.16, { vol: 0.14, freq: 1100, atraso: 0.35 }); bip(160, 0.2, { tipo: 'sawtooth', vol: 0.07, atraso: 0.35, ate: 60 }); },
  inimigo_inibidor: () => { bip(320, 0.05, { vol: 0.06 }); chiado(0.05, { vol: 0.13, freq: 2200, filtro: 'highpass', atraso: 0.04 }); bip(150, 0.22, { vol: 0.07, atraso: 0.07, ate: 85 }); },
  inimigo_corte: () => { chiado(0.22, { vol: 0.13, freq: 800, ate: 4200 }); bip(520, 0.16, { tipo: 'sawtooth', vol: 0.06, atraso: 0.09, ate: 150 }); },
  inimigo_sinergia: () => {
    chiado(0.2, { vol: 0.13, freq: 800, ate: 4200 });
    bip(1900, 0.2, { vol: 0.06, atraso: 0.16, ate: 180 });
    chiado(0.16, { vol: 0.15, freq: 900, filtro: 'lowpass', atraso: 0.22 });
  },

  // ---- Mortes ----
  morte_b1: () => { for (let i = 0; i < 6; i++) { bip(210 - i * 24, 0.13, { vol: 0.07, atraso: i * 0.13, ate: 60 }); chiado(0.1, { vol: 0.1, freq: 600, filtro: 'lowpass', atraso: i * 0.13 }); } },
  morte_b2: () => { for (let i = 0; i < 14; i++) bip(2200 - i * 120, 0.06, { tipo: 'sine', vol: 0.045, atraso: i * 0.06 }); },
  morte_b3: () => { bip(620, 1.1, { vol: 0.06, ate: 70, vib: 0.03 }); bip(90, 0.25, { tipo: 'sine', vol: 0.12, atraso: 1.05, ate: 40 }); },
  morte_b4: () => { chiado(1.4, { vol: 0.09, freq: 1600, ate: 180, filtro: 'lowpass' }); for (let i = 0; i < 7; i++) bip(500 + i * 110, 0.08, { tipo: 'sine', vol: 0.05, atraso: 0.2 + i * 0.15, ate: 900 + i * 120 }); },
  morte_t1: () => { for (let i = 0; i < 7; i++) bip(1300 - i * 90, 0.09, { tipo: 'sine', vol: 0.06, atraso: i * 0.16, ate: 600 - i * 40 }); },
  morte_t2: () => { bip(1500, 0.7, { tipo: 'sawtooth', vol: 0.05, ate: 45 }); chiado(0.5, { vol: 0.05, freq: 5000, filtro: 'highpass' }); bip(3200, 0.02, { vol: 0.06, atraso: 0.95 }); },
  morte_t3: () => { chiado(0.45, { vol: 0.17, freq: 3200, filtro: 'highpass' }); [2600, 3100, 2200, 3500, 2800].forEach((f, i) => bip(f, 0.12, { tipo: 'triangle', vol: 0.04, atraso: 0.05 + i * 0.07 })); },
  morte_t4: () => { bip(380, 1.0, { vol: 0.05, ate: 1800, vib: 0.08 }); bip(2600, 0.15, { tipo: 'triangle', vol: 0.07, atraso: 1.05 }); bip(3900, 0.25, { tipo: 'triangle', vol: 0.05, atraso: 1.12 }); },
  morte_apoptose: () => {
    bip(523.25, 0.7, { tipo: 'triangle', vol: 0.07, ate: 247 });
    [0.75, 0.9, 1.02, 1.15].forEach((a, i) => bip(600 + i * 90, 0.06, { tipo: 'sine', vol: 0.06, atraso: a, ate: 1250 }));
    [440, 349.23, 293.66].forEach((f, i) => bip(f, 0.4, { tipo: 'triangle', vol: 0.05, atraso: 1.3 + i * 0.18 }));
  },
  morte_necrose: () => { bip(100, 0.7, { tipo: 'sawtooth', vol: 0.06, ate: 230 }); chiado(0.4, { vol: 0.2, freq: 900, ate: 150, filtro: 'lowpass', atraso: 0.72 }); },
  morte_catastrofe: () => {
    [880, 622.25, 440].forEach((f, i) => bip(f, 0.28, { tipo: 'sawtooth', vol: 0.07, atraso: i * 0.14, ate: f * 0.45 }));
    chiado(0.55, { vol: 0.16, freq: 1400, ate: 140, atraso: 0.35 });
  }
};

export function tocar(efeito) {
  if (!ativo) return;
  const c = garantirContexto();
  if (!c) return;
  if (JINGLES[efeito]) {
    pararTema(true);
    tocarJingle(efeito);
    return;
  }
  const fn = EFEITOS[efeito];
  if (fn) {
    try { fn(); } catch (err) { console.warn('Falha no efeito sonoro', efeito, err); }
  }
}

export const TRILHAS_DISPONIVEIS = Object.keys(TRILHAS);
