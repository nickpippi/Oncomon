// Renderizador pixel-art em <canvas> (buffer 720x480 = 3x escala inteira de 240x160).
// Textos e barras de HUD ficam em HTML nativo sobreposto (#palco-hud) para nitidez perfeita.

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
  ...Object.fromEntries(['colon', 'pulmao', 'pele'].flatMap(t => ['frente', 'costas'].map(l => [`clone_${t}_${l}`, `./arte/sp_clone_${t}_${l}.png`]))),
  macrofago_m1: './arte/sp_macrofago_m1.png',
  macrofago_tam: './arte/sp_macrofago_tam.png',
  parp: './arte/sp_parp.png',

  // Folhas de 6 quadros 64x64 (384x64)
  ...Object.fromEntries(['b1', 'b2', 'b3', 'b4', 'b5', 'b6'].map(b => [`morte_${b}`, `./arte/sp_morte_${b}.png`])),
  apoptose_clone: './arte/sp_apoptose_clone.png',
  evolucao_insitu: './arte/sp_evolucao_insitu.png',
  evolucao_metastatico: './arte/sp_evolucao_metastatico.png',

  // Tratamentos: aliados na cena do cuidado
  chefe_t1: './arte/sp_chefe_t1.png',
  chefe_t2: './arte/sp_chefe_t2.png',
  chefe_t3: './arte/sp_chefe_t3.png',
  chefe_t4: './arte/sp_chefe_t4.png',

  // Cenários animados (3 quadros 240x112 = 720x112)
  bg_b1: './arte/bg_b1.png',
  bg_b2: './arte/bg_b2.png',
  bg_b3: './arte/bg_b3.png',
  bg_b4: './arte/bg_b4.png',
  bg_b4_vasos: './arte/bg_b4_vasos.png',
  bg_b5: './arte/bg_b5.png',
  bg_b6: './arte/bg_b6.png',
  bg_vaso: './arte/bg_vaso.png',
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
  // usados quando um tratamento age na cena do cuidado
  fx_inimigo_quimio: './arte/fx_inimigo_quimio.png',
  fx_inimigo_radio: './arte/fx_inimigo_radio.png',
  fx_inimigo_alvo: './arte/fx_inimigo_alvo.png',
  fx_critico: './arte/fx_critico.png',

  // Mapa elaborado (16 azulejos 16x16 e 16 sprites 24x24)
  mapa_sprites: './arte/mapa_sprites.png',
  mapa_tiles: './arte/mapa_tiles.png'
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
const GRADE_MAPA = (() => {
  // Índices de mapa_tiles.png:
  // 0=jardim epitelial, 1=estrada pavimentada, 2=poço/cripta, 3=cerca colágeno,
  // 4/5=rio capilar, 6=ponte, 7=estroma âmbar, 8=mosaico linfonodo, 9=pilar cristal,
  // 10=rocha hipóxica, 11=poça ácida, 12=piso clínica, 13=planta clínica
  const g = [];
  for (let y = 0; y < MAPA_H; y++) {
    const row = [];
    for (let x = 0; x < 15; x++) {
      if (y <= 2) {
        row.push((x === 2 || x === 12) && y === 1 ? 13 : 12);
      } else if (y <= 6) {
        row.push((x === 1 || x === 13) ? 9 : 8);
      } else if (y === 8) {
        row.push(4); // rio capilar atravessando o mapa!
      } else if (y <= 11) {
        row.push((x === 2 || x === 12) && y === 10 ? 11 : 10);
      } else if (y <= 14) {
        row.push((x === 2 || x === 12) && y === 13 ? 9 : 8);
      } else if (y <= 17) {
        row.push((x === 0 || x === 14) ? 3 : 7);
      } else {
        if (x === 0 || x === 14) row.push(3);
        else if ((x === 2 || x === 12) && y === 20) row.push(2);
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
})();

// Andar no mapa: busca em largura sobre azulejos livres
const BLOQUEADOS = new Set([2, 3, 4, 5, 9, 11, 13]);
const livreNoMapa = (x, y, yMin) => x >= 0 && x < 15 && y >= yMin && y < MAPA_H
  && !BLOQUEADOS.has(GRADE_MAPA[y][x]) && !NPCS_MAPA.some(n => n.x === x && n.y === y);

export function caminhoNoMapa(de, para, yMin = 0) {
  if (!livreNoMapa(para.x, para.y, yMin)) return null;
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
      if (veio.has(chave(b.x, b.y)) || !livreNoMapa(b.x, b.y, yMin)) continue;
      veio.set(chave(b.x, b.y), a);
      fila.push(b);
    }
  }
  return null;
}

const SPRITE_ALIADO = { quimio: 'chefe_t1', radio: 'chefe_t2', imuno: 'chefe_t3', alvo: 'chefe_t4', parp: 'parp' };
const FX_ALIADO = { quimio: 'inimigo_quimio', radio: 'inimigo_radio', imuno: 'inimigo_t', alvo: 'inimigo_alvo', parp: 'inimigo_alvo', antivegf: 'vasos', ferroptose: 'critico', cirurgia: 'inimigo_fisico', pausa: 'telomerase' };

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
    const doTecido = `clone_${tecido}_${lado}`;
    return est === 0 && tecido && this.imgs[doTecido] ? doTecido : `clone_${ESTAGIOS_ID[est] || 'displasica'}_${lado}`;
  }

  // Só dá para explorar até um azulejo depois da próxima defesa
  andarPara(x, y) {
    if (this.modoCena !== 'mapa') return;
    const no = NOS_MAPA.find(n => n.ci === this.dadosCena.ciAtual) || NOS_MAPA[0];
    const de = this.caminho.length ? this.caminho[0] : { x: Math.round(this.posCloneMapa.x), y: Math.round(this.posCloneMapa.y) };
    const cam = caminhoNoMapa(de, { x, y }, Math.max(0, no.y - 1));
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

  async reproduzirEventosTurno(eventos, luta, opcoes = {}) {
    const rapido = opcoes.velocidade2x || reduzMovimento();
    const fator = rapido ? 0.25 : 1;
    const fatorLeitura = rapido ? 0.45 : 1;
    const esperar = ms => new Promise(r => setTimeout(r, Math.max(20, ms * fator)));
    const ler = ms => new Promise(r => setTimeout(r, Math.max(80, ms * fatorLeitura)));
    // Narração estilo Pokémon: a UI devolve o texto de cada evento (ou null para não narrar)
    const narrar = async (ev, ms = 820) => {
      const texto = opcoes.textoDe?.(ev);
      if (!texto) return false;
      opcoes.onTexto?.(texto);
      await ler(ms);
      return true;
    };
    const mapaFx = {
      fisico: 'inimigo_fisico',
      nk: 'inimigo_nk',
      t: 'inimigo_t',
      ambiente: 'inimigo_ambiente',
      quimio: 'inimigo_quimio',
      radio: 'inimigo_radio',
      alvo: 'inimigo_alvo'
    };

    for (const ev of eventos) {
      if (ev.tipo === 'golpe_jogador') {
        const texto = opcoes.textoDe?.(ev);
        if (texto) opcoes.onTexto?.(texto);
        const alvoFx = ['sinal', 'apoptose', 'telomerase', 'vasos', 'pdl1', 'plasticidade'].includes(ev.golpe)
          ? 'jogador'
          : 'inimigo';
        await ler(380);
        const promAtk = this.animarAtaquePersonagem('jogador', esperar);
        await esperar(140);
        opcoes.onSom?.(`golpe_${ev.golpe}`);
        this.dispararEfeito(ev.golpe, alvoFx, 440);
        await promAtk;
        await ler(620);
      } else if (ev.tipo === 'item_usado') {
        const texto = opcoes.textoDe?.(ev);
        if (texto) opcoes.onTexto?.(texto);
        this.dispararEfeito('telomerase', 'jogador', 380);
        opcoes.onSom?.('item');
        opcoes.onHud?.();
        await ler(1000);
      } else if (ev.tipo === 'golpe_inimigo') {
        const texto = opcoes.textoDe?.(ev);
        if (texto) opcoes.onTexto?.(texto);
        await ler(380);
        const promAtk = this.animarAtaquePersonagem('inimigo', esperar);
        await esperar(140);
        opcoes.onSom?.(`inimigo_${ev.golpe}`);
        this.dispararEfeito(mapaFx[ev.classe] || 'inimigo_fisico', 'jogador', 440);
        await promAtk;
        await ler(620);
      } else if (ev.tipo === 'erro') {
        opcoes.onSom?.('erro');
        await narrar(ev, 700);
      } else if (ev.tipo === 'dano') {
        if (ev.critico) {
          this.dispararEfeito('critico', ev.alvo, 420);
          opcoes.onSom?.('critico');
        } else {
          opcoes.onSom?.('acerto');
        }
        if (ev.alvo === 'inimigo') {
          this.offsetInimigo.x = 3;
          this.offsetInimigo.piscar = rapido ? 120 : 400;
        } else {
          this.offsetPlayer.x = -3;
          this.offsetPlayer.piscar = rapido ? 120 : 400;
        }
        opcoes.onHud?.();
        await esperar(400);
        this.offsetInimigo.x = 0;
        this.offsetPlayer.x = 0;
        await narrar(ev, 650);
      } else if (ev.tipo === 'sobreviveu_apoptose') {
        opcoes.onSom?.('buff');
        opcoes.onHud?.();
        await narrar(ev, 900);
      } else if (ev.tipo === 'efeito_jogador') {
        opcoes.onHud?.();
        if (ev.efeito === 'telomerase' || ev.efeito === 'vasos') {
          opcoes.onSom?.('cura');
        } else if (ev.efeito === 'pdl1_anulado' || (ev.efeito === 'sobrevive' && ev.jaUsado)) {
          opcoes.onSom?.('debuff');
        } else if (ev.efeito !== 'recuo') {
          opcoes.onSom?.('buff');
        }
        await narrar(ev);
      } else if (ev.tipo === 'efeito_inimigo') {
        opcoes.onHud?.();
        if (ev.efeito === 'cura') {
          opcoes.onSom?.('cura');
        } else if (['foco', 'marca', 'potencializado'].includes(ev.efeito)) {
          opcoes.onSom?.('alarme');
        } else if (ev.efeito === 'bloqueado_imunidade') {
          opcoes.onSom?.('buff');
        } else if (ev.efeito !== 'cura_esgotada') {
          opcoes.onSom?.('debuff');
        }
        await narrar(ev);
      } else if (ev.tipo === 'fim_turno_nk_mhc') {
        opcoes.onSom?.('inimigo_perforina');
        this.dispararEfeito('inimigo_nk', 'jogador', 440);
        await narrar(ev, 800);
      } else if (ev.tipo.startsWith('fim_turno_')) {
        opcoes.onHud?.();
        await narrar(ev, 700);
      } else if (ev.tipo === 'catastrofe') {
        opcoes.onSom?.('catastrofe');
        this.dispararEfeito('critico', 'jogador', 800);
        opcoes.onHud?.();
        opcoes.onTexto?.(opcoes.textoDe?.(ev) || '100% de erros no DNA: colapso na divisão!');
        await esperar(850);
      }
    }
    opcoes.onHud?.();
  }

  // ==================== ANIMAÇÕES DE MORTE ====================
  // alvo: 'inimigo' (tipo = id do chefe) | 'jogador' (tipo = 'apoptose' | 'necrose')
  animarMorte(alvo, tipo, opcoes = {}) {
    const semMov = reduzMovimento();
    const dur = semMov ? 700 : opcoes.velocidade2x ? 1200 : 2000;
    this.morte = { alvo, tipo, inicio: performance.now(), dur };
    if (alvo === 'inimigo') {
      this.offsetInimigo = { x: 0, y: 0, piscar: 0 };
    } else {
      this.offsetPlayer = { x: 0, y: 0, piscar: 0 };
    }
    opcoes.onSom?.(`morte_${tipo}`);
    return new Promise(resolve => {
      setTimeout(() => {
        if (alvo === 'inimigo') this.inimigoMorto = tipo;
        else this.jogadorMorto = tipo;
        this.morte = null;
        resolve();
      }, dur + 60);
    });
  }

  progressoMorte(alvo, agora) {
    if (this.morte && this.morte.alvo === alvo) {
      return Math.min(1, (agora - this.morte.inicio) / this.morte.dur);
    }
    return null;
  }

  // Copia 1 quadro do sprite para o canvas auxiliar 64x64 (opcionalmente tingido)
  prepararQuadro(chave, quadro = 0, cor = null, intensidade = 0) {
    const img = this.imgs[chave];
    if (!img || !this.offCtx) return null;
    const o = this.offCtx;
    const totalQuadros = Math.max(1, Math.floor(img.width / 64));
    const q = ((quadro % totalQuadros) + totalQuadros) % totalQuadros;
    o.globalCompositeOperation = 'source-over';
    o.globalAlpha = 1;
    o.clearRect(0, 0, 64, 64);
    o.drawImage(img, q * 64, 0, 64, 64, 0, 0, 64, 64);
    if (cor && intensidade > 0) {
      o.globalCompositeOperation = 'source-atop';
      o.globalAlpha = Math.min(1, intensidade);
      o.fillStyle = cor;
      o.fillRect(0, 0, 64, 64);
      o.globalCompositeOperation = 'source-over';
      o.globalAlpha = 1;
    }
    return this.off;
  }

  circuloPixel(cx, cy, r, cor) {
    const c = this.ctx;
    c.fillStyle = cor;
    const rr = Math.max(1, Math.round(r));
    for (let dy = -rr; dy <= rr; dy++) {
      const meia = Math.round(Math.sqrt(rr * rr - dy * dy));
      c.fillRect(Math.round(cx - meia), Math.round(cy + dy), meia * 2 || 1, 1);
    }
  }

  desenharMorteChefe(idChefe, p, x, y) {
    const c = this.ctx;
    const h = i => {
      const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    const chave = `chefe_${idChefe}`;
    const ease = t => t * t;

    if (idChefe === 'b1') {
      // Barreira Epitelial: a parede de células desmorona em blocos
      const flash = p < 0.15 ? (1 - p / 0.15) * 0.7 : 0;
      const src = this.prepararQuadro(chave, 0, '#FFF7E6', flash);
      if (!src) return;
      const tremor = p < 0.2 ? Math.round(Math.sin(p * 220) * 2) : 0;
      for (let by = 0; by < 8; by++) {
        for (let bx = 0; bx < 8; bx++) {
          const i = by * 8 + bx;
          const atraso = 0.15 + (7 - by) * 0.05 + h(i) * 0.25;
          const t = Math.max(0, Math.min(1, (p - atraso) / 0.45));
          if (t >= 1) continue;
          c.globalAlpha = 1 - t * 0.9;
          c.drawImage(src, bx * 8, by * 8, 8, 8, x + bx * 8 + tremor + Math.round((h(i + 9) - 0.5) * 10 * t), y + by * 8 + Math.round(ease(t) * 70), 8, 8);
        }
      }
      c.globalAlpha = 1;
    } else if (idChefe === 'b2') {
      // Célula NK: dissolve em faíscas que sobem
      const src = this.prepararQuadro(chave, 0, '#BFF6FF', p * 0.6);
      if (!src) return;
      for (let by = 0; by < 16; by++) {
        for (let bx = 0; bx < 16; bx++) {
          const i = by * 16 + bx;
          const limiar = h(i) * 0.75;
          if (p < limiar) {
            c.drawImage(src, bx * 4, by * 4, 4, 4, x + bx * 4, y + by * 4, 4, 4);
          } else {
            const t = Math.min(1, (p - limiar) / 0.25);
            if (t < 1 && h(i + 3) > 0.55) {
              c.globalAlpha = 1 - t;
              c.fillStyle = h(i + 5) > 0.5 ? '#BFF6FF' : '#FFF7E6';
              c.fillRect(Math.round(x + bx * 4 + 1 + Math.sin(i + t * 6) * 3), Math.round(y + by * 4 - t * 22), 2, 2);
              c.globalAlpha = 1;
            }
          }
        }
      }
    } else if (idChefe === 'b3') {
      // Linfócito T: exausto, murcha e achata até sumir
      const src = this.prepararQuadro(chave, 0, '#6B6B80', Math.min(0.75, p * 1.1));
      if (!src) return;
      const e = ease(p);
      const alt = Math.max(2, Math.round(64 * (1 - e * 0.94)));
      const larg = Math.round(64 * (1 + e * 0.45));
      c.globalAlpha = p > 0.75 ? 1 - (p - 0.75) / 0.25 : 1;
      c.drawImage(src, 0, 0, 64, 64, x + 32 - larg / 2, y + 64 - alt, larg, alt);
      c.globalAlpha = 1;
      if (p > 0.55) {
        const t = (p - 0.55) / 0.45;
        c.fillStyle = '#C7BDC9';
        for (let i = 0; i < 6; i++) {
          c.globalAlpha = Math.max(0, 1 - t);
          c.fillRect(Math.round(x + 8 + i * 9 + (i % 2 ? t * 6 : -t * 6)), Math.round(y + 60 - t * 10 - (i % 3) * 2), 3, 2);
        }
        c.globalAlpha = 1;
      }
    } else if (idChefe === 'b4') {
      // Zona de Hipóxia: a névoa se desfaz em ondas e bolhas de oxigênio sobem
      const src = this.prepararQuadro(chave, 0, '#8EC5F2', p * 0.5);
      if (!src) return;
      c.globalAlpha = Math.max(0, 1 - p * 1.1);
      for (let row = 0; row < 32; row++) {
        const off = Math.round(Math.sin(row * 0.55 + p * 22) * p * 16);
        c.drawImage(src, 0, row * 2, 64, 2, x + off, y + row * 2, 64, 2);
      }
      c.globalAlpha = 1;
      for (let i = 0; i < 10; i++) {
        const t = (p * 1.3 + h(i)) % 1;
        const bx = x + 6 + h(i + 2) * 52;
        const byy = y + 64 - t * 70;
        c.globalAlpha = Math.max(0, 1 - t) * Math.min(1, p * 3);
        c.strokeStyle = '#FFF7E6';
        c.lineWidth = 1;
        c.strokeRect(Math.round(bx), Math.round(byy), 3, 3);
      }
      c.globalAlpha = 1;
    } else if (idChefe === 't1') {
      // Quimioterapia: o remédio escorre e pinga até acabar
      const src = this.prepararQuadro(chave, 0, '#7CD14A', Math.min(0.7, p * 1.4));
      if (!src) return;
      for (let col = 0; col < 32; col++) {
        const atraso = h(col) * 0.45;
        const t = Math.max(0, Math.min(1, (p - atraso) / 0.5));
        if (t >= 1) continue;
        const dy = Math.round(ease(t) * 64);
        c.globalAlpha = 1 - t;
        c.drawImage(src, col * 2, 0, 2, 64, x + col * 2, y + dy, 2, 64);
        if (t > 0.05) {
          c.fillStyle = '#7CD14A';
          c.fillRect(x + col * 2, Math.round(y + 64 + dy + t * 10), 2, 3);
        }
      }
      c.globalAlpha = 1;
    } else if (idChefe === 't2') {
      // Radioterapia: o feixe "desliga" como uma TV antiga
      if (p < 0.2) {
        const src = this.prepararQuadro(chave, 0, '#FFFFFF', p / 0.2);
        if (src) c.drawImage(src, 0, 0, 64, 64, x, y, 64, 64);
      } else if (p < 0.55) {
        const src = this.prepararQuadro(chave, 0, '#FFFFFF', 0.85);
        const alt = Math.max(2, Math.round(64 * (1 - (p - 0.2) / 0.35)));
        if (src) c.drawImage(src, 0, 0, 64, 64, x, y + 32 - alt / 2, 64, alt);
      } else if (p < 0.85) {
        const larg = Math.max(2, Math.round(70 * (1 - (p - 0.55) / 0.3)));
        c.fillStyle = '#FFFFFF';
        c.fillRect(Math.round(x + 32 - larg / 2), y + 31, larg, 2);
      } else {
        c.globalAlpha = 1 - (p - 0.85) / 0.15;
        c.fillStyle = '#FFFFFF';
        c.fillRect(x + 31, y + 31, 2, 2);
        c.globalAlpha = 1;
      }
    } else if (idChefe === 't3') {
      // Imunoterapia: o anticorpo estilhaça em pedaços
      const flash = p < 0.12 ? p / 0.12 : Math.max(0, 0.6 - (p - 0.12) * 2);
      const src = this.prepararQuadro(chave, 0, '#FFF7E6', flash);
      if (!src) return;
      const t = Math.max(0, (p - 0.12) / 0.88);
      for (let by = 0; by < 8; by++) {
        for (let bx = 0; bx < 8; bx++) {
          const i = by * 8 + bx;
          const vx = ((bx - 3.5) / 3.5) * (22 + h(i) * 34);
          const vy = ((by - 3.5) / 3.5) * (18 + h(i + 7) * 26) - 14;
          const px = x + bx * 8 + vx * t;
          const py = y + by * 8 + vy * t + 46 * t * t;
          c.globalAlpha = Math.max(0, 1 - t * 1.1);
          const tam = Math.max(2, Math.round(8 * (1 - t * 0.5)));
          c.drawImage(src, bx * 8, by * 8, 8, 8, Math.round(px), Math.round(py), tam, tam);
        }
      }
      c.globalAlpha = 1;
    } else if (idChefe === 't4') {
      // Terapia-Alvo: a chave molecular gira, encolhe e some num brilho
      const src = this.prepararQuadro(chave, 0, '#F6D84A', Math.min(0.6, p));
      if (!src) return;
      if (p < 0.88) {
        const esc = Math.max(0.02, 1 - ease(p / 0.88));
        c.save();
        c.translate(x + 32, y + 32);
        c.rotate(ease(p) * Math.PI * 10);
        c.drawImage(src, 0, 0, 64, 64, -32 * esc, -32 * esc, 64 * esc, 64 * esc);
        c.restore();
      }
      if (p > 0.8) {
        const t = (p - 0.8) / 0.2;
        c.fillStyle = '#F6D84A';
        c.globalAlpha = 1 - t;
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          c.fillRect(Math.round(x + 32 + Math.cos(ang) * t * 26), Math.round(y + 32 + Math.sin(ang) * t * 26), 2, 2);
        }
        c.globalAlpha = 1;
      }
    } else {
      const src = this.prepararQuadro(chave, 0);
      if (!src) return;
      c.globalAlpha = 1 - p;
      c.drawImage(src, 0, 0, 64, 64, x, y, 64, 64);
      c.globalAlpha = 1;
    }
  }

  desenharMorteClone(chave, tipo, p, x, y, tam = 66) {
    const c = this.ctx;
    const cx = x + tam / 2;
    const cy = y + tam / 2 + 4;
    const h = i => {
      const v = Math.sin(i * 91.7 + 17.3) * 43758.5453;
      return v - Math.floor(v);
    };

    if (tipo === 'necrose') {
      // Necrose: a célula incha e se rompe, derramando o conteúdo
      if (p < 0.6) {
        const t = p / 0.6;
        const src = this.prepararQuadro(chave, 0, '#E8483F', t * 0.45);
        if (!src) return;
        const esc = 1 + t * 0.35 + Math.sin(t * 40) * 0.02 * t;
        c.drawImage(src, 0, 0, 64, 64, cx - (tam * esc) / 2, cy - 4 - (tam * esc) / 2, tam * esc, tam * esc);
      } else {
        const t = (p - 0.6) / 0.4;
        c.globalAlpha = 0.75;
        this.circuloPixel(cx, y + tam - 6, 10 + t * 10, '#5C1A4A');
        c.globalAlpha = 1;
        for (let i = 0; i < 16; i++) {
          const ang = h(i) * Math.PI * 2;
          const dist = t * (18 + h(i + 4) * 22);
          c.globalAlpha = Math.max(0.25, 1 - t);
          c.fillStyle = i % 2 ? '#E0559A' : '#F6D84A';
          c.fillRect(Math.round(cx + Math.cos(ang) * dist), Math.round(cy + Math.sin(ang) * dist * 0.7 + t * t * 12), 2, 2);
        }
        c.globalAlpha = 1;
      }
      return;
    }

    // Apoptose (morte celular programada): encolhe, forma "bolhas" na membrana e
    // se fragmenta em pequenos corpos apoptóticos, sem derramar o conteúdo.
    if (p < 0.3) {
      const t = p / 0.3;
      const src = this.prepararQuadro(chave, 0, '#3A2050', t * 0.35);
      if (!src) return;
      const esc = 1 - t * 0.25;
      c.drawImage(src, 0, 0, 64, 64, cx - (tam * esc) / 2, cy - 4 - (tam * esc) / 2, tam * esc, tam * esc);
    } else if (p < 0.68) {
      const t = (p - 0.3) / 0.38;
      const src = this.prepararQuadro(chave, 0, '#3A2050', 0.35 + t * 0.2);
      if (!src) return;
      const sx = 0.75 + Math.sin(t * 26) * 0.04;
      const sy = 0.75 + Math.cos(t * 26) * 0.04;
      c.drawImage(src, 0, 0, 64, 64, cx - (tam * sx) / 2, cy - 4 - (tam * sy) / 2, tam * sx, tam * sy);
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 2 + 0.4;
        const raio = 18 + t * 8 + Math.sin(t * 18 + i) * 1.5;
        const r = 2 + t * 3 * (0.6 + h(i) * 0.6);
        const bx = cx + Math.cos(ang) * raio;
        const byy = cy - 4 + Math.sin(ang) * raio * 0.85;
        this.circuloPixel(bx, byy, r + 1, '#E0559A');
        this.circuloPixel(bx, byy, r, '#F7A6C8');
      }
    } else {
      const t = (p - 0.68) / 0.32;
      if (t < 0.4) {
        const src = this.prepararQuadro(chave, 0, '#3A2050', 0.6);
        if (src) {
          c.globalAlpha = 1 - t / 0.4;
          c.drawImage(src, 0, 0, 64, 64, cx - tam * 0.37, cy - 4 - tam * 0.37, tam * 0.74, tam * 0.74);
          c.globalAlpha = 1;
        }
      }
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + h(i) * 0.6;
        const dist = 6 + t * (14 + h(i + 2) * 10);
        const r = 3 + h(i + 6) * 2.5;
        const bx = cx + Math.cos(ang) * dist;
        const byy = cy - 2 + Math.sin(ang) * dist * 0.6 + t * 8;
        c.globalAlpha = 1 - t * 0.6;
        this.circuloPixel(bx, byy, r + 1, '#B23A7A');
        this.circuloPixel(bx, byy, r, '#F7A6C8');
        c.fillStyle = '#5C1A4A';
        c.fillRect(Math.round(bx - 1), Math.round(byy - 1), 2, 2);
      }
      c.globalAlpha = 1;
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
      this.desenharCenaClinica(tickIdle4);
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

    // Desenha mapa elaborado 15 x 22 azulejos 16x16
    for (let ty = 0; ty < MAPA_H; ty++) {
      const py = ty * 16 - cy;
      if (py < -16 || py > H) continue;
      for (let tx = 0; tx < 15; tx++) {
        let tileIdx = GRADE_MAPA[ty][tx];
        if (tileIdx === 4 && tickIdle2 === 1) tileIdx = 5; // corrente sanguínea animada
        this.desenharSpriteFolha('mapa_tiles', tileIdx, tx * 16, py, 16, 16, 16, 16);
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
      this.desenharSpriteFolha('mapa_tiles', vencida ? 15 : 14, nx, ny, 16, 16, 16, 16);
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
      this.desenharSpriteFolha('mapa_sprites', 12 + tickIdle2, nx, ny, 24, 24, 24, 24);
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
    this.desenharSpriteFolha('mapa_sprites', est * 4 + qChar, px, py, 24, 24, 24, 24);
  }

  desenharCenaLuta(agora, tickIdle4, tickIdle2, tickBg) {
    const c = this.ctx;
    const luta = this.dadosCena.luta;
    if (!luta) return;

    const idChefe = luta.C.id;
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

    const folha = this.imgs[`morte_${idChefe}`];
    if (folha) { // folha desenhada quadro a quadro; o bloco abaixo fica de reserva
      c.save();
      c.globalAlpha = p > 0.85 ? Math.max(0, (1 - p) / 0.15) : 1;
      this.desenharSpriteFolha(`morte_${idChefe}`, Math.min(5, Math.floor(p * 6)), dx, dy, 64, 64, 64, 64);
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
    const folha = `evolucao_${paraId}`;
    if (this.imgs[folha] && !reduzMovimento() && p < 1) {
      this.desenharSpriteFolha(folha, Math.min(5, Math.floor(p * 6)), W / 2 - 36, H / 2 - 36, 72, 72, 64, 64);
      return;
    }
    const mostrarNovo = reduzMovimento() ? p > 0.5 : (p > 0.78 || (p > 0.25 && Math.sin(dec * 0.015) > 0));
    const chave = mostrarNovo ? `clone_${paraId}_frente` : this.chaveClone(ESTAGIOS_ID.indexOf(deId), 'frente', this.dadosCena.tecido);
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
    this.desenharSpriteFolha(vaso ? 'bg_vaso' : 'bg_b2', vaso ? 0 : tickBg, 0, 12, 240, 112, 240, 112);
    const deriva = vaso && !reduzMovimento() ? tickIdle4 * 2 : 0;
    const chave = this.chaveClone(this.dadosCena.estagio ?? 0, 'costas', this.dadosCena.tecido);
    const esc = enc?.encerrado && !enc.v ? 34 : 66;
    this.desenharSpriteFolha(chave, tickIdle4, 28 + deriva + (66 - esc) / 2, 50 + (66 - esc), esc, esc, 64, 64);
    if (!vaso) {
      const sp = enc?.recrutou ? 'macrofago_tam' : 'macrofago_m1';
      this.desenharSpriteFolha(this.imgs[sp] ? sp : 'chefe_b2', tickIdle4, 144, 22, 64, 64, 64, 64);
    } else if (enc?.log.some(l => l.resposta === 'plaquetas')) {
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
    const estId = ESTAGIOS_ID[this.dadosCena.estagio ?? 2];
    const passo = this.dadosCena.viradaPasso ?? 0;
    const chave = passo === 0 ? `clone_${estId}_costas` : `clone_${estId}_frente`;
    this.desenharSpriteFolha(chave, tickIdle4, W / 2 - 34, 46, 68, 68, 64, 64);
  }

  desenharCenaClinica(tickIdle4 = 0) {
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

    desenharPontos(cl.S, '#E0559A', 'circulo', 0);
    desenharPontos(cl.T, '#8EC5F2', 'losango', 31);
    desenharPontos(cl.R, '#F6D84A', 'quadrado', 67);

    // Tratamento do último ciclo, agora do lado de quem cuida
    const ultima = cl.sequencia[cl.sequencia.length - 1];
    if (ultima) {
      const partes = ultima.split('+');
      partes.forEach((a, i) => {
        const sp = SPRITE_ALIADO[a];
        if (sp) this.desenharSpriteFolha(sp, tickIdle4, 126 + i * 26, 70 - i * 6, 44, 44, 64, 64);
      });
      if (this.cicloVisto !== cl.ciclo) {
        for (const a of partes) this.efeitosAtivos.push({ chave: `fx_${FX_ALIADO[a]}`, x: 36, y: 25, inicio: performance.now(), dur: reduzMovimento() ? 160 : 620 });
      }
    }
    this.cicloVisto = cl.ciclo;

    // Curva dos 6 ciclos na faixa inferior
    c.strokeStyle = '#33264F';
    c.strokeRect(8, 114, 224, 38);
    if (cl.historico.length > 0) {
      const maxCarga = Math.max(100, cl.cargaInicial * 1.2);
      c.strokeStyle = '#7FE0CC';
      c.lineWidth = 2;
      c.beginPath();
      cl.historico.forEach((pt, idx) => {
        const gx = 16 + (idx / cl.ciclosMax) * 208;
        const gy = 147 - Math.min(1, pt.carga / maxCarga) * 28;
        if (idx === 0) c.moveTo(gx, gy);
        else c.lineTo(gx, gy);
      });
      c.stroke();
    }
  }
}
