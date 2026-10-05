import { idLocalDe } from '@/utils/pessoaLocal'
import { origemValida } from '@/utils/origemDublagem'
import { limparEstudiosPorTemporada, nomesDosEstudios } from '@/utils/estudiosDublagem'
import { limparTemporadas } from '@/utils/temporadas'
import { normalizarFicha } from '@/utils/fichaDublagem'
import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { limparNomeEstudio } from './estudios.js'
import { juntarNoIndiceLocais, tirarDoIndiceLocais } from './pessoas.js'

/*
 * Firebase — dublagens: dublagens/{obra}, índices dubladores/ e atoresDublados/,
 * transferência, sincronização com o TMDB e perfil de dublador.
 */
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
  const vazio = { atores: {}, fonte: null, autoImport: null, ficha: null }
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
  }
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
 * Índice reverso: dubladores/{idTmdbDoDublador}
 *   { obras: { "<chave>|<atorId>": { chave, tipo, id, titulo, poster, ano,
 *                                   atorId, atorNome, atorFoto, personagem } } }
 * É o que alimenta a seção "Dublagens" na página da pessoa.
 * Gravado no mesmo batch da dublagem, então os dois nunca ficam divergentes.
 */
const chaveIndiceDublagem = (chave, atorId) => `${chave}|${atorId}`

/* Fonte da dublagem: crédito (nome/url) + identidade da página na wiki (pageid/revid) */
const numeroPositivo = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)
function limparFonte(fonte, agora) {
  return {
    nome: String(fonte.nome || '').slice(0, 80),
    url: String(fonte.url).slice(0, 500),
    titulo: fonte.titulo ? String(fonte.titulo).slice(0, 300) : null,
    pageid: numeroPositivo(fonte.pageid),
    revid: numeroPositivo(fonte.revid),
    importadoEm: agora,
  }
}

/*
 * Formato por ator: atores[atorId] = { lista: [{ id, nome, foto, estudio, temporadas }], atualizadoEm }
 * O formato antigo ({ id, nome, foto }) continua sendo lido pela store.
 *
 * Toda gravação de dublagem mexe em três lugares, sempre no mesmo lote:
 *   dublagens/{obra}          quem dubla cada ator nesta obra
 *   dubladores/{dublador}     obras de cada dublador (página do dublador)
 *   atoresDublados/{ator}     quem já dublou cada ator (página do ator)
 * Vários atores de uma obra vão num lote só: cada documento é gravado uma vez.
 */
const idValidoDublagem = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)
const textoDublagem = (v, max) => (v ? String(v).trim().slice(0, max) : null)

function limparListaDublagem(lista, tipo) {
  const limpa = (Array.isArray(lista) ? lista : [])
    .map((d) => {
      const id = idValidoDublagem(d?.id)
      const nome = textoDublagem(d?.nome, 120)
      // séries: mais de um estúdio por temporada; o principal fica em `estudio`
      const estudios = tipo === 'serie' ? limparEstudiosPorTemporada(d?.estudios) : []
      return {
        id,
        // sem TMDB: id do próprio app ("mw-nome"), para ter página e índice
        local: id ? null : (typeof d?.local === 'string' && d.local.startsWith('mw-') ? d.local.slice(0, 90) : idLocalDe(nome)),
        nome,
        foto: textoDublagem(d?.foto, 300),
        estudio: estudios.length ? limparNomeEstudio(estudios[0].nome) : limparNomeEstudio(d?.estudio),
        estudios: estudios.length ? estudios.map((e) => ({ ...e, nome: limparNomeEstudio(e.nome) })) : null,
        temporadas: tipo === 'serie' ? limparTemporadas(d?.temporadas) : [],
        // opcional: por que este dublador (ex.: "Versão Estendida", "canções")
        observacao: textoDublagem(d?.observacao, 80),
        // de onde veio o vínculo (manual, ficha, sugestao, wiki); antigos ficam null
        origem: origemValida(d?.origem),
      }
    })
    .filter((d) => d.nome)
    .slice(0, 10)
  // temporadas só fazem sentido quando há mais de um dublador
  if (limpa.length === 1) limpa[0].temporadas = []
  return limpa
}

