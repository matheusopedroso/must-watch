/*
 Exclusões (admin): apagar a dublagem de uma obra, desligar do TMDB e excluir dublador.
*/
import { dubladorExpandido, partesDoIndice } from '@/utils/indiceCompacto' // o que a compactação de domingo tirou volta
import { idLocalDe } from '@/utils/pessoaLocal'
import { naoEhNomeDePessoa } from '@/utils/nomeDePessoa'
import { lerIndiceDoDublador, rotearParaAsPartes } from '../indiceDoDublador.js'
import { firebaseConfigurado, obterContextoFirestore } from '../base.js'
import { tirarDoIndiceLocais } from '../pessoas.js'
import { transferirDublagensFirebase } from './dubladores.js'
import { chaveIndiceDublagem, idValidoDublagem } from './obra.js'

/* ------------------------------------------------------------------
 * Exclusões (admin)
 * ------------------------------------------------------------------ */
export const chaveDoDublador = (d) => (idValidoDublagem(d?.id) ? String(idValidoDublagem(d.id)) : (d?.local || (d?.nome ? idLocalDe(d.nome) : null)))

/*
 * Grava em lotes respeitando os dois limites do Firestore por commit: 500 escritas e
 * ~10 MB de requisição. Documentos de dublagem são grandes (listas inteiras de atores),
 * então o lote fecha por tamanho estimado (4 MB, com folga) antes de chegar a 450 escritas.
 */
const LIMITE_ESCRITAS = 450
const LIMITE_BYTES = 4 * 1024 * 1024
const tamanhoEstimado = (valor) => {
  try { return JSON.stringify(valor ?? null).length * 2 } catch { return 2048 }
}

async function gravarEmLotes(contexto, gravacoesAntes) {
  const { doc, writeBatch } = contexto.firestore
  // as obras de quem é dividido em partes vão para a parte certa (indiceDoDublador.js; sem ninguém dividido, igual)
  const roteadas = await rotearParaAsPartes(contexto, gravacoesAntes.map(([ref, valor, apagar]) => [ref.path, valor, apagar, ref]))
  const gravacoes = roteadas.map(([caminho, valor, apagar, ref]) => [ref?.path === caminho ? ref : doc(contexto.db, ...caminho.split('/')), valor, apagar])
  let batch = writeBatch(contexto.db)
  let escritas = 0
  let bytes = 0
  const enviar = async () => {
    if (!escritas) return
    await batch.commit()
    batch = writeBatch(contexto.db)
    escritas = 0
    bytes = 0
  }
  for (const [ref, valor, apagar] of gravacoes) {
    const tamanho = apagar ? 256 : tamanhoEstimado(valor)
    if (escritas && (escritas >= LIMITE_ESCRITAS || bytes + tamanho > LIMITE_BYTES)) await enviar()
    if (apagar) batch.delete(ref)
    else batch.set(ref, valor, { merge: true })
    escritas++
    bytes += tamanho
  }
  await enviar()
}

/* apagar o índice de um dublador: o principal e, se dividido, cada parte → [[ref, null, true]] */
function apagarDublador(contexto, id, partes = 0) {
  const { doc } = contexto.firestore
  return [
    ...Array.from({ length: partes }, (_, n) => [doc(contexto.db, 'dubladores', String(id), 'partes', String(n)), null, true]),
    [doc(contexto.db, 'dubladores', String(id)), null, true],
  ]
}

/*
 * Dubladores que ficaram sem nenhuma obra somem do índice (e da busca, se forem
 * pessoas do app). O complemento pessoas/{id} é mantido (foto/biografia à mão).
 */
async function limparOrfaos(contexto, ids) {
  const { doc, deleteField } = contexto.firestore
  // o índice INTEIRO: o dividido em partes tem o principal sem obras e não é órfão (indiceDoDublador.js)
  const lidos = await Promise.all([...ids].map(async (id) => ({ id, dados: await lerIndiceDoDublador(contexto, id) })))
  // quem ainda tem "outras vozes" em alguma obra (vozesAdicionais) continua com a página
  const orfaos = lidos
    .filter(({ dados }) => dados && !Object.keys(dados.obras || {}).length && !Object.keys(dados.vozesAdicionais || {}).length)
    .map(({ id }) => id)
  if (!orfaos.length) return []
  // o dividido em partes sai inteiro: o principal e cada parte (no mesmo lote; o gatilho das partes tira os vínculos)
  const partesDe = new Map(lidos.map(({ id, dados }) => [id, partesDoIndice(dados)]))
  const gravacoes = orfaos.flatMap((id) => apagarDublador(contexto, id, partesDe.get(id)))
  const locais = orfaos.filter((id) => id.startsWith('mw-'))
  if (locais.length) {
    gravacoes.push([doc(contexto.db, 'indices', 'pessoasLocais'), {
      pessoas: Object.fromEntries(locais.map((id) => [id, deleteField()])), atualizadoEm: Date.now(),
    }])
  }
  await gravarEmLotes(contexto, gravacoes)
  tirarDoIndiceLocais(locais)
  return orfaos
}

