/*
 * Repositório — sugestões de dublador e estúdio enviadas pelos usuários.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/sugestoes.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  criarSugestaoFirebase as criarSugestao,
  listarSugestoesPendentesFirebase as listarSugestoesPendentes,
  contarSugestoesPendentesFirebase as contarSugestoesPendentes,
  listarMinhasSugestoesFirebase as listarMinhasSugestoes,
  resolverSugestaoFirebase as resolverSugestao,
} from '@/services/firebase/sugestoes.js'
