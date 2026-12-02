// Interface HTML nítida e acessível (linguagem Ensino Médio, dicas contextuais únicas, ícones 24x24).

import { D, liberados, golpesSugeridos, golpesLegais, motivoBloqueioGolpe } from './motor.js';
import { acoesClinicasDisponiveis } from './clinico.js';
import { criarGerenciadorEstado } from './estado.js';
import { RenderizadorCena, NPCS_MAPA, reduzMovimento } from './cena.js';
import { alternarSom, tocar, iniciarTema, pararTema } from './som.js';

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
  let textoCombateAtual = '';
  let timerDigitacao = null;
  let textoCompletoPendente = '';
  let golpeInspecionadoPrep = null;

  const nomeGolpeCurto = gId => TX.golpesDescricao[gId]?.nomeCurto || D.golpes[gId]?.nome || gId;
  const nomeGolpeInimigoCurto = (chefe, gId) => TX.golpesInimigosDescricao[gId]?.nomeCurto || chefe.golpes[gId]?.nome || gId;

  const gestor = criarGerenciadorEstado((app, luta, clinico) => {
    atualizarCabecalho(app);
    sincronizarCenaETema(app, luta, clinico);
    atualizarHudPalco(app, luta, clinico);
    if (!animandoTurno) {
      renderizarTela(app, luta, clinico);
    }
  });

  function atualizarCabecalho(app) {
    contador14Topo.textContent = `${app.conhecidos14.length}/14`;
    const rotulos = {
      titulo: 'Início',
      modo: 'Modo de Jogo',
      mapa: app.modo === 'expresso' ? 'Trajeto Expresso' : 'Mapa do Corpo',
      luta: D.chefes[app.ciAtual]?.nome || 'Combate',
      evolucao: 'Transformação',
      relatorio: 'Biópsia',
      cartao: 'Biologia Real',
      evento: 'Vizinhança Celular',
      interludio: 'Diagnóstico',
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
      const hpP = Math.max(0, Math.round(luta.p.hp));
      const hpE = Math.max(0, Math.round(luta.e.hp));
      const pctE = Math.max(0, Math.min(100, (hpE / luta.C.hp) * 100));
      const pctP = Math.max(0, Math.min(100, (hpP / luta.p.hpM) * 100));
      const corHp = pctP > 50 ? '#E0559A' : pctP > 25 ? '#F6D84A' : '#E8483F';
      const inst = Math.min(100, Math.round(luta.run.inst));
      const corInst = inst >= 80 ? '#E8483F' : inst >= 60 ? '#F6D84A' : '#8EC5F2';

      palcoHud.innerHTML = `
        <div class="hud-box hud-inimigo">
          <div class="hud-linha-topo">
            <span class="hud-nome">${escaparHtml(luta.C.nome)}</span>
            <span class="hud-num">T${luta.t || 1}</span>
          </div>
          <div class="hud-barra-linha">
            <span class="hud-rotulo">Controle</span>
            <div class="hud-trilho"><div class="hud-preenchimento" style="width:${pctE}%;background:#1E9486;"></div></div>
          </div>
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
            <span class="hud-rotulo">DNA</span>
            <div class="hud-trilho"><div class="hud-preenchimento" style="width:${inst}%;background:${corInst};"></div></div>
            <span class="hud-num" style="min-width:28px;text-align:right;color:${inst >= 60 ? '#F6D84A' : '#FBE0CF'};">${inst}%</span>
          </div>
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
            Tox: <strong style="color:${clinico.tox >= 80 ? 'var(--alerta)' : 'var(--terap-claro)'};">${clinico.tox}/100</strong>
          </div>
        </div>
      `;
      return;
    }
    palcoHud.innerHTML = '';
  }

  function sincronizarCenaETema(app, luta, clinico) {
    const telasComCanvas = ['titulo', 'mapa', 'luta', 'derrota', 'evolucao', 'interludio', 'virada', 'clinico'];
    palcoContainer.hidden = !telasComCanvas.includes(app.tela);

    if (app.tela === 'titulo') {
      cena.definirCena('titulo');
      pararTema();
    } else if (app.tela === 'mapa') {
      cena.definirCena('mapa', {
        ciAtual: app.ciAtual,
        estagio: app.run.est,
        lutasVencidas: app.run.lutasVencidas,
        npcsConversados: app.npcsConversados,
        temCaf: app.run.tracos?.includes('caf')
      });
      iniciarTema('mapa');
    } else if (app.tela === 'luta' && luta) {
      cena.definirCena('luta', { luta, velocidade2x: app.velocidade2x });
      iniciarTema(app.ciAtual <= 3 ? 'barreiras' : 'terapias');
    } else if (app.tela === 'derrota' && luta) {
      cena.definirCena('derrota', { luta });
      pararTema();
    } else if (app.tela === 'evolucao') {
      cena.definirCena('evolucao', app.evolucaoPendente || {});
      tocar('evolucao');
    } else if (app.tela === 'interludio') {
      cena.definirCena('interludio');
      pararTema();
    } else if (app.tela === 'virada') {
      cena.definirCena('virada', { estagio: app.run.est, viradaPasso: app.viradaPasso });
      pararTema();
    } else if (app.tela === 'clinico') {
      cena.definirCena('clinico', { clinico });
      iniciarTema('clinico');
    } else {
      pararTema();
    }
  }

  btnSomTopo.addEventListener('click', () => {
    const ligado = alternarSom();
    btnSomTopo.setAttribute('aria-pressed', String(ligado));
    iconeSomTopo.textContent = ligado ? '🔊' : '🔇';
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

  // Toque direto nas casinhas celulares do mapa!
  canvas.addEventListener('click', ev => {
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
  });

  function escreverCaixaTexto(el, msg, forcarInstantaneo = false) {
    textoCombateAtual = msg;
    textoCompletoPendente = msg;
    if (timerDigitacao) {
      clearInterval(timerDigitacao);
      timerDigitacao = null;
    }
    if (!el) return;
    if (forcarInstantaneo || gestor.app.velocidade2x || reduzMovimento()) {
      el.textContent = msg;
      textoCompletoPendente = '';
      return;
    }
    el.textContent = '';
    let i = 0;
    timerDigitacao = setInterval(() => {
      i += 2;
      if (i >= msg.length) {
        el.textContent = msg;
        textoCompletoPendente = '';
        clearInterval(timerDigitacao);
        timerDigitacao = null;
      } else {
        el.textContent = msg.slice(0, i);
      }
    }, 18);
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
        <summary>Aprofundar (${escaparHtml(h.hallmark)})</summary>
        <p class="texto-corrido" style="font-size:0.9rem;margin-top:6px;">${escaparHtml(h.saibaMais)}</p>
        ${renderizarRefsHtml(h.refs)}
      </details>
    `;
  }

  function abrirModalGolpe(golpeId) {
    const G = D.golpes[golpeId];
    const desc = TX.golpesDescricao[golpeId] || {};
    const cartao14 = TX.hallmarks14.find(h => h.id === golpeId);
    dlgFichaTitulo.textContent = desc.nomeCurto || G.nome;
    dlgFichaCorpo.innerHTML = `
      <div class="cartao-membrana">
        <div style="display:flex;align-items:center;gap:8px;">
          ${iconeGolpeHtml(golpeId)}
          <div>
            <strong>${escaparHtml(desc.nomeCurto || G.nome)}</strong>
            <div style="font-size:0.78rem;color:var(--tecido-creme);">Termo científico: ${escaparHtml(desc.nomeCientifico || G.nome)}</div>
          </div>
        </div>
        <p class="texto-corrido">${escaparHtml(desc.resumo || '')}</p>
        <div class="grade-metricas">
          <div class="metrica-box"><span class="metrica-rotulo">Poder / Acerto</span><span class="metrica-valor">${G.poder || '–'} / ${G.prec}%</span></div>
          <div class="metrica-box"><span class="metrica-rotulo">Energia / Erros DNA</span><span class="metrica-valor">${G.pp ?? '∞'} / +${G.inst}%</span></div>
        </div>
      </div>
      ${cartao14 ? `<div class="cartao-papel">${renderizarDetalheHallmark(cartao14)}</div>` : ''}
    `;
    if (!dlgFicha.open) dlgFicha.showModal();
  }

  function abrirModalAjudaLuta(luta) {
    const infoLuta = TX.lutas[luta.C.id] || {};
    const gAnuncio = luta.anuncio ? luta.C.golpes[luta.anuncio] : null;
    const descInim = luta.anuncio ? TX.golpesInimigosDescricao[luta.anuncio] : null;
    dlgFichaTitulo.textContent = 'Guia da Luta';
    dlgFichaCorpo.innerHTML = `
      <div class="cartao-membrana">
        <h2 class="titulo-secao" style="font-size:1rem;">${escaparHtml(luta.C.nome)}</h2>
        <p class="texto-corrido" style="font-size:0.9rem;color:var(--tecido-creme);">${escaparHtml(infoLuta.papelInimigo || '')}</p>
        <p class="aviso-fixo" style="margin:0;"><strong>Dica:</strong> ${escaparHtml(infoLuta.dica || '')}</p>
        ${gAnuncio ? `
          <div style="font-size:0.88rem;margin-top:4px;">
            <strong style="color:var(--energia);">Próximo ataque — ${escaparHtml(descInim?.nomeCurto || gAnuncio.nome)}:</strong>
            ${escaparHtml(descInim?.resumo || '')}
            <div style="font-size:0.76rem;color:var(--tecido-creme);">Nome técnico: ${escaparHtml(gAnuncio.nome)}</div>
          </div>
        ` : ''}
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
      temCaf: gestor.app.run.tracos?.includes('caf')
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

    try {
      const res = gestor.executarAcaoCombate(acao);
      painel.querySelectorAll('button[data-golpe], #btn-mochila-luta').forEach(b => { b.disabled = true; });
      const elTexto = painel.querySelector('#caixa-texto-combate');

      await cena.reproduzirEventosTurno(res.eventos, gestor.luta, {
        velocidade2x: gestor.app.velocidade2x,
        nomeGolpeJogador: gId => nomeGolpeCurto(gId),
        nomeGolpeInimigo: gId => nomeGolpeInimigoCurto(gestor.luta.C, gId),
        onSom: s => tocar(s),
        onHud: () => atualizarHudPalco(gestor.app, gestor.luta, gestor.clinico),
        onTexto: msg => escreverCaixaTexto(elTexto, msg, true)
      });

      if (gestor.luta.run.inst >= 80 && !res.encerrada) {
        tocar('alarme');
      }

      if (res.encerrada) {
        const msgFim = res.resultado.v ? TX.mensagensCombate.vitoria : TX.mensagensCombate.derrota;
        escreverCaixaTexto(elTexto, msgFim, true);
        const pausaFim = (gestor.app.velocidade2x || reduzMovimento()) ? 240 : 700;
        await new Promise(r => setTimeout(r, pausaFim));
        animandoTurno = false;
        gestor.concluirLuta();
        return;
      }
    } catch (err) {
      console.warn(err);
    }

    animandoTurno = false;
    atualizarHudPalco(gestor.app, gestor.luta, gestor.clinico);
    renderizarTela(gestor.app, gestor.luta, gestor.clinico);
  }

  // ==================== DICA CONTEXTUAL ÚNICA (SEM POLUIÇÃO DE TEXTO!) ====================
  function obterMensagemCombateContextual(luta) {
    const infoL = TX.lutas[luta.C.id] || {};

    // 1. Tutorial único da faixa "Vem aí" (1ª vez na Barreira 1)
    if (luta.ci === 0 && luta.t === 0 && !gestor.viuDica('tut_anuncio')) {
      gestor.marcarDicaVista('tut_anuncio');
      return infoL.tutorial[0];
    }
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
              <span style="font-size:0.78rem;font-family:var(--fonte-rpg);">Salvo</span>
            </button>
          ` : ''}
          <button type="button" class="btn-menu-rpg ${possuiSave ? '' : 'destaque'}" id="btn-comecar">
            <span>▶ Nova Partida</span>
            <span style="font-size:0.78rem;font-family:var(--fonte-rpg);">Jogar</span>
          </button>
          <button type="button" class="btn-menu-rpg" id="btn-ver-14">
            <span>✦ Coleção Celular</span>
            <span style="font-size:0.78rem;font-family:var(--fonte-rpg);">${app.conhecidos14.length}/14</span>
          </button>
          ${possuiSave ? `
            <button type="button" class="btn-menu-rpg" id="btn-apagar-save" style="color:var(--tecido-claro);">
              <span>↺ Apagar Progresso</span>
            </button>
          ` : ''}
        </nav>
        <div class="rodape-aviso" role="note">${escaparHtml(TX.avisoInicial)}</div>
      `;
      painel.querySelector('#btn-continuar')?.addEventListener('click', () => {
        tocar('selecao');
        if (gestor.carregarSave()) {
          atualizarCabecalho(gestor.app);
          sincronizarCenaETema(gestor.app, gestor.luta, gestor.clinico);
          atualizarHudPalco(gestor.app, gestor.luta, gestor.clinico);
          renderizarTela(gestor.app, gestor.luta, gestor.clinico);
        }
      });
      painel.querySelector('#btn-comecar').addEventListener('click', () => {
        tocar('selecao');
        gestor.irParaTela('modo');
      });
      painel.querySelector('#btn-ver-14').addEventListener('click', () => {
        tocar('selecao');
        abrirModalMedalha14();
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
            <strong style="font-size:1.05rem;color:var(--clone-claro);">Modo História (12 a 15 min)</strong>
            <p class="texto-corrido" style="font-size:0.9rem;">Jornada completa pelas 4 defesas do corpo, 4 tratamentos, A Virada e o Modo Clínico.</p>
            <button type="button" class="btn-primario" id="btn-modo-historia">Modo História</button>
          </div>
          <div class="cartao-traco">
            <strong style="font-size:1.05rem;color:var(--terap-claro);">Modo Expresso (~5 min)</strong>
            <p class="texto-corrido" style="font-size:0.9rem;">Direto ao ponto para palestras e eventos: 3 encontros principais + A Virada e Modo Clínico.</p>
            <button type="button" class="btn-secundario" id="btn-modo-expresso">Modo Expresso</button>
          </div>
          <button type="button" class="btn-secundario" id="btn-voltar-titulo">Voltar</button>
        </div>
      `;
      painel.querySelector('#btn-modo-historia').addEventListener('click', () => {
        tocar('transicao');
        gestor.iniciarPartida('historia');
      });
      painel.querySelector('#btn-modo-expresso').addEventListener('click', () => {
        tocar('transicao');
        gestor.iniciarPartida('expresso');
      });
      painel.querySelector('#btn-voltar-titulo').addEventListener('click', () => {
        tocar('voltar');
        gestor.irParaTela('titulo');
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
          ${mostrarDicaNpc ? `<p id="dica-unica-mapa" class="texto-corrido" style="font-size:0.84rem;color:var(--tecido-creme);">💡 Dica: toque nas casinhas celulares pelo mapa (ou abaixo) para ouvir as células vizinhas.</p>` : ''}
          <div class="linha-botoes">
            ${TX.falasMapa.map((npc, i) => `
              <button type="button" class="btn-secundario" style="min-height:36px;font-size:0.8rem;font-family:var(--fonte-rpg);padding:4px 8px;" data-npc="${i}">
                💬 ${escaparHtml(npc.nome)}
              </button>
            `).join('')}
          </div>
          <button type="button" class="btn-primario" id="btn-iniciar-luta">▶ Enfrentar ${escaparHtml(C.nome)}</button>
          ${app.passoSeq > 0 || app.modo === 'expresso' ? `<button type="button" class="btn-secundario" id="btn-rever-prep">Golpes e Mochila</button>` : ''}
        </div>
      `;
      painel.querySelectorAll('[data-npc]').forEach(btn => {
        btn.addEventListener('click', () => {
          tocar('selecao');
          mostrarFalaNpc(Number(btn.dataset.npc));
        });
      });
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

      painel.innerHTML = `
        <button type="button" class="faixa-anuncio" id="btn-faixa-anuncio" aria-label="Próximo ataque inimigo (toque para detalhes)">
          <div>
            <div class="faixa-anuncio-titulo">! Vem aí: ${escaparHtml(dAnuncio?.nomeCurto || gAnuncio?.nome || '–')}</div>
            <div class="faixa-anuncio-detalhe">${escaparHtml(dAnuncio?.resumo || '')}</div>
          </div>
          <span style="font-size:0.8rem;color:var(--energia);font-weight:700;">?</span>
        </button>

        <div class="caixa-texto" id="caixa-texto-combate" role="region" aria-label="Mensagem do turno"></div>

        <div class="grade-golpes" role="group" aria-label="Seus golpes">
          ${semEnergia ? `
            <button type="button" class="btn-golpe necrose" data-golpe="necrose">
              <div class="golpe-topo">
                ${iconeGolpeHtml('necrose')}
                <span class="golpe-nome">${escaparHtml(TX.golpesDescricao.necrose.nomeCurto)}</span>
              </div>
              <div class="golpe-meta">
                <span>${escaparHtml(TX.golpesDescricao.necrose.tag)}</span>
                <span class="golpe-pp-badge">Emergência</span>
              </div>
            </button>
          ` : luta.eq.map(g => {
            const G = D.golpes[g];
            const descG = TX.golpesDescricao[g] || {};
            const bloq = motivoBloqueioGolpe(luta, g);
            const ppAtual = luta.run.pp[g];
            let rotuloBloq = '';
            if (bloq === 'selado') rotuloBloq = `Trancado (${luta.p.sel[g]}t)`;
            else if (bloq === 'sem_pp') rotuloBloq = 'Sem Energia';
            return `
              <button type="button" class="btn-golpe ${bloq ? 'bloqueado' : ''}" data-golpe="${g}" ${bloq ? 'disabled' : ''}>
                <div class="golpe-topo">
                  ${iconeGolpeHtml(g)}
                  <span class="golpe-nome">${escaparHtml(descG.nomeCurto || G.nome)}</span>
                </div>
                <div class="golpe-meta">
                  <span>${escaparHtml(descG.tag || '')}</span>
                  ${rotuloBloq
                    ? `<span class="golpe-motivo-bloqueio">${escaparHtml(rotuloBloq)}</span>`
                    : `<span class="golpe-pp-badge">⚡ ${ppAtual}/${G.pp}</span>`}
                </div>
              </button>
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
      escreverCaixaTexto(elCaixa, msgTurno);
      elCaixa.addEventListener('click', () => {
        if (textoCompletoPendente && timerDigitacao) {
          clearInterval(timerDigitacao);
          timerDigitacao = null;
          elCaixa.textContent = textoCompletoPendente;
          textoCompletoPendente = '';
        }
      });

      painel.querySelector('#btn-faixa-anuncio').addEventListener('click', () => {
        tocar('selecao');
        abrirModalAjudaLuta(luta);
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
          <p class="texto-corrido">O clone rompeu mais uma barreira e ficou mais irregular e instável.</p>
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
          ${pv?.tipoRecuperacao === 'centro_metabolico'
            ? `<p class="texto-corrido" style="font-size:0.9rem;color:var(--terap-claro);">Vida e Energia recuperadas a 100% (−15% de erros no DNA).</p>`
            : pv?.tipoRecuperacao === 'entre_terapias'
              ? `<p class="texto-corrido" style="font-size:0.9rem;color:var(--energia);">+50% de Vida e −10% de erros no DNA (a Energia dos golpes não recarrega entre tratamentos).</p>`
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
                  <p class="texto-corrido" style="font-size:0.9rem;"><strong>Efeito:</strong> ${escaparHtml(dT.resumo || '')}</p>
                  <p class="texto-corrido" style="font-size:0.88rem;color:var(--tecido-creme);">${escaparHtml(hCard ? hCard.tela : dT.biologia || '')}</p>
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
      painel.innerHTML = `
        <div class="cartao-papel">
          <span class="tag-pill">Mudança de Escala</span>
          <h1 class="titulo-secao">${escaparHtml(infoInt.titulo)}</h1>
          <p class="texto-corrido">${escaparHtml(infoInt.cartao)}</p>
          <p class="texto-corrido" style="font-size:0.9rem;color:var(--terap-esc);"><strong>${escaparHtml(infoInt.subtexto)}</strong></p>
        </div>
        <button type="button" class="btn-primario" id="btn-avancar-interludio">Seguir para os Tratamentos</button>
      `;
      painel.querySelector('#btn-avancar-interludio').addEventListener('click', () => {
        tocar('transicao');
        gestor.avancarDeInterludio();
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
          <div class="aviso-fixo" style="margin:0;font-size:0.84rem;">
            <strong>${escaparHtml(descFoco.nomeCurto || '')}:</strong> ${escaparHtml(descFoco.resumo || '')}
          </div>
          <button type="button" class="btn-primario" id="btn-confirmar-prep">Ir para o Mapa</button>
        </div>
      `;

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
          <p class="texto-corrido">${escaparHtml(TX.derrotas[chaveCausa])}</p>
          <div class="aviso-fixo"><strong>Dica:</strong> ${escaparHtml(infoL.dica || '')}</div>
          <button type="button" class="btn-primario" id="btn-tentar-novo">Tentar de novo (novo subclone)</button>
          <button type="button" class="btn-secundario" id="btn-ajustar-derrota">Trocar golpes</button>
          ${app.derrotasSeguidas >= 2 ? `<button type="button" class="btn-secundario" id="btn-pular-virada">Seguir para a Virada</button>` : ''}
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
        gestor.irParaVirada();
      });
      return;
    }

    if (app.tela === 'virada') {
      const p = app.viradaPasso;
      const diag = app.diagnostico;
      painel.innerHTML = `
        <div class="cartao-papel">
          <span class="tag-pill">A Virada (${p + 1}/3)</span>
          <h1 class="titulo-secao">${p === 2 ? 'Troque de Lado' : 'Pistas do Tumor'}</h1>
          <p class="texto-corrido">${escaparHtml(TX.virada.telas[p])}</p>
          ${p === 1 && diag ? `
            <div style="display:flex;flex-direction:column;gap:6px;margin-top:4px;">
              ${diag.pistas.map(pi => `
                <div style="background:rgba(27,20,48,0.08);padding:8px;border-radius:6px;border-left:4px solid var(--terap-med);">
                  <div style="font-weight:700;font-size:0.9rem;">Usou: ${escaparHtml(pi.usou)}</div>
                  <div style="font-size:0.9rem;color:var(--terap-esc);">↳ Ponto fraco: ${escaparHtml(pi.fraqueza)}</div>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>
        <button type="button" class="btn-primario" id="btn-avancar-virada">
          ${p < 2 ? 'Continuar' : 'Planejar o Tratamento'}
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
        { id: 'insitu', rotulo: 'Descoberto cedo' },
        { id: 'invasivo', rotulo: 'Ainda local' },
        { id: 'metastatico', rotulo: 'Metastático' }
      ];

      if (!clinico.encerrado) {
        painel.innerHTML = `
          <div class="cartao-membrana" style="padding:9px 10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="tag-pill">${escaparHtml(clinico.nomeCenario)}</span>
              <span style="font-size:0.8rem;color:var(--terap-claro);">${clinico.alvoImune ? 'Com alvo p/ Imunoterapia' : 'Sem alvo imune'}</span>
            </div>
            <div class="grade-clinico" role="group" aria-label="Ações de tratamento">
              ${acoes.map(a => `
                <button type="button" class="btn-acao-clinica" data-acao-clinica="${a.id}" ${a.bloqueada ? 'disabled' : ''}>
                  <span style="font-weight:700;font-size:0.9rem;">${escaparHtml(a.nome)}</span>
                  <span style="font-size:0.75rem;color:${a.bloqueada ? 'var(--energia)' : 'var(--tecido-creme)'};">
                    ${a.bloqueada ? escaparHtml(a.motivo) : escaparHtml(TX.clinico.acoes[a.id])}
                  </span>
                </button>
              `).join('')}
            </div>
            <div style="font-size:0.75rem;color:var(--tecido-creme);">${escaparHtml(TX.clinico.avisoTaxas)}</div>
          </div>
        `;
        painel.querySelectorAll('[data-acao-clinica]').forEach(btn => {
          btn.addEventListener('click', () => {
            tocar('selecao');
            gestor.escolherAcaoClinica(btn.dataset.acaoClinica);
          });
        });
      } else {
        const clRes = clinico.classificacao;
        painel.innerHTML = `
          <div class="cartao-papel">
            <span class="tag-pill">Fim dos 6 ciclos • ${escaparHtml(clinico.nomeCenario)}</span>
            <h1 class="titulo-secao">${escaparHtml(clRes.titulo)}</h1>
            <p class="texto-corrido">${escaparHtml(clRes.subtitulo)}</p>
            <p class="texto-corrido" style="font-size:0.9rem;">
              Carga inicial: <strong>${clinico.cargaInicial}</strong> → Final: <strong>${clinico.carga.toFixed(1)}</strong>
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
          <strong style="font-size:0.96rem;color:var(--energia);">Coleção (${conhecidos.size}/14 — toque para abrir)</strong>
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
              ${resLista.map(r => `${escaparHtml(r.nomeCenario)}: ${escaparHtml(r.classificacao.titulo)} (${r.cargaFinal})`).join(' • ')}
            </div>
          ` : ''}
          <button type="button" class="btn-primario" id="btn-jogar-novamente">Jogar de novo</button>
          <p class="texto-corrido" style="font-size:0.8rem;text-align:center;color:var(--tecido-creme);">
            ${escaparHtml(TX.final.creditosCurto)} • <a href="./CREDITOS.md" target="_blank" style="color:var(--adapt-claro);">Créditos e Artigos</a>
          </p>
        </div>
      `;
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
