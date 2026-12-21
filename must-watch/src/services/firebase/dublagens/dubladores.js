/*
 Dubladores: dubladores de um ator, sincronização com o TMDB, transferência
 de vínculos e perfil/dublagens de um dublador.
*/
import { idLocalDe } from '@/utils/pessoaLocal'
import { firebaseConfigurado, obterContextoFirestore } from '../base.js'
import { lerDocumentoAberto } from '../indicesAbertos.js'
import { juntarNoIndiceLocais } from '../pessoas.js'
import { idValidoDublagem } from './obra.js'
import { dubladorExpandido, entradaDoIndice, entradaParaGravar, juntarPartes, partesDoIndice } from '@/utils/indiceCompacto'
import { lerIndiceDoDublador, partesDoDublador, rotearParaAsPartes } from '../indiceDoDublador.js'
import { lerPartesDoDubladorPelaBorda } from '@/services/borda'
import { trocarPessoaNasVozes } from '@/utils/vozesAdicionais'
import { lerVozOficial } from '@/utils/vozOficial'

export async function carregarDubladoresDoAtorFirebase(atorId) {
  if (!firebaseConfigurado || !atorId) return []

  // página aberta: pela borda (1 h) e, sem ela, 1 leitura (services/firebase/indicesAbertos.js)
  const dados = await lerDocumentoAberto('atoresDublados', atorId)
  const obras = dados?.obras
  if (!obras || typeof obras !== 'object') return []
  return Object.values(obras)
    .filter((o) => o?.chave && Array.isArray(o.lista) && o.lista.length)
    .sort((a, b) => String(b.ano || '').localeCompare(String(a.ano || '')))
}

/*
 * Sincroniza o nome e a foto de uma pessoa nos registros de dublagem.
 * Nome e foto ficam copiados nos registros (para as telas não precisarem
 * consultar o TMDB); quando a pessoa é corrigida no TMDB, isto atualiza as cópias:
 *   - como dublador: dubladores/{id}, a lista da obra em dublagens/{obra}
 *     e a lista em atoresDublados/{ator}
 *   - como ator dublado: atoresDublados/{id} e a entrada da obra em dubladores/{d}
 * Devolve a quantidade de documentos atualizados.
 */
export async function sincronizarPessoaFirebase(pessoaId, { nome, foto }) {
  const id = Number(pessoaId)
  if (!firebaseConfigurado || !id || !nome) return 0

  const contexto = await obterContextoFirestore()
  if (!contexto) return 0

  const { doc, getDoc } = contexto.firestore
  const db = contexto.db
  const nomeLimpo = String(nome).slice(0, 120)
  const fotoLimpa = foto ? String(foto).slice(0, 300) : null
  const atualizarNaLista = (lista) =>
    (Array.isArray(lista) ? lista : []).map((d) => (Number(d?.id) === id ? { ...d, nome: nomeLimpo, foto: fotoLimpa } : d))

  const gravacoes = new Map() // caminho -> [ref, valor]; um documento por gravação
  const juntar = (colecao, docId, valor) => {
    const caminho = `${colecao}/${docId}`
    const atual = gravacoes.get(caminho)
    if (!atual) { gravacoes.set(caminho, [doc(db, colecao, String(docId)), valor]); return }
    // mescla mapas aninhados (obras / atores) de gravações no mesmo documento
    for (const [k, v] of Object.entries(valor)) {
      atual[1][k] = v && typeof v === 'object' && !Array.isArray(v) && atual[1][k] && typeof atual[1][k] === 'object'
        ? { ...atual[1][k], ...v }
        : v
    }
  }
  // cada documento uma vez só (a mesma obra pode ter a dublagem de um ator e vozes adicionais)
  const lidos = new Map()
  const lerDoc = async (colecao, docId) => {
    const caminho = `${colecao}/${docId}`
    if (!lidos.has(caminho)) {
      if (colecao === 'dubladores') {
        // o índice inteiro (com as partes, se dividido) e na forma de sempre (o que a compactação tirou volta)
        const dados = await lerIndiceDoDublador(contexto, docId)
        lidos.set(caminho, dados ? dubladorExpandido(dados) : null)
      } else {
        const snap = await getDoc(doc(db, colecao, String(docId)))
        lidos.set(caminho, snap.exists() ? snap.data() || {} : null)
      }
    }
    return lidos.get(caminho)
  }

  // 1) como dublador
  const comoDublador = await lerDoc('dubladores', id)
  if (comoDublador) {
    juntar('dubladores', id, { id, nome: nomeLimpo, ...(fotoLimpa ? { foto: fotoLimpa } : {}) }) // a foto fica no documento
    for (const entrada of Object.values(comoDublador.obras || {})) {
      if (!entrada?.chave || !entrada?.atorId) continue
      const obra = await lerDoc('dublagens', entrada.chave)
      const lista = obra?.atores?.[String(entrada.atorId)]?.lista
      if (Array.isArray(lista)) {
        juntar('dublagens', entrada.chave, {
          chave: String(entrada.chave),
          atores: { [String(entrada.atorId)]: { lista: atualizarNaLista(lista) } },
        })
      }
      const ator = await lerDoc('atoresDublados', entrada.atorId)
      const listaAtor = ator?.obras?.[String(entrada.chave)]?.lista
      if (Array.isArray(listaAtor)) {
        juntar('atoresDublados', entrada.atorId, {
          obras: { [String(entrada.chave)]: { lista: atualizarNaLista(listaAtor) } },
        })
      }
    }
  }

  // 2) como ator dublado
  const comoAtor = await lerDoc('atoresDublados', id)
  if (comoAtor) {
    juntar('atoresDublados', id, { id, nome: nomeLimpo })
    for (const obra of Object.values(comoAtor.obras || {})) {
      for (const d of obra?.lista || []) {
        const dubladorId = Number(d?.id)
        if (!dubladorId || !obra.chave) continue
        juntar('dubladores', dubladorId, {
          obras: { [`${obra.chave}|${id}`]: { atorNome: nomeLimpo, atorFoto: fotoLimpa } },
        })
      }
    }
  }

  const lista = await gravarComPartes(contexto, gravacoes)
  return lista.length
}

