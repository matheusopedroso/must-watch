/*
 * Pendências da importação (só o admin): as linhas sem ator no elenco do TMDB, guardadas para a
 * rotina diária resolver (functions/pendencias.js). Regras em utils/pendenciasDublagem.js.
 *   pendencias/{chave}  → os itens com os dubladores prontos
 *   indices/pendencias  → a lista das obras (1 documento: o Admin e a rotina leem só ele)
 * Cada mudança grava os dois numa transação, para o índice nunca ficar diferente das obras.
 */
import { aplicarNoIndicePendencias, juntarPendencias, lerIndicePendencias } from '@/utils/pendenciasDublagem'
import { firebaseConfigurado, obterContextoFirestore } from '../base.js'

const obraDe = (midia = {}) => ({
  tipo: midia.tipo === 'serie' ? 'serie' : 'filme',
  id: Number(midia.id) || null,
  titulo: String(midia.titulo || '').slice(0, 200),
  ano: midia.ano ? String(midia.ano).slice(0, 4) : null,
  poster: midia.poster || null,
})

/*
 * Guarda as linhas novas (`novos`, de pendenciaDaLinha) e tira as que resolveram (`resolvidos`:
 * ids). → o total de itens pendentes da obra, ou null sem Firebase.
 */
export async function guardarPendenciasFirebase(midia, novos = [], resolvidos = []) {
  const chave = midia?.chave
  if (!firebaseConfigurado || !chave || (!novos.length && !resolvidos.length)) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, runTransaction } = contexto.firestore
  const refObra = doc(contexto.db, 'pendencias', String(chave))
  const refIndice = doc(contexto.db, 'indices', 'pendencias')
  return runTransaction(contexto.db, async (t) => {
    const [snapObra, snapIndice] = await Promise.all([t.get(refObra), t.get(refIndice)])
    const atuais = snapObra.exists() ? snapObra.data().itens || [] : []
    const itens = juntarPendencias(atuais, novos, resolvidos)
    // nada mudou (reimportou sem linha pendente, e não havia nada guardado): não grava
    if (!snapObra.exists() && !itens.length) return 0
    const obra = obraDe(midia)
    if (itens.length) t.set(refObra, { chave: String(chave), obra, itens, atualizadoEm: Date.now() })
    else t.delete(refObra)
    t.set(refIndice, aplicarNoIndicePendencias(snapIndice.exists() ? snapIndice.data() : null, [{ chave, obra, itens }]))
    return itens.length
  })
}

/*
 * O ator que o admin escolheu à mão para uma linha que não casou (prévia da importação), para a
 * próxima importação da mesma obra lembrar: dublagens/{obra}.escolhas { [idDaPendencia]: atorId }.
 */
export async function lerEscolhasFirebase(chave) {
  if (!firebaseConfigurado || !chave) return {}
  const contexto = await obterContextoFirestore()
  if (!contexto) return {}
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'dublagens', String(chave)))
  const escolhas = snap.exists() ? snap.data()?.escolhas : null
  return escolhas && typeof escolhas === 'object' ? escolhas : {}
}

/* grava depois da importação (a obra já existe: o merge mantém a chave e os atores) */
export async function lembrarEscolhasFirebase(chave, mapa = {}) {
  if (!firebaseConfigurado || !chave || !Object.keys(mapa).length) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'dublagens', String(chave)), { escolhas: mapa }, { merge: true })
  return true
}

/* a lista do Admin: { [chave]: { titulo, tipo, id, ano, desde, conferidoEm, itens } } (1 leitura) */
export async function lerIndicePendenciasFirebase() {
  if (!firebaseConfigurado) return {}
  const contexto = await obterContextoFirestore()
  if (!contexto) return {}
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'indices', 'pendencias'))
  return snap.exists() ? lerIndicePendencias(snap.data()) : {}
}

/* os itens de uma obra, com os dubladores (para confirmar uma sugestão) */
export async function lerPendenciasDaObraFirebase(chave) {
  if (!firebaseConfigurado || !chave) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'pendencias', String(chave)))
  return snap.exists() ? snap.data() : null
}
