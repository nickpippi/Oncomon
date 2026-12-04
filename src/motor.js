// Motor puro de combate do Oncomon (sem DOM).
// Fonte única dos números: ../dados.json | Regra de referência: ../simulador.mjs

async function carregarDadosJson() {
  const url = new URL('../dados.json', import.meta.url);
  if (url.protocol === 'file:') {
    const { readFileSync } = await import('node:fs');
    return JSON.parse(readFileSync(url, 'utf8'));
  }
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Falha ao carregar dados.json: ${resp.status}`);
  return resp.json();
}

export const D = await carregarDadosJson();
const R = D.regras;

// Cada tecido tem defesas e golpes próprios (dados.json > tecidos). Troca D.chefes e D.golpes no lugar,
// para todo leitor (motor, tela e cena) enxergar a mesma coisa. Cólon e sem tecido usam os números base.
const BASE = structuredClone({ chefes: D.chefes, golpes: D.golpes });
export function usarTecido(id) {
  const T = D.tecidos[id] || {};
  BASE.chefes.forEach((c, i) => {
    const troca = T.chefes?.[c.id];
    D.chefes[i] = { ...c, ...troca, arte: troca?.golpes ? `${id}_${c.id}` : c.id };
  });
  for (const g of Object.keys(BASE.golpes)) Object.assign(D.golpes[g], BASE.golpes[g], T.golpes?.[g]);
}

export const rng = s => () => { // mulberry32 idêntico ao simulador.mjs
  s |= 0;
  s = s + 0x6D2B79F5 | 0;
  let t = Math.imul(s ^ s >>> 15, 1 | s);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

export const has = (run, traco) => Array.isArray(run.tracos) && run.tracos.includes(traco);

export function novaRun(modo = 'historia', tecido = null) {
  usarTecido(tecido);
  return {
    modo,
    tecido,
    est: 0,
    inst: R.instInicial + (D.tecidos[tecido]?.inst || 0),
    tracos: [],
    tracosVistos: [],
    itens: {},
    hp: D.estagios[0].hp,
    pp: Object.fromEntries(Object.entries(D.golpes).map(([k, g]) => [k, g.pp])),
    historicoGolpes: {},
    lutasVencidas: []
  };
}

export function liberados(ci) {
  return Object.keys(D.golpes).filter(g => D.golpes[g].libera !== null && D.golpes[g].libera <= ci);
}

export const SUGESTAO_GOLPES = [
  ['sinal', 'freio'],
  ['sinal', 'freio', 'telomerase', 'apoptose'],
  ['freio', 'pdl1', 'telomerase', 'sinal'],
  ['freio', 'sinal', 'vasos', 'warburg'],
  ['invasao', 'warburg', 'plasticidade', 'telomerase'],
  ['warburg', 'freio', 'pdl1', 'telomerase']
];

export function golpesSugeridos(ci) {
  const lib = liberados(ci);
  const sug = (SUGESTAO_GOLPES[ci] || []).filter(g => lib.includes(g));
  return sug.length ? sug.slice(0, R.slots) : lib.slice(0, R.slots);
}

export function proximoGolpeInimigo(estado) {
  const { C, e } = estado;
  return C.ia[e.idx % C.ia.length];
}

// Vantagem ou resistência do adversário à família do golpe
export const fatorFamilia = (G, C) => !G.familia ? 1 : G.familia === C.fraco ? R.fraco : G.familia === C.resiste ? R.resiste : 1;

export function golpesLegais(estado) {
  const comEnergia = estado.eq.filter(g => estado.run.pp[g] > 0);
  const prontos = comEnergia.filter(g => !(estado.p.rec[g] > 0));
  return prontos.length ? prontos : comEnergia; // recarga nunca deixa o jogador sem golpe
}

export function motivoBloqueioGolpe(estado, golpe) {
  if (!estado.eq.includes(golpe)) return 'nao_equipado';
  if (!(estado.run.pp[golpe] > 0)) return 'sem_pp';
  if (!golpesLegais(estado).includes(golpe)) return 'recarga';
  return null;
}

export function validarAcao(estado, acao) {
  if (estado.encerrada) return { ok: false, motivo: 'luta_encerrada' };
  if (!acao || typeof acao !== 'object') return { ok: false, motivo: 'acao_invalida' };
  if (acao.item) {
    if (!D.itens[acao.item]) return { ok: false, motivo: 'item_inexistente' };
    if (!((estado.run.itens[acao.item] || 0) > 0)) return { ok: false, motivo: 'sem_item' };
    if (acao.item === 'glicose' && acao.alvo && !estado.eq.includes(acao.alvo)) {
      return { ok: false, motivo: 'alvo_invalido' };
    }
    return { ok: true };
  }
  if (acao.golpe) {
    const leg = golpesLegais(estado);
    if (acao.golpe === 'necrose') {
      return leg.length === 0 ? { ok: true } : { ok: false, motivo: 'necrose_indisponivel' };
    }
    const mot = motivoBloqueioGolpe(estado, acao.golpe);
    if (mot) return { ok: false, motivo: mot };
    return { ok: true };
  }
  return { ok: false, motivo: 'acao_vazia' };
}

export function iniciarLuta(run, ci, eq, opcoes = {}) {
  usarTecido(run.tecido);
  const C = D.chefes[ci];
  if (!C) throw new Error(`Chefe inválido: ${ci}`);
  const E = D.estagios[run.est];
  const T = D.tracos;
  let hpChefe = C.hp;
  const TC = D.tecidos[run.tecido] || null;
  const equipados = (eq && eq.length ? eq : golpesSugeridos(ci)).slice(0, R.slots);
  const rnd = opcoes.rnd || rng(opcoes.seed ?? 1);
  const derrotas = opcoes.derrotas || 0;

  const p = {
    hpM: E.hp,
    hp: run.hp,
    atk: E.atk * (has(run, 'inflamacao') ? T.inflamacao.atk : 1) * (has(run, 'inervacao') ? T.inervacao.atk : 1),
    def: E.def * (has(run, 'caf') ? T.caf.def : 1),
    vel: E.vel + (has(run, 'senescentes') ? T.senescentes.vel : 0)
      + (has(run, 'inervacao') ? T.inervacao.vel : 0) + (TC?.vel || 0),
    st: 0,
    debA: 0,
    debV: 0,
    imun: 0,
    sob: 0,
    sobUsado: false,
    telo: false,
    vasos: false,
    warb: false,
    pd: 0,
    tol: 0,
    preso: false,
    marca: 1,
    poro: false,
    ult: null,
    rec: {},
    cansa: {}
  };
  if (C.id === 'b6' && has(run, 'nicho')) hpChefe = Math.round(C.hp * T.nicho.controleB6);
  const e = { hp: hpChefe, hpM: C.hp, acid: 0, foco: false, idx: 0, cura: 0 };

  const eventos = [
    { tipo: 'inicio_luta', ci, chefeId: C.id, chefeNome: C.nome, estagioId: E.id, estagioNome: E.nome, derrotas }
  ];

  if (derrotas > 0) {
    eventos.push({
      tipo: 'subclone_ajuda',
      derrotas,
      fatorDano: Math.max(R.ajudaMin, 1 - R.ajudaPorDerrota * derrotas)
    });
  }

  if (has(run, 'inflamacao')) {
    const delta = T.inflamacao.instInicioLuta * (has(run, 'epigenetica') ? T.epigenetica.instFator : 1);
    run.inst += delta;
    eventos.push({ tipo: 'traco_inflamacao', deltaInst: delta, inst: run.inst });
  }

  const estado = {
    run,
    ci,
    C,
    E,
    eq: equipados,
    rnd,
    derrotas,
    p,
    e,
    t: 0,
    encerrada: false,
    resultado: null,
    anuncio: null,
    eventosIniciais: eventos,
    stats: {
      turnos: 0,
      golpesUsados: {},
      itensUsados: {},
      danoCausado: 0,
      danoRecebido: 0,
      criticos: 0,
      instInicial: run.inst
    }
  };
  estado.anuncio = proximoGolpeInimigo(estado);
  return estado;
}

export function turno(estado, acao) {
  const validacao = validarAcao(estado, acao);
  if (!validacao.ok) {
    const err = new Error(`Ação inválida: ${validacao.motivo}`);
    err.code = validacao.motivo;
    err.detalhe = validacao;
    throw err;
  }

  const { run, C, eq, rnd, derrotas, p, e } = estado;
  const T = D.tracos;
  const GP = D.golpes;
  const ev = [];

  estado.t++;
  estado.stats.turnos = estado.t;
  const t = estado.t;
  const gE = proximoGolpeInimigo(estado);
  ev.push({ tipo: 'turno_inicio', turno: t, anuncio: gE, anuncioNome: C.golpes[gE].nome });

  const varia = () => R.varMin + rnd() * (R.varMax - R.varMin);
  const addI = v => {
    if (!v) return 0;
    const delta = v * (has(run, 'epigenetica') ? T.epigenetica.instFator : 1);
    run.inst += delta;
    return delta;
  };
  const heal = f => {
    const antes = p.hp;
    p.hp = Math.min(p.hpM, p.hp + Math.round(p.hpM * f));
    return p.hp - antes;
  };
  const addPP = (g, n) => {
    const antes = run.pp[g];
    run.pp[g] = Math.min(GP[g].pp, run.pp[g] + n);
    return run.pp[g] - antes;
  };
  const sobrevive = () => {
    if (p.hp <= 0 && p.sob > 0 && !p.sobUsado) {
      p.hp = 1;
      p.sobUsado = true;
      ev.push({ tipo: 'sobreviveu_apoptose', hp: 1 });
    }
  };
  const recebe = (poder, cl, m, origem = 'inimigo') => {
    m *= Math.max(R.ajudaMin, 1 - R.ajudaPorDerrota * derrotas);
    if (p.pd > 0) {
      if (cl === 't') m *= GP.pdl1.fatorT;
      if (cl === 'nk') m *= GP.pdl1.fatorNK;
    }
    if (cl === 't' && has(run, 'mhc')) m *= T.mhc.danoT;
    if (cl === 't' && has(run, 'tam')) m *= T.tam.danoT;
    if (p.tol > 0) m *= GP.plasticidade.recebe;
    const dano = Math.max(1, Math.round(poder * C.atk / p.def * R.K * m * varia()));
    p.hp -= dano;
    estado.stats.danoRecebido += dano;
    ev.push({ tipo: 'dano', alvo: 'jogador', origem, classe: cl, valor: dano, hpRestante: Math.max(0, p.hp), hpMax: p.hpM });
    sobrevive();
  };
  const vivo = () => p.hp > 0 && e.hp > 0;

  let usouNecrose = false;

  const agirP = () => {
    if (acao.item) {
      run.itens[acao.item]--;
      estado.stats.itensUsados[acao.item] = (estado.stats.itensUsados[acao.item] || 0) + 1;
      const it = D.itens[acao.item];
      let alvoGlicose = null;
      if (it.efeito === 'pp') {
        alvoGlicose = acao.alvo || eq.slice().sort((x, y) => run.pp[x] / GP[x].pp - run.pp[y] / GP[y].pp)[0];
        addPP(alvoGlicose, it.valor);
      }
      if (it.efeito === 'inst') {
        run.inst = Math.max(R.instMin, run.inst - it.valor);
      }
      if (it.efeito === 'cura') {
        const curado = heal(it.valor);
        for (const g of eq) addPP(g, it.pp);
        ev.push({ tipo: 'cura', alvo: 'jogador', valor: curado, hpRestante: p.hp, hpMax: p.hpM, origem: acao.item });
      }
      p.ult = null;
      ev.push({
        tipo: 'item_usado',
        item: acao.item,
        nome: it.nome,
        alvo: alvoGlicose,
        hp: p.hp,
        inst: run.inst,
        pp: { ...run.pp }
      });
      return;
    }

    const G = GP[acao.golpe];
    if (acao.golpe === 'necrose') usouNecrose = true;
    if (G.pp !== null) run.pp[acao.golpe]--;
    if (G.recarga) p.rec[acao.golpe] = G.recarga + 1;
    const nivel = p.cansa[acao.golpe] || 0;
    const fRep = R.repete[nivel]; // o corpo se adapta a quem repete
    for (const g in p.cansa) if (g !== acao.golpe && p.cansa[g] > 0) p.cansa[g]--;
    if (G.poder || G.efeito === 'cura') p.cansa[acao.golpe] = Math.min(R.repete.length - 1, nivel + 1);
    const fFam = fatorFamilia(G, C);
    p.ult = acao.golpe;
    estado.stats.golpesUsados[acao.golpe] = (estado.stats.golpesUsados[acao.golpe] || 0) + 1;
    if (run.historicoGolpes) {
      run.historicoGolpes[acao.golpe] = (run.historicoGolpes[acao.golpe] || 0) + 1;
    }
    const deltaInst = addI(G.inst);

    ev.push({
      tipo: 'golpe_jogador',
      golpe: acao.golpe,
      nome: G.nome,
      ppRestante: G.pp !== null ? run.pp[acao.golpe] : null,
      deltaInst,
      inst: run.inst
    });

    if (rnd() * 100 >= G.prec) {
      ev.push({ tipo: 'erro', quem: 'jogador', golpe: acao.golpe, nome: G.nome });
      return;
    }

    if (G.poder) {
      const atk = p.atk * (1 + R.stackAtk * p.st) * (1 - p.debA);
      const df = C.def * (G.efeito === 'ignoraDef' ? 1 - G.valor : 1);
      const crit = rnd() < run.inst / 200;
      if (crit) estado.stats.criticos++;
      const m = (has(run, 'microbioma') ? T.microbioma.dano : 1) * fRep * fFam
        * (p.tol > 0 ? GP.plasticidade.causa : 1)
        * (crit ? R.critMult : 1);
      const dano = Math.max(1, Math.round(G.poder * atk / df * R.K * m * varia()));
      e.hp -= dano;
      estado.stats.danoCausado += dano;
      ev.push({
        tipo: 'dano',
        alvo: 'inimigo',
        golpe: acao.golpe,
        valor: dano,
        critico: crit,
        repeticao: nivel,
        familia: fFam,
        hpRestante: Math.max(0, e.hp),
        hpMax: C.hp
      });
    }

    switch (G.efeito) {
      case 'stackAtk':
        p.st = Math.min(R.stackMax, p.st + 1);
        ev.push({ tipo: 'efeito_jogador', efeito: 'stackAtk', stacks: p.st });
        break;
      case 'limpaDebuffs':
        p.debA = 0;
        p.debV = 0;
        p.preso = false;
        p.imun = G.turnos;
        ev.push({ tipo: 'efeito_jogador', efeito: 'limpaDebuffs', turnos: G.turnos });
        break;
      case 'sobrevive':
        p.sob = G.turnos;
        ev.push({ tipo: 'efeito_jogador', efeito: 'sobrevive', turnos: G.turnos, jaUsado: p.sobUsado });
        break;
      case 'cura': {
        const curado = heal(G.valor * fRep);
        p.telo = true;
        ev.push({ tipo: 'efeito_jogador', efeito: 'telomerase', valor: curado, hpRestante: p.hp });
        break;
      }
      case 'vasos': {
        const curado = heal(G.valor);
        p.vasos = true;
        for (const g of eq) if (g !== 'vasos') addPP(g, G.ppGanho);
        ev.push({ tipo: 'efeito_jogador', efeito: 'vasos', valor: curado, hpRestante: p.hp, ppGanho: G.ppGanho });
        break;
      }
      case 'pdl1':
        p.pd = G.turnos;
        ev.push({ tipo: 'efeito_jogador', efeito: 'pdl1', turnos: G.turnos });
        break;
      case 'acidose':
        e.acid = G.turnos;
        p.warb = true;
        ev.push({ tipo: 'efeito_jogador', efeito: 'acidose', turnos: G.turnos, danoTurno: GP.warburg.dano });
        break;
      case 'tolerante':
        p.tol = G.turnos;
        ev.push({ tipo: 'efeito_jogador', efeito: 'tolerante', turnos: G.turnos });
        break;
      case 'recuo': {
        const recuo = Math.round(p.hpM * G.valor);
        p.hp -= recuo;
        ev.push({ tipo: 'efeito_jogador', efeito: 'recuo', valor: recuo, hpRestante: Math.max(0, p.hp) });
        break;
      }
    }
  };

  const agirE = () => {
    const G = C.golpes[gE];
    e.idx++;
    ev.push({ tipo: 'golpe_inimigo', golpe: gE, nome: G.nome, classe: G.classe });

    if (G.foco) {
      e.foco = true;
      ev.push({ tipo: 'efeito_inimigo', efeito: 'foco' });
      return;
    }
    if (G.marca) {
      p.marca = G.marca;
      ev.push({ tipo: 'efeito_inimigo', efeito: 'marca', multiplicador: G.marca });
      return;
    }
    if (G.cura) {
      if (e.cura < G.curaUsos) {
        const antes = e.hp;
        e.hp = Math.min(C.hp, e.hp + Math.round(C.hp * G.cura));
        e.cura++;
        ev.push({ tipo: 'efeito_inimigo', efeito: 'cura', valor: e.hp - antes, hpRestante: e.hp, hpMax: C.hp });
      } else {
        ev.push({ tipo: 'efeito_inimigo', efeito: 'cura_esgotada' });
      }
      return;
    }
    if (rnd() * 100 >= (e.foco ? 100 : G.prec)) {
      ev.push({ tipo: 'erro', quem: 'inimigo', golpe: gE, nome: G.nome });
      return;
    }

    let m = p.marca;
    const usouMarca = p.marca > 1;
    p.marca = 1;
    let consumiuPoro = false;
    if (G.bonusPoro && p.poro) {
      m *= G.bonusPoro;
      p.poro = false;
      consumiuPoro = true;
    }
    if (G.bonusStack) m *= 1 + G.bonusStack * p.st;
    if (G.bonusInst && run.inst >= G.bonusInst.min) m *= G.bonusInst.mult;
    const ferroptose = Boolean(G.bonusTol && p.tol > 0);
    if (ferroptose) m *= G.bonusTol;

    if (usouMarca || consumiuPoro) {
      ev.push({ tipo: 'efeito_inimigo', efeito: 'potencializado', usouMarca, consumiuPoro });
    }

    if (ferroptose) ev.push({ tipo: 'efeito_inimigo', efeito: 'ferroptose' });

    recebe(G.poder, G.classe, m, gE);

    if (G.poro) {
      p.poro = true;
      ev.push({ tipo: 'efeito_inimigo', efeito: 'poro' });
    }
    if (p.imun <= 0) {
      if (G.debuffAtk) {
        p.debA = Math.min(0.45, p.debA + G.debuffAtk);
        ev.push({ tipo: 'efeito_inimigo', efeito: 'debuffAtk', total: p.debA });
      }
      if (G.debuffVel) {
        p.debV = Math.min(0.6, p.debV + G.debuffVel);
        ev.push({ tipo: 'efeito_inimigo', efeito: 'debuffVel', total: p.debV });
      }
      if (G.preso) {
        p.preso = true;
        ev.push({ tipo: 'efeito_inimigo', efeito: 'preso' });
      }
    } else if (G.debuffAtk || G.debuffVel || G.preso) {
      ev.push({ tipo: 'efeito_inimigo', efeito: 'bloqueado_imunidade' });
    }

    if (G.inst) {
      run.inst += G.inst; // dano externo: epigenética não reduz
      ev.push({ tipo: 'efeito_inimigo', efeito: 'inst_externa', valor: G.inst, inst: run.inst });
    }
  };

  const prio = acao.item ? 2 : (GP[acao.golpe].prio || 0);
  const vel = Math.max(R.velMin, p.vel * (1 - p.debV));
  const presoAgora = p.preso;
  p.preso = false;
  const primeiro = prio > 0 || (!presoAgora && (vel > C.vel || (vel === C.vel && rnd() < 0.5)));

  if (primeiro) {
    agirP();
    if (vivo()) agirE();
  } else {
    agirE();
    if (vivo()) agirP();
  }

  // Fim de turno na ordem exata do simulador.mjs
  if (vivo() && e.acid > 0) {
    e.hp -= GP.warburg.dano;
    e.acid--;
    ev.push({ tipo: 'fim_turno_acidose', valor: GP.warburg.dano, hpInimigo: Math.max(0, e.hp) });
  }
  if (vivo() && has(run, 'mhc') && t === T.mhc.nkTurno && (C.id === 'b3' || C.id === 'b6')) {
    ev.push({ tipo: 'fim_turno_nk_mhc', poder: T.mhc.nkPoder });
    recebe(T.mhc.nkPoder, 'nk', 1, 'nk_mhc');
  }
  if (vivo() && C.passiva && !p.vasos && !p.warb) {
    const d = Math.round(p.hpM * C.passiva.hipoxia);
    p.hp -= d;
    estado.stats.danoRecebido += d;
    ev.push({ tipo: 'fim_turno_hipoxia', valor: d, hpRestante: Math.max(0, p.hp) });
    sobrevive();
  }
  if (vivo() && t >= R.senescTurno && !p.telo) {
    const d = Math.round(p.hpM * R.senescDano);
    p.hp -= d;
    estado.stats.danoRecebido += d;
    ev.push({ tipo: 'fim_turno_senescencia', valor: d, hpRestante: Math.max(0, p.hp) });
    sobrevive();
  }
  if (vivo() && has(run, 'senescentes')) {
    const curado = heal(T.senescentes.curaTurno);
    if (curado > 0) {
      ev.push({ tipo: 'fim_turno_cura_senescentes', valor: curado, hpRestante: p.hp });
    }
  }
  if (vivo() && has(run, 'tam')) {
    const curado = heal(T.tam.curaTurno);
    if (curado > 0) ev.push({ tipo: 'fim_turno_cura_senescentes', valor: curado, hpRestante: p.hp });
  }
  for (const k of ['imun', 'sob', 'pd', 'tol']) {
    if (p[k] > 0) p[k]--;
  }
  for (const g in p.rec) {
    if (p.rec[g] > 0) p.rec[g]--;
  }

  if (vivo() && run.inst >= R.instFatal) {
    estado.encerrada = true;
    estado.resultado = { v: false, t, causa: 'catastrofe' };
    estado.anuncio = null;
    ev.push({ tipo: 'catastrofe', inst: run.inst });
    ev.push({ tipo: 'fim_luta', ...estado.resultado });
    return { eventos: ev, encerrada: true, resultado: estado.resultado };
  }

  if (!vivo() || t >= R.turnoMax) {
    run.hp = Math.max(0, p.hp);
    const v = e.hp <= 0 && p.hp > 0;
    const causa = v ? 'vitoria' : t >= R.turnoMax ? 'limite' : 'hp';
    const subcausa = !v && causa === 'hp' && usouNecrose ? 'necrose' : null;
    estado.encerrada = true;
    estado.resultado = subcausa ? { v, t, causa, subcausa } : { v, t, causa };
    estado.anuncio = null;
    ev.push({ tipo: 'fim_luta', ...estado.resultado });
    return { eventos: ev, encerrada: true, resultado: estado.resultado };
  }

  estado.anuncio = proximoGolpeInimigo(estado);
  ev.push({ tipo: 'proximo_anuncio', anuncio: estado.anuncio, anuncioNome: C.golpes[estado.anuncio].nome });
  return { eventos: ev, encerrada: false, resultado: null };
}

// Erros no DNA somados na hora em que um traço é escolhido
export const instDoTraco = (run, traco) => (D.tracos[traco]?.instAgora || 0)
  + (traco === 'microbioma' ? D.tecidos[run.tecido]?.microbiomaInst || 0 : 0);

export function aposVitoria(run, ci, traco = null) {
  const estAntes = run.est;
  const itensRecebidos = D.itensGanhos[ci + 1] || {};
  for (const k in itensRecebidos) {
    run.itens[k] = (run.itens[k] || 0) + itensRecebidos[k];
  }
  if (ci === 1) run.est = 1;
  if (ci === 3) run.est = 2;

  const M = D.estagios[run.est].hp;
  run.hp = M;
  for (const k in D.golpes) run.pp[k] = D.golpes[k].pp;
  run.inst = Math.max(R.instMin, run.inst - R.instAlivioBarreira);
  const tipoRecuperacao = 'centro_metabolico';

  if (traco) {
    run.tracos.push(traco);
    run.inst += instDoTraco(run, traco);
  }
  if (Array.isArray(run.lutasVencidas) && !run.lutasVencidas.includes(D.chefes[ci].id)) {
    run.lutasVencidas.push(D.chefes[ci].id);
  }

  return {
    evoluiu: run.est !== estAntes,
    estagioAnterior: D.estagios[estAntes],
    estagioNovo: D.estagios[run.est],
    itensRecebidos: { ...itensRecebidos },
    novosGolpes: Object.keys(D.golpes).filter(g => D.golpes[g].libera === ci + 1),
    tipoRecuperacao
  };
}

export function gerarRelatorioBiopsia(estado) {
  const entradas = Object.entries(estado.stats.golpesUsados);
  entradas.sort((a, b) => b[1] - a[1]);
  const maisUsadoId = entradas.length ? entradas[0][0] : null;
  return {
    chefeId: estado.C.id,
    chefeNome: estado.C.nome,
    turnos: estado.t,
    instabilidade: Math.round(estado.run.inst),
    golpeMaisUsadoId: maisUsadoId,
    golpeMaisUsadoNome: maisUsadoId ? D.golpes[maisUsadoId].nome : 'Nenhum',
    golpeMaisUsadoVezes: entradas.length ? entradas[0][1] : 0,
    estagioId: D.estagios[estado.run.est].id,
    estagioNome: D.estagios[estado.run.est].nome,
    vitoria: Boolean(estado.resultado?.v),
    causa: estado.resultado?.causa || null,
    subcausa: estado.resultado?.subcausa || null
  };
}

export function fim(estado, traco = null) {
  if (!estado.encerrada || !estado.resultado) {
    throw new Error('A luta ainda não terminou.');
  }
  const relatorio = gerarRelatorioBiopsia(estado);
  const eventos = [];
  let posVitoria = null;
  if (estado.resultado.v) {
    posVitoria = aposVitoria(estado.run, estado.ci, traco);
    if (posVitoria.evoluiu) {
      eventos.push({
        tipo: 'evolucao',
        de: posVitoria.estagioAnterior.id,
        para: posVitoria.estagioNovo.id,
        nome: posVitoria.estagioNovo.nome
      });
    }
    eventos.push({
      tipo: 'recuperacao',
      modo: posVitoria.tipoRecuperacao,
      hp: estado.run.hp,
      inst: estado.run.inst,
      itensRecebidos: posVitoria.itensRecebidos,
      novosGolpes: posVitoria.novosGolpes
    });
  } else {
    eventos.push({
      tipo: 'derrota',
      causa: estado.resultado.causa,
      subcausa: estado.resultado.subcausa || null
    });
  }
  return {
    resultado: estado.resultado,
    relatorio,
    posVitoria,
    eventos
  };
}

// Função compatível com batalha() do simulador.mjs, construída sobre iniciarLuta + turno
export function batalha(run, ci, eq, polFn, rnd, derrotas = 0) {
  const est = iniciarLuta(run, ci, eq, { rnd, derrotas });
  while (!est.encerrada) {
    const leg = golpesLegais(est);
    const gE = est.anuncio;
    let a = polFn({ run: est.run, p: est.p, e: est.e, C: est.C, eq: est.eq, leg, gE, t: est.t + 1, rnd: est.rnd });
    if (!a || (!a.item && !leg.includes(a.golpe))) a = { golpe: 'necrose' };
    turno(est, a);
  }
  return { v: est.resultado.v, t: est.resultado.t, causa: est.resultado.causa };
}