/*
 * Grava o Map(caminho → [ref, valor]) em lotes de 450 (set com merge), com as obras de quem é dividido em
 * partes na parte certa (indiceDoDublador.js → rotearParaAsPartes; sem ninguém dividido, igual a antes).
 * → a lista gravada [[ref, valor]]
 */
async function gravarComPartes(contexto, gravacoes) {
  const { doc, writeBatch } = contexto.firestore
  const roteadas = await rotearParaAsPartes(contexto, [...gravacoes].map(([caminho, [, valor]]) => [caminho, valor]))
  const lista = roteadas.map(([caminho, valor]) => [gravacoes.get(caminho)?.[0] || doc(contexto.db, ...caminho.split('/')), valor])
  for (let i = 0; i < lista.length; i += 450) {
    const batch = writeBatch(contexto.db)
    for (const [ref, valor] of lista.slice(i, i + 450)) batch.set(ref, valor, { merge: true })
    await batch.commit()
  }
  return lista
}

/*
 * Transfere dublagens de uma pessoa (origem) para outra (destino), em lote.
 * Uso típico: a importação ligou um homônimo errado em várias obras.
 * chavesIndice: ["<obra>|<atorId>", ...] — entradas de dubladores/{origem}.obras a transferir (true = todas:
 *   o "Consertar nomes" junta o cadastro inteiro).
 * Em cada obra a pessoa é trocada na lista do ator, mantendo estúdio e temporadas;
 * se o destino já estava na lista, as duas entradas viram uma só.
 * chavesVozes: as obras em que a origem fez VOZES ADICIONAIS (dubladores/{origem}.vozesAdicionais)
 * a levar junto — lista de chaves, ou `true` para todas ("Juntar com…", "Não é dublador").
 * Devolve { transferidas, vozes, atores: [atorId], obras: [chave] }.
 */