/*
 * entradas: [{ ator: { id, nome, foto, personagem }, lista: [...], anteriores: [...] }]
 * extras:   { fonte?: { nome, url }, autoImport?: { status, pagina? }, ficha?: { direcao, traducao, midia } }
 */
export async function salvarDublagensEmLoteFirebase(chave, entradas = [], obra = {}, extras = {}) {
  if (!firebaseConfigurado || !chave) return false

  const contexto = await obterContextoFirestore()
  if (!contexto) return false

  const { doc, writeBatch, deleteField } = contexto.firestore
  const agora = Date.now()
  const tipo = obra.tipo === 'serie' ? 'serie' : 'filme'
  const dadosObra = {
    chave: String(chave),
    tipo,
    id: idValidoDublagem(obra.id),
    titulo: String(obra.titulo || '').slice(0, 200),
    poster: textoDublagem(obra.poster, 300),
    ano: obra.ano ? String(obra.ano).slice(0, 4) : null,
  }

  const atores = {}                // dublagens/{obra}.atores
  const porDublador = new Map()    // dubladorId -> { nome?, obras: {} }
  const porAtor = new Map()        // atorId -> { nome, obras: {} }
  const noDublador = (id) => {
    if (!porDublador.has(id)) porDublador.set(id, { obras: {} })
    return porDublador.get(id)
  }

  for (const { ator, lista, anteriores = [] } of entradas) {
    const atorId = idValidoDublagem(ator?.id)
    if (!atorId) continue
    const limpa = limparListaDublagem(lista, tipo)
    const chaveIndice = chaveIndiceDublagem(chave, atorId)

    atores[String(atorId)] = limpa.length ? { lista: limpa, atualizadoEm: agora } : deleteField()

    // sai do índice de quem deixou a lista (TMDB ou id local)
    const chaveDublador = (d) => (idValidoDublagem(d?.id) ? String(idValidoDublagem(d.id)) : (d?.local || (d?.nome ? idLocalDe(d.nome) : null)))
    const idsNovos = new Set(limpa.map(chaveDublador).filter(Boolean))
    for (const d of anteriores) {
      const idAnterior = chaveDublador(d)
      if (idAnterior && !idsNovos.has(idAnterior)) noDublador(idAnterior).obras[chaveIndice] = deleteField()
    }
    // entra/atualiza no índice de cada dublador (com ou sem TMDB)
    for (const d of limpa) {
      const idIndice = chaveDublador(d)
      if (!idIndice) continue
      const alvo = noDublador(idIndice)
      alvo.nome = d.nome
      alvo.obras[chaveIndice] = {
        ...dadosObra,
        atorId,
        atorNome: String(ator.nome || '').slice(0, 120),
        atorFoto: textoDublagem(ator.foto, 300),
        personagem: textoDublagem(ator.personagem, 200),
        dubladorFoto: d.foto || null, // foto do dublador (TMDB) para telas que só leem o índice
        estudio: d.estudio,
        estudios: d.estudios ? nomesDosEstudios(d) : null, // nomes, para a página de cada estúdio
        temporadas: d.temporadas,
        observacao: d.observacao,
        origem: d.origem,
        atualizadoEm: agora,
      }
    }
    // índice do ator
    porAtor.set(atorId, {
      nome: String(ator.nome || '').slice(0, 120),
      obras: {
        [String(chave)]: limpa.length
          ? { ...dadosObra, personagem: textoDublagem(ator.personagem, 200), lista: limpa, atualizadoEm: agora }
          : deleteField(),
      },
    })
  }

  // monta as gravações: cada documento aparece uma única vez
  const gravacoes = []
  const docObra = { chave: String(chave), atores }
  if (extras.fonte?.url) {
    docObra.fonte = limparFonte(extras.fonte, agora)
  }
  // ficha da dublagem da obra: só os campos preenchidos; os que já existem e não vieram ficam
  // ficha da dublagem (uma versão por estúdio); importação só grava se trouxe algo
  const fichaNova = normalizarFicha(extras.ficha)
  if (fichaNova.versoes.length) docObra.ficha = fichaNova
  if (extras.autoImport?.status) {
    docObra.autoImport = {
      status: String(extras.autoImport.status),
      pagina: textoDublagem(extras.autoImport.pagina, 300),
      em: agora,
    }
  }
  gravacoes.push([doc(contexto.db, 'dublagens', String(chave)), docObra])
  for (const [id, dados] of porDublador) {
    const valor = { obras: dados.obras }
    if (dados.nome) Object.assign(valor, { id: /^\d+$/.test(String(id)) ? Number(id) : id, nome: dados.nome })
    gravacoes.push([doc(contexto.db, 'dubladores', String(id)), valor])
  }
  for (const [id, dados] of porAtor) {
    gravacoes.push([doc(contexto.db, 'atoresDublados', String(id)), { id, nome: dados.nome, obras: dados.obras }])
  }
  // índice leve das pessoas sem TMDB (busca): só o nome; a foto vem do complemento
  const locais = {}
  for (const [id, dados] of porDublador) {
    if (String(id).startsWith('mw-') && dados.nome) locais[id] = { n: String(dados.nome).slice(0, 120) }
  }
  if (Object.keys(locais).length) {
    gravacoes.push([doc(contexto.db, 'indices', 'pessoasLocais'), { pessoas: locais, atualizadoEm: agora }])
  }

  // lotes de até 450 gravações (limite do Firestore é 500)
  for (let i = 0; i < gravacoes.length; i += 450) {
    const batch = writeBatch(contexto.db)
    for (const [ref, valor] of gravacoes.slice(i, i + 450)) batch.set(ref, valor, { merge: true })
    await batch.commit()
  }
  if (Object.keys(locais).length) juntarNoIndiceLocais(locais)
  return true
}

