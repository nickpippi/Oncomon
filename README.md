# ONCOMON: Trajeto do Câncer

Jogo educativo mobile-first em pixel art (combate por turnos + planejamento clínico) sobre os *Hallmarks of Cancer*, barreiras biológicas do corpo humano e evolução clonal frente às terapias.

- **Sem servidor, sem conta, sem rastreamento, sem dependências externas em execução.**
- **Funciona offline** após o primeiro carregamento via Service Worker (`sw.js`).
- **Pronto para GitHub Pages** (basta publicar a raiz do repositório).

## Como rodar localmente

Como o projeto utiliza módulos ES (`type="module"`) e `fetch('./dados.json')`, sirva a pasta com qualquer servidor HTTP estático simples:

```bash
npx serve .
# ou: python -m http.server 8080
```

Depois acesse `http://localhost:8080` no navegador (ou celular na mesma rede).

## Parâmetros úteis de URL (para testes e depuração)

- `?seed=123` — fixa a semente de números pseudoaleatórios para reproduzir partidas exatas.
- `?luta=b1` (ou `b2`, `b3`, `b4`, `t1`, `t2`, `t3`, `t4`, `virada`, `clinico`) — abre diretamente em uma etapa específica.

## Testes automatizados e balanceamento

```bash
# Suíte de aceite do motor e paridade turno a turno com o simulador
node tools/testes.mjs

# Simulação Monte Carlo de balanceamento (ex.: 4000 partidas)
node simulador.mjs 4000

# Regerar todas as 48 folhas de sequências de sprites em ./arte/
node tools/sprites.mjs
```

## Importar artes externas do Nano Banana 2 (opcional)

Consulte [PROMPTS-ARTE.md](./PROMPTS-ARTE.md) para os prompts prontos caso deseje gerar novas variações externas, coloque as imagens em `./arte_externa/` e rode:

```bash
python tools/importar_arte_externa.py
node tools/sprites.mjs
```
