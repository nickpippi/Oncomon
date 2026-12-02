// Gerador e processador reproduzível de todas as folhas de sprites (sequências de quadros)
// Uso: node tools/sprites.mjs
// Gera PNGs indexados (PLTE + tRNS) em ./arte/ respeitando a paleta mestra F2 e <= 15 cores por sprite.

import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_ART } from './base_grids.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ARTE_DIR = path.resolve(__dirname, '../arte');

const PALETA_HEX = BASE_ART.palette;
const PALETA_RGB = PALETA_HEX.map(h => {
  const s = h.replace('#', '');
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
});

// Tabela CRC32 padrão PNG
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([tBuf, data])), 0);
  return Buffer.concat([len, tBuf, data, crcBuf]);
}

// Grava matriz 2D (-1 = transparente, 0..24 = índice na PALETA_RGB) como PNG indexado de 8 bits
export function encodeIndexedPng(grid) {
  const h = grid.length;
  const w = grid[0].length;
  // Índice PNG 0 = transparente; 1..N = cores usadas
  const usadas = [];
  const mapa = new Map();
  mapa.set(-1, 0);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = grid[y][x];
      if (!mapa.has(v)) {
        usadas.push(v);
        mapa.set(v, usadas.length);
      }
    }
  }
  const plte = Buffer.alloc((usadas.length + 1) * 3);
  for (let i = 0; i < usadas.length; i++) {
    const [r, g, b] = PALETA_RGB[usadas[i]];
    plte[(i + 1) * 3] = r;
    plte[(i + 1) * 3 + 1] = g;
    plte[(i + 1) * 3 + 2] = b;
  }
  const trns = Buffer.from([0]); // apenas índice 0 é transparente

  const raw = Buffer.alloc(h * (w + 1));
  for (let y = 0; y < h; y++) {
    const rowOff = y * (w + 1);
    raw[rowOff] = 0; // filtro None
    for (let x = 0; x < w; x++) {
      raw[rowOff + 1 + x] = mapa.get(grid[y][x]);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 3; // indexed color
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('PLTE', plte),
    pngChunk('tRNS', trns),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function rleDecode({ w, h, rle }) {
  const flat = [];
  for (const tok of rle.split(',')) {
    const [cntS, valS] = tok.split(':');
    const cnt = Number(cntS);
    const val = Number(valS) - 1;
    for (let i = 0; i < cnt; i++) flat.push(val);
  }
  const grid = [];
  for (let y = 0; y < h; y++) {
    grid.push(flat.slice(y * w, (y + 1) * w));
  }
  return grid;
}

function novaMatriz(w, h, fill = -1) {
  return Array.from({ length: h }, () => Array(w).fill(fill));
}
function clonarMatriz(g) {
  return g.map(r => r.slice());
}
function concatenarHorizontal(quadros) {
  const h = quadros[0].length;
  return Array.from({ length: h }, (_, y) => quadros.flatMap(q => q[y]));
}
function ponto(g, x, y, c) {
  const xi = Math.round(x), yi = Math.round(y);
  if (yi >= 0 && yi < g.length && xi >= 0 && xi < g[0].length) g[yi][xi] = c;
}
function linha(g, x0, y0, x1, y1, c, esp = 1) {
  const passos = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= passos; i++) {
    const x = Math.round(x0 + (x1 - x0) * (i / passos));
    const y = Math.round(y0 + (y1 - y0) * (i / passos));
    const r0 = -Math.floor(esp / 2);
    const r1 = esp + r0;
    for (let dy = r0; dy < r1; dy++) {
      for (let dx = r0; dx < r1; dx++) ponto(g, x + dx, y + dy, c);
    }
  }
}
function circulo(g, cx, cy, r, cFill, cBorda = null) {
  const rMax = Math.ceil(r + 1);
  for (let dy = -rMax; dy <= rMax; dy++) {
    for (let dx = -rMax; dx <= rMax; dx++) {
      const d = Math.hypot(dx, dy);
      if (d <= r) {
        if (cBorda !== null && d >= r - 1.05) ponto(g, cx + dx, cy + dy, cBorda);
        else if (cFill !== null) ponto(g, cx + dx, cy + dy, cFill);
      }
    }
  }
}
function anel(g, cx, cy, r, esp, c) {
  const rMax = Math.ceil(r + esp);
  for (let dy = -rMax; dy <= rMax; dy++) {
    for (let dx = -rMax; dx <= rMax; dx++) {
      const d = Math.hypot(dx, dy);
      if (d >= r - esp * 0.5 && d <= r + esp * 0.5) ponto(g, cx + dx, cy + dy, c);
    }
  }
}
function contornarSilhueta(g, corContorno = 0) {
  const h = g.length, w = g[0].length;
  const out = clonarMatriz(g);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (g[y][x] === -1) {
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h && g[ny][nx] !== -1 && g[ny][nx] !== corContorno) {
            out[y][x] = corContorno;
            break;
          }
        }
      }
    }
  }
  return out;
}

