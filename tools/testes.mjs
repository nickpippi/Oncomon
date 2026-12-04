// Suíte de testes automatizados da Fase 1 (Motor + Modo Clínico)
// Execução: node tools/testes.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as Sim from '../simulador.mjs';
import {
  D,
  rng,
  novaRun,
  usarTecido,
  liberados,
  iniciarLuta,
  turno,
  fim,
  aposVitoria,
  golpesLegais,
  fatorFamilia
} from '../src/motor.js';
import {
  clinico,
  iniciarClinico,
  aplicarAcaoClinica,
  acoesClinicasDisponiveis,
  adaptacoesAtivas,
  biopsiaLiquida,
  perfilClinico,
  diagnosticarTumor
} from '../src/clinico.js';
import { paginar, textoEvento } from '../src/narracao.js';
import { iniciarEncontro, responder, concluirEncontro, encontroDepoisDe } from '../src/encontros.js';

let passados = 0;
function teste(nome, fn) {
  fn();
  passados++;
  console.log(`  [OK] ${nome}`);
}

console.log('Iniciando testes do motor Oncomon...');

// 1. Determinismo: mesma semente dá o mesmo resultado
teste('Mesma semente produz exatamente o mesmo resultado e eventos', () => {
  const rodar = seed => {
    const run = novaRun();
    const est = iniciarLuta(run, 0, ['sinal', 'freio'], { seed });
    const log = [];
    while (!est.encerrada) {
      const leg = golpesLegais(est);
      const r = turno(est, { golpe: leg[0] || 'necrose' });
      log.push({ hpP: est.p.hp, hpE: est.e.hp, inst: est.run.inst, evTipos: r.eventos.map(e => e.tipo) });
    }
    return { res: est.resultado, log };
  };
  assert.deepEqual(rodar(12345), rodar(12345));
});

// 2. Paridade turno a turno de HP, PP e instabilidade contra simulador.mjs
teste('Com a mesma semente e ações, HP turno a turno é idêntico ao simulador.mjs em todas as lutas', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const runSim = Sim.novaRun();
    const runMot = novaRun();
    const rSim = Sim.rng(seed);
    const rMot = rng(seed);

    for (let ci = 0; ci < D.chefes.length; ci++) {
      const eq = Sim.liberados(ci).slice(0, 4);
      const acoesGravadas = [];
      const hpTurnoSim = [];

      // Captura ações e HP turno a turno executando o simulador original
      const polGravadora = s => {
        const escolha = Sim.pol.atento(s);
        acoesGravadas.push({ ...escolha });
        return escolha;
      };
      // Precisamos medir também o HP turno a turno: interceptamos na leitura do turno seguinte
      const polComLog = s => {
        if (s.t > 1) hpTurnoSim.push({ t: s.t - 1, hpP: s.p.hp, hpE: s.e.hp, inst: s.run.inst });
        return polGravadora(s);
      };

      const resSim = Sim.batalha(runSim, ci, eq, polComLog, rSim);

      // Agora roda passo a passo no motor refatorado com as mesmas ações e mesma sequência RNG
      const est = iniciarLuta(runMot, ci, eq, { rnd: rMot });
      const hpTurnoMot = [];
      let idx = 0;
      while (!est.encerrada) {
        const a = acoesGravadas[idx++];
        const leg = golpesLegais(est);
        const acaoFinal = (!a.item && !leg.includes(a.golpe)) ? { golpe: 'necrose' } : a;
        turno(est, acaoFinal);
        if (!est.encerrada) {
          hpTurnoMot.push({ t: est.t, hpP: est.p.hp, hpE: est.e.hp, inst: est.run.inst });
        }
      }

      assert.deepEqual(hpTurnoMot, hpTurnoSim, `Divergência turno a turno na luta ${ci} (seed=${seed})`);
      assert.equal(est.resultado.v, resSim.v);
      assert.equal(est.resultado.t, resSim.t);
      assert.equal(est.resultado.causa, resSim.causa);
      assert.equal(runMot.hp, runSim.hp);
      assert.equal(runMot.inst, runSim.inst);
      assert.deepEqual(runMot.pp, runSim.pp);

      const ops = Object.keys(D.tracos).filter(k => D.tracos[k].aposBarreira === ci + 1);
      const tr = ops[seed % ops.length] || null;
      Sim.aposVitoria(runSim, ci, tr);
      aposVitoria(runMot, ci, tr);
      assert.equal(runMot.hp, runSim.hp);
      assert.equal(runMot.inst, runSim.inst);
      assert.equal(runMot.est, runSim.est);
    }
  }
});

