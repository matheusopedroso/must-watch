/*
 * O tema do app ajustado pelo admin (utils/temas.js): indices/tema = { modo, tema?, ate?, em, especiais? }.
 * `especiais` ({ temaId: slug }) é das páginas especiais (services/firebase/especiais.js): salvar o
 * ajuste não mexe nele.
 * Público (o visitante também vê o tema); só o admin grava. Lido no máximo a cada 6 h (stores/tema.js).
 */
import { obterContextoFirestore } from './base.js'
import { lerIndiceAberto } from './indicesAbertos.js'

const caminho = (contexto) => contexto.firestore.doc(contexto.db, 'indices', 'tema')

/* → { modo, tema, ate, em } | null — pela borda ou 1 leitura */
export async function lerAjusteTemaFirebase() {
  // índice aberto: pela borda (até 1 h de atraso para o visitante) e, sem ela, 1 leitura
  return lerIndiceAberto('tema')
}

/* admin: grava o ajuste (modo 'auto' = deixar o calendário mandar) — 1 gravação, só os campos dele */
export async function salvarAjusteTemaFirebase({ modo, tema = null, ate = null }) {
  const contexto = await obterContextoFirestore()
  if (!contexto) throw new Error('Sem conexão com o banco.')
  const ajuste = { modo, tema: modo === 'forcar' ? tema : null, ate: modo === 'auto' ? null : (ate || null), em: Date.now() }
  await contexto.firestore.setDoc(caminho(contexto), ajuste, { mergeFields: Object.keys(ajuste) })
  return ajuste
}