/* Um ator só (modal de cadastro manual) */
export async function salvarDublagemFirebase(chave, ator, lista = [], anteriores = [], obra = {}) {
  return salvarDublagensEmLoteFirebase(chave, [{ ator, lista, anteriores }], obra)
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

export async function carregarDubladoresDoAtorFirebase(atorId) {
  if (!firebaseConfigurado || !atorId) return []

  const contexto = await obterContextoFirestore()
  if (!contexto) return []

  const { doc, getDoc } = contexto.firestore
  const snapshot = await getDoc(doc(contexto.db, 'atoresDublados', String(atorId)))
  const obras = snapshot.exists() ? snapshot.data()?.obras : null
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

  const { doc, getDoc, writeBatch } = contexto.firestore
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
  const lerDoc = async (colecao, docId) => {
    const snap = await getDoc(doc(db, colecao, String(docId)))
    return snap.exists() ? snap.data() || {} : null
  }

  // 1) como dublador
  const comoDublador = await lerDoc('dubladores', id)
  if (comoDublador) {
    juntar('dubladores', id, { id, nome: nomeLimpo })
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

  const lista = [...gravacoes.values()]
  for (let i = 0; i < lista.length; i += 450) {
    const batch = writeBatch(db)
    for (const [ref, valor] of lista.slice(i, i + 450)) batch.set(ref, valor, { merge: true })
    await batch.commit()
  }
  return lista.length
}

/*
 * Transfere dublagens de uma pessoa (origem) para outra (destino), em lote.
 * Uso típico: a importação ligou um homônimo errado em várias obras.
 * chavesIndice: ["<obra>|<atorId>", ...] — entradas de dubladores/{origem}.obras a transferir.
 * Em cada obra a pessoa é trocada na lista do ator, mantendo estúdio e temporadas;
 * se o destino já estava na lista, as duas entradas viram uma só.
 * Devolve { transferidas, atores: [atorId], obras: [chave] }.
 */
export async function transferirDublagensFirebase(origemId, destino, chavesIndice = []) {
  // origem pode ser um id do TMDB ou um id local ("mw-nome", pessoa sem TMDB)
  const origem = /^\d+$/.test(String(origemId)) ? String(Number(origemId)) : String(origemId || '')
  const destinoId = idValidoDublagem(destino?.id) ? String(idValidoDublagem(destino.id)) : (destino?.local || idLocalDe(destino?.nome || ''))
  const vazio = { transferidas: 0, atores: [], obras: [] }
  if (!firebaseConfigurado || !origem || !destinoId || origem === String(destinoId) || !destino?.nome) return vazio
  const ehOrigem = (d) => (d?.id ? String(Number(d.id)) === origem : (d?.local || idLocalDe(d?.nome || '')) === origem)
  const ehDestino = (d) => (d?.id ? String(Number(d.id)) === String(destinoId) : (d?.local || idLocalDe(d?.nome || '')) === String(destinoId))

  const contexto = await obterContextoFirestore()
  if (!contexto) return vazio

  const { doc, getDoc, writeBatch, deleteField } = contexto.firestore
  const db = contexto.db
  const nomeDestino = String(destino.nome).slice(0, 120)
  const fotoDestino = destino.foto ? String(destino.foto).slice(0, 300) : null
  const destinoLocal = !idValidoDublagem(destino?.id) ? String(destinoId) : null
  const lerDoc = async (colecao, docId) => {
    const snap = await getDoc(doc(db, colecao, String(docId)))
    return snap.exists() ? snap.data() || {} : null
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
          ? { ...d, id: idValidoDublagem(destino?.id), local: destinoLocal, nome: nomeDestino, foto: fotoDestino || d.foto || null, estudio: d.estudio || daOrigem.estudio || null, temporadas }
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
    .filter(([k, v]) => chavesIndice.includes(k) && v?.chave && v?.atorId)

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
      obras: {
        [chaveIndice]: {
          ...entrada,
          estudio: entradaDestino?.estudio ?? entrada.estudio ?? null,
          temporadas: entradaDestino?.temporadas ?? [],
          atualizadoEm: Date.now(),
        },
      },
    })
    atores.add(Number(atorId))
    obras.add(String(chave))
  }

  // destino sem TMDB entra no índice leve da busca
  const destinoLocalId = String(destinoId).startsWith('mw-') && nomeDestino ? String(destinoId) : null
  if (destinoLocalId && entradas.length) {
    juntar('indices', 'pessoasLocais', { pessoas: { [destinoLocalId]: { n: String(nomeDestino).slice(0, 120) } }, atualizadoEm: Date.now() })
  }

  const lista = [...gravacoes.values()]
  for (let i = 0; i < lista.length; i += 450) {
    const batch = writeBatch(db)
    for (const [ref, valor] of lista.slice(i, i + 450)) batch.set(ref, valor, { merge: true })
    await batch.commit()
  }
  if (destinoLocalId && entradas.length) juntarNoIndiceLocais({ [destinoLocalId]: { n: String(nomeDestino).slice(0, 120) } })
  return { transferidas: entradas.length, atores: [...atores], obras: [...obras] }
}

