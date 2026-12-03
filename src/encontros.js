// Motor puro dos encontros sem combate (macrófago e travessia do vaso). Sem DOM, sem sorteio.
// Regras em dados.json > encontros. Nunca bloqueiam a partida: perder custa só um pouco de DNA.

import { D } from './motor.js';

export const encontroDepoisDe = ci => Object.keys(D.encontros).find(id => D.encontros[id].aposCi === ci) || null;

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
