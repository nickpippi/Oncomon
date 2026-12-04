// Interface HTML nítida e acessível (linguagem Ensino Médio, dicas contextuais únicas, ícones 24x24).

import { D, usarTecido, liberados, golpesSugeridos, golpesLegais, motivoBloqueioGolpe, fatorFamilia } from './motor.js';
import { acoesClinicasDisponiveis, paresClinicos, nomeAcaoClinica, adaptacoesAtivas } from './clinico.js';
import { criarGerenciadorEstado } from './estado.js';
import { RenderizadorCena, NPCS_MAPA, LAMINAS_MAPA, reduzMovimento } from './cena.js';
import { paginar } from './narracao.js';
import { mostrarTutorial, repetirTutorial } from './tutorial.js';
import { desenharArvore, gerarCartaoPng } from './arvore.js';
import { somAtivo, alternarSom, tocar, iniciarTema, pararTema } from './som.js';

const ORDEM_GOLPES_ICONE = ['sinal', 'freio', 'apoptose', 'telomerase', 'vasos', 'pdl1', 'warburg', 'plasticidade', 'invasao', 'necrose'];
const ORDEM_ITENS_ICONE = ['glicose', 'reparo', 'atp'];

function instalarFallbackClosedBy() {
  if (typeof HTMLDialogElement === 'undefined' || 'closedBy' in HTMLDialogElement.prototype) return;
  const fora = (ev, dlg) => {
    const r = dlg.getBoundingClientRect();
    return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
  };
  for (const dlg of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressionouFora = false;
    dlg.addEventListener('pointerdown', ev => { pressionouFora = fora(ev, dlg); });
    dlg.addEventListener('pointerup', ev => {
      if (pressionouFora && fora(ev, dlg)) dlg.close();
      pressionouFora = false;
    });
  }
}

function escaparHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// Ícones exclusivos 24x24 (golpes, 14 hallmarks e itens animados de 2 quadros)
function iconeGolpeHtml(golpeId) {
  const idx = Math.max(0, ORDEM_GOLPES_ICONE.indexOf(golpeId));
  const posPct = (idx / 9) * 100;
  return `<span class="icone-24" aria-hidden="true" style="background-image:url('./arte/icones_golpes.png');background-size:1000% 100%;background-position:${posPct}% 0;"></span>`;
}

function iconeHallmarkHtml(numero1a14) {
  const idx = Math.max(0, Math.min(13, numero1a14 - 1));
  const posPct = (idx / 13) * 100;
  return `<span class="icone-24" aria-hidden="true" style="background-image:url('./arte/icones_hallmarks.png');background-size:1400% 100%;background-position:${posPct}% 0;"></span>`;
}

function iconeItemHtml(itemId) {
  const idx = Math.max(0, ORDEM_ITENS_ICONE.indexOf(itemId));
  // 6 quadros totais em icones_itens.png (2 quadros por item)
  const f0 = ((idx * 2) / 5) * 100;
  const f1 = ((idx * 2 + 1) / 5) * 100;
  return `<span class="icone-24 icone-item-anim" aria-hidden="true" style="background-image:url('./arte/icones_itens.png');background-size:600% 100%;--pos-f0:${f0}%;--pos-f1:${f1}%;background-position:${f0}% 0;"></span>`;
}

const vinhetaHtml = id => id
  ? `<img class="vinheta" src="./arte/vin_${id}.png" alt="" width="288" height="192" onerror="this.remove()">`
  : '';

const retratoHtml = id => `<img class="retrato" src="./arte/ret_${id}.png" alt="" width="96" height="96" onerror="this.remove()">`;

