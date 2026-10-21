/*
 Dublagem de uma obra (dublagens/{obra}): ler, gravar (um ator ou em lote),
 ficha da dublagem, fonte da wiki e situação da importação automática.
*/
import { nomeParaExibir } from '@/services/nomesLatinos'
import { normalizarFicha } from '@/utils/fichaDublagem'
import { REVISOES, limparFonte, montarGravacoesDublagem as montarGravacoes } from '@/utils/gravacoesDublagem'
import { firebaseConfigurado, obterContextoFirestore } from '../base.js'
import { juntarNoIndiceLocais } from '../pessoas.js'

// as regras das gravações moraram aqui; os outros serviços continuam importando daqui
export { REVISOES, chaveIndiceDublagem, idValidoDublagem, numeroPositivo } from '@/utils/gravacoesDublagem'

/* as gravações de uma dublagem (utils/gravacoesDublagem.js), com o nome latino do ator quando o TMDB tem */
export const montarGravacoesDublagem = (chave, entradas, obra, extras, opcoes = {}) =>
  montarGravacoes(chave, entradas, obra, extras, { nomeDoAtor: nomeParaExibir, ...opcoes })

/* ------------------------------------------------------------------
 * Dublagens — dublador brasileiro de cada ator, separado por obra.
 * Um documento por título: dublagens/{chave}  (ex.: "filme:603")
 *   { chave, atores: { [atorId]: { id, nome, foto, atualizadoEm } } }
 * `id` é o id do dublador no TMDB quando existir; dubladores cadastrados
 * manualmente ficam com id null.
 * ------------------------------------------------------------------ */
/*
 * Ficha da dublagem editada à mão (admin): { direcao, traducao, midia }.
 * Campo vazio apaga o valor. Grava só o mapa `ficha` do documento da obra.
 */
export async function salvarFichaDublagemFirebase(chave, ficha = {}) {
  if (!firebaseConfigurado || !chave) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, updateDoc, setDoc, deleteField } = contexto.firestore
  const limpa = normalizarFicha(ficha)
  const ref = doc(contexto.db, 'dublagens', String(chave))
  // substitui a ficha inteira (versões removidas somem); sem versões, apaga o campo
  try {
    await updateDoc(ref, { ficha: limpa.versoes.length ? limpa : deleteField() })
  } catch {
    if (limpa.versoes.length) await setDoc(ref, { chave: String(chave), ficha: limpa }, { merge: true })
  }
  return limpa
}

export async function carregarDublagensFirebase(chave) {
  const vazio = { atores: {}, fonte: null, autoImport: null, ficha: null, revisao: null }
  if (!firebaseConfigurado || !chave) return vazio

  const contexto = await obterContextoFirestore()
  if (!contexto) return vazio

  const { doc, getDoc } = contexto.firestore
  const snapshot = await getDoc(doc(contexto.db, 'dublagens', String(chave)))
  if (!snapshot.exists()) return vazio
  const dados = snapshot.data() || {}
  return {
    atores: dados.atores && typeof dados.atores === 'object' ? dados.atores : {},
    // links salvos antes da correção do endereço da wiki tinham um "/pt-br" que não existe
    fonte: dados.fonte?.url
      ? { nome: String(dados.fonte.nome || ''), url: String(dados.fonte.url).replace('dublagem.fandom.com/pt-br/', 'dublagem.fandom.com/') }
      : null,
    autoImport: dados.autoImport?.status
      ? { status: String(dados.autoImport.status), em: Number(dados.autoImport.em) || 0 }
      : null,
    ficha: dados.ficha && typeof dados.ficha === 'object' ? normalizarFicha(dados.ficha) : null,
    // conferida por você ou importada sozinha (lista "Para conferir" da Auditoria)
    revisao: REVISOES.includes(dados.revisao?.status) ? { status: dados.revisao.status, em: Number(dados.revisao.em) || 0 } : null,
  }
}

/* admin: tira a fonte da obra (desfazer a edição de um editor que pôs a fonte) */
export async function removerFonteDublagemFirebase(chave) {
  if (!firebaseConfigurado || !chave) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, updateDoc, deleteField } = contexto.firestore
  await updateDoc(doc(contexto.db, 'dublagens', String(chave)), { fonte: deleteField() })
  return true
}