// 3. Catástrofe mitótica em instabilidade >= 100 no fim do turno
teste('Catástrofe mitótica ocorre ao atingir 100 de instabilidade no fim do turno', () => {
  const run = novaRun();
  run.inst = 96;
  const est = iniciarLuta(run, 0, ['freio', 'sinal'], { seed: 42 });
  // Queda do Guardião soma +5 de instabilidade -> 101 >= 100 -> catástrofe no fim do turno
  const res = turno(est, { golpe: 'freio' });
  assert.equal(est.encerrada, true);
  assert.equal(est.resultado.v, false);
  assert.equal(est.resultado.causa, 'catastrofe');
  assert(res.eventos.some(e => e.tipo === 'catastrofe'));
});

// 4. Item gasta o turno (adversário age no mesmo turno)
teste('Usar item consome a quantidade, aplica efeito e gasta o turno', () => {
  const run = novaRun();
  run.inst = 50;
  run.itens = { reparo: 1 };
  const est = iniciarLuta(run, 0, ['sinal', 'freio'], { seed: 7 });
  const hpAntes = est.p.hp;
  const res = turno(est, { item: 'reparo' });
  assert.equal(run.itens.reparo, 0);
  assert.equal(run.inst, 25);
  assert.equal(est.t, 1);
  // Inimigo agiu no mesmo turno (causando dano a B1)
  assert(est.p.hp < hpAntes, 'Inimigo deve agir quando o jogador usa um item');
  assert(res.eventos.some(e => e.tipo === 'item_usado' && e.item === 'reparo'));
  assert(res.eventos.some(e => e.tipo === 'golpe_inimigo'));
});

// 2b. Paridade ampla: kits, itens, traços, TAM, tecido e ajuda por derrota sorteados
teste('Motor e simulador são idênticos em 2000 lutas sorteadas', () => {
  const sorteia = (v, r) => v[Math.floor(r() * v.length)];
  for (let seed = 1; seed <= 2000; seed++) {
    const r = rng(seed * 7919);
    const ci = Math.floor(r() * D.chefes.length);
    const lib = Sim.liberados(ci);
    const eq = lib.map(g => [r(), g]).sort((a, b) => a[0] - b[0]).slice(0, 1 + Math.floor(r() * 4)).map(x => x[1]);
    const derrotas = Math.floor(r() * 5);
    const tecido = sorteia([null, ...Object.keys(D.tecidos)], r);
    const tracos = Object.keys(D.tracos).filter(() => r() < 0.3);
    const inst = 10 + Math.floor(r() * 60);
    const est = ci < 2 ? 0 : ci < 4 ? 1 : 2;
    const monta = run => Object.assign(run, { est, hp: D.estagios[est].hp, inst, tracos: [...tracos], itens: { atp: 1, reparo: 1, glicose: 1 } });
    const a = monta(Sim.novaRun(tecido));
    const b = monta(novaRun('historia', tecido));
    const acoes = [];
    const resSim = Sim.batalha(a, ci, eq, s => {
      const item = sorteia(['atp', 'reparo', 'glicose'], r);
      const acao = r() < 0.15 && s.run.itens[item] > 0 ? { item } : { golpe: s.leg.length ? sorteia(s.leg, r) : 'necrose' };
      acoes.push(acao);
      return acao;
    }, rng(seed), derrotas);
    const luta = iniciarLuta(b, ci, eq, { rnd: rng(seed), derrotas });
    let k = 0;
    while (!luta.encerrada) turno(luta, acoes[k++]);
    assert.deepEqual([luta.resultado.v, b.hp, b.inst, b.itens], [resSim.v, a.hp, a.inst, a.itens], `seed ${seed}`);
  }
});