async function iniciarApp() {
  instalarFallbackClosedBy();

  const respTextos = await fetch('./textos.json');
  const TX = await respTextos.json();

  const palcoContainer = document.getElementById('palco-container');
  const palcoHud = document.getElementById('palco-hud');
  const canvas = document.getElementById('cena-canvas');
  const painel = document.getElementById('painel-principal');
  const topoEtapa = document.getElementById('topo-etapa');
  const btnMedalhaTopo = document.getElementById('btn-medalha-topo');
  const contador14Topo = document.getElementById('contador-14-topo');
  const btnSomTopo = document.getElementById('btn-som-topo');
  const iconeSomTopo = document.getElementById('icone-som-topo');

  function sincronizarBotaoSom() {
    const ligado = somAtivo();
    btnSomTopo.setAttribute('aria-pressed', String(ligado));
    iconeSomTopo.textContent = ligado ? '🔊' : '🔇';
  }
  sincronizarBotaoSom();

  const dlgMochila = document.getElementById('dlg-mochila');
  const dlgMochilaCorpo = document.getElementById('dlg-mochila-corpo');
  const dlgFicha = document.getElementById('dlg-ficha');
  const dlgFichaTitulo = document.getElementById('dlg-ficha-titulo');
  const dlgFichaCorpo = document.getElementById('dlg-ficha-corpo');
  const dlgApagar = document.getElementById('dlg-apagar');

  const cena = new RenderizadorCena(canvas);
  await cena.carregarAssets();
  cena.iniciarLoop();

  let animandoTurno = false;
  let hudVisual = null;
  let textoCombateAtual = '';
  let timerDigitacao = null;
  let textoCompletoPendente = '';
  let concluirDigitacaoAtual = null;
  let resolverAvancoTexto = null;
  let promDigitacaoAtual = Promise.resolve();
  let golpeInspecionadoPrep = null;
  let modoEscolhido = 'historia';
  let interludioPasso = 0;
  let parClinico = null;   // primeira modalidade de uma combinação em montagem
  let avisoClinico = '';

  const nomeGolpeCurto = gId => TX.golpesDescricao[gId]?.nomeCurto || D.golpes[gId]?.nome || gId;
  const nomeGolpeInimigoCurto = (chefe, gId) => TX.golpesInimigosDescricao[gId]?.nomeCurto || chefe.golpes[gId]?.nome || gId;

  function coletarStatusInimigo(luta) {
    if (!luta) return [];
    const lista = [];
    if (luta.e.foco) {
      lista.push({
        id: 'e_foco',
        rotulo: '🎯 Certeiro 100%',
        tipo: 'alerta',
        titulo: 'Certeiro (Foco Total)',
        desc: `${luta.C.nome} travou a mira e não erra mais nenhum ataque nesta luta (100% de precisão).`
      });
    }
    if (luta.e.acid > 0) {
      lista.push({
        id: 'e_acid',
        rotulo: `🧪 Ácido (${luta.e.acid}t)`,
        tipo: 'buff',
        titulo: 'Meio Ácido (Fermentação)',
        desc: `O ácido lático tira ${D.golpes.warburg.dano} de Controle de ${luta.C.nome} ao fim de cada turno (${luta.e.acid} turno(s) restante(s)).`
      });
    }
    return lista;
  }

  function coletarStatusJogador(luta) {
    if (!luta) return [];
    const { p, run, C } = luta;
    const lista = [];

    if (p.debA > 0) {
      const pct = Math.round(p.debA * 100);
      lista.push({
        id: 'p_deba',
        rotulo: `↓Atq −${pct}%`,
        tipo: 'debuff',
        titulo: `Ataque Reduzido (−${pct}%)`,
        desc: `Seus ataques causam ${pct}% a menos de dano. Use ${nomeGolpeCurto('freio')} para limpar essa redução!`
      });
    }
    if (p.debV > 0) {
      const pct = Math.round(p.debV * 100);
      lista.push({
        id: 'p_debv',
        rotulo: `↓Vel −${pct}%`,
        tipo: 'debuff',
        titulo: `Velocidade Reduzida (−${pct}%)`,
        desc: `Sua célula está ${pct}% mais lenta na ordem do turno. ${nomeGolpeCurto('freio')} limpa essa redução!`
      });
    }
    if (p.preso) {
      lista.push({
        id: 'p_preso',
        rotulo: '⛓ Preso (último)',
        tipo: 'debuff',
        titulo: 'Preso ao tecido',
        desc: `Na próxima rodada sua célula agirá por último (exceto se usar item ou golpe de prioridade). ${nomeGolpeCurto('freio')} remove e previne a prisão!`
      });
    }
    if (p.poro) {
      lista.push({
        id: 'p_poro',
        rotulo: '⚠ Poro aberto',
        tipo: 'debuff',
        titulo: 'Poro na Membrana (Perforina)',
        desc: 'Há um poro aberto na sua membrana! O golpe Veneno de Granzima causará 1,5× de dano se acertar.'
      });
    }
    if (p.marca > 1) {
      const multTxt = String(p.marca).replace('.', ',');
      lista.push({
        id: 'p_marca',
        rotulo: `🎯 Marcado ${multTxt}×`,
        tipo: 'debuff',
        titulo: `Alvo Marcado (${multTxt}×)`,
        desc: `O próximo ataque de ${C.nome} causará ${multTxt}× de dano! Proteja-se com ${nomeGolpeCurto('plasticidade')} ou, se for célula NK ou linfócito T, com ${nomeGolpeCurto('pdl1')}.`
      });
    }
    if (C.passiva?.hipoxia && !p.vasos && !p.warb) {
      lista.push({
        id: 'p_hipox',
        rotulo: `🫧 Sem O₂ (−${Math.round(C.passiva.hipoxia * 100)}%/t)`,
        tipo: 'debuff',
        titulo: 'Falta de Oxigênio (Hipóxia)',
        desc: `Sem vasos sanguíneos por perto, sua célula perde ${Math.round(C.passiva.hipoxia * 100)}% da vida máxima todo fim de turno. Use ${nomeGolpeCurto('vasos')} ou ${nomeGolpeCurto('warburg')} para resolver!`
      });
    }
    if (luta.t >= D.regras.senescTurno && !p.telo) {
      lista.push({
        id: 'p_senesc',
        rotulo: '⏳ Desgaste (−5%/t)',
        tipo: 'debuff',
        titulo: 'Desgaste Celular (Senescência)',
        desc: `Do Turno 6 em diante, os telômeros encurtam e sua célula perde 5% da vida máxima por turno. Use ${nomeGolpeCurto('telomerase')} ("Sem desgaste") para desligar!`
      });
    }
    if (p.st > 0) {
      const pct = Math.round(p.st * D.regras.stackAtk * 100);
      lista.push({
        id: 'p_st',
        rotulo: `↑Atq +${pct}%`,
        tipo: 'buff',
        titulo: `Ataque Ampliado (+${pct}%)`,
        desc: `Acúmulo ${p.st}/${D.regras.stackMax} de ${nomeGolpeCurto('sinal')}. Aumenta o dano dos seus ataques`
      });
    }
    if (p.imun > 0) {
      lista.push({
        id: 'p_imun',
        rotulo: `🛡 Destravado (${p.imun}t)`,
        tipo: 'buff',
        titulo: `Destravado / Imune (${p.imun}t)`,
        desc: `Pelos próximos ${p.imun} turno(s), sua célula é imune a reduções de Ataque, Velocidade e Prisão.`
      });
    }
    if (p.sob > 0 && !p.sobUsado) {
      lista.push({
        id: 'p_sob',
        rotulo: `♥ Anti-apoptose (${p.sob}t)`,
        tipo: 'buff',
        titulo: `${nomeGolpeCurto('apoptose')} (${p.sob}t)`,
        desc: `Pelos próximos ${p.sob} turno(s), um golpe fatal deixará sua célula com 1 de vida (funciona 1 vez na luta).`
      });
    }
    if (p.pd > 0) {
      lista.push({
        id: 'p_pd',
        rotulo: `✋ ${TX.golpesDescricao.pdl1.statusNome} (${p.pd}t)`,
        tipo: 'buff',
        titulo: `${nomeGolpeCurto('pdl1')} (${p.pd}t)`,
        desc: `Pelos próximos ${p.pd} turno(s), corta o dano de linfócito T em ${Math.round((1 - D.golpes.pdl1.fatorT) * 100)}% e o da defesa inata (NK e parentes) em ${Math.round((1 - D.golpes.pdl1.fatorNK) * 100)}%.`
      });
    }
    if (p.tol > 0) {
      lista.push({
        id: 'p_tol',
        rotulo: `💤 Dormência (${p.tol}t)`,
        tipo: 'buff',
        titulo: `${nomeGolpeCurto('plasticidade')} (${p.tol}t)`,
        desc: `Pelos próximos ${p.tol} turno(s), recebe apenas 35% do dano inimigo, mas seus próprios golpes causam ${Math.round(D.golpes.plasticidade.causa * 100)}%.`
      });
    }
    if (p.telo) {
      lista.push({
        id: 'p_telo',
        rotulo: '∞ Sem desgaste',
        tipo: 'buff',
        titulo: `${nomeGolpeCurto('telomerase')} (Sem desgaste)`,
        desc: 'Telômeros refeitos: sua célula está protegida contra a perda de 5% de vida por turno a partir do Turno 6.'
      });
    }
    if (p.vasos) {
      lista.push({
        id: 'p_vasos',
        rotulo: '🩸 Vasos ativos',
        tipo: 'buff',
        titulo: 'Novos Vasos Sanguíneos',
        desc: 'Fornece oxigênio à célula nesta luta. Fica anotado no dossiê: o anti-VEGF poderá ser usado no cuidado.'
      });
    } else if (p.warb && C.passiva?.hipoxia) {
      lista.push({
        id: 'p_warb_o2',
        rotulo: '⚡ Adaptado s/ O₂',
        tipo: 'buff',
        titulo: 'Fermentação Ativa',
        desc: `O golpe ${nomeGolpeCurto('warburg')} desligou o dano por falta de oxigênio nesta luta.`
      });
    }
    if (run.inst >= 40 && Object.values(C.golpes).some(g => g.bonusInst)) {
      lista.push({
        id: 'p_visivel_imuno',
        rotulo: '⚠ Mais visível',
        tipo: 'alerta',
        titulo: 'Muitas Mutações Visíveis (DNA ≥ 40%)',
        desc: 'Com 40% ou mais de erros no DNA, o tumor exibe mais proteínas alteradas e sofre 1,2× de dano do golpe mais forte do linfócito T!'
      });
    }
    return lista;
  }

  // Nomes e textos próprios do tecido escolhido, por cima dos textos padrão
  const TX_BASE = structuredClone(TX);
  const NOMES_BASE = {
    estagios: D.estagios.map(e => e.nome),
    cenarios: Object.fromEntries(Object.entries(D.modoClinico.cenarios).map(([k, c]) => [k, c.nome]))
  };
  let tecidoAtual = null;
  function mesclar(alvo, novo) {
    for (const [k, v] of Object.entries(novo)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) mesclar(alvo[k], v);
      else alvo[k] = v;
    }
  }
  function aplicarTecido(id) {
    if (id === tecidoAtual) return;
    tecidoAtual = id;
    Object.assign(TX, structuredClone(TX_BASE));
    const troca = TX_BASE.tecidos[id]?.troca || {};
    mesclar(TX, structuredClone(troca.textos || {}));
    usarTecido(id);
    D.estagios.forEach((e, i) => { e.nome = troca.estagios?.[i] || NOMES_BASE.estagios[i]; });
    for (const [k, c] of Object.entries(D.modoClinico.cenarios)) c.nome = troca.cenarios?.[k] || NOMES_BASE.cenarios[k];
  }

  const gestor = criarGerenciadorEstado((app, luta, clinico) => {
    aplicarTecido(app.run?.tecido || null);
    atualizarCabecalho(app);
    sincronizarCenaETema(app, luta, clinico);
    if (!animandoTurno) {
      atualizarHudPalco(app, luta, clinico);
      renderizarTela(app, luta, clinico);
      mostrarTutorial(app.tela, TX.tutorial);
    }
  });

  function atualizarCabecalho(app) {
    contador14Topo.textContent = `${app.conhecidos14.length}/14`;
    const rotulos = {
      titulo: 'Início',
      modo: 'Modo de Jogo',
      mapa: app.modo === 'expresso' ? 'Trajeto Expresso' : `Mapa: ${TX.tecidos[app.run?.tecido]?.nome || 'Corpo'}`,
      luta: D.chefes[app.ciAtual]?.nome || 'Combate',
      evolucao: 'Transformação',
      relatorio: 'Biópsia',
      cartao: 'Biologia Real',
      evento: 'Vizinhança Celular',
      interludio: 'Diagnóstico',
      tecido: 'Tecido de Origem',
      dialogo: 'Conversa',
      encontro: 'Encontro',
      questoes: 'Modo Aula',
      preparacao: 'Preparação',
      derrota: 'Clone Contido',
      virada: 'A Virada',
      clinico: 'Modo Clínico',
      final: 'Resumo'
    };
    topoEtapa.textContent = rotulos[app.tela] || 'Oncomon';
  }

  // Renderiza caixas de HUD super nítidas em HTML sobre o palco pixel-art!
  function atualizarHudPalco(app, luta, clinico) {
    if (app.tela === 'titulo') {
      palcoHud.innerHTML = `<div class="hud-logo-sub">TRAJETO DO CÂNCER</div>`;
      return;
    }
    if (app.tela === 'mapa') {
      const C = D.chefes[app.ciAtual];
      const infoL = TX.lutas[C.id] || {};
      palcoHud.innerHTML = `<div class="hud-mapa-local">${escaparHtml(infoL.local || C.nome)}</div>`;
      return;
    }
    if ((app.tela === 'luta' || app.tela === 'derrota') && luta) {
      const hpPRaw = hudVisual ? hudVisual.hpP : luta.p.hp;
      const hpERaw = hudVisual ? hudVisual.hpE : luta.e.hp;
      const instRaw = hudVisual ? hudVisual.inst : luta.run.inst;
      const turnoExib = hudVisual ? hudVisual.t : (luta.t || 1);
      const stInim = hudVisual ? hudVisual.statusInimigo : coletarStatusInimigo(luta);
      const stJog = hudVisual ? hudVisual.statusJogador : coletarStatusJogador(luta);

      const hpP = Math.max(0, Math.round(hpPRaw));
      const hpE = Math.max(0, Math.round(hpERaw));
      const pctE = Math.max(0, Math.min(100, (hpE / luta.C.hp) * 100));
      const pctP = Math.max(0, Math.min(100, (hpP / luta.p.hpM) * 100));
      const corHp = pctP > 50 ? '#E0559A' : pctP > 25 ? '#F6D84A' : '#E8483F';
      const inst = Math.min(100, Math.round(instRaw));
      const corInst = inst >= 80 ? '#E8483F' : inst >= 60 ? '#F6D84A' : '#8EC5F2';

      palcoHud.innerHTML = `
        <div class="hud-box hud-inimigo">
          <div class="hud-linha-topo">
            <span class="hud-nome">${escaparHtml(luta.C.nome)}</span>
            <span class="hud-num" title="Rodada atual da luta">Turno ${turnoExib}</span>
          </div>
          <div class="hud-barra-linha">
            <button type="button" class="hud-rotulo-btn" data-hud-info="controle" aria-label="O que é Controle?">
              Controle <span class="hud-interrogacao" aria-hidden="true">?</span>
            </button>
            <div class="hud-trilho"><div class="hud-preenchimento" style="width:${pctE}%;background:#1E9486;"></div></div>
          </div>
          ${stInim.length ? `
            <div class="hud-status-lista" aria-label="Status de ${escaparHtml(luta.C.nome)}">
              ${stInim.map(s => `
                <button type="button" class="hud-status-chip ${s.tipo}" data-status-id="${s.id}" aria-label="${escaparHtml(s.titulo)}: toque para entender">
                  ${escaparHtml(s.rotulo)}
                </button>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <div class="hud-box hud-jogador">
          <div class="hud-linha-topo">
            <span class="hud-nome">${escaparHtml(luta.E.nome)}</span>
            <span class="hud-num">${hpP}/${luta.p.hpM}</span>
          </div>
          <div class="hud-barra-linha">
            <span class="hud-rotulo">Vida</span>
            <div class="hud-trilho"><div class="hud-preenchimento" style="width:${pctP}%;background:${corHp};"></div></div>
          </div>
          <div class="hud-barra-linha">
            <button type="button" class="hud-rotulo-btn" data-hud-info="dna" aria-label="O que significa a barra de DNA?">
              DNA <span class="hud-interrogacao" aria-hidden="true">?</span>
            </button>
            <div class="hud-trilho"><div class="hud-preenchimento" style="width:${inst}%;background:${corInst};"></div></div>
            <span class="hud-num" style="min-width:28px;text-align:right;color:${inst >= 60 ? '#F6D84A' : '#FBE0CF'};">${inst}%</span>
          </div>
          ${stJog.length ? `
            <div class="hud-status-lista" aria-label="Status de ${escaparHtml(luta.E.nome)}">
              ${stJog.map(s => `
                <button type="button" class="hud-status-chip ${s.tipo}" data-status-id="${s.id}" aria-label="${escaparHtml(s.titulo)}: toque para entender">
                  ${escaparHtml(s.rotulo)}
                </button>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `;
      return;
    }
    if (app.tela === 'clinico' && clinico) {
      palcoHud.innerHTML = `
        <div class="hud-clinico-card">
          <div style="font-weight:700;color:var(--energia);margin-bottom:2px;">Ciclo ${clinico.ciclo}/${clinico.ciclosMax}</div>
          <div style="color:#F7A6C8;">● Sensíveis: <strong>${clinico.S.toFixed(1)}</strong></div>
          <div style="color:#8EC5F2;">◆ Dormentes: <strong>${clinico.T.toFixed(1)}</strong></div>
          <div style="color:#F6D84A;">■ Resistentes: <strong>${clinico.R.toFixed(1)}</strong></div>
          <div style="border-top:1px solid #433266;margin-top:3px;padding-top:2px;">
            Total: <strong>${clinico.carga.toFixed(1)}</strong><br>
            Cansaço: <strong style="color:${clinico.tox >= 80 ? 'var(--alerta)' : 'var(--terap-claro)'};">${clinico.tox}/100</strong>
          </div>
        </div>
      `;
      return;
    }
    palcoHud.innerHTML = '';
  }

  function sincronizarCenaETema(app, luta, clinico) {
    const telasComCanvas = ['titulo', 'mapa', 'luta', 'derrota', 'evolucao', 'interludio', 'virada', 'clinico', 'encontro'];
    palcoContainer.hidden = !telasComCanvas.includes(app.tela);

    if (app.tela === 'titulo') {
      cena.definirCena('titulo');
      iniciarTema('menu');
    } else if (app.tela === 'modo') {
      iniciarTema('menu');
    } else if (app.tela === 'mapa') {
      cena.definirCena('mapa', {
        ciAtual: app.ciAtual,
        estagio: app.run.est,
        lutasVencidas: app.run.lutasVencidas,
        npcsConversados: app.npcsConversados,
        temCaf: app.run.tracos?.includes('caf'),
        tecido: app.run.tecido,
        laminas: app.laminas
      });
      iniciarTema('mapa');
    } else if (app.tela === 'encontro') {
      cena.definirCena('encontro', { encontro: app.encontro, ci: app.ciAtual, estagio: app.run.est, tecido: app.run.tecido });
      iniciarTema(app.encontro?.id === 'travessia' ? 'b6' : 'b2');
    } else if (app.tela === 'dialogo' || app.tela === 'questoes' || app.tela === 'tecido') {
      iniciarTema(app.dialogo?.id === 'prologo' || app.tela === 'tecido' ? 'menu' : 'clinico');
    } else if (app.tela === 'preparacao' || app.tela === 'evento' || app.tela === 'relatorio' || app.tela === 'cartao') {
      iniciarTema('mapa');
    } else if (app.tela === 'luta' && luta) {
      cena.definirCena('luta', { luta, velocidade2x: app.velocidade2x });
      iniciarTema(luta.C.id);
    } else if (app.tela === 'derrota' && luta) {
      cena.definirCena('derrota', { luta });
      iniciarTema('reflexao');
    } else if (app.tela === 'evolucao') {
      cena.definirCena('evolucao', { ...app.evolucaoPendente, tecido: app.run.tecido });
      tocar('evolucao');
    } else if (app.tela === 'interludio') {
      cena.definirCena('interludio', { passo: interludioPasso });
      iniciarTema('reflexao');
    } else if (app.tela === 'virada') {
      cena.definirCena('virada', { estagio: app.run.est, tecido: app.run.tecido, viradaPasso: app.viradaPasso });
      iniciarTema('reflexao');
    } else if (app.tela === 'clinico') {
      cena.definirCena('clinico', { clinico });
      iniciarTema('clinico');
    } else if (app.tela === 'final') {
      iniciarTema('final');
    } else {
      pararTema();
    }
  }

  btnSomTopo.addEventListener('click', () => {
    alternarSom();
    sincronizarBotaoSom();
  });

  palcoHud.addEventListener('click', ev => {
    const btnHud = ev.target.closest('[data-hud-info]');
    if (btnHud) {
      tocar('selecao');
      abrirModalInfoHud(btnHud.dataset.hudInfo, gestor.luta);
      return;
    }
    const btnSt = ev.target.closest('[data-status-id]');
    if (btnSt && gestor.luta) {
      tocar('selecao');
      abrirModalStatusAtivos(gestor.luta, btnSt.dataset.statusId);
    }
  });

  btnMedalhaTopo.addEventListener('click', () => {
    tocar('selecao');
    abrirModalMedalha14();
  });

  dlgApagar.addEventListener('close', () => {
    const escolha = dlgApagar.returnValue;
    dlgApagar.returnValue = '';
    if (escolha === 'confirmar') {
      tocar('voltar');
      gestor.apagarSave();
    }
  });

  // Toque direto nas casinhas celulares do mapa ou avanço de diálogo na luta!
  canvas.addEventListener('click', ev => {
    if (gestor.app.tela === 'luta' && (timerDigitacao || resolverAvancoTexto)) {
      interagirCaixaTexto();
      return;
    }
    if (gestor.app.tela !== 'mapa') return;
    const rect = canvas.getBoundingClientRect();
    const cx = ((ev.clientX - rect.left) / rect.width) * 240;
    const cy = ((ev.clientY - rect.top) / rect.height) * 160 + cena.camMapaY;
    for (const npc of NPCS_MAPA) {
      const nx = npc.x * 16 + 8;
      const ny = npc.y * 16 + 8;
      if (Math.hypot(cx - nx, cy - ny) <= 18) {
        tocar('selecao');
        mostrarFalaNpc(npc.idx);
        return;
      }
    }
    cena.andarPara(Math.floor(cx / 16), Math.floor(cy / 16));
  });

  cena.onChegar = (x, y) => {
    const lam = LAMINAS_MAPA.find(l => l.x === x && l.y === y);
    if (gestor.app.tela === 'mapa' && lam && gestor.coletarLamina(lam.id)) {
      tocar('item');
      sincronizarCenaETema(gestor.app, gestor.luta, gestor.clinico);
      const n = painel.querySelector('#contador-laminas');
      if (n) n.textContent = `${gestor.app.laminas.length}/${LAMINAS_MAPA.length}`;
      abrirModalLaminas(lam.id);
    }
  };

  window.addEventListener('keydown', ev => {
    const seta = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[ev.key];
    if (seta && gestor.app.tela === 'mapa' && !dlgFicha.open) {
      ev.preventDefault();
      cena.andarPasso(...seta);
      return;
    }
    if (gestor.app.tela !== 'luta') return;
    if (dlgFicha.open || dlgMochila.open || dlgApagar.open) return;
    if ((ev.key === 'Enter' || ev.key === ' ') && (timerDigitacao || resolverAvancoTexto)) {
      ev.preventDefault();
      interagirCaixaTexto();
    }
  });

  painel.addEventListener('click', ev => {
    if (gestor.app.tela !== 'luta') return;
    if (!(timerDigitacao || resolverAvancoTexto)) return;
    if (ev.target.closest('[data-info-status], #btn-mochila-luta, #btn-ajuda-luta, #btn-vel-luta')) return;
    interagirCaixaTexto();
  });

  function garantirEstruturaCaixaTexto(el) {
    if (!el) return { conteudo: null, seta: null };
    let conteudo = el.querySelector('.caixa-texto-conteudo');
    let seta = el.querySelector('.caixa-texto-seta');
    if (!conteudo || !seta) {
      el.innerHTML = `<span class="caixa-texto-conteudo"></span><span class="caixa-texto-seta" hidden aria-hidden="true">▼</span>`;
      conteudo = el.querySelector('.caixa-texto-conteudo');
      seta = el.querySelector('.caixa-texto-seta');
    }
    return { conteudo, seta };
  }

  function interagirCaixaTexto() {
    if (concluirDigitacaoAtual) {
      concluirDigitacaoAtual();
      return;
    }
    if (resolverAvancoTexto) {
      const fn = resolverAvancoTexto;
      resolverAvancoTexto = null;
      const el = painel.querySelector('#caixa-texto-combate');
      if (el) {
        el.classList.remove('aguardando-clique');
        const seta = el.querySelector('.caixa-texto-seta');
        if (seta) seta.hidden = true;
      }
      tocar('selecao');
      fn();
    }
  }

  function escreverCaixaTexto(el, msg, forcarInstantaneo = false) {
    textoCombateAtual = msg;
    textoCompletoPendente = msg;
    if (timerDigitacao) {
      clearInterval(timerDigitacao);
      timerDigitacao = null;
    }
    concluirDigitacaoAtual = null;
    if (!el) return Promise.resolve();

    const { conteudo, seta } = garantirEstruturaCaixaTexto(el);
    el.classList.remove('aguardando-clique');
    if (seta) seta.hidden = true;

    if (forcarInstantaneo || gestor.app.velocidade2x || reduzMovimento()) {
      conteudo.textContent = msg;
      textoCompletoPendente = '';
      return Promise.resolve();
    }

    conteudo.textContent = '';
    let i = 0;
    return new Promise(resolve => {
      const finalizar = () => {
        if (timerDigitacao) {
          clearInterval(timerDigitacao);
          timerDigitacao = null;
        }
        concluirDigitacaoAtual = null;
        conteudo.textContent = msg;
        textoCompletoPendente = '';
        resolve();
      };
      concluirDigitacaoAtual = finalizar;
      timerDigitacao = setInterval(() => {
        i += 2;
        if (i >= msg.length) {
          finalizar();
        } else {
          conteudo.textContent = msg.slice(0, i);
        }
      }, 16);
    });
  }

  async function aguardarCliqueCaixaTexto(el) {
    await promDigitacaoAtual;
    if (!el) return;
    const { seta } = garantirEstruturaCaixaTexto(el);
    el.classList.add('aguardando-clique');
    if (seta) seta.hidden = false;
    await new Promise(resolve => {
      resolverAvancoTexto = resolve;
    });
  }

  function renderizarRefsHtml(refs = []) {
    if (!refs || refs.length === 0) return '';
    const itens = refs
      .map(n => {
        const r = TX.referencias[String(n)];
        if (!r) return '';
        return `<li>[${n}] ${escaparHtml(r.citacao)} <a href="${escaparHtml(r.doi)}" target="_blank" rel="noopener noreferrer">Artigo</a></li>`;
      })
      .filter(Boolean)
      .join('');
    return itens ? `<ul class="lista-refs">${itens}</ul>` : '';
  }

  function abrirModalMedalha14(destaqueId = null) {
    const conhecidos = new Set(gestor.app.conhecidos14);
    dlgFichaTitulo.textContent = `Coleção (${conhecidos.size} de 14)`;
    const itemDestaque = TX.hallmarks14.find(h => h.id === destaqueId) || TX.hallmarks14.find(h => conhecidos.has(h.id)) || TX.hallmarks14[0];

    dlgFichaCorpo.innerHTML = `
      <div class="grade-14" role="list">
        ${TX.hallmarks14.map(h => {
          const visto = conhecidos.has(h.id);
          return `
            <button type="button" class="celula-14 ${visto ? '' : 'desconhecido'}" data-h14="${h.id}" aria-label="${h.numero}. ${escaparHtml(h.titulo)}">
              ${iconeHallmarkHtml(h.numero)}
              <span>${h.numero}</span>
            </button>
          `;
        }).join('')}
      </div>
      <div class="cartao-papel" id="detalhe-h14">
        ${renderizarDetalheHallmark(itemDestaque)}
      </div>
    `;

    dlgFichaCorpo.querySelectorAll('[data-h14]').forEach(btn => {
      btn.addEventListener('click', () => {
        tocar('selecao');
        const h = TX.hallmarks14.find(x => x.id === btn.dataset.h14);
        if (h) {
          dlgFichaCorpo.querySelector('#detalhe-h14').innerHTML = renderizarDetalheHallmark(h);
        }
      });
    });

    if (!dlgFicha.open) dlgFicha.showModal();
  }

  function renderizarDetalheHallmark(h) {
    return `
      <div style="display:flex;align-items:center;gap:8px;">
        ${iconeHallmarkHtml(h.numero)}
        <h2 class="titulo-secao" style="font-size:1.05rem;">${h.numero}. ${escaparHtml(h.titulo)}</h2>
      </div>
      <p class="texto-corrido">${escaparHtml(h.tela)}</p>
      <details class="saiba-mais">
        <summary>Ciência por trás (${escaparHtml(h.hallmark)})</summary>
        <p class="texto-corrido" style="font-size:0.9rem;margin-top:6px;">${escaparHtml(h.saibaMais)}</p>
        ${renderizarRefsHtml(h.refs)}
      </details>
    `;
  }

  const rotuloDano = (gId, luta) => {
    const G = D.golpes[gId];
    const base = G.poder ? `Dano ${G.poder}` : G.valor && G.efeito !== 'ignoraDef' ? `Cura ${Math.round(G.valor * 100)}%` : G.prio ? 'Age primeiro' : 'Efeito';
    if (!luta) return base;
    const f = fatorFamilia(G, luta.C);
    const cansaco = luta.p.cansa[gId] || 0;
    return base
      + (f > 1 ? ' <b class="mais">▲ forte aqui</b>' : f < 1 ? ' <b class="menos">▼ fraco aqui</b>' : '')
      + (cansaco && (G.poder || G.efeito === 'cura') ? ` <b class="menos">cansado ${Math.round(D.regras.repete[cansaco] * 100)}%</b>` : '');
  };

  const cartaoPista = pista => pista
    ? `<div class="pista-dossie">${retratoHtml('iris')}<div><strong>Pista para o dossiê</strong><p class="texto-corrido" style="font-size:0.88rem;">${escaparHtml(pista)}</p></div></div>`
    : '';

  function abrirModalGolpe(golpeId) {
    const G = D.golpes[golpeId];
    const desc = TX.golpesDescricao[golpeId] || {};
    const h = TX.hallmarks14.find(x => x.id === golpeId);
    const luta = gestor.app.tela === 'luta' ? gestor.luta : null;
    const fam = TX.familias[G.familia];
    dlgFichaTitulo.textContent = desc.nomeCurto || G.nome;
    dlgFichaCorpo.innerHTML = `
      <div class="cartao-membrana">
        <div style="display:flex;align-items:center;gap:8px;">
          ${iconeGolpeHtml(golpeId)}
          <strong>${rotuloDano(golpeId, luta)}</strong>
          <span class="tag-pill" style="margin-left:auto;">⚡ ${G.pp ?? '∞'}</span>
        </div>
        <p class="texto-corrido">${escaparHtml(desc.resumo || '')}</p>
        <ul class="lista-simples">
          ${G.poder ? `<li>${escaparHtml(TX.regrasSimples.repete)}</li>` : ''}
          ${fam ? `<li>Tipo: <strong>${escaparHtml(fam.nome)}</strong>. ${escaparHtml(fam.simples)}</li>` : ''}
          ${G.inst ? `<li>Soma ${G.inst}% de erros no DNA.</li>` : ''}
          ${G.prec < 100 ? `<li>Acerta ${G.prec} de cada 100 vezes.</li>` : ''}
        </ul>
      </div>
      <details class="saiba-mais">
        <summary>Ciência por trás</summary>
        <p class="texto-corrido" style="font-size:0.92rem;margin-top:6px;"><strong>${escaparHtml(desc.nomeCientifico || G.nome)}</strong>${h ? ` (${escaparHtml(h.hallmark)})` : ''}</p>
        <p class="texto-corrido" style="font-size:0.9rem;">${escaparHtml(h ? `${h.tela} ${h.saibaMais}` : desc.ciencia || '')}</p>
        ${h && desc.ciencia ? `<p class="texto-corrido" style="font-size:0.9rem;"><strong>Neste tumor:</strong> ${escaparHtml(desc.ciencia)}</p>` : ''}
        ${renderizarRefsHtml([...new Set([...(h?.refs || []), ...(desc.refs || [])])])}
        ${G.poder ? `<p class="texto-corrido" style="font-size:0.82rem;">${escaparHtml(TX.regrasSimples.repeteCiencia)}</p>` : ''}
      </details>
    `;
    if (!dlgFicha.open) dlgFicha.showModal();
  }

  function abrirModalComoJogar() {
    const nomes = { mapa: 'No mapa', luta: 'Na luta', preparacao: 'Antes da luta', encontro: 'Nos encontros', clinico: 'No cuidado' };
    repetirTutorial();
    dlgFichaTitulo.textContent = 'Como Jogar';
    dlgFichaCorpo.innerHTML = `<p class="aviso-fixo" style="margin:0;">O passo a passo vai aparecer de novo na sua próxima partida.</p>` + Object.entries(TX.tutorial).map(([id, passos]) =>
      `<div class="cartao-membrana"><h2 class="titulo-secao" style="font-size:1.02rem;">${nomes[id]}</h2>${passos.map(p => `<p class="texto-corrido" style="font-size:0.92rem;"><strong>${escaparHtml(p.titulo)}:</strong> ${escaparHtml(p.texto)}</p>`).join('')}</div>`).join('');
    if (!dlgFicha.open) dlgFicha.showModal();
  }

  function abrirModalLaminas(destaque = null) {
    const tem = gestor.app.laminas;
    const ids = destaque ? [destaque, ...tem.filter(x => x !== destaque)] : tem;
    dlgFichaTitulo.textContent = `Lâminas (${tem.length} de ${LAMINAS_MAPA.length})`;
    dlgFichaCorpo.innerHTML = ids.length ? ids.map(id => {
      const l = TX.laminas[id];
      return `<div class="cartao-papel"><h2 class="titulo-secao" style="font-size:1.02rem;">${escaparHtml(l.titulo)}</h2>${vinhetaHtml(l.vinheta)}<p class="texto-corrido">${escaparHtml(l.texto)}</p>${renderizarRefsHtml(l.refs)}</div>`;
    }).join('') : '<p class="texto-corrido">Ande pelo mapa e procure os vidrinhos brilhantes.</p>';
    if (!dlgFicha.open) dlgFicha.showModal();
  }

  function abrirModalTerapia(id) {
    const t = TX.clinico.acoes[id];
    const quem = TX.personagens[t.quem];
    dlgFichaTitulo.textContent = t.nome;
    dlgFichaCorpo.innerHTML = `
      <div class="cartao-membrana">
        <div class="dialogo-topo">${retratoHtml(t.quem)}<div><strong>${escaparHtml(quem.nome)}, ${escaparHtml(quem.papel)}</strong><p class="texto-corrido">${escaparHtml(t.simples)}</p></div></div>
      </div>
      <details class="saiba-mais"><summary>Ciência por trás</summary>
        <p class="texto-corrido" style="font-size:0.9rem;margin-top:6px;">${escaparHtml(t.ciencia)}</p>
        <p class="texto-corrido" style="font-size:0.9rem;"><strong>Neste tumor:</strong> ${escaparHtml(t.noTumor || 'o jogo não cita um estudo específico; o texto acima é geral.')}</p>
        ${TX.clinico.adaptacao[id] ? `<p class="texto-corrido" style="font-size:0.9rem;">Se for usada vezes demais: ${escaparHtml(TX.clinico.adaptacao[id])}</p>` : ''}
        ${renderizarRefsHtml([...new Set([...t.refs, ...(t.refsTumor || [])])])}
      </details>`;
    if (!dlgFicha.open) dlgFicha.showModal();
  }

  function abrirModalInfoHud(chave, luta) {
    if (chave === 'controle') {
      dlgFichaTitulo.textContent = 'Controle e Turnos';
      dlgFichaCorpo.innerHTML = `
        <div class="cartao-membrana">
          <h2 class="titulo-secao" style="font-size:1rem;">Por que a barra se chama "Controle"?</h2>
          <p class="texto-corrido" style="font-size:0.92rem;">
            Os adversários não são vilões: são <strong>defesas naturais do corpo</strong>, como barreiras de tecido e células imunes.
          </p>
          <p class="texto-corrido" style="font-size:0.92rem;">
            Por isso eles não têm "vida" para ser morta: a barra mede quanto <strong>Controle</strong> aquela defesa ainda exerce para segurar o clone. Quando chega a zero, o clone escapa daquela barreira.
          </p>
        </div>
        <div class="cartao-membrana">
          <h2 class="titulo-secao" style="font-size:1rem;">O que conta o Turno?</h2>
          <p class="texto-corrido" style="font-size:0.92rem;">
            Mostra a rodada atual da luta${luta ? ` (agora: <strong>Turno ${luta.t || 1}</strong>)` : ''}. A partir do <strong>Turno 6</strong>, se você não tiver usado <em>${nomeGolpeCurto('telomerase')}</em>, começa o desgaste celular (−5% de vida por turno). Se chegar ao <strong>Turno 40</strong>, o corpo contém o clone.
          </p>
        </div>
      `;
    } else {
      const instAtual = luta ? Math.round(luta.run.inst) : 10;
      const chanceCrit = (instAtual / 2).toFixed(1).replace('.0', '').replace('.', ',');
      dlgFichaTitulo.textContent = 'Barra de DNA (Erros)';
      dlgFichaCorpo.innerHTML = `
        <div class="cartao-membrana">
          <h2 class="titulo-secao" style="font-size:1rem;">Instabilidade no DNA (${instAtual}%)</h2>
          <p class="texto-corrido" style="font-size:0.92rem;">
            Mede o acúmulo de <strong>mutações e quebras no DNA</strong> do clone (o começo depende do tecido):
          </p>
          <p class="texto-corrido" style="font-size:0.9rem;">
            • <strong>Vantagem evolutiva:</strong> dá chance de <strong>Acerto Crítico (1,5× dano)</strong> igual à metade do DNA (agora: <strong>${chanceCrit}%</strong> de chance).<br>
            • <strong>Visibilidade imune (40%+):</strong> muitos erros geram proteínas estranhas e fazem o golpe mais forte do linfócito T causar 20% mais dano.<br>
            • <strong>Colapso fatal (100%):</strong> se bater 100% no fim do turno, o clone não consegue dividir os cromossomos e sofre <strong>Catástrofe Mitótica</strong> (derrota imediata)!
          </p>
          <p class="aviso-fixo" style="margin:0;font-size:0.85rem;">
            Alguns golpes seus e alguns das defesas aumentam os erros. O item <strong>Reparo de DNA</strong> na Mochila reduz 25%.
          </p>
        </div>
      `;
    }
    if (!dlgFicha.open) dlgFicha.showModal();
  }

  function abrirModalStatusAtivos(luta, destaqueId = null) {
    const stInim = coletarStatusInimigo(luta);
    const stJog = coletarStatusJogador(luta);
    dlgFichaTitulo.textContent = 'Status Ativos na Luta';
    const renderLista = (titulo, itens) => {
      if (!itens.length) return '';
      return `
        <div class="cartao-membrana">
          <h2 class="titulo-secao" style="font-size:0.98rem;">${escaparHtml(titulo)}</h2>
          ${itens.map(s => `
            <div style="padding:7px 8px;border-radius:6px;background:rgba(24,17,44,0.72);border-left:4px solid ${s.id === destaqueId ? 'var(--energia)' : s.tipo === 'buff' ? 'var(--terap-claro)' : 'var(--alerta)'};">
              <div style="font-weight:700;font-size:0.9rem;color:${s.id === destaqueId ? 'var(--energia)' : 'var(--papel)'};">${escaparHtml(s.rotulo)}: ${escaparHtml(s.titulo)}</div>
              <p class="texto-corrido" style="font-size:0.86rem;margin-top:3px;color:var(--tecido-creme);">${escaparHtml(s.desc)}</p>
            </div>
          `).join('')}
        </div>
      `;
    };
    dlgFichaCorpo.innerHTML = `
      ${renderLista(`Em ${luta.E.nome}`, stJog)}
      ${renderLista(`Em ${luta.C.nome}`, stInim)}
      ${(!stJog.length && !stInim.length) ? `<p class="texto-corrido">Nenhum status especial ativo neste momento.</p>` : ''}
    `;
    if (!dlgFicha.open) dlgFicha.showModal();
  }

  function abrirModalAjudaLuta(luta) {
    const infoLuta = TX.lutas[luta.C.id] || {};
    /* Aviso de próximo ataque desativado junto com a faixa "Vem aí" (mantido comentado caso queira reativar):
    const gAnuncio = luta.anuncio ? luta.C.golpes[luta.anuncio] : null;
    const descInim = luta.anuncio ? TX.golpesInimigosDescricao[luta.anuncio] : null;
    */
    dlgFichaTitulo.textContent = 'Guia da Luta';
    dlgFichaCorpo.innerHTML = `
      <div class="cartao-membrana">
        <h2 class="titulo-secao" style="font-size:1rem;">${escaparHtml(luta.C.nome)}</h2>
        <p class="texto-corrido" style="font-size:0.9rem;color:var(--tecido-creme);">${escaparHtml(infoLuta.papelInimigo || '')}</p>
        <p class="aviso-fixo" style="margin:0;"><strong>Dica:</strong> ${escaparHtml(infoLuta.dica || '')}</p>
      </div>
      <div class="cartao-membrana">
        <p class="texto-corrido" style="font-size:0.88rem;">${luta.C.fraco ? `Funciona melhor aqui: <strong class="mais">${escaparHtml(TX.familias[luta.C.fraco].nome)}</strong>. ` : ''}${luta.C.resiste ? `Funciona pior: <strong class="menos">${escaparHtml(TX.familias[luta.C.resiste].nome)}</strong>.` : ''}</p>
        <p class="texto-corrido" style="font-size:0.88rem;">${escaparHtml(TX.regrasSimples.repete)} ${escaparHtml(TX.regrasSimples.recarga)}</p>
      </div>
      <div class="cartao-membrana">
        <h2 class="titulo-secao" style="font-size:1rem;">O que ${escaparHtml(luta.C.nome)} faz (nesta ordem)</h2>
        ${luta.C.ia.map((gId, i) => {
          const d = TX.golpesInimigosDescricao[gId];
          return `<div style="border-top:1px solid #413163;padding-top:6px;">
            <strong>${i + 1}. ${escaparHtml(d.nomeCurto)}</strong>
            <p class="texto-corrido" style="font-size:0.86rem;">${escaparHtml(d.resumo)}</p>
            <details class="saiba-mais"><summary>Ciência por trás</summary>
              <p class="texto-corrido" style="font-size:0.84rem;"><strong>${escaparHtml(luta.C.golpes[gId].nome)}.</strong> ${escaparHtml(d.ciencia)}</p>${renderizarRefsHtml(d.refs)}
            </details>
          </div>`;
        }).join('')}
      </div>
      <div class="cartao-membrana">
        <h2 class="titulo-secao" style="font-size:1rem;">Seus golpes</h2>
        ${luta.eq.map(g => {
          const G = D.golpes[g];
          const desc = TX.golpesDescricao[g] || {};
          return `<div style="border-top:1px solid #413163;padding-top:6px;">
            <div style="display:flex;align-items:center;gap:7px;">
              ${iconeGolpeHtml(g)}
              <strong>${escaparHtml(desc.nomeCurto || G.nome)}</strong>
              <span style="margin-left:auto;font-size:0.78rem;color:var(--energia);">⚡ ${luta.run.pp[g]}/${G.pp}</span>
            </div>
            <p class="texto-corrido" style="font-size:0.86rem;margin-top:2px;">${escaparHtml(desc.resumo || '')}</p>
          </div>`;
        }).join('')}
      </div>
    `;
    if (!dlgFicha.open) dlgFicha.showModal();
  }

  function abrirModalMochila(luta) {
    const itens = D.itens;
    dlgMochilaCorpo.innerHTML = Object.entries(itens).map(([id, it]) => {
      const qtd = luta.run.itens[id] || 0;
      const dIt = TX.itensDescricao[id] || {};
      if (id === 'glicose' && qtd > 0) {
        return `
          <div class="cartao-membrana">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="display:flex;align-items:center;gap:8px;font-weight:700;">${iconeItemHtml(id)} ${escaparHtml(dIt.nomeCurto || it.nome)}</span>
              <span class="tag-pill">×${qtd}</span>
            </div>
            <p class="texto-corrido" style="font-size:0.88rem;">${escaparHtml(dIt.resumo || '')}</p>
            <div class="grade-golpes">
              ${luta.eq.map(g => {
                const G = D.golpes[g];
                const cheio = luta.run.pp[g] >= G.pp;
                return `<button type="button" class="btn-secundario" style="min-height:42px;font-size:0.82rem;font-family:var(--fonte-rpg);" data-usar-item="glicose" data-alvo-golpe="${g}" ${cheio ? 'disabled' : ''}>
                  +5 em ${escaparHtml(nomeGolpeCurto(g))} (${luta.run.pp[g]}/${G.pp})
                </button>`;
              }).join('')}
            </div>
          </div>
        `;
      }
      return `
        <div class="cartao-membrana">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="display:flex;align-items:center;gap:8px;font-weight:700;">${iconeItemHtml(id)} ${escaparHtml(dIt.nomeCurto || it.nome)}</span>
            <span class="tag-pill">×${qtd}</span>
          </div>
          <p class="texto-corrido" style="font-size:0.88rem;">${escaparHtml(dIt.resumo || '')}</p>
          <button type="button" class="btn-primario" data-usar-item="${id}" ${qtd <= 0 ? 'disabled' : ''}>
            ${qtd > 0 ? `Usar ${escaparHtml(dIt.nomeCurto || it.nome)}` : 'Vazio'}
          </button>
        </div>
      `;
    }).join('');

    dlgMochilaCorpo.querySelectorAll('[data-usar-item]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = btn.dataset.usarItem;
        const alvo = btn.dataset.alvoGolpe || undefined;
        dlgMochila.close();
        dispararAcaoJogador({ item, alvo });
      });
    });

    if (!dlgMochila.open) dlgMochila.showModal();
  }

  function mostrarFalaNpc(idx) {
    const npc = TX.falasMapa[idx];
    if (!npc) return;
    gestor.registrarConversaNpc(npc.id);
    gestor.marcarDicaVista('mapa_npc');
    cena.definirCena('mapa', {
      ciAtual: gestor.app.ciAtual,
      estagio: gestor.app.run.est,
      lutasVencidas: gestor.app.run.lutasVencidas,
      npcsConversados: gestor.app.npcsConversados,
      temCaf: gestor.app.run.tracos?.includes('caf'),
      tecido: gestor.app.run.tecido,
      laminas: gestor.app.laminas
    });
    const elFala = painel.querySelector('#mapa-fala-npc');
    if (elFala) {
      elFala.hidden = false;
      elFala.innerHTML = `<strong>${escaparHtml(npc.nome)}:</strong> "${escaparHtml(npc.fala)}"`;
    }
    const elDicaNpc = painel.querySelector('#dica-unica-mapa');
    if (elDicaNpc) elDicaNpc.remove();
  }

  async function dispararAcaoJogador(acao) {
    if (animandoTurno || !gestor.luta || gestor.luta.encerrada) return;
    animandoTurno = true;
    tocar('selecao');

    hudVisual = {
      hpP: gestor.luta.p.hp,
      hpE: gestor.luta.e.hp,
      inst: gestor.luta.run.inst,
      t: (gestor.luta.t || 0) + 1,
      statusInimigo: coletarStatusInimigo(gestor.luta),
      statusJogador: coletarStatusJogador(gestor.luta)
    };

    try {
      const res = gestor.executarAcaoCombate(acao);
      painel.querySelectorAll('button[data-golpe], #btn-mochila-luta').forEach(b => { b.disabled = true; });
      const elTexto = painel.querySelector('#caixa-texto-combate');

      const nomes = {
        jogador: nomeGolpeCurto,
        inimigo: gId => nomeGolpeInimigoCurto(gestor.luta.C, gId),
        item: itId => D.itens[itId].nome,
        efeitoItem: (itId, alvoG) => itId === 'glicose' ? `${nomeGolpeCurto(alvoG)} recarregou energia.`
          : itId === 'reparo' ? 'Os erros no DNA diminuíram.' : 'Você recuperou vida e energia.'
      };
      const atualizarStatus = () => {
        hudVisual.statusInimigo = coletarStatusInimigo(gestor.luta);
        hudVisual.statusJogador = coletarStatusJogador(gestor.luta);
        atualizarHudPalco(gestor.app, gestor.luta, gestor.clinico);
      };
      await cena.reproduzirEventosTurno(paginar(res.eventos, gestor.luta, nomes), gestor.luta, {
        velocidade2x: gestor.app.velocidade2x,
        onSom: s => tocar(s),
        onProgressoHud: parcial => {
          Object.assign(hudVisual, parcial);
          atualizarHudPalco(gestor.app, gestor.luta, gestor.clinico);
        },
        onHud: atualizarStatus,
        onTexto: msg => {
          promDigitacaoAtual = escreverCaixaTexto(elTexto, msg);
        },
        aguardarClique: () => aguardarCliqueCaixaTexto(elTexto)
      });

      if (gestor.luta.run.inst >= 80 && !res.encerrada) {
        tocar('alarme');
      }

      if (res.encerrada) {
        hudVisual = null;
        textoCombateAtual = '';
        animandoTurno = false;
        gestor.concluirLuta();
        return;
      }
    } catch (err) {
      console.warn(err);
    }

    resolverAvancoTexto = null;
    concluirDigitacaoAtual = null;
    hudVisual = null;
    textoCombateAtual = '';
    animandoTurno = false;
    atualizarHudPalco(gestor.app, gestor.luta, gestor.clinico);
    renderizarTela(gestor.app, gestor.luta, gestor.clinico);
  }

  // ==================== DICA CONTEXTUAL ÚNICA (SEM POLUIÇÃO DE TEXTO!) ====================
  function obterMensagemCombateContextual(luta) {
    const infoL = TX.lutas[luta.C.id] || {};

    /* 1. Tutorial único da faixa "Vem aí" (desativado junto com a faixa "Vem aí"; mantido comentado caso queira reativar):
    if (luta.ci === 0 && luta.t === 0 && !gestor.viuDica('tut_anuncio')) {
      gestor.marcarDicaVista('tut_anuncio');
      return infoL.tutorial[0];
    }
    */
    // 2. Tutorial único quando recebe a primeira trava/redução (prioridade mesmo após ação inimiga!)
    if ((luta.p.debA > 0 || luta.p.preso) && luta.eq.includes('freio') && !gestor.viuDica('tut_freio')) {
      gestor.marcarDicaVista('tut_freio');
      return TX.lutas.b1.tutorial[1];
    }
    if (textoCombateAtual) return textoCombateAtual;
    // 3. Aviso de novo subclone ao repetir após derrota
    if (luta.derrotas > 0 && luta.t === 0) {
      return `${TX.mensagensCombate.subclone} ${infoL.dica || ''}`;
    }
    // 4. Dica do chefe aparece APENAS UMA VEZ na 1ª vez que enfrenta cada adversário!
    const chaveChefe = `dica_${luta.C.id}`;
    if (luta.t === 0 && !gestor.viuDica(chaveChefe)) {
      gestor.marcarDicaVista(chaveChefe);
      return `Dica: ${infoL.dica}`;
    }
    return TX.mensagensCombate.aguardando;
  }

  // ==================== RENDERIZAÇÃO DE CADA TELA ====================
  function renderizarTela(app, luta, clinico) {
    if (app.tela === 'titulo') {
      const possuiSave = gestor.temSave();
      painel.innerHTML = `
        <nav class="menu-rpg" aria-label="Menu inicial">
          ${possuiSave ? `
            <button type="button" class="btn-menu-rpg destaque" id="btn-continuar">
              <span>▶ Continuar Jornada</span>
              <span class="menu-nota">Salvo</span>
            </button>
          ` : ''}
          <button type="button" class="btn-menu-rpg ${possuiSave ? '' : 'destaque'}" id="btn-comecar">
            <span>▶ Nova Partida</span>
            <span class="menu-nota">Jogar</span>
          </button>
          <button type="button" class="btn-menu-rpg" id="btn-ver-14">
            <span>✦ Coleção Celular</span>
            <span class="menu-nota">${app.conhecidos14.length}/14</span>
          </button>
          <button type="button" class="btn-menu-rpg" id="btn-como-jogar">
            <span>? Como Jogar</span>
            <span class="menu-nota">Tutorial</span>
          </button>
          ${possuiSave ? `
            <button type="button" class="btn-menu-rpg discreto" id="btn-apagar-save">
              <span>↺ Apagar Progresso</span>
            </button>
          ` : ''}
        </nav>
        <div class="rodape-aviso" role="note">${escaparHtml(TX.avisoInicial)}</div>
        <div class="marca-lab"><img src="./arte/logo_labsinal.png" alt="" width="48" height="48"><span>LabSinal - UFRGS™</span></div>
      `;
      painel.querySelector('#btn-continuar')?.addEventListener('click', () => {
        tocar('selecao');
        gestor.carregarSave();
      });
      painel.querySelector('#btn-comecar').addEventListener('click', () => {
        tocar('selecao');
        gestor.irParaTela('modo');
      });
      painel.querySelector('#btn-ver-14').addEventListener('click', () => {
        tocar('selecao');
        abrirModalMedalha14();
      });
      painel.querySelector('#btn-como-jogar').addEventListener('click', () => {
        tocar('selecao');
        abrirModalComoJogar();
      });
      painel.querySelector('#btn-apagar-save')?.addEventListener('click', () => {
        tocar('voltar');
        dlgApagar.showModal();
      });
      return;
    }

    if (app.tela === 'modo') {
      painel.innerHTML = `
        <div class="cartao-membrana">
          <h1 class="titulo-secao">Como prefere jogar?</h1>
          <div class="cartao-traco">
            <strong style="font-size:1.05rem;color:var(--clone-claro);">Modo História (20 a 25 min)</strong>
            <p class="texto-corrido" style="font-size:0.9rem;">O clone contra seis defesas do corpo, com encontros e escolhas. Depois a virada: com as pistas, você cuida da Cida junto com a equipe.</p>
            <button type="button" class="btn-primario" id="btn-modo-historia">Modo História</button>
          </div>
          <div class="cartao-traco">
            <strong style="font-size:1.05rem;color:var(--terap-claro);">Modo Expresso (~5 min)</strong>
            <p class="texto-corrido" style="font-size:0.9rem;">Para palestras e eventos: 3 defesas, a virada e o cuidado.</p>
            <button type="button" class="btn-secundario" id="btn-modo-expresso">Modo Expresso</button>
          </div>
          <button type="button" class="btn-secundario" id="btn-voltar-titulo">Voltar</button>
        </div>
      `;
      painel.querySelector('#btn-modo-historia').addEventListener('click', () => {
        tocar('selecao');
        modoEscolhido = 'historia';
        gestor.irParaTela('tecido');
      });
      painel.querySelector('#btn-modo-expresso').addEventListener('click', () => {
        tocar('selecao');
        modoEscolhido = 'expresso';
        gestor.irParaTela('tecido');
      });
      painel.querySelector('#btn-voltar-titulo').addEventListener('click', () => {
        tocar('voltar');
        gestor.irParaTela('titulo');
      });
      return;
    }

    if (app.tela === 'tecido') {
      painel.innerHTML = `
        <div class="cartao-membrana">
          <h1 class="titulo-secao">Onde a história começa?</h1>
          ${Object.entries(TX.tecidos).map(([id, t]) => `
            <div class="cartao-traco cartao-tecido">
              <div style="display:flex;align-items:center;gap:10px;">
                <span class="mini-sprite" style="background-image:url('./arte/sp_clone_${id}_frente.png');" aria-hidden="true"></span>
                <div>
                  <strong style="font-size:1.02rem;color:var(--clone-claro);">${escaparHtml(t.nome)}</strong>
                  <p class="texto-corrido" style="font-size:0.88rem;">${escaparHtml(t.simples)}</p>
                  <p class="texto-corrido" style="font-size:0.8rem;color:var(--tecido-creme);">🧭 ${escaparHtml(t.trajeto)}</p>
                </div>
              </div>
              <details class="saiba-mais"><summary>Ciência por trás</summary>
                <p class="texto-corrido" style="font-size:0.86rem;">${escaparHtml(t.ciencia)}</p>${renderizarRefsHtml(t.refs)}
              </details>
              <button type="button" class="btn-primario" data-tecido="${id}" aria-label="Começar em: ${escaparHtml(t.nome)}">▶ Começar</button>
            </div>
          `).join('')}
          <button type="button" class="btn-secundario" id="btn-voltar-modo">Voltar</button>
        </div>
      `;
      painel.querySelectorAll('[data-tecido]').forEach(btn => btn.addEventListener('click', () => {
        tocar('transicao');
        gestor.iniciarPartida(modoEscolhido, btn.dataset.tecido);
      }));
      painel.querySelector('#btn-voltar-modo').addEventListener('click', () => {
        tocar('voltar');
        gestor.irParaTela('modo');
      });
      return;
    }

    if (app.tela === 'dialogo' && app.dialogo) {
      const falas = TX.dialogos[app.dialogo.id];
      const atual = falas[app.dialogo.passo];
      const quem = TX.personagens[atual.quem];
      painel.innerHTML = `
        <div class="cartao-membrana dialogo-caixa">
          <img src="./arte/${app.dialogo.id === 'prologo' ? `vin_${TX.laminas.displasia.vinheta}` : 'vin_equipe'}.png" alt="" width="288" height="192" style="image-rendering:pixelated;border-radius:8px;width:min(100%,288px);height:auto;align-self:center;margin:0 auto 10px;display:block;">
          <div class="dialogo-topo">
            ${retratoHtml(atual.quem)}
            <div>
              <strong style="font-size:1.1rem;color:var(--energia);">${escaparHtml(quem.nome)}</strong>
              <div style="font-size:0.84rem;color:var(--tecido-creme);">${escaparHtml(quem.papel)}</div>
            </div>
          </div>
          <p class="texto-corrido dialogo-fala">${escaparHtml(atual.fala)}</p>
          <div class="linha-botoes">
            <button type="button" class="btn-primario" id="btn-dialogo">Continuar (${app.dialogo.passo + 1}/${falas.length})</button>
            ${falas.length > 3 && app.dialogo.passo < falas.length - 1 ? '<button type="button" class="btn-secundario" id="btn-pular-dialogo">Pular</button>' : ''}
          </div>
        </div>
      `;
      painel.querySelector('#btn-dialogo').addEventListener('click', () => {
        tocar('selecao');
        gestor.avancarDialogo(falas.length);
      });
      painel.querySelector('#btn-pular-dialogo')?.addEventListener('click', () => {
        tocar('voltar');
        gestor.avancarDialogo(0);
      });
      return;
    }

    if (app.tela === 'questoes') {
      const pre = app.respostasAula.pre.length === 0;
      painel.innerHTML = `
        <form class="cartao-membrana" id="form-aula">
          <span class="tag-pill">Modo aula: ${pre ? 'antes' : 'depois'}</span>
          <h1 class="titulo-secao">${escaparHtml(TX.aula.titulo)}</h1>
          <p class="aviso-fixo" style="margin:0;">${escaparHtml(TX.aula.aviso)}</p>
          ${TX.aula.perguntas.map((q, i) => `
            <label class="campo-aula">${i + 1}. ${escaparHtml(q)}
              <textarea name="q${i}" maxlength="240" rows="2"></textarea>
            </label>
          `).join('')}
          <button type="submit" class="btn-primario">${pre ? 'Começar' : 'Ver o resumo'}</button>
        </form>
      `;
      painel.querySelector('#form-aula').addEventListener('submit', ev => {
        ev.preventDefault();
        tocar('transicao');
        const dados = new FormData(ev.target);
        gestor.responderQuestoes(TX.aula.perguntas.map((_, i) => String(dados.get(`q${i}`) || '').trim()));
      });
      return;
    }

    if (app.tela === 'encontro' && app.encontro) {
      const enc = app.encontro;
      const tx = TX.encontros[enc.id];
      const E = D.encontros[enc.id];
      const ultimo = enc.log[enc.log.length - 1];
      painel.innerHTML = enc.encerrado ? `
        <div class="cartao-papel">
          <span class="tag-pill">${enc.v ? 'Passou' : 'Contido'}</span>
          <h1 class="titulo-secao">${escaparHtml(tx.titulo)}</h1>
          ${vinhetaHtml(tx.vinheta)}
          <p class="texto-corrido">${escaparHtml(!enc.v ? tx.derrota : enc.recrutou ? tx.recrutou : tx.vitoria)}</p>
          ${enc.v ? cartaoPista(tx.pista) : ''}
          <details class="saiba-mais"><summary>Ciência por trás</summary>
            <p class="texto-corrido" style="font-size:0.9rem;">${escaparHtml(tx.ciencia)}</p>${renderizarRefsHtml(tx.refs)}
          </details>
        </div>
        <button type="button" class="btn-primario" id="btn-sair-encontro">Continuar</button>
      ` : `
        <div class="cartao-membrana">
          <span class="tag-pill">${E.sorteio ? 'Encontro aleatório' : 'Encontro'}: rodada ${enc.passo + 1} de ${E.ameacas.length}</span>
          <h1 class="titulo-secao">${escaparHtml(tx.titulo)}</h1>
          ${enc.passo === 0 ? `<p class="texto-corrido" style="font-size:0.9rem;">${escaparHtml(tx.intro)}</p>` : `<p class="texto-corrido" style="font-size:0.9rem;">${enc.acertou ? 'Boa escolha!' : 'Essa resposta protegeu pouco.'} Você perdeu ${ultimo.dano} de integridade.</p>`}
          <div class="hud-trilho" style="height:12px;"><div class="hud-preenchimento" style="width:${enc.vida}%;background:#E0559A;"></div></div>
          <div style="font-size:0.84rem;">Integridade ${enc.vida}/${E.integridade}${enc.escudo ? ' • Protegida' : ''}${enc.recruta ? ` • Recados ${enc.recruta}/${E.recrutaMeta}` : ''}</div>
          <p class="aviso-fixo" style="margin:0;">${escaparHtml(tx.ameacas[E.ameacas[enc.passo]])}</p>
          ${Object.entries(tx.respostas).map(([id, [nome, desc]]) => `
            <button type="button" class="btn-menu-rpg" data-resposta="${id}"><span>${escaparHtml(nome)}</span><span class="sub-botao">${escaparHtml(desc)}</span></button>
          `).join('')}
        </div>
      `;
      painel.querySelectorAll('[data-resposta]').forEach(btn => btn.addEventListener('click', () => {
        tocar('selecao');
        gestor.responderEncontro(btn.dataset.resposta);
        tocar(gestor.app.encontro.encerrado ? (gestor.app.encontro.v ? 'vitoria' : 'derrota') : 'acerto');
      }));
      painel.querySelector('#btn-sair-encontro')?.addEventListener('click', () => {
        tocar('transicao');
        gestor.avancarDeEncontro();
      });
      return;
    }

    if (app.tela === 'mapa') {
      const C = D.chefes[app.ciAtual];
      const infoL = TX.lutas[C.id] || {};
      const mostrarDicaNpc = !gestor.viuDica('mapa_npc') && app.npcsConversados.length === 0;

      painel.innerHTML = `
        <div class="cartao-membrana">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span class="tag-pill">${escaparHtml(infoL.ato || '')}</span>
            <span style="font-size:0.82rem;color:var(--tecido-creme);">${escaparHtml(D.estagios[app.run.est].nome)}</span>
          </div>
          <div id="mapa-fala-npc" class="aviso-fixo" hidden></div>
          ${mostrarDicaNpc ? `<p id="dica-unica-mapa" class="texto-corrido" style="font-size:0.84rem;color:var(--tecido-creme);">💡 Toque no mapa para andar (ou use as setas). Há lâminas de microscópio escondidas e células para conversar.</p>` : ''}
          <button type="button" class="btn-primario" id="btn-iniciar-luta">▶ Enfrentar ${escaparHtml(C.nome)}</button>
          <div class="mapa-ferramentas">
            <div class="mapa-conversas" role="group" aria-label="Conversar com as células">
              ${TX.falasMapa.map((npc, i) => `<button type="button" class="btn-conversa" data-npc="${i}"><span aria-hidden="true">💬</span>${escaparHtml(npc.nome)}</button>`).join('')}
            </div>
            <div class="dpad" role="group" aria-label="Andar no mapa">
              ${[['←', -1, 0, 'esquerda'], ['↑', 0, -1, 'cima'], ['↓', 0, 1, 'baixo'], ['→', 1, 0, 'direita']].map(([s, dx, dy, n]) => `<button type="button" class="btn-dpad dpad-${n}" data-dx="${dx}" data-dy="${dy}" aria-label="Andar para ${n}">${s}</button>`).join('')}
            </div>
          </div>
          <div class="linha-botoes">
            <button type="button" class="btn-secundario btn-leve" id="btn-laminas">🔬 Lâminas <span id="contador-laminas">${app.laminas.length}/${LAMINAS_MAPA.length}</span></button>
            ${app.passoSeq > 0 || app.modo === 'expresso' ? `<button type="button" class="btn-secundario btn-leve" id="btn-rever-prep">🎒 Golpes e Mochila</button>` : ''}
          </div>
        </div>
      `;
      painel.querySelectorAll('[data-npc]').forEach(btn => {
        btn.addEventListener('click', () => {
          tocar('selecao');
          mostrarFalaNpc(Number(btn.dataset.npc));
        });
      });
      painel.querySelector('#btn-laminas').addEventListener('click', () => {
        tocar('selecao');
        abrirModalLaminas();
      });
      painel.querySelectorAll('[data-dx]').forEach(btn => btn.addEventListener('click', () => cena.andarPasso(Number(btn.dataset.dx), Number(btn.dataset.dy))));
      painel.querySelector('#btn-iniciar-luta').addEventListener('click', () => {
        tocar('transicao');
        textoCombateAtual = '';
        gestor.comecarCombate();
      });
      painel.querySelector('#btn-rever-prep')?.addEventListener('click', () => {
        tocar('selecao');
        gestor.irParaTela('preparacao');
      });
      return;
    }

    if (app.tela === 'luta' && luta) {
      const gAnuncio = luta.anuncio ? luta.C.golpes[luta.anuncio] : null;
      const dAnuncio = luta.anuncio ? TX.golpesInimigosDescricao[luta.anuncio] : null;
      const leg = golpesLegais(luta);
      const semEnergia = leg.length === 0;
      const msgTurno = obterMensagemCombateContextual(luta);
      const totalItens = Object.values(luta.run.itens).reduce((s, n) => s + (n || 0), 0);
      const descNec = TX.golpesDescricao.necrose;

      painel.innerHTML = `
        ${/* Aviso "Vem aí" desativado (para reativar, descomente este bloco e o listener #btn-faixa-anuncio abaixo):
        `<button type="button" class="faixa-anuncio" id="btn-faixa-anuncio" aria-label="Próximo ataque inimigo (toque para detalhes)">
          <div>
            <div class="faixa-anuncio-titulo">! Vem aí: ${escaparHtml(dAnuncio?.nomeCurto || gAnuncio?.nome || '–')}</div>
            <div class="faixa-anuncio-detalhe">${escaparHtml(dAnuncio?.resumo || '')}</div>
          </div>
          <span style="font-size:0.8rem;color:var(--energia);font-weight:700;">?</span>
        </button>`
        */ ''}

        <div class="caixa-texto" id="caixa-texto-combate" role="region" aria-label="Mensagem do turno"></div>

        <div class="grade-golpes" role="group" aria-label="Seus golpes">
          ${semEnergia ? `
            <div class="cartao-golpe-wrap necrose">
              <button type="button" class="btn-golpe necrose" data-golpe="necrose">
                <div class="golpe-topo">
                  ${iconeGolpeHtml('necrose')}
                  <span class="golpe-nome">${escaparHtml(descNec.nomeCurto)}</span>
                </div>
                <div class="golpe-meta">
                  <span>Dano ${D.golpes.necrose.poder}</span>
                  <span class="golpe-pp-badge">Emergência</span>
                </div>
                <span class="golpe-simples">${escaparHtml(descNec.simples)}</span>
              </button>
              <div class="golpe-rodape-info">
                <button type="button" class="chip-status-duvida" data-info-status="necrose" aria-label="O que significa ${escaparHtml(descNec.statusNome)}?">
                  <span>${escaparHtml(descNec.statusNome)}</span>
                  <span class="bolinha-interrogacao" aria-hidden="true">?</span>
                </button>
              </div>
            </div>
          ` : luta.eq.map(g => {
            const G = D.golpes[g];
            const descG = TX.golpesDescricao[g] || {};
            const bloq = motivoBloqueioGolpe(luta, g);
            const ppAtual = luta.run.pp[g];
            let rotuloBloq = '';
            if (bloq === 'recarga') rotuloBloq = `Descansando ${luta.p.rec[g]}`;
            else if (bloq === 'sem_pp') rotuloBloq = 'Sem Energia';
            return `
              <div class="cartao-golpe-wrap ${bloq ? 'bloqueado' : ''}">
                <button type="button" class="btn-golpe ${bloq ? 'bloqueado' : ''}" data-golpe="${g}" ${bloq ? 'disabled' : ''}>
                  <div class="golpe-topo">
                    ${iconeGolpeHtml(g)}
                    <span class="golpe-nome">${escaparHtml(descG.nomeCurto || G.nome)}</span>
                  </div>
                  <div class="golpe-meta">
                    <span>${rotuloDano(g, luta)}</span>
                    ${rotuloBloq
                      ? `<span class="golpe-motivo-bloqueio">${escaparHtml(rotuloBloq)}</span>`
                      : `<span class="golpe-pp-badge">⚡ ${ppAtual}/${G.pp}</span>`}
                  </div>
                  <span class="golpe-simples">${escaparHtml(descG.simples)}</span>
                </button>
                <div class="golpe-rodape-info">
                  <button type="button" class="chip-status-duvida" data-info-status="${g}" aria-label="O que significa ${escaparHtml(descG.statusNome || descG.nomeCurto || G.nome)}?">
                    <span>${escaparHtml(descG.statusNome || '')}</span>
                    <span class="bolinha-interrogacao" aria-hidden="true">?</span>
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="barra-utilidades">
          <button type="button" class="btn-util" id="btn-mochila-luta">Mochila (${totalItens})</button>
          <button type="button" class="btn-util" id="btn-ajuda-luta">? Guia</button>
          <button type="button" class="btn-util ${app.velocidade2x ? 'ativo' : ''}" id="btn-vel-luta" aria-pressed="${app.velocidade2x}">
            ${app.velocidade2x ? 'Vel. 2×' : 'Vel. 1×'}
          </button>
        </div>
      `;

      const elCaixa = painel.querySelector('#caixa-texto-combate');
      promDigitacaoAtual = escreverCaixaTexto(elCaixa, msgTurno);

      /* Listener da faixa "Vem aí" comentado caso queira reativar:
      painel.querySelector('#btn-faixa-anuncio')?.addEventListener('click', () => {
        tocar('selecao');
        abrirModalAjudaLuta(luta);
      });
      */

      painel.querySelectorAll('[data-info-status]').forEach(btn => {
        btn.addEventListener('click', ev => {
          ev.stopPropagation();
          tocar('selecao');
          abrirModalGolpe(btn.dataset.infoStatus, true);
        });
      });

      painel.querySelectorAll('button[data-golpe]').forEach(btn => {
        const gId = btn.dataset.golpe;
        let timerLongo = null;
        let abriuFicha = false;
        btn.addEventListener('pointerdown', () => {
          abriuFicha = false;
          timerLongo = setTimeout(() => {
            abriuFicha = true;
            tocar('selecao');
            abrirModalGolpe(gId);
          }, 450);
        });
        const cancelarLongo = () => {
          if (timerLongo) {
            clearTimeout(timerLongo);
            timerLongo = null;
          }
        };
        btn.addEventListener('pointerup', cancelarLongo);
        btn.addEventListener('pointerleave', cancelarLongo);
        btn.addEventListener('pointercancel', cancelarLongo);
        btn.addEventListener('click', ev => {
          ev.stopPropagation();
          if (abriuFicha) {
            ev.preventDefault();
            abriuFicha = false;
            return;
          }
          textoCombateAtual = '';
          dispararAcaoJogador({ golpe: gId });
        });
      });

      painel.querySelector('#btn-mochila-luta').addEventListener('click', () => {
        tocar('selecao');
        abrirModalMochila(luta);
      });
      painel.querySelector('#btn-ajuda-luta').addEventListener('click', () => {
        tocar('selecao');
        abrirModalAjudaLuta(luta);
      });
      painel.querySelector('#btn-vel-luta').addEventListener('click', () => {
        tocar('selecao');
        gestor.alternarVelocidade();
      });
      return;
    }

    if (app.tela === 'evolucao') {
      const ev = app.evolucaoPendente;
      painel.innerHTML = `
        <div class="cartao-membrana">
          <span class="tag-pill">Mudança de Estágio</span>
          <h1 class="titulo-secao">${escaparHtml(ev?.para?.nome || '')}</h1>
          <p class="texto-corrido">${escaparHtml(TX.evolucoes[ev?.para?.id] || '')}</p>
          <button type="button" class="btn-primario" id="btn-avancar-evolucao">Continuar</button>
        </div>
      `;
      painel.querySelector('#btn-avancar-evolucao').addEventListener('click', () => {
        tocar('selecao');
        gestor.avancarDeEvolucao();
      });
      return;
    }

    if (app.tela === 'relatorio') {
      const rel = app.relatorioAtual;
      const pv = app.posVitoriaAtual;
      const ganhosLista = pv?.itensRecebidos
        ? Object.entries(pv.itensRecebidos).map(([k, n]) => `${TX.itensDescricao[k]?.nomeCurto || D.itens[k].nome} ×${n}`).join(', ')
        : '';
      const novosGolpesLista = pv?.novosGolpes?.length
        ? pv.novosGolpes.map(g => nomeGolpeCurto(g)).join(', ')
        : '';
      const maisUsadoCurto = rel?.golpeMaisUsadoId ? nomeGolpeCurto(rel.golpeMaisUsadoId) : '–';

      painel.innerHTML = `
        <div class="cartao-membrana">
          <span class="tag-pill">${escaparHtml(TX.mensagensCombate.vitoria)}</span>
          <h1 class="titulo-secao">Relatório de Biópsia</h1>
          <div class="grade-metricas">
            <div class="metrica-box"><span class="metrica-rotulo">Estágio</span><span class="metrica-valor">${escaparHtml(rel?.estagioNome || '')}</span></div>
            <div class="metrica-box"><span class="metrica-rotulo">Turnos</span><span class="metrica-valor">${rel?.turnos ?? 0}</span></div>
            <div class="metrica-box"><span class="metrica-rotulo">Erros no DNA</span><span class="metrica-valor">${rel?.instabilidade ?? 10}%</span></div>
            <div class="metrica-box"><span class="metrica-rotulo">Mais usado</span><span class="metrica-valor">${escaparHtml(maisUsadoCurto)}</span></div>
          </div>
          ${cartaoPista(TX.lutas[rel?.chefeId]?.pista)}
          ${pv?.tipoRecuperacao === 'centro_metabolico'
            ? `<p class="texto-corrido" style="font-size:0.9rem;color:var(--terap-claro);">Vida e energia cheias, e menos erros no DNA.</p>`
            : ''}
          ${novosGolpesLista ? `<p class="texto-corrido" style="font-size:0.9rem;"><strong>Novos golpes liberados:</strong> ${escaparHtml(novosGolpesLista)}</p>` : ''}
          ${ganhosLista ? `<p class="texto-corrido" style="font-size:0.9rem;"><strong>Na mochila:</strong> +${escaparHtml(ganhosLista)}</p>` : ''}
          <button type="button" class="btn-primario" id="btn-avancar-relatorio">Ver Biologia Real</button>
        </div>
      `;
      painel.querySelector('#btn-avancar-relatorio').addEventListener('click', () => {
        tocar('selecao');
        gestor.avancarDeRelatorio();
      });
      return;
    }

    if (app.tela === 'cartao') {
      const C = D.chefes[app.ciAtual];
      const infoL = TX.lutas[C.id] || {};
      const novosG = app.posVitoriaAtual?.novosGolpes || [];

      painel.innerHTML = `
        <div class="cartao-papel">
          <span class="tag-pill">Na Vida Real</span>
          <h1 class="titulo-secao">${escaparHtml(C.nome)}</h1>
          ${vinhetaHtml(infoL.vinheta)}
          <p class="texto-corrido">${escaparHtml(infoL.cartao || '')}</p>
          ${infoL.refs?.length ? `
            <details class="saiba-mais">
              <summary>Fonte científica</summary>
              ${renderizarRefsHtml(infoL.refs)}
            </details>
          ` : ''}
        </div>
        ${novosG.length ? `
          <div class="cartao-membrana">
            <span style="font-size:0.84rem;color:var(--tecido-creme);">Toque se quiser conhecer os novos golpes liberados:</span>
            <div class="linha-botoes">
              ${novosG.map(gId => `
                <button type="button" class="btn-secundario" style="min-height:42px;font-family:var(--fonte-rpg);font-size:0.86rem;display:flex;align-items:center;justify-content:center;gap:6px;" data-abrir-novo-g="${gId}">
                  ${iconeGolpeHtml(gId)} ${escaparHtml(nomeGolpeCurto(gId))}
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}
        <button type="button" class="btn-primario" id="btn-avancar-cartao">Continuar</button>
      `;
      painel.querySelectorAll('[data-abrir-novo-g]').forEach(btn => {
        btn.addEventListener('click', () => {
          tocar('selecao');
          abrirModalGolpe(btn.dataset.abrirNovoG);
        });
      });
      painel.querySelector('#btn-avancar-cartao').addEventListener('click', () => {
        tocar('selecao');
        gestor.avancarDeCartao();
      });
      return;
    }

    if (app.tela === 'evento') {
      painel.innerHTML = `
        <div class="cartao-membrana">
          <span class="tag-pill">Vizinhança do Tumor</span>
          <h1 class="titulo-secao">Escolha 1 de 2 Traços</h1>
          <div class="grade-tracos">
            ${app.opcoesEvento.map(tId => {
              const T = D.tracos[tId];
              const dT = TX.tracosDescricao[tId] || {};
              const hCard = dT.cartaoId ? TX.hallmarks14.find(x => x.id === dT.cartaoId) : null;
              return `
                <div class="cartao-traco">
                  <div style="display:flex;align-items:center;gap:8px;">
                    ${hCard ? iconeHallmarkHtml(hCard.numero) : ''}
                    <strong style="font-size:1.02rem;color:var(--energia);">${escaparHtml(dT.nomeCurto || T.nome)}</strong>
                  </div>
                  <p class="texto-corrido" style="font-size:0.9rem;">${escaparHtml(dT.resumo || '')}</p>
                  <details class="saiba-mais"><summary>Ciência por trás</summary>
                    <p class="texto-corrido" style="font-size:0.88rem;">${escaparHtml(hCard ? `${hCard.tela} ${hCard.saibaMais}` : dT.biologia || '')}</p>
                    ${renderizarRefsHtml(hCard ? hCard.refs : dT.refs)}
                  </details>
                  <button type="button" class="btn-primario" data-escolher-traco="${tId}">Escolher ${escaparHtml(dT.nomeCurto || T.nome)}</button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
      painel.querySelectorAll('[data-escolher-traco]').forEach(btn => {
        btn.addEventListener('click', () => {
          tocar('buff');
          gestor.escolherTraco(btn.dataset.escolherTraco);
        });
      });
      return;
    }

    if (app.tela === 'interludio') {
      const infoInt = TX.lutas.interludio;
      const ultimoQuadro = interludioPasso >= infoInt.quadros.length - 1;
      painel.innerHTML = `
        <div class="cartao-papel">
          <span class="tag-pill">${interludioPasso + 1} de ${infoInt.quadros.length}</span>
          <h1 class="titulo-secao">${escaparHtml(infoInt.titulo)}</h1>
          <p class="texto-corrido">${escaparHtml(infoInt.quadros[interludioPasso])}</p>
          ${ultimoQuadro ? `<p class="texto-corrido" style="font-size:0.9rem;color:var(--terap-esc);">${escaparHtml(infoInt.cartao)}</p>` : ''}
        </div>
        <button type="button" class="btn-primario" id="btn-avancar-interludio">Continuar</button>
      `;
      painel.querySelector('#btn-avancar-interludio').addEventListener('click', () => {
        tocar('transicao');
        if (ultimoQuadro) {
          interludioPasso = 0;
          gestor.avancarDeInterludio();
        } else {
          interludioPasso += 1;
          sincronizarCenaETema(app, luta, clinico);
          renderizarTela(app, luta, clinico);
        }
      });
      return;
    }

    if (app.tela === 'preparacao') {
      const C = D.chefes[app.ciAtual];
      const infoL = TX.lutas[C.id] || {};
      const lib = liberados(app.ciAtual);
      const selecionados = new Set(app.equipados);
      if (!golpeInspecionadoPrep || !lib.includes(golpeInspecionadoPrep)) {
        golpeInspecionadoPrep = app.equipados[0] || lib[0];
      }
      const descFoco = TX.golpesDescricao[golpeInspecionadoPrep] || {};

      painel.innerHTML = `
        <div class="cartao-membrana">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="tag-pill">${escaparHtml(infoL.ato || 'Preparação')}</span>
            <span style="font-size:0.8rem;color:var(--tecido-creme);">Vida ${app.run.hp}/${D.estagios[app.run.est].hp} • DNA ${Math.round(app.run.inst)}%</span>
          </div>
          <h1 class="titulo-secao">Próximo: ${escaparHtml(C.nome)}</h1>
          <p class="aviso-fixo" style="margin:0;"><strong>Dica:</strong> ${escaparHtml(infoL.dica || '')}</p>
        </div>

        <div class="cartao-membrana">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:0.94rem;">Seus golpes (${selecionados.size}/4)</strong>
            <button type="button" class="btn-icone" id="btn-sugerir-golpes">Sugerir 4</button>
          </div>
          <div class="grade-prep-golpes">
            ${lib.map(g => {
              const G = D.golpes[g];
              const ativo = selecionados.has(g);
              const dG = TX.golpesDescricao[g] || {};
              return `
                <button type="button" class="chip-prep-golpe ${ativo ? 'selecionado' : ''}" data-toggle-golpe="${g}" aria-pressed="${ativo}">
                  <div style="display:flex;align-items:center;gap:6px;">
                    ${iconeGolpeHtml(g)}
                    <span style="font-weight:700;font-size:0.86rem;">${escaparHtml(dG.nomeCurto || G.nome)}</span>
                  </div>
                  <div style="display:flex;justify-content:space-between;font-size:0.75rem;color:var(--tecido-creme);">
                    <span>${ativo ? '✓ Equipado' : 'Toque p/ usar'}</span>
                    <span style="color:var(--energia);font-weight:700;">⚡ ${app.run.pp[g]}/${G.pp}</span>
                  </div>
                </button>
              `;
            }).join('')}
          </div>
          <div class="aviso-fixo" style="margin:0;font-size:0.84rem;display:flex;flex-direction:column;gap:5px;">
            <div>
              <strong>${escaparHtml(descFoco.nomeCurto || '')}:</strong> ${escaparHtml(descFoco.resumo || '')}
            </div>
            ${descFoco.statusNome ? `
              <div>
                <button type="button" class="chip-status-duvida" id="btn-prep-status-duvida" aria-label="Abrir o card do golpe">
                  <span>Abrir o card</span>
                  <span class="bolinha-interrogacao" aria-hidden="true">?</span>
                </button>
              </div>
            ` : ''}
          </div>
          <button type="button" class="btn-primario" id="btn-confirmar-prep">Ir para o Mapa</button>
        </div>
      `;

      painel.querySelector('#btn-prep-status-duvida')?.addEventListener('click', () => {
        tocar('selecao');
        abrirModalGolpe(golpeInspecionadoPrep, true);
      });

      painel.querySelectorAll('[data-toggle-golpe]').forEach(btn => {
        btn.addEventListener('click', () => {
          const g = btn.dataset.toggleGolpe;
          golpeInspecionadoPrep = g;
          const atual = [...gestor.app.equipados];
          const idx = atual.indexOf(g);
          if (idx >= 0) {
            if (atual.length > 1) {
              atual.splice(idx, 1);
              tocar('voltar');
              gestor.definirEquipados(atual);
            } else {
              renderizarTela(gestor.app, gestor.luta, gestor.clinico);
            }
          } else if (atual.length < D.regras.slots) {
            atual.push(g);
            tocar('selecao');
            gestor.definirEquipados(atual);
          } else {
            atual.shift();
            atual.push(g);
            tocar('selecao');
            gestor.definirEquipados(atual);
          }
        });
      });

      painel.querySelector('#btn-sugerir-golpes').addEventListener('click', () => {
        tocar('selecao');
        gestor.definirEquipados(golpesSugeridos(app.ciAtual));
      });

      painel.querySelector('#btn-confirmar-prep').addEventListener('click', () => {
        tocar('transicao');
        gestor.irParaMapaOuLuta();
      });
      return;
    }

    if (app.tela === 'derrota') {
      const C = D.chefes[app.ciAtual];
      const infoL = TX.lutas[C.id] || {};
      const rel = app.relatorioAtual;
      const chaveCausa = rel?.subcausa === 'necrose'
        ? 'necrose'
        : rel?.causa === 'catastrofe'
          ? 'catastrofe'
          : 'hp';

      painel.innerHTML = `
        <div class="cartao-membrana">
          <span class="tag-pill">${escaparHtml(TX.mensagensCombate.derrota)}</span>
          <h1 class="titulo-secao">${escaparHtml(C.nome)} conteve o clone</h1>
          ${chaveCausa === 'catastrofe' ? vinhetaHtml('fuso') : ''}
          <p class="texto-corrido">${escaparHtml(TX.derrotas[chaveCausa])}</p>
          <div class="aviso-fixo"><strong>Dica:</strong> ${escaparHtml(infoL.dica || '')}</div>
          <button type="button" class="btn-primario" id="btn-tentar-novo">Tentar de novo (novo subclone)</button>
          <button type="button" class="btn-secundario" id="btn-ajustar-derrota">Trocar golpes</button>
          ${app.derrotasSeguidas >= 2 ? `<button type="button" class="btn-secundario" id="btn-pular-virada">Seguir a história daqui</button>` : ''}
        </div>
      `;
      painel.querySelector('#btn-tentar-novo').addEventListener('click', () => {
        tocar('selecao');
        textoCombateAtual = '';
        gestor.tentarDeNovo();
      });
      painel.querySelector('#btn-ajustar-derrota').addEventListener('click', () => {
        tocar('selecao');
        gestor.voltarPreparacaoDaDerrota();
      });
      painel.querySelector('#btn-pular-virada')?.addEventListener('click', () => {
        tocar('transicao');
        gestor.irParaInterludio();
      });
      return;
    }

    if (app.tela === 'virada') {
      const p = app.viradaPasso;
      const diag = app.diagnostico;
      painel.innerHTML = `
        <div class="cartao-papel">
          <span class="tag-pill">A Virada (${p + 1}/2)</span>
          <h1 class="titulo-secao">${p === 0 ? 'Mudando de lado' : 'O dossiê da Íris'}</h1>
          <p class="texto-corrido">${escaparHtml(TX.virada.telas[p])}</p>
          ${p === 1 && diag ? `
            <div style="display:flex;flex-direction:column;gap:6px;margin-top:4px;">
              ${diag.pistas.map(pi => `
                <div style="background:rgba(27,20,48,0.08);padding:8px;border-radius:6px;border-left:4px solid var(--terap-med);">
                  <div style="font-weight:700;font-size:0.9rem;">Usou: ${escaparHtml(pi.golpe ? nomeGolpeCurto(pi.golpe) : pi.usou)}</div>
                  <div style="font-size:0.9rem;color:var(--terap-esc);">↳ No cuidado: ${escaparHtml(pi.fraqueza)}</div>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>
        <button type="button" class="btn-primario" id="btn-avancar-virada">
          ${p < 1 ? 'Abrir o dossiê' : 'Conhecer a equipe'}
        </button>
      `;
      painel.querySelector('#btn-avancar-virada').addEventListener('click', () => {
        tocar('transicao');
        gestor.avancarVirada();
      });
      return;
    }

    if (app.tela === 'clinico' && clinico) {
      const acoes = acoesClinicasDisponiveis(clinico);
      const outrosCenarios = [
        { id: 'insitu', rotulo: D.modoClinico.cenarios.insitu.nome },
        { id: 'invasivo', rotulo: D.modoClinico.cenarios.invasivo.nome },
        { id: 'metastatico', rotulo: D.modoClinico.cenarios.metastatico.nome }
      ];

      if (!clinico.encerrado) {
        const adaptadas = adaptacoesAtivas(clinico);
        const pares = parClinico ? paresClinicos(clinico, parClinico)
          : parClinico === '' ? acoes.filter(a => paresClinicos(clinico, a.id).length).map(a => a.id) : [];
        const podeCombinar = clinico.combinacoesUsadas < D.modoClinico.combinacao.usos;
        const aliado = clinico.sequencia.length ? nomeAcaoClinica(clinico.sequencia[clinico.sequencia.length - 1]) : '';
        painel.innerHTML = `
          <div class="cartao-membrana" style="padding:9px 10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <span class="tag-pill">${escaparHtml(D.modoClinico.cenarios[clinico.cen].nome)}</span>
              <span style="font-size:0.8rem;color:var(--terap-claro);">${clinico.alvoImune ? 'Há alvo para imunoterapia' : 'Sem alvo para imunoterapia'}</span>
            </div>
            <p class="texto-corrido" style="font-size:0.86rem;">${escaparHtml(parClinico ? `Combinar ${nomeAcaoClinica(parClinico)} com:` : clinico.ciclo === 0 ? TX.clinico.explicacao : `Último ciclo: ${aliado}.`)}</p>
            ${avisoClinico ? `<p class="aviso-fixo" style="margin:0;font-size:0.86rem;">${escaparHtml(avisoClinico)}</p>` : ''}
            <div class="grade-clinico" role="group" aria-label="Ações de tratamento">
              ${acoes.map(a => {
                const bloq = parClinico !== null ? !pares.includes(a.id) : a.bloqueada;
                const tx = TX.clinico.acoes[a.id];
                return `
                <div class="acao-clinica-wrap">
                  <button type="button" class="btn-acao-clinica" data-acao-clinica="${a.id}" ${bloq ? 'disabled' : ''}>
                    <span style="font-weight:700;font-size:0.9rem;">${escaparHtml(a.nome)}${adaptadas.includes(a.id) ? ' <b class="menos">▼ rende menos</b>' : ''}</span>
                    <span class="golpe-simples">${escaparHtml(a.bloqueada ? a.motivo : tx.simples)}</span>
                    <span style="font-size:0.74rem;color:var(--energia);">Cansaço do corpo ${a.deltaTox > 0 ? '+' : ''}${a.deltaTox}</span>
                  </button>
                  <button type="button" class="btn-duvida-canto" data-info-terapia="${a.id}" aria-label="Saber mais sobre ${escaparHtml(a.nome)}">?</button>
                </div>`;
              }).join('')}
            </div>
            <div class="linha-botoes">
              ${parClinico !== null
                ? '<button type="button" class="btn-secundario" id="btn-cancelar-par">Cancelar combinação</button>'
                : `<button type="button" class="btn-secundario" id="btn-combinar" ${podeCombinar ? '' : 'disabled'}>${podeCombinar ? `Combinar dois (${D.modoClinico.combinacao.usos - clinico.combinacoesUsadas} restantes)` : 'Combinações usadas'}</button>`}
              <button type="button" class="btn-secundario" id="btn-biopsia" ${clinico.biopsia ? 'disabled' : ''}>Biópsia líquida</button>
            </div>
            ${clinico.biopsia && clinico.biopsiaCiclo === clinico.ciclo ? `
              <div class="aviso-fixo" style="margin:0;font-size:0.84rem;">
                <strong>Biópsia líquida:</strong> ${Math.round(clinico.biopsia.fracaoR * 100)}% das células são resistentes. Previsão da carga no próximo ciclo:
                ${clinico.biopsia.previsao.slice(0, 3).map(x => `${escaparHtml(nomeAcaoClinica(x.acao))} ${x.carga.toFixed(0)}`).join(' • ')}
              </div>` : ''}
            <div style="font-size:0.75rem;color:var(--tecido-creme);">${escaparHtml(TX.clinico.avisoTaxas)}</div>
          </div>
        `;
        const aplicar = acao => {
          const antes = adaptacoesAtivas(clinico);
          parClinico = null;
          avisoClinico = '';
          const novas = () => adaptacoesAtivas(clinico).filter(a => !antes.includes(a));
          gestor.escolherAcaoClinica(acao);
          document.querySelector('#palco-container').scrollIntoView({ block: 'nearest', behavior: 'instant' }); // a animação acontece no palco
          if (!clinico.encerrado && novas().length) {
            avisoClinico = TX.clinico.adaptacao[novas()[0]];
            tocar('debuff');
            renderizarTela(gestor.app, gestor.luta, gestor.clinico);
          }
        };
        painel.querySelectorAll('[data-acao-clinica]').forEach(btn => {
          btn.addEventListener('click', () => {
            tocar('selecao');
            const id = btn.dataset.acaoClinica;
            if (parClinico === '') {
              parClinico = id;
              renderizarTela(app, luta, clinico);
            } else aplicar(parClinico ? `${parClinico}+${id}` : id);
          });
        });
        painel.querySelectorAll('[data-info-terapia]').forEach(btn => btn.addEventListener('click', () => {
          tocar('selecao');
          abrirModalTerapia(btn.dataset.infoTerapia);
        }));
        painel.querySelector('#btn-combinar')?.addEventListener('click', () => {
          tocar('selecao');
          parClinico = '';
          avisoClinico = 'Escolha a primeira modalidade da combinação (cirurgia e pausa não combinam).';
          renderizarTela(app, luta, clinico);
        });
        painel.querySelector('#btn-cancelar-par')?.addEventListener('click', () => {
          tocar('voltar');
          parClinico = null;
          avisoClinico = '';
          renderizarTela(app, luta, clinico);
        });
        painel.querySelector('#btn-biopsia').addEventListener('click', () => {
          tocar('item');
          gestor.usarBiopsiaLiquida();
        });
      } else {
        const clRes = clinico.classificacao;
        painel.innerHTML = `
          <div class="cartao-papel">
            <span class="tag-pill">Fim dos 6 ciclos • ${escaparHtml(D.modoClinico.cenarios[clinico.cen].nome)}</span>
            <h1 class="titulo-secao">${escaparHtml(clRes.titulo)}</h1>
            <p class="texto-corrido">${escaparHtml(clRes.subtitulo)}</p>
            <p class="texto-corrido" style="font-size:0.9rem;">
              Carga inicial: <strong>${clinico.cargaInicial.toFixed(1)}</strong> → Final: <strong>${clinico.carga.toFixed(1)}</strong>
            </p>
          </div>

          <div class="cartao-membrana">
            <strong style="font-size:0.98rem;color:var(--energia);">E se fosse descoberto antes?</strong>
            <div class="linha-botoes">
              ${outrosCenarios.map(c => {
                const jaFez = app.resultadosClinicos[c.id];
                return `
                  <button type="button" class="${c.id === clinico.cen ? 'btn-secundario' : 'btn-primario'}" style="font-size:0.88rem;" data-cenario-clinico="${c.id}">
                    ${escaparHtml(c.rotulo)}${jaFez ? ` (${escaparHtml(jaFez.classificacao.titulo)})` : ''}
                  </button>
                `;
              }).join('')}
            </div>
            <button type="button" class="btn-secundario" id="btn-ir-final">Ver Resumo Final</button>
          </div>
        `;
        painel.querySelectorAll('[data-cenario-clinico]').forEach(btn => {
          btn.addEventListener('click', () => {
            tocar('selecao');
            parClinico = null;
            avisoClinico = '';
            gestor.iniciarModoClinico(btn.dataset.cenarioClinico);
          });
        });
        painel.querySelector('#btn-ir-final').addEventListener('click', () => {
          tocar('transicao');
          gestor.irParaFinal();
        });
      }
      return;
    }

    if (app.tela === 'final') {
      const conhecidos = new Set(app.conhecidos14);
      const resLista = Object.values(app.resultadosClinicos);
      painel.innerHTML = `
        <div class="cartao-papel">
          <span class="tag-pill">Ideias para Levar</span>
          <h1 class="titulo-secao">O que aprendemos aqui</h1>
          ${TX.final.frases.map(f => `<p class="texto-corrido">• ${escaparHtml(f)}</p>`).join('')}
        </div>

        <div class="cartao-membrana">
          <strong style="font-size:0.96rem;color:var(--energia);">Coleção (${conhecidos.size}/14, toque para abrir)</strong>
          <div class="grade-14">
            ${TX.hallmarks14.map(h => `
              <button type="button" class="celula-14 ${conhecidos.has(h.id) ? '' : 'desconhecido'}" data-final-h14="${h.id}" aria-label="${h.numero}. ${escaparHtml(h.titulo)}">
                ${iconeHallmarkHtml(h.numero)}
                <span>${h.numero}</span>
              </button>
            `).join('')}
          </div>
          ${resLista.length ? `
            <div style="font-size:0.86rem;color:var(--tecido-creme);">
              <strong>Resultados clínicos:</strong>
              ${resLista.map(r => `${escaparHtml(D.modoClinico.cenarios[r.cenario].nome)}: ${escaparHtml(r.classificacao.titulo)} (${r.cargaFinal})`).join(' • ')}
            </div>
          ` : ''}
          <strong style="font-size:0.96rem;color:var(--energia);">A árvore do seu clone</strong>
          <canvas id="arvore-final" width="640" height="240" class="arvore-final" role="img" aria-label="Linhagem do clone nas lutas e populações de células durante o tratamento"></canvas>
          <p class="texto-corrido" style="font-size:0.8rem;color:var(--tecido-creme);">À esquerda, as lutas: cada ramo que se fecha é um subclone contido. À direita, o tratamento: sensíveis, dormentes e resistentes.</p>
          <div class="linha-botoes">
            <button type="button" class="btn-secundario" id="btn-png">Baixar resumo (PNG)</button>
            <button type="button" class="btn-secundario" id="btn-desafio">Copiar link do desafio</button>
            ${app.aula ? '<button type="button" class="btn-secundario" id="btn-copiar-aula">Copiar respostas da aula</button>' : ''}
          </div>
          <button type="button" class="btn-primario" id="btn-jogar-novamente">Jogar de novo</button>
          <p class="texto-corrido" style="font-size:0.8rem;text-align:center;color:var(--tecido-creme);">
            ${escaparHtml(TX.final.creditosCurto)} • <a href="./CREDITOS.md" target="_blank" style="color:var(--adapt-claro);">Créditos e Artigos</a>
          </p>
        </div>
      `;
      const resArvore = app.resultadosClinicos.metastatico || resLista[0] || null;
      const arv = painel.querySelector('#arvore-final');
      desenharArvore(arv.getContext('2d'), 0, 0, arv.width, arv.height, app.linhagem, resArvore?.historico);
      painel.querySelector('#btn-png').addEventListener('click', () => {
        tocar('item');
        gerarCartaoPng({
          tecido: TX.tecidos[app.run.tecido]?.nome || 'Não informado',
          estagio: D.estagios[app.run.est].nome,
          hallmarks: conhecidos.size,
          laminas: app.laminas.length,
          dna: Math.round(app.run.inst),
          resultados: resLista.map(r => `${D.modoClinico.cenarios[r.cenario].nome}: ${r.classificacao.titulo}`),
          seed: app.seedBase,
          linhagem: app.linhagem,
          historico: resArvore?.historico
        });
      });
      const copiar = async (btn, texto) => {
        try {
          await navigator.clipboard.writeText(texto);
          btn.textContent = 'Copiado!';
        } catch {
          window.prompt('Copie o texto:', texto);
        }
      };
      painel.querySelector('#btn-desafio').addEventListener('click', ev => {
        tocar('selecao');
        copiar(ev.currentTarget, `${location.origin}${location.pathname}?seed=${app.seedBase}`);
      });
      painel.querySelector('#btn-copiar-aula')?.addEventListener('click', ev => {
        tocar('selecao');
        copiar(ev.currentTarget, JSON.stringify({ jogo: 'oncomon', v: 3, seed: app.seedBase, perguntas: TX.aula.perguntas, ...app.respostasAula }));
      });
      painel.querySelectorAll('[data-final-h14]').forEach(btn => {
        btn.addEventListener('click', () => {
          tocar('selecao');
          abrirModalMedalha14(btn.dataset.finalH14);
        });
      });
      painel.querySelector('#btn-jogar-novamente').addEventListener('click', () => {
        tocar('selecao');
        gestor.apagarSave();
      });
    }
  }

  gestor.inicializar();

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

iniciarApp().catch(err => {
  console.error('Erro ao iniciar Oncomon:', err);
});
