/*
 * Repositório — o link do calendário de estreias (.ics).
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/calendario.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export { lerLinkDoCalendario, gerarLinkDoCalendario, desligarCalendario } from '@/services/firebase/calendario.js'