// 5. Recarga: golpe com descanso é rejeitado, e nunca deixa o jogador sem ação
teste('Golpe em recarga é rejeitado por turno() e volta depois do descanso', () => {
  const run = novaRun();
  run.est = 2;
  run.hp = D.estagios[2].hp;
  const est = iniciarLuta(run, 4, ['invasao', 'warburg', 'plasticidade', 'telomerase'], { seed: 11 });
  turno(est, { golpe: 'invasao' });
  assert.equal(est.p.rec.invasao, 1);
  assert.throws(() => turno(est, { golpe: 'invasao' }), err => err.code === 'recarga');
  assert.equal(est.t, 1);
  turno(est, { golpe: 'plasticidade' });
  assert(golpesLegais(est).includes('invasao'));
  const so = iniciarLuta(novaRun(), 4, ['invasao'], { seed: 1 });
  so.p.hp = so.p.hpM = 9999;
  turno(so, { golpe: 'invasao' });
  assert.deepEqual(golpesLegais(so), ['invasao']);
});

// 6. Repetição: o mesmo golpe perde força, e trocar recupera
teste('Repetir golpe reduz o dano conforme regras.repete e alternar recupera', () => {
  const dano = seq => {
    const run = novaRun();
    const est = iniciarLuta(run, 0, ['sinal', 'freio'], { rnd: () => 0.5 });
    est.p.hp = est.p.hpM = 9999;
    est.e.hp = 9999;
    const out = [];
    for (const golpe of seq) {
      est.p.debA = 0;
      est.p.st = 0;
      out.push(turno(est, { golpe }).eventos.find(e => e.tipo === 'dano' && e.alvo === 'inimigo').valor);
    }
    return out;
  };
  const r = dano(['freio', 'freio', 'freio', 'freio', 'freio']);
  assert(r[0] > r[1] && r[1] > r[2] && r[2] > r[3]);
  assert.equal(r[3], r[4]);
  const alt = dano(['freio', 'freio', 'sinal', 'freio']);
  assert.equal(alt[3], r[1]); // cada turno com outro golpe recupera um degrau
});

// 6b. Família: forte e fraco contra o adversário
teste('Família do golpe aplica vantagem e resistência', () => {
  assert.equal(fatorFamilia(D.golpes.sinal, D.chefes[0]), D.regras.fraco);
  assert.equal(fatorFamilia(D.golpes.sinal, D.chefes[2]), D.regras.resiste);
  assert.equal(fatorFamilia(D.golpes.warburg, D.chefes[2]), 1);
});

// 7. Bloqueio de Apoptose funciona apenas uma vez por luta
teste('Bloqueio de Apoptose segura dano letal a 1 HP apenas uma vez por luta', () => {
  const run = novaRun();
  run.est = 1;
  run.hp = 5; // HP bem baixo para garantir dano letal
  const est = iniciarLuta(run, 2, ['apoptose', 'sinal', 'freio', 'telomerase'], { seed: 9 });
  // Turno 1: Linfócito T usa Reconhecer Antígeno (sem dano), jogador ativa apoptose (3 turnos)
  turno(est, { golpe: 'apoptose' });
  assert.equal(est.p.sob > 0, true);
  assert.equal(est.p.sobUsado, false);

  // Turno 2: Linfócito T usa Disparo Citotóxico (letal para 5 HP) -> sobrevive com 1 HP!
  const r2 = turno(est, { golpe: 'sinal' });
  assert.equal(est.p.hp, 1);
  assert.equal(est.p.sobUsado, true);
  assert.equal(est.encerrada, false);
  assert(r2.eventos.some(e => e.tipo === 'sobreviveu_apoptose'));

  // Turno 3: Tentar renovar apoptose e sofrer novo Disparo Citotóxico -> morre pois é 1x por luta!
  turno(est, { golpe: 'apoptose' });
  assert.equal(est.encerrada, true);
  assert.equal(est.resultado.v, false);
  assert.equal(est.p.hp <= 0, true);
});

