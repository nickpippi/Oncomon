// Renderizador pixel-art em <canvas> (buffer 720x480 = 3x escala inteira de 240x160).
// Textos e barras de HUD ficam em HTML nativo sobreposto (#palco-hud) para nitidez perfeita.

import { D } from './motor.js';

const W = 240;
const H = 160;
const ESCALA = 3;

const LISTA_IMAGENS = {
  logo_oncomon: './arte/logo_oncomon.png',

  // Personagens: 8 quadros 64x64 (512x64) -> [0..3: idle vivo, 4..7: animação de ataque]
  clone_displasica_frente: './arte/sp_clone_displasica_frente.png',
  clone_displasica_costas: './arte/sp_clone_displasica_costas.png',
  clone_insitu_frente: './arte/sp_clone_insitu_frente.png',
  clone_insitu_costas: './arte/sp_clone_insitu_costas.png',
  clone_metastatico_frente: './arte/sp_clone_metastatico_frente.png',
  clone_metastatico_costas: './arte/sp_clone_metastatico_costas.png',
  chefe_b1: './arte/sp_chefe_b1.png',
  chefe_b2: './arte/sp_chefe_b2.png',
  chefe_b3: './arte/sp_chefe_b3.png',
  chefe_b4: './arte/sp_chefe_b4.png',
  chefe_b5: './arte/sp_chefe_b5.png',
  chefe_b6: './arte/sp_chefe_b6.png',
  ...Object.fromEntries(['colon', 'mama', 'pulmao', 'pele', 'glia'].flatMap(t => ['frente', 'costas'].map(l => [`clone_${t}_${l}`, `./arte/sp_clone_${t}_${l}.png`]))),
  ...Object.fromEntries(['senescencia', 'competicao', 'divisao', 'fome', 'fibroblasto', 'sinapse', 'oxigenio'].map(k => [`enc_${k}`, `./arte/sp_enc_${k}.png`])),
  macrofago_m1: './arte/sp_macrofago_m1.png',
  macrofago_tam: './arte/sp_macrofago_tam.png',
  parp: './arte/sp_parp.png',

  // Folhas de 6 quadros 64x64 (384x64)
  ...Object.fromEntries(['b1', 'b2', 'b3', 'b4', 'b5', 'b6'].map(b => [`morte_${b}`, `./arte/sp_morte_${b}.png`])),
  apoptose_clone: './arte/sp_apoptose_clone.png',
  evolucao_insitu: './arte/sp_evolucao_insitu.png',
  evolucao_metastatico: './arte/sp_evolucao_metastatico.png',

  // Tratamentos: aliados na cena do cuidado
  ...Object.fromEntries(['mama', 'pulmao', 'pele', 'glia'].flatMap(t => [1, 2, 3, 4, 5, 6].flatMap(k =>
    ['chefe', 'morte', 'bg'].map(p => [`${p}_${t}_b${k}`, `./arte/${p === 'bg' ? '' : 'sp_'}${p}_${t}_b${k}.png`])))),
  chefe_t1: './arte/sp_chefe_t1.png',
  chefe_t2: './arte/sp_chefe_t2.png',
  chefe_t3: './arte/sp_chefe_t3.png',
  chefe_t4: './arte/sp_chefe_t4.png',
  ...Object.fromEntries(['cirurgia', 'antivegf', 'ferroptose', 'pausa'].map(k => [`trat_${k}`, `./arte/sp_trat_${k}.png`])),

  // Cenários animados (3 quadros 240x112 = 720x112)
  bg_b1: './arte/bg_b1.png',
  bg_b2: './arte/bg_b2.png',
  bg_b3: './arte/bg_b3.png',
  bg_b4: './arte/bg_b4.png',
  bg_b4_vasos: './arte/bg_b4_vasos.png',
  bg_b5: './arte/bg_b5.png',
  bg_b6: './arte/bg_b6.png',
  bg_vaso: './arte/bg_vaso.png',
  bg_fibras: './arte/bg_fibras.png',
  ...Object.fromEntries([1, 2, 3, 4].map(i => [`inter_${i}`, `./arte/inter_${i}.png`])),
  bg_clinico: './arte/bg_clinico.png',

  // Efeitos de golpe (6 quadros 64x64 = 384x64)
  fx_sinal: './arte/fx_sinal.png',
  fx_freio: './arte/fx_freio.png',
  fx_apoptose: './arte/fx_apoptose.png',
  fx_telomerase: './arte/fx_telomerase.png',
  fx_vasos: './arte/fx_vasos.png',
  fx_pdl1: './arte/fx_pdl1.png',
  fx_warburg: './arte/fx_warburg.png',
  fx_plasticidade: './arte/fx_plasticidade.png',
  fx_invasao: './arte/fx_invasao.png',
  fx_necrose: './arte/fx_necrose.png',
  fx_inimigo_fisico: './arte/fx_inimigo_fisico.png',
  fx_inimigo_nk: './arte/fx_inimigo_nk.png',
  fx_inimigo_t: './arte/fx_inimigo_t.png',
  fx_inimigo_ambiente: './arte/fx_inimigo_ambiente.png',
  fx_critico: './arte/fx_critico.png',

  // Mapa elaborado (16 azulejos 16x16 e 16 sprites 24x24)
  mapa_sprites: './arte/mapa_sprites.png',
  mapa_vizinhas: './arte/mapa_vizinhas.png',
  ...Object.fromEntries(['colon', 'mama', 'pulmao', 'pele', 'glia'].map(t => [`mapa_tiles_${t}`, `./arte/mapa_tiles_${t}.png`])),
  ...Object.fromEntries(['mama', 'pulmao', 'pele', 'glia'].flatMap(t => [
    [`mapa_clone_${t}`, `./arte/mapa_clone_${t}.png`],
    ...['insitu', 'metastatico'].flatMap(e => [[`evolucao_${t}_${e}`, `./arte/sp_evolucao_${t}_${e}.png`], ...['frente', 'costas'].map(l => [`clone_${t}_${e}_${l}`, `./arte/sp_clone_${t}_${e}_${l}.png`])])
  ]))
};

// Nós do mapa 15 x 22 azulejos conectados por estrada de paralelepípedo celular
export const NOS_MAPA = [
  { ci: 0, id: 'b1', x: 7, y: 19, nome: 'Barreira Epitelial' },
  { ci: 1, id: 'b2', x: 4, y: 16, nome: 'Célula NK' },
  { ci: 2, id: 'b3', x: 10, y: 13, nome: 'Linfócito T' },
  { ci: 3, id: 'b4', x: 5, y: 10, nome: 'Zona de Hipóxia' },
  { ci: 4, id: 'b5', x: 10, y: 9, nome: 'Membrana Basal' },
  { ci: 5, id: 'b6', x: 5, y: 5, nome: 'Órgão Distante' }
];
const CLINICA_MAPA = { x: 7, y: 1 }; // fim da estrada: a equipe

// Lâminas escondidas fora da estrada
export const LAMINAS_MAPA = [
  { id: 'normal', x: 1, y: 21 },
  { id: 'displasia', x: 13, y: 16 },
  { id: 'insitu', x: 1, y: 13 },
  { id: 'vasos', x: 13, y: 11 },
  { id: 'persister', x: 1, y: 9 },
  { id: 'invasao', x: 13, y: 9 },
  { id: 'ctdna', x: 12, y: 5 },
  { id: 'cart', x: 2, y: 4 }
];

// 3 casinhas celulares normais conversáveis ao longo do caminho
export const NPCS_MAPA = [
  { idx: 0, id: 'npc1', x: 10, y: 18 },
  { idx: 1, id: 'npc2', x: 7, y: 15 },
  { idx: 2, id: 'npc3', x: 8, y: 11 }
];

