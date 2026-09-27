# Must Watch — corrigir nome nas avaliações

Atualiza a publicação das avaliações para usar o perfil Firebase/Google, incluindo nome e foto, em vez de depender apenas de `auth.currentUser.displayName`.

Também corrige automaticamente avaliações já publicadas como `Visitante` quando o nome real da conta estiver disponível.

Arquivo alterado:
- `Must Watch/must-watch/src/stores/avaliacoes.js`