// 8. Modo Clínico: cirurgia + 5 pausas no cenário cedo termina em remissão
teste('Modo Clínico: cirurgia seguida de 5 pausas no cenário cedo termina em remissão (< 8)', () => {
  const seq = ['cirurgia', 'pausa', 'pausa', 'pausa', 'pausa', 'pausa'];
  const rDireto = clinico('insitu', false, seq);
  assert(rDireto !== null);
  assert(rDireto.carga < D.modoClinico.remissao);
  assert.equal(rDireto.classificacao.codigo, 'remissao');

  // Testa também a máquina passo a passo e bloqueio de segunda cirurgia
  const est = iniciarClinico('insitu', false);
  aplicarAcaoClinica(est, 'cirurgia');
  const disp = acoesClinicasDisponiveis(est);
  assert.equal(disp.find(a => a.id === 'cirurgia').bloqueada, true);
  for (let i = 0; i < 5; i++) aplicarAcaoClinica(est, 'pausa');
  assert.equal(est.encerrado, true);
  assert.equal(est.classificacao.codigo, 'remissao');
  assert.equal(est.carga, rDireto.carga);
});

// 9. Teste extra: bloqueio de toxicidade > 100 e diagnóstico da Virada
teste('Modo Clínico bloqueia toxicidade > 100 e Virada identifica alvos corretamente', () => {
  const est = iniciarClinico('metastatico', true);
  for (let i = 0; i < 4; i++) aplicarAcaoClinica(est, 'quimio'); // 4 x 25 = 100 tox
  assert.equal(est.tox, 100);
  const disp = acoesClinicasDisponiveis(est);
  assert.equal(disp.find(a => a.id === 'quimio').bloqueada, true);
  assert.equal(disp.find(a => a.id === 'quimio').motivo, 'O corpo precisa de uma pausa');
  assert.equal(disp.find(a => a.id === 'pausa').bloqueada, false);

  const run = novaRun();
  run.inst = 45;
  run.historicoGolpes = { sinal: 3, vasos: 1, plasticidade: 2 };
  const diag = diagnosticarTumor(run);
  assert.equal(diag.alvoImune, true);
  assert(diag.pistas.length >= 4);
});

// 10. Teste de fim() e Necrose quando PP zera
teste('Necrose só é aceita quando nenhum golpe equipado é usável, e fim() aplica pós-vitória', () => {
  const run = novaRun();
  const est = iniciarLuta(run, 0, ['sinal'], { seed: 5 });
  assert.throws(() => turno(est, { golpe: 'necrose' }), err => err.code === 'necrose_indisponivel');

  run.pp.sinal = 0;
  const r = turno(est, { golpe: 'necrose' });
  assert(r.eventos.some(e => e.tipo === 'golpe_jogador' && e.golpe === 'necrose'));

  // Força vitória rápida em outra luta para validar fim() e evolução em B2 (ci=1)
  const run2 = novaRun();
  const est2 = iniciarLuta(run2, 1, ['sinal', 'freio', 'telomerase', 'apoptose'], { seed: 2 });
  est2.e.hp = 1;
  turno(est2, { golpe: 'sinal' });
  assert.equal(est2.encerrada, true);
  assert.equal(est2.resultado.v, true);
  const pos = fim(est2, 'mhc');
  assert.equal(pos.posVitoria.evoluiu, true);
  assert.equal(run2.est, 1);
  assert.equal(run2.hp, 180);
  assert(run2.tracos.includes('mhc'));
});

