# Porta da dublagem Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pages `/dublagem` (the entry point: releases, latest additions, popular dubbers) and `/dublagem/obras` (dubbed works by popularity), with the app's header limited to the dubbing sections.

**Architecture:** A new small index `indices/ultimasDublagens` is written by whoever creates the first voice of a work (admin in the app, lote DubLanet once per round, editor approval). It is open and read through the edge, like `obrasDubladas`. The two pages use only existing sources (TMDB "now playing", `dubladoresBusca`, `/dados/titulos-populares.json`, `obrasDubladas`) plus that index: 0 Firestore reads per visitor. The header is `TopoApp` with a new tab list when `route.meta.secao === 'dublagem'`.

**Tech Stack:** Vue 3 + Pinia + Vue Router, Firebase (Firestore, Functions), node:test, Playwright (telas).

**Spec:** `docs/superpowers/specs/2027-01-02-porta-da-dublagem-design.md`

## Global Constraints

- Project rules in `CLAUDE.md` (multiples of 8px, utility classes, type scale, `EstadoVazio`, `Carregando`, `FotoPessoa` with `pessoa-id`, number/date formatters).
- Visitor reads: 0 Firestore reads; open indexes by `lerIndiceAberto` only. A new open index goes in `firestore.rules` AND `src/utils/dadosPublicos.js`.
- No new `onDocumentWritten` trigger.
- `indices/ultimasDublagens` = `{ versao: 1, atualizadoEm, obras: [["f603", 1767300000000], …] }`, at most 40, newest first.
- "Entrou" = the work went from no voice to some voice. A new version of a work that already had voices does not count.
- Writing the index never fails the import: on error, log and continue.
- Copy (pt-BR): page title "A dublagem brasileira, em um só lugar."; sections "Filmes lançamentos", "Últimas que entraram", "Dubladores populares"; tabs "Descobrir · Dubladores · Obras · Estúdios".
- Meta `/dublagem`: "Dublagem brasileira: dubladores, estúdios e lançamentos dublados | Must Watch".

## Review Focus

1. Empty `ultimasDublagens` (before the first import after deploy): the section shows `EstadoVazio compacto`, the page still renders.
2. TMDB down or a key missing: cards without poster keep title; a failed detail never blanks the whole row.
3. Lote round that imports 0 new works: no write to the index.
4. The same work imported twice in a day (admin redoes): appears once, with the latest date.
5. A visitor on a phone: no `TabBar` (only for account holders); the dubbing pages still have the logo and the `ConviteVisitante`.

---

### Task 1: The `ultimasDublagens` index (util, rules, edge)

**Files:**
- Create: `src/utils/ultimasDublagens.js`
- Modify: `src/utils/paraServidor.js` (export), `firestore.rules` (open list), `src/utils/dadosPublicos.js` (`INDICES_ABERTOS`), `tests/temas.test.mjs` only if its regex needs it
- Test: `tests/ultimas-dublagens.test.mjs`, `tests/dados-publicos.test.mjs`

**Interfaces:**
- Produces: `LIMITE_ULTIMAS = 40`; `juntarUltimas(doc, chaves: string[] /* 'filme:603' */, agora: number) → doc`; `lerUltimas(doc) → [{ chave: 'filme:603', tipo: 'filme', id: 603, quando: number }]`.

- [ ] **Step 1: Tests**: `juntarUltimas(null, ['filme:603'], 10)` → `{ versao: 1, atualizadoEm: 10, obras: [['f603', 10]] }`; new ones go on top in the given order; a repeated key moves to the top with the new date (Review Focus 4); cut at 40; invalid keys (`'x:1'`, `''`) are dropped; `juntarUltimas(doc, [], t)` returns `doc` unchanged (same object). `lerUltimas` of garbage → `[]`. `indicePublico('ultimasDublagens') === true`.
- [ ] **Step 2: Run** `node --import ./tests/registrar.mjs --test tests/ultimas-dublagens.test.mjs` → FAIL (module missing).
- [ ] **Step 3: Implement** with `chaveCurta` from `utils/vozes.js`; add `'ultimasDublagens'` to the rules list and to `INDICES_ABERTOS`; export both functions in `paraServidor.js`.
- [ ] **Step 4: Run** the two test files → PASS; `npm run build:funcoes`.
- [ ] **Step 5: Commit** `feat(dublagem): índice das últimas obras que ganharam voz`

### Task 2: Who records the new work

