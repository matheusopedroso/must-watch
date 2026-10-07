import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { idLocalDe } from '@/utils/pessoaLocal'

/*
 * Firebase — estúdios de dublagem (estudios/{slug}).
 */
/* ------------------------------------------------------------------
 * Estúdios de dublagem — lista compartilhada: estudios/{slug} = { nome }
 * O slug como id evita duplicados ("Dublavídeo" e "dublavideo" viram o mesmo).
 * ------------------------------------------------------------------ */
export const slugEstudio = (nome) => String(nome || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  .slice(0, 80)

/*
 * Nome de estúdio limpo. Importações antigas gravaram o resto da linha do
 * infobox junto ("Megassom|direção_de_dublagem_1=..."): fica só o que vem antes do "|".
 */
export function limparNomeEstudio(nome) {
  const limpo = String(nome || '')
    .replace(/\[\[([^\]|]*)\|?[^\]]*\]\]/g, '$1')
    .split('|')[0]
    .replace(/[[\]{}]/g, '')          // colchetes/chaves soltos: "[Master Sound", "VTI }}"
    .replace(/\s*[-–—]\s*(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\s*$/, '')  // "Álamo - SP" -> "Álamo"
    .replace(/\s+/g, ' ').trim()
    .slice(0, 120)
  // "?", "?-SP", "-": estúdio desconhecido; "RJ", "São Paulo": só o local
  // menos de 2 letras/números ("a", "-") não é nome
  if (!limpo || limpo.startsWith('?') || limpo.normalize('NFD').replace(/[^a-z0-9]/gi, '').length < 2) return null
  if (/^(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO|rio de janeiro|s[aã]o paulo|brasil|portugal|eua)$/i.test(limpo)) return null
  return limpo
}

/*
 * Cadastro do estúdio: estudios/{slug}
 *   { nome, descricao?, fundacao?, encerramento?, localizacao?, fundadores?,
 *     situacao? ('ativo' | 'encerrado'), logo? (link), site?, fonte? { titulo, url },
 *     desativado?, atualizadoEm }
 * Os campos de texto ficam vazios quando não há dado.
 */
const CAMPOS_ESTUDIO = { descricao: 5000, fundacao: 80, encerramento: 80, localizacao: 160, fundadores: 300, logo: 500, site: 300 }

function lerCadastroEstudio(id, dados) {
  const saida = { id, nome: limparNomeEstudio(dados?.nome) || id, desativado: dados?.desativado === true }
  for (const campo of Object.keys(CAMPOS_ESTUDIO)) saida[campo] = String(dados?.[campo] || '')
  saida.situacao = dados?.situacao === 'encerrado' ? 'encerrado' : 'ativo'
  saida.fonte = dados?.fonte?.url ? { titulo: String(dados.fonte.titulo || ''), url: String(dados.fonte.url) } : null
  return saida
}

function limparDadosEstudio(dados) {
  const saida = {}
  for (const [campo, limite] of Object.entries(CAMPOS_ESTUDIO)) {
    saida[campo] = String(dados?.[campo] || '').trim().slice(0, limite)
  }
  saida.situacao = dados?.situacao === 'encerrado' ? 'encerrado' : 'ativo'
  saida.fonte = dados?.fonte?.url
    ? { titulo: String(dados.fonte.titulo || '').slice(0, 300), url: String(dados.fonte.url).slice(0, 500) }
    : null
  return saida
}

export async function carregarEstudiosFirebase() {
  if (!firebaseConfigurado) return []

  const contexto = await obterContextoFirestore()
  if (!contexto) return []

  const { collection, getDocs } = contexto.firestore
  const snapshot = await getDocs(collection(contexto.db, 'estudios'))
  // nomes com lixo de importação viram o nome certo; duplicados pelo slug somem
  const porId = new Map()
  for (const item of snapshot.docs) {
    const dados = item.data() || {}
    const nome = limparNomeEstudio(dados.nome)
    const id = slugEstudio(nome)
    if (!id) continue
    // dados leves para a tela /estudios (mesma leitura, sem custo extra)
    const entrada = {
      id, nome, desativado: dados.desativado === true,
      logo: String(dados.logo || ''),
      localizacao: String(dados.localizacao || ''),
      fundacao: String(dados.fundacao || ''),
      situacao: dados.situacao === 'encerrado' ? 'encerrado' : 'ativo',
    }
    const anterior = porId.get(id)
    if (!anterior || (anterior.desativado && !entrada.desativado)) porId.set(id, entrada)
  }
  return [...porId.values()].filter((e) => !e.desativado)
}



