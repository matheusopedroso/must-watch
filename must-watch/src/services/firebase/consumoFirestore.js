/*
 * O consumo do Firestore do projeto (leituras, gravações e exclusões hora a hora, desde um
 * instante), pela função consumoFirestore (Cloud Monitoring: não gasta leitura do banco).
 * As contas: utils/consumoFirestore.js.
 */
import { chamarFuncaoFirebase } from './base.js'

// detalhe: as funções mais chamadas e quem pede as páginas (só a Análise pede)
export const lerConsumoFirestoreFirebase = (desde, { detalhe = false } = {}) => chamarFuncaoFirebase('consumoFirestore', { desde, detalhe })

/* o resto da Análise: os erros, o tempo e o custo das funções e o Storage (functions/analiseProjeto.js) */
export const lerAnaliseProjetoFirebase = () => chamarFuncaoFirebase('analiseProjeto', {})
