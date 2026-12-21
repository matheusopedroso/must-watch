/*
 * Repositório — dublagens: os dubladores de um ator, o perfil e as obras de um dublador, sincronizar com o TMDB e transferir.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/dublagens/dubladores.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  carregarDubladoresDoAtorFirebase as carregarDubladoresDoAtor,
  sincronizarPessoaFirebase as sincronizarPessoa,
  transferirDublagensFirebase as transferirDublagens,
  renomearPessoaLocalFirebase as renomearPessoaLocal,
  incluirJuntoFirebase as incluirJunto,
  carregarPerfilEDublagensDoDubladorFirebase as carregarPerfilEDublagensDoDublador,
  carregarDublagensDoDubladorFirebase as carregarDublagensDoDublador,
  salvarPerfilDubladorFirebase as salvarPerfilDublador,
  salvarDestaquesDoDubladorFirebase as salvarDestaquesDoDublador,
} from '@/services/firebase/dublagens/dubladores.js'
