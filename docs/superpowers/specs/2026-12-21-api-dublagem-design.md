# API privada da dublagem (v1) — design

**Data:** 21/12/2026 · **Estudo:** projeto "Must Watch" → `claude/estudo-api-dublagem.md`

## Intenção
Deixar os dados de dublagem num formato que um parceiro (o TMDB, um dia) e os nossos próprios apps (o da TV)
leiam sem aprender o formato interno do Firestore. Privada por enquanto: só quem tem a chave.

## Metas / não-metas / anti-metas
- Metas: `GET /api/v1/movie/{tmdbId}/dubbing` e `GET /api/v1/tv/{tmdbId}/dubbing`; formato estável e versionado; fonte por linha.
- Não-metas (v1): `/voice_actor/{id}`, `/search`, subdomínio próprio, limite por cliente.
- Anti-metas: repassar dados do TMDB (nomes de ator/personagem, pôster, foto); custar leituras a mais do banco;
  ficar aberta sem chave.

## Abordagens
1. **Escolhida:** rotas no Worker que já existe (`cloudflare/borda.js`), lendo pela mesma cópia de 6 h de
   `/dados/doc/dublagens/…` (`documentosPublicos`). Zero leitura extra quando a obra já foi aberta no site.
2. Worker separado em `api.mustwatch.com.br`: mais isolado, mas subdomínio novo e sem a cópia do site. Pode vir depois.
3. JSON pronto gerado na publicação: 13 mil arquivos por noite, desatualizados. Descartada.

## Como funciona
- Rota `mustwatch.com.br/api/v1/*` no `wrangler.toml`.
- Chave: segredo `API_CHAVES` do Worker (uma ou mais, separadas por vírgula), criado pelo usuário no painel do
  Cloudflare. Pedido com `Authorization: Bearer <chave>`. Sem o segredo: 503 `api_disabled`. Chave ausente/errada: 401.
  Comparação em tempo constante.
- CORS aberto (`*`, com `Authorization`) e `OPTIONS` → 204, para o app da TV chamar direto.
- Obra sem documento ou sem nenhuma voz: 404 `not_found`. Firestore fora: 502.
- 200: `Cache-Control: private, max-age=3600`.
- Conversão: `src/utils/dublagemParaApi.js` (pura, sem imports com "@": o Worker empacota).

## Formato (v1)
```
{ id, media_type: 'movie'|'tv', updated_at (ISO|null), reviewed (bool),
  versions: [{ id, studio, director, translator, year, media }],
  cast: [{ id (pessoa TMDB do ator original), dubbing: [{ voice_actor: { tmdb_id, mw_id, name },
           versions: [], studios: [], role, note, seasons: [], source }] }],
  additional_voices: [{ voice_actor, versions: [], note, source }],
  attribution: [{ source, name, url, license: { name, url } | null }] }
```
- `source`: `dublagem_wiki` | `dublanet` | `anilist` | `ficha` | `manual`.
- `reviewed`: `revisao.status !== 'automatica'` (conferida ou cadastrada à mão).
- `versions`: as da ficha + as citadas pelas vozes que a ficha não tem (só o id).
- Fora: fotos, imagens de personagem, nome do personagem (v1), campos internos (autoImport, revisao…).
- `attribution` = `fontesDoCredito` (o mesmo crédito da página).

## Para o construtor
Ordem das chaves e dos itens: a do documento. Teste com documentos reais da amostra (fixture).

## Adendo (21/12, depois do primeiro teste real)
- Consistência na obra: linha sem estúdio herda o das suas versões; cada pessoa sai com UM nome na resposta
  (o primeiro do elenco).
- Cópia: a API lê `/dados/doc/{coleção}/{id}` com o id codificado (`filme%3A37247`), o MESMO endereço que o app
  pede (`caminhoDoDocumento`); a primeira versão usava `filme:37247` e não aproveitava a cópia do site.
- `GET /api/v1/voice_actor/{id}?page=N` (id = número do TMDB ou `mw-…`): uma página = uma parte do índice
  (`dubladores/{id}/partes/{N-1}`, cópia própria de 6 h); não dividido = 1 página. Medição: o Mauro Ramos inteiro
  (3 partes, 2.210 obras) ~14 ms de CPU, acima dos 10 ms do Worker grátis; uma parte ~3 ms.
  ```
  { id, tmdb_id, mw_id, name, deceased, active, page, total_pages,
    works: [{ media_type, id, actor: { tmdb_id, mw_id }, studios: [], seasons: [], note, dubbing_year, source }],
    additional_voices: [{ media_type, id, studios: [] }]   // só na página 1 }
  ```
  Fora: título, nome do ator, personagem, pôster, fotos (vêm do TMDB). Página fora do intervalo: 404 `page_not_found`.
- `GET /api/v1/search/voice_actor?query=` (como o `search/person` do TMDB): `{ page: 1, results: [{ id, tmdb_id, mw_id,
  name, works_count, deceased }], total_results }`, até 20, ordem: nome igual > começa com > cada palavra começa
  uma palavra > contém; empate por número de obras; todas as palavras precisam aparecer; sem acento.
  Medição: ler as 2 partes de `indices/dubladoresBusca` a cada busca, 6–8 ms de CPU. Então a publicação grava a lista
  enxuta (`scripts/buscaDubladores.mjs` → `dist/dados/busca-dubladores.json`, ~314 KB, lida pela borda: sem leitura
  do banco) e o Worker a guarda 1 h por instância (~1 ms por busca). O índice só muda no domingo/"Atualizar índices".
  Sem o arquivo: 503 `search_unavailable`; consulta fora de 2–60 letras: 400 `invalid_query`.
