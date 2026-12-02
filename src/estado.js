// Máquina de estados, persistência (localStorage oncomon.v1) e parâmetros de URL.

import { D, rng, novaRun, liberados, golpesSugeridos, iniciarLuta, turno, aposVitoria, gerarRelatorioBiopsia } from './motor.js';
import { iniciarClinico, aplicarAcaoClinica, diagnosticarTumor } from './clinico.js';

export const SAVE_KEY = 'oncomon.v1';

const SEQUENCIA_HISTORIA = [0, 1, 2, 3, 4, 5, 6, 7]; // b1..b4, t1..t4
const SEQUENCIA_EXPRESSO = [0, 2, 4];                // b1, b3, t1
const ESTAGIO_EXPRESSO = { 0: 0, 2: 1, 4: 2 };

export function lerParametrosUrl(search = window.location.search) {
  const params = new URLSearchParams(search);
  const seedRaw = params.get('seed');
  const seed = seedRaw !== null && seedRaw !== '' && !Number.isNaN(Number(seedRaw))
    ? Number(seedRaw)
    : Math.floor(Date.now() % 2147483647);
  const luta = params.get('luta')?.toLowerCase() || null;
  return { seed, seedFixa: seedRaw !== null, luta };
}

function clonar(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function registrarConhecidosPorCi(conhecidos, ci) {
  const set = new Set(conhecidos || []);
  set.add('instabilidade');
  for (const g of liberados(ci)) {
    set.add(g);
  }
  return Array.from(set);
}

function registrarConhecidosEvento(conhecidos, aposBarreira) {
  const set = new Set(conhecidos || []);
  for (const [k, t] of Object.entries(D.tracos)) {
    if (t.aposBarreira === aposBarreira && ['inflamacao', 'epigenetica', 'microbioma', 'senescentes'].includes(k)) {
      set.add(k);
    }
  }
  return Array.from(set);
}

export function criarGerenciadorEstado(onChange) {
  const urlCfg = lerParametrosUrl();

  let app = {
    tela: 'titulo',
    modo: 'historia',
    seedBase: urlCfg.seed,
    velocidade2x: false,
    passoSeq: 0,           // índice dentro da sequência do modo
    ciAtual: 0,            // índice em D.chefes (0..7)
    run: novaRun('historia'),
    snapPreLuta: null,     // snapshot da run antes da luta atual
    equipados: ['sinal', 'freio'],
    derrotasSeguidas: 0,
    conhecidos14: ['instabilidade', 'sinal', 'freio'],
    npcsConversados: [],
    dicasVistas: [],
    relatorioAtual: null,
    posVitoriaAtual: null,
    evolucaoPendente: null,
    opcoesEvento: [],
    viradaPasso: 0,
    diagnostico: null,
    resultadosClinicos: {} // { metastatico, invasivo, insitu }
  };

  let lutaAtiva = null;
  let clinicoAtivo = null;

  function notificar() {
    if (onChange) onChange(app, lutaAtiva, clinicoAtivo);
  }

  function salvar() {
    try {
      // Se estiver no meio de luta, relatorio ou cartao, salva de forma que recarregar não repita relatório/cartão
      let telaSalva = app.tela;
      let runSalva = app.run;
      if (telaSalva === 'luta' || telaSalva === 'derrota') {
        telaSalva = app.passoSeq === 0 && app.modo === 'historia' ? 'mapa' : 'preparacao';
        if (app.snapPreLuta) runSalva = clonar(app.snapPreLuta);
      } else if (telaSalva === 'relatorio' || telaSalva === 'cartao' || telaSalva === 'evolucao') {
        telaSalva = proximaTelaPosCartao();
      }
      const payload = {
        versao: 1,
        tela: telaSalva,
        modo: app.modo,
        seedBase: app.seedBase,
        velocidade2x: app.velocidade2x,
        passoSeq: app.passoSeq,
        ciAtual: app.ciAtual,
        run: runSalva,
        snapPreLuta: app.snapPreLuta,
        equipados: app.equipados,
        derrotasSeguidas: app.derrotasSeguidas,
        conhecidos14: app.conhecidos14,
        npcsConversados: app.npcsConversados,
        dicasVistas: app.dicasVistas,
        opcoesEvento: app.opcoesEvento,
        viradaPasso: app.viradaPasso,
        diagnostico: app.diagnostico,
        resultadosClinicos: app.resultadosClinicos,
        cenarioClinico: clinicoAtivo?.cen || 'metastatico'
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch {
      // Ignora indisponibilidade de storage (ex.: navegação privada restrita)
    }
  }

  function carregarSave() {
    try {
      const bruto = localStorage.getItem(SAVE_KEY);
      if (!bruto) return false;
      const s = JSON.parse(bruto);
      if (!s || s.versao !== 1 || !s.run || typeof s.ciAtual !== 'number' || !s.tela) {
        localStorage.removeItem(SAVE_KEY);
        return false;
      }
      app = {
        ...app,
        ...s,
        relatorioAtual: null,
        posVitoriaAtual: null,
        evolucaoPendente: null
      };
      if (app.tela === 'clinico') {
        const diag = app.diagnostico || diagnosticarTumor(app.run);
        app.diagnostico = diag;
        clinicoAtivo = iniciarClinico(s.cenarioClinico || 'metastatico', diag.alvoImune);
      }
      return true;
    } catch {
      try { localStorage.removeItem(SAVE_KEY); } catch {}
      return false;
    }
  }

  function temSave() {
    try {
      const bruto = localStorage.getItem(SAVE_KEY);
      if (!bruto) return false;
      const s = JSON.parse(bruto);
      return Boolean(s && s.versao === 1 && s.run && s.tela && s.tela !== 'titulo');
    } catch {
      try { localStorage.removeItem(SAVE_KEY); } catch {}
      return false;
    }
  }

  function apagarSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch {}
    lutaAtiva = null;
    clinicoAtivo = null;
    app.conhecidos14 = ['instabilidade', 'sinal', 'freio'];
    app.npcsConversados = [];
    app.dicasVistas = [];
    app.resultadosClinicos = {};
    app.tela = 'titulo';
    notificar();
  }

  function sequenciaModo() {
    return app.modo === 'expresso' ? SEQUENCIA_EXPRESSO : SEQUENCIA_HISTORIA;
  }

  function prepararEstadoExpressoParaCi(ci) {
    const est = ESTAGIO_EXPRESSO[ci] ?? (ci >= 4 ? 2 : ci >= 2 ? 1 : 0);
    app.run.est = est;
    app.run.hp = D.estagios[est].hp;
    app.run.inst = D.regras.instInicial;
    app.run.itens = { glicose: 1, reparo: 1, atp: 1 };
    for (const k in D.golpes) app.run.pp[k] = D.golpes[k].pp;
    app.equipados = golpesSugeridos(ci);
    app.conhecidos14 = registrarConhecidosPorCi(app.conhecidos14, ci);
  }

  function iniciarPartida(modo) {
    lutaAtiva = null;
    clinicoAtivo = null;
    app.modo = modo;
    app.passoSeq = 0;
    app.ciAtual = sequenciaModo()[0];
    app.run = novaRun(modo);
    app.derrotasSeguidas = 0;
    app.npcsConversados = [];
    app.resultadosClinicos = {};
    app.diagnostico = null;
    app.viradaPasso = 0;
    app.conhecidos14 = registrarConhecidosPorCi([], 0);
    app.equipados = golpesSugeridos(0);

    if (modo === 'expresso') {
      prepararEstadoExpressoParaCi(0);
    }
    app.snapPreLuta = clonar(app.run);
    app.tela = 'mapa';
    salvar();
    notificar();
  }

  function abrirAtalhoUrl(alvo) {
    if (alvo === 'virada') {
      app.run = novaRun('historia');
      app.run.est = 2;
      app.run.inst = 48;
      app.run.historicoGolpes = { sinal: 4, pdl1: 2, vasos: 1, plasticidade: 2 };
      irParaVirada();
      return true;
    }
    if (alvo === 'clinico') {
      app.run = novaRun('historia');
      app.run.est = 2;
      app.run.inst = 48;
      app.run.historicoGolpes = { sinal: 4, pdl1: 2, vasos: 1, plasticidade: 2 };
      app.diagnostico = diagnosticarTumor(app.run);
      iniciarModoClinico('metastatico');
      return true;
    }
    const idx = D.chefes.findIndex(c => c.id === alvo);
    if (idx === -1) return false;
    app.modo = 'historia';
    app.passoSeq = idx;
    app.ciAtual = idx;
    app.run = novaRun('historia');
    app.run.est = idx >= 4 ? 2 : idx >= 2 ? 1 : 0;
    app.run.hp = D.estagios[app.run.est].hp;
    app.run.itens = { glicose: 2, reparo: 2, atp: 2 };
    app.equipados = golpesSugeridos(idx);
    app.conhecidos14 = registrarConhecidosPorCi([], idx);
    app.snapPreLuta = clonar(app.run);
    comecarCombate();
    return true;
  }

  function comecarCombate() {
    if (!app.snapPreLuta) {
      app.snapPreLuta = clonar(app.run);
    } else {
      app.run = clonar(app.snapPreLuta);
    }
    if (app.derrotasSeguidas > 0) {
      app.run.inst = Math.max(
        D.regras.instMin,
        app.run.inst - D.regras.instAlivioDerrota * app.derrotasSeguidas
      );
    }
    // Garante que apenas golpes liberados e até 4 slots estejam equipados
    const lib = liberados(app.ciAtual);
    app.equipados = app.equipados.filter(g => lib.includes(g)).slice(0, D.regras.slots);
    if (app.equipados.length === 0) app.equipados = golpesSugeridos(app.ciAtual);

    const sementeLuta = (app.seedBase + app.ciAtual * 1009 + app.derrotasSeguidas * 97) | 0;
    lutaAtiva = iniciarLuta(app.run, app.ciAtual, app.equipados, {
      rnd: rng(sementeLuta),
      derrotas: app.derrotasSeguidas
    });
    app.tela = 'luta';
    notificar();
  }

  function executarAcaoCombate(acao) {
    if (!lutaAtiva || lutaAtiva.encerrada) return null;
    const res = turno(lutaAtiva, acao);
    notificar();
    return res;
  }

  function concluirLuta() {
    if (!lutaAtiva || !lutaAtiva.encerrada) return;
    app.relatorioAtual = gerarRelatorioBiopsia(lutaAtiva);

    if (lutaAtiva.resultado.v) {
      app.derrotasSeguidas = 0;
      if (app.modo === 'historia') {
        app.posVitoriaAtual = aposVitoria(app.run, app.ciAtual, null);
        // Liberações na sequência História
        const proxCi = app.ciAtual + 1;
        if (proxCi < D.chefes.length) {
          app.conhecidos14 = registrarConhecidosPorCi(app.conhecidos14, proxCi);
          // Auto-adiciona golpes novos se ainda houver slot livre (< 4)
          for (const g of app.posVitoriaAtual.novosGolpes) {
            if (app.equipados.length < D.regras.slots && !app.equipados.includes(g)) {
              app.equipados.push(g);
            }
          }
        }
        if (app.posVitoriaAtual.evoluiu) {
          app.evolucaoPendente = {
            de: app.posVitoriaAtual.estagioAnterior,
            para: app.posVitoriaAtual.estagioNovo
          };
        }
      } else {
        // Modo Expresso: registra vitória e evolução visual correspondente
        if (!app.run.lutasVencidas.includes(D.chefes[app.ciAtual].id)) {
          app.run.lutasVencidas.push(D.chefes[app.ciAtual].id);
        }
        app.posVitoriaAtual = { evoluiu: false, itensRecebidos: {}, novosGolpes: [], tipoRecuperacao: 'expresso' };
      }
      app.tela = app.evolucaoPendente ? 'evolucao' : 'relatorio';
      salvar();
      notificar();
    } else {
      app.derrotasSeguidas += 1;
      app.tela = 'derrota';
      notificar();
    }
  }

  function avancarDeEvolucao() {
    app.evolucaoPendente = null;
    app.tela = 'relatorio';
    notificar();
  }

  function avancarDeRelatorio() {
    app.tela = 'cartao';
    notificar();
  }

  function proximaTelaPosCartao() {
    const seq = sequenciaModo();
    const ultimoDaSeq = app.passoSeq >= seq.length - 1;
    if (ultimoDaSeq) {
      return 'virada';
    }
    // Em História, após B1 (ci=0), B2 (ci=1) e B3 (ci=2), há Evento de Traço
    if (app.modo === 'historia' && app.ciAtual <= 2) {
      return 'evento';
    }
    const proxCi = seq[app.passoSeq + 1];
    // Antes de T1 (ci=4), exibe o Interlúdio "Diagnóstico"
    if (proxCi === 4 && app.ciAtual < 4) {
      return 'interludio';
    }
    return 'preparacao';
  }

  function avancarDeCartao() {
    const destino = proximaTelaPosCartao();
    if (destino === 'virada') {
      irParaVirada();
      return;
    }
    if (destino === 'evento') {
      const aposB = app.ciAtual + 1;
      app.opcoesEvento = Object.keys(D.tracos).filter(k => D.tracos[k].aposBarreira === aposB);
      app.conhecidos14 = registrarConhecidosEvento(app.conhecidos14, aposB);
      app.tela = 'evento';
      salvar();
      notificar();
      return;
    }
    prepararProximaLuta(destino);
  }

  function escolherTraco(tracoId) {
    if (!app.opcoesEvento.includes(tracoId)) return;
    if (!app.run.tracos.includes(tracoId)) {
      app.run.tracos.push(tracoId);
      if (tracoId === 'microbioma') {
        app.run.inst += D.tracos.microbioma.instAgora;
      }
    }
    app.opcoesEvento = [];
    const seq = sequenciaModo();
    const proxCi = seq[app.passoSeq + 1];
    prepararProximaLuta(proxCi === 4 ? 'interludio' : 'preparacao');
  }

  function prepararProximaLuta(telaDestino = 'preparacao') {
    const seq = sequenciaModo();
    app.passoSeq += 1;
    app.ciAtual = seq[app.passoSeq];
    app.derrotasSeguidas = 0;

    if (app.modo === 'expresso') {
      prepararEstadoExpressoParaCi(app.ciAtual);
    } else {
      app.conhecidos14 = registrarConhecidosPorCi(app.conhecidos14, app.ciAtual);
    }
    app.snapPreLuta = clonar(app.run);
    app.tela = telaDestino;
    salvar();
    notificar();
  }

  function avancarDeInterludio() {
    app.tela = 'preparacao';
    salvar();
    notificar();
  }

  function definirEquipados(lista) {
    const lib = liberados(app.ciAtual);
    const limpa = lista.filter(g => lib.includes(g)).slice(0, D.regras.slots);
    if (limpa.length > 0) {
      app.equipados = limpa;
      notificar();
    }
  }

  function irParaMapaOuLuta() {
    app.tela = 'mapa';
    salvar();
    notificar();
  }

  function tentarDeNovo() {
    comecarCombate();
  }

  function voltarPreparacaoDaDerrota() {
    if (app.snapPreLuta) {
      app.run = clonar(app.snapPreLuta);
    }
    app.tela = 'preparacao';
    notificar();
  }

  function irParaVirada() {
    lutaAtiva = null;
    app.viradaPasso = 0;
    app.diagnostico = diagnosticarTumor(app.run);
    app.tela = 'virada';
    salvar();
    notificar();
  }

  function avancarVirada() {
    if (app.viradaPasso < 2) {
      app.viradaPasso += 1;
      notificar();
    } else {
      iniciarModoClinico('metastatico');
    }
  }

  function iniciarModoClinico(cenario = 'metastatico') {
    if (!app.diagnostico) {
      app.diagnostico = diagnosticarTumor(app.run);
    }
    clinicoAtivo = iniciarClinico(cenario, app.diagnostico.alvoImune);
    app.tela = 'clinico';
    salvar();
    notificar();
  }

  function escolherAcaoClinica(acaoId) {
    if (!clinicoAtivo || clinicoAtivo.encerrado) return;
    aplicarAcaoClinica(clinicoAtivo, acaoId);
    if (clinicoAtivo.encerrado) {
      app.resultadosClinicos[clinicoAtivo.cen] = {
        cenario: clinicoAtivo.cen,
        nomeCenario: clinicoAtivo.nomeCenario,
        cargaFinal: Number(clinicoAtivo.carga.toFixed(1)),
        cargaInicial: clinicoAtivo.cargaInicial,
        toxFinal: clinicoAtivo.tox,
        classificacao: clinicoAtivo.classificacao,
        sequencia: [...clinicoAtivo.sequencia]
      };
      salvar();
    }
    notificar();
  }

  function reiniciarPlanoClinico() {
    if (!clinicoAtivo) return;
    iniciarModoClinico(clinicoAtivo.cen);
  }

  function irParaFinal() {
    app.tela = 'final';
    salvar();
    notificar();
  }

  function irParaTela(novaTela) {
    app.tela = novaTela;
    notificar();
  }

  function alternarVelocidade() {
    app.velocidade2x = !app.velocidade2x;
    salvar();
    notificar();
    return app.velocidade2x;
  }

  function registrarConversaNpc(npcId) {
    if (!app.npcsConversados.includes(npcId)) {
      app.npcsConversados.push(npcId);
      salvar();
    }
  }

  function viuDica(chave) {
    return Array.isArray(app.dicasVistas) && app.dicasVistas.includes(chave);
  }

  function marcarDicaVista(chave) {
    if (!Array.isArray(app.dicasVistas)) app.dicasVistas = [];
    if (!app.dicasVistas.includes(chave)) {
      app.dicasVistas.push(chave);
      salvar();
    }
  }

  // Inicialização por URL (?luta=...)
  function inicializar() {
    if (urlCfg.luta) {
      if (abrirAtalhoUrl(urlCfg.luta)) return;
    }
    notificar();
  }

  return {
    get app() { return app; },
    get luta() { return lutaAtiva; },
    get clinico() { return clinicoAtivo; },
    inicializar,
    temSave,
    carregarSave,
    apagarSave,
    irParaTela,
    iniciarPartida,
    comecarCombate,
    executarAcaoCombate,
    concluirLuta,
    avancarDeEvolucao,
    avancarDeRelatorio,
    avancarDeCartao,
    escolherTraco,
    avancarDeInterludio,
    definirEquipados,
    irParaMapaOuLuta,
    tentarDeNovo,
    voltarPreparacaoDaDerrota,
    irParaVirada,
    avancarVirada,
    iniciarModoClinico,
    escolherAcaoClinica,
    reiniciarPlanoClinico,
    irParaFinal,
    alternarVelocidade,
    registrarConversaNpc,
    viuDica,
    marcarDicaVista
  };
}
