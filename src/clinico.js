// Motor puro do Modo Clínico e da Virada (sem DOM).
// Determinístico, lendo todos os parâmetros de dados.json via motor.js.

import { D, has } from './motor.js';

// Traduz a partida em um perfil do tumor: cada escolha do clone vira um número do plano.
export function perfilClinico(run) {
  const P = D.modoClinico.perfil;
  const M = D.modoClinico;
  const usos = run?.historicoGolpes || {};
  const fr = g => Math.min(1, (usos[g] || 0) / P.usosMax);
  const dna = Math.round(run?.inst ?? D.regras.instInicial);
  const tec = D.tecidos[run?.tecido]?.clinico || {};
  const tracos = { tracos: run?.tracos || [] };
  return {
    dna,
    tecido: run?.tecido || null,
    vasos: (usos.vasos || 0) > 0,
    TFator: 1 + (P.TFator - 1) * fr('plasticidade'),
    RFator: dna >= P.dnaAlto ? P.RFator : 1,
    cirurgia: tec.cirurgia || 1,
    crescS: M.crescS + (P.crescSMax - M.crescS) * fr('sinal') + (has(tracos, 'inervacao') ? P.inervacaoCresc : 0),
    quimioS: M.acoes.quimio.S + (P.quimioSMax - M.acoes.quimio.S) * fr('sinal'),
    fator: {
      quimio: 1,
      parp: tec.parp || 1,
      radio: (tec.radio || 1) * (dna >= P.dnaAlto ? P.radioDnaAlto : 1),
      imuno: (tec.imuno || 1) * (has(tracos, 'tam') ? P.tamImuno : 1),
      alvo: (tec.alvo || 1) * (has(tracos, 'inervacao') ? P.inervacaoAlvo : 1)
    }
  };
}

// Populações do cenário já ajustadas ao perfil
function populacaoInicial(c, perfil) {
  return { S: c.S, T: c.T * (perfil?.TFator ?? 1), R: c.R * (perfil?.RFator ?? 1) };
}

// Fração que sobra de cada população após uma modalidade (menor = mais efeito)
function fatoresAcao(a, ctx) {
  const M = D.modoClinico;
  const A = M.acoes[a];
  const p = ctx.perfil;
  let base = a === 'imuno' && !ctx.alvoImune ? { S: A.semAlvo, T: A.semAlvo, R: A.semAlvo } : { S: A.S, T: A.T, R: A.R };
  if (a === 'parp') {
    const dna = p?.dna ?? 0;
    if (dna >= M.parp.dnaForte) base = M.parp.forte;
    else if (dna >= M.parp.dnaMeio) base = M.parp.meio;
  }
  if (a === 'quimio' && p) base = { ...base, S: p.quimioS };
  const k = (p?.fator?.[a] ?? 1) * (ctx.janela > 0 && M.janelaVascular.acoes.includes(a) ? M.janelaVascular.fator : 1)
    * ((ctx.usos?.[a] || 0) >= (M.adaptacao[a]?.apos ?? Infinity) ? M.adaptacao[a].fator : 1);
  const ate1 = x => Math.min(1, x * k);
  return { S: ate1(base.S), T: ate1(base.T), R: ate1(base.R) };
}

const SOZINHAS = ['cirurgia', 'pausa']; // não entram em combinação

export function custoTox(acao) {
  const M = D.modoClinico;
  const partes = acao.split('+');
  return partes.reduce((s, a) => s + M.acoes[a].tox, 0) + (partes.length > 1 ? M.combinacao.toxExtra : 0);
}

// Motivo de bloqueio, ou null se a ação (simples ou "a+b") pode ser usada
export function motivoBloqueioClinico(est, acao) {
  const M = D.modoClinico;
  const partes = acao.split('+');
  if (partes.length > 2 || partes[0] === partes[1] || partes.some(a => !M.acoes[a])) return 'Ação inválida';
  if (est.encerrado) return 'Plano concluído';
  if (partes.length === 2) {
    if (partes.some(a => SOZINHAS.includes(a))) return 'Não combina';
    if (est.combinacoesUsadas >= M.combinacao.usos) return `${M.combinacao.usos} combinações por plano`;
  }
  if (partes.includes('cirurgia') && est.cirurgiaUsada) return '1 vez por plano';
  if (partes.includes('antivegf') && !est.perfil?.vasos) return 'Este tumor não chamou vasos';
  if (est.tox + custoTox(acao) > M.toxMax) return 'O corpo precisa de uma pausa';
  return null;
}