/* nomes de estúdio de uma entrada do índice de dubladores (principal + por temporada) */
const nomesEstudioDaObra = (obra) => [obra?.estudio, ...(Array.isArray(obra?.estudios) ? obra.estudios : [])]
  .map(limparNomeEstudio).filter(Boolean)

/*
 * Acumulador da página de um estúdio: junta obras e dubladores a partir das entradas
 * do índice reverso (dubladores/{id}.obras). Usado ao vivo e na geração dos índices.
 */
function criarAcumulador(nome) {
  const obras = new Map()
  const dubladores = new Map() // id do índice -> { id|local, nome, foto, obras: Set, papeis }
  // papel: { atorNome, personagem } — quem ele dublou naquele título
  const noDublador = (idIndice, nomeDublador, chave, { foto = null, papel = null } = {}) => {
    if (!idIndice || !nomeDublador || !chave) return
    let d = dubladores.get(idIndice)
    if (!d) {
      const numero = Number(idIndice)
      d = Number.isInteger(numero) && numero > 0 ? { id: numero } : { local: String(idIndice) }
      d.nome = String(nomeDublador)
      d.foto = null
      d.obras = new Set()
      d.papeis = {}
      dubladores.set(idIndice, d)
    }
    if (!d.foto && foto) d.foto = String(foto)
    d.obras.add(chave)
    if (papel?.atorNome || papel?.personagem) {
      const lista = d.papeis[chave] || (d.papeis[chave] = [])
      if (!lista.some((p) => p.atorNome === papel.atorNome && p.personagem === papel.personagem)) {
        lista.push({ atorNome: papel.atorNome || null, personagem: papel.personagem || null })
      }
    }
  }
  // devolve true se a entrada valeu (obra com tipo, id e chave)
  function adicionar(idIndice, nomeDublador, obra) {
    const chave = String(obra?.chave || '')
    const tipo = obra?.tipo === 'serie' ? 'serie' : obra?.tipo === 'filme' ? 'filme' : null
    const id = Number.isInteger(Number(obra?.id)) && Number(obra.id) > 0 ? Number(obra.id) : null
    if (!chave || !tipo || !id) return false
    noDublador(idIndice, nomeDublador, chave, { foto: obra.dubladorFoto, papel: { atorNome: obra.atorNome, personagem: obra.personagem } })
    const atual = obras.get(chave)
    if (!atual) {
      obras.set(chave, {
        chave, tipo, id,
        titulo: String(obra.titulo || '').trim() || null,
        poster: obra.poster || null,
        ano: obra.ano ? String(obra.ano) : null,
        totalDubladores: 1,
      })
    } else {
      if (!atual.titulo && obra.titulo) atual.titulo = String(obra.titulo).trim()
      if (!atual.poster && obra.poster) atual.poster = obra.poster
      if (!atual.ano && obra.ano) atual.ano = String(obra.ano)
      atual.totalDubladores++
    }
    return true
  }
  function finalizar() {
    const lista = [...obras.values()]
      .filter((o) => o.titulo)
      .sort((a, b) => String(b.ano || '').localeCompare(String(a.ano || '')) || a.titulo.localeCompare(b.titulo, 'pt-BR'))
    const titulosValidos = new Set(lista.map((o) => o.chave))
    const listaDubladores = [...dubladores.values()]
      .map((d) => ({ ...d, obras: [...d.obras].filter((c) => titulosValidos.has(c)) }))
      .filter((d) => d.obras.length)
      .sort((a, b) => b.obras.length - a.obras.length || a.nome.localeCompare(b.nome, 'pt-BR'))
    return { nome, obras: lista, dubladores: listaDubladores }
  }
  return { nome, obras, dubladores, noDublador, adicionar, finalizar }
}

