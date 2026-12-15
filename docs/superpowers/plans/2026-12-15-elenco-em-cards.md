# Aba Elenco em cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A aba Elenco do título vira um carrossel de 20 cards em retrato (foto do ator, fotinha redonda do dublador no canto), com uma página "Elenco completo" que é a aba de hoje.

**Architecture:** A lógica do elenco que a aba e a página dividem sai de `AbaElenco.vue` para o composable `useElencoDoTitulo`. Um card novo (`CartaoElencoRetrato.vue`) segue o visual de `pessoa/RetratoVoz.vue` e a fotinha de `PilhaPersonagens.vue`. A página é a própria `DetalhesView` num modo "só elenco" (rota `elenco`), com a mesma carga e os mesmos modais.

**Tech Stack:** Vue 3 (script setup), Pinia, vue-router, SCSS com as classes utilitárias de `src/assets/tokens.scss`, node:test, Playwright (`npm run telas`).

**Spec:** `docs/superpowers/specs/2026-12-15-elenco-em-cards-design.md`

## Global Constraints

- Espaçamentos em múltiplos de 8px (4px só em caso extremo); classes utilitárias antes de CSS próprio.
- Texto ≥ 12px e só os cantos do app (`tests/padroes-visuais.test.mjs`); `var(--raio-pilula)`, nunca `999px`.
- Toda `<FotoPessoa>` com `pessoa-id` (`idDaPessoa(d)` para dublador) — `tests/fotos-de-pessoa.test.mjs`.
- Números e datas pelos formatadores (`utils/numeros.js`), nada de `toLocaleString`.
- Nenhuma leitura nova no banco: só o elenco e a dublagem já carregados (e `pessoasStore.carregarVarios` dos que aparecem, como a aba já faz).
- Antes de entregar: `npm run lint`, `TZ=America/Sao_Paulo npm test`, `npm run build`, `npm run build:funcoes` (Task 4 mexe em functions), `npm run telas`.

## Review Focus

- Ator sem foto no TMDB nem no cadastro: o card mostra as iniciais (AvatarVoz), nunca o quadro vazio.
- Ator com 2+ dubladores (versões): a fotinha empilha até 3 e a linha diz "2 vozes ›", não só o primeiro nome.
- Elenco com menos de 20 (filme pequeno) ou vazio: o carrossel mostra os que há; vazio → "Elenco não disponível.".
- Ator "só do app" (`soNoApp`, sem id do TMDB): o toque na foto não navega (como `abrirAtor` hoje).
- Abrir `/titulo/filme/603/elenco` direto (link, recarga): carrega o título e mostra a lista completa; "voltar para o título" leva à aba Elenco.

---

### Task 1: O composable do elenco e a escolha dos 20

**Files:**
- Create: `src/composables/useElencoDoTitulo.js`
- Create: `src/utils/elencoDoCarrossel.js`
- Modify: `src/components/titulo/AbaElenco.vue` (usar o composable; comportamento igual)
- Test: `tests/elenco-do-carrossel.test.mjs`

**Interfaces:**
- Produces: `useElencoDoTitulo(midia: Ref<Midia>) → { todoPrincipal: ComputedRef<Pessoa[]>, todoSecundario: ComputedRef<Pessoa[]>, dubladoresDe(p) → Dublador[], comFotoLocal(p) → Pessoa }` — o mesmo cálculo que hoje está em `AbaElenco.vue` (linhas 75–94: `comNome`, `atoresLocais`, demais com voz primeiro).
- Produces: `elencoDoCarrossel(principais: Pessoa[], secundarios: Pessoa[], temVoz: (p) => boolean, limite = 20) → Pessoa[]` — os principais na ordem; se sobrar espaço, os demais que têm voz; sem repetir id.
- Produces: `rotuloDasVozes(dubladores: Dublador[]) → string` — `''` (nenhum), `'Voz: Nome'` (um), `'N vozes'` (2+), em `src/utils/elencoDoCarrossel.js`.

- [ ] **Step 1: Write the failing tests** (`tests/elenco-do-carrossel.test.mjs`)

