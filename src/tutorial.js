// Tutorial da primeira partida: cada tela explica seus botões uma única vez, com destaque no próprio elemento.
// Guardado à parte do save, para não repetir ao começar outra partida ou apagar o progresso.

const CHAVE = 'oncomon.tutorial';
let vistos = new Set();
try { vistos = new Set(JSON.parse(localStorage.getItem(CHAVE)) || []); } catch {}

function guardar() {
  try { localStorage.setItem(CHAVE, JSON.stringify([...vistos])); } catch {}
}

export function repetirTutorial() {
  vistos = new Set();
  guardar();
}

const dlg = document.createElement('dialog');
dlg.className = 'tut';
dlg.setAttribute('aria-labelledby', 'tut-titulo');
document.body.append(dlg);
let telas = [];

function pular() {
  for (const t of telas) vistos.add(t);
  guardar();
  dlg.close();
}
dlg.addEventListener('cancel', ev => { ev.preventDefault(); pular(); });
// Teclas do tutorial não chegam ao jogo por trás (setas do mapa, Enter da luta)
dlg.addEventListener('keydown', ev => ev.stopPropagation());

export function mostrarTutorial(tela, TX) {
  const passos = (TX[tela] || []).filter(p => document.querySelector(p.alvo)?.getClientRects().length);
  if (vistos.has(tela) || dlg.open || document.querySelector('dialog[open]') || !passos.length) return;
  telas = Object.keys(TX);
  let i = 0;
  const desenhar = () => {
    const p = passos[i];
    const ultimo = i === passos.length - 1;
    const alvo = document.querySelector(p.alvo);
    alvo?.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = alvo ? alvo.getBoundingClientRect() : { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    dlg.innerHTML = `
      <div class="tut-foco" style="left:${r.left - 5}px;top:${r.top - 5}px;width:${r.width + 10}px;height:${r.height + 10}px"></div>
      <div class="tut-cartao" aria-live="polite">
        <strong id="tut-titulo"></strong>
        <p class="texto-corrido"></p>
        <div class="tut-botoes">
          <button type="button" class="tut-pular">Pular tutorial</button>
          <span>${i + 1}/${passos.length}</span>
          <button type="button" class="btn-primario tut-proximo">${ultimo ? 'Entendi' : 'Próximo'}</button>
        </div>
      </div>`;
    dlg.querySelector('#tut-titulo').textContent = p.titulo;
    dlg.querySelector('p').textContent = p.texto;
    const cartao = dlg.querySelector('.tut-cartao');
    const h = cartao.offsetHeight;
    const w = cartao.offsetWidth;
    const max = window.innerHeight - h - 10;
    // Embaixo do alvo se couber; senão em cima; senão encostado no rodapé
    const y = r.bottom + 14 <= max ? r.bottom + 14 : r.top - h - 14 >= 10 ? r.top - h - 14 : max;
    cartao.style.top = `${Math.max(10, y)}px`;
    cartao.style.left = `${Math.max(10, Math.min(document.documentElement.clientWidth - w - 10, r.left + r.width / 2 - w / 2))}px`;
    dlg.querySelector('.tut-pular').onclick = pular;
    dlg.querySelector('.tut-proximo').onclick = () => {
      if (!ultimo) { i += 1; desenhar(); return; }
      vistos.add(tela);
      guardar();
      dlg.close();
    };
    dlg.querySelector('.tut-proximo').focus();
  };
  dlg.showModal();
  desenhar();
  window.addEventListener('resize', desenhar);
  dlg.addEventListener('close', () => window.removeEventListener('resize', desenhar), { once: true });
}
