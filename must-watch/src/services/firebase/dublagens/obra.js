/*
 Dublagem de uma obra (dublagens/{obra}): ler, gravar (um ator ou em lote),
 ficha da dublagem, fonte da wiki e situação da importação automática.
*/
import { nomeParaExibir } from '@/services/nomesLatinos'
import { idLocalDe } from '@/utils/pessoaLocal'
import { origemValida } from '@/utils/origemDublagem'
import { limparEstudiosPorTemporada, nomesDosEstudios } from '@/utils/estudiosDublagem'
import { limparTemporadas } from '@/utils/temporadas'
import { normalizarFicha } from '@/utils/fichaDublagem'
import { limparVersoesDoDublador } from '@/utils/versoesDublagem'
import { firebaseConfigurado, obterContextoFirestore } from '../base.js'
import { limparNomeEstudio } from '../estudios.js'
import { juntarNoIndiceLocais } from '../pessoas.js'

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
export const chaveIndiceDublagem = (chave, atorId) => `${chave}|${atorId}`

/* Fonte da dublagem: crédito (nome/url) + identidade da página na wiki (pageid/revid) */
export const numeroPositivo = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)
function limparFonte(fonte, agora) {
  return {
    nome: String(fonte.nome || '').slice(0, 80),
    url: String(fonte.url).slice(0, 500),
    titulo: fonte.titulo ? String(fonte.titulo).slice(0, 300) : null,
    pageid: numeroPositivo(fonte.pageid),
    revid: numeroPositivo(fonte.revid),
    // os anos da página e da obra: a Auditoria confere se a página é mesmo a desta obra (remake de mesmo nome)
    anoPagina: anoValido(fonte.anoPagina),
    anoObra: anoValido(fonte.anoObra),
    importadoEm: agora,
  }
}
const anoValido = (v) => (String(v || '').match(/\b(18|19|20)\d{2}\b/) || [])[0] || null

/*
 * Formato por ator: atores[atorId] = { lista: [{ id, nome, foto, estudio, temporadas, versoes }], atualizadoEm }
 * O formato antigo ({ id, nome, foto }) continua sendo lido pela store.
 *
 * Toda gravação de dublagem mexe em três lugares, sempre no mesmo lote:
 *   dublagens/{obra}          quem dubla cada ator nesta obra
 *   dubladores/{dublador}     obras de cada dublador (página do dublador)
 *   atoresDublados/{ator}     quem já dublou cada ator (página do ator)
 * Vários atores de uma obra vão num lote só: cada documento é gravado uma vez.
 */
export const idValidoDublagem = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)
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
        // em quais versões da ficha ele dubla ('v1', 'v2'…; utils/versoesDublagem.js); vazio = não marcado
        versoes: limparVersoesDoDublador(d?.versoes),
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
 * extras:   { fonte?: { nome, url }, autoImport?: { status, pagina? }, ficha?: { versoes },
 *            versoesDaObra?: [...] }  — a ficha já gravada (não regrava; só dá o estúdio de cada versão ao índice)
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

  // versões da obra (a ficha que veio na importação, ou a já gravada): o estúdio de cada uma
  const versoesObra = normalizarFicha(extras.ficha).versoes.length
    ? normalizarFicha(extras.ficha).versoes
    : normalizarFicha({ versoes: extras.versoesDaObra }).versoes
  const estudiosNoIndice = (d) => {
    const nomes = nomesDosEstudios(d, versoesObra).map(limparNomeEstudio).filter(Boolean)
    const unicos = nomes.filter((n, i) => nomes.findIndex((x) => x.toLowerCase() === n.toLowerCase()) === i)
    return { estudio: d.estudio || unicos[0] || null, estudios: unicos.length > 1 ? unicos : null }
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
    const idsAnteriores = new Set(anteriores.map(chaveDublador).filter(Boolean))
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
        atorNome: String(nomeParaExibir(ator)).slice(0, 120), // 朝倉あき → "Aki Asakura" quando o TMDB tem
        atorFoto: textoDublagem(ator.foto, 300),
        personagem: textoDublagem(ator.personagem, 200),
        dubladorFoto: d.foto || null, // foto do dublador (TMDB) para telas que só leem o índice
        // nomes, para a página de cada estúdio: os por temporada e os das versões em que ele
        // está (Double Sound E Delart, para quem dubla na 2ª e na 3ª dublagem)
        ...estudiosNoIndice(d),
        temporadas: d.temporadas,
        observacao: d.observacao,
        origem: d.origem,
        atualizadoEm: agora,
        // só quando o par é novo: a gravação é com merge, então editar depois mantém a data
        // original — é ela que diz "título novo com a voz de…" para quem segue o dublador
        ...(idsAnteriores.has(idIndice) ? {} : { adicionadoEm: agora }),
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
    docObra.fonte = limparFonte({ ...extras.fonte, anoObra: extras.fonte.anoObra || obra?.ano }, agora)
  }
  // ficha da dublagem da obra: só os campos preenchidos; os que já existem e não vieram ficam
  // ficha da dublagem (uma versão por estúdio); importação só grava se trouxe algo
  const fichaNova = normalizarFicha(extras.ficha)
  if (fichaNova.versoes.length) docObra.ficha = fichaNova
  // 'automatica' (importação sozinha) ou 'conferida' (com a prévia, ou marcada na aba Elenco)
  if (REVISOES.includes(extras.revisao)) docObra.revisao = { status: extras.revisao, em: agora }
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

/*
 * Conferência (dublagens/{obra}.revisao): 'automatica' = importada sozinha, ainda não conferida;
 * 'conferida' = você viu a prévia ou marcou na aba Elenco. Sem o campo: cadastrada à mão.
 */
export const REVISOES = ['automatica', 'conferida']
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