// 10b. Narração: toda ação da luta vira texto, sem perder evento
teste('Narração cobre todos os eventos em lutas sorteadas', () => {
  const r = rng(9);
  const n = { jogador: g => D.golpes[g].nome, inimigo: g => D.chefes.find(c => c.golpes[g]).golpes[g].nome, item: i => D.itens[i].nome, efeitoItem: () => 'ok' };
  const mudos = new Set(['turno_inicio', 'proximo_anuncio', 'cura']);
  const vistos = new Set();
  const tecidos = [null, ...Object.keys(D.tecidos)];
  for (let i = 0; i < 1500; i++) {
    const run = novaRun('historia', tecidos[Math.floor(i / D.chefes.length) % tecidos.length]);
    const ci = i % D.chefes.length;
    run.est = Math.floor(r() * D.estagios.length);
    run.hp = D.estagios[run.est].hp;
    run.inst = 10 + r() * 80;
    run.tracos = Object.keys(D.tracos).filter(() => r() < 0.3);
    run.itens = { glicose: 1, reparo: 1, atp: 1 };
    const lib = Object.keys(D.golpes).filter(g => g !== 'necrose').sort(() => r() - 0.5).slice(0, 4);
    const est = iniciarLuta(run, ci, lib, { seed: i + 1 });
    while (!est.encerrada) {
      const item = r() < 0.08 ? Object.keys(run.itens).find(k => run.itens[k] > 0) : null;
      const legais = golpesLegais(est);
      const { eventos } = turno(est, item ? { item } : { golpe: legais[Math.floor(r() * legais.length)] || 'necrose' });
      const pgs = paginar(eventos, est, n);
      assert.deepEqual(pgs.flatMap(p => p.eventos), eventos);
      for (const ev of eventos) {
        const t = textoEvento(ev, est, n);
        assert.equal(t === null, mudos.has(ev.tipo), JSON.stringify(ev));
        assert(!/undefined|NaN|null/.test(t || ''), t);
        vistos.add(`${ev.tipo}:${ev.efeito || ''}`);
      }
      for (const p of pgs) assert((p.texto || '').length <= 190, p.texto);
    }
  }
  assert(vistos.size >= 28, [...vistos].join(' '));
});

// 11. Paridade do cuidado clínico com o simulador, com perfil, combinação e adaptação
teste('clinico() do jogo é idêntico ao do simulador em 4000 planos sorteados', () => {
  const r = rng(5);
  const acoes = Object.keys(D.modoClinico.acoes);
  const cens = Object.keys(D.modoClinico.cenarios);
  let validos = 0;
  for (let i = 0; i < 4000; i++) {
    const run = novaRun('historia', [null, ...Object.keys(D.tecidos)][Math.floor(r() * 4)]);
    run.inst = 10 + r() * 80;
    run.tracos = ['tam', 'inervacao', 'mhc'].filter(() => r() < 0.5);
    run.historicoGolpes = { sinal: Math.floor(r() * 12), vasos: Math.floor(r() * 2), plasticidade: Math.floor(r() * 9) };
    const pf = r() < 0.2 ? null : perfilClinico(run);
    const seq = Array.from({ length: 6 }, () => {
      const a = acoes[Math.floor(r() * acoes.length)];
      return r() < 0.25 ? `${a}+${acoes[Math.floor(r() * acoes.length)]}` : a;
    });
    const cen = cens[Math.floor(r() * 3)];
    const im = r() < 0.5;
    const a = clinico(cen, im, seq, pf);
    const b = Sim.clinico(cen, im, seq, pf);
    assert.equal(a === null, b === null, seq.join(' '));
    if (!a) continue;
    validos++;
    assert(Math.abs(a.carga - b.carga) < 1e-9 && a.tox === b.tox, seq.join(' '));
  }
  assert(validos > 200, `poucos planos válidos: ${validos}`);
});

