/*
 * Repositório — o Lote do DubLanet à mão (Admin → Importação em lote). Hoje a implementação é o Firebase
 * (services/firebase/loteManual.js). Ver src/repositorios/README.md.
 */
export {
  contarLoteDublanetFirebase as contarLoteDublanet,
  importarDoLoteDublanetFirebase as importarDoLoteDublanet,
  importarObraDoDublanetFirebase as importarObraDoDublanet,
} from '@/services/firebase/loteManual'
