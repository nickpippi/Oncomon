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
- `?luta=b1` (ou `b2`, `b3`, `b4`, `b5`, `b6`, `virada`, `clinico`) — abre diretamente em uma etapa específica.

## Testes automatizados e balanceamento

```bash
# Suíte de aceite do motor e paridade turno a turno com o simulador
node tools/testes.mjs

# Simulação Monte Carlo de balanceamento (ex.: 4000 partidas)
node simulador.mjs 4000
```

## Importar artes do Flow

```bash
python tools/importar_folhas.py <pasta com as imagens nomeadas>
```

**Não rode `tools/sprites.mjs` nem o fluxo antigo de importação:** eles redesenham `arte/` em formatos antigos e apagam as folhas atuais. A história e as regras novas estão em [PREMISSA-v3.md](./PREMISSA-v3.md). O modo aula abre com `?aula=1`.