export async function carregarPerfilEDublagensDoDubladorFirebase(dubladorId) {
  if (!firebaseConfigurado || !dubladorId) return { obras: [], perfil: null }

  const contexto = await obterContextoFirestore()
  if (!contexto) return { obras: [], perfil: null }

  const { doc, getDoc } = contexto.firestore
  const snapshot = await getDoc(doc(contexto.db, 'dubladores', String(dubladorId)))
  if (!snapshot.exists()) return { obras: [], perfil: null }

  const dados = snapshot.data() || {}
  const obras = dados.obras && typeof dados.obras === 'object'
    ? Object.values(dados.obras)
      .filter((o) => o?.chave && o?.id)
      .sort((a, b) => String(b.ano || '').localeCompare(String(a.ano || '')))
    : []

  const perfil = {
    nome: typeof dados.nome === 'string' ? dados.nome : '',
    falecido: dados.falecido === true,
    emAtividade: dados.emAtividade === true,
    // situação: ativo | aposentado | falecido (null = nunca definida → em atividade)
    situacao: ['ativo', 'aposentado', 'falecido'].includes(dados.situacao) ? dados.situacao : null,
    urlApoio: typeof dados.urlApoio === 'string' ? dados.urlApoio : '',
  }

  return { obras, perfil }
}

