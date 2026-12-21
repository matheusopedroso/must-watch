# API privada da dublagem (v1) Implementation Plan

**Goal:** `/api/v1/{movie|tv}/{id}/dubbing` no Worker, com chave, no formato do design.
**Spec:** `docs/superpowers/specs/2026-12-21-api-dublagem-design.md`

### Task 1: conversão `dublagemParaApi(doc, { tipo, id })` em `must-watch/src/utils/dublagemParaApi.js`
- `creditoDublagem.js` passa a importar por caminho relativo (o Worker empacota).
- Teste `tests/dublagem-para-api.test.mjs` com fixture real (filme:37247, da borda): ids TMDB/mw, versões da ficha +
  citadas, fontes mapeadas, sem fotos, `reviewed`, `attribution` da wiki com CC BY-SA; documento sem voz → null.

### Task 2: rota no Worker (`apiDublagem`) + `wrangler.toml`
- Teste em `tests/api-dublagem-borda.test.mjs`: 503 sem segredo, 401 sem/errada, 204 OPTIONS, 404 caminho/obra,
  200 com JSON e CORS, e a leitura usa a MESMA chave de cache de `/dados/doc/dublagens/…` (2ª chamada não busca).
- Verificação: lint, test, build, build:funcoes (não muda), CI.