/*
 * Índices das páginas de estúdio (admin): lê o índice de dubladores UMA vez e grava um
 * documento por estúdio em estudiosObras/{slug}. A página do estúdio passa a ler 1
 * documento. Estúdio grande demais para 1 documento (limite de 1 MB) perde os "papéis"
 * (quem dublou quem); se ainda assim não couber, fica sem índice e a página monta ao vivo.
 * Devolve { gravados, semIndice: [nomes] }.
 */
// docsDubladores: documentos de dubladores/ já lidos por quem chama (evita reler a coleção)
export async function gerarIndicesEstudiosFirebase(docsDubladores = null) {
  if (!firebaseConfigurado) return { gravados: 0, semIndice: [] }
  const contexto = await obterContextoFirestore()
  if (!contexto) return { gravados: 0, semIndice: [] }
  const { collection, getDocs, doc, writeBatch } = contexto.firestore
  const porEstudio = new Map() // slug -> acumulador
  const docs = docsDubladores || (await getDocs(collection(contexto.db, 'dubladores'))).docs
  for (const item of docs) {
    const dados = item.data() || {}
    const entradas = dados.obras && typeof dados.obras === 'object' ? Object.values(dados.obras) : []
    for (const obra of entradas) {
      for (const nome of new Set(nomesEstudioDaObra(obra))) {
        const slug = slugEstudio(nome)
        if (!slug) continue
        if (!porEstudio.has(slug)) porEstudio.set(slug, criarAcumulador(nome))
        porEstudio.get(slug).adicionar(item.id, dados.nome, obra)
      }
    }
  }
  const LIMITE = 900_000 // caracteres (folga sob o 1 MB do Firestore)
  const semIndice = []
  const gravacoes = []
  for (const [slug, acc] of porEstudio) {
    let dadosDoc = { ...acc.finalizar(), atualizadoEm: Date.now() }
    if (JSON.stringify(dadosDoc).length > LIMITE) {
      dadosDoc = { ...dadosDoc, dubladores: dadosDoc.dubladores.map(({ papeis, ...resto }) => resto) }
    }
    if (JSON.stringify(dadosDoc).length > LIMITE) { semIndice.push(acc.nome); continue }
    gravacoes.push([doc(contexto.db, 'estudiosObras', slug), dadosDoc])
  }
  // lotes pequenos: cada documento pode ser grande
  for (let i = 0; i < gravacoes.length; i += 20) {
    const batch = writeBatch(contexto.db)
    for (const [ref, dados] of gravacoes.slice(i, i + 20)) batch.set(ref, dados)
    await batch.commit()
  }
  return { gravados: gravacoes.length, semIndice }
}

/*
 * Página do estúdio, numa leitura só do índice de dubladores:
 *   { nome, estudo (cadastro), obras: [...], dubladores: [{ id|local, nome, obras: [chave] }], desativado }
 */