/* Crédito da fonte dos dados de dublagem (ex.: página da Dublagem Wiki) */
export async function salvarFonteDublagemFirebase(chave, fonte) {
  if (!firebaseConfigurado || !chave || !fonte?.url) return false

  const contexto = await obterContextoFirestore()
  if (!contexto) return false

  const { doc, setDoc } = contexto.firestore
  await setDoc(
    doc(contexto.db, 'dublagens', String(chave)),
    {
      chave: String(chave),
      fonte: limparFonte(fonte, Date.now()),
    },
    { merge: true },
  )
  return true
}



/*
 * entradas: [{ ator: { id, nome, foto, personagem }, lista: [...], anteriores: [...] }]
 * extras:   { fonte?: { nome, url }, autoImport?: { status, pagina? }, ficha?: { versoes },
 *            versoesDaObra?: [...] }  — a ficha já gravada (não regrava; só dá o estúdio de cada versão ao índice)
 */
export async function salvarDublagensEmLoteFirebase(chave, entradas = [], obra = {}, extras = {}) {
  if (!firebaseConfigurado || !chave) return false

  const contexto = await obterContextoFirestore()
  if (!contexto) return false

  const { doc, writeBatch, deleteField } = contexto.firestore
  const { gravacoes, locais } = montarGravacoesDublagem(chave, entradas, obra, extras, { apagar: deleteField })

  // lotes de até 450 gravações (limite do Firestore é 500)
  for (let i = 0; i < gravacoes.length; i += 450) {
    const batch = writeBatch(contexto.db)
    for (const [caminho, valor] of gravacoes.slice(i, i + 450)) batch.set(doc(contexto.db, ...caminho.split('/')), valor, { merge: true })
    await batch.commit()
  }
  if (Object.keys(locais).length) juntarNoIndiceLocais(locais)
  return true
}


/* Um ator só (modal de cadastro manual) */
export async function salvarDublagemFirebase(chave, ator, lista = [], anteriores = [], obra = {}) {
  return salvarDublagensEmLoteFirebase(chave, [{ ator, lista, anteriores }], obra)
}

/*
 * Conferência (dublagens/{obra}.revisao): 'automatica' = importada sozinha, ainda não conferida;
 * 'conferida' = você viu a prévia ou marcou na aba Elenco. Sem o campo: cadastrada à mão.
 */
export async function marcarRevisaoFirebase(chave, status = 'conferida') {
  if (!firebaseConfigurado || !chave || !REVISOES.includes(status)) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'dublagens', String(chave)), { chave: String(chave), revisao: { status, em: Date.now() } }, { merge: true })
  return true
}

/* Auditoria → "Para conferir": as importadas sozinhas (50 por vez) e quantas são */
export async function listarParaConferirFirebase(limite = 50) {
  if (!firebaseConfigurado) return { itens: [], total: 0 }
  const contexto = await obterContextoFirestore()
  if (!contexto) return { itens: [], total: 0 }
  const { collection, getCount, getDocs, limit, query, where } = contexto.firestore
  const consulta = query(collection(contexto.db, 'dublagens'), where('revisao.status', '==', 'automatica'))
  const [snap, contagem] = await Promise.all([getDocs(query(consulta, limit(limite))), getCount(consulta)])
  return {
    total: contagem.data().count,
    itens: snap.docs.map((d) => {
      const dados = d.data() || {}
      const [tipo, id] = String(dados.chave || d.id).split(':')
      return {
        chave: String(dados.chave || d.id), tipo, id: Number(id) || id,
        pagina: dados.fonte?.titulo || null,
        vozes: Object.values(dados.atores || {}).filter((a) => a?.lista?.length).length,
        em: Number(dados.revisao?.em) || 0,
      }
    }),
  }
}

/* Marca a tentativa de importação automática sem mexer nos dubladores */
export async function marcarAutoImportFirebase(chave, status, pagina = null) {
  if (!firebaseConfigurado || !chave) return false

  const contexto = await obterContextoFirestore()
  if (!contexto) return false

  const { doc, setDoc } = contexto.firestore
  await setDoc(
    doc(contexto.db, 'dublagens', String(chave)),
    { chave: String(chave), autoImport: { status: String(status), pagina: pagina ? String(pagina).slice(0, 300) : null, em: Date.now() } },
    { merge: true },
  )
  return true
}
