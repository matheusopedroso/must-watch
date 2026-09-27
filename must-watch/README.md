# Must Watch — busca expandida

Base: a versão `firestore.zip` enviada pelo usuário.

Alterações:
- Busca de atores/atrizes usando `search/person` + `combined_credits` do TMDB.
- Busca de diretores mantida como estava.
- Busca de palavras-chave usando `search/keyword`.
- Ao encontrar uma palavra-chave, o app mostra filmes e séries relacionados, combinando `discover/movie` e `discover/tv` com `with_keywords`.
- Campo e textos da tela de Busca atualizados para indicar os novos tipos.
- Filtros Filmes/Séries continuam funcionando também nas obras de atores e nas palavras-chave.
- Cache em memória separado para créditos de diretor/ator e resultados por palavra-chave.

Nenhuma alteração foi feita em Firebase, login, Service Worker, Trakt, histórico, listas ou agenda.

Arquivos alterados:
- `src/services/tmdb.js`
- `src/views/BuscaView.vue`

Validação:
- `src/services/tmdb.js` passou em `node --check`.
- O build completo não foi concluído porque a instalação de `node_modules` disponível no ambiente ficou incompleta durante `npm ci`; o Vite executável não ficou disponível. O projeto original enviado continua sendo a base e somente os dois arquivos acima foram modificados.