export async function carregarObrasDoEstudioFirebase(estudio) {
  const vazio = () => ({ nome: limparNomeEstudio(estudio), estudo: null, obras: [], dubladores: [], desativado: false })
  if (!firebaseConfigurado || !estudio) return vazio()

  const contexto = await obterContextoFirestore()
  if (!contexto) return vazio()

  const { collection, getDocs, doc, getDoc } = contexto.firestore
  const nomeBase = limparNomeEstudio(estudio)
  const alvo = slugEstudio(nomeBase || estudio)
  if (!alvo) return { ...vazio(), nome: null }

  let cadastro = null
  try {
    const studioSnap = await getDoc(doc(contexto.db, 'estudios', alvo))
    if (studioSnap.exists()) cadastro = studioSnap.data() || null
  } catch {
    // a leitura do cadastro é apenas complementar; os trabalhos continuam sendo buscados
  }

  const nomeAlvo = limparNomeEstudio(cadastro?.nome) || nomeBase || estudio
  const alvoFinal = slugEstudio(nomeAlvo)
  // 1) índice pronto do estúdio (gerado no admin): 1 leitura em vez da coleção inteira
  try {
    const pronto = await getDoc(doc(contexto.db, 'estudiosObras', alvoFinal))
    if (pronto.exists()) {
      const dados = pronto.data() || {}
      const nome = limparNomeEstudio(dados.nome) || nomeAlvo || null
      return {
        nome,
        estudo: lerCadastroEstudio(alvoFinal, { ...(cadastro || {}), nome: cadastro?.nome || nome }),
        obras: Array.isArray(dados.obras) ? dados.obras : [],
        dubladores: Array.isArray(dados.dubladores) ? dados.dubladores : [],
        desativado: cadastro?.desativado === true,
      }
    }
  } catch {
    // sem índice (ou sem permissão): monta ao vivo abaixo
  }

  // 2) reserva: monta ao vivo a partir do índice reverso de dubladores (coleção inteira)
  const acc = criarAcumulador(nomeAlvo)
  const obras = acc.obras
  const dubladores = acc.dubladores
  let nomeEncontrado = nomeAlvo
  const noDublador = acc.noDublador

  const indice = await getDocs(collection(contexto.db, 'dubladores'))
  for (const item of indice.docs) {
    const dados = item.data() || {}
    const entradas = dados.obras && typeof dados.obras === 'object' ? Object.values(dados.obras) : []
    for (const obra of entradas) {
      const nome = nomesEstudioDaObra(obra).find((n) => slugEstudio(n) === alvoFinal)
      if (!nome) continue
      if (acc.adicionar(item.id, dados.nome, obra)) nomeEncontrado = nome
    }
  }

  // Compatibilidade com registros antigos que ainda não possuem índice reverso.
  // Só entra quando a chave ainda não foi encontrada acima.
  if (!obras.size) {
    const snapshot = await getDocs(collection(contexto.db, 'dublagens'))
    for (const item of snapshot.docs) {
      const dados = item.data() || {}
      const atores = dados.atores && typeof dados.atores === 'object' ? dados.atores : {}
      let pertence = false
      let totalDubladores = 0
      for (const valor of Object.values(atores)) {
        const lista = Array.isArray(valor?.lista) ? valor.lista : []
        for (const d of lista) {
          const nome = [d?.estudio, ...(d?.estudios || []).map((e) => e?.nome)]
            .map(limparNomeEstudio).find((n) => n && slugEstudio(n) === alvoFinal)
          if (nome) {
            pertence = true
            totalDubladores++
            nomeEncontrado = nome
            noDublador(d.id || d.local || idLocalDe(d.nome), d.nome, String(dados.chave || item.id || ''), { foto: d.foto })
          }
        }
      }
      if (!pertence) continue
      const chave = String(dados.chave || item.id || '')
      const tipo = dados.tipo === 'serie' ? 'serie' : dados.tipo === 'filme' ? 'filme' : null
      const id = Number.isInteger(Number(dados.id)) && Number(dados.id) > 0 ? Number(dados.id) : null
      if (!chave || !tipo || !id) continue
      obras.set(chave, {
        chave,
        tipo,
        id,
        titulo: String(dados.titulo || '').trim() || null,
        poster: dados.poster || null,
        ano: dados.ano ? String(dados.ano) : null,
        totalDubladores,
      })
    }
  }

  const { obras: lista, dubladores: listaDubladores } = acc.finalizar()

  const nome = limparNomeEstudio(nomeEncontrado) || nomeAlvo || null
  return {
    nome,
    estudo: lerCadastroEstudio(alvoFinal, { ...(cadastro || {}), nome: cadastro?.nome || nome }),
    obras: lista,
    dubladores: listaDubladores,
    desativado: cadastro?.desativado === true,
  }
}

export async function definirEstudioDesativadoFirebase(id, nome, desativado) {
  if (!firebaseConfigurado || !id) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'estudios', String(id)), {
    nome: limparNomeEstudio(nome) || String(nome || id).slice(0, 120),
    desativado: Boolean(desativado),
    atualizadoEm: Date.now(),
  }, { merge: true })
  return true
}

