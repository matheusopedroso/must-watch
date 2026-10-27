/*
 * Repositório — as legendas em português dos clássicos em domínio público.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/legendas.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  MAX_BYTES_LEGENDA,
  carregarIndiceLegendas,
  carregarLegenda,
  salvarLegenda,
  removerLegenda,
} from '@/services/firebase/legendas.js'