```js
test('os 20 do carrossel: principais, depois os demais com voz, sem repetir', () => {
  const p = (id) => ({ id, nome: `A${id}` })
  const principais = Array.from({ length: 15 }, (_, i) => p(i + 1))
  const secundarios = [p(3), p(100), p(101), p(102), p(103), p(104), p(105), p(106)]
  const comVoz = new Set([100, 102, 103, 104, 105, 106, 3])
  const r = elencoDoCarrossel(principais, secundarios, (x) => comVoz.has(x.id))
  assert.equal(r.length, 20)
  assert.deepEqual(r.slice(15).map((x) => x.id), [100, 102, 103, 104, 105]) // 101 sem voz fica fora; 3 não repete
  assert.deepEqual(elencoDoCarrossel([p(1)], [], () => false).map((x) => x.id), [1])
  assert.deepEqual(elencoDoCarrossel([], [], () => true), [])
})
test('o rótulo das vozes do card', () => {
  assert.equal(rotuloDasVozes([]), '')
  assert.equal(rotuloDasVozes([{ nome: 'Wendel Bezerra' }]), 'Voz: Wendel Bezerra')
  assert.equal(rotuloDasVozes([{ nome: 'A' }, { nome: 'B' }]), '2 vozes')
})
```

- [ ] **Step 2: Run** `node --import ./tests/registrar.mjs --test tests/elenco-do-carrossel.test.mjs` → FAIL (módulo não existe).
- [ ] **Step 3: Implement** `elencoDoCarrossel` e `rotuloDasVozes`; criar `useElencoDoTitulo` movendo o código de `AbaElenco.vue` (que passa a importar dele, sem mudar o resto).
- [ ] **Step 4: Run** o teste → PASS; `TZ=America/Sao_Paulo npm test` → `# fail 0` (a AbaElenco continua igual).
- [ ] **Step 5: Commit** `refactor(elenco): o elenco do título num composable e a escolha dos 20 do carrossel`

### Task 2: O card em retrato

**Files:**
- Create: `src/components/titulo/CartaoElencoRetrato.vue`

**Interfaces:**
- Consumes: `rotuloDasVozes` (Task 1).
- Produces: `<CartaoElencoRetrato :pessoa :dubladores :episodios? :pode-editar :pode-sugerir @abrir(pessoa) @ver-dubladores(pessoa) @editar-dubladores(pessoa) @sugerir(pessoa)>`.

- [ ] **Step 1:** Estrutura (dois botões irmãos, nunca um dentro do outro):
  - botão do ator: a foto 3:4 com o visual de `RetratoVoz.vue` (borda, sombra, cantos `radius-default`, `object-position: center 20%`), com `<FotoPessoa :pessoa-id="pessoa.id">` e `AvatarVoz` embaixo quando não há foto; então o nome (`strong`) e o personagem (`small`, `txt-color-muted`); série com `episodios`: "N episódios" (`plural`).
  - botão das vozes, só com dubladores: a pilha de até 3 fotinhas redondas (`<FotoPessoa :pessoa-id="idDaPessoa(d)" ... >` redondas de 32px, encavaladas, borda de 2px na cor do fundo), posicionada absoluta no canto de baixo à direita da foto (8px), como `.faixa-personagens` de `FaixaTitulos.vue`; e a linha `rotuloDasVozes(...) + ' ›'` embaixo do personagem, em `var(--gold)` com sublinhado. Um botão só (a fotinha e a linha), `aria-label="Ver as vozes de <ator>"`.
  - feedback (pedido do dono): no hover/`:focus-visible` a fotinha sobe `scale(1.08)` e ganha a borda `var(--gold)`, e a linha clareia; `:active` com `scale(0.96)`; `transition` de 0.15s.
  - admin/editor: microfone discreto (`IconeApp nome="microfone"`) no canto de cima da foto, emitindo `editar-dubladores` (podeEditar) ou `sugerir` (podeSugerir).
- [ ] **Step 2:** `npm run lint` e `TZ=America/Sao_Paulo npm test` → `# fail 0` (fotos-de-pessoa e padroes-visuais passam).
- [ ] **Step 3: Commit** `feat(elenco): o card do ator em retrato, com a fotinha do dublador`

### Task 3: A aba Elenco com o carrossel

**Files:**
- Create: `src/components/titulo/AbaElencoCards.vue`
- Modify: `src/views/DetalhesView.vue` (a aba `elenco` usa `AbaElencoCards`)

**Interfaces:**
- Consumes: `useElencoDoTitulo`, `elencoDoCarrossel` (Task 1), `CartaoElencoRetrato` (Task 2), `TrilhoComSetas`, `ElencoPorDublador`, `VozesAdicionais`, `elencoPorDublador`.
- Produces: `<AbaElencoCards :midia :eh-admin :pode-editar :pode-sugerir @abrir-ator @ver-dubladores(ator) @editar-dubladores @sugerir @episodios>`; o link para a página é `{ name: 'elenco', params: { tipo, id } }` (rota da Task 4).

