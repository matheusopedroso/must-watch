/*
 Importação e manutenção (admin): páginas já importadas, origem dos vínculos
 antigos, cobertura, fila de obras e progresso da importação em lote.
*/
import { firebaseConfigurado, obterContextoFirestore } from '../base.js'
import { chaveDoDublador } from './exclusoes.js'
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
 * Vínculos antigos (de antes do campo `origem`): marca 'wiki' quando a obra tem fonte
 * da Dublagem Wiki e 'manual' quando não tem. É uma estimativa: numa obra importada,
 * algo adicionado à mão depois também vira 'wiki'.
 * Grava só em dublagens/{obra} (a fonte de verdade); os índices recebem a origem na
 * próxima vez que a obra for salva — gravar neles aqui poderia criar entradas soltas.
 * simular=true só conta (1 leitura da coleção dublagens). Devolve { obras, wiki, manual }.
 */
export async function marcarOrigemVinculosAntigosFirebase({ simular = true } = {}) {
  if (!firebaseConfigurado) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { collection, getDocs, doc } = contexto.firestore
  const snap = await getDocs(collection(contexto.db, 'dublagens'))
  const totais = { obras: 0, wiki: 0, manual: 0 }
  const gravacoes = []

  for (const d of snap.docs) {
    const dados = d.data() || {}
    const chave = String(dados.chave || d.id)
    const origem = /fandom\.com|wikia/i.test(String(dados.fonte?.url || '')) ? 'wiki' : 'manual'
    const novosAtores = {}
    for (const [atorId, valor] of Object.entries(dados.atores || {})) {
      const lista = Array.isArray(valor?.lista) ? valor.lista : []
      if (!lista.some((x) => !x?.origem)) continue
      const nova = lista.map((x) => (x?.origem ? x : { ...x, origem }))
      novosAtores[atorId] = { ...valor, lista: nova }
      totais[origem] += lista.filter((x) => !x?.origem).length
    }
    if (!Object.keys(novosAtores).length) continue
    totais.obras++
    gravacoes.push([doc(contexto.db, 'dublagens', d.id), { chave, atores: novosAtores }])
  }

  if (!simular && gravacoes.length) totais.falhas = await gravarTolerante(contexto, gravacoes)
  return totais
}

/*
 * Lotes pequenos; se um lote falhar, regrava um a um para achar o documento com
 * problema, pular só ele e seguir. Devolve [{ id, erro }] dos que não gravaram.
 */
async function gravarTolerante(contexto, gravacoes, tamanhoLote = 25) {
  const { writeBatch } = contexto.firestore
  const falhas = []
  const gravar = async (itens) => {
    const batch = writeBatch(contexto.db)
    for (const [ref, valor] of itens) batch.set(ref, valor, { merge: true })
    await batch.commit()
  }
  for (let i = 0; i < gravacoes.length; i += tamanhoLote) {
    const lote = gravacoes.slice(i, i + tamanhoLote)
    try {
      await gravar(lote)
    } catch {
      for (const item of lote) {
        try {
          await gravar([item])
        } catch (erro) {
          falhas.push({ id: item[0].id, erro: String(erro?.message || erro).slice(0, 300) })
          console.warn('[Must Watch] Não foi possível marcar a origem em', item[0].id, erro)
        }
      }
    }
  }
  return falhas
}

/*
 * Cobertura da base de dublagem (admin): 1 leitura da coleção dublagens.
 * { obras, filmes, series, obrasWiki, vinculos, comEstudio, porOrigem: { manual, ficha, sugestao, wiki, sem }, dubladores }
 */
export async function coberturaDublagemFirebase() {
  if (!firebaseConfigurado) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { collection, getDocs } = contexto.firestore
  const snap = await getDocs(collection(contexto.db, 'dublagens'))
  const r = { obras: 0, filmes: 0, series: 0, obrasWiki: 0, vinculos: 0, comEstudio: 0, porOrigem: { manual: 0, ficha: 0, sugestao: 0, wiki: 0, sem: 0 } }
  const pessoas = new Set()
  for (const d of snap.docs) {
    const dados = d.data() || {}
    let temVinculo = false
    for (const valor of Object.values(dados.atores || {})) {
      for (const x of Array.isArray(valor?.lista) ? valor.lista : []) {
        temVinculo = true
        r.vinculos++
        if (x?.estudio) r.comEstudio++
        r.porOrigem[x?.origem && r.porOrigem[x.origem] !== undefined ? x.origem : 'sem']++
        const id = chaveDoDublador(x)
        if (id) pessoas.add(id)
      }
    }
    if (!temVinculo) continue
    r.obras++
    if (/fandom\.com|wikia/i.test(String(dados.fonte?.url || ''))) r.obrasWiki++
    if (String(dados.chave || d.id).startsWith('serie')) r.series++
    else r.filmes++
  }
  r.dubladores = pessoas.size
  return r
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
