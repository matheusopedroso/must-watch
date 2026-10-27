/*
 * Repositório — as avaliações públicas de cada título (ler, gravar, apagar e ocultar).
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/avaliacoes.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  salvarAvaliacaoPublicaFirebase as salvarAvaliacaoPublica,
  removerAvaliacaoPublicaFirebase as removerAvaliacaoPublica,
  ocultarAvaliacaoPublicaFirebase as ocultarAvaliacaoPublica,
  carregarAvaliacoesPublicas,
  invalidarCacheAvaliacoesPublicas,
} from '@/services/firebase/avaliacoes.js'