/*
 * Apaga toda a dublagem de uma obra: listas, fonte e índices (dubladores, atoresDublados).
 * Marca autoImport 'apagado' para a importação automática não refazer.
 * Devolve { atores, orfaos } ou null.
 */
export async function apagarDublagemObraFirebase(chave) {
  if (!firebaseConfigurado || !chave) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, getDoc, deleteField } = contexto.firestore

  const snap = await getDoc(doc(contexto.db, 'dublagens', String(chave)))
  const atores = snap.exists() ? snap.data()?.atores || {} : {}
  const vozes = snap.exists() && Array.isArray(snap.data()?.vozesAdicionais) ? snap.data().vozesAdicionais : []
  const agora = Date.now()
  const docObra = {
    chave: String(chave),
    atores: Object.fromEntries(Object.keys(atores).map((id) => [id, deleteField()])),
    fonte: deleteField(),
    ficha: deleteField(),
    vozesAdicionais: deleteField(),
    revisao: deleteField(), // sem dublagem, nada a conferir
    autoImport: { status: 'apagado', pagina: null, em: agora },
  }
  const gravacoes = [[doc(contexto.db, 'dublagens', String(chave)), docObra]]
  const tocados = new Set()
  for (const [atorId, valor] of Object.entries(atores)) {
    const ci = chaveIndiceDublagem(chave, atorId)
    for (const d of Array.isArray(valor?.lista) ? valor.lista : []) {
      const id = chaveDoDublador(d)
      if (!id || tocados.has(`${id}|${ci}`)) continue
      tocados.add(`${id}|${ci}`)
      gravacoes.push([doc(contexto.db, 'dubladores', id), { obras: { [ci]: deleteField() } }])
    }
    gravacoes.push([doc(contexto.db, 'atoresDublados', String(atorId)), { obras: { [String(chave)]: deleteField() } }])
  }
  // vozes adicionais: a obra sai da página de cada um (dubladores/{id}.vozesAdicionais)
  for (const v of vozes) {
    const id = chaveDoDublador(v)
    if (!id || tocados.has(`${id}|vozes`)) continue
    tocados.add(`${id}|vozes`)
    gravacoes.push([doc(contexto.db, 'dubladores', id), { vozesAdicionais: { [String(chave)]: deleteField() } }])
  }
  await gravarEmLotes(contexto, gravacoes)
  const orfaos = await limparOrfaos(contexto, new Set([...tocados].map((t) => t.split('|')[0])))
  return { atores: Object.keys(atores).length, orfaos }
}

/*
 * "Não é dublador" (admin): a importação ligou o nome de um dublador a um ator do TMDB
 * homônimo. Todas as dublagens desse ator passam para uma pessoa do app (sem TMDB) com o
 * mesmo nome — o dublador de verdade — e o índice dele como dublador é apagado.
 * Quem chama também deve desativar a pessoa, para a importação não ligar de novo.
 * Devolve { transferidas, atores, obras, destinoId } ou null.
 */
export async function desligarDubladorDoTmdbFirebase(pessoaId, nome) {
  const origem = String(Number(pessoaId))
  const nomeLimpo = String(nome || '').trim()
  if (!firebaseConfigurado || !/^\d+$/.test(origem) || origem === '0' || !nomeLimpo) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const bruto = await lerIndiceDoDublador(contexto, origem) // inteiro (com as partes, se dividido)
  const dados = bruto ? dubladorExpandido(bruto) : {}
  const chaves = Object.keys(dados.obras || {})
  const destino = { nome: nomeLimpo, local: idLocalDe(nomeLimpo) }
  // as vozes adicionais vão junto (todas): senão ficariam no ator do TMDB que não é dublador
  const temVozes = Object.keys(dados.vozesAdicionais || {}).length > 0
  const r = chaves.length || temVozes ? await transferirDublagensFirebase(origem, destino, chaves, true) : { transferidas: 0, vozes: 0, atores: [], obras: [] }
  await limparOrfaos(contexto, new Set([origem]))
  return { ...r, destinoId: destino.local }
}

