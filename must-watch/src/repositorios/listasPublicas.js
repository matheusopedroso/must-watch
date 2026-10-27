/*
 * Repositório — as listas públicas: abrir uma, as salvas e as populares.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/listasPublicas.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  carregarListaPublicaFirebase as carregarListaPublica,
  carregarListasSalvasFirebase as carregarListasSalvas,
  definirListaSalvaFirebase as definirListaSalva,
  carregarListasPopularesFirebase as carregarListasPopulares,
  esquecerListasSalvas,
} from '@/services/firebase/listasPublicas.js'
