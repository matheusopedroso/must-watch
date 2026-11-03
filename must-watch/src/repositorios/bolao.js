/*
 * Repositório — o bolão do Oscar. O app importa daqui (nomes sem banco); hoje a implementação é o
 * Firestore com as funções (services/firebase/bolao.js). Ver src/repositorios/README.md.
 */
export {
  lerMeuPalpiteFirebase as lerMeuPalpite,
  lerPlacarBolaoFirebase as lerPlacarBolao,
  lerGruposBolaoFirebase as lerGruposBolao,
  salvarPalpitesFirebase as salvarPalpites,
  grupoBolaoFirebase as grupoBolao,
  apurarBolaoFirebase as apurarBolao,
} from '@/services/firebase/bolao.js'
