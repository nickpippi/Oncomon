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
    const esperar = ms => new Promise(r => setTimeout(r, Math.max(20, ms * fator)));
    let ultimaMsgAcao = '';

    for (const ev of eventos) {
      if (ev.tipo === 'turno_inicio') {
        opcoes.onProgressoHud?.({ t: ev.turno });
      } else if (ev.tipo === 'golpe_jogador') {
        const nomeExib = opcoes.nomeGolpeJogador?.(ev.golpe) || ev.nome;
        const descExib = opcoes.descGolpeJogador?.(ev.golpe) || '';
        ultimaMsgAcao = descExib
          ? `${luta.E.nome} usou ${nomeExib} — ${descExib}`
          : `${luta.E.nome} usou ${nomeExib}!`;
        opcoes.onTexto?.(ultimaMsgAcao);
        opcoes.onProgressoHud?.({ inst: ev.inst });
        opcoes.onSom?.(`golpe_${ev.golpe}`);
        const alvoFx = ['sinal', 'apoptose', 'telomerase', 'vasos', 'pdl1', 'plasticidade'].includes(ev.golpe)
          ? 'jogador'
          : 'inimigo';
        const promAtk = this.animarAtaquePersonagem('jogador', esperar);
        await esperar(140);
        this.dispararEfeito(ev.golpe, alvoFx, 440);
        await promAtk;
        await esperar(340);
      } else if (ev.tipo === 'cura') {
        opcoes.onSom?.('cura');
        opcoes.onProgressoHud?.({ hpP: ev.hpRestante });
      } else if (ev.tipo === 'item_usado') {
        this.dispararEfeito('telomerase', 'jogador', 380);
        opcoes.onSom?.('item');
        const descIt = opcoes.descItem?.(ev.item, ev.alvo) || '';
        ultimaMsgAcao = descIt
          ? `${luta.E.nome} usou ${ev.nome} — ${descIt}`
          : `Mochila: ${luta.E.nome} usou ${ev.nome}!`;
        opcoes.onTexto?.(ultimaMsgAcao);
        opcoes.onProgressoHud?.({ hpP: ev.hp, inst: ev.inst });
        await esperar(480);
      } else if (ev.tipo === 'golpe_inimigo') {
        const nomeExib = opcoes.nomeGolpeInimigo?.(ev.golpe) || ev.nome;
        const descExib = opcoes.descGolpeInimigo?.(ev.golpe) || '';
        ultimaMsgAcao = descExib
          ? `${luta.C.nome} usou ${nomeExib} — ${descExib}`
          : `${luta.C.nome} usou ${nomeExib}!`;
        opcoes.onTexto?.(ultimaMsgAcao);
        opcoes.onSom?.(`inimigo_${ev.golpe}`);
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
        await esperar(340);
      } else if (ev.tipo === 'erro') {
        opcoes.onSom?.('erro');
        const quemNome = ev.quem === 'jogador' ? luta.E.nome : luta.C.nome;
        const nomeExib = ev.quem === 'jogador'
          ? (opcoes.nomeGolpeJogador?.(ev.golpe) || ev.nome)
          : (opcoes.nomeGolpeInimigo?.(ev.golpe) || ev.nome);
        opcoes.onTexto?.(`${quemNome} usou ${nomeExib} — mas o ataque errou o alvo!`);
        await esperar(420);
      } else if (ev.tipo === 'dano') {
        if (ev.critico) {
          this.dispararEfeito('critico', ev.alvo, 420);
          opcoes.onSom?.('critico');
          if (ultimaMsgAcao) opcoes.onTexto?.(`${ultimaMsgAcao} (Acerto crítico!)`);
        } else {
          opcoes.onSom?.('acerto');
        }
        if (ev.alvo === 'inimigo') {
          this.offsetInimigo.x = 3;
          this.offsetInimigo.piscar = rapido ? 120 : 400;
          opcoes.onProgressoHud?.({ hpE: ev.hpRestante });
        } else {
          this.offsetPlayer.x = -3;
          this.offsetPlayer.piscar = rapido ? 120 : 400;
          opcoes.onProgressoHud?.({ hpP: ev.hpRestante });
        }
        await esperar(420);
        this.offsetInimigo.x = 0;
        this.offsetPlayer.x = 0;
      } else if (ev.tipo === 'sobreviveu_apoptose') {
        opcoes.onSom?.('buff');
        opcoes.onProgressoHud?.({ hpP: 1 });
        opcoes.onTexto?.('Travar Autodestruição segurou o clone com 1 de vida!');
        await esperar(480);
      } else if (ev.tipo === 'efeito_jogador') {
        if (ev.hpRestante !== undefined) opcoes.onProgressoHud?.({ hpP: ev.hpRestante });
        else opcoes.onHud?.();
        if (ev.efeito === 'telomerase' || ev.efeito === 'vasos') {
          opcoes.onSom?.('cura');
        } else if (ev.efeito === 'pdl1_anulado') {
          opcoes.onSom?.('debuff');
          opcoes.onTexto?.('O Sinal de "Pare" está desativado pelo Anti-PD-1 nesta luta!');
          await esperar(400);
        } else if (ev.efeito === 'recuo') {
          opcoes.onSom?.('debuff');
        } else {
          opcoes.onSom?.('buff');
        }
      } else if (ev.tipo === 'efeito_inimigo') {
        if (ev.hpRestante !== undefined) opcoes.onProgressoHud?.({ hpE: ev.hpRestante });
        if (ev.inst !== undefined) opcoes.onProgressoHud?.({ inst: ev.inst });
        opcoes.onHud?.();
        if (ev.efeito === 'cura') {
          opcoes.onSom?.('cura');
        } else if (ev.efeito === 'cura_esgotada') {
          opcoes.onTexto?.(`${luta.C.nome} tentou Multiplicar Tropa, mas o reforço já se esgotou!`);
          await esperar(360);
        } else if (ev.efeito === 'foco' || ev.efeito === 'marca') {
          opcoes.onSom?.('alarme');
        } else if (ev.efeito === 'sela') {
          opcoes.onSom?.('debuff');
        } else if (ev.efeito === 'anulaPdl1') {
          opcoes.onSom?.('debuff');
        } else if (ev.efeito === 'bloqueado_imunidade') {
          opcoes.onSom?.('buff');
          opcoes.onTexto?.('Freio Cortado: imunidade bloqueou a trava!');
          await esperar(340);
        } else if (ev.efeito === 'debuffAtk' || ev.efeito === 'debuffVel' || ev.efeito === 'preso' || ev.efeito === 'poro' || ev.efeito === 'inst_externa') {
          opcoes.onSom?.('debuff');
        }
      } else if (ev.tipo === 'fim_turno_acidose') {
        opcoes.onSom?.('acerto');
        opcoes.onProgressoHud?.({ hpE: ev.hpInimigo });
        opcoes.onTexto?.(`Meio ácido tirou ${ev.valor} de Controle de ${luta.C.nome}.`);
        await esperar(340);
      } else if (ev.tipo === 'fim_turno_nk_mhc') {
        opcoes.onSom?.('inimigo_perforina');
        opcoes.onTexto?.('Sem crachá MHC-I: uma Célula NK patrulheira atacou você!');
        await esperar(360);
      } else if (ev.tipo === 'fim_turno_hipoxia') {
        opcoes.onSom?.('debuff');
        opcoes.onProgressoHud?.({ hpP: ev.hpRestante });
        opcoes.onTexto?.(`Sem oxigênio (hipóxia): −${ev.valor} de vida.`);
        await esperar(340);
      } else if (ev.tipo === 'fim_turno_senescencia') {
        opcoes.onSom?.('debuff');
        opcoes.onProgressoHud?.({ hpP: ev.hpRestante });
        opcoes.onTexto?.(`Desgaste celular (senescência): −${ev.valor} de vida.`);
        await esperar(340);
      } else if (ev.tipo === 'fim_turno_cura_senescentes') {
        opcoes.onProgressoHud?.({ hpP: ev.hpRestante });
      } else if (ev.tipo === 'catastrofe') {
        opcoes.onSom?.('catastrofe');
        this.dispararEfeito('critico', 'jogador', 720);
        opcoes.onHud?.();
        opcoes.onTexto?.('100% de erros no DNA: colapso na divisão (catástrofe mitótica)!');
        await esperar(620);
      } else if (ev.tipo === 'fim_luta') {
        opcoes.onFimAnimacaoStatus?.();
        opcoes.onHud?.();
        if (ev.v) {
          const idChefe = luta.C.id;
          opcoes.onSom?.(`morte_${idChefe}`);
          opcoes.onTexto?.(`${luta.C.nome} perdeu o Controle! O clone escapou.`);
          await this.animarMorte('inimigo', idChefe, rapido ? 520 : 1250);
          opcoes.onSom?.('vitoria');
        } else {
          const tipoMorte = ev.subcausa === 'necrose'
            ? 'necrose'
            : ev.causa === 'catastrofe'
              ? 'catastrofe'
              : 'apoptose';
          opcoes.onSom?.(`morte_${tipoMorte}`);
          if (tipoMorte === 'necrose') {
            opcoes.onTexto?.(`${luta.E.nome} sofreu ruptura por falta de energia (necrose)!`);
          } else if (tipoMorte === 'catastrofe') {
            opcoes.onTexto?.(`${luta.E.nome} colapsou ao dividir cromossomos danificados!`);
          } else {
            opcoes.onTexto?.(`${luta.E.nome} entrou em apoptose e foi contida pelo corpo!`);
          }
          await this.animarMorte('jogador', tipoMorte, rapido ? 580 : 1400);
          opcoes.onSom?.('derrota');
        }
      }
    }
    opcoes.onFimAnimacaoStatus?.();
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
    if (this.morte?.alvo === 'inimigo') {
      this.desenharMorteChefe(`chefe_${idChefe}`, this.morte.estilo, this.morte.p, 144, 22);
    } else if (!this.inimigoMorto) {
      const qInim = this.quadroAtaqueInimigo !== null ? this.quadroAtaqueInimigo : tickIdle4;
      let mostrarInim = true;
      if (this.offsetInimigo.piscar > 0) {
        this.offsetInimigo.piscar = Math.max(0, this.offsetInimigo.piscar - 16);
        mostrarInim = Math.floor(agora / 120) % 2 === 0;
      }
      if (mostrarInim) {
        this.desenharSpriteFolha(`chefe_${idChefe}`, qInim, 144 + this.offsetInimigo.x, 22, 64, 64, 64, 64);
      }
    }

    // Fibroblasto aliado ao lado do clone
    if (luta.run.tracos?.includes('caf')) {
      this.desenharSpriteFolha('mapa_sprites', 14 + tickIdle2, 6, 88, 22, 22, 24, 24);
    }

    // Clone do jogador apoiado na plataforma oval esquerda (x=28, y=50)
    const idEst = ESTAGIOS_ID[luta.run.est] || 'displasica';
    if (this.morte?.alvo === 'jogador') {
      this.desenharMorteClone(`clone_${idEst}_costas`, this.morte.estilo, this.morte.p, 28, 50);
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
    } else if (idChefe === 't1') {
      // Quimioterapia: bolsa sentinela escorre/derrete em gotas verde-água até a plataforma
      for (let sx = 0; sx < 64; sx += 4) {
        const atrasoGota = ((sx * 7) % 16) / 45;
        const q = Math.max(0, Math.min(1, (p - atrasoGota) / (1 - atrasoGota)));
        const escorreY = Math.round(q * q * 46);
        const alt = Math.max(0, 64 - escorreY);
        if (alt > 0) {
          c.globalAlpha = Math.max(0, 1 - q * 0.75);
          c.drawImage(src, sx, 0, 4, 64, dx + sx, dy + escorreY, 4, alt);
        }
      }
      c.globalAlpha = Math.max(0, 1 - p * 0.7);
      c.fillStyle = '#7FE0CC';
      const largPoca = Math.round(14 + p * 36);
      c.fillRect(Math.round(dx + 32 - largPoca / 2), dy + 59, largPoca, 3);
      for (let i = 0; i < 7; i++) {
        const gx = dx + 14 + i * 6;
        const gy = dy + 20 + Math.round(((p * 2 + i * 0.17) % 1) * 38);
        c.fillRect(gx, gy, 2, 3);
      }
    } else if (idChefe === 't2') {
      // Radioterapia: portal colapsa para o centro com feixe convergente e centelha final
      if (p < 0.82) {
        const q = p / 0.82;
        const esc = Math.max(0.06, 1 - q * q);
        const w = Math.max(2, Math.round(64 * esc));
        const h = Math.max(2, Math.round(64 * esc));
        const treme = (Math.floor(p * 40) % 2 === 0 ? 2 : -2) * (1 - q);
        c.globalAlpha = 1 - q * 0.4;
        c.drawImage(src, Math.round(dx + 32 - w / 2 + treme), Math.round(dy + 32 - h / 2), w, h);
      } else {
        const q = (p - 0.82) / 0.18;
        const tam = Math.round((1 - q) * 18);
        c.fillStyle = '#FFF7E6';
        c.fillRect(dx + 32 - tam, dy + 31, tam * 2, 2);
        c.fillRect(dx + 31, dy + 32 - tam, 2, tam * 2);
      }
    } else if (idChefe === 't3') {
      // Imunoterapia: anticorpo Y se desacopla em 3 ramos que viram partículas cintilantes
      const partes = [
        [0, 0, 32, 34, -1, -1],
        [32, 0, 32, 34, 1, -1],
        [16, 34, 32, 30, 0, 1]
      ];
      for (const [sx, sy, sw, sh, vx, vy] of partes) {
        c.globalAlpha = Math.max(0, 1 - p * 1.15);
        c.drawImage(src, sx, sy, sw, sh, Math.round(dx + sx + vx * p * 16), Math.round(dy + sy + vy * p * 12), sw, sh);
      }
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2;
        const r = 6 + p * 26;
        const px = Math.round(dx + 32 + Math.cos(ang) * r);
        const py = Math.round(dy + 30 + Math.sin(ang) * r - p * 10);
        c.globalAlpha = Math.max(0, 1 - p);
        c.fillStyle = i % 2 === 0 ? '#7FE0CC' : '#8EC5F2';
        c.fillRect(px, py, 2, 2);
      }
    } else {
      // Terapia-Alvo (t4): chave geométrica se parte em mosaico 8x8 que voa radialmente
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
