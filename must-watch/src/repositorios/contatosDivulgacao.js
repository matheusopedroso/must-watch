/*
 * Repositório — os contatos da divulgação (dubladores, canais) e o uso dos convites.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/contatosDivulgacao.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  listarContatosFirebase as listarContatos,
  salvarContatoFirebase as salvarContato,
  atualizarContatoFirebase as atualizarContato,
  apagarContatoFirebase as apagarContato,
  importarContatosFirebase as importarContatos,
  ligarPaginasFirebase as ligarPaginas,
  usosDosConvitesFirebase as usosDosConvites,
} from '@/services/firebase/contatosDivulgacao.js'
