# Prévia única das fontes — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o "Importar dublagem" abre com a wiki e o DubLanet lidos juntos, numa prévia agrupada por ator que mostra só o que muda.

**Architecture:** cada fonte continua montada pelo motor (`montarLinhas`); a prévia (`usePreviaDaImportacao`) guarda
várias fontes e os grupos saem de uma regra pura (`utils/previaUnica.js`); a gravação faz `entradasDaImportacao` por
fonte e um `definirLote` só.

**Tech Stack:** Vue 3 (script setup), Pinia, node:test.

**Spec:** `docs/superpowers/specs/2026-12-22-previa-unica-design.md`

## Global Constraints
- Nenhuma leitura a mais no Firestore; a procura ao abrir é só do admin.
- Prioridade das fontes: `wiki > dublanet > anilist > ficha`.
- Aberto com `pagina` ou `dublanet`: só aquela fonte.
- Crédito da obra: a wiki quando alguma linha dela entra; o AniList não troca o crédito que a obra já tem.
- Classes utilitárias e escala de texto do projeto (CLAUDE.md); espaçamentos múltiplos de 8 px.

## Review Focus
- Mesmo ator nas duas fontes com as mesmas pessoas → uma linha marcada (não grava duas vezes a mesma voz).
- Divergência com uma das linhas já `igual` → nenhuma marcada.
- Linha sem ator nas duas fontes (mesma pendência) → uma pendência só.
- A ficha do DubLanet com versões: as vozes do DubLanet ficam na versão dele, as da wiki na dela.
- O admin escolhe uma fonte enquanto a procura automática ainda roda → a procura não sobrescreve a escolha.

---

### Task 1: regra dos grupos (`utils/previaUnica.js`)

**Files:** Create `src/utils/previaUnica.js`; Test `tests/previa-unica.test.mjs`

**Interfaces — Produces:**
- `PRIORIDADE_DAS_FONTES = ['wiki', 'dublanet', 'anilist', 'ficha']`
- `acaoDaLinha(l) → 'entra'|'outra-voz'|'completa'|'igual'|'sem-ator'`
- `chaveDoGrupo(l) → 'a:<ator.id>' | 'p:<idDaPendencia(l.linha)>'`
- `agruparLinhas(linhas) → [{ chave, linhas (por prioridade), principal, fontes: [fonteId], concorda: bool, diverge: bool, acao }]`
- `marcarPadrao(linhas) → linhas (cópias, com marcada decidido pelos grupos)`
- `pendenciasUnicas(linhas) → linhas sem-ator, uma por chave (a de maior prioridade)`

- [ ] Teste: concordando (wiki e dublanet, mesmas pessoas por `mesmoDublador`) → 1 grupo, `concorda`, `fontes` = ['wiki','dublanet'], só a da wiki marcada.
- [ ] Teste: divergindo sem nenhuma `igual` → wiki marcada, dublanet desmarcada, `diverge`; com a dublanet `igual` → nenhuma marcada.
- [ ] Teste: uma fonte só → `marcada` como veio. `acaoDaLinha` para novo, soma com novos+existentes, soma sem novos, igual, sem-ator.
- [ ] Teste: `pendenciasUnicas` com a mesma linha sem ator nas duas → 1.
- [ ] Implementar; `node --import ./tests/registrar.mjs --test tests/previa-unica.test.mjs` passa; commit.

### Task 2: a prévia com várias fontes (`usePreviaDaImportacao`)

**Files:** Modify `src/composables/usePreviaDaImportacao.js`, `src/services/importarDublagem.js`, `src/utils/motorDeImportacao.js`

