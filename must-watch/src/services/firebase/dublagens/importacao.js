/*
 Importação e manutenção (admin): páginas já importadas, fila de obras e progresso
 da importação em lote. (A cobertura da base é calculada no servidor: indices/cobertura.)
*/
import { firebaseConfigurado, obterContextoFirestore } from '../base.js'
import { numeroPositivo } from './obra.js'

/*
 * Páginas da wiki que já viraram dublagem. Usado pela importação em lote para
 * pular o que já foi feito sem abrir cada página.
 *   pageids: procura primeiro pelo número fixo da página (acha mesmo se ela foi renomeada)
 *   urls:    para importações antigas, gravadas antes do pageid (só as que sobraram)
 * Devolve { pageids: Set<number>, urls: Set<string> } — consultas de até 30.
 */
export async function paginasJaImportadasFirebase({ pageids = [], urls = [] } = {}) {
  const achadas = { pageids: new Set(), urls: new Set() }
  const ids = [...new Set(pageids.map(numeroPositivo).filter(Boolean))]
  const links = [...new Set(urls.filter(Boolean))]
  if (!firebaseConfigurado || (!ids.length && !links.length)) return achadas
  const contexto = await obterContextoFirestore()
  if (!contexto) return achadas
  const { collection, getDocs, query, where } = contexto.firestore
  const consultar = async (campo, valores, guardar) => {
    for (let i = 0; i < valores.length; i += 30) {
      const snap = await getDocs(query(collection(contexto.db, 'dublagens'), where(campo, 'in', valores.slice(i, i + 30))))
      snap.forEach((d) => guardar(d.data()?.fonte || {}))
    }
  }
  await consultar('fonte.pageid', ids, (f) => { if (f.pageid) achadas.pageids.add(f.pageid); if (f.url) achadas.urls.add(f.url) })
  const restantes = links.filter((u) => !achadas.urls.has(u))
  await consultar('fonte.url', restantes, (f) => { if (f.url) achadas.urls.add(f.url) })
  return achadas
}

/*
 * Quais destas obras já têm dublagem cadastrada (para a fila do admin).
 * Lê só os documentos pedidos: consultas por id em grupos de 30.
 * Devolve Set de chaves que têm pelo menos um dublador.
 */
export async function obrasComDublagemFirebase(chaves = []) {
  const unicas = [...new Set(chaves.filter(Boolean).map(String))]
  const com = new Set()
  if (!firebaseConfigurado || !unicas.length) return com
  const contexto = await obterContextoFirestore()
  if (!contexto) return com
  const { collection, getDocs, query, where, documentId } = contexto.firestore
  for (let i = 0; i < unicas.length; i += 30) {
    const grupo = unicas.slice(i, i + 30)
    const snap = await getDocs(query(collection(contexto.db, 'dublagens'), where(documentId(), 'in', grupo)))
    snap.forEach((d) => {
      const atores = d.data()?.atores || {}
      if (Object.values(atores).some((v) => Array.isArray(v?.lista) && v.lista.length)) com.add(d.id)
    })
  }
  return com
}

/*
 * Progresso da importação em lote (indices/importacaoLote), por categoria:
 *   categorias: { 'Filmes': { continuar, ultima, terminou, totais, em } }
 * O navegador guarda o mesmo, mas se o localStorage for apagado a importação
 * continua daqui — sem refazer milhares de páginas.
 */
export async function carregarProgressoLoteFirebase(categoria) {
  if (!firebaseConfigurado || !categoria) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'indices', 'importacaoLote'))
  return snap.exists() ? snap.data()?.categorias?.[categoria] || null : null
}

/* o progresso de todas as categorias (a lista com ✓ das concluídas): o mesmo documento, 1 leitura */
export async function carregarProgressosLoteFirebase() {
  if (!firebaseConfigurado) return {}
  const contexto = await obterContextoFirestore()
  if (!contexto) return {}
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'indices', 'importacaoLote'))
  return snap.exists() ? snap.data()?.categorias || {} : {}
}

export async function salvarProgressoLoteFirebase(categoria, progresso) {
  if (!firebaseConfigurado || !categoria) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'indices', 'importacaoLote'), {
    categorias: {
      [categoria]: {
        continuar: progresso.continuar || null,
        ultima: String(progresso.ultima || '').slice(0, 300),
        terminou: Boolean(progresso.terminou),
        totais: progresso.totais || {},
        em: Date.now(),
      },
    },
  }, { merge: true })
  return true
}