export async function carregarDublagensDoDubladorFirebase(dubladorId) {
  const resultado = await carregarPerfilEDublagensDoDubladorFirebase(dubladorId)
  return resultado.obras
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

/* ------------------------------------------------------------------
 * Exclusões (admin)
 * ------------------------------------------------------------------ */
const chaveDoDublador = (d) => (idValidoDublagem(d?.id) ? String(idValidoDublagem(d.id)) : (d?.local || (d?.nome ? idLocalDe(d.nome) : null)))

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

async function gravarEmLotes(contexto, gravacoes) {
  const { writeBatch } = contexto.firestore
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

/*
 * Dubladores que ficaram sem nenhuma obra somem do índice (e da busca, se forem
 * pessoas do app). O complemento pessoas/{id} é mantido (foto/biografia à mão).
 */
async function limparOrfaos(contexto, ids) {
  const { doc, getDoc, deleteField } = contexto.firestore
  const snaps = await Promise.all([...ids].map((id) => getDoc(doc(contexto.db, 'dubladores', id))))
  const orfaos = snaps
    .filter((snap) => snap.exists() && !Object.keys(snap.data()?.obras || {}).length)
    .map((snap) => snap.id)
  if (!orfaos.length) return []
  const gravacoes = orfaos.map((id) => [doc(contexto.db, 'dubladores', id), null, true])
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
  const agora = Date.now()
  const docObra = {
    chave: String(chave),
    atores: Object.fromEntries(Object.keys(atores).map((id) => [id, deleteField()])),
    fonte: deleteField(),
    ficha: deleteField(),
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
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'dubladores', origem))
  const chaves = Object.keys(snap.exists() ? snap.data()?.obras || {} : {})
  const destino = { nome: nomeLimpo, local: idLocalDe(nomeLimpo) }
  const r = chaves.length ? await transferirDublagensFirebase(origem, destino, chaves) : { transferidas: 0, atores: [], obras: [] }
  await limparOrfaos(contexto, new Set([origem]))
  return { ...r, destinoId: destino.local }
}

/*
 * Exclui um dublador de todas as obras (ex.: pessoa inventada pela importação).
 * Lê o índice dele, tira-o das listas de cada obra e apaga o índice.
 * Devolve { obras } ou null.
 */
export async function excluirDubladorFirebase(dubladorId) {
  const id = String(dubladorId || '')
  if (!firebaseConfigurado || !id) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, getDoc, deleteField } = contexto.firestore

  const snapIndice = await getDoc(doc(contexto.db, 'dubladores', id))
  const entradas = Object.values(snapIndice.exists() ? snapIndice.data()?.obras || {} : {})
  const porObra = new Map() // chave -> Set(atorId)
  for (const e of entradas) {
    if (!e?.chave || !e?.atorId) continue
    if (!porObra.has(e.chave)) porObra.set(e.chave, new Set())
    porObra.get(e.chave).add(String(e.atorId))
  }

  const snaps = await Promise.all([...porObra.keys()].map((c) => getDoc(doc(contexto.db, 'dublagens', String(c)))))
  const gravacoes = []
  snaps.forEach((snap, i) => {
    const chave = [...porObra.keys()][i]
    const atores = snap.exists() ? snap.data()?.atores || {} : {}
    const mudancas = {}
    for (const atorId of porObra.get(chave)) {
      const lista = Array.isArray(atores[atorId]?.lista) ? atores[atorId].lista : []
      const nova = lista.filter((d) => chaveDoDublador(d) !== id)
      if (nova.length === lista.length) continue
      mudancas[atorId] = nova.length ? { lista: nova, atualizadoEm: Date.now() } : deleteField()
      gravacoes.push([doc(contexto.db, 'atoresDublados', atorId), {
        obras: { [String(chave)]: nova.length ? { lista: nova, atualizadoEm: Date.now() } : deleteField() },
      }])
    }
    if (Object.keys(mudancas).length) gravacoes.push([doc(contexto.db, 'dublagens', String(chave)), { chave: String(chave), atores: mudancas }])
  })
  gravacoes.push([doc(contexto.db, 'dubladores', id), null, true])
  if (id.startsWith('mw-')) {
    gravacoes.push([doc(contexto.db, 'indices', 'pessoasLocais'), { pessoas: { [id]: deleteField() }, atualizadoEm: Date.now() }])
  }
  await gravarEmLotes(contexto, gravacoes)
  if (id.startsWith('mw-')) tirarDoIndiceLocais([id])
  return { obras: [...porObra.keys()] }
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

