/*
 * Repositório — estúdios de dublagem: a lista, as obras de um estúdio, o cadastro, o logo, renomear e transferir.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/estudios.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  carregarEstudiosFirebase as carregarEstudios,
  carregarObrasDoEstudioFirebase as carregarObrasDoEstudio,
  definirEstudioDesativadoFirebase as definirEstudioDesativado,
  renomearEstudioFirebase as renomearEstudio,
  salvarEstudioFirebase as salvarEstudio,
  carregarEstudiosComLogoDaWikiFirebase as carregarEstudiosComLogoDaWiki,
  definirLogoEstudioFirebase as definirLogoEstudio,
  salvarDadosEstudioFirebase as salvarDadosEstudio,
  transferirDublagensEstudioFirebase as transferirDublagensEstudio,
  limparEstudioFalsoFirebase as limparEstudioFalso,
} from '@/services/firebase/estudios.js'