export async function transferirDublagensFirebase(origemId, destino, chavesIndice = [], chavesVozes = []) {
  // origem pode ser um id do TMDB ou um id local ("mw-nome", pessoa sem TMDB)
  const origem = /^\d+$/.test(String(origemId)) ? String(Number(origemId)) : String(origemId || '')
  const destinoId = idValidoDublagem(destino?.id) ? String(idValidoDublagem(destino.id)) : (destino?.local || idLocalDe(destino?.nome || ''))
  const vazio = { transferidas: 0, vozes: 0, atores: [], obras: [] }
  if (!firebaseConfigurado || !origem || !destinoId || origem === String(destinoId) || !destino?.nome) return vazio
  const ehOrigem = (d) => (d?.id ? String(Number(d.id)) === origem : (d?.local || idLocalDe(d?.nome || '')) === origem)
  const ehDestino = (d) => (d?.id ? String(Number(d.id)) === String(destinoId) : (d?.local || idLocalDe(d?.nome || '')) === String(destinoId))

  const contexto = await obterContextoFirestore()
  if (!contexto) return vazio

  const { doc, getDoc, deleteField } = contexto.firestore
  const db = contexto.db
  const nomeDestino = String(destino.nome).slice(0, 120)
  const fotoDestino = destino.foto ? String(destino.foto).slice(0, 300) : null
  const destinoLocal = !idValidoDublagem(destino?.id) ? String(destinoId) : null
  // cada documento uma vez só (a mesma obra pode ter a dublagem de um ator e vozes adicionais)
  const lidos = new Map()
  const lerDoc = async (colecao, docId) => {
    const caminho = `${colecao}/${docId}`
    if (!lidos.has(caminho)) {
      if (colecao === 'dubladores') {
        // o índice inteiro (com as partes, se dividido) e na forma de sempre (o que a compactação tirou volta)
        const dados = await lerIndiceDoDublador(contexto, docId)
        lidos.set(caminho, dados ? dubladorExpandido(dados) : null)
      } else {
        const snap = await getDoc(doc(db, colecao, String(docId)))
        lidos.set(caminho, snap.exists() ? snap.data() || {} : null)
      }
    }
    return lidos.get(caminho)
  }

  // troca a origem pelo destino numa lista de dubladores
  const trocarNaLista = (lista) => {
    const itens = Array.isArray(lista) ? lista : []
    const daOrigem = itens.find(ehOrigem)
    if (!daOrigem) return { lista: itens, entrada: itens.find(ehDestino) || null }
    const jaTemDestino = itens.find(ehDestino)
    let nova
    if (jaTemDestino) {
      const temporadas = [...new Set([...(jaTemDestino.temporadas || []), ...(daOrigem.temporadas || [])])].sort((a, b) => a - b)
      nova = itens
        .filter((d) => !ehOrigem(d))
        .map((d) => (ehDestino(d)
          ? { ...d, id: idValidoDublagem(destino?.id), local: destinoLocal, nome: nomeDestino, foto: fotoDestino || d.foto || null, estudio: d.estudio || daOrigem.estudio || null, temporadas, versoes: [...new Set([...(d.versoes || []), ...(daOrigem.versoes || [])])].sort() }
          : d))
    } else {
      nova = itens.map((d) => (ehOrigem(d) ? { ...d, id: idValidoDublagem(destino?.id), local: destinoLocal, nome: nomeDestino, foto: fotoDestino } : d))
    }
    // com um dublador só, temporadas não se aplicam
    if (nova.length === 1) nova = [{ ...nova[0], temporadas: [] }]
    return { lista: nova, entrada: nova.find(ehDestino) || null }
  }

  const indiceOrigem = await lerDoc('dubladores', origem)
  const entradas = Object.entries(indiceOrigem?.obras || {})
    .filter(([k, v]) => (chavesIndice === true || chavesIndice.includes(k)) && v?.chave && v?.atorId)

  const gravacoes = new Map()
  const juntar = (colecao, docId, valor) => {
    const caminho = `${colecao}/${docId}`
    const atual = gravacoes.get(caminho)
    if (!atual) { gravacoes.set(caminho, [doc(db, colecao, String(docId)), valor]); return }
    for (const [k, v] of Object.entries(valor)) {
      atual[1][k] = v && typeof v === 'object' && !Array.isArray(v) && atual[1][k] && typeof atual[1][k] === 'object'
        ? { ...atual[1][k], ...v }
        : v
    }
  }

  const atores = new Set()
  const obras = new Set()
  for (const [chaveIndice, entrada] of entradas) {
    const { chave, atorId } = entrada
    const obra = await lerDoc('dublagens', chave)
    const lista = obra?.atores?.[String(atorId)]?.lista
    let entradaDestino = null
    if (Array.isArray(lista)) {
      const r = trocarNaLista(lista)
      entradaDestino = r.entrada
      juntar('dublagens', chave, { chave: String(chave), atores: { [String(atorId)]: { lista: r.lista, atualizadoEm: Date.now() } } })
    }
    const ator = await lerDoc('atoresDublados', atorId)
    const listaAtor = ator?.obras?.[String(chave)]?.lista
    if (Array.isArray(listaAtor)) {
      juntar('atoresDublados', atorId, { obras: { [String(chave)]: { lista: trocarNaLista(listaAtor).lista } } })
    }
    // índice: sai da origem, entra no destino (com o estúdio/temporadas que ficaram)
    juntar('dubladores', origem, { obras: { [chaveIndice]: deleteField() } })
    juntar('dubladores', destinoId, {
      id: idValidoDublagem(destino?.id),
      local: destinoLocal,
      nome: nomeDestino,
      ...(fotoDestino ? { foto: fotoDestino } : {}),
      obras: {
        // enxuta (utils/indiceCompacto.js): sem a foto de quem era antes, sem campo vazio
        [chaveIndice]: entradaParaGravar({
          ...entrada,
          estudio: entradaDestino?.estudio ?? entrada.estudio ?? null,
          temporadas: entradaDestino?.temporadas ?? [],
          atualizadoEm: Date.now(),
        }, deleteField),
      },
    })
    atores.add(Number(atorId))
    obras.add(String(chave))
  }

  // vozes adicionais: a pessoa troca na lista da obra e o resumo da obra muda de índice
  const vozesOrigem = indiceOrigem?.vozesAdicionais && typeof indiceOrigem.vozesAdicionais === 'object' ? indiceOrigem.vozesAdicionais : {}
  const chavesDasVozes = Object.keys(vozesOrigem).filter((c) => chavesVozes === true || (Array.isArray(chavesVozes) && chavesVozes.includes(c)))
  const pessoaOrigem = /^\d+$/.test(origem) ? `t${origem}` : `l${origem}`
  const pessoaDestino = { id: idValidoDublagem(destino?.id), local: destinoLocal, nome: nomeDestino, foto: fotoDestino }
  let vozes = 0
  for (const chave of chavesDasVozes) {
    const obra = await lerDoc('dublagens', chave)
    const r = trocarPessoaNasVozes(obra?.vozesAdicionais, pessoaOrigem, pessoaDestino)
    // a obra não tem mais a voz (apagada depois): só o índice da origem é limpo
    if (r.mudou) juntar('dublagens', chave, { chave: String(chave), vozesAdicionais: r.vozes })
    juntar('dubladores', origem, { vozesAdicionais: { [chave]: deleteField() } })
    if (r.mudou) {
      juntar('dubladores', destinoId, {
        id: idValidoDublagem(destino?.id),
        local: destinoLocal,
        nome: nomeDestino,
        ...(fotoDestino ? { foto: fotoDestino } : {}),
        vozesAdicionais: { [chave]: { ...vozesOrigem[chave], atualizadoEm: Date.now() } },
      })
      vozes++
      obras.add(String(chave))
    }
  }

  // destino sem TMDB entra no índice leve da busca
  const destinoLocalId = String(destinoId).startsWith('mw-') && nomeDestino ? String(destinoId) : null
  if (destinoLocalId && (entradas.length || vozes)) {
    juntar('indices', 'pessoasLocais', { pessoas: { [destinoLocalId]: { n: String(nomeDestino).slice(0, 120) } }, atualizadoEm: Date.now() })
  }

  await gravarComPartes(contexto, gravacoes)
  if (destinoLocalId && (entradas.length || vozes)) juntarNoIndiceLocais({ [destinoLocalId]: { n: String(nomeDestino).slice(0, 120) } })
  return { transferidas: entradas.length, vozes, atores: [...atores], obras: [...obras] }
}

