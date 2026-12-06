/*
 * Avisos para o admin no celular: chegou um relato, um pedido de editor ou alguém entrou na lista
 * de espera → notificação na hora, sem precisar abrir o painel.
 *
 * Quem recebe e o quê: `admin/avisos` ({ uids: { [uid]: { relatos, editores, lista, falecimentos, documentos } } }), que só o
 * servidor lê (sem regra no Firestore = ninguém do app lê nem grava). O admin liga e desliga em
 * Admin → Integrações e testes (função avisosAdminPreferencias). Os aparelhos são os mesmos dos
 * avisos de episódio (usuarios/{uid}/aparelhos): é preciso ter ligado "Avisos no celular" ali.
 *
 * Custo: cada documento novo dispara 1 leitura das preferências + 1 dos aparelhos de cada admin
 * com aquele tipo ligado. Nada roda quando nada chega.
 *
 * Os gatilhos do Firestore rodam na mesma região do banco: se o deploy reclamar da região,
 * troque REGIAO_BANCO abaixo pela do banco (Console → Firestore → local).
 */
const { aparelhosDoUsuario, enviar, soOsTokens } = require('./notificacoes')

const REGIAO_BANCO = 'southamerica-east1'
const DOC_PREFERENCIAS = ['admin', 'avisos']
// falecimentos: a rotina semanal do Wikidata (falecimentos.js) marcou ou pede conferência
// documentos: a rotina de domingo (vinculos.js) achou um documento acima de 50% de 1 MB
// custo: o freio de custo ligou sozinho (freioDeCusto.js)
const TIPOS = ['relatos', 'editores', 'lista', 'falecimentos', 'documentos', 'custo', 'dublanet']
const PADRAO = { relatos: true, editores: true, lista: true, falecimentos: true, documentos: true, custo: true, dublanet: true }
const LIMITE_DOC = 1_048_576
const ALERTA_DOC = 0.5

const ROTULO_RELATO = { problema: 'Algo não funciona', dublagem: 'Dublagem errada', ideia: 'Sugestão', importacao: 'Caso de importação' }
const ROTULO_PEDIDO = { atores: 'tirar dubladores', ficha: 'mudar a ficha', obra: 'apagar a dublagem inteira' }

