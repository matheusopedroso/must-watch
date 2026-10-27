/*
 * Repositório — a Pluto TV: a grade e os canais fixos por título.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/pluto.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  carregarGradePlutoFirebase as carregarGradePluto,
  carregarCanaisFixosPlutoFirebase as carregarCanaisFixosPluto,
  salvarCanalFixoPlutoFirebase as salvarCanalFixoPluto,
  atualizarGradePlutoFirebase as atualizarGradePluto,
} from '@/services/firebase/pluto.js'
