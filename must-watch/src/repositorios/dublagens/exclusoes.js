/*
 * Repositório — dublagens: apagar a dublagem de uma obra, desligar do TMDB e excluir um dublador (admin).
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/dublagens/exclusoes.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  apagarDublagemObraFirebase as apagarDublagemObra,
  desligarDubladorDoTmdbFirebase as desligarDubladorDoTmdb,
  excluirDubladorFirebase as excluirDublador,
} from '@/services/firebase/dublagens/exclusoes.js'
