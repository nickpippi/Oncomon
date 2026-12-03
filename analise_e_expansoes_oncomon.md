# Análise Completa e Mapa de Expansões — *Oncomon: Trajeto do Câncer*

Este documento reúne uma auditoria técnica, mecânica, pedagógica e científica de todo o projeto atual, seguida de propostas concretas do que pode ser adicionado — incluindo como aproveitar o **Nano Banana no Google Flow** integrado ao pipeline já existente do repositório.

---

## 1. Diagnóstico do Jogo Atual

### 1.1 O que já é excelente na base atual
* **Arquitetura limpa e determinística:** A separação entre motor puro ([src/motor.js](file:///e:/UFRGS/Doutorado/Jogo/src/motor.js) e [src/clinico.js](file:///e:/UFRGS/Doutorado/Jogo/src/clinico.js)), dados declarativos ([dados.json](file:///e:/UFRGS/Doutorado/Jogo/dados.json) e [textos.json](file:///e:/UFRGS/Doutorado/Jogo/textos.json)), estado/persistência ([src/estado.js](file:///e:/UFRGS/Doutorado/Jogo/src/estado.js)), renderização em canvas ([src/cena.js](file:///e:/UFRGS/Doutorado/Jogo/src/cena.js)) e sintetizador Web Audio ([src/som.js](file:///e:/UFRGS/Doutorado/Jogo/src/som.js)) permite testar 4.000 partidas em segundos no [simulador.mjs](file:///e:/UFRGS/Doutorado/Jogo/simulador.mjs) mantendo paridade exata no navegador.
* **Arco narrativo e ético ("A Virada"):** Jogar primeiro como o clone enfrentando barreiras e depois trocar de lado para planejar o cuidado clínico evita transformar a doença em "vitória contra um paciente" e ensina evolução darwiniana na prática.
* **Infraestrutura pronta para eventos:** Zero dependências externas, fontes locais OFL, cache offline via Service Worker ([sw.js](file:///e:/UFRGS/Doutorado/Jogo/sw.js)) e semente reproduzível por URL (`?seed=123`).

### 1.2 Gargalos, pontas soltas e oportunidades encontradas no código

> [!IMPORTANT]
> **Desconexão matemática em "A Virada" ([src/clinico.js](file:///e:/UFRGS/Doutorado/Jogo/src/clinico.js#L6-L68)):**
> Na tela *A Virada*, `diagnosticarTumor(run)` analisa se o jogador usou `Sinal`, `PD-L1`, `Vasos`, `Estado Tolerante` e `Instabilidade alta`, exibindo pistas específicas. Porém, ao iniciar `iniciarClinico(cen, diag.alvoImune)`, **apenas o booleano `alvoImune` entra no cálculo matemático!** As populações iniciais `S`, `T` e `R` vêm fixas de [dados.json](file:///e:/UFRGS/Doutorado/Jogo/dados.json#L60) (`82, 12, 6` no metastático), independentemente de quantas vezes o jogador usou `Estado Tolerante` ou acumulou mutações.

1. **Pista sem botão correspondente no Modo Clínico (Antiangiogênicos):**
   * Quando o jogador usa *Chamar Vasos*, a Virada diz: *"Ponto fraco: Os vasos novos também podem ser alvo (antiangiogênicos)"* ([src/clinico.js](file:///e:/UFRGS/Doutorado/Jogo/src/clinico.js#L38)). Contudo, na tela seguinte do Modo Clínico **não existe nenhuma ação antiangiogênica**.
2. **Brecha de balanceamento na Quimioterapia (`t1`):**
   * Conforme [resultado-balanceamento.txt](file:///e:/UFRGS/Doutorado/Jogo/resultado-balanceamento.txt#L15), o robô `forte` (que só aperta o golpe de maior dano, `Romper Tecido`, sem pensar) vence a Quimioterapia em **98,7% na 1ª tentativa** em apenas 5 turnos — porque nunca usa `Ordem Própria` nem `Chamar Vasos`, evitando toda a mecânica educativa dessa luta.
3. **Telegrafia visual de combos inimigos (agora sem o banner *"! Vem aí"*):**
   * Sem o spoiler textual de *"! Vem aí"*, o combate fica muito mais envolvente estilo RPG clássico. Porém, dois bosses têm combos de dois passos muito fortes: **Célula NK** (*Abrir Poro → Enzima Letal 1,5×*) e **Linfócito T** (*Marcar Alvo → Ataque Direto 1,6×*). Ter uma **animação/pose visual clara no sprite do boss** quando ele está carregando um golpe amplificado recompensa a observação visual do jogador.
4. **Retratos `48×48` e tela de corte de escala previstos no GDD ainda ausentes:**
   * O GDD (Parte F1) previa retratos `48×48` nos cartões científicos e uma animação de afastamento de câmera no Interlúdio (*célula → nódulo → órgão → pessoa na janela*), que hoje usa apenas um quadro estático (`bg_interludio.png`).
5. **Nota aberta do GDD sobre Hanahan (2026) — verificada na literatura:**
   * Na linha 540 de [GDD-oncomon-v2.md](file:///e:/UFRGS/Doutorado/Jogo/GDD-oncomon-v2.md#L540), havia uma pendência para conferir a revisão de 25 anos de Douglas Hanahan (*Cell* 189:2254–2277, 2026, `doi:10.1016/j.cell.2025.12.049`). A revisão organiza o câncer em **4 dimensões interconectadas**:
     1. **9 Hallmarks funcionais adquiridos** (exatamente os 9 golpes atuais do jogo);
     2. **5 Características Habilitadoras** (instabilidade genômica, inflamação promotora, reprogramação epigenética não mutacional, microbiomas polimórficos e células senescentes — validando os 14 itens da coleção atual!);
     3. **7 Classes de Células Facilitadoras do Microambiente (TME)** (*"cúmplices recrutados"*);
     4. **Interações Sistêmicas com o Organismo** (envelhecimento, metabolismo sistêmico, eixo neuro-imune-tumoral) + a hipótese central de **Co-Targeting guiado por mecanismo** (combinações simultâneas).

---

## 2. O Que Pode Ser Adicionado ao Jogo (Ideias Priorizadas)

```mermaid
flowchart TD
  A["Escolha Inicial: Tecido de Origem (Intestino, Pulmão, Pele)"] --> B["Ato 1: Barreiras do Corpo + Mapa Explorável"]
  B --> C["Travessia Vascular: Anoikis e Corrente Sanguínea"]
  C --> D["Ato 2: Linha de Cuidado + Mecanismos de Resistência"]
  D --> E["A Virada: Árvore Filogenética Clonal Real do Jogador"]
  E --> F["Modo Clínico 2.0: Populações Dinâmicas + Co-Targeting + Biópsia Líquida"]
  F --> G["Resumo + QR de Turma / Coleta Anônima p/ Pesquisa"]
```

### 2.1 Melhorias Diretas de Gameplay e Conexão Sistêmica (Alto Impacto, Escopo Enxuto)

1. **Conectar de verdade o histórico do jogador ao Modo Clínico ("Seu Tumor, Seu Caso"):**
   * Se o jogador abusou de **Modo Dormência** (`plasticidade`), o tumor clínico começa com mais células **Dormentes (`T`)** (ex.: `T` sobe de 12 para 22), exigindo pausas adaptativas (Gatenby 2009).
   * Se terminou com **DNA ≥ 60%**, começa com mais células **Resistentes (`R`)**, mas libera/potencializa terapias que exploram falha de reparo.
   * Se usou **Ordem Própria** muitas vezes, `crescS` é um pouco maior, mas a **Quimioterapia** também elimina uma fração maior de `S` (`0,35 → 0,25`).
   * Se usou **Chamar Vasos**, habilita um bônus de entrega medicamentosa ou uma ação de **Normalização Vascular (Anti-VEGF)** (Jain 2005).
2. **Terapia Combinada ("Co-Targeting" de Hanahan 2026) no Modo Clínico:**
   * Permitir (por ex., 1 ou 2 vezes nos 6 ciclos, ao custo de mais Toxicidade) **combinar 2 modalidades no mesmo ciclo** — como `Imuno + Alvo` ou `Quimio + Anti-VEGF` — ensinando na prática por que a oncologia moderna combina mecanismos distintos para impedir o escape das células `R` e `T`.
3. **Escolha da Linhagem / Tecido Inicial (Rejogabilidade + Prevenção):**
   * Antes do Mapa, o jogador escolhe de onde parte a primeira célula alterada (3 opções rápidas):
     * **Epitélio Intestinal (Cólon):** começa equilibrado; eventos destacam dieta, criptas intestinais e microbioma (*E. coli* pks+).
     * **Epitélio Brônquico (Pulmão):** começa com `DNA` inicial mais alto (mutagênese ambiental/tabagismo) → mais chance de crítico cedo, porém muito mais vulnerável à Radioterapia e Imunoterapia!
     * **Melanócito (Pele):** alta velocidade/invasividade inicial (dano UV no DNA), com forte resposta a Terapia-Alvo (via MAPK/BRAF) e Imunoterapia no Modo Clínico.
   * Isso multiplica a rejogabilidade por 3 e conecta diretamente com a mensagem final de **prevenção primária e rastreamento**!
4. **Ajuste tático da Quimioterapia (`t1`):**
   * Fazer `Dano Citotóxico` causar `+20%` de dano se o jogador repetir golpe ofensivo de alta energia no turno anterior, incentivando o jogador a descobrir que células em **Modo Dormência (`plasticidade`)** sobrevivem à quimioterapia — preparando mentalmente o conceito de células `T` do Modo Clínico!

---

### 2.2 Novos Conteúdos Biológicos (Chefes, Eventos, Golpes e Terapias)

| Categoria | Adição Proposta | Mecânica no Jogo | Conceito Científico Real |
|---|---|---|---|
| **Nova Barreira (B2.5 ou Evento Jogável)** | **Macrófago M1 → TAM (M2)** | Tenta fagocitar o clone (*Sinal "Coma-me"*). Se o clone usar *CD47 ("Não me coma")* ou inflamação, pode recrutá-lo como aliado M2 (cura passiva + imunossupressão). | Plasticidade mieloide e sinalização antissinal de fagocitose CD47–SIRPα. |
| **Evento de Travessia no Rio do Mapa** | **Corrente Sanguínea (*Anoikis*)** | Mini-desafio ao cruzar a ponte/vaso do mapa após a B4: sobreviver a 3 turnos de cisalhamento sanguíneo e falta de ancoragem usando agregação com plaquetas ou EMT. | Cascata metastática (Lambert 2017): quase 100% das CTCs morrem no sangue por *anoikis* ou ataque de NK. |
| **Novo Aliado / Dimensão 3 (Hanahan 2026)** | **Inervação Tumoral (Neurônio Periférico)** | Evento de microambiente: sinais adrenérgicos/neurais aumentam Velocidade e proliferação do clone, mas criam sensibilidade a bloqueio de sinal. | *Cancer Neuroscience* (uma das 7 classes celulares do TME destacadas em Hanahan 2026). |
| **Nova Terapia Clínica / Chefe Opcional** | **Inibidor de PARP (Letalidade Sintética)** | Baixíssima toxicidade (`+10 Tox`), efeito fraco se `DNA < 40%`, mas devastador nas populações `S` e `R` se o tumor acumulou `DNA ≥ 55%`! | Letalidade sintética em tumores com deficiência de recombinação homóloga (BRCA/HRD). |
| **Nova Terapia Clínica** | **Biópsia Líquida (ctDNA)** | Custa `0 Tox` (ou ação livre 1× por plano): revela exatamente a taxa de crescimento oculta de `R` e prevê qual terapia terá melhor resposta no próximo ciclo. | Monitoramento não invasivo de evolução clonal por DNA tumoral circulante. |
| **Mecanismo de Resistência Inimiga/Clone** | **Bomba de Efluxo (MDR1 / ABCB1)** | Passiva/traço que reduz dano da Quimioterapia em 30%, mas consome **+1 de Energia (PP)** extra por turno (bombear fármaco gasta ATP!). | Resistência a múltiplas drogas mediada por transportadores ABC dependentes de ATP. |
| **Nova Morte Celular** | **Ferroptose** | Células em **Modo Dormência (`T`)** — que resistem à quimio e à apoptose — sofrem dano dobrado contra estresse oxidativo lipídico (*Faíscas Químicas* / indutores de ferroptose)! | Vulnerabilidade metabólica real das células mesenquimais/persistentes a fármacos (*persister cells*). |

---

### 2.3 Visualização Científica e Recursos para Palestras / Doutorado (UFRGS)

> [!TIP]
> Como o jogo já foi pensado para palestras com QR Code e divulgação científica universitária, pequenos recursos visuais e didáticos transformam a experiência em material de apresentação e até de coleta de dados de pesquisa!

1. **Árvore Filogenética Clonal ("Fishplot" / Árvore Darwiniana na Tela Final):**
   * Desenhar dinamicamente no `<canvas>` um gráfico colorido da evolução do clone do jogador do Turno 1 até o Modo Clínico: mostrando onde surgiram novos subclones (derrotas), quais mutações/hallmarks dominaram em cada barreira e como os tratamentos podaram os ramos `S` deixando `T` ou `R`. É um resumo visual inesquecível que os alunos adoram fotografar/compartilhar!
2. **Exploração Interativa no Mapa do Corpo:**
   * Permitir mover a célula livremente pelo mapa `15×22` (toque no destino ou D-pad opcional) para encontrar **Lâminas de Microscópio colecionáveis** escondidas nos cantos do epitélio, da cripta, do linfonodo e do vaso sanguíneo (ex.: comparando uma ilustração pixel-art com a explicação de como um patologista vê displasia vs. *carcinoma in situ* na biópsia real!).
3. **Cartão "Resumo da Partida" Exportável em PNG + Modo Turma:**
   * Botão na tela final que gera uma imagem `.png` estilo cartão retrô contendo: *Linhagem, Hallmarks descobertos (X/14), Erros finais no DNA, Árvore Clonal simplificada e Resultado Clínico*, junto com o `seed` da partida para desafiar colegas no mesmo tumor!
4. **Modo Avaliação Pré/Pós Integrado (`?aula=1` ou `?pesquisa=1`):**
   * Implementar opcionalmente as 3 perguntas rápidas antes e depois da partida (já descritas na **Fase 6 do GDD**) gerando um código compacto ou QR/JSON exportável no final, sem servidor nem dados pessoais, pronto para uso em oficinas de Ensino Médio e artigos de ensino de ciências.

---

## 3. Como Expandir a Arte Usando o Nano Banana no Google Flow

O projeto já conta com um importador dedicado em [tools/importar_arte_externa.py](file:///e:/UFRGS/Doutorado/Jogo/tools/importar_arte_externa.py) (que remove fundo `#00FF00` ou `#FF00FF`, redimensiona por vizinho mais próximo, quantiza para a paleta mestra de 25 cores, aplica contorno `#1B1430` automático e compacta em [tools/base_grids.mjs](file:///e:/UFRGS/Doutorado/Jogo/tools/base_grids.mjs)) seguido de `node tools/sprites.mjs`.

### 3.1 O que vale muito a pena gerar no Nano Banana / Google Flow agora

1. **Retratos Científicos `48×48` ou `64×64` para os Cartões "Na Vida Real" e "14 Hallmarks":**
   * Hoje os modais e cartões pós-luta são majoritariamente texto + ícone `24×24`. Gerar **vinhetas histológicas/celulares estilizadas em pixel art (`96×64` ou `48×48`)** — ex.: lâmina de epitélio normal vs. displásico vs. *in situ* rompendo a membrana basal, sinapse imune PD-1/PD-L1, fuso mitótico multipolar da catástrofe, normalização vascular — deixará os cartões educativos muito mais visuais e autoexplicativos para alunos do Ensino Médio!
2. **Folhas Dedicadas de Animação de Morte e Evolução (`sp_morte_<id>.png`):**
   * Embora já tenhamos criado animações procedurais em canvas para todos os chefes e apoptose, com o **Google Flow + Nano Banana** é possível gerar tiras horizontais dedicadas de 6 quadros `64×64` (ex.: `sp_apoptose_clone.png` mostrando condensação nuclear, *blebbing*, corpos apoptóticos e um macrófago recolhendo as vesículas!).
3. **Sequência Cinematográfica do Interlúdio e de "A Virada" (3 a 4 quadros `240×112`):**
   * Gerar no Google Flow os 4 quadros de zoom-out previstos no GDD para o Diagnóstico:
     1. Aglomerado celular microscópico;
     2. Pequeno nódulo em corte de tecido;
     3. Silhueta de exame de imagem / rastreamento precoce;
     4. Consultório iluminado com equipe multiprofissional planejando o cuidado.
4. **Sprites de Novos Personagens / Bosses (`64×64` em fundo `#00FF00` ou `#FF00FF`):**
   * **Macrófago M1 / TAM M2** (célula ameboide grande com pseudópodes envolventes âmbar → roxo-rosado ao ser recrutada);
   * **Célula CAR-T** (cavaleiro azul similar ao Linfócito T, mas com visor/receptor quimérico dourado brilhante);
   * **Inibidor de PARP** (sentinela cristalina reparadora que trava a forquilha de replicação do DNA);
   * **Variações visuais dos 3 Tecidos Iniciais** (clone colônico com microvilosidades, pulmonar ciliado, melanócito estrelado com grânulos de melanina).

> [!NOTE]
> **Pequena melhoria recomendada em [tools/importar_arte_externa.py](file:///e:/UFRGS/Doutorado/Jogo/tools/importar_arte_externa.py):**
> Hoje `import_sprite()` importa **1 quadro base `64×64`** por arquivo e deixa `tools/sprites.mjs` gerar os 8 quadros por deformação matemática. Se você gerar no Nano Banana / Google Flow uma **tira completa de 8 quadros (`512×64`)** ou um vídeo curto exportado em quadros pelo Google Flow, podemos adicionar ~25 linhas em `importar_arte_externa.py` para importar os 8 quadros diretamente para `./arte/sp_<id>.png` mantendo a paleta oficial e o contorno `#1B1430`!

---

## 4. Sugestão de Roteiro de Implementação (Em Ondas)

| Onda | Foco | Entregas Principais |
|---|---|---|
| **Onda 1 — Coesão & Virada Viva** | Ligar as pontas soltas do jogo atual | Conectar escolhas da run às populações `S/T/R` do Modo Clínico; adicionar ação **Antiangiogênico** e **Co-Targeting (Combinação)** no Clínico; ajustar IA da Quimioterapia; adicionar **Árvore Filogenética Clonal** na tela final. |
| **Onda 2 — Riqueza Visual (Nano Banana / Flow)** | Ilustração didática e animações | Atualizar importador para tiras multi-quadro do Google Flow; gerar vinhetas ilustradas para os Cartões de Biologia Real (displasia vs. *in situ* vs. invasão) e os 4 quadros de escala do Interlúdio. |
| **Onda 3 — Expansão Biológica** | Novos sistemas celulares e clínicos | Escolha de **Tecido de Origem** (Cólon, Pulmão, Pele); travessia do vaso sanguíneo (*Anoikis*); novo encontro **Macrófago M1/M2**; **Inibidor de PARP** (letalidade sintética) e **Biópsia Líquida**. |
| **Onda 4 — Modo Palestra & Pesquisa** | Extensão universitária e tese | Exploração livre no mapa com lâminas de microscópio; cartão PNG compartilhável da partida; modo opcional `?pesquisa=1` com pré/pós-teste anônimo embutido. |