/*
 * Põe OUTRA pessoa junto de uma que já está nas obras (21/12/2026, "Dividir": o cadastro "Arthur Salerno/Hector Gomes"
 * vai para Arthur Salerno pela transferência, e Hector Gomes entra ao lado dele nas mesmas obras). Em cada obra das
 * chaves: na lista do ator, a nova pessoa logo depois da de referência, com o mesmo estúdio, versões e temporadas;
 * o índice dela ganha a mesma entrada; nas vozes adicionais, entra ao lado também. Quem já estava não repete.
 *   referencia: { id } ou { local } · nova: { id, local, nome, foto } · chavesIndice: ["obra|ator"] · chavesVozes: ["obra"]
 * Devolve { obras: [chave], atores: [atorId] }.
 */
export async function incluirJuntoFirebase(referencia, nova, chavesIndice = [], chavesVozes = []) {
  const refId = idValidoDublagem(referencia?.id) ? String(idValidoDublagem(referencia.id)) : String(referencia?.local || '')
  const novaTmdb = idValidoDublagem(nova?.id)
  const novaId = novaTmdb ? String(novaTmdb) : (nova?.local || idLocalDe(nova?.nome || ''))
  const vazio = { obras: [], atores: [] }
  if (!firebaseConfigurado || !refId || !novaId || refId === novaId || !nova?.nome) return vazio
  const contexto = await obterContextoFirestore()
  if (!contexto) return vazio
  const { doc, getDoc } = contexto.firestore
  const db = contexto.db
  const nomeNova = String(nova.nome).slice(0, 120)
  const fotoNova = nova.foto ? String(nova.foto).slice(0, 300) : null
  const localNova = novaTmdb ? null : String(novaId)
  const identidade = (d) => (idValidoDublagem(d?.id) ? String(idValidoDublagem(d.id)) : (d?.local || idLocalDe(d?.nome || '')))
  const comoNova = (d) => ({ ...d, id: novaTmdb, local: localNova, nome: nomeNova, foto: fotoNova })
  // a nova logo depois da de referência (se ainda não está na lista)
  const comANova = (lista) => {
    const itens = Array.isArray(lista) ? lista : []
    const i = itens.findIndex((d) => identidade(d) === refId)
    if (i < 0 || itens.some((d) => identidade(d) === novaId)) return null
    return [...itens.slice(0, i + 1), comoNova(itens[i]), ...itens.slice(i + 1)]
  }

  const gravacoes = new Map()
  const juntar = (colecao, docId, valor) => {
    const caminho = `${colecao}/${docId}`
    const atual = gravacoes.get(caminho)
    if (!atual) { gravacoes.set(caminho, [doc(db, colecao, String(docId)), valor]); return }
    for (const [k, v] of Object.entries(valor)) {
      atual[1][k] = v && typeof v === 'object' && !Array.isArray(v) && atual[1][k] && typeof atual[1][k] === 'object' ? { ...atual[1][k], ...v } : v
    }
  }
  const lidos = new Map()
  const lerDoc = async (colecao, docId) => {
    const caminho = `${colecao}/${docId}`
    if (!lidos.has(caminho)) {
      const snap = await getDoc(doc(db, colecao, String(docId)))
      lidos.set(caminho, snap.exists() ? snap.data() || {} : null)
    }
    return lidos.get(caminho)
  }
  const dadosRef = await lerIndiceDoDublador(contexto, refId)
  const indiceRef = dadosRef ? dubladorExpandido(dadosRef) : null
  if (!indiceRef) return vazio
  const perfilNova = { id: novaTmdb, local: localNova, nome: nomeNova, ...(fotoNova ? { foto: fotoNova } : {}) }

  const obras = new Set()
  const atores = new Set()
  for (const chaveIndice of chavesIndice) {
    const entrada = indiceRef.obras?.[chaveIndice]
    if (!entrada?.chave || !entrada?.atorId) continue
    const obra = await lerDoc('dublagens', entrada.chave)
    const lista = comANova(obra?.atores?.[String(entrada.atorId)]?.lista)
    if (lista) juntar('dublagens', entrada.chave, { chave: String(entrada.chave), atores: { [String(entrada.atorId)]: { lista, atualizadoEm: Date.now() } } })
    const ator = await lerDoc('atoresDublados', entrada.atorId)
    const listaAtor = comANova(ator?.obras?.[String(entrada.chave)]?.lista)
    if (listaAtor) juntar('atoresDublados', entrada.atorId, { obras: { [String(entrada.chave)]: { lista: listaAtor } } })
    if (!lista) continue
    juntar('dubladores', novaId, { ...perfilNova, obras: { [chaveIndice]: entradaParaGravar({ ...entrada, atualizadoEm: Date.now() }, contexto.firestore.deleteField) } })
    obras.add(String(entrada.chave))
    atores.add(Number(entrada.atorId))
  }
  for (const chave of chavesVozes) {
    const obra = await lerDoc('dublagens', chave)
    const vozes = comANova(obra?.vozesAdicionais)
    if (!vozes) continue
    juntar('dublagens', chave, { chave: String(chave), vozesAdicionais: vozes })
    juntar('dubladores', novaId, { ...perfilNova, vozesAdicionais: { [chave]: { ...(indiceRef.vozesAdicionais?.[chave] || {}), atualizadoEm: Date.now() } } })
    obras.add(String(chave))
  }
  if (localNova && obras.size) juntar('indices', 'pessoasLocais', { pessoas: { [localNova]: { n: nomeNova } }, atualizadoEm: Date.now() })
  await gravarComPartes(contexto, gravacoes)
  if (localNova && obras.size) juntarNoIndiceLocais({ [localNova]: { n: nomeNova } })
  return { obras: [...obras], atores: [...atores] }
}

