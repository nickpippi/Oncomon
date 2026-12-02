// Motor de referência do Oncomon + teste de balanceamento. Uso: node simulador.mjs [n]
import fs from 'node:fs';
import assert from 'node:assert';
import { pathToFileURL } from 'node:url';
export const D = JSON.parse(fs.readFileSync(new URL('./dados.json', import.meta.url)));
const R = D.regras;
if (process.env.K) R.K = +process.env.K; // varredura da escala de dano

export const rng = s => () => { // mulberry32
  s |= 0; s = s + 0x6D2B79F5 | 0;
  let t = Math.imul(s ^ s >>> 15, 1 | s);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
export function novaRun() {
  return { est: 0, inst: R.instInicial, tracos: [], itens: {}, hp: D.estagios[0].hp,
    pp: Object.fromEntries(Object.entries(D.golpes).map(([k, g]) => [k, g.pp])) };
}
const has = (r, t) => r.tracos.includes(t);

export function batalha(run, ci, eq, pol, rnd, derrotas = 0) {
  const C = D.chefes[ci], E = D.estagios[run.est], T = D.tracos, GP = D.golpes;
  const p = { hpM: E.hp, hp: run.hp, atk: E.atk * (has(run, 'inflamacao') ? T.inflamacao.atk : 1),
    def: E.def * (has(run, 'caf') ? T.caf.def : 1), vel: E.vel + (has(run, 'senescentes') ? T.senescentes.vel : 0),
    st: 0, debA: 0, debV: 0, imun: 0, sob: 0, sobUsado: false, telo: false, vasos: false, warb: false,
    pd: 0, pdOff: false, tol: 0, preso: false, marca: 1, poro: false, sel: {}, ult: null };
  const e = { hp: C.hp, acid: 0, foco: false, idx: 0, cura: 0 };
  const varia = () => R.varMin + rnd() * (R.varMax - R.varMin);
  const addI = v => { run.inst += v * (has(run, 'epigenetica') ? T.epigenetica.instFator : 1); };
  if (has(run, 'inflamacao')) addI(T.inflamacao.instInicioLuta);
  const heal = f => { p.hp = Math.min(p.hpM, p.hp + Math.round(p.hpM * f)); };
  const addPP = (g, n) => { run.pp[g] = Math.min(GP[g].pp, run.pp[g] + n); };
  const sobrevive = () => { if (p.hp <= 0 && p.sob > 0 && !p.sobUsado) { p.hp = 1; p.sobUsado = true; } };
  const recebe = (poder, cl, m) => {
    m *= Math.max(R.ajudaMin, 1 - R.ajudaPorDerrota * derrotas);
    if (p.pd > 0 && !p.pdOff) { if (cl === 't') m *= GP.pdl1.fatorT; if (cl === 'nk') m *= GP.pdl1.fatorNK; }
    if (cl === 't' && has(run, 'mhc')) m *= T.mhc.danoT;
    if (cl === 'quimio' && p.vasos) m *= 1.25;
    if (p.tol > 0) m *= GP.plasticidade.recebe;
    p.hp -= Math.max(1, Math.round(poder * C.atk / p.def * R.K * m * varia()));
    sobrevive();
  };
  // anunciado na tela antes da escolha do jogador
  const proxE = () => C.iaBaixoHp && e.hp <= C.hp * C.iaBaixoHp.limite && C.ia[e.idx % C.ia.length] !== 'inibidor'
    ? C.iaBaixoHp.golpe : C.ia[e.idx % C.ia.length];
  const vivo = () => p.hp > 0 && e.hp > 0;
  let t = 0;
  while (vivo() && t < R.turnoMax) {
    t++;
    const leg = eq.filter(g => run.pp[g] > 0 && !(p.sel[g] > 0));
    const gE = proxE();
    let a = pol({ run, p, e, C, eq, leg, gE, t, rnd });
    if (!a.item && !leg.includes(a.golpe)) a = { golpe: 'necrose' };
    const agirP = () => {
      if (a.item) {
        assert(run.itens[a.item] > 0); run.itens[a.item]--;
        const it = D.itens[a.item];
        if (it.efeito === 'pp') addPP(a.alvo || eq.slice().sort((x, y) => run.pp[x] / GP[x].pp - run.pp[y] / GP[y].pp)[0], it.valor);
        if (it.efeito === 'inst') run.inst = Math.max(R.instMin, run.inst - it.valor);
        if (it.efeito === 'cura') { heal(it.valor); for (const g of eq) addPP(g, it.pp); }
        p.ult = null; return;
      }
      const G = GP[a.golpe];
      if (G.pp !== null) run.pp[a.golpe]--;
      p.ult = a.golpe; addI(G.inst);
      if (rnd() * 100 >= G.prec) return;
      if (G.poder) {
        const atk = p.atk * (1 + R.stackAtk * p.st) * (1 - p.debA);
        const df = C.def * (G.efeito === 'ignoraDef' ? 1 - G.valor : 1);
        const m = (has(run, 'microbioma') ? T.microbioma.dano : 1) * (p.tol > 0 ? GP.plasticidade.causa : 1)
          * (rnd() < run.inst / 200 ? R.critMult : 1);
        e.hp -= Math.max(1, Math.round(G.poder * atk / df * R.K * m * varia()));
      }
      switch (G.efeito) {
        case 'stackAtk': p.st = Math.min(R.stackMax, p.st + 1); break;
        case 'limpaDebuffs': p.debA = p.debV = 0; p.preso = false; p.imun = G.turnos; break;
        case 'sobrevive': p.sob = G.turnos; break;
        case 'cura': heal(G.valor); p.telo = true; break;
        case 'vasos': heal(G.valor); p.vasos = true; for (const g of eq) if (g !== 'vasos') addPP(g, G.ppGanho); break;
        case 'pdl1': if (!p.pdOff) p.pd = G.turnos; break;
        case 'acidose': e.acid = G.turnos; p.warb = true; break;
        case 'tolerante': p.tol = G.turnos; break;
        case 'recuo': p.hp -= Math.round(p.hpM * G.valor); break;
      }
    };
    const agirE = () => {
      const G = C.golpes[gE]; e.idx++;
      if (G.foco) { e.foco = true; return; }
      if (G.marca) { p.marca = G.marca; return; }
      if (G.cura) { if (e.cura < G.curaUsos) { e.hp = Math.min(C.hp, e.hp + Math.round(C.hp * G.cura)); e.cura++; } return; }
      if (rnd() * 100 >= (e.foco ? 100 : G.prec)) return;
      let m = p.marca; p.marca = 1;
      if (G.bonusPoro && p.poro) { m *= G.bonusPoro; p.poro = false; }
      if (G.bonusStack) m *= 1 + G.bonusStack * p.st;
      if (G.bonusInst && run.inst >= G.bonusInst.min) m *= G.bonusInst.mult;
      recebe(G.poder, G.classe, m);
      if (G.poro) p.poro = true;
      if (p.imun <= 0) {
        if (G.debuffAtk) p.debA = Math.min(.45, p.debA + G.debuffAtk);
        if (G.debuffVel) p.debV = Math.min(.6, p.debV + G.debuffVel);
        if (G.preso) p.preso = true;
      }
      if (G.inst) run.inst += G.inst; // dano externo: epigenética não reduz
      if (G.anulaPdl1) { p.pdOff = true; p.pd = 0; }
      if (G.sela && p.ult && p.ult !== 'necrose') p.sel[p.ult] = G.sela + 1;
    };
    const prio = a.item ? 2 : (GP[a.golpe].prio || 0);
    const vel = Math.max(R.velMin, p.vel * (1 - p.debV));
    const presoAgora = p.preso; p.preso = false;
    const primeiro = prio > 0 || (!presoAgora && (vel > C.vel || (vel === C.vel && rnd() < .5)));
    if (primeiro) { agirP(); if (vivo()) agirE(); } else { agirE(); if (vivo()) agirP(); }
    // fim de turno, nesta ordem
    if (vivo() && e.acid > 0) { e.hp -= GP.warburg.dano; e.acid--; }
    if (vivo() && has(run, 'mhc') && t === T.mhc.nkTurno && (C.id === 'b3' || C.id === 't3')) recebe(T.mhc.nkPoder, 'nk', 1);
    if (vivo() && C.passiva && !p.vasos && !p.warb) { p.hp -= Math.round(p.hpM * C.passiva.hipoxia); sobrevive(); }
    if (vivo() && t >= R.senescTurno && !p.telo) { p.hp -= Math.round(p.hpM * R.senescDano); sobrevive(); }
    if (vivo() && has(run, 'senescentes')) heal(T.senescentes.curaTurno);
    for (const k of ['imun', 'sob', 'pd', 'tol']) if (p[k] > 0) p[k]--;
    for (const g in p.sel) if (p.sel[g] > 0) p.sel[g]--;
    if (vivo() && run.inst >= R.instFatal) return { v: false, t, causa: 'catastrofe' };
  }
  run.hp = Math.max(0, p.hp);
  const v = e.hp <= 0 && p.hp > 0;
  return { v, t, causa: v ? 'vitoria' : t >= R.turnoMax ? 'limite' : 'hp' };
}

export function aposVitoria(run, ci, traco) {
  const it = D.itensGanhos[ci + 1] || {};
  for (const k in it) run.itens[k] = (run.itens[k] || 0) + it[k];
  if (ci === 1) run.est = 1;
  if (ci === 3) run.est = 2;
  const M = D.estagios[run.est].hp;
  if (ci <= 3) {
    run.hp = M; for (const k in D.golpes) run.pp[k] = D.golpes[k].pp;
    run.inst = Math.max(R.instMin, run.inst - R.instAlivioBarreira);
  } else {
    run.hp = Math.min(M, run.hp + Math.round(M * R.hpEntreTerapias));
    run.inst = Math.max(R.instMin, run.inst - R.instAlivioTerapia);
  }
  if (traco) { run.tracos.push(traco); if (traco === 'microbioma') run.inst += D.tracos.microbioma.instAgora; }
}

// ---------- políticas de jogo (são robôs, não pessoas)
const pick = (a, r) => a[Math.floor(r() * a.length)];
const forca = g => D.golpes[g].poder * (g === 'invasao' ? 1 / .7 : 1) * D.golpes[g].prec / 100;
export const pol = {
  aleatorio: s => ({ golpe: pick(s.leg, s.rnd) }),
  forte: s => ({ golpe: s.leg.slice().sort((a, b) => forca(b) - forca(a))[0] }),
  atento: s => {
    const { run, p, C, leg, gE, t } = s, G = C.golpes[gE], f = p.hp / p.hpM, L = g => leg.includes(g), It = k => run.itens[k] > 0;
    if (run.inst >= 65 && It('reparo')) return { item: 'reparo' };
    let m = p.marca * (G.bonusPoro && p.poro ? G.bonusPoro : 1);
    if (p.pd > 0 && !p.pdOff) m *= G.classe === 't' ? .5 : G.classe === 'nk' ? .75 : 1;
    if (p.tol > 0) m *= .35;
    const inc = (G.poder || 0) * C.atk / p.def * R.K * m;
    if (C.passiva && !p.vasos && !p.warb) { if (L('warburg')) return { golpe: 'warburg' }; if (L('vasos')) return { golpe: 'vasos' }; }
    if (L('pdl1') && !p.pdOff && p.pd <= 0 && G.poder && (G.classe === 't' || G.classe === 'nk')) return { golpe: 'pdl1' };
    if (inc >= p.hp) {
      if (L('plasticidade') && p.tol <= 0) return { golpe: 'plasticidade' };
      if (L('apoptose') && !p.sobUsado && p.sob <= 0) return { golpe: 'apoptose' };
    }
    if (p.marca > 1 && G.poder && L('plasticidade') && p.tol <= 0) return { golpe: 'plasticidade' };
    if (f < .5 && It('atp')) return { item: 'atp' };
    if (f < .5 && L('vasos') && C.id !== 't1') return { golpe: 'vasos' };
    if (f < .5 && L('telomerase')) return { golpe: 'telomerase' };
    if (t >= 5 && !p.telo && L('telomerase') && f < .75) return { golpe: 'telomerase' };
    if (L('sinal') && p.st < 2 && C.id !== 't1') return { golpe: 'sinal' };
    const at = leg.filter(g => D.golpes[g].poder && !(D.golpes[g].inst > 0 && run.inst > 80)).sort((a, b) => forca(b) - forca(a));
    if (at.length) return { golpe: at[0] };
    if (It('glicose')) return { item: 'glicose' };
    return { golpe: leg[0] };
  }
};
pol.distraido = s => s.rnd() < .35 ? pol.aleatorio(s) : pol.atento(s);
const EQ_ATENTO = [['sinal', 'freio'], ['sinal', 'freio', 'telomerase', 'apoptose'], ['freio', 'pdl1', 'telomerase', 'sinal'],
  ['freio', 'sinal', 'vasos', 'warburg'], ['invasao', 'warburg', 'plasticidade', 'telomerase'], ['invasao', 'warburg', 'plasticidade', 'vasos'],
  ['invasao', 'warburg', 'plasticidade', 'telomerase'], ['invasao', 'warburg', 'plasticidade', 'vasos']];
export const liberados = ci => Object.keys(D.golpes).filter(g => D.golpes[g].libera !== null && D.golpes[g].libera <= ci);

// Perdeu: repete a luta a partir do estado anterior (como no jogo), até 30x. A taxa é da 1ª tentativa.
export function partida(nome, seed, tr = {}) {
  const r = rng(seed), run = novaRun(), out = [];
  for (let ci = 0; ci < D.chefes.length; ci++) {
    const lib = liberados(ci);
    const eq = nome === 'atento' || nome === 'distraido' ? EQ_ATENTO[ci] : nome === 'forte' ? lib.slice().sort((a, b) => forca(b) - forca(a)).slice(0, 4)
      : lib.map(g => [r(), g]).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, 4);
    const ops = Object.keys(D.tracos).filter(k => D.tracos[k].aposBarreira === ci + 1);
    const snap = JSON.stringify(run);
    let b = batalha(run, ci, eq, pol[nome], r), tent = 1, turnos = b.t;
    const prim = b;
    while (!b.v && tent < 30) { Object.assign(run, JSON.parse(snap)); run.inst = Math.max(R.instMin, run.inst - R.instAlivioDerrota * tent); b = batalha(run, ci, eq, pol[nome], r, tent); tent++; turnos += b.t; }
    out.push({ ci, ...prim, tent, turnos, instFim: run.inst });
    if (!b.v) Object.assign(run, JSON.parse(snap));
    aposVitoria(run, ci, ops.length ? (tr[ci] || pick(ops, r)) : null);
  }
  return out;
}

