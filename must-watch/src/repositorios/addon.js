/*
 * Repositório — o link do addon do Stremio e do Nuvio e o "começou a assistir".
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/addon.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  lerAddon,
  lerLinkDoAddon,
  apagarComecados,
  adiarComecados,
  gerarLinkDoAddon,
  desligarAddon,
} from '@/services/firebase/addon.js'
