# Must Watch — tela do episódio

Patch para a tela dedicada de episódio de série.

Arquivos incluídos:
- `src/views/EpisodioView.vue` — nova tela do episódio.
- `src/services/tmdb.js` — busca detalhada do episódio com créditos.
- `src/views/DetalhesView.vue` — torna os episódios clicáveis e abre a tela dedicada.
- `src/router/index.js` — adiciona a rota `/episodio/:serieId/:temporada/:episodio`.

A tela mostra imagem do episódio, descrição curta, direção, roteiristas e elenco em lista, com carregamento progressivo de pessoas.