// Desloca/escala suavemente um sprite 64x64 para criar quadros vivos sem quebrar paleta
function transformarSprite(base, { dx = 0, dy = 0, sx = 1, sy = 1, trocas = null } = {}) {
  const h = base.length, w = base[0].length;
  const out = novaMatriz(w, h, -1);
  const cx = 32, cy = 36;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ox = Math.round((x - cx - dx) / sx + cx);
      const oy = Math.round((y - cy - dy) / sy + cy);
      if (ox >= 0 && ox < w && oy >= 0 && oy < h) {
        let v = base[oy][ox];
        if (v !== -1 && trocas && trocas[v] !== undefined) v = trocas[v];
        out[y][x] = v;
      }
    }
  }
  return out;
}

function limitarCoresFolha(grid, maxOpacas = 15) {
  const freq = new Map();
  for (const row of grid) {
    for (const c of row) {
      if (c !== -1) freq.set(c, (freq.get(c) || 0) + 1);
    }
  }
  if (freq.size <= maxOpacas) return grid;
  const manter = [0, ...[...freq.entries()].filter(([k]) => k !== 0).sort((a, b) => b[1] - a[1]).slice(0, maxOpacas - 1).map(([k]) => k)];
  return grid.map(row => row.map(c => {
    if (c === -1 || manter.includes(c)) return c;
    const [r, g, b] = PALETA_RGB[c];
    let best = manter[0], bd = 1e18;
    for (const m of manter) {
      const [mr, mg, mb] = PALETA_RGB[m];
      const d = (r - mr) ** 2 + (g - mg) ** 2 + (b - mb) ** 2;
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }));
}

// 1. Constrói tiras de 4 quadros (256x64): [parado0, parado1, ataque0, ataque1]
function gerarFolhasPersonagens() {
  const nomes = Object.keys(BASE_ART.sprites);
  const resumo = [];
  for (const nome of nomes) {
    const f0 = rleDecode(BASE_ART.sprites[nome]);
    const ehCostas = nome.endsWith('_costas');
    const dirAtk = nome.startsWith('clone_') ? (ehCostas ? 3 : 2) : -3;

    let f1 = transformarSprite(f0, { dy: -1, sx: 1.02, sy: 0.98 });
    let f2 = transformarSprite(f0, { dx: -Math.sign(dirAtk) * 2, dy: 1, sx: 0.97, sy: 1.03 });
    let f3 = transformarSprite(f0, { dx: dirAtk, dy: -1 });

    // Detalhes animados específicos por personagem (F3 e F4 do GDD)
    if (nome.includes('metastatico')) {
      // Célula solta na borda direita se afasta 2 px e volta
      for (let y = 16; y < 48; y++) {
        for (let x = 61; x >= 45; x--) {
          f1[y][x] = f0[y][x - 2] ?? -1;
        }
      }
    } else if (nome === 'chefe_b1') {
      // Grampos de junção brilham em sequência
      f1 = transformarSprite(f0, { trocas: { 23: 24 } });
      f3 = transformarSprite(f0, { dx: -4, trocas: { 23: 24 } });
    } else if (nome === 'chefe_b2') {
      // Visor varre e ataque abre poro/grânulos à esquerda
      f1 = transformarSprite(f0, { dy: -1 });
      circulo(f3, 10, 34, 3, 4, 0);
      circulo(f3, 5, 31, 2, 5, 0);
    } else if (nome === 'chefe_b3') {
      // Cavaleiro T balança lança e estoca à frente
      f1 = transformarSprite(f0, { dy: -1 });
      f3 = transformarSprite(f0, { dx: -4, dy: 0 });
      linha(f3, 6, 22, 18, 22, 15, 2);
    } else if (nome === 'chefe_b4') {
      // Caverna pulsa e pinga ácido amarelo
      f1 = transformarSprite(f0, { sx: 1.02, sy: 1.02 });
      circulo(f3, 18, 59, 2, 23, 0);
      circulo(f3, 45, 59, 2, 23, 0);
    } else if (nome === 'chefe_t1') {
      // Gotas orbitam e brilham no ataque
      f1 = transformarSprite(f0, { dy: -1 });
      f3 = transformarSprite(f0, { dx: -3, trocas: { 21: 24 } });
    } else if (nome === 'chefe_t2') {
      // Íris abre/fecha e acende clarão no centro
      circulo(f1, 31, 30, 3, 23, 0);
      circulo(f2, 31, 30, 5, 23, 0);
      circulo(f3, 31, 30, 6, 24, 21);
    } else if (nome === 'chefe_t3') {
      // Linfócitos despertam e sobem no ataque
      f1 = transformarSprite(f0, { dy: -1 });
      f3 = transformarSprite(f0, { dy: -3 });
      circulo(f3, 15, 10, 3, 24, 23);
      circulo(f3, 49, 10, 3, 24, 23);
    } else if (nome === 'chefe_t4') {
      // Chave desce e encaixa na fechadura
      f1 = transformarSprite(f0, { dy: -1 });
      f3 = clonarMatriz(f0);
      for (let y = 41; y >= 10; y--) {
        for (let x = 18; x <= 46; x++) {
          f3[y + 3][x] = f0[y][x];
        }
      }
    }

    const tira = limitarCoresFolha(concatenarHorizontal([f0, f1, f2, f3]), 15);
    const coresUnicas = new Set(tira.flat().filter(v => v !== -1)).size;
    const png = encodeIndexedPng(tira);
    const outFile = path.join(ARTE_DIR, `sp_${nome}.png`);
    fs.writeFileSync(outFile, png);
    resumo.push({ arquivo: `sp_${nome}.png`, quadros: 4, cores: coresUnicas, bytes: png.length });
  }
  return resumo;
}

// 2. Constrói folhas de cenários animados (3 quadros 240x112 = 720x112 para lutas)
function gerarFolhasCenarios() {
  const resumo = [];
  for (const [nome, empacotado] of Object.entries(BASE_ART.bgs)) {
    const f0 = rleDecode(empacotado);
    if (nome === 'bg_interludio' || nome === 'bg_clinico') {
      const png = encodeIndexedPng(limitarCoresFolha(f0, 24));
      fs.writeFileSync(path.join(ARTE_DIR, `${nome}.png`), png);
      resumo.push({ arquivo: `${nome}.png`, quadros: 1, bytes: png.length });
      continue;
    }

    const f1 = clonarMatriz(f0);
    const f2 = clonarMatriz(f0);

    // Detalhes vivos em 3 quadros por cenário (Parte F5)
    if (nome === 'bg_b1') {
      // Cílios ondulando no topo da muralha epitelial (y ~ 31..36) e broto celular
      for (let y = 30; y <= 36; y++) {
        for (let x = 2; x < 238; x++) {
          f1[y][x] = f0[y][x - 1];
          f2[y][x] = f0[y][x + 1];
        }
      }
      circulo(f1, 24, 58, 3, 9, 6);
      circulo(f2, 28, 58, 3, 9, 6);
    } else if (nome === 'bg_b2') {
      // Grânulos flutuando na noite âmbar
      const pts = [[22, 18], [70, 30], [144, 16], [180, 28], [212, 14]];
      for (const [gx, gy] of pts) {
        ponto(f1, gx + 2, gy - 2, 5);
        ponto(f2, gx + 4, gy - 1, 4);
      }
    } else if (nome === 'bg_b3') {
      // Linfócitos azuis passando em fila nos arcos
      for (let i = 0; i < 5; i++) {
        const bx = 24 + i * 44;
        circulo(f0, bx, 46, 2.2, 15, 13);
        circulo(f1, bx + 4, 46, 2.2, 15, 13);
        circulo(f2, bx + 8, 46, 2.2, 15, 13);
      }
    } else if (nome === 'bg_b4') {
      // Bolhas subindo nas poças ácidas
      for (const [px, py] of [[26, 70], [124, 84], [216, 92]]) {
        ponto(f0, px, py, 24);
        circulo(f1, px, py - 3, 1.5, 23, 0);
        ponto(f2, px - 2, py - 6, 23);
        ponto(f2, px + 2, py - 6, 23);
      }
      // Variante com cor restaurada ao usar Brotamento de Vasos (Parte F5)
      const vasos0 = clonarMatriz(f0);
      const vasos1 = clonarMatriz(f1);
      const vasos2 = clonarMatriz(f2);
      for (const vg of [vasos0, vasos1, vasos2]) {
        linha(vg, 0, 28, 95, 22, 22, 2);
        linha(vg, 95, 22, 195, 26, 22, 2);
        linha(vg, 64, 24, 88, 42, 6, 2);
      }
      circulo(vasos1, 70, 24, 2, 5, null);
      circulo(vasos2, 140, 24, 2, 5, null);
      const pngVasos = encodeIndexedPng(limitarCoresFolha(concatenarHorizontal([vasos0, vasos1, vasos2]), 24));
      fs.writeFileSync(path.join(ARTE_DIR, 'bg_b4_vasos.png'), pngVasos);
      resumo.push({ arquivo: 'bg_b4_vasos.png', quadros: 3, bytes: pngVasos.length });
    } else if (nome === 'bg_t1') {
      // Gotas verde-água e hemácias fluindo na corrente
      for (const [dx, dy] of [[96, 48], [134, 42], [164, 36]]) {
        circulo(f1, dx + 5, dy + 1, 2.2, 21, 19);
        circulo(f2, dx + 10, dy + 2, 2.2, 21, 19);
      }
    } else if (nome === 'bg_t2') {
      // Partículas luminosas subindo junto ao feixe
      for (let i = 0; i < 6; i++) {
        const px = 140 + (i % 3) * 10;
        const py = 42 - i * 6;
        ponto(f0, px, py, 24);
        ponto(f1, px, py - 3, 21);
        ponto(f2, px, py - 6, 24);
      }
    } else if (nome === 'bg_t3') {
      // Cintilação de brotos imunes no amanhecer
      for (const [bx, by] of [[30, 62], [86, 56], [150, 52], [210, 60]]) {
        ponto(f1, bx, by, 24);
        circulo(f2, bx, by, 1.6, 21, null);
      }
    } else if (nome === 'bg_t4') {
      // Trens de fosfato dourado correndo pelos trilhos de sinalização
      const trilho = [[24, 14], [52, 14], [78, 22], [112, 30], [148, 30], [196, 16]];
      trilho.forEach(([tx, ty], i) => {
        circulo(i % 3 === 0 ? f0 : i % 3 === 1 ? f1 : f2, tx, ty, 2.3, 24, 23);
      });
    }

    const tira = limitarCoresFolha(concatenarHorizontal([f0, f1, f2]), 24);
    const png = encodeIndexedPng(tira);
    fs.writeFileSync(path.join(ARTE_DIR, `${nome}.png`), png);
    resumo.push({ arquivo: `${nome}.png`, quadros: 3, bytes: png.length });
  }
  return resumo;
}

// 3. Constrói sequências de 6 quadros (384x64) para TODOS os golpes e ataques (Parte F7)
function gerarFolhasEfeitos() {
  const efeitos = [
    'sinal', 'freio', 'apoptose', 'telomerase', 'vasos',
    'pdl1', 'warburg', 'plasticidade', 'invasao', 'necrose',
    'inimigo_fisico', 'inimigo_nk', 'inimigo_t', 'inimigo_ambiente',
    'inimigo_quimio', 'inimigo_radio', 'inimigo_alvo', 'critico'
  ];
  const resumo = [];

  for (const id of efeitos) {
    const quadros = [];
    for (let q = 0; q < 6; q++) {
      let g = novaMatriz(64, 64, -1);
      const p = q / 5; // 0..1

      if (id === 'sinal') {
        // Anéis concêntricos de sinalização autócrina
        anel(g, 32, 32, 6 + q * 4, 2, q % 2 === 0 ? 4 : 5);
        if (q >= 1) anel(g, 32, 32, 3 + (q - 1) * 3.2, 1.5, 24);
        circulo(g, 32, 32, Math.max(1, 5 - q * 0.7), 5, 3);
      } else if (id === 'freio') {
        // Pedal/elo supressor se rompendo com faíscas
        const sep = q < 2 ? 0 : (q - 1) * 4;
        linha(g, 12 - sep * 0.5, 28, 28 - sep, 34, 18, 4);
        linha(g, 36 + sep, 30, 52 + sep * 0.5, 36, 18, 4);
        if (q >= 2) {
          for (let a = 0; a < 6; a++) {
            const ang = (a / 6) * Math.PI * 2 + 0.3;
            ponto(g, 32 + Math.cos(ang) * sep * 1.3, 32 + Math.sin(ang) * sep * 1.3, 23);
          }
        }
      } else if (id === 'apoptose') {
        // Cadeado protetor se fechando sobre caspase
        const arcoY = q < 2 ? 16 - (2 - q) * 3 : 16;
        anel(g, 32, arcoY + 6, 8, 2.5, 23);
        for (let y = 24; y <= 46; y++) {
          for (let x = 20; x <= 44; x++) {
            g[y][x] = (x < 24 || y < 28) ? 5 : 4;
          }
        }
        circulo(g, 32, 35, 3, 0, 24);
        if (q >= 3) anel(g, 32, 34, 16 + (q - 3) * 3, 1.5, 24);
      } else if (id === 'telomerase') {
        // Cromossomo com ponta telomérica crescendo e brilhando
        linha(g, 20, 48, 36, 26, 3, 4);
        linha(g, 44, 48, 28, 26, 3, 4);
        const ext = 2 + q * 2.2;
        linha(g, 36, 26, 36 + ext * 0.6, 26 - ext, 23, 4);
        linha(g, 28, 26, 28 - ext * 0.6, 26 - ext, 23, 4);
        circulo(g, 36 + ext * 0.6, 26 - ext, 2.5, 24, 5);
        circulo(g, 28 - ext * 0.6, 26 - ext, 2.5, 24, 5);
      } else if (id === 'vasos') {
        // Ramo vascular vermelho brotando
        const hV = 10 + q * 7;
        linha(g, 32, 56, 32, 56 - hV, 22, 3);
        if (q >= 2) {
          const rB = (q - 1) * 4;
          linha(g, 32, 40, 32 - rB, 40 - rB * 0.7, 22, 2);
          linha(g, 32, 34, 32 + rB, 34 - rB * 0.7, 22, 2);
        }
        if (q >= 4) {
          circulo(g, 18, 24, 2, 5, null);
          circulo(g, 46, 20, 2, 5, null);
        }
      } else if (id === 'pdl1') {
        // Placa em forma de mão aberta ("PARE") brilhando
        const esc = Math.min(1, 0.6 + q * 0.12);
        circulo(g, 32, 36, 9 * esc, 5, 4);
        for (const dx of [-7, -3, 1, 5]) {
          linha(g, 32 + dx * esc, 30, 32 + dx * esc, 30 - 11 * esc, 5, 2);
        }
        linha(g, 23, 36, 17, 31, 5, 2);
        anel(g, 32, 32, 18 + q * 1.5, 1.5, q % 2 === 0 ? 15 : 24);
      } else if (id === 'warburg') {
        // Chama lilás glicolítica + gotas ácidas amarelas
        const alt = 14 + (q % 3) * 4;
        circulo(g, 32, 36, 11, 3, 2);
        circulo(g, 32, 36 - alt * 0.35, 7, 4, null);
        circulo(g, 32, 36 - alt * 0.65, 4, 5, null);
        // Gotas ácidas caindo
        circulo(g, 18, 20 + q * 6, 2.5, 23, 11);
        circulo(g, 46, 14 + q * 6, 2.5, 23, 11);
      } else if (id === 'plasticidade') {
        // Silhueta pontilhada de estado tolerante reversível
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2 + q * 0.25;
          const r = 16 + Math.sin(q + a) * 2;
          if ((a + q) % 2 === 0) circulo(g, 32 + Math.cos(ang) * r, 32 + Math.sin(ang) * r, 2, 18, null);
        }
        anel(g, 32, 32, 10 - q * 0.6, 1.2, 15);
      } else if (id === 'invasao') {
        // Rede de matriz extracelular sendo rasgada
        for (let i = 14; i <= 50; i += 9) {
          const rasgo = q >= 2 && Math.abs(i - 32) < 10 ? (q - 1) * 3 : 0;
          linha(g, 12, i - rasgo, 52, i + rasgo, 8, 1);
          linha(g, i - rasgo, 12, i + rasgo, 52, 8, 1);
        }
        // Corte diagonal intenso
        const xFim = 12 + q * 8;
        linha(g, 10, 54, xFim, 64 - xFim, 24, 3);
        linha(g, 12, 56, xFim + 2, 66 - xFim, 4, 2);
      } else if (id === 'necrose') {
        // Ruptura escura com choque vermelho
        anel(g, 32, 32, 5 + q * 4.2, 2.5, q < 3 ? 22 : 17);
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          circulo(g, 32 + Math.cos(ang) * (4 + q * 4), 32 + Math.sin(ang) * (4 + q * 4), 2, 16, null);
        }
      } else if (id === 'inimigo_fisico') {
        // Grampos de caderina fechando dos dois lados
        const av = Math.min(16, q * 4);
        for (const yy of [22, 32, 42]) {
          linha(g, 6 + av, yy, 18 + av, yy, 23, 3);
          linha(g, 58 - av, yy, 46 - av, yy, 23, 3);
        }
      } else if (id === 'inimigo_nk') {
        // Anel de perforina + grânulos roxos de granzima entrando pelo poro
        anel(g, 32, 32, 13, 2.5, 12);
        for (let i = 0; i < 4; i++) {
          const gx = 54 - q * 7 - i * 4;
          if (gx > 18) circulo(g, gx, 28 + (i % 2) * 8, 2.8, 4, 2);
        }
      } else if (id === 'inimigo_t') {
        // Mira de antígeno + corte azul de lança TCR
        anel(g, 32, 32, 14, 1.5, 15);
        linha(g, 32, 12, 32, 52, 14, 1);
        linha(g, 12, 32, 52, 32, 14, 1);
        if (q >= 2) linha(g, 54, 10, 54 - (q - 1) * 11, 10 + (q - 1) * 11, 24, 3);
      } else if (id === 'inimigo_ambiente') {
        // Chuva ácida + ondas escuras de pressão/hipóxia
        anel(g, 32, 32, Math.max(4, 24 - q * 3.5), 2, 17);
        for (let i = 0; i < 5; i++) {
          linha(g, 14 + i * 9, 8 + ((q * 8 + i * 7) % 36), 14 + i * 9, 15 + ((q * 8 + i * 7) % 36), 23, 2);
        }
      } else if (id === 'inimigo_quimio') {
        // Gotas verde-água travando o fuso mitótico em X
        linha(g, 18, 18, 46, 46, 21, 3);
        linha(g, 46, 18, 18, 46, 21, 3);
        if (q >= 2) anel(g, 32, 32, 8 + (q % 2) * 2, 2.5, 23);
      } else if (id === 'inimigo_radio') {
        // Feixe vertical de 3 px + quebra de dupla fita
        for (let y = 4; y < 60; y++) {
          linha(g, 31, y, 33, y, q % 2 === 0 ? 24 : 21, 1);
        }
        if (q >= 2) {
          const sep = (q - 1) * 3;
          linha(g, 16 - sep, 26, 28 - sep, 34, 23, 2);
          linha(g, 36 + sep, 30, 48 + sep, 38, 23, 2);
        }
      } else if (id === 'inimigo_alvo') {
        // Chave verde-água encaixando e derrubando cadeado dourado
        const cy = Math.min(34, 14 + q * 5);
        anel(g, 32, cy - 5, 5, 2, 21);
        for (let y = cy; y <= cy + 12; y++) {
          for (let x = 24; x <= 40; x++) g[y][x] = 23;
        }
        ponto(g, 32, cy + 6, 0);
      } else if (id === 'critico') {
        // Cromossomo X se partindo ao meio (Parte F7)
        const sep = q < 2 ? 0 : (q - 1) * 3.5;
        linha(g, 20, 14 - sep * 0.5, 32, 29 - sep * 0.5, 5, 4);
        linha(g, 44, 14 - sep * 0.5, 32, 29 - sep * 0.5, 5, 4);
        linha(g, 32, 35 + sep * 0.5, 20, 50 + sep * 0.5, 4, 4);
        linha(g, 32, 35 + sep * 0.5, 44, 50 + sep * 0.5, 4, 4);
        if (q >= 1) linha(g, 12, 32, 52, 32, 23, 2);
      }

      g = contornarSilhueta(g, 0);
      quadros.push(g);
    }

    const tira = limitarCoresFolha(concatenarHorizontal(quadros), 15);
    const png = encodeIndexedPng(tira);
    fs.writeFileSync(path.join(ARTE_DIR, `fx_${id}.png`), png);
    resumo.push({ arquivo: `fx_${id}.png`, quadros: 6, bytes: png.length });
  }
  return resumo;
}

