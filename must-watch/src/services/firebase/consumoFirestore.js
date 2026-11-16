/*
 * O consumo do Firestore do projeto (leituras, gravações e exclusões hora a hora, desde um
 * instante), pela função consumoFirestore (Cloud Monitoring: não gasta leitura do banco).
 * As contas: utils/consumoFirestore.js.
 */
import { chamarFuncaoFirebase } from './base.js'

export const lerConsumoFirestoreFirebase = (desde) => chamarFuncaoFirebase('consumoFirestore', { desde })
