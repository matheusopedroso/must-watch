/*
 * Repositório — dublagens: as pendências da importação (linhas sem ator no TMDB) e as escolhas feitas à mão (admin).
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/dublagens/pendencias.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  guardarPendenciasFirebase as guardarPendencias,
  lerEscolhasFirebase as lerEscolhas,
  lembrarEscolhasFirebase as lembrarEscolhas,
  lerIndicePendenciasFirebase as lerIndicePendencias,
  lerPendenciasDaObraFirebase as lerPendenciasDaObra,
} from '@/services/firebase/dublagens/pendencias.js'