export async function renomearEstudioFirebase(idAtual, nomeAtual, novoNome) {
  if (!firebaseConfigurado || !idAtual || !novoNome) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null

  const { doc, setDoc } = contexto.firestore
  const nomeAnterior = limparNomeEstudio(nomeAtual)
  const nomeNovo = limparNomeEstudio(novoNome)
  const novoId = slugEstudio(nomeNovo)
  if (!nomeAnterior || !nomeNovo || !novoId) return null
  if (novoId === String(idAtual)) {
    await setDoc(doc(contexto.db, 'estudios', novoId), { nome: nomeNovo, atualizadoEm: Date.now() }, { merge: true })
    return { id: novoId, nome: nomeNovo }
  }

  await trocarEstudioNasDublagens(contexto, slugEstudio(nomeAnterior), nomeNovo)

  await setDoc(doc(contexto.db, 'estudios', novoId), { nome: nomeNovo, desativado: false, criadoEm: Date.now(), atualizadoEm: Date.now() }, { merge: true })
  // O documento antigo permanece como alias desativado, pois as regras do app
  // não permitem exclusão de estúdios.
  await setDoc(doc(contexto.db, 'estudios', String(idAtual)), { nome: nomeAnterior, desativado: true, atualizadoEm: Date.now() }, { merge: true })

  return { id: novoId, nome: nomeNovo }
}


export async function salvarEstudioFirebase(nome) {
  const limpo = limparNomeEstudio(nome)
  const id = slugEstudio(limpo)
  if (!firebaseConfigurado || !id) return null

  const contexto = await obterContextoFirestore()
  if (!contexto) return null

  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'estudios', id), { nome: limpo, criadoEm: Date.now() }, { merge: true })
  return { id, nome: limpo }
}

/*
 * Edição completa (admin): troca de nome (renomeia nas dublagens se o slug mudar)
 * + dados do cadastro. Devolve o cadastro salvo.
 */
export async function salvarDadosEstudioFirebase(idAtual, dados) {
  const nomeNovo = limparNomeEstudio(dados?.nome)
  if (!firebaseConfigurado || !idAtual || !nomeNovo) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null

  const { doc, getDoc, setDoc } = contexto.firestore
  const refAtual = doc(contexto.db, 'estudios', String(idAtual))
  const snap = await getDoc(refAtual)
  const anterior = snap.exists() ? snap.data() || {} : {}

  let id = String(idAtual)
  if (slugEstudio(nomeNovo) !== id) {
    const renomeado = await renomearEstudioFirebase(id, limparNomeEstudio(anterior.nome) || id, nomeNovo)
    if (!renomeado) return null
    id = renomeado.id
  }

  const limpos = limparDadosEstudio(dados)
  const registro = { ...limpos, nome: nomeNovo, desativado: anterior.desativado === true, atualizadoEm: Date.now() }
  if (!snap.exists() || id !== String(idAtual)) registro.criadoEm = anterior.criadoEm || Date.now()
  await setDoc(doc(contexto.db, 'estudios', id), registro, { merge: true })
  return lerCadastroEstudio(id, registro)
}

/*
 * Troca o estúdio "alvo" (slug) por "nomeNovo" dentro das dublagens: listas em
 * dublagens/{obra} e índice reverso dubladores/{id}. Com `chaves`, só nessas obras.
 * Devolve as chaves das obras alteradas.
 */