/*
 * O NOME de uma pessoa só do app, sem trocar o id (21/12/2026, "Consertar nomes": "Henrique Carlassara." →
 * "Henrique Carlassara" tem o mesmo mw-henrique-carlassara, e a transferência não troca alguém por ele mesmo).
 * Atualiza a cópia do nome em: dubladores/{id}, a lista de cada obra (dublagens e atoresDublados), as vozes
 * adicionais de cada obra e o índice das pessoas locais. Devolve quantos documentos gravou.
 */
export async function renomearPessoaLocalFirebase(localId, nome) {
  const id = String(localId || '')
  const nomeLimpo = String(nome || '').trim().slice(0, 120)
  if (!firebaseConfigurado || !id.startsWith('mw-') || !nomeLimpo) return 0
  const contexto = await obterContextoFirestore()
  if (!contexto) return 0
  const { doc, getDoc } = contexto.firestore
  const db = contexto.db
  const ehEle = (d) => !idValidoDublagem(d?.id) && (d?.local || idLocalDe(d?.nome || '')) === id
  const naLista = (lista) => (Array.isArray(lista) ? lista : []).map((d) => (ehEle(d) ? { ...d, local: id, nome: nomeLimpo } : d))

  const gravacoes = new Map()
  const juntar = (colecao, docId, valor) => {
    const caminho = `${colecao}/${docId}`
    const atual = gravacoes.get(caminho)
    if (!atual) { gravacoes.set(caminho, [doc(db, colecao, String(docId)), valor]); return }
    for (const [k, v] of Object.entries(valor)) {
      atual[1][k] = v && typeof v === 'object' && !Array.isArray(v) && atual[1][k] && typeof atual[1][k] === 'object' ? { ...atual[1][k], ...v } : v
    }
  }
  const lidos = new Map()
  const lerDoc = async (colecao, docId) => {
    const caminho = `${colecao}/${docId}`
    if (!lidos.has(caminho)) {
      const snap = await getDoc(doc(db, colecao, String(docId)))
      lidos.set(caminho, snap.exists() ? snap.data() || {} : null)
    }
    return lidos.get(caminho)
  }

  const dados = await lerIndiceDoDublador(contexto, id)
  const indice = dados ? dubladorExpandido(dados) : null
  if (!indice) return 0
  juntar('dubladores', id, { local: id, nome: nomeLimpo })
  for (const entrada of Object.values(indice.obras || {})) {
    if (!entrada?.chave || !entrada?.atorId) continue
    const obra = await lerDoc('dublagens', entrada.chave)
    const lista = obra?.atores?.[String(entrada.atorId)]?.lista
    if (Array.isArray(lista)) juntar('dublagens', entrada.chave, { chave: String(entrada.chave), atores: { [String(entrada.atorId)]: { lista: naLista(lista) } } })
    const ator = await lerDoc('atoresDublados', entrada.atorId)
    const listaAtor = ator?.obras?.[String(entrada.chave)]?.lista
    if (Array.isArray(listaAtor)) juntar('atoresDublados', entrada.atorId, { obras: { [String(entrada.chave)]: { lista: naLista(listaAtor) } } })
  }
  for (const chave of Object.keys(indice.vozesAdicionais || {})) {
    const obra = await lerDoc('dublagens', chave)
    if (Array.isArray(obra?.vozesAdicionais) && obra.vozesAdicionais.some(ehEle)) {
      juntar('dublagens', chave, { chave: String(chave), vozesAdicionais: naLista(obra.vozesAdicionais) })
    }
  }
  juntar('indices', 'pessoasLocais', { pessoas: { [id]: { n: nomeLimpo } }, atualizadoEm: Date.now() })
  const gravadas = await gravarComPartes(contexto, gravacoes)
  juntarNoIndiceLocais({ [id]: { n: nomeLimpo } })
  return gravadas.length
}