**Files:**
- Create: `functions/ultimasDublagens.js`
- Modify: `functions/loteDublanet.js` (`processarItemDaFila`), `scripts/rodadaLoteDublanet.cjs`, `functions/loteManual.js`, `functions/editores.js` (`salvarDublagemEditor`), `src/stores/dublagens.js` (import path, line ~432), `src/services/firebase/dublagens/obra.js` (new `anotarUltimasDublagensFirebase`)
- Test: `tests/lote-dublanet.test.mjs` (or the existing lote test file), `tests/ultimas-dublagens.test.mjs`

**Interfaces:**
- Consumes: Task 1 `juntarUltimas`.
- Produces: `anotarUltimasDublagens(db, chaves: string[], agora = Date.now()) → Promise<boolean>` (server; transaction read+write of `indices/ultimasDublagens`; `chaves` empty → no read, no write, returns false; any error → `console.warn`, returns false). `processarItemDaFila` result `feita.novaNoApp: true` when the item had no `atores` before and ended `completado` with writes. Client `anotarUltimasDublagensFirebase(chaves) → Promise<boolean>`, same contract.

- [ ] **Step 1: Tests**: with the lote's fake deps, an item whose `dublagens` doc had no `atores` and imports → `feita.novaNoApp === true`; one that had `atores` → falsy; `versoes` items → falsy. `anotarUltimasDublagens` with a fake db: `[]` → no calls (Review Focus 3); a throwing `runTransaction` → resolves `false`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** Round script and `loteManual`: collect `feita.chave` where `novaNoApp`, call `anotarUltimasDublagens` once after the loop. Editor: only when the work had no `atores` before the save. Store: `const eraNova = !temDublagem(chave)` before `salvarDublagensEmLote`; after `ok`, if `eraNova`, `anotarUltimasDublagensFirebase([chave])` without awaiting the result in the UI path's return value.
- [ ] **Step 4: Run** the lote and ultimas tests, then full `TZ=America/Sao_Paulo npm test` → PASS; `npm run build:funcoes`.
- [ ] **Step 5: Commit** `feat(dublagem): a importação anota a obra nova nas últimas que entraram`

### Task 3: The dubbing header

**Files:**
- Modify: `src/utils/vitrine.js` (new `ABAS_DUBLAGEM`), `src/components/TabBar.vue`, `src/components/app/TopoVisitante.vue`, `src/components/app/TopoApp.vue` (exact match), `src/router/index.js` (meta `secao: 'dublagem'`)
- Test: `tests/navegacao-dublagem.test.mjs`

**Interfaces:**
- Produces: `ABAS_DUBLAGEM = [{ id:'dublagem', para:'/dublagem', rotulo:'Descobrir', icone:'bussola', exata:true }, { id:'dubladores', para:'/dubladores', rotulo:'Dubladores', icone:'microfone' }, { id:'obras', para:'/dublagem/obras', rotulo:'Obras', icone:'filme' }, { id:'estudios', para:'/estudios', rotulo:'Estúdios', icone:'estudio' }]` (icons: use names that exist in `IconeApp`; pick the closest existing one if a name is missing). `abaAtiva(aba, caminho) → boolean` exported from `utils/vitrine.js` (`exata` → equal; `'/'` → equal; else `startsWith`), used by `TopoApp` and `TabBar`.
- Routes with `secao: 'dublagem'`: `/dublagem`, `/dublagem/obras`, `/dubladores`, `/estudios`, `/estudio/:id`, `/estudio/:id/:aba`, `/redublagens`.