// 4. Constrói ícones 16x16 (golpes, 14 hallmarks, itens) e folhas 16x16 do Mapa
function desenharIcone16(tipo, idx) {
  let g = novaMatriz(16, 16, -1);
  if (tipo === 'golpe') {
    const cores = [4, 22, 23, 5, 22, 15, 4, 18, 22, 17];
    const c = cores[idx] ?? 4;
    circulo(g, 8, 8, 6, c, 0);
    if (idx === 0) anel(g, 8, 8, 3, 1, 24);                  // sinal
    else if (idx === 1) linha(g, 4, 12, 12, 4, 24, 2);      // freio
    else if (idx === 2) circulo(g, 8, 8, 2.5, 24, 0);       // apoptose
    else if (idx === 3) { linha(g, 5, 12, 11, 4, 23, 2); linha(g, 11, 12, 5, 4, 23, 2); } // telomerase
    else if (idx === 4) { linha(g, 8, 13, 8, 5, 24, 2); linha(g, 8, 8, 12, 4, 24, 1); }   // vasos
    else if (idx === 5) { linha(g, 6, 5, 6, 11, 24, 2); linha(g, 10, 5, 10, 11, 24, 2); } // pdl1
    else if (idx === 6) circulo(g, 8, 7, 3, 23, null);      // warburg
    else if (idx === 7) anel(g, 8, 8, 4, 1, 24);            // plasticidade
    else if (idx === 8) linha(g, 3, 13, 13, 3, 24, 2);      // invasao
    else linha(g, 4, 8, 12, 8, 22, 2);                      // necrose
  } else if (tipo === 'hallmark') {
    const pal = [4, 22, 23, 5, 22, 4, 23, 15, 18, 23, 11, 14, 20, 8];
    const c = pal[idx % pal.length];
    circulo(g, 8, 8, 6.5, c, 0);
    circulo(g, 6, 6, 1.8, 24, null);
    ponto(g, 9, 10, 0);
  } else if (tipo === 'item') {
    if (idx === 0) { // glicose (hexágono energético)
      circulo(g, 8, 8, 6, 23, 0);
      circulo(g, 7, 7, 2.5, 24, null);
    } else if (idx === 1) { // reparo de DNA (dupla hélice azul/creme)
      circulo(g, 8, 8, 6, 14, 0);
      linha(g, 5, 12, 11, 4, 24, 2);
      linha(g, 5, 4, 11, 12, 15, 1);
    } else { // reserva de ATP (cristal verde-água/ouro)
      circulo(g, 8, 8, 6, 20, 0);
      linha(g, 8, 3, 8, 13, 23, 2);
      linha(g, 4, 8, 12, 8, 24, 2);
    }
  }
  return contornarSilhueta(g, 0);
}

