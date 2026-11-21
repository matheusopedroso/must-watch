/*
 * Repositório — o consumo do banco (Admin → Visão geral → "Consumo do Firestore" e Admin → Análise).
 * Hoje a implementação é o Firestore (services/firebase/consumoFirestore.js). Ver src/repositorios/README.md.
 */
export {
  lerConsumoFirestoreFirebase as lerConsumoFirestore,
  lerAnaliseProjetoFirebase as lerAnaliseProjeto,
  lerFreioDeCustoFirebase as lerFreioDeCusto,
  mexerNoFreioDeCustoFirebase as mexerNoFreioDeCusto,
} from '@/services/firebase/consumoFirestore.js'
