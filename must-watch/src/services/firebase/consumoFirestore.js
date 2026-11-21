/*
 * O consumo do Firestore do projeto (leituras, gravações e exclusões hora a hora, desde um
 * instante), pela função consumoFirestore (Cloud Monitoring: não gasta leitura do banco).
 * As contas: utils/consumoFirestore.js.
 */
import { chamarFuncaoFirebase, firebaseConfigurado, obterContextoFirestore } from './base.js'

// detalhe: as funções mais chamadas e quem pede as páginas (só a Análise pede)
export const lerConsumoFirestoreFirebase = (desde, { detalhe = false } = {}) => chamarFuncaoFirebase('consumoFirestore', { desde, detalhe })

/* o resto da Análise: os erros, o tempo e o custo das funções e o Storage (functions/analiseProjeto.js) */
export const lerAnaliseProjetoFirebase = () => chamarFuncaoFirebase('analiseProjeto', {})

/*
 * O freio de custo (functions/freioDeCusto.js): admin/freio, 1 leitura ao abrir.
 *   → { ativo, automatico, desde, motivo, limite, ultimo: { custo, orcamento, moeda, inicio, em } } | null
 */
export async function lerFreioDeCustoFirebase() {
  if (!firebaseConfigurado) return null
  const ctx = await obterContextoFirestore()
  if (!ctx) return null
  const { doc, getDoc } = ctx.firestore
  const snap = await getDoc(doc(ctx.db, 'admin', 'freio'))
  return snap.exists() ? snap.data() : {}
}

/* acao: 'ligar' | 'desligar' | 'endereco' | 'limite' (com limite, em R$; porDia: o limite do dia) */
export const mexerNoFreioDeCustoFirebase = (acao, limite, porDia = false) => chamarFuncaoFirebase('freioDeCustoAdmin', { acao, limite, porDia })
