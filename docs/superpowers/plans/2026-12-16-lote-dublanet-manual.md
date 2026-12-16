# Lote do DubLanet à mão Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aba no painel que importa a fila do lote do DubLanet à mão, uma obra por chamada, com o mesmo motor e as mesmas travas do automático.

**Architecture:** O processamento de um item sai do script da rodada para `functions/loteDublanet.js` (`processarItemDaFila`); uma callable nova (`functions/loteManual.js`) e a rodada usam ele; a aba (`src/components/admin/LoteDublanetManual.vue`) chama a função em sequência.

**Tech Stack:** Firebase Functions v2 (onCall), firebase-admin, Vue 3, node:test, Playwright (`npm run telas`).

**Spec:** `docs/superpowers/specs/2026-12-16-lote-dublanet-manual-design.md`

## Global Constraints
- Limite do lote inalterado: `LIMITE_DO_LOTE` 10000, `LIMITE_DO_DIA_TODO` 15000, `LEITURAS_DO_DIA_TODO` 40000, `LIMITE_MES_DO_LOTE` 30.
- `manualAte` = agora + 3 min; `rodandoAte` = agora + `max-minutos`.
- Antes de entregar: lint, `TZ=America/Sao_Paulo npm test`, build, `build:funcoes`, `npm run telas`.

## Review Focus
- Fila sem item do tipo pedido (ex.: "Versões" quando acabaram): a função devolve `parou` com "a fila não tem mais <tipo>", sem erro.
- DubLanet fora: o item vai para o fim da fila (como no automático) e a aba mostra "ficha lenta", sem travar a lista.
- Duas abas abertas / clique duplo: a aba nunca chama a próxima antes da anterior voltar.
- Rodada automática começa durante a importação à mão: não roda (manualAte); a aba à mão recusa durante a rodada (rodandoAte).
- Versão que não cabe no dia: a obra fica na fila e a aba para com o motivo.

---

### Task 1: processarItemDaFila (o motor de um item, compartilhado)
**Files:** Modify `functions/loteDublanet.js`, `scripts/rodadaLoteDublanet.cjs`; Test `tests/lote-dublanet-servidor.test.mjs`
**Interfaces — Produces:** `processarItemDaFila(ctx, db, FieldValue, estado, item, { partesDe, orcamento }) → Promise<{ feita: { chave, curta, titulo, status, vozes, gravacoes, em, motivo?, versoes?, emParte? } | null, gasto: number, parou?: string, forumFora?: boolean }>` — muta `estado` com `anotarNaFila`/`adiarNaFila` exatamente como o laço da rodada hoje; `forumFora` quando o item foi adiado por `dublanet-fora`.
- [ ] Teste: com ctx/planoDaObra falsos — item comum "completado" → anotado (sai da fila, `gasto` = custo); `dublanet-fora` → adiado (continua na fila, `forumFora`); custo > orçamento → `parou` e o item continua na fila.
- [ ] Rodar → FAIL; implementar movendo o corpo do laço; a rodada passa a chamar a função (contagem de `seguidas`, `salvar` e `parou` ficam na rodada).
- [ ] Rodar → PASS; suíte inteira `# fail 0`. Commit `refactor(lote): o processamento de um item da fila no servidor (a rodada e o manual usam o mesmo)`.

### Task 2: a função importarDoLoteDublanet e a trava entre os dois
**Files:** Create `functions/loteManual.js`; Modify `functions/index.js`, `scripts/rodadaLoteDublanet.cjs`, `src/utils/loteDublanet.js` (`proximoDaFila`, `contarFila`); Test `tests/lote-dublanet.test.mjs`
**Interfaces — Produces:** `proximoDaFila(estado, tipo: 'tudo'|'filme'|'serie'|'versoes') → item|null`; `contarFila(estado) → { total, filmes, series, versoes }`; callable `importarDoLoteDublanet({ tipo, contar })` → `{ fila: contarFila, hoje: { gravacoes, limite }, feita?, parou? }`.
- [ ] Testes de `proximoDaFila` (por tipo; versões = itens `.v`) e `contarFila`.
- [ ] Implementar; a callable (só admin; secrets TMDB_KEY; timeout 300 s; 512 MiB) com as travas da rodada (travaDeCusto, orçamento pelo Monitoring, leituras), `rodandoAte` → recusa, grava `manualAte`, salva fila e `admin/lote` (últimas importadas, como a rodada). A rodada: `manualAte` no futuro → "Sem rodada: importação à mão em andamento"; grava `rodandoAte` no começo e limpa no finally.
- [ ] Suíte e `build:funcoes`. Commit `feat(lote): a função do lote do DubLanet à mão (e a trava com a rodada automática)`.

### Task 3: a aba "Lote do DubLanet"
**Files:** Create `src/components/admin/LoteDublanetManual.vue`, `src/services/firebase/loteManual.js` (+ export no repositório usado pelo admin); Modify `src/views/admin/ImportacaoLoteView.vue` (aba `lote-dublanet`)
- [ ] Ao abrir: `contar` → os números (Total, Filmes, Séries, Com versões) e o que o lote ainda pode gravar hoje.
- [ ] Controles: filtro (Tudo/Filmes/Séries/Versões), quantas (10/25/50), Importar / Pausar; uma chamada por vez; para no `parou` com CaixaAviso.
- [ ] Lista ao vivo (mais recente em cima): NomeDaObra com link, status em português (Importada · N vozes · versões; Sem DubLanet; Ficha lenta; Grande demais; Erro), o motivo quando houver.
- [ ] Caso no `npm run telas` com a função falsa; lint, suíte, build. Commit `feat(admin): a aba Lote do DubLanet (importar a fila à mão)`; push; CI.
