// Motor puro dos encontros sem combate: dois fixos (macrófago e travessia) e os sorteados. Sem DOM.
// Regras em dados.json > encontros. Nunca bloqueiam a partida: perder custa só um pouco de DNA.

import { D } from './motor.js';

// Sorteio próprio por partida: não mexe na sequência de sorteios das lutas
function sorte(semente, ci, vez) {
  let h = Math.imul((semente | 0) + ci * 7919 + vez * 104729, 2654435761);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

export function encontroDepoisDe(ci, run, semente) {
  const fixo = Object.keys(D.encontros).find(id => D.encontros[id].aposCi === ci);
  if (fixo) return fixo;
  const vistos = run.encontros || [];
  const opcoes = Object.keys(D.encontros).filter(id => {
    const E = D.encontros[id];
    return E.sorteio?.includes(ci) && !vistos.includes(id) && (!E.tecidos || E.tecidos.includes(run.tecido || 'colon'));
  });
  if (!opcoes.length || sorte(semente, ci, 0) >= D.encontrosChance) return null;
  return opcoes[Math.floor(sorte(semente, ci, 1) * opcoes.length)];
}

export function iniciarEncontro(id, run) {
  const E = D.encontros[id];
  if (!E) throw new Error(`Encontro inválido: ${id}`);
  return {
    id,
    passo: 0,
    vida: E.integridade,
    escudo: 0,
    escudoResta: 0,
    recruta: 0,
    ultima: null,
    acertou: null,
    inflamado: run.tracos.includes('inflamacao'),
    log: [],
    encerrado: false,
    v: null
  };
}

export function responder(enc, resposta) {
  const E = D.encontros[enc.id];
  const r = E.respostas[resposta];
  if (!r || enc.encerrado) throw new Error(`Resposta inválida: ${resposta}`);
  const ameaca = E.ameacas[enc.passo];
  let fator;
  if (enc.id === 'macrofago') {
    if (r.escudo > 0) { enc.escudo = r.escudo; enc.escudoResta = E.escudoDura; }
    enc.recruta += r.recruta;
    fator = E.escudoFator[enc.escudo] * (enc.inflamado && r.recruta ? E.inflamacaoFator : 1);
  } else {
    fator = r[ameaca] * (enc.ultima === resposta ? E.repeteFator : 1);
  }
  enc.acertou = fator <= 0.4;
  const dano = Math.round(E.dano[ameaca] * fator);
  enc.vida = Math.max(0, enc.vida - dano);
  enc.ultima = resposta;
  if (enc.escudoResta > 0 && --enc.escudoResta === 0) enc.escudo = 0;
  enc.log.push({ ameaca, resposta, dano });
  enc.passo += 1;
  if (enc.vida <= 0 || enc.passo >= E.ameacas.length) {
    enc.encerrado = true;
    enc.v = enc.vida > 0;
    enc.recrutou = enc.v && enc.recruta >= (E.recrutaMeta ?? Infinity);
  }
  return enc;
}

// Aplica prêmio ou custo na partida
export function concluirEncontro(enc, run) {
  if (!enc.encerrado) throw new Error('O encontro ainda não terminou.');
  const E = D.encontros[enc.id];
  if (enc.recrutou) run.tracos.push(E.traco);
  if (enc.v) for (const [k, n] of Object.entries(E.premio || {})) run.itens[k] = (run.itens[k] || 0) + n;
  else run.inst += E.penalInst ?? 5;
}