async function trocarEstudioNasDublagens(contexto, alvo, nomeNovo, chaves = null) {
  const { collection, getDocs, doc, writeBatch } = contexto.firestore
  const permitida = (chave) => !chaves || chaves.has(String(chave))
  const ehAlvo = (nome) => Boolean(nome) && slugEstudio(limparNomeEstudio(nome)) === alvo
  const atualizacoes = new Map()
  const obrasAlteradas = new Set()
  const juntar = (colecao, docId, dados) => {
    const chave = `${colecao}/${docId}`
    const atual = atualizacoes.get(chave)
    if (!atual) atualizacoes.set(chave, [doc(contexto.db, colecao, String(docId)), dados])
    else atual[1] = { ...atual[1], ...dados }
  }

  const [dubladores, dublagens] = await Promise.all([
    getDocs(collection(contexto.db, 'dubladores')),
    getDocs(collection(contexto.db, 'dublagens')),
  ])

  for (const snap of dubladores.docs) {
    const obras = snap.data()?.obras
    if (!obras || typeof obras !== 'object') continue
    const novas = { ...obras }
    let mudou = false
    for (const [chave, obra] of Object.entries(obras)) {
      const nosEstudios = Array.isArray(obra?.estudios) && obra.estudios.some(ehAlvo)
      if ((!ehAlvo(obra?.estudio) && !nosEstudios) || !permitida(obra.chave)) continue
      novas[chave] = {
        ...obra,
        estudio: ehAlvo(obra?.estudio) ? nomeNovo : obra.estudio,
        ...(nosEstudios ? { estudios: obra.estudios.map((n) => (ehAlvo(n) ? nomeNovo : n)) } : {}),
      }
      mudou = true
    }
    if (mudou) juntar('dubladores', snap.id, { obras: novas })
  }

  for (const snap of dublagens.docs) {
    const dados = snap.data() || {}
    const chaveObra = String(dados.chave || snap.id)
    if (!permitida(chaveObra)) continue
    const atores = dados.atores && typeof dados.atores === 'object' ? dados.atores : null
    if (!atores) continue
    const novosAtores = { ...atores }
    let mudou = false
    for (const [atorId, valor] of Object.entries(atores)) {
      const lista = Array.isArray(valor?.lista) ? valor.lista : null
      const tem = (d) => ehAlvo(d?.estudio) || (d?.estudios || []).some((e) => ehAlvo(e?.nome))
      if (!lista?.some(tem)) continue
      novosAtores[atorId] = {
        ...valor,
        lista: lista.map((d) => (!tem(d) ? d : {
          ...d,
          estudio: ehAlvo(d.estudio) ? nomeNovo : d.estudio,
          ...(d.estudios ? { estudios: d.estudios.map((e) => (ehAlvo(e?.nome) ? { ...e, nome: nomeNovo } : e)) } : {}),
        })),
      }
      mudou = true
    }
    if (mudou) {
      juntar('dublagens', snap.id, { atores: novosAtores })
      obrasAlteradas.add(chaveObra)
    }
  }

  const entradas = [...atualizacoes.values()]
  for (let i = 0; i < entradas.length; i += 400) {
    const batch = writeBatch(contexto.db)
    for (const [ref, dados] of entradas.slice(i, i + 400)) batch.set(ref, dados, { merge: true })
    await batch.commit()
  }
  return [...obrasAlteradas]
}

/*
 * Passa dublagens de um estúdio para outro (ex.: duplicado, nome errado).
 * chaves: obras a transferir (null = todas). desativarOrigem: some do seletor.
 * Devolve { obras: [chave] } ou null.
 */
export async function transferirDublagensEstudioFirebase(origemId, origemNome, destinoNome, { chaves = null, desativarOrigem = false } = {}) {
  const destino = limparNomeEstudio(destinoNome)
  const destinoId = slugEstudio(destino)
  if (!firebaseConfigurado || !origemId || !destinoId || destinoId === String(origemId)) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, setDoc } = contexto.firestore

  const obras = await trocarEstudioNasDublagens(contexto, String(origemId), destino, chaves ? new Set(chaves.map(String)) : null)
  // o destino passa a existir na lista (sem apagar dados que ele já tenha)
  await setDoc(doc(contexto.db, 'estudios', destinoId), { nome: destino, atualizadoEm: Date.now() }, { merge: true })
  if (desativarOrigem) {
    await setDoc(doc(contexto.db, 'estudios', String(origemId)), {
      nome: limparNomeEstudio(origemNome) || String(origemId), desativado: true, atualizadoEm: Date.now(),
    }, { merge: true })
  }
  return { obras, destino: { id: destinoId, nome: destino } }
}