// Um ciclo completo. Altera e devolve o estado numérico { S, T, R, tox, janela, ... }.
function aplicarCiclo(est, acao) {
  const M = D.modoClinico;
  const c = M.cenarios[est.cen];
  let { S, T, R: Re } = est;
  const partes = acao.split('+');
  if (partes.length === 2) est.combinacoesUsadas += 1;
  if (partes.includes('antivegf')) est.janela = M.janelaVascular.ciclos;
  if (acao === 'cirurgia') {
    est.cirurgiaUsada = true;
    const k = 1 - c.cirurgia * (est.perfil?.cirurgia ?? 1);
    S *= k;
    T *= k;
    Re *= k;
  } else if (acao === 'pausa') {
    const x = T * M.TparaSnaPausa;
    T -= x;
    S += x;
  } else {
    const x = S * M.SparaT;
    S -= x;
    T += x;
    for (const a of partes) {
      const f = fatoresAcao(a, est);
      S *= f.S;
      T *= f.T;
      Re *= f.R;
    }
    for (const a of partes) est.usos[a] = (est.usos[a] || 0) + 1;
  }
  S *= est.perfil?.crescS ?? M.crescS;
  T *= M.crescT;
  Re *= M.crescR;
  est.S = S;
  est.T = T;
  est.R = Re;
  est.tox = Math.max(0, est.tox + custoTox(acao));
  if (est.janela > 0) est.janela -= 1;
  return est;
}

// Biópsia líquida (ctDNA): ação livre, 1 vez por plano. Estima o próximo ciclo de cada opção simples.
export function biopsiaLiquida(est) {
  if (est.encerrado) throw new Error('O plano clínico já terminou.');
  if (est.biopsiaCiclo !== null) throw new Error('A biópsia líquida só pode ser usada 1 vez.');
  est.biopsiaCiclo = est.ciclo;
  const previsao = Object.keys(D.modoClinico.acoes)
    .filter(a => a !== 'pausa' && !motivoBloqueioClinico(est, a))
    .map(a => {
      const f = aplicarCiclo({ ...est, usos: { ...est.usos } }, a);
      return { acao: a, carga: f.S + f.T + f.R, R: f.R };
    })
    .sort((x, y) => x.carga - y.carga);
  est.biopsia = { R: est.R, fracaoR: est.R / est.carga, crescR: D.modoClinico.crescR, previsao };
  return est.biopsia;
}

export function diagnosticarTumor(run) {
  const usados = run?.historicoGolpes || {};
  const instFinal = Math.round(run?.inst ?? D.regras.instInicial);
  const usouSinal = (usados.sinal || 0) > 0;
  const usouPdl1 = (usados.pdl1 || 0) > 0;
  const usouVasos = (usados.vasos || 0) > 0;
  const usouTolerante = (usados.plasticidade || 0) > 0;
  const alvoImune = Boolean(usouPdl1 || instFinal >= 40);

  const pistas = [];
  if (usouSinal) {
    pistas.push({
      id: 'sinal',
      usou: 'Grito Autócrino',
      fraqueza: 'Cresce mais rápido, mas a quimioterapia elimina mais células sensíveis'
    });
  }
  if (alvoImune) {
    pistas.push({
      id: 'imune',
      usou: usouPdl1 && instFinal >= 40
        ? `PD-L1 e instabilidade ${instFinal}`
        : usouPdl1
          ? 'Máscara PD-L1'
          : `Instabilidade final ${instFinal} (40+)`,
      fraqueza: 'Imunoterapia tem alvo'
    });
  }
  if (usouVasos) {
    pistas.push({
      id: 'vasos',
      usou: 'Chamado Angiogênico',
      fraqueza: 'O anti-VEGF fica disponível e ajuda o remédio a chegar'
    });
  }
  if (usouTolerante) {
    pistas.push({
      id: 'plasticidade',
      usou: 'Latência Camaleônica',
      fraqueza: 'Uma parte dorme e volta: pausas, combinações e ferroptose importam'
    });
  }
  if (instFinal >= 60) {
    pistas.push({
      id: 'instabilidade',
      usou: `Instabilidade alta (${instFinal})`,
      fraqueza: 'Mais células resistentes, mas reparo de DNA no limite: radioterapia e inibidor de PARP pesam mais'
    });
  }
  if (has({ tracos: run?.tracos || [] }, 'inervacao')) {
    pistas.push({ id: 'inervacao', usou: 'Inervação Tumoral', fraqueza: 'Cresce um pouco mais rápido, mas a terapia-alvo rende mais' });
  }
  if (has({ tracos: run?.tracos || [] }, 'tam')) {
    pistas.push({ id: 'tam', usou: 'Macrófago recrutado', fraqueza: 'A imunoterapia rende um pouco menos: combinar ajuda' });
  }
  if (pistas.length === 0) {
    pistas.push({
      id: 'populacao',
      usou: 'População heterogênea (S, T e R)',
      fraqueza: 'Combinar terapias evita selecionar apenas as células resistentes'
    });
  }

  return {
    alvoImune,
    instFinal,
    pistas
  };
}