**Interfaces — Consumes:** Task 1. **Produces:**
- `previa.fontes` (ref): `[{ id, fonte, origem, texto, resultado }]`
- `previa.montar(texto, fonte, origem, opcoes)` → substitui tudo (como hoje); `previa.somar(...)` → soma uma fonte (a do mesmo `id` é trocada)
- `previa.carregarResultados([{ id, fonte, origem, texto, resultado }])` → monta a prévia de resultados prontos (a procura ao abrir)
- `previa.grupos` (computed, de `agruparLinhas`), `previa.secoes` (computed: `{ muda, semAtor, iguais }` de grupos)
- `previa.opcoesDoMotor()` → `{ escolhas, soPersonagem }` (lê as escolhas lembradas, 1 leitura, guardada por abertura)
- `encontrarPaginaAutomatica(midia, existentesDe, personagemDe, opcoes = {})` devolve também `texto` (o wikitexto); `opcoes` vai para `montarLinhas`
- `escolherTopicoDaObra(midia, lidas, existentesDe, personagemDe, opcoes = {})` / `encontrarTopicoAutomatico(..., opcoes)`: `opcoes` vai para `montarLinhas`; o lido devolve `texto` (a ficha)
- Linhas: `id` = `${fonteId}:${idOriginal}`, `fonteId`; `marcada` por `marcarPadrao` ao (re)montar.
- `fonteId` de cada leitura: wiki → 'wiki', DubLanet → 'dublanet', AniList → 'anilist', colado sem link → 'ficha'.
- Vozes adicionais: as de todas as fontes, sem repetir a pessoa. Estúdio padrão: o da wiki (um só), senão o do DubLanet. `porIdentificar` e estúdios somados. `textoDaPrevia` = os textos juntos.

- [ ] Teste (motor): `escolherTopicoDaObra` com `opcoes.soPersonagem=false` → a linha "Tokomon (Tokomon)" fica `sem-ator`; o lido traz `texto`.
- [ ] Implementar; `npm test` passa; commit.

### Task 3: a gravação por fonte (`useGravarImportacao`)

**Files:** Modify `src/composables/useGravarImportacao.js`; Create `src/utils/gravarPorFonte.js`; Test `tests/previa-unica.test.mjs`

**Interfaces — Produces:** `entradasPorFonte(selecionadas, fontes, padrao, fichaAtual, opcoesVozes, entradasDaImportacao) → { entradas, ficha, vozesAdicionais }`
(por `PRIORIDADE_DAS_FONTES`; a ficha de cada fonte soma à de antes; as vozes só na primeira chamada).
`fonteDaObra(selecionadas, fontes) → fonte` (a da wiki se alguma linha dela entra, senão a da 1ª fonte com linha).

- [ ] Teste: wiki (ficha v1 "Delart") + dublanet (ficha v1 "Herbert Richers") → a ficha final tem as duas versões; as entradas da dublanet apontam para a versão Herbert.
- [ ] Teste: `fonteDaObra` com linhas só do DubLanet → a fonte do DubLanet.
- [ ] Gravar usa `entradasPorFonte`, `fonteDaObra`, `pendenciasUnicas`; `registrarEdicaoVista` com a revid da wiki; commit.

### Task 4: a tela (modal, fontes, seções)

**Files:** Modify `src/components/ModalImportarDublagem.vue`, `src/composables/useFontesDaImportacao.js`, `src/components/importar/LinhaImportacao.vue`, `src/components/importar/TopoDaPrevia.vue`; Create `src/components/importar/BarraDeFontes.vue`; Modify `telas/falsos/motor.js`, `scripts/conferirTelas.mjs`

- [ ] `useFontesDaImportacao`: `somando` (ref): o que for lido com ele ligado chama `aoSomar` em vez de `aoLer`; `procurarJuntas(opcoes)` (admin, sem `pagina`/`dublanet`): `encontrarPaginaAutomatica` e `encontrarTopicoAutomatico` em paralelo (o DubLanet com `foraDoElenco: false`), descartada se o admin escolheu algo antes (contador de rodada); `procurandoJuntas` (ref) para o aviso "Procurando a página da wiki e o tópico do DubLanet…".
- [ ] `BarraDeFontes.vue`: um chip por fonte lida (nome, link, ✕ para tirar quando há mais de uma) e "+ Fonte" (volta à escolha com `somando`), "+ AniList" no anime sem AniList.
- [ ] Modal: as seções "Muda (N)", "Sem ator (N)", "Sem mudança (N)" (recolhida); cada grupo mostra a linha principal (concorda) ou todas (diverge).
- [ ] `LinhaImportacao`: prop `fontes` (selos "Wiki"/"DubLanet"/"AniList"/"Ficha") e `diverge` (aviso "As fontes divergem").
- [ ] Prints: caso `modal-previa-unica` (wiki + DubLanet: um concordando, um divergindo); `npm run telas` passa.
- [ ] Lint, testes, build, telas; commit.

### Fim
- [ ] `npm run lint`, `TZ=America/Sao_Paulo npm test`, `npm run build`, `npm run build:funcoes` (o motor mudou), `npm run telas`.
- [ ] Merge em main, push, esperar o `ci.yml`.