/*
 * as partes do índice de um dublador dividido: pela borda e, sem ela (ou admin), do banco. A borda guarda 1 h:
 * logo depois da divisão ela pode ter a lista vazia de antes — com menos partes que as `esperadas`, vai ao banco
 */
async function lerPartesDoDublador(dubladorId, esperadas = 0) {
  const daBorda = await lerPartesDoDubladorPelaBorda(String(dubladorId))
  if (daBorda && daBorda.length >= esperadas) return daBorda
  const contexto = await obterContextoFirestore()
  return contexto ? partesDoDublador(contexto, dubladorId) : []
}

export async function carregarPerfilEDublagensDoDubladorFirebase(dubladorId) {
  const vazio = { obras: [], perfil: null, vozesAdicionais: [] }
  if (!firebaseConfigurado || !dubladorId) return vazio

  // página aberta: pela borda (1 h) e, sem ela, 1 leitura (services/firebase/indicesAbertos.js)
  const principal = await lerDocumentoAberto('dubladores', dubladorId)
  if (!principal) return vazio
  // o índice dividido em partes: as partes também pela borda (1 h) e, sem ela, do banco
  const bruto = partesDoIndice(principal) ? juntarPartes(principal, await lerPartesDoDublador(dubladorId, partesDoIndice(principal))) : principal

  const dados = dubladorExpandido(bruto) // o que a compactação de domingo tirou volta
  const obras = dados.obras && typeof dados.obras === 'object'
    ? Object.values(dados.obras)
      .filter((o) => o?.chave && o?.id)
      .map((o) => entradaDoIndice(o, dados)) // os campos vazios não são gravados: voltam com o padrão
      .sort((a, b) => String(b.ano || '').localeCompare(String(a.ano || '')))
    : []

  const perfil = {
    nome: typeof dados.nome === 'string' ? dados.nome : '',
    falecido: dados.falecido === true,
    emAtividade: dados.emAtividade === true,
    // situação: ativo | aposentado | falecido (null = nunca definida → em atividade)
    situacao: ['ativo', 'aposentado', 'falecido'].includes(dados.situacao) ? dados.situacao : null,
    urlApoio: typeof dados.urlApoio === 'string' ? dados.urlApoio : '',
    // "Voz oficial de" (rotina de domingo, functions/vozOficial.js; utils/vozOficial.js)
    vozOficial: lerVozOficial(dados.vozOficial),
    // os personagens em destaque, na ordem escolhida pelo admin (utils/personagensDaObra.js → comDestaques)
    personagensDestaque: Array.isArray(dados.personagensDestaque) ? dados.personagensDestaque.map(String) : [],
  }

  // obras em que fez "outras vozes" (sem personagem): utils/vozesAdicionais.js, no mesmo documento
  const vozesAdicionais = Object.values(dados.vozesAdicionais && typeof dados.vozesAdicionais === 'object' ? dados.vozesAdicionais : {})
    .filter((o) => o?.chave && o?.id)
    .sort((a, b) => String(b.ano || '').localeCompare(String(a.ano || '')))

  return { obras, perfil, vozesAdicionais }
}