- [ ] **Step 1: Tests**: `abaAtiva` — Descobrir active on `/dublagem`, not on `/dublagem/obras`; Obras active on `/dublagem/obras`; Estúdios active on `/estudios` and `/estudio/delart`? (no: `/estudio/` ≠ `/estudios`; assert false, matching today's behavior); read `src/router/index.js` as text and assert each of the 7 paths carries `secao: 'dublagem'`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** `TabBar`: when `route.meta.secao === 'dublagem'`, `abasPc` and the phone bar use `ABAS_DUBLAGEM` (admin still gets Admin; "Ver mais" stays). `TopoVisitante`: same switch. `TopoApp.ativa` → `abaAtiva`.
- [ ] **Step 4: Run** the test, lint → PASS.
- [ ] **Step 5: Commit** `feat(dublagem): o cabeçalho das páginas da dublagem`

### Task 4: The selections (pure)

**Files:**
- Create: `src/utils/portaDublagem.js`
- Test: `tests/porta-dublagem.test.mjs`

**Interfaces:**
- Consumes: Task 1 `lerUltimas`; `chaveCurta` from `utils/vozes.js`.
- Produces:
  - `lancamentosDublados(filmes: [{ id, … }], dubladas: Set<string /* 'f603' */>, ultimas: [{ chave }]) → filmes` (keeps TMDB order; a film is dubbed if in either source).
  - `dubladoresPopulares(itens /* stores/dubladores */, n = 12) → itens` (by number of works desc, then name `localeCompare('pt-BR')`; only items with ≥1 work).
  - `obrasDoCatalogo(populares /* titulos-populares.json */, dubladas, ultimas, { tipo: 'todos'|'filme'|'serie', busca: '' }) → [{ chave, tipo, id, nome }]` (popularity order; busca ignores accents and case, matches name or original).

- [ ] **Step 1: Tests** with small inputs for each, including: empty `dubladas` and empty `ultimas` → `[]`; a release only in `ultimas` is kept; `busca: 'acao'` matches "Ação"; `tipo: 'serie'` keeps only series.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (reuse the accent-stripping helper already used by `utils/buscaNomes.js`). **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(dublagem): as listas da porta da dublagem`

### Task 5: `/dublagem`

**Files:**
- Create: `src/views/DublagemView.vue`, `src/composables/useUltimasDublagens.js`, components under `src/components/dublagem/` as needed (hero with search, release card, poster row, dubber card)
- Modify: `src/router/index.js` (route, `publica`, `menuComConta`, `secao`, meta title/description), `src/utils/mapaDoSite.js` (`PAGINAS_FIXAS` + `/dublagem`, `/dublagem/obras`), `telas/main.js`, `scripts/conferirTelas.mjs`
- Test: telas cases `dublagem` (1280) and `dublagem-celular` (390); `tests/mapa-do-site*.test.mjs` if it pins `PAGINAS_FIXAS`

**Interfaces:**
- Consumes: Tasks 1, 3, 4; `lancamentosNosCinemas()` (`services/tmdb/lancamentos.js`); `useObrasDubladas()`; `useDubladoresStore().carregar()`; `useEstudiosStore().carregar()`; `criarBuscaDeNomes`/`buscarNomes`.
- Produces: `useUltimasDublagens() → { itens: Ref<[{chave,tipo,id,quando}]>, carregar() }` (`lerIndiceAberto('ultimasDublagens')`, no daily cache: the edge copy is 1 h).

- [ ] **Step 1:** telas cases with expected texts: 'A dublagem brasileira', 'Filmes lançamentos', 'Últimas que entraram', 'Dubladores populares', 'Descobrir', 'Obras'. Run `npm run telas` → FAIL.
- [ ] **Step 2: Implement** following the approved canvas (https://claude.ai/artifact/9KaAiMGH47c3Wky3fo1xzz): hero search (dubbers + studios, suggestions under the field, goes to the person/studio page); chips Dubladores/Estúdios/Redublagens; releases carousel (backdrop, "Dublado" badge; section hidden when empty); latest 12 posters + "Ver mais" showing all 40 in place, with "entrou hoje/ontem/há N dias" by `utils/datas.js`; 12 popular dubbers with `FotoPessoa` + "N obras" by `utils/numeros.js`, "Ver todos" → `/dubladores?ordem=obras` (use the page's existing order param name). Skeletons while loading; `EstadoVazio compacto` for an empty latest list (Review Focus 1); failed TMDB detail keeps the title (Review Focus 2).
- [ ] **Step 3: Run** lint, tests, build, `npm run telas` → PASS; look at both prints.
- [ ] **Step 4: Commit** `feat(dublagem): a página /dublagem`

### Task 6: `/dublagem/obras`

**Files:**
- Create: `src/views/DublagemObrasView.vue`
- Modify: `src/router/index.js`, `telas/main.js`, `scripts/conferirTelas.mjs`
- Test: telas case `dublagem-obras`

**Interfaces:**
- Consumes: Task 4 `obrasDoCatalogo`; `services/popularidade.js` (the list file); Task 5 `useUltimasDublagens`.

- [ ] **Step 1:** telas case expecting 'Obras dubladas', 'Filmes', 'Séries', 'Mostrando'. Run → FAIL.
- [ ] **Step 2: Implement**: title, search field, filter Todos/Filmes/Séries (the app's segmented control), grid of posters 24 at a time with the app's automatic "Carregar mais", line "Mostrando as N obras dubladas mais populares" (`numeros.js`), `EstadoVazio` for no match.
- [ ] **Step 3: Run** lint, tests, build, telas → PASS; look at the print.
- [ ] **Step 4: Commit** `feat(dublagem): a página de obras dubladas`

### Finish

- [ ] Full checks (`npm run lint`, `TZ=America/Sao_Paulo npm test`, `npm run build`, `npm run build:funcoes`, `npm run telas`), ff-merge to main, push, wait for `ci.yml`.
- [ ] Publishing needs functions (Tasks 1–2) and rules: leave for the 04:07 run or dispatch with `functions=true` only when the user says "publica".