function gerarIconesEMapa() {
  const resumo = [];

  const icGolpes = concatenarHorizontal(Array.from({ length: 10 }, (_, i) => desenharIcone16('golpe', i)));
  const bGolpes = encodeIndexedPng(icGolpes);
  fs.writeFileSync(path.join(ARTE_DIR, 'icones_golpes.png'), bGolpes);
  resumo.push({ arquivo: 'icones_golpes.png', quadros: 10, bytes: bGolpes.length });

  const icHall = concatenarHorizontal(Array.from({ length: 14 }, (_, i) => desenharIcone16('hallmark', i)));
  const bHall = encodeIndexedPng(icHall);
  fs.writeFileSync(path.join(ARTE_DIR, 'icones_hallmarks.png'), bHall);
  resumo.push({ arquivo: 'icones_hallmarks.png', quadros: 14, bytes: bHall.length });

  const icItens = concatenarHorizontal(Array.from({ length: 3 }, (_, i) => desenharIcone16('item', i)));
  const bItens = encodeIndexedPng(icItens);
  fs.writeFileSync(path.join(ARTE_DIR, 'icones_itens.png'), bItens);
  resumo.push({ arquivo: 'icones_itens.png', quadros: 3, bytes: bItens.length });

  // Sprites 16x16 do Mapa (10 quadros: est0_0, est0_1, est1_0, est1_1, est2_0, est2_1, npc0, npc1, caf0, caf1)
  const framesMapa = [];
  for (let est = 0; est < 3; est++) {
    for (let f = 0; f < 2; f++) {
      let m = novaMatriz(16, 16, -1);
      const dy = f === 1 ? -1 : 0;
      if (est === 0) {
        circulo(m, 8, 9 + dy, 5.2, 4, 0);
        ponto(m, 6, 8 + dy, 24); ponto(m, 10, 8 + dy, 24);
      } else if (est === 1) {
        circulo(m, 6, 8 + dy, 4, 3, 0);
        circulo(m, 10, 8 + dy, 4, 4, 0);
        circulo(m, 8, 10 + dy, 4.5, 4, 0);
        ponto(m, 7, 9 + dy, 24); ponto(m, 10, 9 + dy, 24);
      } else {
        circulo(m, 8, 9 + dy, 5.8, 3, 0);
        circulo(m, 12, 6 + dy, 2.5, 4, 0);
        linha(m, 4, 11 + dy, 12, 8 + dy, 22, 1);
        ponto(m, 6, 8 + dy, 24); ponto(m, 9, 9 + dy, 23);
      }
      framesMapa.push(m);
    }
  }
  // NPC célula normal (casinha celular rosada com janela-núcleo)
  for (let f = 0; f < 2; f++) {
    let m = novaMatriz(16, 16, -1);
    for (let y = 3 + f; y <= 13; y++) {
      for (let x = 3; x <= 12; x++) m[y][x] = y < 6 ? 9 : 8;
    }
    circulo(m, 8, 9, 2.3, 6, 0);
    ponto(m, 7, 8, 24);
    framesMapa.push(contornarSilhueta(m, 0));
  }
  // Fibroblasto aliado (fuso salmão/dourado)
  for (let f = 0; f < 2; f++) {
    let m = novaMatriz(16, 16, -1);
    linha(m, 3, 12 - f, 12, 4 + f, 8, 3);
    circulo(m, 8, 8, 2, 23, null);
    framesMapa.push(contornarSilhueta(m, 0));
  }
  const bMapaSp = encodeIndexedPng(concatenarHorizontal(framesMapa));
  fs.writeFileSync(path.join(ARTE_DIR, 'mapa_sprites.png'), bMapaSp);
  resumo.push({ arquivo: 'mapa_sprites.png', quadros: framesMapa.length, bytes: bMapaSp.length });

  // Azulejos 16x16 do Mapa (10 azulejos: caminho, cripta, colageno, rio0, rio1, estroma, linfonodo, hipoxia, clinica, nodo)
  const tiles = [];
  const fazerTile = (baseCol, detCol, padrao) => {
    const t = novaMatriz(16, 16, baseCol);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (padrao(x, y)) t[y][x] = detCol;
      }
    }
    return t;
  };
  tiles.push(fazerTile(8, 9, (x, y) => (x + y) % 7 === 0));                           // 0: caminho epitelial
  const cripta = fazerTile(7, 6, (x, y) => x === 0 || y === 0);
  circulo(cripta, 8, 8, 5, 0, 6); tiles.push(cripta);                                  // 1: cripta (poço)
  tiles.push(fazerTile(10, 12, (x, y) => x % 4 === 1 && y > 1 && y < 14));             // 2: cerca de colágeno
  tiles.push(fazerTile(6, 22, (x, y) => (x + y) % 4 === 0));                           // 3: capilar rio 0
  tiles.push(fazerTile(6, 22, (x, y) => (x + y + 2) % 4 === 0));                       // 4: capilar rio 1
  tiles.push(fazerTile(7, 8, (x, y) => (x * 3 + y * 5) % 11 === 0));                   // 5: estroma
  tiles.push(fazerTile(13, 14, (x, y) => x === 0 || y === 0));                         // 6: linfonodo ladrilho
  tiles.push(fazerTile(16, 17, (x, y) => (x ^ y) % 5 === 0));                          // 7: rocha hipóxica
  tiles.push(fazerTile(24, 21, (x, y) => x === 15 || y === 15));                       // 8: clínica piso claro
  const nodo = fazerTile(1, 3, (x, y) => false);
  anel(nodo, 8, 8, 5.5, 1.8, 23); circulo(nodo, 8, 8, 2.2, 5, null); tiles.push(nodo); // 9: portal da luta

  const bTiles = encodeIndexedPng(concatenarHorizontal(tiles));
  fs.writeFileSync(path.join(ARTE_DIR, 'mapa_tiles.png'), bTiles);
  resumo.push({ arquivo: 'mapa_tiles.png', quadros: tiles.length, bytes: bTiles.length });

  return resumo;
}

function main() {
  fs.mkdirSync(ARTE_DIR, { recursive: true });
  const r1 = gerarFolhasPersonagens();
  const r2 = gerarFolhasCenarios();
  const r3 = gerarFolhasEfeitos();
  const r4 = gerarIconesEMapa();
  const todos = [...r1, ...r2, ...r3, ...r4];
  const totalBytes = todos.reduce((s, x) => s + x.bytes, 0);
  console.log(`Gerados ${todos.length} arquivos PNG de sequências de sprites em ./arte/`);
  console.log(`Peso total da pasta arte/: ${(totalBytes / 1024).toFixed(1)} KB`);
}

main();
