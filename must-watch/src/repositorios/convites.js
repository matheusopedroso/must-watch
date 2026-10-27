/*
 * Repositório — convites do beta: criar, listar, ativar, resgatar e o resumo por canal.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/convites.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  listarConvitesFirebase as listarConvites,
  criarConviteFirebase as criarConvite,
  lerConviteFirebase as lerConvite,
  alterarAtivoConviteFirebase as alterarAtivoConvite,
  resgatarConviteFirebase as resgatarConvite,
  resumoDosConvitesFirebase as resumoDosConvites,
  gerarCodigoConvite,
} from '@/services/firebase/convites.js'
