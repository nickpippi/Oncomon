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
  bg_t1: './arte/bg_t1.png',
  bg_t2: './arte/bg_t2.png',
  bg_t3: './arte/bg_t3.png',
  bg_t4: './arte/bg_t4.png',
  bg_interludio: './arte/bg_interludio.png',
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
  { ci: 4, id: 't1', x: 9, y: 7, nome: 'Quimioterapia' },
  { ci: 5, id: 't2', x: 4, y: 5, nome: 'Radioterapia' },
  { ci: 6, id: 't3', x: 10, y: 3, nome: 'Imunoterapia' },
  { ci: 7, id: 't4', x: 7, y: 1, nome: 'Terapia-Alvo' }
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
  for (let i = 0; i < NOS_MAPA.length - 1; i++) {
    let cx = NOS_MAPA[i].x;
    let cy = NOS_MAPA[i].y;
    const tx = NOS_MAPA[i + 1].x;
    const ty = NOS_MAPA[i + 1].y;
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
    this.alvoCloneMapa = { x: 7, y: 19 };
    this.caminhandoMapa = false;
    this.rafId = null;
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
    this.modoCena = modo;
    this.dadosCena = dados;

    if (modo === 'luta' && dados.luta && mudouModo) {
      this.offsetPlayer = { x: 0, y: 0, piscar: 0 };
      this.offsetInimigo = { x: 0, y: 0, piscar: 0 };
      if (!reduzMovimento() && !dados.velocidade2x) {
        this.animarIris(520);
      }
    } else if (modo === 'mapa') {
      const ci = dados.ciAtual ?? 0;
      const noAlvo = NOS_MAPA.find(n => n.ci === ci) || NOS_MAPA[0];
      const noAnt = NOS_MAPA.find(n => n.ci === Math.max(0, ci - 1)) || noAlvo;
      if (mudouModo) {
        this.posCloneMapa = { x: noAnt.x, y: noAnt.y };
      }
      this.alvoCloneMapa = { x: noAlvo.x, y: noAlvo.y };
    } else if (modo === 'evolucao' && mudouModo) {
      this.evolucaoInicio = performance.now();
    }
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

  async reproduzirEventosTurno(eventos, luta, opcoes = {}) {
    const rapido = opcoes.velocidade2x || reduzMovimento();
    const fator = rapido ? 0.25 : 1;
    const esperar = ms => new Promise(r => setTimeout(r, Math.max(20, ms * fator)));

    for (const ev of eventos) {
      if (ev.tipo === 'golpe_jogador') {
        const nomeExib = opcoes.nomeGolpeJogador?.(ev.golpe) || ev.nome;
        opcoes.onTexto?.(`${luta.E.nome} usou ${nomeExib}!`);
        const alvoFx = ['sinal', 'apoptose', 'telomerase', 'vasos', 'pdl1', 'plasticidade'].includes(ev.golpe)
          ? 'jogador'
          : 'inimigo';
        const promAtk = this.animarAtaquePersonagem('jogador', esperar);
        await esperar(140);
        this.dispararEfeito(ev.golpe, alvoFx, 440);
        await promAtk;
        await esperar(180);
      } else if (ev.tipo === 'item_usado') {
        this.dispararEfeito('telomerase', 'jogador', 380);
        opcoes.onSom?.('cura');
        opcoes.onTexto?.(`Mochila: usou ${ev.nome}!`);
        opcoes.onHud?.();
        await esperar(340);
      } else if (ev.tipo === 'golpe_inimigo') {
        const nomeExib = opcoes.nomeGolpeInimigo?.(ev.golpe) || ev.nome;
        opcoes.onTexto?.(`${luta.C.nome}: ${nomeExib}!`);
        const mapaFx = {
          fisico: 'inimigo_fisico',
          nk: 'inimigo_nk',
          t: 'inimigo_t',
          ambiente: 'inimigo_ambiente',
          quimio: 'inimigo_quimio',
          radio: 'inimigo_radio',
          alvo: 'inimigo_alvo'
        };
        const promAtk = this.animarAtaquePersonagem('inimigo', esperar);
        await esperar(140);
        this.dispararEfeito(mapaFx[ev.classe] || 'inimigo_fisico', 'jogador', 440);
        await promAtk;
        await esperar(160);
      } else if (ev.tipo === 'erro') {
        opcoes.onTexto?.('O ataque errou o alvo!');
        await esperar(260);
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
      } else if (ev.tipo === 'sobreviveu_apoptose') {
        opcoes.onSom?.('buff');
        opcoes.onHud?.();
        opcoes.onTexto?.('Travar Autodestruição segurou o clone com 1 de vida!');
        await esperar(420);
      } else if (ev.tipo === 'efeito_jogador') {
        opcoes.onHud?.();
        if (ev.efeito === 'telomerase' || ev.efeito === 'vasos') {
          opcoes.onSom?.('cura');
        } else if (ev.efeito === 'pdl1_anulado') {
          opcoes.onTexto?.('O Sinal de "Pare" está desativado nesta luta!');
          await esperar(300);
        } else if (ev.efeito !== 'recuo') {
          opcoes.onSom?.('buff');
        }
      } else if (ev.tipo === 'efeito_inimigo') {
        opcoes.onHud?.();
        if (ev.efeito === 'cura') {
          opcoes.onSom?.('cura');
        } else if (ev.efeito === 'sela') {
          opcoes.onSom?.('debuff');
          opcoes.onTexto?.('Último golpe bloqueado por 2 turnos!');
          await esperar(300);
        } else if (ev.efeito === 'anulaPdl1') {
          opcoes.onSom?.('debuff');
          opcoes.onTexto?.('Anti-PD-1 desativou o Sinal de "Pare"!');
          await esperar(300);
        }
      } else if (ev.tipo === 'fim_turno_acidose') {
        opcoes.onHud?.();
        opcoes.onTexto?.(`Acidez tirou ${ev.valor} de Controle.`);
        await esperar(240);
      } else if (ev.tipo === 'fim_turno_hipoxia') {
        opcoes.onHud?.();
        opcoes.onTexto?.(`Sem oxigênio: −${ev.valor} de vida.`);
        await esperar(260);
      } else if (ev.tipo === 'fim_turno_senescencia') {
        opcoes.onHud?.();
        opcoes.onTexto?.(`Desgaste celular: −${ev.valor} de vida.`);
        await esperar(260);
      } else if (ev.tipo === 'fim_turno_cura_senescentes') {
        opcoes.onHud?.();
      } else if (ev.tipo === 'catastrofe') {
        opcoes.onSom?.('catastrofe');
        this.dispararEfeito('critico', 'jogador', 800);
        opcoes.onHud?.();
        opcoes.onTexto?.('100% de erros no DNA: colapso na divisão!');
        await esperar(850);
      }
    }
    opcoes.onHud?.();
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
    } else if (this.modoCena === 'interludio') {
      this.desenharCenaInterludio();
    } else if (this.modoCena === 'virada') {
      this.desenharCenaVirada(tickIdle4);
    } else if (this.modoCena === 'clinico') {
      this.desenharCenaClinica();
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
    const dx = this.alvoCloneMapa.x - this.posCloneMapa.x;
    const dy = this.alvoCloneMapa.y - this.posCloneMapa.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.04) {
      this.caminhandoMapa = true;
      const passo = reduzMovimento() ? 1 : 0.055;
      this.posCloneMapa.x += dx * passo;
      this.posCloneMapa.y += dy * passo;
    } else {
      this.caminhandoMapa = false;
      this.posCloneMapa.x = this.alvoCloneMapa.x;
      this.posCloneMapa.y = this.alvoCloneMapa.y;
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

    // Portais das barreiras e tratamentos (14 = ativo dourado, 15 = vencido verde-água)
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
    c.fillStyle = idChefe.startsWith('t') ? '#0F4D4A' : '#261B3D';
    c.fillRect(0, 118, W, H - 118);
    this.desenharSpriteFolha(chaveBg, tickBg, 0, 12, 240, 112, 240, 112);

    // Adversário bem apoiado sobre a plataforma oval direita (x=144, y=22)
    const qInim = this.quadroAtaqueInimigo !== null ? this.quadroAtaqueInimigo : tickIdle4;
    let mostrarInim = true;
    if (this.offsetInimigo.piscar > 0) {
      this.offsetInimigo.piscar = Math.max(0, this.offsetInimigo.piscar - 16);
      mostrarInim = Math.floor(agora / 200) % 2 === 0;
    }
    if (luta.e.hp <= 0 && this.modoCena === 'luta') c.globalAlpha = 0.25;
    if (mostrarInim) {
      this.desenharSpriteFolha(`chefe_${idChefe}`, qInim, 144 + this.offsetInimigo.x, 22, 64, 64, 64, 64);
    }
    c.globalAlpha = 1;

    // Fibroblasto aliado ao lado do clone
    if (luta.run.tracos?.includes('caf')) {
      this.desenharSpriteFolha('mapa_sprites', 14 + tickIdle2, 6, 88, 22, 22, 24, 24);
    }

    // Clone do jogador apoiado na plataforma oval esquerda (x=28, y=50)
    const idEst = ESTAGIOS_ID[luta.run.est] || 'displasica';
    const qPlay = this.quadroAtaquePlayer !== null ? this.quadroAtaquePlayer : tickIdle4;
    let mostrarPlay = true;
    if (this.offsetPlayer.piscar > 0) {
      this.offsetPlayer.piscar = Math.max(0, this.offsetPlayer.piscar - 16);
      mostrarPlay = Math.floor(agora / 200) % 2 === 0;
    }
    const inst = luta.run.inst;
    const tremeX = (!reduzMovimento() && inst >= 60) ? (Math.floor(agora / 190) % 2 === 0 ? 1 : -1) : 0;

    if (this.modoCena === 'derrota') c.globalAlpha = 0.35;
    else if (luta.p.tol > 0) c.globalAlpha = 0.72;

    if (mostrarPlay) {
      this.desenharSpriteFolha(
        `clone_${idEst}_costas`,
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
    if (p.pd > 0 && !p.pdOff) {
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
    const mostrarNovo = reduzMovimento() ? p > 0.5 : (p > 0.78 || (p > 0.25 && Math.sin(dec * 0.015) > 0));
    const chave = mostrarNovo ? `clone_${paraId}_frente` : `clone_${deId}_frente`;
    this.desenharSpriteFolha(chave, tickIdle4, W / 2 - 36, H / 2 - 36, 72, 72, 64, 64);
  }

  desenharCenaInterludio() {
    this.desenharSpriteFolha('bg_interludio', 0, 0, 24, 240, 112, 240, 112);
  }

  desenharCenaVirada(tickIdle4) {
    const c = this.ctx;
    this.desenharSpriteFolha('bg_clinico', 0, 0, 24, 240, 112, 240, 112);
    c.fillStyle = 'rgba(27, 20, 48, 0.55)';
    c.fillRect(0, 0, W, H);
    const estId = ESTAGIOS_ID[this.dadosCena.estagio ?? 2];
    const passo = this.dadosCena.viradaPasso ?? 0;
    const chave = passo === 0 ? `clone_${estId}_costas` : `clone_${estId}_frente`;
    this.desenharSpriteFolha(chave, tickIdle4, W / 2 - 34, 46, 68, 68, 64, 64);
  }

  desenharCenaClinica() {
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
