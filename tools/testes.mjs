// Suíte de testes automatizados da Fase 1 (Motor + Modo Clínico)
// Execução: node tools/testes.mjs

import assert from 'node:assert/strict';
import * as Sim from '../simulador.mjs';
import {
  D,
  rng,
  novaRun,
  liberados,
  iniciarLuta,
  turno,
  fim,
  aposVitoria,
  golpesLegais,
  batalha as batalhaMotor
} from '../src/motor.js';
import {
  clinico,
  iniciarClinico,
  aplicarAcaoClinica,
  acoesClinicasDisponiveis,
  diagnosticarTumor
} from '../src/clinico.js';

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
teste('Com a mesma semente e ações, HP turno a turno é idêntico ao simulador.mjs em todas as 8 lutas', () => {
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
  // Freio Cortado soma +5 de instabilidade -> 101 >= 100 -> catástrofe no fim do turno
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

// 5. Golpe selado não é aceito
teste('Golpe selado pela Terapia-Alvo é rejeitado por turno() nos 2 turnos seguintes', () => {
  const run = novaRun();
  run.est = 2;
  run.hp = D.estagios[2].hp;
  const est = iniciarLuta(run, 7, ['plasticidade', 'invasao', 'warburg', 'telomerase'], { seed: 11 });
  // Plasticidade tem prioridade 1 -> age antes do Inibidor Específico no turno 1 -> fica selada por 2 turnos!
  turno(est, { golpe: 'plasticidade' });
  assert.equal(est.p.sel.plasticidade, 2);

  // Turno 2: tentar usar plasticidade deve lançar erro de golpe selado sem avançar o turno
  assert.throws(
    () => turno(est, { golpe: 'plasticidade' }),
    err => err.code === 'selado'
  );
  assert.equal(est.t, 1);

  // Usa outro golpe válido no turno 2 -> selamento cai para 1
  turno(est, { golpe: 'telomerase' });
  assert.equal(est.p.sel.plasticidade, 1);

  // Turno 3: ainda selado!
  assert.throws(
    () => turno(est, { golpe: 'plasticidade' }),
    err => err.code === 'selado'
  );

  // Usa outro golpe no turno 3 -> selamento zera e volta a ser permitido no turno 4
  turno(est, { golpe: 'telomerase' });
  assert.equal(est.p.sel.plasticidade, 0);
  assert(golpesLegais(est).includes('plasticidade'));
});

// 6. Anti-PD-1 anula PD-L1 na luta
teste('Anti-PD-1 na Imunoterapia remove PD-L1 ativo e impede reativação naquela luta', () => {
  const run = novaRun();
  run.est = 2;
  run.hp = D.estagios[2].hp;
  const est = iniciarLuta(run, 6, ['pdl1', 'telomerase', 'invasao', 'warburg'], { seed: 3 });
  // Turno 1: PD-L1 tem prioridade 1 -> ativa p.pd = 3, depois Imunoterapia usa Anti-PD-1 -> p.pdOff = true, p.pd = 0
  const r1 = turno(est, { golpe: 'pdl1' });
  assert.equal(est.p.pdOff, true);
  assert.equal(est.p.pd, 0);
  assert(r1.eventos.some(e => e.tipo === 'efeito_inimigo' && e.efeito === 'anulaPdl1'));

  // Turno 2: tentar usar PD-L1 novamente gasta o turno mas não reativa proteção
  const r2 = turno(est, { golpe: 'pdl1' });
  assert.equal(est.p.pd, 0);
  assert(r2.eventos.some(e => e.tipo === 'efeito_jogador' && e.efeito === 'pdl1_anulado'));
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

console.log(`\nTodos os ${passados} testes passaram com sucesso!`);
