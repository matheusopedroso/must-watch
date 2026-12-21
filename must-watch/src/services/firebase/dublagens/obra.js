/*
 Dublagem de uma obra (dublagens/{obra}): ler, gravar (um ator ou em lote),
 ficha da dublagem, fonte da wiki e situação da importação automática.
*/
import { nomeParaExibir } from '@/services/nomesLatinos'
import { normalizarFicha } from '@/utils/fichaDublagem'
import { limparVozes } from '@/utils/vozesAdicionais'
import { destaqueParaGravar } from '@/utils/vozesDaObra'
import { REVISOES, limparFonte, montarGravacoesDublagem as montarGravacoes } from '@/utils/gravacoesDublagem'
import { avisoDosLimites, conferirLimites, gravacoesComLimite } from '@/utils/limitesDublagem'
import { esquecerRegistroDePartes, rotearParaAsPartes } from '../indiceDoDublador.js'
import { firebaseConfigurado, obterContextoFirestore } from '../base.js'
import { lerDocumentoAberto } from '../indicesAbertos.js'
import { juntarNoIndiceLocais } from '../pessoas.js'
import { dublagemInicial } from '@/services/dadosIniciais'
import { anotarGravacoes } from '@/services/contadorGravacoes'
import { custoDasGravacoes } from '@/utils/franquiaDiaria'
import { naoEhNomeDePessoa } from '@/utils/nomeDePessoa'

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

/*
 * A ordem dos "Dubladores desta obra" escolhida pelo admin (ids das pessoas, até 24); lista vazia
 * apaga o campo e a seção volta à ordem automática (utils/vozesDaObra.js). → a lista gravada
 */
export async function salvarDestaqueDublagemFirebase(chave, ids = []) {
  if (!firebaseConfigurado || !chave) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, updateDoc, deleteField } = contexto.firestore
  const lista = destaqueParaGravar(ids)
  await updateDoc(doc(contexto.db, 'dublagens', String(chave)), { destaque: lista.length ? lista : deleteField() })
  return lista
}

export async function carregarDublagensFirebase(chave) {
  const vazio = { atores: {}, porIdentificar: [], fonte: null, autoImport: null, ficha: null, revisao: null, vozesAdicionais: [], destaque: [], completude: null, dublanetConferido: 0, dublanetDiferente: null }
  if (!firebaseConfigurado || !chave) return vazio

  // a página do título já trouxe a dublagem no HTML (functions/previaLink.js): sem leitura
  const inicial = dublagemInicial(String(chave))
  if (inicial === null) return vazio
  if (inicial) return lerDocumentoDublagem(inicial)

  // página aberta: pela borda (1 h) e, sem ela, 1 leitura (services/firebase/indicesAbertos.js)
  const dados = await lerDocumentoAberto('dublagens', String(chave))
  if (!dados) return vazio
  return lerDocumentoDublagem(dados)
}

/*
 * "Por identificar", "A identificar"… não é dublador (utils/nomeDePessoa.js): a importação já não
 * grava mais, e o que entrou antes sai aqui, na leitura — o ator fica como "sem dublador ainda",
 * sem um card de "Por identificar" na faixa da obra.
 */
function semMarcadores(atores, marcados = new Set()) {
  const saida = {}
  for (const [id, valor] of Object.entries(atores)) {
    if (!Array.isArray(valor?.lista)) { saida[id] = valor; continue }
    const lista = valor.lista.filter((d) => d?.nome && !naoEhNomeDePessoa(d.nome))
    saida[id] = lista.length === valor.lista.length ? valor : { ...valor, lista }
    // só o marcador (importado antes): o ator fica "por identificar"
    if (!lista.length && valor.lista.length) marcados.add(String(id))
  }
  return saida
}

/* quem está "por identificar": a marca da importação + os do marcador antigo, menos quem tem dublador */
function porIdentificarDe(dados, atores, marcados) {
  for (const [id, v] of Object.entries(dados.porIdentificar && typeof dados.porIdentificar === 'object' ? dados.porIdentificar : {})) {
    if (v === true) marcados.add(String(id))
  }
  return [...marcados].filter((id) => !atores[id]?.lista?.length)
}