// ---------- modo clínico (determinístico)
export function clinico(cen, alvoImune, seq) {
  const M = D.modoClinico, c = M.cenarios[cen]; let { S, T, R: Re } = c, tox = 0, cir = 0;
  for (const a of seq) {
    const A = M.acoes[a];
    if ((a === 'cirurgia' && cir) || tox + A.tox > M.toxMax) return null;
    if (a === 'cirurgia') { cir = 1; const k = 1 - c.cirurgia; S *= k; T *= k; Re *= k; }
    else if (a === 'pausa') { const x = T * M.TparaSnaPausa; T -= x; S += x; }
    else { const k = a === 'imuno' && !alvoImune ? A.semAlvo : null, x = S * M.SparaT; S = (S - x) * (k || A.S); T = (T + x) * (k || A.T); Re *= k || A.R; }
    S *= M.crescS; T *= M.crescT; Re *= M.crescR; tox = Math.max(0, tox + A.tox);
  }
  return { carga: S + T + Re, tox };
}

function main() {
  // autoteste
  assert.equal(JSON.stringify(partida('atento', 7)), JSON.stringify(partida('atento', 7)), 'determinismo');
  const u = novaRun(); aposVitoria(u, 1); assert.equal(u.est, 1); assert.equal(u.hp, 180); assert.equal(u.inst, 10);
  assert.equal(clinico('insitu', true, ['cirurgia', 'cirurgia']), null);
  assert(clinico('insitu', false, ['cirurgia', ...Array(5).fill('pausa')]).carga < D.modoClinico.remissao);
  for (const c of D.chefes) for (const g of c.ia) assert(c.golpes[g], g);
  const N = +process.argv[2] || 4000, res = {};
  for (const nome of ['aleatorio', 'forte', 'distraido', 'atento']) {
    const ac = D.chefes.map(() => ({ v: 0, n: 0, t: [], cat: 0, tent: 0, i: 0 })), tot = [];
    for (let i = 0; i < N; i++) {
      const P = partida(nome, i + 1); tot.push(P.reduce((s, o) => s + o.turnos, 0));
      for (const o of P) { const a = ac[o.ci]; a.n++; a.v += o.v; a.t.push(o.t); a.cat += o.causa === 'catastrofe'; a.tent += o.tent; a.i += o.instFim; }
    }
    tot.sort((a, b) => a - b);
    res[nome] = ac; console.log(nome, 'turnos totais (com repetições): mediana', tot[N >> 1], 'p90', tot[Math.floor(N * .9)]);
    ac.forEach((a, i) => { a.t.sort((x, y) => x - y);
      console.log('  ', D.chefes[i].nome.padEnd(24), `1a tentativa ${(100 * a.v / a.n).toFixed(1)}%  turnos med ${a.t[a.t.length >> 1]} p90 ${a.t[Math.floor(a.t.length * .9)]}  catastrofe ${(100 * a.cat / a.n).toFixed(1)}%  tentativas ${(a.tent / a.n).toFixed(2)}  inst ${(a.i / a.n).toFixed(0)}`); });
  }
  console.log('Traços (atento), vitória média 1a tentativa nas lutas 4-8');
  for (const [ci, k] of [[0, 'inflamacao'], [0, 'epigenetica'], [1, 'mhc'], [1, 'microbioma'], [2, 'senescentes'], [2, 'caf']]) {
    let v = 0, n = 0; for (let i = 0; i < N / 2; i++) for (const o of partida('atento', i + 1, { [ci]: k })) if (o.ci >= 3) { v += o.v; n++; }
    console.log('  ', k.padEnd(12), (100 * v / n).toFixed(1) + '%');
  }
  console.log('Modo expresso (b1, b3, t1), sem eventos, 1a tentativa');
  for (const nome of ['forte', 'distraido', 'atento']) for (const [ci, est] of [[0, 0], [2, 1], [4, 2]]) {
    let v = 0; const r = rng(99);
    for (let i = 0; i < N; i++) { const u = novaRun(); u.est = est; u.hp = D.estagios[est].hp; u.itens = { atp: 1, reparo: 1, glicose: 1 };
      const eq = nome === 'forte' ? liberados(ci).sort((a, b) => forca(b) - forca(a)).slice(0, 4) : EQ_ATENTO[ci];
      v += batalha(u, ci, eq, pol[nome], r).v; }
    console.log('  ', nome, D.chefes[ci].nome, (100 * v / N).toFixed(1) + '%');
  }
  console.log('Modo clínico, enumeração completa');
  const A = Object.keys(D.modoClinico.acoes), n = D.modoClinico.ciclos;
  for (const cen in D.modoClinico.cenarios) for (const im of [true, false]) {
    let rem = 0, ctl = 0, tot = 0, best = 1e9, bs; const c = D.modoClinico.cenarios[cen], c0 = c.S + c.T + c.R;
    for (let i = 0; i < A.length ** n; i++) {
      let x = i; const s = []; for (let j = 0; j < n; j++) { s.push(A[x % A.length]); x = Math.floor(x / A.length); }
      const r = clinico(cen, im, s); if (!r) continue; tot++;
      if (r.carga < D.modoClinico.remissao) rem++; else if (r.carga <= c0 * D.modoClinico.controleFracao) ctl++;
      if (r.carga < best) { best = r.carga; bs = s; }
    }
    const mono = a => { const s = []; let tx = 0; for (let j = 0; j < n; j++) { const k = tx + D.modoClinico.acoes[a].tox > 100 ? 'pausa' : a; s.push(k); tx = Math.max(0, tx + D.modoClinico.acoes[k].tox); } return clinico(cen, im, s).carga.toFixed(1); };
    console.log('  ', cen, 'imune=' + im, `remissão ${(100 * rem / tot).toFixed(1)}%  controle ${(100 * ctl / tot).toFixed(1)}%  melhor ${best.toFixed(1)} ${bs.join('>')}  só quimio ${mono('quimio')}  só alvo ${mono('alvo')}`);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
