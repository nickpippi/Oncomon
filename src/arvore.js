// Árvore clonal da partida (estilo fishplot) e cartão-resumo em PNG. Só desenho em canvas.

const COR_ESTAGIO = ['#F7A6C8', '#E0559A', '#A32C6E'];
const COR_CAUSA = { catastrofe: '#F6D84A', necrose: '#8C7A7A' };

// linhagem: [{ ci, v, causa, inst, est, golpe }] | historico: [{ S, T, R }] do plano clínico
export function desenharArvore(c, x, y, w, h, linhagem = [], historico = null) {
  c.save();
  c.fillStyle = '#18112C';
  c.fillRect(x, y, w, h);
  const meio = y + h / 2;
  const wLutas = historico ? Math.round(w * 0.6) : w;
  const passo = (wLutas - 12) / Math.max(1, linhagem.length);
  const nVit = Math.max(1, linhagem.filter(l => l.v).length);
  const altura = v => 4 + (h * 0.42 - 4) * (v / nVit);

  let vit = 0;
  linhagem.forEach((l, i) => {
    const x0 = x + 6 + i * passo;
    const x1 = x0 + passo;
    const a0 = altura(vit);
    if (l.v) vit += 1;
    const a1 = altura(vit);
    c.fillStyle = COR_ESTAGIO[l.est] || COR_ESTAGIO[0];
    c.beginPath();
    c.moveTo(x0, meio - a0);
    c.bezierCurveTo(x0 + passo / 2, meio - a0, x0 + passo / 2, meio - a1, x1, meio - a1);
    c.lineTo(x1, meio + a1);
    c.bezierCurveTo(x0 + passo / 2, meio + a1, x0 + passo / 2, meio + a0, x0, meio + a0);
    c.fill();
    if (!l.v) { // subclone contido: nasce dentro do clone e se fecha
      const r = Math.min(a0 * 0.6, h * 0.16) + 2;
      const yc = meio + (i % 2 ? 1 : -1) * Math.max(0, a0 - r) * 0.5;
      c.fillStyle = COR_CAUSA[l.causa] || '#8EC5F2';
      c.strokeStyle = '#1B1430';
      c.beginPath();
      c.ellipse(x0 + passo / 2, yc, Math.max(3, passo * 0.42), r, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
  });

  if (historico?.length > 1) {
    const xh = x + wLutas;
    const dx = (w - wLutas - 6) / (historico.length - 1);
    const maxC = Math.max(...historico.map(p => p.S + p.T + p.R));
    const alt = v => (v / maxC) * (h * 0.84);
    let base = historico.map(p => meio + alt(p.S + p.T + p.R) / 2);
    for (const [k, cor] of [['R', '#F6D84A'], ['T', '#8EC5F2'], ['S', '#E0559A']]) {
      const topo = historico.map((p, i) => base[i] - alt(p[k]));
      c.fillStyle = cor;
      c.beginPath();
      base.forEach((b, i) => c[i ? 'lineTo' : 'moveTo'](xh + i * dx, b));
      for (let i = topo.length - 1; i >= 0; i--) c.lineTo(xh + i * dx, topo[i]);
      c.fill();
      base = topo;
    }
    c.strokeStyle = '#7FE0CC';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(xh, y + 4);
    c.lineTo(xh, y + h - 4);
    c.stroke();
  }
  c.restore();
}

export async function gerarCartaoPng(d) {
  await document.fonts?.ready;
  const cv = document.createElement('canvas');
  cv.width = 720;
  cv.height = 900;
  const c = cv.getContext('2d');
  c.fillStyle = '#1B1430';
  c.fillRect(0, 0, 720, 900);
  c.strokeStyle = '#E0559A';
  c.lineWidth = 8;
  c.strokeRect(12, 12, 696, 876);
  const txt = (s, x, y, tam, cor = '#FFF7E6', fonte = 'ChakraLocal') => {
    c.fillStyle = cor;
    c.font = `600 ${tam}px ${fonte}, monospace`;
    c.fillText(s, x, y, 630);
  };
  txt('ONCOMON', 46, 100, 64, '#F7A6C8', 'PixelifyLocal');
  txt('Trajeto do Câncer: resumo da partida', 46, 142, 24, '#FBE0CF');
  const linhas = [
    ['Tecido de origem', d.tecido],
    ['Estágio final', d.estagio],
    ['Hallmarks descobertos', `${d.hallmarks}/14`],
    ['Lâminas encontradas', String(d.laminas)],
    ['Erros no DNA', `${d.dna}%`]
  ];
  linhas.forEach(([a, b], i) => {
    txt(a, 46, 205 + i * 40, 24, '#8EC5F2');
    c.textAlign = 'right';
    txt(b, 674, 205 + i * 40, 24);
    c.textAlign = 'left';
  });
  desenharArvore(c, 46, 420, 628, 240, d.linhagem, d.historico);
  txt('No cuidado', 46, 708, 24, '#7FE0CC');
  (d.resultados.length ? d.resultados : ['Plano ainda não concluído']).slice(0, 3).forEach((r, i) => txt(r, 46, 744 + i * 32, 22));
  txt(`Semente da partida: ${d.seed}`, 46, 862, 22, '#F6D84A');
  const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `oncomon-${d.seed}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return blob;
}