- [ ] **Step 1:** Cabeçalho `CabecalhoSecao` "Elenco" com `plural(total, 'pessoa', 'pessoas')` e a ação "Ver elenco completo" (RouterLink). `TrilhoComSetas como-faixa` com os 20 (`elencoDoCarrossel(todoPrincipal, todoSecundario, (p) => dubladoresDe(p).length > 0)`) e, no fim, um card "Ver elenco completo →" do mesmo tamanho (RouterLink). Embaixo: "Por dublador" (`ElencoPorDublador`, só com 2+ grupos) e "Vozes adicionais" (`VozesAdicionais`, só com vozes), cada um com `CabecalhoSecao`. Sem elenco: `<EstadoVazio compacto texto="Elenco não disponível." />`. Carregar as fotos do cadastro dos 20 (`pessoasStore.carregarVarios(ids)`) e `buscarNomesLatinos(lista)`, como a AbaElenco faz.
- [ ] **Step 2:** Em `DetalhesView.vue`, `aba === 'elenco'` passa a montar `AbaElencoCards` com os mesmos handlers de hoje (`abrirAtor`, `modais?.abrir('vendo', ator)`, `modais?.abrir('editar', …)`, `modais?.abrir('sugerir', …)`, `abrirEpisodiosPessoa`).
- [ ] **Step 3:** `npm run lint`, `TZ=America/Sao_Paulo npm test` → `# fail 0`.
- [ ] **Step 4: Commit** `feat(elenco): a aba Elenco em carrossel de cards`

### Task 4: A página "Elenco completo"

**Files:**
- Modify: `src/router/index.js` (rota nova)
- Modify: `src/views/DetalhesView.vue` (modo só elenco)
- Modify: `functions/previaLink.js` (a prévia do link reconhece `/elenco`)
- Test: `tests/previa-link.test.mjs` (ou o teste que já cobre a regex da linha 83 — procurar por `titulo\/(filme|serie)` em `tests/`)

**Interfaces:**
- Produces: rota `{ path: '/titulo/:tipo/:id/elenco', name: 'elenco', meta: { ...a meta de 'detalhes', title: 'Elenco | Must Watch' }, beforeEnter: o mesmo preCarregar, component: DetalhesView }`.

- [ ] **Step 1: Write the failing test:** o caminho `/titulo/filme/603/elenco` é lido como `{ tipo: 'titulo', midia: 'filme', id: 603 }` (a mesma prévia do título).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3:** Regex de `previaLink.js:83` → `/^\/titulo\/(filme|serie)\/(\d+)(?:\/elenco)?$/`. Rota nova. Em `DetalhesView`: `const soElenco = computed(() => route.name === 'elenco')`; com ele, no lugar do `hero` e de `PlanoMaratona`/`OndeParei`/`Abas`, um topo simples (`RouterLink` "← {{ midia.titulo }}" para `{ name: 'detalhes', params, query: { aba: 'elenco' } }` e o `h1` "Elenco"), e o conteúdo é a `AbaElenco` de hoje com todos os handlers; os modais da página ficam como estão.
- [ ] **Step 4: Run** o teste → PASS; `npm run lint`, `TZ=America/Sao_Paulo npm test` → `# fail 0`; `npm run build:funcoes`.
- [ ] **Step 5: Commit** `feat(elenco): a página do elenco completo (/titulo/…/elenco)`

### Task 5: Conferir nas telas

**Files:**
- Modify: `telas/main.js`, `telas/vite.config.mjs`, `scripts/conferirTelas.mjs` (+ dados em `telas/falsos/`)

- [ ] **Step 1:** Caso `/elenco-cards` montando `AbaElencoCards` com uma mídia falsa (12 atores, 3 com dublador, 1 com 2 dubladores, 1 sem foto) e o store de dublagens preenchido; `ver: ['Elenco', 'Ver elenco completo', 'Voz: ', '2 vozes']`, em 1100px e 400px.
- [ ] **Step 2:** `npm run telas` → todas abrem; olhar os dois prints (fotinha no canto, linha das vozes em destaque, cards alinhados).
- [ ] **Step 3:** `npm run build`; commit `test(telas): a aba Elenco em cards`; push; esperar o `ci.yml` passar.