export async function carregarDublagensDoDubladorFirebase(dubladorId) {
  const resultado = await carregarPerfilEDublagensDoDubladorFirebase(dubladorId)
  return resultado.obras
}

/* os personagens em destaque do dublador (1 gravação; a lista já validada: utils/personagensDaObra.js → destaquesValidos) */
export async function salvarDestaquesDoDubladorFirebase(dubladorId, destaques = []) {
  if (!firebaseConfigurado || !dubladorId) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'dubladores', String(dubladorId)), { personagensDestaque: destaques, perfilAtualizadoEm: Date.now() }, { merge: true })
  return true
}

export async function salvarPerfilDubladorFirebase(dubladorId, perfil = {}) {
  if (!firebaseConfigurado || !dubladorId) return false

  const contexto = await obterContextoFirestore()
  if (!contexto) return false

  const { doc, setDoc } = contexto.firestore
  const url = String(perfil.urlApoio || '').trim()
  await setDoc(
    doc(contexto.db, 'dubladores', String(dubladorId)),
    {
      id: /^\d+$/.test(String(dubladorId)) ? Number(dubladorId) : String(dubladorId),
      falecido: perfil.falecido === true,
      emAtividade: perfil.emAtividade === true,
      situacao: ['ativo', 'aposentado', 'falecido'].includes(perfil.situacao) ? perfil.situacao : null,
      urlApoio: url || null,
      perfilAtualizadoEm: Date.now(),
    },
    { merge: true },
  )
  return true
}