const cortar = (texto, max) => {
  const t = String(texto || '').replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

/* o documento novo → { titulo, corpo, link, tag } da notificação (null = não avisa) */
function mensagemAdmin(tipo, d = {}) {
  if (tipo === 'relatos') {
    const quem = d.autor?.nome || d.autor?.email || 'Alguém'
    return {
      titulo: `Novo relato · ${ROTULO_RELATO[d.tipo] || 'Relato'}`,
      corpo: `${cortar(quem, 40)}: ${cortar(d.texto, 140)}`,
      link: '/admin/relatos',
      tag: 'admin-relatos',
    }
  }
  if (tipo === 'editores') {
    const quem = d.nome || d.email || 'Um editor'
    const obra = d.titulo || d.chave || 'uma obra'
    return {
      titulo: 'Pedido de editor',
      corpo: `${cortar(quem, 40)} pediu para ${ROTULO_PEDIDO[d.tipo] || 'mudar'} em ${cortar(obra, 60)}.`,
      link: '/admin/editores',
      tag: 'admin-editores',
    }
  }
  if (tipo === 'lista') {
    const quem = d.nome || d.email || 'Alguém'
    const de = d.origem || d.canal
    return {
      titulo: 'Lista de espera',
      corpo: `${cortar(quem, 40)} pediu convite${de ? ` (veio por ${cortar(de, 30)})` : ''}.`,
      link: '/admin/divulgacao?aba=lista',
      tag: 'admin-lista',
    }
  }
  return null
}

/*
 * indices/saude (vinculos.js → registrarSaude) → os documentos grandes [{ nome, pct }] (também no
 * resumo diário da Visão geral: resumoAdmin.js) e o aviso no celular, ou null.
 * Dublador e índice da Busca não se dividem sozinhos: acima de 50% é hora de planejar (o índice
 * do dublador trava em 2600 obras, ~75% com o índice enxuto). Os estúdios se dividem sozinhos: ficam de fora.
 */
function documentosGrandes(saude = {}, limite = Number(saude?.limite) || LIMITE_DOC) {
  const pct = (bytes) => Math.round((Number(bytes) / limite) * 100)
  return [
    ...(saude?.dubladores || []).filter((d) => d.bytes > ALERTA_DOC * limite).map((d) => ({ nome: d.nome || d.id, pct: pct(d.bytes) })),
    ...(saude?.busca?.bytes > ALERTA_DOC * limite ? [{ nome: 'índice da Busca', pct: pct(saude.busca.bytes) }] : []),
  ]
}

function mensagemDocumentos(saude = {}) {
  const grandes = documentosGrandes(saude).map((d) => `${d.nome} (${d.pct}%)`)
  if (!grandes.length) return null
  return {
    titulo: 'Documento perto do limite',
    corpo: `Acima de 50% de 1 MB: ${grandes.slice(0, 3).join(', ')}${grandes.length > 3 ? ` e mais ${grandes.length - 3}` : ''}.`,
    link: '/admin/base-de-dados',
    tag: 'admin-documentos',
  }
}

/* preferências gravadas → os uids que querem esse tipo (sem quem criou o documento) */
function quemRecebe(preferencias = {}, tipo, autorUid = '') {
  return Object.entries(preferencias.uids || {})
    .filter(([uid, p]) => uid !== autorUid && ({ ...PADRAO, ...(p || {}) })[tipo] === true && p?.ativo !== false)
    .map(([uid]) => uid)
}

/* o que o admin mandou gravar → só os três tipos, em booleano */
function limparPreferencias(dados = {}) {
  const limpo = { ativo: dados.ativo !== false }
  for (const t of TIPOS) limpo[t] = dados[t] !== false
  return limpo
}

/*
 * Manda { titulo, corpo, link, tag } a cada admin que quer esse tipo (também para as rotinas:
 * falecimentos.js, vinculos.js). 1 leitura das preferências + 1 dos aparelhos de cada admin.
 */
async function avisarAdmins(db, tipo, mensagem, autorUid = '') {
  if (!mensagem) return 0
  const { getMessaging } = require('firebase-admin/messaging')
  const { logger } = require('firebase-functions')
  const snap = await db.collection(DOC_PREFERENCIAS[0]).doc(DOC_PREFERENCIAS[1]).get()
  const uids = quemRecebe(snap.exists ? snap.data() : {}, tipo, autorUid)
  for (const uid of uids) {
    try {
      const tokens = soOsTokens(await aparelhosDoUsuario(db, uid))
      await enviar(db, getMessaging(), tokens, { ...mensagem, imagem: null }, logger)
    } catch (erro) {
      logger.warn(`Aviso ao admin (${tipo}) falhou: ${erro.message}`)
    }
  }
  return uids.length
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onDocumentCreated } = require('firebase-functions/v2/firestore')
  const { onCall } = require('firebase-functions/v2/https')
  const { adminRequired } = require('./comum')
  const refPreferencias = () => db.collection(DOC_PREFERENCIAS[0]).doc(DOC_PREFERENCIAS[1])

  const avisar = (tipo, dados, autorUid) => avisarAdmins(db, tipo, mensagemAdmin(tipo, dados), autorUid)

  const gatilho = (caminho, tipo, autor) => onDocumentCreated({ document: caminho, region: REGIAO_BANCO }, async (evento) => {
    const dados = evento.data?.data() || {}
    await avisar(tipo, dados, autor(dados, evento.params))
  })
  exports.avisoAdminRelato = gatilho('relatos/{id}', 'relatos', (d) => d.autor?.uid || '')
  exports.avisoAdminEditor = gatilho('pedidosExclusao/{id}', 'editores', (d) => d.uid || '')
  exports.avisoAdminLista = gatilho('pedidosConvite/{uid}', 'lista', (_d, params) => params.uid || '')

  /* admin: lê ({}) ou grava ({ preferencias }) as próprias preferências; devolve se há aparelho */
  exports.avisosAdminPreferencias = onCall(REGION_OPTIONS, async (request) => {
    const uid = adminRequired(request)
    const ref = refPreferencias()
    if (request.data?.preferencias && typeof request.data.preferencias === 'object') {
      await ref.set({ uids: { [uid]: limparPreferencias(request.data.preferencias) } }, { merge: true })
    }
    const [snap, aparelhos] = await Promise.all([ref.get(), aparelhosDoUsuario(db, uid)])
    const minhas = snap.exists ? snap.data()?.uids?.[uid] : null
    return { preferencias: minhas ? limparPreferencias(minhas) : { ...PADRAO, ativo: false }, aparelhos: aparelhos.length }
  })
}

module.exports = { registrar, mensagemAdmin, mensagemDocumentos, documentosGrandes, avisarAdmins, quemRecebe, limparPreferencias, TIPOS }