/* o documento de dublagens/{obra} → o formato do app */
function lerDocumentoDublagem(dados) {
  const marcados = new Set()
  const atores = semMarcadores(dados.atores && typeof dados.atores === 'object' ? dados.atores : {}, marcados)
  return {
    atores,
    porIdentificar: porIdentificarDe(dados, atores, marcados),
    // links salvos antes da correção do endereço da wiki tinham um "/pt-br" que não existe
    fonte: dados.fonte?.url
      ? { nome: String(dados.fonte.nome || ''), url: String(dados.fonte.url).replace('dublagem.fandom.com/pt-br/', 'dublagem.fandom.com/') }
      : null,
    autoImport: dados.autoImport?.status
      ? { status: String(dados.autoImport.status), em: Number(dados.autoImport.em) || 0 }
      : null,
    ficha: dados.ficha && typeof dados.ficha === 'object' ? normalizarFicha(dados.ficha) : null,
    vozesAdicionais: limparVozes(dados.vozesAdicionais),
    // a ordem da seção "Dubladores desta obra" escolhida pelo admin
    destaque: Array.isArray(dados.destaque) ? destaqueParaGravar(dados.destaque) : [],
    // conferida por você ou importada sozinha (lista "Para conferir" da Auditoria)
    revisao: REVISOES.includes(dados.revisao?.status) ? { status: dados.revisao.status, em: Number(dados.revisao.em) || 0 } : null,
    // o quanto está completa (utils/completudeDublagem.js) e quando o admin conferiu no DubLanet
    completude: dados.completude && typeof dados.completude === 'object' ? dados.completude : null,
    dublanetConferido: Number(dados.dublanetConferido) || 0,
    // o DubLanet estava fora do ar quando a obra foi importada: está na fila "Completar com o DubLanet"
    faltaDublanet: dados.faltaDublanet === true,
    // o DubLanet traz outro dublador para quem já tem voz (o lote anota; o admin vê no título)
    dublanetDiferente: dados.dublanetDiferente?.n
      ? { n: Number(dados.dublanetDiferente.n), url: dados.dublanetDiferente.url || null, texto: String(dados.dublanetDiferente.texto || ''), itens: itensDaDiferenca(dados.dublanetDiferente.itens), topico: topicoLimpo(dados.dublanetDiferente.topico) }
      : null,
  }
}

// as divergências guardadas, limpas (utils/indiceDublanet.js → divergenciasDoTopico)
const ladoLimpo = (lado) => (Array.isArray(lado) ? lado : []).filter((d) => d?.nome).slice(0, 4).map((d) => ({ id: d.id ? String(d.id).slice(0, 80) : null, nome: String(d.nome).slice(0, 120) }))
function itensDaDiferenca(itens) {
  return (Array.isArray(itens) ? itens : []).filter((i) => i?.ator).slice(0, 20)
    .map((i) => ({ ator: String(i.ator).slice(0, 120), atorId: i.atorId ? String(i.atorId).slice(0, 40) : null, personagem: String(i.personagem || '').slice(0, 120), cadastrado: ladoLimpo(i.cadastrado), dublanet: ladoLimpo(i.dublanet) }))
}
// o tópico de onde veio a divergência: { titulo, forum } (o modal mostra "Kim Possible · Animações Ocidentais")
const topicoLimpo = (t) => (t?.titulo ? { titulo: String(t.titulo).slice(0, 200), forum: Number(t.forum) || null } : null)

/* admin (o lote): "o DubLanet tem dados diferentes" — { n, url, texto, itens, topico }, ou null para apagar */
export async function marcarDublanetDiferenteFirebase(chave, valor) {
  if (!firebaseConfigurado || !chave) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc, deleteField } = contexto.firestore
  const dado = valor?.n ? { n: valor.n, url: valor.url || null, texto: String(valor.texto || '').slice(0, 900), itens: itensDaDiferenca(valor.itens), topico: topicoLimpo(valor.topico), em: Date.now() } : deleteField()
  await setDoc(doc(contexto.db, 'dublagens', String(chave)), { chave: String(chave), dublanetDiferente: dado }, { merge: true })
  return true
}

