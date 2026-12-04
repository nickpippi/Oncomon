// Narração da luta: transforma os eventos de motor.turno() em páginas de texto (a setinha ▼ passa a página).
// Função pura, sem DOM: os testes percorrem lutas inteiras por aqui.

const pct = v => Math.round(v * 100);
const rodadas = n => `${n} rodadas, contando esta`;

// Preparo do adversário: diz o que vem na próxima rodada
function proximaRodada(luta, n, reforco) {
  const g = luta.anuncio;
  if (!g) return reforco;
  return `Na próxima rodada vem ${n.inimigo(g)}. ${reforco}`;
}

// n = { jogador(g), inimigo(g), item(id), traduz nomes exibidos }
export function textoEvento(ev, luta, n) {
  const eu = luta.E.nome;
  const ele = luta.C.nome;
  switch (ev.tipo) {
    case 'golpe_jogador': return `${eu} usou ${n.jogador(ev.golpe)}!`;
    case 'golpe_inimigo': return `${ele} usou ${n.inimigo(ev.golpe)}!`;
    case 'item_usado': return `${eu} usou ${n.item(ev.item)}! ${n.efeitoItem(ev.item, ev.alvo)}`.trim();
    case 'erro': return ev.quem === 'jogador' ? 'Mas o golpe errou!' : 'Mas o golpe errou você!';
    case 'dano': {
      if (ev.alvo === 'jogador') return `Você recebeu ${ev.valor} de dano.`;
      const extra = [
        ev.critico ? 'Acerto crítico!' : '',
        ev.familia > 1 ? 'É forte aqui!' : ev.familia < 1 ? 'É fraco aqui.' : '',
        ev.repeticao > 0 ? 'Repetido, perdeu força.' : ''
      ].filter(Boolean).join(' ');
      return `${ele} perdeu ${ev.valor} de controle. ${extra}`.trim();
    }
    case 'sobreviveu_apoptose': return `${n.jogador('apoptose')} segurou sua célula com 1 de vida!`;
    case 'efeito_jogador':
      switch (ev.efeito) {
        case 'stackAtk': return `Sua força subiu (nível ${ev.stacks}).`;
        case 'limpaDebuffs': return `Travas removidas. Novas travas não pegam por ${rodadas(ev.turnos)}.`;
        case 'sobrevive': return ev.jaUsado
          ? `Mas o golpe ${n.jogador('apoptose')} já foi gasto nesta luta.`
          : `Por ${rodadas(ev.turnos)}, um golpe fatal deixa 1 de vida.`;
        case 'telomerase': return `Você recuperou ${ev.valor} de vida e não se desgasta mais nesta luta.`;
        case 'vasos': return `Você recuperou ${ev.valor} de vida. Seus outros golpes ganharam ${ev.ppGanho} de energia.`;
        case 'pdl1': return `As células de defesa perdem força por ${rodadas(ev.turnos)}.`;
        case 'acidose': return `O ácido vai corroer ${ev.danoTurno} de controle por ${rodadas(ev.turnos)}.`;
        case 'tolerante': return `Você entrou em latência por ${rodadas(ev.turnos)}. Você recebe e causa menos dano.`;
        case 'recuo': return `A membrana rompeu: você perdeu ${ev.valor} de vida.`;
      }
      return null;
    case 'efeito_inimigo':
      switch (ev.efeito) {
        case 'foco': return proximaRodada(luta, n, 'A mira está travada: os próximos golpes não erram.');
        case 'marca': return proximaRodada(luta, n, `O próximo golpe que acertar vem ${pct(ev.multiplicador - 1)}% mais forte!`);
        case 'cura': return `${ele} recuperou ${ev.valor} de controle.`;
        case 'cura_esgotada': return 'Mas o reforço já acabou. Nada aconteceu.';
        case 'potencializado': return ev.consumiuPoro ? 'O golpe entrou pelo poro aberto!' : 'O golpe preparado veio mais forte!';
        case 'ferroptose': return 'Sua célula estava latente: dano em dobro!';
        case 'poro': return 'Um poro abriu na sua membrana.';
        case 'debuffAtk': return `Sua força está ${pct(ev.total)}% menor.`;
        case 'debuffVel': return `Sua velocidade está ${pct(ev.total)}% menor.`;
        case 'preso': return 'Presa! Na próxima rodada, sua célula age por último.';
        case 'bloqueado_imunidade': return `${n.jogador('freio')} bloqueou a trava!`;
        case 'inst_externa': return `Seus erros no DNA subiram ${ev.valor}%.`;
      }
      return null;
    case 'fim_turno_acidose': return `O ácido tirou ${ev.valor} de controle de ${ele}.`;
    case 'fim_turno_nk_mhc': return 'Você não mostra o crachá MHC-I, e uma Célula NK de patrulha atacou!';
    case 'fim_turno_hipoxia': return `Falta oxigênio: você perdeu ${ev.valor} de vida.`;
    case 'fim_turno_senescencia': return `Desgaste dos telômeros: você perdeu ${ev.valor} de vida.`;
    case 'fim_turno_cura_senescentes': return `As células ao redor ajudaram: você recuperou ${ev.valor} de vida.`;
    case 'catastrofe': return 'Os erros no DNA chegaram a 100%: a célula colapsou ao se dividir!';
    case 'fim_luta':
      if (ev.v) return `${ele} perdeu todo o controle. O clone escapou!`;
      if (ev.causa === 'limite') return 'O tempo acabou, e o corpo conteve o clone.';
      if (ev.causa === 'catastrofe') return `${eu} foi contida pelo próprio dano no DNA.`;
      return ev.subcausa === 'necrose'
        ? `${eu} se rompeu por falta de energia (necrose).`
        : `${eu} entrou em apoptose e foi contida pelo corpo.`;
  }
  return null; // turno_inicio, cura (já dita no item) e proximo_anuncio não falam
}

// Junta o resultado de um golpe em uma página só: "usou X!" ▼ "Você recebeu 20 de dano. Sua força..." ▼
// Devolve [{ texto, eventos }], na ordem, sem perder evento.
export function paginar(eventos, luta, n) {
  const paginas = [];
  let resultado = null;
  for (const ev of eventos) {
    const texto = textoEvento(ev, luta, n);
    const junta = ['dano', 'sobreviveu_apoptose', 'efeito_jogador', 'efeito_inimigo', 'erro'].includes(ev.tipo);
    const cabe = !texto || (resultado?.texto || '').length + texto.length < 190; // o que não cabe na caixa vira outra página
    if (junta && resultado && cabe) {
      resultado.eventos.push(ev);
      if (texto) resultado.texto = `${resultado.texto || ''} ${texto}`.trim();
      continue;
    }
    const pagina = { texto, eventos: [ev] };
    paginas.push(pagina);
    resultado = junta || ev.tipo.startsWith('fim_turno_') ? pagina : null;
  }
  return paginas;
}