// Constrói mapa rico 15 x 22 azulejos com biomas, estrada pavimentada, rio capilar e ponte!
const MAPA_H = 22;
// Enfeites de cada tecido (fora da estrada, das lâminas e das vizinhas): [x, y] por trecho
const ENFEITES = {
  colon: { inicio: [[2, 20], [12, 20]], estroma: [], linfa: [[2, 13], [12, 13]], hipoxia: [[2, 10], [12, 10]], orgao: [[1, 3], [13, 3], [1, 5], [13, 5], [1, 6], [13, 6]] },
  mama: { inicio: [[3, 19], [11, 20], [5, 21], [12, 18]], estroma: [], linfa: [[3, 12], [12, 14]], hipoxia: [[3, 11], [12, 10], [2, 10]], orgao: [[2, 6], [8, 3], [12, 3], [10, 6]] },
  pulmao: { inicio: [[2, 18], [4, 20], [11, 21], [12, 19], [2, 20]], estroma: [], linfa: [[2, 12], [5, 14], [12, 12]], hipoxia: [[1, 11], [13, 10]], orgao: [[3, 3], [11, 4], [9, 6], [13, 6]] },
  pele: { inicio: [[3, 18], [4, 21], [10, 20], [12, 21]], estroma: [], linfa: [[4, 12], [1, 14], [12, 13]], hipoxia: [[3, 9], [12, 11]], orgao: [[2, 3], [12, 3], [9, 5]] },
  glia: { inicio: [[2, 19], [4, 18], [11, 19], [12, 21], [5, 20]], estroma: [], linfa: [[2, 14], [2, 12], [13, 14], [12, 12]], hipoxia: [[2, 11], [2, 9], [11, 10]], orgao: [[3, 5], [9, 3], [11, 6]] }
};
const criarGrade = tecido => {
  const E = ENFEITES[tecido];
  const tem = (lista, x, y) => lista.some(([a, b]) => a === x && b === y);
  // Índices de mapa_tiles_<tecido>.png:
  // 0=jardim epitelial, 1=estrada pavimentada, 2=poço/cripta, 3=cerca colágeno,
  // 4/5=rio capilar, 6=ponte, 7=estroma âmbar, 8=mosaico linfonodo, 9=pilar cristal,
  // 10=rocha hipóxica, 11=poça ácida, 12=piso clínica, 13=planta clínica, 14/15=portais, 16=órgão distante, 17=enfeite do órgão
  const g = [];
  for (let y = 0; y < MAPA_H; y++) {
    const row = [];
    for (let x = 0; x < 15; x++) {
      if (y <= 2) {
        row.push((x === 2 || x === 12) && y === 1 ? 13 : 12);
      } else if (y <= 6) {
        row.push(tem(E.orgao, x, y) ? 17 : 16);
      } else if (y === 8) {
        row.push(4); // rio capilar atravessando o mapa!
      } else if (y <= 11) {
        row.push(tem(E.hipoxia, x, y) ? 11 : 10);
      } else if (y <= 14) {
        row.push(tem(E.linfa, x, y) ? 9 : 8);
      } else if (y <= 17) {
        row.push((x === 0 || x === 14) ? 3 : 7);
      } else {
        if (x === 0 || x === 14) row.push(3);
        else if (tem(E.inicio, x, y)) row.push(2);
        else row.push(0);
      }
    }
    g.push(row);
  }

  // Traça estrada de pedra celular (tile 1) e ponte sobre o rio (tile 6) entre os nós!
  const estrada = [...NOS_MAPA, CLINICA_MAPA];
  for (let i = 0; i < estrada.length - 1; i++) {
    let cx = estrada[i].x;
    let cy = estrada[i].y;
    const tx = estrada[i + 1].x;
    const ty = estrada[i + 1].y;
    while (cy !== ty) {
      g[cy][cx] = cy === 8 ? 6 : 1;
      cy += Math.sign(ty - cy);
    }
    while (cx !== tx) {
      g[cy][cx] = cy === 8 ? 6 : 1;
      cx += Math.sign(tx - cx);
    }
    g[ty][tx] = ty === 8 ? 6 : 1;
  }
  return g;
};
export const GRADES_MAPA = Object.fromEntries(Object.keys(ENFEITES).map(t => [t, criarGrade(t)]));

// Andar no mapa: busca em largura sobre azulejos livres
const BLOQUEADOS = new Set([2, 3, 4, 5, 9, 11, 13, 17]);
const livreNoMapa = (x, y, yMin, grade) => x >= 0 && x < 15 && y >= yMin && y < MAPA_H
  && !BLOQUEADOS.has(grade[y][x]) && !NPCS_MAPA.some(n => n.x === x && n.y === y);

export function caminhoNoMapa(de, para, yMin = 0, tecido = 'colon') {
  const grade = GRADES_MAPA[tecido] || GRADES_MAPA.colon;
  if (!livreNoMapa(para.x, para.y, yMin, grade)) return null;
  const chave = (x, y) => y * 15 + x;
  const veio = new Map([[chave(de.x, de.y), null]]);
  const fila = [de];
  while (fila.length) {
    const a = fila.shift();
    if (a.x === para.x && a.y === para.y) {
      const cam = [];
      for (let p = a; p; p = veio.get(chave(p.x, p.y))) cam.unshift(p);
      return cam.slice(1);
    }
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const b = { x: a.x + dx, y: a.y + dy };
      if (veio.has(chave(b.x, b.y)) || !livreNoMapa(b.x, b.y, yMin, grade)) continue;
      veio.set(chave(b.x, b.y), a);
      fila.push(b);
    }
  }
  return null;
}

const SPRITE_ALIADO = { quimio: 'chefe_t1', radio: 'chefe_t2', imuno: 'chefe_t3', alvo: 'chefe_t4', parp: 'parp', cirurgia: 'trat_cirurgia', antivegf: 'trat_antivegf', ferroptose: 'trat_ferroptose', pausa: 'trat_pausa' };
const DUR_TRATAMENTO = 1500;

// Cada tratamento age de um jeito sobre a placa de células (centro em 68, 57). p vai de 0 a 1.
const px = (c, x, y, w, h, cor) => { c.fillStyle = cor; c.fillRect(Math.round(x), Math.round(y), w, h); };
function reta(c, x0, y0, x1, y1, cor, g = 2) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  for (let i = 0; i <= n; i++) px(c, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, g, g, cor);
}
function aro(c, x, y, r, cor, g = 2, ate = 1) {
  const n = Math.max(8, Math.ceil(r * 6));
  for (let i = 0; i < n * ate; i++) {
    const a = i / n * Math.PI * 2 - Math.PI / 2;
    px(c, x + Math.cos(a) * r, y + Math.sin(a) * r, g, g, cor);
  }
}
// Posição da célula i na placa (dormentes começam em 31, como em desenharPontos)
const ponto = (i, k = 1, desvio = 0) => {
  const a = (i + desvio) * 2.39996;
  const r = 4 + Math.sqrt(i * k + 1) * 3.9;
  return [68 + Math.cos(a) * Math.min(52, r * 1.1), 57 + Math.sin(a) * Math.min(40, r * 0.85)];
};
const ANIM_TRATAMENTO = {
  // Remédio pinga por toda a placa e estoura nas células
  quimio(c, p) {
    for (let i = 0; i < 18; i++) {
      const [x, y] = ponto(i, 4);
      const q = p * 1.7 - (i % 6) * 0.1;
      if (q < 0) continue;
      if (q < 0.7) { const gy = 10 + (y - 10) * q / 0.7; px(c, x, gy, 3, 5, '#7FE0CC'); px(c, x + 1, gy - 2, 1, 2, '#EAFBF5'); }
      else if (q < 1) aro(c, x, y, 2 + (q - 0.7) * 18, '#7FE0CC', 2);
    }
  },
  // Três feixes cruzam só no tumor e quebram o DNA
  radio(c, p) {
    const f = Math.min(1, p / 0.35);
    for (const [x, y] of [[10, 12], [126, 12], [68, 104]]) reta(c, x, y, x + (68 - x) * f, y + (57 - y) * f, '#F6D84A', 2);
    if (p > 0.35) {
      aro(c, 68, 57, 6 + (p - 0.35) * 36, p % 0.1 < 0.05 ? '#FFF4C2' : '#F6D84A', 2);
      const d = Math.max(0, p - 0.5) * 20;
      dna(c, 48 - d, 57, 18); dna(c, 70 + d, 57, 18);
    }
  },
  // O anticorpo tira o cadeado e os linfócitos T avançam
  imuno(c, p) {
    const f = Math.max(0, Math.min(1, (p - 0.35) / 0.4));
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + 0.4;
      const r = 1 - f * 0.55;
      const x = 68 + Math.cos(a) * 50 * r;
      const y = 57 + Math.sin(a) * 38 * r;
      aro(c, x - 1, y - 1, 5, '#1B1430', 2); px(c, x - 4, y - 4, 9, 9, '#3F74C9'); px(c, x - 3, y - 3, 3, 3, '#8EC5F2');
      if (p < 0.35) { px(c, x - 2, y, 5, 4, '#F6D84A'); aro(c, x, y - 1 - (p > 0.2 ? 3 : 0), 2, '#F6D84A', 1); }
      else if (p > 0.7) reta(c, x, y, x - Math.cos(a) * 14 * (p - 0.7) * 3, y - Math.sin(a) * 14 * (p - 0.7) * 3, '#FFFFFF', 1);
    }
  },
  // A mira acha uma peça só, e um pino tampa o encaixe
  alvo(c, p) {
    const r = 34 - Math.min(1, p / 0.4) * 20;
    aro(c, 68, 57, r, '#8EF0DC', 2);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) reta(c, 68 + dx * (r - 4), 57 + dy * (r - 4), 68 + dx * (r + 6), 57 + dy * (r + 6), '#8EF0DC', 2);
    px(c, 61, 55, 4, 12, '#A8327A'); px(c, 72, 55, 4, 12, '#A8327A'); px(c, 61, 64, 15, 4, '#A8327A');
    const y = 34 + Math.min(1, Math.max(0, (p - 0.4) / 0.25)) * 20;
    px(c, 65, y, 7, 10, '#2BA58F'); px(c, 64, y - 2, 9, 3, '#F6D84A');
    if (p > 0.65 && p < 0.85) aro(c, 68, 58, 10 + (p - 0.65) * 40, '#FFFFFF', 1);
  },
  // Vasos tortos somem, sobra um vaso arrumado por onde o remédio passa
  antivegf(c, p) {
    const some = Math.max(0, 1 - p / 0.5);
    for (let k = 0; k < 7; k++) {
      const x = 18 + k * 16;
      const n = Math.round(22 * some);
      for (let i = 0; i < n; i++) px(c, x + Math.sin(i * 0.8 + k) * 5, 57 + (k % 2 ? 1 : -1) * i * 1.6, 3, 2, '#C2384A');
    }
    px(c, 9, 52, 118, 10, '#C2384A'); px(c, 9, 54, 118, 6, '#7A1E33');
    for (let i = 0; i < 5; i++) if (p > 0.45) px(c, 10 + ((p - 0.45) * 150 + i * 24) % 112, 55, 4, 4, '#7FE0CC');
  },
  // A PARP fica presa na fita e o DNA sem conserto parte ao meio
  parp(c, p) {
    const d = Math.max(0, p - 0.6) * 34;
    dna(c, 30 - d, 57, 38); dna(c, 68 + d, 57, 38);
    const y = 30 + Math.min(1, p / 0.35) * 19;
    if (p < 0.85) { px(c, 60, y, 16, 5, '#2BA58F'); px(c, 60, y, 4, 15, '#2BA58F'); px(c, 72, y, 4, 15, '#2BA58F'); px(c, 65, y + 5, 6, 8, '#F6D84A'); }
    if (p > 0.6) for (let i = 0; i < 6; i++) px(c, 68 + Math.cos(i) * d * 1.6, 57 + Math.sin(i * 1.9) * d * 1.4, 2, 2, '#FFF4C2');
  },
  // Ferro entra e a membrana das dormentes oxida e rompe
  ferroptose(c, p) {
    for (let i = 0; i < 7; i++) {
      const [x, y] = ponto(i, 1, 31);
      const f = Math.min(1, p / 0.4);
      const a = i * 1.3;
      px(c, x + Math.cos(a) * 34 * (1 - f), y + Math.sin(a) * 34 * (1 - f), 4, 4, '#D9772B');
      const q = Math.max(0, (p - 0.35) / 0.65);
      if (q > 0) for (let k = 0; k < 14; k++) {
        const b = k / 14 * Math.PI * 2;
        if (q > 0.45 && k % 3 === 0) continue;
        const r = 6 + (q > 0.45 ? (q - 0.45) * 14 : 0);
        px(c, x + Math.cos(b) * r, y + Math.sin(b) * r, 2, 2, q > 0.25 ? '#E8483F' : '#8EC5F2');
      }
    }
  },
  // O bisturi contorna o tumor e a parte cortada sai
  cirurgia(c, p) {
    const f = Math.min(1, p / 0.6);
    aro(c, 68, 57, 32, '#FFFFFF', 2, f);
    if (p < 0.6) {
      const a = f * Math.PI * 2 - Math.PI / 2;
      const x = 68 + Math.cos(a) * 32;
      const y = 57 + Math.sin(a) * 32;
      reta(c, x, y, x + 7, y - 9, '#DDE7EE', 2); reta(c, x + 7, y - 9, x + 13, y - 17, '#F6D84A', 3);
    } else aro(c, 68, 57 - (p - 0.6) * 60, 32 * (1.5 - p) / 0.9, '#7FE0CC', 2);
  },
  // Respiro: ondas calmas, e parte das dormentes acorda
  pausa(c, p) {
    for (let k = 0; k < 3; k++) { const q = p * 1.5 - k * 0.25; if (q > 0 && q < 1) aro(c, 68, 57, 6 + q * 36, '#8E7FC4', 2); }
    for (let i = 0; i < 4; i++) {
      const [x, y] = ponto(i * 3 + 1, 1, 31);
      const q = p * 1.6 - i * 0.2;
      if (q < 0 || q > 1) continue;
      px(c, x, y - 8 - q * 8, 7, 2, '#F7F0DC'); px(c, x + 3, y - 6 - q * 8, 2, 2, '#F7F0DC'); px(c, x, y - 4 - q * 8, 7, 2, '#F7F0DC');
      px(c, x, y, 5, 5, q > 0.5 ? '#E0559A' : '#8EC5F2');
    }
  }
};
function dna(c, x, y, larg) {
  for (let i = 0; i < larg; i++) {
    const s = Math.sin(i * 0.55) * 6;
    if (i % 3 === 0) px(c, x + i, y - Math.abs(s), 1, Math.round(Math.abs(s) * 2) + 1, '#B9A7E0');
    px(c, x + i, y + s, 2, 2, '#F7A6C8'); px(c, x + i, y - s, 2, 2, '#8EC5F2');
  }
}

