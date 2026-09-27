# Must Watch — correção de persistência/sincronização do Trakt

Arquivos alterados:
- `functions/index.js`
- `src/stores/trakt.js`

O backend agora:
- tenta renovar o token do Trakt e grava o novo refresh token;
- se uma chamada à API retornar 401, força um refresh e repete a chamada uma vez;
- `traktStatus` valida o token contra `/users/settings` em vez de confiar apenas no timestamp salvo;
- não derruba a integração por erro transitório do backend;
- mantém o lock de refresh para evitar concorrência com refresh tokens single-use.

O frontend agora:
- trata o Firestore/backend como fonte de verdade para o status;
- não marca o Trakt como desconectado por erro transitório de rede/backend;
- tenta recuperar a conexão no carregamento mesmo que o cache local esteja inconsistente.

Deploy:
```powershell
firebase deploy --only "functions:traktStatus,functions:traktSync,functions:traktSetWatched,functions:traktDisconnect"
npm run build
firebase deploy --only hosting:mustwatch
```