/* admin: guarda o quanto a dublagem está completa (só quando muda; a Auditoria lista as incompletas) */
export async function salvarCompletudeFirebase(chave, completude) {
  if (!firebaseConfigurado || !chave || !completude) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'dublagens', String(chave)), { chave: String(chave), completude }, { merge: true })
  return true
}

/* admin: "conferi no DubLanet" (quando) — ou desfaz (0) */
export async function marcarDublanetConferidoFirebase(chave, quando = Date.now()) {
  if (!firebaseConfigurado || !chave) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc, deleteField } = contexto.firestore
  await setDoc(doc(contexto.db, 'dublagens', String(chave)), { chave: String(chave), dublanetConferido: quando || deleteField() }, { merge: true })
  return true
}

/* Auditoria → "Dublagens incompletas": as marcadas como incompletas (consulta por um campo; sem índice composto) */
export async function listarIncompletasFirebase(limite = 100) {
  if (!firebaseConfigurado) return { itens: [], total: 0 }
  const contexto = await obterContextoFirestore()
  if (!contexto) return { itens: [], total: 0 }
  const { collection, getCount, getDocs, limit, query, where } = contexto.firestore
  const consulta = query(collection(contexto.db, 'dublagens'), where('completude.i', '==', true))
  const [snap, contagem] = await Promise.all([getDocs(query(consulta, limit(limite))), getCount(consulta)])
  return {
    total: contagem.data().count,
    itens: snap.docs.map((d) => {
      const dados = d.data() || {}
      const chave = String(dados.chave || d.id)
      const [tipo, id] = chave.split(':')
      const c = dados.completude || {}
      return {
        chave, tipo, id: Number(id) || id, titulo: c.titulo || dados.fonte?.titulo || '', // sem título: a tela busca no TMDB
        com: Number(c.c) || 0, total: Number(c.t) || 0, em: Number(c.em) || 0,
        dublanetConferido: Number(dados.dublanetConferido) || 0,
        fonte: dados.fonte?.nome || null,
      }
    }),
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
  const montadas = montarGravacoesDublagem(chave, entradas, obra, extras, { apagar: deleteField })
  const { locais } = montadas
  // o índice de quem é dividido em partes vai para a parte certa (indiceDoDublador.js; sem ninguém dividido, igual)
  const gravacoes = await rotearParaAsPartes(contexto, montadas.gravacoes)

  // lotes de até 450 gravações (limite do Firestore é 500)
  for (let i = 0; i < gravacoes.length; i += 450) {
    const lote = gravacoes.slice(i, i + 450)
    const batch = writeBatch(contexto.db)
    for (const [caminho, valor] of lote) batch.set(doc(contexto.db, ...caminho.split('/')), valor, { merge: true })
    try {
      await batch.commit()
      // conta na franquia diária (a importação em lote pausa perto do limite: utils/franquiaDiaria.js)
      anotarGravacoes(custoDasGravacoes(lote.map(([caminho]) => caminho)))
    } catch (erro) {
      if (erro?.code !== 'permission-denied') throw erro
      const motivo = await motivoDaRecusa(contexto, lote, obra)
      if (!motivo) throw erro
      throw Object.assign(new Error(motivo), { mensagem: motivo, causa: erro })
    }
  }
  if (Object.keys(locais).length) juntarNoIndiceLocais(locais)
  return true
}


/*
 * O lote foi recusado (403) e o Firestore não diz por quê. Só nesta hora (custa leituras):
 *   1. a sessão ainda é de admin? (token renovado; sem isso, sair e entrar de novo resolve)
 *   2. algum documento passaria do limite das regras? (utils/limitesDublagem.js)
 * → a frase para o aviso, ou null se nenhum dos dois explica
 */
async function motivoDaRecusa(contexto, lote, obra = {}) {
  try {
    const token = await contexto.auth?.currentUser?.getIdTokenResult(true)
    if (token && token.claims?.admin !== true) return 'Não salvou: sua sessão está sem a permissão de admin. Saia e entre de novo.'
    const { doc, getDoc, deleteField } = contexto.firestore
    const comLimite = gravacoesComLimite(lote)
    const lidos = await Promise.all(comLimite.map(([caminho]) => getDoc(doc(contexto.db, ...caminho.split('/')))))
    const atuais = Object.fromEntries(comLimite.map(([caminho], i) => [caminho, lidos[i].exists() ? lidos[i].data() : null]))
    // o índice de um dublador foi dividido em partes com esta tela aberta (o registro guardado era velho):
    // as regras recusam obras no principal. Relê o registro: a próxima tentativa já vai para a parte certa
    const dividido = comLimite.find(([caminho, valor]) => /^dubladores\/[^/]+$/.test(caminho) && valor?.obras && Number(atuais[caminho]?.partes) > 0)
    if (dividido) {
      esquecerRegistroDePartes()
      return `Não salvou: o índice de ${atuais[dividido[0]]?.nome || dividido[0].split('/')[1]} acabou de ser dividido em partes. Tente de novo.`
    }
    const apagar = deleteField()
    const excedidos = conferirLimites(lote, atuais, (v) => typeof v?.isEqual === 'function' && v.isEqual(apagar))
      .map((e) => (e.caminho.startsWith('dublagens/') ? { ...e, nome: obra.titulo || e.nome } : e))
    console.warn('[Must Watch] Lote de dublagem recusado; acima do limite:', excedidos)
    return avisoDosLimites(excedidos)
  } catch (erro) {
    console.warn('[Must Watch] Não deu para descobrir por que o lote foi recusado:', erro)
    return null
  }
}

/* Um ator só (modal de cadastro manual) */
export async function salvarDublagemFirebase(chave, ator, lista = [], anteriores = [], obra = {}) {
  return salvarDublagensEmLoteFirebase(chave, [{ ator, lista, anteriores }], obra)
}

/*
 * Auditoria → "Versões trocadas" (utils/versoesTrocadas.js): a ficha consertada e as listas dos
 * atores que mudaram, numa gravação só (só esses campos; o resto do documento fica). O índice dos
 * dubladores e a página dos estúdios se acertam na rotina de domingo (functions/estudiosVersoes.js).
 */
export async function gravarVersoesConsertadasFirebase(chave, ficha, listas = {}) {
  if (!firebaseConfigurado || !chave) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, updateDoc } = contexto.firestore
  const campos = { ficha: normalizarFicha(ficha) }
  for (const [atorId, lista] of Object.entries(listas)) campos[`atores.${atorId}.lista`] = lista
  await updateDoc(doc(contexto.db, 'dublagens', String(chave)), campos)
  return true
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
/*
 * As mais recentes primeiro (12/2026: o lote do DubLanet põe milhares aqui); fonte: só as de uma fonte
 * ('DubLanet', 'Dublagem Wiki', 'AniList'). A ordem usa os índices compostos de firestore.indexes.json
 * (revisao.status + [fonte.nome] + revisao.em): enquanto o índice não existe (antes da publicação), volta
 * à consulta sem ordem.
 */
export async function listarParaConferirFirebase(limite = 50, { fonte = '' } = {}) {
  if (!firebaseConfigurado) return { itens: [], total: 0 }
  const contexto = await obterContextoFirestore()
  if (!contexto) return { itens: [], total: 0 }
  const { collection, getCount, getDocs, limit, orderBy, query, where } = contexto.firestore
  const filtros = [where('revisao.status', '==', 'automatica'), ...(fonte ? [where('fonte.nome', '==', fonte)] : [])]
  const consulta = query(collection(contexto.db, 'dublagens'), ...filtros)
  const ordenada = getDocs(query(consulta, orderBy('revisao.em', 'desc'), limit(limite))).catch((erro) => {
    if (erro?.code !== 'failed-precondition') throw erro
    console.warn('[Must Watch] Para conferir: o índice da ordem ainda não existe; a lista vem sem ordem.')
    return getDocs(query(consulta, limit(limite)))
  })
  const [snap, contagem] = await Promise.all([ordenada, getCount(consulta)])
  return {
    total: contagem.data().count,
    itens: snap.docs.map(itemParaConferir),
  }
}

/*
 * O progresso da conferência: 3 contagens (cada uma ~1 leitura a cada mil documentos), pelo índice
 * revisao.status + revisao.em que a lista já usa. desde: o começo da "semana" (ms).
 * → { automaticas, conferidas, semana }
 */
export async function contarConferenciaFirebase(desde = 0) {
  if (!firebaseConfigurado) return { automaticas: 0, conferidas: 0, semana: 0 }
  const contexto = await obterContextoFirestore()
  if (!contexto) return { automaticas: 0, conferidas: 0, semana: 0 }
  const { collection, getCount, query, where } = contexto.firestore
  const colecao = collection(contexto.db, 'dublagens')
  const status = (s) => where('revisao.status', '==', s)
  const [automaticas, conferidas, semana] = await Promise.all([
    getCount(query(colecao, status('automatica'))),
    getCount(query(colecao, status('conferida'))),
    getCount(query(colecao, status('conferida'), where('revisao.em', '>=', desde))),
  ])
  return { automaticas: automaticas.data().count, conferidas: conferidas.data().count, semana: semana.data().count }
}

/* um documento de dublagens/ → o item da lista "Para conferir" */
function itemParaConferir(d) {
  const dados = d.data() || {}
  const [tipo, id] = String(dados.chave || d.id).split(':')
  return {
    chave: String(dados.chave || d.id), tipo, id: Number(id) || id,
    pagina: dados.fonte?.titulo || null,
    fonte: dados.fonte?.nome || '', // de onde veio (DubLanet, Dublagem Wiki, AniList): o selo da lista
    vozes: Object.values(dados.atores || {}).filter((a) => a?.lista?.length).length,
    em: Number(dados.revisao?.em) || 0,
  }
}

/*
 * "Para conferir" pela popularidade: fila = as chaves na ordem do ranking (utils/conferirPorPopularidade.js).
 * Consulta de 30 em 30 (documentId in + status automática) e para ao juntar o limite ou no teto de
 * lotes: cada documento achado é 1 leitura e cada lote vazio, 1 — o mesmo custo da ordem por data.
 * → { itens (na ordem da fila), total (todas para conferir, da fonte escolhida), consultas }
 */
export async function listarParaConferirPorFilaFirebase(fila = [], limite = 50, { fonte = '', tamanho = 30, maxLotes = 20 } = {}) {
  if (!firebaseConfigurado) return { itens: [], total: 0, consultas: 0 }
  const contexto = await obterContextoFirestore()
  if (!contexto) return { itens: [], total: 0, consultas: 0 }
  const { collection, documentId, getCount, getDocs, query, where } = contexto.firestore
  const filtros = [where('revisao.status', '==', 'automatica'), ...(fonte ? [where('fonte.nome', '==', fonte)] : [])]
  const colecao = collection(contexto.db, 'dublagens')
  const contagem = getCount(query(colecao, ...filtros))
  const achadas = []
  let consultas = 0
  for (let i = 0; i < fila.length && achadas.length < limite && consultas < maxLotes; i += tamanho) {
    const lote = fila.slice(i, i + tamanho)
    const snap = await getDocs(query(colecao, where(documentId(), 'in', lote), ...filtros))
    consultas += 1
    const porChave = new Map(snap.docs.map((d) => [d.id, itemParaConferir(d)]))
    for (const chave of lote) if (porChave.has(chave)) achadas.push(porChave.get(chave))
  }
  return { itens: achadas.slice(0, limite), total: (await contagem).data().count, consultas }
}

/*
 * "Completar com o DubLanet" (Importar dublagens), de 25 em 25, pela ordem do id:
 *   fila 'dublanet': as que ficaram esperando o DubLanet (faltaDublanet == true; saem ao completar);
 *   fila 'conferir': todas as importadas sozinhas e ainda não conferidas.
 * O documento lido já vem no formato do app (lido), para a ferramenta não ler de novo.
 *   depoisDe: o id da última do bloco anterior ('' = do começo)
 * → { itens: [{ chave, tipo, id, lido }], ultimo, fim }
 */
const FILTRO_DA_FILA = { dublanet: ['faltaDublanet', true], conferir: ['revisao.status', 'automatica'] }

export async function listarParaCompletarFirebase(depoisDe = '', limite = 25, fila = 'conferir') {
  if (!firebaseConfigurado) return { itens: [], ultimo: depoisDe, fim: true }
  const contexto = await obterContextoFirestore()
  if (!contexto) return { itens: [], ultimo: depoisDe, fim: true }
  const { collection, documentId, getDocs, limit, orderBy, query, startAfter, where } = contexto.firestore
  const [campo, valor] = FILTRO_DA_FILA[fila] || FILTRO_DA_FILA.conferir
  const partes = [where(campo, '==', valor), orderBy(documentId())]
  if (depoisDe) partes.push(startAfter(String(depoisDe)))
  const snap = await getDocs(query(collection(contexto.db, 'dublagens'), ...partes, limit(limite)))
  const itens = snap.docs.map((d) => {
    const dados = d.data() || {}
    const chave = String(dados.chave || d.id)
    const [tipo, id] = chave.split(':')
    return { chave, tipo, id: Number(id) || id, lido: lerDocumentoDublagem(dados) }
  })
  return { itens, ultimo: snap.docs.length ? snap.docs[snap.docs.length - 1].id : depoisDe, fim: snap.docs.length < limite }
}

/* quantas esperam o DubLanet (a contagem do Firestore: 1 leitura a cada 1.000) */
export async function contarFaltaDublanetFirebase() {
  if (!firebaseConfigurado) return 0
  const contexto = await obterContextoFirestore()
  const { collection, getCount, query, where } = contexto?.firestore || {}
  if (typeof getCount !== 'function') return 0
  return (await getCount(query(collection(contexto.db, 'dublagens'), where('faltaDublanet', '==', true)))).data().count
}

/* põe a obra na fila "Completar com o DubLanet" (true) ou tira (false), sem mexer nos dubladores */
export async function marcarFaltaDublanetFirebase(chave, falta = true) {
  if (!firebaseConfigurado || !chave) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc, deleteField } = contexto.firestore
  await setDoc(doc(contexto.db, 'dublagens', String(chave)), { chave: String(chave), faltaDublanet: falta ? true : deleteField() }, { merge: true })
  return true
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

/*
 * "Nomes dos personagens" (Admin → Importar dublagens): as dublagens de 50 em 50, pela ordem do
 * documento, só com o que a ferramenta usa. depoisDe: o id do último documento da página anterior.
 * → { obras: [{ chave, fonte, atores }], ultimo: id | null (null = acabou) }
 */
export async function lerDublagensEmPaginasFirebase(depoisDe = '', tamanho = 50) {
  if (!firebaseConfigurado) return { obras: [], ultimo: null }
  const contexto = await obterContextoFirestore()
  if (!contexto) return { obras: [], ultimo: null }
  const { collection, documentId, getDocs, limit, orderBy, query, startAfter } = contexto.firestore
  const partes = [orderBy(documentId()), ...(depoisDe ? [startAfter(depoisDe)] : []), limit(tamanho)]
  const snap = await getDocs(query(collection(contexto.db, 'dublagens'), ...partes))
  const obras = snap.docs.map((d) => {
    const dados = d.data() || {}
    return { chave: String(dados.chave || d.id), fonte: dados.fonte || null, atores: dados.atores && typeof dados.atores === 'object' ? dados.atores : {} }
  })
  return { obras, ultimo: snap.docs.length === tamanho ? snap.docs[snap.docs.length - 1].id : null }
}

/* grava só o nome brasileiro de cada personagem (atores.{id}.personagem): 1 gravação, nada mais muda */
export async function gravarPersonagensDaObraFirebase(chave, nomes = {}, listas = {}) {
  const pares = Object.entries(nomes).filter(([id, nome]) => /^\d+$/.test(id) && nome)
  // as listas com a foto do personagem (utils/personagemDublado.js → imagensParaGravar)
  const comFotos = Object.entries(listas).filter(([id, lista]) => /^\d+$/.test(id) && Array.isArray(lista) && lista.length)
  if (!firebaseConfigurado || !chave || (!pares.length && !comFotos.length)) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, updateDoc } = contexto.firestore
  await updateDoc(doc(contexto.db, 'dublagens', String(chave)), {
    ...Object.fromEntries(pares.map(([id, nome]) => [`atores.${id}.personagem`, String(nome).slice(0, 200)])),
    ...Object.fromEntries(comFotos.map(([id, lista]) => [`atores.${id}.lista`, lista])),
  })
  anotarGravacoes(1)
  return true
}