const ESTAGIOS_ID = ['displasica', 'insitu', 'metastatico'];

export function reduzMovimento() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export class RenderizadorCena {
  constructor(canvas) {
    this.canvas = canvas;
    this.canvas.width = W * ESCALA;
    this.canvas.height = H * ESCALA;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.ctx.imageSmoothingEnabled = false;

    this.imgs = {};
    this.modoCena = 'titulo';
    this.dadosCena = {};

    this.quadroAtaquePlayer = null;  // null = ciclo idle (0..3); 4..7 = ataque
    this.quadroAtaqueInimigo = null;
    this.offsetPlayer = { x: 0, y: 0, piscar: 0 };
    this.offsetInimigo = { x: 0, y: 0, piscar: 0 };
    this.efeitosAtivos = [];
    this.iris = 0;
    this.camMapaY = 180;
    this.posCloneMapa = { x: 7, y: 19 };
    this.caminho = [];
    this.onChegar = null;
    this.quadroAnterior = 0;
    this.caminhandoMapa = false;
    this.rafId = null;

    // Animações de morte: this.morte = animação em andamento; *Morto = estado final que persiste
    this.morte = null;
    this.inimigoMorto = false;
    this.jogadorMorto = null;
    this.off = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (this.off) {
      this.off.width = 64;
      this.off.height = 64;
      this.offCtx = this.off.getContext('2d');
      this.offCtx.imageSmoothingEnabled = false;
    }
  }

  async carregarAssets() {
    const promessas = Object.entries(LISTA_IMAGENS).map(([chave, src]) => new Promise(resolve => {
      const img = new Image();
      img.onload = () => { this.imgs[chave] = img; resolve(); };
      img.onerror = () => { resolve(); };
      img.src = src;
    }));
    await Promise.all(promessas);
  }

  iniciarLoop() {
    if (this.rafId) return;
    const loop = agora => {
      this.desenhar(agora);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  definirCena(modo, dados = {}) {
    const mudouModo = this.modoCena !== modo;
    const mudouLuta = modo === 'luta' && dados.luta && this.dadosCena?.luta !== dados.luta;
    const mudouCi = modo === 'mapa' && this.dadosCena?.ciAtual !== dados.ciAtual;
    this.modoCena = modo;
    this.dadosCena = dados;

    if (modo === 'luta' && dados.luta && (mudouModo || mudouLuta)) {
      this.offsetPlayer = { x: 0, y: 0, piscar: 0 };
      this.offsetInimigo = { x: 0, y: 0, piscar: 0 };
      this.morte = null;
      this.inimigoMorto = false;
      this.jogadorMorto = null;
      if (!reduzMovimento() && !dados.velocidade2x) {
        this.animarIris(520);
      }
    } else if (modo === 'derrota') {
      if (!this.jogadorMorto) this.jogadorMorto = 'apoptose';
    } else if (modo === 'mapa') {
      const ci = dados.ciAtual ?? 0;
      const noAlvo = NOS_MAPA.find(n => n.ci === ci) || NOS_MAPA[0];
      const noAnt = NOS_MAPA.find(n => n.ci === Math.max(0, ci - 1)) || noAlvo;
      if (mudouModo || mudouCi) {
        this.posCloneMapa = { x: noAnt.x, y: noAnt.y };
        this.camMapaY = Math.max(0, Math.min(MAPA_H * 16 - H, noAnt.y * 16 - H * 0.54));
        this.caminho = [];
        this.andarPara(noAlvo.x, noAlvo.y);
      }
    } else if (modo === 'evolucao' && mudouModo) {
      this.evolucaoInicio = performance.now();
    }
  }

  chaveClone(est, lado, tecido) {
    const id = ESTAGIOS_ID[est] || 'displasica';
    const doTecido = est === 0 ? `clone_${tecido}_${lado}` : `clone_${tecido}_${id}_${lado}`;
    return tecido && this.imgs[doTecido] ? doTecido : `clone_${id}_${lado}`;
  }

  // Só dá para explorar até um azulejo depois da próxima defesa
  andarPara(x, y) {
    if (this.modoCena !== 'mapa') return;
    const no = NOS_MAPA.find(n => n.ci === this.dadosCena.ciAtual) || NOS_MAPA[0];
    const de = this.caminho.length ? this.caminho[0] : { x: Math.round(this.posCloneMapa.x), y: Math.round(this.posCloneMapa.y) };
    const cam = caminhoNoMapa(de, { x, y }, Math.max(0, no.y - 1), this.dadosCena.tecido || 'colon');
    if (!cam) return;
    this.caminho = this.caminho.length ? [de, ...cam] : cam;
  }

  andarPasso(dx, dy) {
    const b = this.caminho.length ? this.caminho[0] : { x: Math.round(this.posCloneMapa.x), y: Math.round(this.posCloneMapa.y) };
    this.andarPara(b.x + dx, b.y + dy);
  }

  animarIris(durMs = 520) {
    const ini = performance.now();
    const tick = agora => {
      const p = Math.min(1, (agora - ini) / durMs);
      this.iris = 1 - p;
      if (p < 1) requestAnimationFrame(tick);
      else this.iris = 0;
    };
    this.iris = 1;
    requestAnimationFrame(tick);
  }

  dispararEfeito(chaveFx, alvo = 'inimigo', durMs = 460) {
    const x = alvo === 'inimigo' ? 146 : 26;
    const y = alvo === 'inimigo' ? 20 : 48;
    this.efeitosAtivos.push({
      chave: `fx_${chaveFx}`,
      x,
      y,
      inicio: performance.now(),
      dur: reduzMovimento() ? 160 : durMs
    });
  }

  async animarAtaquePersonagem(quem, esperar) {
    const prop = quem === 'jogador' ? 'quadroAtaquePlayer' : 'quadroAtaqueInimigo';
    if (reduzMovimento()) {
      this[prop] = 6;
      await esperar(120);
      this[prop] = null;
      return;
    }
    for (const q of [4, 5, 6, 7]) {
      this[prop] = q;
      await esperar(q === 6 ? 130 : 75);
    }
    this[prop] = null;
  }

  animarMorte(alvo, estilo, durMs = 1250) {
    const dur = reduzMovimento() ? 360 : durMs;
    return new Promise(resolve => {
      const ini = performance.now();
      this.morte = { alvo, estilo, inicio: ini, dur, p: 0 };
      const tick = agora => {
        if (!this.morte) {
          resolve();
          return;
        }
        const p = Math.min(1, (agora - ini) / dur);
        this.morte.p = p;
        if (p < 1) {
          requestAnimationFrame(tick);
        } else {
          if (alvo === 'inimigo') this.inimigoMorto = true;
          else this.jogadorMorto = estilo;
          this.morte = null;
          resolve();
        }
      };
      requestAnimationFrame(tick);
    });
  }

  // paginas: [{ texto, eventos }] de narracao.js. O texto entra, a animação toca e a setinha espera o jogador.
  async reproduzirEventosTurno(paginas, luta, opcoes = {}) {
    const rapido = opcoes.velocidade2x || reduzMovimento();
    const esperar = ms => new Promise(r => setTimeout(r, Math.max(20, ms * (rapido ? 0.25 : 1))));
    for (const pagina of paginas) {
      if (pagina.texto) opcoes.onTexto?.(pagina.texto);
      for (const ev of pagina.eventos) await this.animarEvento(ev, luta, opcoes, esperar, rapido);
      if (pagina.texto) await opcoes.aguardarClique?.();
    }
    opcoes.onHud?.();
  }

  async animarEvento(ev, luta, opcoes, esperar, rapido) {
    const som = s => opcoes.onSom?.(s);
    const hud = p => opcoes.onProgressoHud?.(p);
    if (ev.tipo === 'turno_inicio') {
      hud({ t: ev.turno });
    } else if (ev.tipo === 'golpe_jogador') {
      hud({ inst: ev.inst });
      const alvoFx = ['sinal', 'apoptose', 'telomerase', 'vasos', 'pdl1', 'plasticidade'].includes(ev.golpe) ? 'jogador' : 'inimigo';
      const atk = this.animarAtaquePersonagem('jogador', esperar);
      await esperar(140);
      som(`golpe_${ev.golpe}`);
      this.dispararEfeito(ev.golpe, alvoFx, 440);
      await atk;
    } else if (ev.tipo === 'golpe_inimigo') {
      const fx = { fisico: 'inimigo_fisico', nk: 'inimigo_nk', t: 'inimigo_t', ambiente: 'inimigo_ambiente' };
      const atk = this.animarAtaquePersonagem('inimigo', esperar);
      await esperar(140);
      som(`inimigo_${luta.C.golpes[ev.golpe]?.som || ev.golpe}`);
      this.dispararEfeito(fx[ev.classe] || 'inimigo_fisico', 'jogador', 440);
      await atk;
    } else if (ev.tipo === 'cura') {
      som('cura');
      hud({ hpP: ev.hpRestante });
    } else if (ev.tipo === 'item_usado') {
      this.dispararEfeito('telomerase', 'jogador', 380);
      som('item');
      hud({ hpP: ev.hp, inst: ev.inst });
    } else if (ev.tipo === 'erro') {
      som('erro');
    } else if (ev.tipo === 'dano') {
      if (ev.critico) this.dispararEfeito('critico', ev.alvo, 420);
      som(ev.critico ? 'critico' : 'acerto');
      const noInimigo = ev.alvo === 'inimigo';
      const off = noInimigo ? this.offsetInimigo : this.offsetPlayer;
      off.x = noInimigo ? 3 : -3;
      off.piscar = rapido ? 120 : 400;
      hud(noInimigo ? { hpE: ev.hpRestante } : { hpP: ev.hpRestante });
      await esperar(360);
      off.x = 0;
    } else if (ev.tipo === 'sobreviveu_apoptose') {
      som('buff');
      hud({ hpP: ev.hp });
    } else if (ev.tipo === 'efeito_jogador') {
      if (ev.hpRestante !== undefined) hud({ hpP: ev.hpRestante });
      if (ev.efeito === 'telomerase' || ev.efeito === 'vasos') som('cura');
      else som(ev.efeito === 'recuo' || ev.jaUsado ? 'debuff' : 'buff');
    } else if (ev.tipo === 'efeito_inimigo') {
      if (ev.hpRestante !== undefined) hud({ hpE: ev.hpRestante });
      if (ev.inst !== undefined) hud({ inst: ev.inst });
      if (ev.efeito === 'cura') som('cura');
      else if (['foco', 'marca', 'potencializado'].includes(ev.efeito)) som('alarme');
      else if (ev.efeito === 'bloqueado_imunidade') som('buff');
      else if (ev.efeito !== 'cura_esgotada') som('debuff');
    } else if (ev.tipo === 'fim_turno_acidose') {
      som('acerto');
      hud({ hpE: ev.hpInimigo });
    } else if (ev.tipo === 'fim_turno_nk_mhc') {
      som('inimigo_perforina');
      this.dispararEfeito('inimigo_nk', 'jogador', 440);
      await esperar(440);
    } else if (ev.tipo.startsWith('fim_turno_')) {
      som(ev.tipo === 'fim_turno_cura_senescentes' ? 'cura' : 'debuff');
      hud({ hpP: ev.hpRestante });
    } else if (ev.tipo === 'catastrofe') {
      som('catastrofe');
      this.dispararEfeito('critico', 'jogador', 720);
      hud({ inst: ev.inst });
    } else if (ev.tipo === 'fim_luta') {
      opcoes.onHud?.();
      const estilo = ev.v ? luta.C.id : ev.subcausa === 'necrose' ? 'necrose' : ev.causa === 'catastrofe' ? 'catastrofe' : 'apoptose';
      som(`morte_${estilo}`);
      await this.animarMorte(ev.v ? 'inimigo' : 'jogador', estilo, rapido ? 550 : ev.v ? 1250 : 1400);
      som(ev.v ? 'vitoria' : 'derrota');
    }
  }

  desenharSpriteFolha(chave, quadro, dx, dy, dw = 64, dh = 64, fw = 64, fh = 64) {
    const img = this.imgs[chave];
    if (!img) return;
    const totalQuadros = Math.max(1, Math.floor(img.width / fw));
    const q = ((quadro % totalQuadros) + totalQuadros) % totalQuadros;
    this.ctx.drawImage(img, q * fw, 0, fw, fh, Math.round(dx), Math.round(dy), dw, dh);
  }

  desenharBordaFosfolipidio() {
    const c = this.ctx;
    c.strokeStyle = '#33264F';
    c.lineWidth = 2;
    c.strokeRect(1, 1, W - 2, H - 2);
    c.fillStyle = '#E0559A';
    for (const [px, py] of [[4, 4], [8, 4], [W - 6, 4], [W - 10, 4], [4, H - 6], [W - 6, H - 6]]) {
      c.fillRect(px, py, 2, 2);
    }
  }

  desenhar(agora) {
    const c = this.ctx;
    c.save();
    c.scale(ESCALA, ESCALA);
    c.imageSmoothingEnabled = false;

    c.fillStyle = '#1B1430';
    c.fillRect(0, 0, W, H);

    const semMov = reduzMovimento();
    const tickIdle4 = semMov ? 0 : (Math.floor(agora / 220) % 4);
    const tickIdle2 = semMov ? 0 : (Math.floor(agora / 440) % 2);
    const tickBg = semMov ? 0 : [0, 1, 2, 1][Math.floor(agora / 380) % 4];

    if (this.modoCena === 'titulo') {
      this.desenharCenaTitulo(agora, tickIdle4, tickBg);
    } else if (this.modoCena === 'mapa') {
      this.desenharCenaMapa(agora, tickIdle4, tickIdle2);
    } else if (this.modoCena === 'luta' || this.modoCena === 'derrota') {
      this.desenharCenaLuta(agora, tickIdle4, tickIdle2, tickBg);
    } else if (this.modoCena === 'evolucao') {
      this.desenharCenaEvolucao(agora, tickIdle4);
    } else if (this.modoCena === 'encontro') {
      this.desenharCenaEncontro(tickIdle4, tickBg);
    } else if (this.modoCena === 'interludio') {
      this.desenharCenaInterludio();
    } else if (this.modoCena === 'virada') {
      this.desenharCenaVirada(tickIdle4);
    } else if (this.modoCena === 'clinico') {
      this.desenharCenaClinica(agora, tickIdle4);
    }

    // Efeitos ativos de ataque (6 quadros 64x64)
    this.efeitosAtivos = this.efeitosAtivos.filter(fx => {
      const dec = agora - fx.inicio;
      if (dec >= fx.dur) return false;
      const q = Math.min(5, Math.floor((dec / fx.dur) * 6));
      this.desenharSpriteFolha(fx.chave, q, fx.x, fx.y, 64, 64, 64, 64);
      return true;
    });

    // Transição de abertura de microscópio
    if (this.iris > 0.01) {
      c.fillStyle = '#1B1430';
      const faixas = 8;
      const largFaixa = W / faixas;
      for (let i = 0; i < faixas; i++) {
        const wF = Math.ceil(largFaixa * this.iris);
        c.fillRect(Math.floor(i * largFaixa), 0, wF, H);
      }
    }

    this.desenharBordaFosfolipidio();
    c.restore();
  }

  desenharCenaTitulo(agora, tickIdle4, tickBg) {
    const c = this.ctx;
    this.desenharSpriteFolha('bg_b3', tickBg, 0, 48, 240, 112, 240, 112);
    c.fillStyle = 'rgba(27, 20, 48, 0.52)';
    c.fillRect(0, 0, W, H);

    // Personagens animados na vitrine (capa do Linfócito T esvoaçando e célula piscando!)
    this.desenharSpriteFolha('clone_displasica_frente', tickIdle4, 18, 86, 62, 62, 64, 64);
    this.desenharSpriteFolha('chefe_b3', tickIdle4, 158, 76, 64, 64, 64, 64);

    // Logo pixel-art animada no topo (4 quadros 200x50)
    const qLogo = reduzMovimento() ? 0 : (Math.floor(agora / 340) % 4);
    this.desenharSpriteFolha('logo_oncomon', qLogo, 20, 12, 200, 50, 200, 50);
  }

  desenharCenaMapa(agora, tickIdle4, tickIdle2) {
    const c = this.ctx;
    const dt = Math.min(0.1, (agora - this.quadroAnterior) / 1000);
    this.quadroAnterior = agora;
    this.caminhandoMapa = this.caminho.length > 0;
    let resta = reduzMovimento() ? Infinity : dt * 5; // azulejos por segundo
    while (this.caminho.length && resta > 0) {
      const alvo = this.caminho[0];
      const dx = alvo.x - this.posCloneMapa.x;
      const dy = alvo.y - this.posCloneMapa.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= resta) {
        this.posCloneMapa = { x: alvo.x, y: alvo.y };
        resta -= dist;
        this.caminho.shift();
        this.onChegar?.(alvo.x, alvo.y);
      } else {
        this.posCloneMapa.x += (dx / dist) * resta;
        this.posCloneMapa.y += (dy / dist) * resta;
        resta = 0;
      }
    }

    const camAlvo = Math.max(0, Math.min(MAPA_H * 16 - H, this.posCloneMapa.y * 16 - H * 0.54));
    this.camMapaY += (camAlvo - this.camMapaY) * 0.16;
    const cy = Math.round(this.camMapaY);

    // Desenha mapa elaborado 15 x 22 azulejos 16x16, com o chão do tecido de origem
    const tecido = GRADES_MAPA[this.dadosCena.tecido] ? this.dadosCena.tecido : 'colon';
    for (let ty = 0; ty < MAPA_H; ty++) {
      const py = ty * 16 - cy;
      if (py < -16 || py > H) continue;
      for (let tx = 0; tx < 15; tx++) {
        let tileIdx = GRADES_MAPA[tecido][ty][tx];
        if (tileIdx === 4 && tickIdle2 === 1) tileIdx = 5; // corrente sanguínea animada
        this.desenharSpriteFolha(`mapa_tiles_${tecido}`, tileIdx, tx * 16, py, 16, 16, 16, 16);
      }
    }

    // Lâminas ainda não encontradas: um vidrinho brilhante
    for (const l of LAMINAS_MAPA) {
      if (this.dadosCena.laminas?.includes(l.id)) continue;
      const lx = l.x * 16 + 2;
      const ly = l.y * 16 + 5 - cy;
      c.fillStyle = '#1B1430';
      c.fillRect(lx - 1, ly - 1, 14, 8);
      c.fillStyle = '#8EC5F2';
      c.fillRect(lx, ly, 12, 6);
      c.fillStyle = '#E0559A';
      c.fillRect(lx + 5, ly + 1, 4, 4);
      c.fillStyle = tickIdle2 ? '#FFF7E6' : '#F6D84A';
      c.fillRect(lx + 1, ly + 1, 2, 2);
    }

    // Portais das defesas (14 = ativo dourado, 15 = vencido verde-água)
    const ciAtual = this.dadosCena.ciAtual ?? 0;
    const vencidas = this.dadosCena.lutasVencidas || [];
    for (const no of NOS_MAPA) {
      const nx = no.x * 16;
      const ny = no.y * 16 - cy;
      const vencida = vencidas.includes(no.id);
      this.desenharSpriteFolha(`mapa_tiles_${tecido}`, vencida ? 15 : 14, nx, ny, 16, 16, 16, 16);
      if (no.ci === ciAtual && !vencida) {
        const pulso = reduzMovimento() ? 0 : (tickIdle2 === 0 ? 0 : 1);
        c.strokeStyle = '#F6D84A';
        c.lineWidth = 1;
        c.strokeRect(nx - 1 - pulso, ny - 1 - pulso, 18 + pulso * 2, 18 + pulso * 2);
      }
    }

    // 3 casinhas celulares vizinhas conversáveis (24x24, quadros 12 e 13)
    const conversados = this.dadosCena.npcsConversados || [];
    for (const npc of NPCS_MAPA) {
      const nx = npc.x * 16 - 4;
      const ny = npc.y * 16 - 8 - cy;
      const viz = ['mama', 'pulmao', 'pele', 'glia'].indexOf(tecido);
      if (viz < 0) this.desenharSpriteFolha('mapa_sprites', 12 + tickIdle2, nx, ny, 24, 24, 24, 24);
      else this.desenharSpriteFolha('mapa_vizinhas', viz * 2 + tickIdle2, nx, ny, 24, 24, 24, 24);
      // Balão flutuante animado acima das células ainda não lidas (ou discreto nas lidas)
      const bobB = reduzMovimento() ? 0 : tickIdle2;
      const jaLeu = conversados.includes(npc.id);
      c.fillStyle = jaLeu ? '#FBE0CF' : '#F6D84A';
      c.fillRect(nx + 7, ny - 6 - bobB, 10, 6);
      c.fillStyle = '#1B1430';
      c.fillRect(nx + 9, ny - 4 - bobB, 2, 2);
      c.fillRect(nx + 13, ny - 4 - bobB, 2, 2);
    }

    // Companheiro Fibroblasto (se recrutado no evento 3) caminhando atrás do jogador!
    if (this.dadosCena.temCaf) {
      const fx = Math.round(this.posCloneMapa.x * 16 - 4);
      const fy = Math.round((this.posCloneMapa.y + 0.85) * 16 - 6 - cy);
      this.desenharSpriteFolha('mapa_sprites', 14 + tickIdle2, fx, fy, 20, 20, 24, 24);
    }

    // Personagem do jogador em 24x24 com ciclo de 4 quadros!
    const est = this.dadosCena.estagio ?? 0;
    const px = Math.round(this.posCloneMapa.x * 16 - 4);
    const py = Math.round(this.posCloneMapa.y * 16 - 8 - cy);
    const qChar = this.caminhandoMapa ? tickIdle4 : (tickIdle2 * 2);
    this.desenharSpriteFolha(this.imgs[`mapa_clone_${tecido}`] ? `mapa_clone_${tecido}` : 'mapa_sprites', est * 4 + qChar, px, py, 24, 24, 24, 24);
  }

  desenharCenaLuta(agora, tickIdle4, tickIdle2, tickBg) {
    const c = this.ctx;
    const luta = this.dadosCena.luta;
    if (!luta) return;

    const idChefe = luta.C.arte; // b1..b6 no cólon, tecido_b1..b6 nos outros
    let chaveBg = `bg_${idChefe}`;
    if (idChefe === 'b4' && luta.p.vasos) chaveBg = 'bg_b4_vasos';

    // Fundo 240x112 posicionado para alinhar plataformas perfeitamente com os sprites
    c.fillStyle = '#261B3D';
    c.fillRect(0, 118, W, H - 118);
    this.desenharSpriteFolha(chaveBg, tickBg, 0, 12, 240, 112, 240, 112);

    // Adversário bem apoiado sobre a plataforma oval direita (x=144, y=22)
    if (this.morte?.alvo === 'inimigo') {
      this.desenharMorteChefe(`chefe_${idChefe}`, this.morte.estilo, this.morte.p, 144, 22);
    } else if (!this.inimigoMorto) {
      // Golpe forte preparado (marca, poro ou mira): o adversário segura a pose de ataque
      const prox = luta.anuncio ? luta.C.golpes[luta.anuncio] : null;
      const carregando = Boolean(prox?.poder && (luta.p.marca > 1 || (prox.bonusPoro && luta.p.poro)));
      const qInim = this.quadroAtaqueInimigo !== null ? this.quadroAtaqueInimigo : carregando ? 5 : tickIdle4;
      const pulso = carregando && !reduzMovimento() ? Math.floor(agora / 160) % 2 : 0;
      let mostrarInim = true;
      if (this.offsetInimigo.piscar > 0) {
        this.offsetInimigo.piscar = Math.max(0, this.offsetInimigo.piscar - 16);
        mostrarInim = Math.floor(agora / 120) % 2 === 0;
      }
      if (mostrarInim) {
        this.desenharSpriteFolha(`chefe_${idChefe}`, qInim, 144 + this.offsetInimigo.x + pulso, 22, 64, 64, 64, 64);
        if (carregando) {
          c.fillStyle = '#E8483F';
          c.fillRect(174, 12 - pulso, 4, 8);
          c.fillRect(174, 22 - pulso, 4, 3);
        }
      }
    }

    // Fibroblasto aliado ao lado do clone
    if (luta.run.tracos?.includes('caf')) {
      this.desenharSpriteFolha('mapa_sprites', 14 + tickIdle2, 6, 88, 22, 22, 24, 24);
    }

    // Clone do jogador apoiado na plataforma oval esquerda (x=28, y=50)
    const chaveCostas = this.chaveClone(luta.run.est, 'costas', luta.run.tecido);
    if (this.morte?.alvo === 'jogador') {
      this.desenharMorteClone(chaveCostas, this.morte.estilo, this.morte.p, 28, 50);
    } else if (this.jogadorMorto || this.modoCena === 'derrota') {
      this.desenharRestosClone(this.jogadorMorto || 'apoptose', 28, 50);
    } else {
      const qPlay = this.quadroAtaquePlayer !== null ? this.quadroAtaquePlayer : tickIdle4;
      let mostrarPlay = true;
      if (this.offsetPlayer.piscar > 0) {
        this.offsetPlayer.piscar = Math.max(0, this.offsetPlayer.piscar - 16);
        mostrarPlay = Math.floor(agora / 120) % 2 === 0;
      }
      const inst = luta.run.inst;
      const tremeX = (!reduzMovimento() && inst >= 60) ? (Math.floor(agora / 190) % 2 === 0 ? 1 : -1) : 0;

      if (luta.p.tol > 0) c.globalAlpha = 0.72;

      if (mostrarPlay) {
        this.desenharSpriteFolha(
          chaveCostas,
          qPlay,
          28 + this.offsetPlayer.x + tremeX,
          50,
          66,
          66,
          64,
          64
        );
      }
      c.globalAlpha = 1;

      this.desenharEstadosVisuaisClone(luta, agora);
    }
  }

  prepararOffscreen(chave, quadro = 0) {
    if (!this.off || !this.offCtx) return null;
    const img = this.imgs[chave];
    if (!img) return null;
    this.offCtx.clearRect(0, 0, 64, 64);
    this.offCtx.drawImage(img, quadro * 64, 0, 64, 64, 0, 0, 64, 64);
    return this.off;
  }

  desenharVesiculaPixel(cx, cy, r, corBorda, corMeio, corNucleo) {
    const c = this.ctx;
    const x = Math.round(cx);
    const y = Math.round(cy);
    const ri = Math.max(1, Math.round(r));
    if (ri <= 1) {
      c.fillStyle = corMeio;
      c.fillRect(x, y, 2, 2);
      return;
    }
    c.fillStyle = corBorda;
    c.fillRect(x - ri, y - ri + 1, ri * 2 + 1, ri * 2 - 1);
    c.fillRect(x - ri + 1, y - ri, ri * 2 - 1, ri * 2 + 1);
    c.fillStyle = corMeio;
    c.fillRect(x - ri + 1, y - ri + 1, ri * 2 - 1, ri * 2 - 1);
    if (ri >= 3 && corNucleo) {
      c.fillStyle = corNucleo;
      c.fillRect(x - 1, y - 1, 2, 2);
      c.fillStyle = '#FFF7E6';
      c.fillRect(x - ri + 2, y - ri + 2, 1, 1);
    }
  }

  desenharMorteChefe(chave, idChefe, p, dx, dy) {
    const c = this.ctx;
    const src = this.prepararOffscreen(chave, 0);
    if (!src) return;

    if (reduzMovimento()) {
      c.save();
      c.globalAlpha = Math.max(0, 1 - p);
      c.drawImage(src, dx, Math.round(dy + p * 6), 64, 64);
      c.restore();
      return;
    }

    const folha = this.imgs[chave.replace('chefe', 'morte')];
    if (folha) { // folha desenhada quadro a quadro; o bloco abaixo fica de reserva
      c.save();
      c.globalAlpha = p > 0.85 ? Math.max(0, (1 - p) / 0.15) : 1;
      this.desenharSpriteFolha(chave.replace('chefe', 'morte'), Math.min(5, Math.floor(p * 6)), dx, dy, 64, 64, 64, 64);
      c.restore();
      return;
    }

    c.save();
    if (idChefe === 'b1') {
      // Barreira Epitelial: grampos estalam e as 3 colunas celulares desmoronam separadas
      const cols = [[0, 21, -1], [21, 22, 0], [43, 21, 1]];
      cols.forEach(([sx, sw, dir], idx) => {
        const atraso = idx === 1 ? 0.14 : 0;
        const q = Math.max(0, Math.min(1, (p - atraso) / (1 - atraso)));
        const afastaX = Math.round(dir * q * 11);
        const quedaY = Math.round(q * q * 42);
        const altVis = Math.max(0, 64 - quedaY);
        if (altVis > 0) {
          c.globalAlpha = Math.max(0, 1 - q * 0.65);
          c.drawImage(src, sx, 0, sw, altVis, dx + sx + afastaX, dy + quedaY, sw, altVis);
        }
      });
      c.globalAlpha = Math.max(0, 1 - p);
      c.fillStyle = '#F6D84A';
      for (let i = 0; i < 8; i++) {
        const px = dx + (i % 2 === 0 ? 21 : 43) + Math.round(Math.sin(i * 2.1 + p * 9) * (3 + p * 10));
        const py = dy + 14 + i * 5 + Math.round(p * 20);
        c.fillRect(px, py, 2, 2);
      }
    } else if (idChefe === 'b2') {
      // Célula NK: visor perde sintonia em fatias horizontais + grânulos dispersam
      for (let sy = 0; sy < 64; sy += 4) {
        const par = (sy / 4) % 2 === 0 ? 1 : -1;
        const deslX = Math.round(par * p * p * 26);
        const hFatia = Math.max(1, Math.round(4 * (1 - p * 0.75)));
        c.globalAlpha = Math.max(0, 1 - p * 0.95);
        c.drawImage(src, 0, sy, 64, 4, dx + deslX, dy + sy, 64, hFatia);
      }
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2 + 0.3;
        const dist = p * (14 + (i % 3) * 8);
        const gx = Math.round(dx + 32 + Math.cos(ang) * dist);
        const gy = Math.round(dy + 32 + Math.sin(ang) * dist + p * p * 12);
        c.globalAlpha = Math.max(0, 1 - p);
        c.fillStyle = i % 2 === 0 ? '#A32C6E' : '#F2C84B';
        c.fillRect(gx, gy, 3, 3);
      }
    } else if (idChefe === 'b3') {
      // Linfócito T: varredura luminosa desativa o receptor de cima para baixo em fagulhas azuis
      const corteY = Math.min(64, Math.floor(p * 74));
      if (corteY < 64) {
        const treme = Math.floor(p * 30) % 2 === 0 ? 1 : -1;
        c.drawImage(src, 0, corteY, 64, 64 - corteY, dx + treme, dy + corteY, 64, 64 - corteY);
        c.fillStyle = '#FFF7E6';
        c.fillRect(dx + 8, dy + corteY, 48, 2);
      }
      for (let i = 0; i < 14; i++) {
        const iniP = (i / 14) * 0.65;
        if (p < iniP) continue;
        const q = Math.min(1, (p - iniP) / 0.45);
        const sx = dx + 12 + ((i * 17) % 40);
        const sy = dy + Math.round((i / 14) * 52 - q * 18);
        c.globalAlpha = 1 - q;
        c.fillStyle = i % 3 === 0 ? '#FFF7E6' : '#8EC5F2';
        c.fillRect(sx, sy, 2, 3);
      }
    } else if (idChefe === 'b4') {
      // Zona de Hipóxia: névoa escura se dissipa em colunas + bolhas de oxigênio sobem
      for (let sx = 0; sx < 64; sx += 8) {
        const subir = Math.round(p * (8 + ((sx * 3) % 14)));
        c.globalAlpha = Math.max(0, (1 - p) * 0.9);
        c.drawImage(src, sx, 0, 8, 64, dx + sx, dy - subir, 8, 64);
      }
      for (let i = 0; i < 12; i++) {
        const q = (p * 1.3 + (i * 0.08)) % 1;
        const bx = dx + 8 + ((i * 13) % 48);
        const by = Math.round(dy + 56 - q * 54);
        c.globalAlpha = Math.max(0, 1 - p * 0.85);
        this.desenharVesiculaPixel(bx, by, i % 3 === 0 ? 3 : 2, '#7FE0CC', '#1E9486', null);
      }
    } else {
      // Membrana Basal e Órgão Distante (reserva): mosaico 8x8 que se solta
      for (let gy = 0; gy < 8; gy++) {
        for (let gx = 0; gx < 8; gx++) {
          const vx = (gx - 3.5) * 5.5;
          const vy = (gy - 3.5) * 5.5;
          const atraso = ((gx + gy) % 4) * 0.06;
          const q = Math.max(0, Math.min(1, (p - atraso) / (1 - atraso)));
          c.globalAlpha = Math.max(0, 1 - q);
          const tam = Math.max(2, Math.round(8 * (1 - q * 0.5)));
          c.drawImage(
            src,
            gx * 8,
            gy * 8,
            8,
            8,
            Math.round(dx + gx * 8 + vx * q * q),
            Math.round(dy + gy * 8 + vy * q * q),
            tam,
            tam
          );
        }
      }
    }
    c.restore();
  }

  desenharMorteClone(chave, tipoMorte, p, dx, dy) {
    const c = this.ctx;
    const src = this.prepararOffscreen(chave, 0);
    if (!src) return;

    if (reduzMovimento()) {
      c.save();
      c.globalAlpha = Math.max(0.15, 1 - p * 0.85);
      const esc = 1 - p * 0.35;
      const tam = Math.round(66 * esc);
      c.drawImage(src, Math.round(dx + 33 - tam / 2), Math.round(dy + 36 - tam / 2), tam, tam);
      c.restore();
      return;
    }

    c.save();
    const cx = dx + 33;
    const cy = dy + 36;

    if (tipoMorte === 'necrose') {
      // Necrose: inchaço celular (oncose) seguido de ruptura desordenada da membrana
      if (p < 0.46) {
        const q = p / 0.46;
        const esc = 1 + q * 0.32;
        const w = Math.round(66 * esc);
        const h = Math.round(66 * (1 + q * 0.24));
        const treme = Math.floor(p * 45) % 2 === 0 ? 2 : -2;
        c.drawImage(src, Math.round(cx - w / 2 + treme), Math.round(cy - h / 2), w, h);
      } else {
        const q = (p - 0.46) / 0.54;
        for (let i = 0; i < 16; i++) {
          const ang = (i / 16) * Math.PI * 2 + 0.2;
          const dist = 6 + q * (18 + (i % 4) * 7);
          const px = Math.round(cx + Math.cos(ang) * dist);
          const py = Math.round(cy + Math.sin(ang) * dist * 0.65 + q * q * 16);
          c.globalAlpha = Math.max(0, 1 - q * 0.9);
          c.fillStyle = i % 3 === 0 ? '#E8483F' : i % 2 === 0 ? '#8C7A7A' : '#5C1A4A';
          c.fillRect(px, py, 4 - (i % 2), 3);
        }
      }
    } else if (tipoMorte === 'catastrofe') {
      // Catástrofe mitótica: fuso multipolar puxa a célula em 3 polos cromossômicos e colapsa
      const polos = [[0, -1], [-0.87, 0.5], [0.87, 0.5]];
      const qSep = Math.min(1, p / 0.65);
      const qFim = Math.max(0, (p - 0.55) / 0.45);
      polos.forEach(([vx, vy], idx) => {
        const tam = Math.round(52 * (1 - qFim * 0.7));
        const px = Math.round(cx - tam / 2 + vx * qSep * 18);
        const py = Math.round(cy - tam / 2 + vy * qSep * 14);
        c.globalAlpha = Math.max(0, (0.78 - qFim * 0.78));
        c.drawImage(src, 0, idx * 20, 64, 24, px, py + idx * 8, tam, Math.max(4, Math.round(tam * 0.42)));
      });
      c.globalAlpha = Math.max(0, 1 - qFim);
      c.fillStyle = '#F6D84A';
      for (let i = 0; i < 9; i++) {
        const ang = (i / 9) * Math.PI * 2 + p * 3;
        const r = 4 + p * 22;
        const x = Math.round(cx + Math.cos(ang) * r);
        const y = Math.round(cy + Math.sin(ang) * r * 0.75);
        c.fillRect(x - 1, y - 1, 3, 1);
        c.fillRect(x, y - 2, 1, 3);
      }
    } else {
      // APOPTOSE (morte celular programada):
      // 1) Picnose/retração + bolhas de membrana (blebbing)
      // 2) Brotamento organizado em corpos apoptóticos íntegros
      // 3) Fagocitose/limpeza suave sem extravasar conteúdo
      if (this.imgs.apoptose_clone) {
        c.globalAlpha = p > 0.9 ? Math.max(0, (1 - p) / 0.1) : 1;
        this.desenharSpriteFolha('apoptose_clone', Math.min(5, Math.floor(p * 6)), dx, dy, 66, 66, 64, 64);
        c.restore();
        return;
      }
      if (p < 0.62) {
        const q = p / 0.62;
        const esc = Math.max(0.18, 1 - q * 0.78);
        const tam = Math.round(66 * esc);
        c.globalAlpha = Math.max(0, 1 - q * 0.55);
        c.drawImage(src, Math.round(cx - tam / 2), Math.round(cy - tam / 2), tam, tam);
      }
      // Bolhas na membrana e corpos apoptóticos (vesículas redondas com cromatina condensada)
      const nCorpos = 11;
      for (let i = 0; i < nCorpos; i++) {
        const iniB = (i % 4) * 0.05;
        if (p < iniB) continue;
        const q = Math.min(1, (p - iniB) / (1 - iniB));
        const ang = (i / nCorpos) * Math.PI * 2 + 0.4;
        const raioMax = 14 + (i % 3) * 8;
        const dist = q < 0.35
          ? (q / 0.35) * 13
          : 13 + ((q - 0.35) / 0.65) * raioMax;
        const bx = cx + Math.cos(ang) * dist;
        const by = cy + Math.sin(ang) * dist * 0.72 - Math.max(0, q - 0.4) * 10;
        const rVes = q < 0.7
          ? (i % 3 === 0 ? 5 : 4)
          : Math.max(1, Math.round((i % 3 === 0 ? 5 : 4) * (1 - (q - 0.7) / 0.34)));
        c.globalAlpha = q > 0.75 ? Math.max(0.2, 1 - (q - 0.75) / 0.25) : 1;
        this.desenharVesiculaPixel(bx, by, rVes, '#5C1A4A', i % 2 === 0 ? '#E0559A' : '#F7A6C8', '#33264F');
      }
    }
    c.restore();
  }

  desenharRestosClone(tipoMorte, dx, dy) {
    const c = this.ctx;
    const cx = dx + 33;
    const cy = dy + 48;
    c.save();
    c.globalAlpha = 0.65;
    if (tipoMorte === 'necrose') {
      c.fillStyle = '#5A4E5E';
      c.fillRect(cx - 14, cy + 4, 28, 3);
      c.fillStyle = '#8C7A7A';
      c.fillRect(cx - 8, cy + 2, 5, 2);
      c.fillRect(cx + 5, cy + 3, 6, 2);
    } else {
      // Pequenos corpos apoptóticos residuais sendo recolhidos pelo tecido
      this.desenharVesiculaPixel(cx - 9, cy + 2, 2, '#5C1A4A', '#F7A6C8', null);
      this.desenharVesiculaPixel(cx + 2, cy + 5, 2, '#5C1A4A', '#E0559A', null);
      this.desenharVesiculaPixel(cx + 10, cy + 1, 1, '#5C1A4A', '#F7A6C8', null);
    }
    c.restore();
  }

  desenharEstadosVisuaisClone(luta, agora) {
    const c = this.ctx;
    const { p, run } = luta;
    if (p.vasos) {
      c.strokeStyle = '#E8483F';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(34, 110); c.lineTo(26, 100); c.lineTo(21, 103);
      c.moveTo(80, 110); c.lineTo(88, 100); c.lineTo(93, 103);
      c.stroke();
    }
    if (p.pd > 0) {
      c.fillStyle = '#8EC5F2';
      for (const py of [64, 76, 88]) {
        c.fillRect(92, py, 4, 7);
        c.fillStyle = '#FFF7E6';
        c.fillRect(93, py + 1, 2, 2);
        c.fillStyle = '#8EC5F2';
      }
    }
    if (p.tol > 0) {
      c.fillStyle = '#FFF7E6';
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        c.fillRect(Math.round(61 + Math.cos(ang) * 30), Math.round(84 + Math.sin(ang) * 24), 2, 2);
      }
    }
    if (p.preso) {
      c.fillStyle = '#F6D84A';
      c.fillRect(35, 108, 12, 3);
      c.fillRect(71, 108, 12, 3);
    }
    if (p.poro) {
      c.strokeStyle = '#F2C84B';
      c.lineWidth = 2;
      c.strokeRect(55, 76, 8, 8);
    }
    if (p.marca > 1) {
      c.strokeStyle = '#8EC5F2';
      c.lineWidth = 1;
      c.strokeRect(52, 70, 16, 16);
      c.fillStyle = '#E8483F';
      c.fillRect(59, 77, 2, 2);
    }
    if (run.inst >= 60) {
      c.fillStyle = '#F6D84A';
      const off = reduzMovimento() ? 0 : Math.sin(agora / 300) * 2;
      c.fillRect(25, Math.round(58 + off), 4, 2);
      c.fillRect(26, Math.round(57 + off), 2, 4);
      c.fillRect(88, Math.round(60 - off), 4, 2);
      c.fillRect(89, Math.round(59 - off), 2, 4);
    }
  }

  desenharCenaEvolucao(agora, tickIdle4) {
    const c = this.ctx;
    const dec = agora - (this.evolucaoInicio || agora);
    const p = Math.min(1, dec / 2400);
    c.fillStyle = '#1B1430';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = '#5C1A4A';
    for (let r = 18; r < 95; r += 18) {
      c.strokeRect(W / 2 - r, H / 2 - r, r * 2, r * 2);
    }
    const deId = this.dadosCena.de?.id || 'displasica';
    const paraId = this.dadosCena.para?.id || 'insitu';
    const tecido = this.dadosCena.tecido;
    const folha = this.imgs[`evolucao_${tecido}_${paraId}`] ? `evolucao_${tecido}_${paraId}` : `evolucao_${paraId}`;
    if (this.imgs[folha] && !reduzMovimento() && p < 1) {
      this.desenharSpriteFolha(folha, Math.min(5, Math.floor(p * 6)), W / 2 - 36, H / 2 - 36, 72, 72, 64, 64);
      return;
    }
    const mostrarNovo = reduzMovimento() ? p > 0.5 : (p > 0.78 || (p > 0.25 && Math.sin(dec * 0.015) > 0));
    const chave = this.chaveClone(ESTAGIOS_ID.indexOf(mostrarNovo ? paraId : deId), 'frente', tecido);
    this.desenharSpriteFolha(chave, tickIdle4, W / 2 - 36, H / 2 - 36, 72, 72, 64, 64);
  }

  desenharCenaInterludio() {
    this.desenharSpriteFolha(`inter_${(this.dadosCena.passo ?? 0) + 1}`, 0, 0, 24, 240, 112, 240, 112);
  }

  desenharCenaEncontro(tickIdle4, tickBg) {
    const c = this.ctx;
    const enc = this.dadosCena.encontro;
    const vaso = enc?.id === 'travessia';
    c.fillStyle = '#261B3D';
    c.fillRect(0, 118, W, H - 118);
    this.desenharSpriteFolha(vaso ? (this.dadosCena.tecido === 'glia' ? 'bg_fibras' : 'bg_vaso') : `bg_${D.chefes[this.dadosCena.ci ?? 1].arte}`, vaso ? 0 : tickBg, 0, 12, 240, 112, 240, 112);
    const deriva = vaso && !reduzMovimento() ? tickIdle4 * 2 : 0;
    const chave = this.chaveClone(this.dadosCena.estagio ?? 0, 'costas', this.dadosCena.tecido);
    const esc = enc?.encerrado && !enc.v ? 34 : 66;
    this.desenharSpriteFolha(chave, tickIdle4, 28 + deriva + (66 - esc) / 2, 50 + (66 - esc), esc, esc, 64, 64);
    if (!vaso) {
      const sp = enc?.id !== 'macrofago' ? `enc_${enc?.id}` : enc.recrutou ? 'macrofago_tam' : 'macrofago_m1';
      this.desenharSpriteFolha(this.imgs[sp] ? sp : 'chefe_b2', tickIdle4, 144, 22, 64, 64, 64, 64);
    } else if (this.dadosCena.tecido !== 'glia' && enc?.log.some(l => l.resposta === 'plaquetas')) {
      c.fillStyle = '#F2C84B';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        c.fillRect(Math.round(61 + deriva + Math.cos(a) * 30), Math.round(84 + Math.sin(a) * 24), 4, 3);
      }
    }
  }

  desenharCenaVirada(tickIdle4) {
    const c = this.ctx;
    this.desenharSpriteFolha((this.dadosCena.viradaPasso ?? 0) === 0 ? 'inter_2' : 'bg_clinico', 0, 0, 24, 240, 112, 240, 112);
    c.fillStyle = 'rgba(27, 20, 48, 0.55)';
    c.fillRect(0, 0, W, H);
    const passo = this.dadosCena.viradaPasso ?? 0;
    const chave = this.chaveClone(this.dadosCena.estagio ?? 2, passo === 0 ? 'costas' : 'frente', this.dadosCena.tecido);
    this.desenharSpriteFolha(chave, tickIdle4, W / 2 - 34, 46, 68, 68, 64, 64);
  }

  desenharCenaClinica(agora, tickIdle4) {
    const c = this.ctx;
    this.desenharSpriteFolha('bg_clinico', 0, 0, 0, 240, 112, 240, 112);
    c.fillStyle = '#1B1430';
    c.fillRect(0, 112, W, 48);

    const cl = this.dadosCena.clinico;
    if (!cl) return;

    // Placa de células S (magenta ●), T (azul ◆), R (ouro ■) à esquerda (os números ficam no HUD HTML nítido à direita!)
    c.fillStyle = 'rgba(24, 17, 44, 0.93)';
    c.fillRect(8, 8, 120, 98);
    c.strokeStyle = '#7FE0CC';
    c.strokeRect(8.5, 8.5, 119, 97);

    const desenharPontos = (qtd, cor, forma, sementeOff) => {
      const n = Math.min(85, Math.round(qtd));
      c.fillStyle = cor;
      for (let i = 0; i < n; i++) {
        const ang = (i + sementeOff) * 2.39996;
        const raio = 4 + Math.sqrt(i + 1) * 3.9;
        const px = Math.round(68 + Math.cos(ang) * Math.min(52, raio * 1.1));
        const py = Math.round(57 + Math.sin(ang) * Math.min(40, raio * 0.85));
        if (forma === 'circulo') {
          c.fillRect(px - 1, py - 2, 3, 5);
          c.fillRect(px - 2, py - 1, 5, 3);
        } else if (forma === 'losango') {
          c.fillRect(px, py - 2, 2, 6);
          c.fillRect(px - 2, py, 6, 2);
        } else {
          c.fillRect(px - 2, py - 2, 5, 5);
        }
      }
    };

    // Tratamento recém-escolhido: um de cada vez, e as células só mudam no fim
    const partes = cl.sequencia[cl.sequencia.length - 1]?.split('+') || [];
    if (this.cicloVisto !== cl.ciclo) this.inicioTratamento = partes.length ? agora : null;
    this.cicloVisto = cl.ciclo;
    const total = partes.length * DUR_TRATAMENTO;
    const dec = this.inicioTratamento === null ? total : Math.max(0, agora - this.inicioTratamento);
    const agindo = dec < total;
    const antes = agindo ? cl.historico[cl.historico.length - 2] : cl;
    const mistura = Math.max(0, (dec / total - 0.6) / 0.4) || 0;
    const qtd = k => agindo ? antes[k] + (cl[k] - antes[k]) * mistura : cl[k];
    desenharPontos(qtd('S'), '#E0559A', 'circulo', 0);
    desenharPontos(qtd('T'), '#8EC5F2', 'losango', 31);
    desenharPontos(qtd('R'), '#F6D84A', 'quadrado', 67);

    // Quem está tratando, ao lado da curva (no alto fica o quadro de números); em movimento reduzido a animação vira um quadro parado
    const idx = agindo ? Math.floor(dec / DUR_TRATAMENTO) : -1;
    partes.forEach((a, i) => {
      const p = (dec - i * DUR_TRATAMENTO) / DUR_TRATAMENTO;
      const q = i === idx && p < 0.4 && !reduzMovimento() ? 4 + Math.floor(p * 10) : tickIdle4;
      this.desenharSpriteFolha(SPRITE_ALIADO[a], q, 162 + i * 35, 114, 36, 36, 64, 64);
    });
    if (agindo) {
      c.save();
      c.beginPath();
      c.rect(9, 9, 118, 96);
      c.clip();
      c.fillStyle = 'rgba(24, 17, 44, 0.5)'; // apaga um pouco as células para o efeito aparecer
      if (mistura === 0) c.fillRect(9, 9, 118, 96);
      ANIM_TRATAMENTO[partes[idx]](c, reduzMovimento() ? 0.65 : dec / DUR_TRATAMENTO - idx);
      c.restore();
    }

    // Curva dos 6 ciclos na faixa inferior
    c.strokeStyle = '#33264F';
    c.strokeRect(8, 114, 152, 38);
    if (cl.historico.length > 0) {
      const maxCarga = Math.max(100, cl.cargaInicial * 1.2);
      c.strokeStyle = '#7FE0CC';
      c.lineWidth = 2;
      c.beginPath();
      cl.historico.forEach((pt, idx) => {
        const gx = 16 + (idx / cl.ciclosMax) * 136;
        const gy = 147 - Math.min(1, pt.carga / maxCarga) * 28;
        if (idx === 0) c.moveTo(gx, gy);
        else c.lineTo(gx, gy);
      });
      c.stroke();
    }
  }
}
