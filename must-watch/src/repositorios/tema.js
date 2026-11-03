/*
 * Repositório — o tema do app ajustado pelo admin (indices/tema).
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/tema.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  lerAjusteTemaFirebase as lerAjusteTema,
  salvarAjusteTemaFirebase as salvarAjusteTema,
} from '@/services/firebase/tema.js'