export function classificarCarga(carga, cargaInicial) {
  const M = D.modoClinico;
  if (carga < M.remissao) {
    return {
      codigo: 'remissao',
      titulo: 'Remissão',
      subtitulo: 'Carga tumoral reduzida abaixo do limiar detectável do jogo.'
    };
  }
  if (carga <= cargaInicial * M.controleFracao) {
    return {
      codigo: 'controle',
      titulo: 'Doença controlada',
      subtitulo: '"Viver com" também é resultado.'
    };
  }
  return {
    codigo: 'ativa',
    titulo: 'Doença ativa',
    subtitulo: 'Hora de rediscutir o plano.'
  };
}

// Função pura compatível com clinico(cen, alvoImune, seq, perfil) do simulador.mjs
export function clinico(cen, alvoImune, seq, perfil = null) {
  const est = iniciarClinico(cen, alvoImune, perfil);
  for (const a of seq) {
    if (motivoBloqueioClinico(est, a)) return null;
    aplicarCiclo(est, a);
  }
  const carga = est.S + est.T + est.R;
  return {
    carga,
    tox: est.tox,
    S: est.S,
    T: est.T,
    R: est.R,
    cargaInicial: est.cargaInicial,
    classificacao: classificarCarga(carga, est.cargaInicial)
  };
}

export function iniciarClinico(cen = 'metastatico', alvoImune = true, perfil = null) {
  const M = D.modoClinico;
  const c = M.cenarios[cen];
  if (!c) throw new Error(`Cenário clínico inválido: ${cen}`);
  const { S, T, R: Re } = populacaoInicial(c, perfil);
  const cargaInicial = S + T + Re;
  return {
    cen,
    nomeCenario: c.nome,
    alvoImune: Boolean(alvoImune),
    perfil,
    ciclo: 0,
    ciclosMax: M.ciclos,
    toxMax: M.toxMax,
    S,
    T,
    R: Re,
    carga: cargaInicial,
    cargaInicial,
    tox: 0,
    janela: 0,
    cirurgiaUsada: false,
    usos: {},
    combinacoesUsadas: 0,
    biopsiaCiclo: null,
    biopsia: null,
    sequencia: [],
    historico: [
      { ciclo: 0, acao: null, S, T, R: Re, carga: cargaInicial, tox: 0 }
    ],
    encerrado: false,
    classificacao: null
  };
}

export const NOMES_CLINICOS = {
  cirurgia: 'Cirurgia',
  quimio: 'Quimioterapia',
  radio: 'Radioterapia',
  imuno: 'Imunoterapia',
  alvo: 'Terapia-alvo',
  antivegf: 'Anti-VEGF',
  parp: 'Inibidor de PARP',
  ferroptose: 'Indutor de ferroptose',
  pausa: 'Pausa'
};

// Modalidades que este tumor já aprendeu a driblar (usadas vezes demais)
export const adaptacoesAtivas = est => Object.keys(est.usos).filter(a => est.usos[a] >= (D.modoClinico.adaptacao[a]?.apos ?? Infinity));

export const nomeAcaoClinica = acao => acao.split('+').map(a => NOMES_CLINICOS[a] || a).join(' + ');

export function acoesClinicasDisponiveis(est) {
  return Object.entries(D.modoClinico.acoes).map(([id, A]) => {
    const motivo = motivoBloqueioClinico(est, id);
    return { id, nome: NOMES_CLINICOS[id] || id, deltaTox: A.tox, bloqueada: Boolean(motivo), motivo };
  });
}

// Pares possíveis para uma modalidade já escolhida no ciclo
export function paresClinicos(est, primeira) {
  return Object.keys(D.modoClinico.acoes)
    .filter(b => b !== primeira && !motivoBloqueioClinico(est, `${primeira}+${b}`));
}

export function aplicarAcaoClinica(est, acao) {
  const motivo = motivoBloqueioClinico(est, acao);
  if (motivo) throw new Error(motivo);

  aplicarCiclo(est, acao);
  est.carga = est.S + est.T + est.R;
  est.ciclo += 1;
  est.sequencia.push(acao);
  est.historico.push({
    ciclo: est.ciclo,
    acao,
    S: est.S,
    T: est.T,
    R: est.R,
    carga: est.carga,
    tox: est.tox
  });

  if (est.ciclo >= est.ciclosMax) {
    est.encerrado = true;
    est.classificacao = classificarCarga(est.carga, est.cargaInicial);
  }
  return est;
}