// 12. Adaptação e biópsia líquida
teste('Repetir a mesma terapia aciona adaptação; biópsia líquida não altera o estado', () => {
  const est = iniciarClinico('metastatico', true);
  for (let i = 0; i < D.modoClinico.adaptacao.alvo.apos; i++) aplicarAcaoClinica(est, 'alvo');
  assert.deepEqual(adaptacoesAtivas(est), ['alvo']);
  const antes = JSON.stringify([est.S, est.T, est.R, est.tox, est.usos]);
  const bio = biopsiaLiquida(est);
  assert.equal(JSON.stringify([est.S, est.T, est.R, est.tox, est.usos]), antes);
  const prev = bio.previsao.find(x => x.acao === 'radio').carga;
  aplicarAcaoClinica(est, 'radio');
  assert(Math.abs(est.carga - prev) < 1e-9);
  assert.throws(() => biopsiaLiquida(est));
});

// 13. Encontros
teste('Encontros: solução recruta o macrófago, erro custa DNA e nunca bloqueia', () => {
  const jogar = (id, seq, run = novaRun()) => {
    const enc = iniciarEncontro(id, run);
    for (const s of seq) if (!enc.encerrado) responder(enc, s);
    concluirEncontro(enc, run);
    return { enc, run };
  };
  const m = jogar('macrofago', ['cd47', 'citocinas', 'citocinas']);
  assert(m.enc.recrutou && m.run.tracos.includes('tam'));
  const erro = jogar('macrofago', ['citocinas', 'citocinas', 'citocinas']);
  assert.equal(erro.enc.v, false);
  assert.equal(erro.run.inst, D.regras.instInicial + 5);
  assert.equal(jogar('travessia', ['emt', 'plaquetas', 'plaquetas']).run.itens.glicose, 1);
  for (const r of Object.keys(D.encontros.travessia.respostas)) {
    assert.equal(jogar('travessia', [r, r, r]).enc.v, false, `travessia só com ${r} não deveria passar`);
  }
});

teste('Encontros sorteados: toda ameaça tem resposta, repetir não passa, e respeitam o tecido', () => {
  const TX = JSON.parse(fs.readFileSync(new URL('../textos.json', import.meta.url)));
  for (const [id, E] of Object.entries(D.encontros).filter(([, e]) => e.sorteio)) {
    const tx = TX.encontros[id];
    assert.deepEqual(Object.keys(tx.ameacas).sort(), [...E.ameacas].sort(), id);
    assert.deepEqual(Object.keys(tx.respostas).sort(), Object.keys(E.respostas).sort(), id);
    assert(tx.refs.every(r => TX.referencias[r]), id);
    const jogar = seq => { const e = iniciarEncontro(id, novaRun()); for (const r of seq) if (!e.encerrado) responder(e, r); return e.v; };
    assert.equal(jogar(E.ameacas.map(a => Object.keys(E.respostas).find(r => E.respostas[r][a] < 0.5))), true, id);
    for (const r of Object.keys(E.respostas)) assert.equal(jogar([r, r, r]), false, `${id} ${r}`);
  }
  const saiu = {};
  for (const t of Object.keys(D.tecidos)) for (let s = 1; s <= 600; s++) {
    const run = novaRun('historia', t);
    for (const ci of [0, 2, 3]) {
      const id = encontroDepoisDe(ci, run, s * 7);
      if (!id) { saiu.nada = (saiu.nada || 0) + 1; continue; }
      const E = D.encontros[id];
      assert(!(run.encontros || []).includes(id) && E.sorteio.includes(ci) && (!E.tecidos || E.tecidos.includes(t)));
      (run.encontros ||= []).push(id);
      saiu[id] = (saiu[id] || 0) + 1;
    }
  }
  for (const [id, E] of Object.entries(D.encontros)) if (E.sorteio) assert(saiu[id] > 100, `${id} quase não sai`);
  const p = 1 - saiu.nada / (5 * 600 * 3);
  assert(Math.abs(p - D.encontrosChance) < 0.05, `chance real ${p}`);
});