/*
 * Exclui um dublador de todas as obras (ex.: pessoa inventada pela importação).
 * Lê o índice dele, tira-o das listas de cada obra e apaga o índice.
 * Marcador que entrou como dublador ("Por confirmar", "Por identificar"… — utils/nomeDePessoa.js): o
 * ator que fica sem ninguém ganha a marca porIdentificar da obra, como a importação faz hoje — a
 * página do título continua mostrando "sem dublador identificado", só o card falso some.
 * Devolve { obras } ou null.
 */
export async function excluirDubladorFirebase(dubladorId) {
  const id = String(dubladorId || '')
  if (!firebaseConfigurado || !id) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, getDoc, deleteField } = contexto.firestore

  const indice = await lerIndiceDoDublador(contexto, id) // inteiro (com as partes, se dividido)
  const entradas = Object.values(indice ? dubladorExpandido(indice)?.obras || {} : {})
  const ehMarcador = Boolean(indice) && naoEhNomeDePessoa(indice?.nome)
  const porObra = new Map() // chave -> Set(atorId)
  for (const e of entradas) {
    if (!e?.chave || !e?.atorId) continue
    if (!porObra.has(e.chave)) porObra.set(e.chave, new Set())
    porObra.get(e.chave).add(String(e.atorId))
  }
  // obras em que fez "outras vozes": sai da lista de vozes adicionais de cada uma
  const comVozes = new Set(Object.keys(indice?.vozesAdicionais || {}))
  for (const c of comVozes) if (!porObra.has(c)) porObra.set(c, new Set())

  const snaps = await Promise.all([...porObra.keys()].map((c) => getDoc(doc(contexto.db, 'dublagens', String(c)))))
  const gravacoes = []
  snaps.forEach((snap, i) => {
    const chave = [...porObra.keys()][i]
    const atores = snap.exists() ? snap.data()?.atores || {} : {}
    const mudancas = {}
    const marcas = {}
    for (const atorId of porObra.get(chave)) {
      const lista = Array.isArray(atores[atorId]?.lista) ? atores[atorId].lista : []
      const nova = lista.filter((d) => chaveDoDublador(d) !== id)
      if (nova.length === lista.length) continue
      mudancas[atorId] = nova.length ? { lista: nova, atualizadoEm: Date.now() } : deleteField()
      if (!nova.length && ehMarcador) marcas[atorId] = true
      gravacoes.push([doc(contexto.db, 'atoresDublados', atorId), {
        obras: { [String(chave)]: nova.length ? { lista: nova, atualizadoEm: Date.now() } : deleteField() },
      }])
    }
    const valorObra = Object.keys(mudancas).length
      ? { chave: String(chave), atores: mudancas, ...(Object.keys(marcas).length ? { porIdentificar: marcas } : {}) }
      : null
    const vozesObra = comVozes.has(chave) && Array.isArray(snap.data?.()?.vozesAdicionais) ? snap.data().vozesAdicionais : null
    const vozesFicam = vozesObra ? vozesObra.filter((v) => chaveDoDublador(v) !== id) : null
    if (vozesFicam && vozesFicam.length !== vozesObra.length) {
      gravacoes.push([doc(contexto.db, 'dublagens', String(chave)), { ...(valorObra || { chave: String(chave) }), vozesAdicionais: vozesFicam.length ? vozesFicam : deleteField() }])
    } else if (valorObra) gravacoes.push([doc(contexto.db, 'dublagens', String(chave)), valorObra])
  })
  gravacoes.push(...apagarDublador(contexto, id, partesDoIndice(indice)))
  if (id.startsWith('mw-')) {
    gravacoes.push([doc(contexto.db, 'indices', 'pessoasLocais'), { pessoas: { [id]: deleteField() }, atualizadoEm: Date.now() }])
  }
  await gravarEmLotes(contexto, gravacoes)
  if (id.startsWith('mw-')) tirarDoIndiceLocais([id])
  return { obras: [...porObra.keys()], porIdentificar: ehMarcador }
}
