// Sintetizador chiptune (onda quadrada, triangular e ruído) via Web Audio API.
// Começa desligado por padrão (Parte F6 / F9) e só inicializa após gesto do usuário.

let ctx = null;
let ativo = false;
let loopTimer = null;
let atoAtual = null;

function garantirContexto() {
  if (!ativo) return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function nota(freq, dur, tipo = 'square', vol = 0.05, atraso = 0, slidePara = null) {
  const c = garantirContexto();
  if (!c) return;
  const t0 = c.currentTime + atraso;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = tipo;
  osc.frequency.setValueAtTime(freq, t0);
  if (slidePara) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, slidePara), t0 + dur);
  }
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function ruido(dur = 0.12, vol = 0.06, atraso = 0, filtroFreq = 1100) {
  const c = garantirContexto();
  if (!c) return;
  const t0 = c.currentTime + atraso;
  const tam = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, tam, c.sampleRate);
  const data = buf.getChannelData(0);
  let lfsr = 0xACE1;
  for (let i = 0; i < tam; i++) {
    const bit = ((lfsr >> 0) ^ (lfsr >> 2) ^ (lfsr >> 3) ^ (lfsr >> 5)) & 1;
    lfsr = (lfsr >> 1) | (bit << 15);
    data[i] = (lfsr & 1) ? 0.8 : -0.8;
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  const filtro = c.createBiquadFilter();
  filtro.type = 'bandpass';
  filtro.frequency.setValueAtTime(filtroFreq, t0);
  const gain = c.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filtro);
  filtro.connect(gain);
  gain.connect(c.destination);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

export function somAtivo() {
  return ativo;
}

export function alternarSom(forcar) {
  ativo = typeof forcar === 'boolean' ? forcar : !ativo;
  if (ativo) {
    garantirContexto();
    tocar('selecao');
    if (atoAtual) iniciarTema(atoAtual);
  } else {
    pararTema();
  }
  return ativo;
}

export function tocar(efeito) {
  if (!ativo) return;
  switch (efeito) {
    case 'selecao':
      nota(587.33, 0.055, 'square', 0.04, 0);
      nota(880, 0.065, 'square', 0.035, 0.045);
      break;
    case 'voltar':
      nota(523.25, 0.055, 'square', 0.035, 0);
      nota(392.0, 0.07, 'square', 0.035, 0.045);
      break;
    case 'acerto':
      ruido(0.09, 0.065, 0, 950);
      nota(240, 0.11, 'square', 0.05, 0.01, 95);
      break;
    case 'critico':
      ruido(0.15, 0.08, 0, 1600);
      nota(784, 0.07, 'square', 0.055, 0);
      nota(1046.5, 0.09, 'square', 0.055, 0.06);
      nota(310, 0.16, 'sawtooth', 0.05, 0.11, 110);
      break;
    case 'cura':
      nota(392, 0.09, 'triangle', 0.06, 0);
      nota(523.25, 0.09, 'triangle', 0.06, 0.08);
      nota(659.25, 0.14, 'triangle', 0.06, 0.16);
      nota(783.99, 0.18, 'square', 0.035, 0.24);
      break;
    case 'buff':
      nota(330, 0.07, 'square', 0.04, 0);
      nota(440, 0.07, 'square', 0.04, 0.06);
      nota(554.37, 0.11, 'square', 0.04, 0.12);
      break;
    case 'debuff':
      nota(370, 0.08, 'square', 0.04, 0);
      nota(293.66, 0.09, 'square', 0.04, 0.07);
      nota(220, 0.13, 'square', 0.04, 0.15);
      break;
    case 'alarme':
      nota(740, 0.08, 'square', 0.045, 0);
      nota(554.37, 0.09, 'square', 0.045, 0.09);
      break;
    case 'evolucao':
      [261.63, 329.63, 392.0, 523.25, 659.25, 783.99].forEach((f, i) => {
        nota(f, 0.13, i % 2 ? 'square' : 'triangle', 0.045, i * 0.11);
      });
      break;
    case 'catastrofe':
      ruido(0.28, 0.08, 0, 620);
      nota(440, 0.25, 'sawtooth', 0.05, 0.02, 82);
      nota(311.13, 0.3, 'square', 0.045, 0.18, 65);
      break;
    case 'transicao':
      nota(293.66, 0.06, 'triangle', 0.04, 0);
      nota(440, 0.08, 'triangle', 0.04, 0.05);
      nota(587.33, 0.12, 'triangle', 0.04, 0.11);
      break;
  }
}

const TEMAS = {
  mapa: {
    passoMs: 360,
    notas: [293.66, 349.23, 440, 392, 349.23, 329.63, 293.66, 261.63]
  },
  barreiras: {
    passoMs: 260,
    notas: [220, 261.63, 293.66, 329.63, 293.66, 261.63, 246.94, 196]
  },
  terapias: {
    passoMs: 240,
    notas: [261.63, 329.63, 392, 440, 392, 329.63, 293.66, 392]
  },
  clinico: {
    passoMs: 420,
    notas: [261.63, 329.63, 392, 523.25, 493.88, 392, 329.63, 293.66]
  }
};

export function pararTema() {
  if (loopTimer) {
    clearInterval(loopTimer);
    loopTimer = null;
  }
}

export function iniciarTema(ato) {
  atoAtual = ato;
  pararTema();
  if (!ativo || !ato || !TEMAS[ato]) return;
  const tema = TEMAS[ato];
  let idx = 0;
  loopTimer = setInterval(() => {
    if (!ativo || document.hidden) return;
    const f = tema.notas[idx % tema.notas.length];
    idx++;
    nota(f, (tema.passoMs / 1000) * 0.72, 'triangle', 0.018, 0);
  }, tema.passoMs);
}