// 14. Premissa: só defesas do corpo são adversárias, e todo golpe tem texto
teste('Adversários são só defesas do corpo e todo conteúdo tem texto', () => {
  const TX = JSON.parse(fs.readFileSync(new URL('../textos.json', import.meta.url)));
  for (const c of D.chefes) {
    assert(/^b[1-6]$/.test(c.id));
    assert(TX.lutas[c.id].pista && TX.lutas[c.id].cartao && TX.lutas[c.id].dica);
    for (const g of Object.keys(c.golpes)) assert(TX.golpesInimigosDescricao[g]?.resumo && TX.golpesInimigosDescricao[g].ciencia, g);
  }
  for (const g of Object.keys(D.golpes)) {
    const t = TX.golpesDescricao[g];
    assert(t.simples.length <= 45 && t.resumo && t.acaoCombate, g);
  }
  for (const t of Object.keys(D.tracos)) assert(TX.tracosDescricao[t]?.resumo, t);
  for (const a of Object.keys(D.modoClinico.acoes)) assert(TX.clinico.acoes[a]?.simples && TX.clinico.acoes[a].ciencia, a);
  assert.deepEqual(Object.keys(TX.tecidos).sort(), Object.keys(D.tecidos).sort());
  const existe = (base, novo, onde) => { // toda troca de tecido precisa sobrescrever um texto que existe
    for (const [k, v] of Object.entries(novo)) {
      assert(k in base, `${onde}.${k} não existe`);
      if (v && typeof v === 'object' && !Array.isArray(v)) existe(base[k], v, `${onde}.${k}`);
    }
  };
  for (const [id, t] of Object.entries(TX.tecidos)) {
    assert(t.trajeto, id);
    usarTecido(id);
    for (const c of D.chefes) {
      const l = { ...TX.lutas[c.id], ...t.troca.textos.lutas?.[c.id] };
      assert(l.pista && l.cartao && l.dica && l.vinheta, `${id} ${c.id}`);
      assert(c.ia.every(g => c.golpes[g]) && Object.keys(c.golpes).every(g => c.ia.includes(g)), `${id} ${c.id}`);
      for (const g of Object.keys(c.golpes)) assert(TX.golpesInimigosDescricao[g]?.resumo && TX.golpesInimigosDescricao[g].ciencia, g);
      assert.equal(c.arte, id === 'colon' ? c.id : `${id}_${c.id}`);
    }
    for (const [g, d] of Object.entries(t.troca.textos.golpesDescricao)) assert(d.simples.length <= 45, `${id} ${g}`);
    for (const [g, v] of Object.entries(D.tecidos[id].golpes || {})) for (const k of Object.keys(v)) assert(k in D.golpes[g]);
    existe(TX, t.troca?.textos || {}, id);
    for (const [k, v] of Object.entries(t.troca.textos.clinico.acoes)) assert(v.noTumor && v.refsTumor.length && v.refsTumor.every(r => TX.referencias[r]), `${id} ${k}`);
    assert.equal(t.troca.estagios.length, D.estagios.length);
    for (const c of Object.keys(t.troca.cenarios || {})) assert(D.modoClinico.cenarios[c]);
  }
  const fonte = fs.readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const passos of Object.values(TX.tutorial)) for (const p of passos) { // alvo do tutorial precisa existir na tela
    assert(p.titulo && p.texto);
    for (const nome of p.alvo.match(/[a-z][a-z0-9-]+/g)) assert(fonte.includes(nome), p.alvo);
  }
  usarTecido(null);
  for (const falas of Object.values(TX.dialogos)) for (const f of falas) assert(TX.personagens[f.quem] && f.fala);
});

console.log(`\nTodos os ${passados} testes passaram com sucesso!`);
