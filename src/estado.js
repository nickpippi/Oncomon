// Máquina de estados, persistência (localStorage oncomon.v1) e parâmetros de URL.

import { D, rng, novaRun, liberados, golpesSugeridos, iniciarLuta, turno, aposVitoria, gerarRelatorioBiopsia, instDoTraco } from './motor.js';
import { iniciarClinico, aplicarAcaoClinica, biopsiaLiquida, diagnosticarTumor, perfilClinico } from './clinico.js';
import { encontroDepoisDe, iniciarEncontro, responder, concluirEncontro } from './encontros.js';

export const SAVE_KEY = 'oncomon.v1';

const SEQUENCIA_HISTORIA = [0, 1, 2, 3, 4, 5]; // b1..b6
const SEQUENCIA_EXPRESSO = [0, 2, 4];          // b1, b3, b5
const ESTAGIO_EXPRESSO = { 0: 0, 2: 1, 4: 2 };

export function lerParametrosUrl(search = window.location.search) {
  const params = new URLSearchParams(search);
  const seedRaw = params.get('seed');
  const seed = seedRaw !== null && seedRaw !== '' && !Number.isNaN(Number(seedRaw))
    ? Number(seedRaw)
    : Math.floor(Date.now() % 2147483647);
  const luta = params.get('luta')?.toLowerCase() || null;
  const aula = params.get('aula') === '1' || params.get('pesquisa') === '1';
  return { seed, seedFixa: seedRaw !== null, luta, aula };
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
    aula: urlCfg.aula,
    respostasAula: { pre: [], pos: [] },
    velocidade2x: false,
    passoSeq: 0,           // índice dentro da sequência do modo
    ciAtual: 0,            // índice em D.chefes (0..5)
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
    linhagem: [],          // uma entrada por luta terminada: vira a árvore do final
    laminas: [],
    encontro: null,
    dialogo: null,         // { id, passo, destino }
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
        telaSalva = 'cartao';
      }
      const payload = {
        versao: 2,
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
        linhagem: app.linhagem,
        laminas: app.laminas,
        encontro: app.encontro,
        dialogo: app.dialogo,
        aula: app.aula,
        respostasAula: app.respostasAula,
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
      if (!s || s.versao !== 2 || !s.run || typeof s.ciAtual !== 'number' || !s.tela) {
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
        clinicoAtivo = iniciarClinico(s.cenarioClinico || 'metastatico', diag.alvoImune, perfilClinico(app.run));
      }
      notificar();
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
      return Boolean(s && s.versao === 2 && s.run && s.tela && s.tela !== 'titulo');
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
    app.linhagem = [];
    app.laminas = [];
    app.encontro = null;
    app.dialogo = null;
    app.respostasAula = { pre: [], pos: [] };
    app.aula = urlCfg.aula;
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
    app.run.inst = D.regras.instInicial + (D.tecidos[app.run.tecido]?.inst || 0);
    app.run.itens = { glicose: 1, reparo: 1, atp: 1 };
    for (const k in D.golpes) app.run.pp[k] = D.golpes[k].pp;
    app.equipados = golpesSugeridos(ci);
    app.conhecidos14 = registrarConhecidosPorCi(app.conhecidos14, ci);
  }

  function iniciarPartida(modo, tecido = null) {
    lutaAtiva = null;
    clinicoAtivo = null;
    app.modo = modo;
    app.passoSeq = 0;
    app.ciAtual = sequenciaModo()[0];
    app.run = novaRun(modo, tecido);
    app.run.sorte = urlCfg.seedFixa ? app.seedBase : Date.now() % 2147483647;
    app.derrotasSeguidas = 0;
    app.npcsConversados = [];
    app.linhagem = [];
    app.laminas = [];
    app.encontro = null;
    app.respostasAula = { pre: [], pos: [] };
    app.resultadosClinicos = {};
    app.diagnostico = null;
    app.viradaPasso = 0;
    app.conhecidos14 = registrarConhecidosPorCi([], 0);
    app.equipados = golpesSugeridos(0);

    if (modo === 'expresso') {
      prepararEstadoExpressoParaCi(0);
    }
    app.snapPreLuta = clonar(app.run);
    if (app.aula) {
      app.tela = 'questoes';
      salvar();
      notificar();
      return;
    }
    abrirDialogo('prologo', 'mapa');
  }

  // Conversa com retratos; ao terminar, segue para a tela de destino
  function abrirDialogo(id, destino) {
    app.dialogo = { id, passo: 0, destino };
    app.tela = 'dialogo';
    salvar();
    notificar();
  }

  function avancarDialogo(total) {
    const d = app.dialogo;
    if (d.passo < total - 1) {
      d.passo += 1;
      salvar();
      notificar();
      return;
    }
    app.dialogo = null;
    if (d.destino === 'clinico') return iniciarModoClinico('metastatico');
    if (d.destino === 'virada') return irParaVirada();
    app.tela = d.destino;
    salvar();
    notificar();
  }

  // Modo aula: as mesmas 3 perguntas antes e depois
  function responderQuestoes(respostas) {
    const pre = app.respostasAula.pre.length === 0;
    app.respostasAula[pre ? 'pre' : 'pos'] = respostas;
    if (pre) return abrirDialogo('prologo', 'mapa');
    app.tela = 'final';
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
    app.run.lutasVencidas = D.chefes.slice(0, idx).map(c => c.id);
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
    app.linhagem.push({
      ci: app.ciAtual,
      v: lutaAtiva.resultado.v,
      causa: app.relatorioAtual.subcausa || app.relatorioAtual.causa,
      inst: Math.round(app.run.inst),
      est: app.run.est,
      golpe: app.relatorioAtual.golpeMaisUsadoId
    });

    if (lutaAtiva.resultado.v) {
      app.derrotasSeguidas = 0;
      if (app.modo === 'historia') {
        app.posVitoriaAtual = aposVitoria(app.run, app.ciAtual, null);
        // Liberações na sequência História
        const proxCi = app.ciAtual + 1;
        if (proxCi < D.chefes.length) {
          app.conhecidos14 = registrarConhecidosPorCi(app.conhecidos14, proxCi);
          // Sugere um kit viável para a próxima luta; o jogador troca à vontade na preparação
          app.equipados = golpesSugeridos(proxCi);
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
      salvar();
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

  const tracosDoEvento = () => Object.keys(D.tracos).filter(k => D.tracos[k].aposBarreira === app.ciAtual + 1);

  // Depois do cartão: evento de vizinhança > encontro > próxima luta (ou diagnóstico, no fim)
  function seguirDe(etapa) {
    const historia = app.modo === 'historia';
    if (etapa === 'cartao' && historia && tracosDoEvento().length) {
      app.opcoesEvento = tracosDoEvento();
      app.conhecidos14 = registrarConhecidosEvento(app.conhecidos14, app.ciAtual + 1);
      app.tela = 'evento';
      salvar();
      notificar();
      return;
    }
    const enc = historia && etapa !== 'encontro' ? encontroDepoisDe(app.ciAtual, app.run, app.run.sorte ?? app.seedBase) : null;
    if (enc) {
      app.run.encontros = [...(app.run.encontros || []), enc];
      app.encontro = iniciarEncontro(enc, app.run);
      app.tela = 'encontro';
      salvar();
      notificar();
      return;
    }
    if (app.passoSeq >= sequenciaModo().length - 1) return irParaInterludio();
    prepararProximaLuta();
  }

  function responderEncontro(resposta) {
    responder(app.encontro, resposta);
    if (app.encontro.encerrado) concluirEncontro(app.encontro, app.run);
    salvar();
    notificar();
  }

  function avancarDeEncontro() {
    app.encontro = null;
    seguirDe('encontro');
  }

  function avancarDeCartao() {
    seguirDe('cartao');
  }

  function escolherTraco(tracoId) {
    if (!app.opcoesEvento.includes(tracoId)) return;
    if (!app.run.tracos.includes(tracoId)) {
      app.run.tracos.push(tracoId);
      app.run.inst += instDoTraco(app.run, tracoId);
    }
    app.opcoesEvento = [];
    seguirDe('evento');
  }

  function prepararProximaLuta() {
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
    app.tela = 'preparacao';
    salvar();
    notificar();
  }

  function irParaInterludio() {
    lutaAtiva = null;
    app.diagnostico = diagnosticarTumor(app.run);
    app.tela = 'interludio';
    salvar();
    notificar();
  }

  function avancarDeInterludio() {
    irParaVirada();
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
    if (app.viradaPasso < 1) {
      app.viradaPasso += 1;
      notificar();
    } else {
      abrirDialogo('equipe', 'clinico');
    }
  }

  function iniciarModoClinico(cenario = 'metastatico') {
    if (!app.diagnostico) {
      app.diagnostico = diagnosticarTumor(app.run);
    }
    clinicoAtivo = iniciarClinico(cenario, app.diagnostico.alvoImune, perfilClinico(app.run));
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
        sequencia: [...clinicoAtivo.sequencia],
        historico: clinicoAtivo.historico
      };
      salvar();
    }
    notificar();
  }

  function usarBiopsiaLiquida() {
    if (!clinicoAtivo || clinicoAtivo.encerrado || clinicoAtivo.biopsia) return;
    biopsiaLiquida(clinicoAtivo);
    notificar();
  }

  function reiniciarPlanoClinico() {
    if (!clinicoAtivo) return;
    iniciarModoClinico(clinicoAtivo.cen);
  }

  function irParaFinal() {
    const res = Object.values(app.resultadosClinicos);
    const melhor = ['remissao', 'controle', 'ativa'].find(c => res.some(r => r.classificacao.codigo === c));
    abrirDialogo(melhor ? `fim_${melhor}` : 'fim_ativa', app.aula && app.respostasAula.pos.length === 0 ? 'questoes' : 'final');
  }

  function coletarLamina(id) {
    if (app.laminas.includes(id)) return false;
    app.laminas.push(id);
    salvar();
    return true;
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
    irParaInterludio,
    abrirDialogo,
    avancarDialogo,
    responderQuestoes,
    responderEncontro,
    avancarDeEncontro,
    usarBiopsiaLiquida,
    coletarLamina,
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
