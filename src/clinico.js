// Motor puro do Modo Clínico e da Virada (sem DOM).
// Determinístico, lendo todos os parâmetros de dados.json via motor.js.

import { D } from './motor.js';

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
      usou: 'Sinal Autócrino',
      fraqueza: 'Divide-se rápido: sensível à quimioterapia'
    });
  }
  if (alvoImune) {
    pistas.push({
      id: 'imune',
      usou: usouPdl1 && instFinal >= 40
        ? `PD-L1 e instabilidade ${instFinal}`
        : usouPdl1
          ? 'Sinal de Pare (PD-L1)'
          : `Instabilidade final ${instFinal} (40+)`,
      fraqueza: 'Imunoterapia tem alvo'
    });
  }
  if (usouVasos) {
    pistas.push({
      id: 'vasos',
      usou: 'Brotamento de Vasos',
      fraqueza: 'Os vasos novos também podem ser alvo (antiangiogênicos)'
    });
  }
  if (usouTolerante) {
    pistas.push({
      id: 'plasticidade',
      usou: 'Estado Tolerante',
      fraqueza: 'Uma parte dorme e volta: pausas e combinações importam'
    });
  }
  if (instFinal >= 60) {
    pistas.push({
      id: 'instabilidade',
      usou: `Instabilidade alta (${instFinal})`,
      fraqueza: 'Reparo de DNA já no limite'
    });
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

// Função pura compatível com clinico(cen, alvoImune, seq) do simulador.mjs
export function clinico(cen, alvoImune, seq) {
  const M = D.modoClinico;
  const c = M.cenarios[cen];
  if (!c) throw new Error(`Cenário clínico inválido: ${cen}`);

  let { S, T, R: Re } = c;
  let tox = 0;
  let cir = 0;

  for (const a of seq) {
    const A = M.acoes[a];
    if (!A) return null;
    if ((a === 'cirurgia' && cir) || tox + A.tox > M.toxMax) return null;
    if (a === 'cirurgia') {
      cir = 1;
      const k = 1 - c.cirurgia;
      S *= k;
      T *= k;
      Re *= k;
    } else if (a === 'pausa') {
      const x = T * M.TparaSnaPausa;
      T -= x;
      S += x;
    } else {
      const k = a === 'imuno' && !alvoImune ? A.semAlvo : null;
      const x = S * M.SparaT;
      S = (S - x) * (k || A.S);
      T = (T + x) * (k || A.T);
      Re *= k || A.R;
    }
    S *= M.crescS;
    T *= M.crescT;
    Re *= M.crescR;
    tox = Math.max(0, tox + A.tox);
  }

  const carga = S + T + Re;
  const cargaInicial = c.S + c.T + c.R;
  return {
    carga,
    tox,
    S,
    T,
    R: Re,
    cargaInicial,
    classificacao: classificarCarga(carga, cargaInicial)
  };
}

export function iniciarClinico(cen = 'metastatico', alvoImune = true) {
  const M = D.modoClinico;
  const c = M.cenarios[cen];
  if (!c) throw new Error(`Cenário clínico inválido: ${cen}`);
  const cargaInicial = c.S + c.T + c.R;
  return {
    cen,
    nomeCenario: c.nome,
    alvoImune: Boolean(alvoImune),
    ciclo: 0,
    ciclosMax: M.ciclos,
    toxMax: M.toxMax,
    S: c.S,
    T: c.T,
    R: c.R,
    carga: cargaInicial,
    cargaInicial,
    tox: 0,
    cirurgiaUsada: false,
    sequencia: [],
    historico: [
      { ciclo: 0, acao: null, S: c.S, T: c.T, R: c.R, carga: cargaInicial, tox: 0 }
    ],
    encerrado: false,
    classificacao: null
  };
}

export function acoesClinicasDisponiveis(est) {
  const M = D.modoClinico;
  const nomes = {
    cirurgia: 'Cirurgia',
    quimio: 'Quimioterapia',
    radio: 'Radioterapia',
    imuno: 'Imunoterapia',
    alvo: 'Terapia-alvo',
    pausa: 'Pausa'
  };
  return Object.entries(M.acoes).map(([id, A]) => {
    let bloqueada = false;
    let motivo = null;
    if (est.encerrado) {
      bloqueada = true;
      motivo = 'Plano concluído';
    } else if (id === 'cirurgia' && est.cirurgiaUsada) {
      bloqueada = true;
      motivo = '1 vez por plano';
    } else if (est.tox + A.tox > M.toxMax) {
      bloqueada = true;
      motivo = 'O corpo precisa de uma pausa';
    }
    return {
      id,
      nome: nomes[id] || id,
      deltaTox: A.tox,
      bloqueada,
      motivo
    };
  });
}

export function aplicarAcaoClinica(est, acao) {
  if (est.encerrado) throw new Error('O plano clínico já terminou.');
  const M = D.modoClinico;
  const c = M.cenarios[est.cen];
  const A = M.acoes[acao];
  if (!A) throw new Error(`Ação clínica inválida: ${acao}`);
  if (acao === 'cirurgia' && est.cirurgiaUsada) {
    throw new Error('Cirurgia só pode ser usada 1 vez.');
  }
  if (est.tox + A.tox > M.toxMax) {
    throw new Error('O corpo precisa de uma pausa.');
  }

  let { S, T, R: Re, tox } = est;
  if (acao === 'cirurgia') {
    est.cirurgiaUsada = true;
    const k = 1 - c.cirurgia;
    S *= k;
    T *= k;
    Re *= k;
  } else if (acao === 'pausa') {
    const x = T * M.TparaSnaPausa;
    T -= x;
    S += x;
  } else {
    const k = acao === 'imuno' && !est.alvoImune ? A.semAlvo : null;
    const x = S * M.SparaT;
    S = (S - x) * (k || A.S);
    T = (T + x) * (k || A.T);
    Re *= k || A.R;
  }
  S *= M.crescS;
  T *= M.crescT;
  Re *= M.crescR;
  tox = Math.max(0, tox + A.tox);

  est.S = S;
  est.T = T;
  est.R = Re;
  est.carga = S + T + Re;
  est.tox = tox;
  est.ciclo += 1;
  est.sequencia.push(acao);
  est.historico.push({
    ciclo: est.ciclo,
    acao,
    S,
    T,
    R: Re,
    carga: est.carga,
    tox
  });

  if (est.ciclo >= est.ciclosMax) {
    est.encerrado = true;
    est.classificacao = classificarCarga(est.carga, est.cargaInicial);
  }
  return est;
}
