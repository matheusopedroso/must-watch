/*
 * Perfil de EDITOR: quem sobe dublagens pela página da obra sem ser admin.
 *
 * O editor NÃO grava direto no Firestore (as regras continuam só do admin) e também não manda
 * gravações prontas: manda só O QUE QUER na obra — os dubladores de cada ator, a ficha, a fonte.
 * O servidor lê a obra como está no banco e monta TUDO com a mesma regra do app
 * (src/utils/gravacoesDublagem.js, empacotada em gerado/dublagem.cjs pelo `npm run build:funcoes`):
 * os índices dos dubladores e dos atores, o índice de pessoas locais e os estúdios novos.
 * Assim o editor não alcança nada fora da obra aberta, nem consegue apagar pelo índice.
 *
 *   - quem é editor: editores/{uid}.ativo, lido a cada chamada → desligar vale na hora
 *   - atores: só do elenco da obra no TMDB; nome e foto vêm do TMDB (não do editor)
 *   - não apaga: cada dublador que estava na lista do ator tem de continuar nela (pela pessoa,
 *     não pela contagem); tirar ator ou versão da ficha também não. Isso vira pedido de exclusão
 *     (pedirExclusaoEditor), que o admin aprova em Admin → Editores
 *   - obra conferida pelo admin: travada (a mudança vira pedido)
 *   - tetos: obras diferentes por dia (editores/{uid}.limiteDia, padrão 30), chamadas por dia,
 *     intervalo entre chamadas, atores por chamada, estúdios novos por chamada, tamanho dos textos
 *   - nome de dublador, de ator e de pessoa local que já existem não mudam pelo editor
 *   - histórico: edicoes/{id} com quem, quando, a obra (do TMDB), e os atores tocados antes/depois
 *     (o "antes" é o do banco), a ficha e a fonte → o admin desfaz em Admin → Editores
 *
 * definirEditor (admin) liga/desliga (claim `editor` para o app mostrar as ferramentas, e
 * editores/{uid}, que é o que vale aqui). Testes em tests/editores-servidor.test.mjs.
 */
const { HttpsError } = require('firebase-functions/v2/https')
const { montarGravacoesDublagem, normalizarFicha, idLocalDe, limparNomeEstudio, slugEstudio, nomesDoEstudio, rotearGravacoesDoDublador } = require('./gerado/dublagem.cjs')
const { lerRegistroDePartes } = require('./indiceDublador')

const LIMITE_PADRAO = 30
const CHAMADAS_POR_OBRA = 10        // chamadas por dia = limite de obras × isto
const INTERVALO_MS = 2000           // entre uma gravação e outra
const MAX_ATORES = 60
const MAX_LISTA = 10
const MAX_VERSOES = 10
const MAX_ESTUDIOS_NOVOS = 5        // estúdios criados por chamada
const MAX_ESTUDIOS_DIA = 20         // e por dia
const MAX_PESSOAS_NOVAS = 20        // dubladores novos (documentos criados) por chamada
const MAX_PESSOAS_DIA = 100         // e por dia
const TMDB_CACHE_MS = 5 * 60 * 1000
const MAX_TEXTO = 500
const MAX_PEDIDOS_ABERTOS = 20
const TMDB_API = 'https://api.themoviedb.org/3'

/* 'AAAA-MM-DD' no fuso de São Paulo */
const diaLocal = (ms = Date.now()) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })

const ehObjeto = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v))
const ehChaveObra = (c) => /^(filme|serie):\d{1,10}$/.test(String(c || ''))
const texto = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)

/*
 * Qualquer dado que vem do editor: só dados simples, com tamanho e profundidade limitados, e
 * sem chaves "__…" (nenhum marcador de apagar passa daqui). → o erro (texto) ou null.
 */
function conferirValor(v, profundidade = 0) {
  if (profundidade > 9) return 'dados aninhados demais'
  if (v === null || v === undefined || typeof v === 'boolean') return null
  if (typeof v === 'number') return Number.isFinite(v) ? null : 'número inválido'
  if (typeof v === 'string') return v.length <= MAX_TEXTO ? null : 'texto longo demais'
  if (Array.isArray(v)) {
    if (v.length > MAX_ATORES) return 'lista longa demais'
    for (const x of v) { const e = conferirValor(x, profundidade + 1); if (e) return e }
    return null
  }
  if (ehObjeto(v)) {
    const chaves = Object.keys(v)
    if (chaves.length > 40) return 'campos demais'
    for (const k of chaves) {
      if (!k || k.length > 60 || k.startsWith('__') || /[./]/.test(k)) return 'campo inválido'
      const e = conferirValor(v[k], profundidade + 1)
      if (e) return e
    }
    return null
  }
  return 'tipo de dado inválido'
}

const listaDe = (valor) => (Array.isArray(valor?.lista) ? valor.lista : (valor?.nome ? [valor] : [])).filter((d) => d?.nome)
const versoesDe = (ficha) => (Array.isArray(ficha?.versoes) ? ficha.versoes : [])
/* a pessoa do dublador: id do TMDB, ou o id local ("mw-nome") */
const pessoaDe = (d) => (Number(d?.id) > 0 ? `t${Number(d.id)}` : `l${d?.local || idLocalDe(d?.nome) || ''}`)
/*
 * Um dublador como o editor mandou → só o que é seguro: o id local vira caminho de documento
 * (dubladores/mw-…), então só no formato certo (senão é refeito pelo nome); a foto só como
 * caminho de imagem do TMDB.
 */
function limparDublador(d) {
  const local = typeof d.local === 'string' && /^mw-[a-z0-9-]{1,87}$/.test(d.local) ? d.local : null
  const foto = typeof d.foto === 'string' && /^\/[\w.-]{1,120}$/.test(d.foto) ? d.foto : null
  const id = Number(d.id) > 0 && Number.isInteger(Number(d.id)) ? Number(d.id) : null
  return { ...d, id, local: id ? null : (local || idLocalDe(d.nome)), foto }
}
const nomesDosEstudiosDe = (d) => [d?.estudio, ...(Array.isArray(d?.estudios) ? d.estudios.map((e) => e?.nome) : [])].filter(Boolean)

/*
 * Confere o pedido do editor contra a obra como está no banco (`atual`) e o elenco do TMDB
 * (`elenco`: Map id → { nome, foto }). → { ok: true, entradas, ficha, fonte, estudiosNovos, tocados }
 * ou { ok: false, motivo, erro } — motivo: 'invalido' | 'exclusao' | 'conferida'.
 *   entradas: [{ ator, lista, anteriores }] prontas para montarGravacoesDublagem (anteriores = banco)
 */
function conferirPedido({ chave, entradas, ficha, fonte }, atual, elenco) {
  const falha = (motivo, erro) => ({ ok: false, motivo, erro })
  if (!ehChaveObra(chave)) return falha('invalido', 'Obra inválida.')
  if (atual?.revisao?.status === 'conferida') return falha('conferida', 'Esta obra já foi conferida pelo admin: mande um pedido.')
  if (!Array.isArray(entradas) || entradas.length > MAX_ATORES) return falha('invalido', 'Atores demais de uma vez.')
  const erroDados = conferirValor({ entradas, ficha, fonte })
  if (erroDados) return falha('invalido', `Dado recusado: ${erroDados}.`)

  const prontas = []
  const vistos = new Set()
  const estudios = []
  for (const e of entradas) {
    const atorId = Number(e?.ator?.id)
    if (!Number.isInteger(atorId) || atorId <= 0 || vistos.has(atorId)) return falha('invalido', 'Ator inválido.')
    vistos.add(atorId)
    const doTmdb = elenco.get(atorId)
    if (!doTmdb) return falha('invalido', 'Esse ator não está no elenco desta obra.')
    if (!Array.isArray(e.lista) || e.lista.length > MAX_LISTA || !e.lista.every((d) => ehObjeto(d) && texto(d.nome, 120))) {
      return falha('invalido', 'Lista de dubladores inválida.')
    }
    const lista = e.lista.map(limparDublador)
    if (lista.some((d) => !d.id && !d.local)) return falha('invalido', 'Nome de dublador inválido.')
    const anteriores = listaDe(atual?.atores?.[String(atorId)])
    if (!lista.length && !anteriores.length) continue
    // não apaga: cada pessoa que estava continua (trocar uma por outra é tirar uma)
    const agora = new Set(lista.map(pessoaDe))
    if (anteriores.some((d) => !agora.has(pessoaDe(d)))) return falha('exclusao', 'Tirar um dublador precisa da aprovação do admin.')
    // estúdios: só os que esta mudança traz (o que já estava não conta)
    const jaTinha = new Set(anteriores.flatMap(nomesDosEstudiosDe).map((n) => limparNomeEstudio(n)))
    for (const d of lista) for (const n of nomesDosEstudiosDe(d)) if (!jaTinha.has(limparNomeEstudio(n))) estudios.push(n)
    prontas.push({
      // nome e foto do TMDB; o personagem e o nome de exibição (latino) vêm do app, só para esta obra.
      // O nome brasileiro do personagem (da ficha) vem do app ou, sem ele, fica o já gravado
      ator: {
        id: atorId, nome: doTmdb.nome, foto: doTmdb.foto, personagem: texto(e.ator.personagem, 200), exibicao: texto(e.ator.nome, 120),
        personagemBr: texto(e.ator.personagemBr, 200) || texto(atual?.atores?.[String(atorId)]?.personagem, 200),
      },
      lista,
      anteriores,
    })
  }

  let fichaLimpa
  if (ficha !== undefined && ficha !== null) {
    if (!ehObjeto(ficha)) return falha('invalido', 'Ficha inválida.')
    fichaLimpa = normalizarFicha(ficha)
    if (fichaLimpa.versoes.length > MAX_VERSOES) return falha('invalido', 'Versões demais.')
    const antes = versoesDe(atual?.ficha)
    if (fichaLimpa.versoes.length < antes.length) return falha('exclusao', 'Tirar uma versão da ficha precisa da aprovação do admin.')
    const jaTinha = new Set(antes.map((v) => limparNomeEstudio(v?.estudio)).filter(Boolean))
    for (const v of fichaLimpa.versoes) if (v.estudio && !jaTinha.has(limparNomeEstudio(v.estudio))) estudios.push(v.estudio)
  }
  let fonteLimpa
  // a fonte (crédito e a página da wiki que a Auditoria acompanha) o editor só põe se não houver
  if (fonte !== undefined && fonte !== null && !atual?.fonte?.url) {
    if (!ehObjeto(fonte) || !/^https:\/\/[^\s]{4,490}$/.test(String(fonte.url || ''))) return falha('invalido', 'Fonte inválida.')
    fonteLimpa = { nome: texto(fonte.nome, 80) || 'Fonte', url: String(fonte.url), titulo: texto(fonte.titulo, 300), pageid: fonte.pageid, revid: fonte.revid, anoPagina: fonte.anoPagina }
  }
  if (!prontas.length && !fichaLimpa && !fonteLimpa) return falha('invalido', 'Nada para gravar.')

  // candidatos a estúdio novo (o servidor confere quais já existem antes de criar)
  // "Delart/Wan Marc" cria os dois (src/utils/nomeEstudio.js → nomesDoEstudio), nunca o junto
  const estudiosNovos = [...new Set(estudios.flatMap(nomesDoEstudio))].slice(0, 40)
  return { ok: true, entradas: prontas, ficha: fichaLimpa, fonte: fonteLimpa, estudiosNovos, tocados: prontas.map((p) => String(p.ator.id)) }
}

/*
 * Tetos do dia: obras diferentes, chamadas, intervalo, e o que a gravação cria (dubladores e
 * estúdios novos). `criados`: { pessoas, estudios } desta chamada.
 * → { pode, uso, restantes, erro }
 */
function contarUso(uso, chave, limite = LIMITE_PADRAO, agora = Date.now(), criados = { pessoas: 0, estudios: 0 }) {
  const dia = diaLocal(agora)
  const doDia = uso?.dia === dia
  const obras = doDia && Array.isArray(uso.obras) ? uso.obras : []
  const chamadas = doDia ? Number(uso.chamadas) || 0 : 0
  const pessoas = doDia ? Number(uso.pessoas) || 0 : 0
  const estudios = doDia ? Number(uso.estudios) || 0 : 0
  const nao = (erro) => ({ pode: false, erro })
  if (uso?.ultima && agora - Number(uso.ultima) < INTERVALO_MS) return nao('Calma: espere uns segundos entre uma gravação e outra.')
  if (chamadas >= limite * CHAMADAS_POR_OBRA) return nao('Muitas gravações hoje. Amanhã libera de novo.')
  if (criados.pessoas > MAX_PESSOAS_NOVAS) return nao(`São dubladores novos demais de uma vez (até ${MAX_PESSOAS_NOVAS}). Grave em partes.`)
  if (pessoas + criados.pessoas > MAX_PESSOAS_DIA) return nao('Limite de dubladores novos por hoje. Amanhã libera de novo.')
  if (criados.estudios > MAX_ESTUDIOS_NOVOS) return nao(`São estúdios novos demais de uma vez (até ${MAX_ESTUDIOS_NOVOS}).`)
  if (estudios + criados.estudios > MAX_ESTUDIOS_DIA) return nao('Limite de estúdios novos por hoje. Amanhã libera de novo.')
  const nova = !obras.includes(chave)
  if (nova && obras.length >= limite) return nao(`Você chegou ao limite de ${limite} obras hoje. Amanhã libera de novo.`)
  const lista = nova ? [...obras, chave] : obras
  return {
    pode: true,
    uso: { dia, obras: lista, chamadas: chamadas + 1, ultima: agora, pessoas: pessoas + criados.pessoas, estudios: estudios + criados.estudios },
    restantes: Math.max(0, limite - lista.length),
  }
}

/* antes de qualquer consulta: intervalo entre tentativas (as que falham também contam) */
/* (gravar e pedir têm relógios separados: o app pede a exclusão e grava o resto em seguida) */
function podeTentar(dadosEditor, campo = 'ultimaTentativa', agora = Date.now()) {
  const ultima = Number(dadosEditor?.[campo]) || 0
  return agora - ultima >= INTERVALO_MS
}

/*
 * A guarda do editor (vem depois do authRequired de comum.js): ativo no banco, em editores/{uid} —
 * a claim `editor` só sai do token na próxima renovação, então quem foi desligado perde na hora.
 *   intervalo  o campo do relógio (podeTentar): sem pressa entre gravações, e a tentativa fica anotada
 *   mensagem   o que ouve quem não é editor
 * Quem usa: salvarDublagemEditor e pedirExclusaoEditor (aqui), salvarAmostrasVoz (amostrasVoz.js) e
 * dublagemWiki (dublagemWiki.js). → os dados do editor
 */
async function editorAtivoRequired(db, uid, { intervalo = null, mensagem = 'Você não é editor (ou foi desligado).' } = {}) {
  const ref = db.doc(`editores/${uid}`)
  const snap = await ref.get()
  if (!snap.exists || snap.data()?.ativo !== true) throw new HttpsError('permission-denied', mensagem)
  if (intervalo) {
    if (!podeTentar(snap.data(), intervalo)) throw new HttpsError('resource-exhausted', 'Calma: espere uns segundos entre uma gravação e outra.')
    await ref.set({ [intervalo]: Date.now() }, { merge: true })
  }
  return snap.data()
}

/*
 * As gravações finais, prontas para o Admin SDK: a regra do app (montarGravacoesDublagem), mais
 * as proteções dos documentos que não são da obra:
 *   - dublador/ator que já existe: o nome (e o id) não mudam; só as entradas desta obra
 *   - pessoas locais: só as novas entram no índice de busca
 *   existentes: Set com os caminhos ("dubladores/123", "atoresDublados/6384") que já existem
 * → [[caminho, valor, opcoes?]]; opcoes.substituirFicha: a ficha nova troca a anterior inteira
 */
// mais: outros extras da gravação (as pendências mandam revisao: 'automatica', functions/pendencias.js)
function gravacoesDoEditor(chave, conferido, obra, atual, existentes, apagar, agora = Date.now(), mais = {}) {
  const { gravacoes } = montarGravacoesDublagem(chave, conferido.entradas, obra, {
    ...mais,
    ...(conferido.ficha ? { ficha: conferido.ficha } : {}),
    ...(conferido.fonte ? { fonte: conferido.fonte } : {}),
    // as vozes adicionais (o lote do DubLanet: utils/loteDublanet.js → vozesSegurasDoLote), já somadas às da obra
    ...(Array.isArray(conferido.vozesAdicionais) ? { vozesAdicionais: conferido.vozesAdicionais, vozesAntes: atual?.vozesAdicionais || [] } : {}),
    versoesDaObra: versoesDe(atual?.ficha),
  }, { apagar: () => apagar, agora, nomeDoAtor: (a) => a.exibicao || a.nome })
  return gravacoes.map(([caminho, valor]) => {
    if (caminho.startsWith('dubladores/') || caminho.startsWith('atoresDublados/')) {
      if (!existentes.has(caminho)) return [caminho, valor]
      // quem já existe: só as entradas desta obra (obras e vozes adicionais) e a foto do dublador. Só o que veio:
      // `obras: undefined` (o dublador que entra só como voz adicional) o Firestore recusa e o lote inteiro cai
      const dublador = caminho.startsWith('dubladores/')
      const soDaObra = {
        ...(valor.obras ? { obras: valor.obras } : {}),
        ...(dublador && valor.vozesAdicionais ? { vozesAdicionais: valor.vozesAdicionais } : {}),
        ...(dublador && valor.foto ? { foto: valor.foto } : {}),
      }
      return Object.keys(soDaObra).length ? [caminho, soDaObra] : null
    }
    if (caminho === 'indices/pessoasLocais') {
      const pessoas = Object.fromEntries(Object.entries(valor.pessoas || {}).filter(([id]) => !existentes.has(`dubladores/${id}`)))
      return Object.keys(pessoas).length ? [caminho, { ...valor, pessoas }] : null
    }
    if (caminho === `dublagens/${chave}` && conferido.ficha && atual?.ficha) return [caminho, valor, { substituirFicha: true }]
    return [caminho, valor]
  }).filter(Boolean)
}

/* o "antes" e o "depois" que o histórico guarda (só o que a chamada mexeu) */
function fotoDaEdicao(dados, tocados, { ficha = false, fonte = false } = {}) {
  const atores = {}
  for (const id of tocados) atores[id] = listaDe(dados?.atores?.[id])
  return { atores, ...(ficha ? { ficha: dados?.ficha || null } : {}), ...(fonte ? { fonte: dados?.fonte || null } : {}) }
}

/* elenco e dados da obra no TMDB → { obra, elenco: Map(id → { nome, foto }) }; guardado por uns minutos */
const cacheTmdb = new Map()
async function obraNoTmdb(chave, chaveTmdb) {
  const guardado = cacheTmdb.get(chave)
  if (guardado && Date.now() - guardado.em < TMDB_CACHE_MS) return guardado.dados
  const dados = await buscarObraNoTmdb(chave, chaveTmdb)
  if (cacheTmdb.size > 200) cacheTmdb.clear()
  cacheTmdb.set(chave, { em: Date.now(), dados })
  return dados
}
async function buscarObraNoTmdb(chave, chaveTmdb) {
  const [tipo, id] = chave.split(':')
  const serie = tipo === 'serie'
  const url = new URL(`${TMDB_API}/${serie ? 'tv' : 'movie'}/${id}`)
  url.searchParams.set('api_key', chaveTmdb)
  url.searchParams.set('language', 'pt-BR')
  url.searchParams.set('append_to_response', serie ? 'credits,aggregate_credits' : 'credits')
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (!r.ok) throw new Error(`TMDB ${r.status}`)
  const d = await r.json()
  // o personagem também: as pendências da importação casam por ele (functions/pendencias.js)
  const elenco = new Map()
  for (const p of [...(d.aggregate_credits?.cast || []), ...(d.credits?.cast || [])]) {
    const personagem = String(p?.character || require('./gerado/dublagem.cjs').papelPrincipal(p?.roles) || '').slice(0, 200) || null
    if (p?.id && !elenco.has(p.id)) elenco.set(p.id, { nome: String(p.name || '').slice(0, 120), foto: p.profile_path || null, personagem })
  }
  const data = serie ? d.first_air_date : d.release_date
  return {
    obra: { tipo, id: Number(id), titulo: String((serie ? d.name : d.title) || '').slice(0, 200), poster: d.poster_path || null, ano: data ? String(data).slice(0, 4) : null },
    elenco,
  }
}

/* os estúdios criados por um editor entram na lista (indices/estudios), numa transação; sem índice, o domingo cria */
async function atualizarIndiceEstudios(db, estudios) {
  const { aplicarNoIndiceEstudios } = require('./gerado/dublagem.cjs')
  const ref = db.collection('indices').doc('estudios')
  await db.runTransaction(async (t) => {
    const snap = await t.get(ref)
    if (snap.exists) t.set(ref, aplicarNoIndiceEstudios(snap.data(), estudios, Date.now()))
  })
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { defineSecret } = require('firebase-functions/params')
  const { getAuth } = require('firebase-admin/auth')
  const { FieldValue } = require('firebase-admin/firestore')
  const TMDB_KEY = defineSecret('TMDB_KEY') // a mesma do app

  const { adminRequired, authRequired } = require('./comum')
  async function tmdbDaObra(chave) {
    try {
      return await obraNoTmdb(chave, TMDB_KEY.value())
    } catch {
      throw new HttpsError('unavailable', 'Não consegui conferir a obra no TMDB agora. Tente de novo.')
    }
  }

  /* admin: liga/desliga o editor e o limite por dia (sem limite no pedido, mantém o que já tinha) */
  exports.definirEditor = onCall(REGION_OPTIONS, async (request) => {
    adminRequired(request)
    const uid = String(request.data?.uid || '')
    if (!uid || uid.includes('/')) throw new HttpsError('invalid-argument', 'Informe a pessoa.')
    const ativo = request.data?.ativo === true
    const anterior = (await db.doc(`editores/${uid}`).get()).data() || {}
    const pedido = Number(request.data?.limiteDia)
    const limiteDia = Math.min(200, Math.max(1, Math.round(pedido || Number(anterior.limiteDia) || LIMITE_PADRAO)))
    const usuario = await getAuth().getUser(uid)
    const claims = { ...(usuario.customClaims || {}) }
    if (ativo) claims.editor = true
    else delete claims.editor
    await getAuth().setCustomUserClaims(uid, claims)
    await db.doc(`editores/${uid}`).set({
      ativo, limiteDia, nome: usuario.displayName || '', email: usuario.email || '', atualizadoEm: Date.now(),
    }, { merge: true })
    return { uid, ativo, limiteDia }
  })

  /* editor: grava a dublagem da obra (o servidor monta tudo a partir do banco) */
  const { logger } = require('firebase-functions')

  exports.salvarDublagemEditor = onCall({ ...REGION_OPTIONS, timeoutSeconds: 60, secrets: [TMDB_KEY] }, async (request) => {
    const uid = authRequired(request)
    const d = request.data || {}
    const chave = String(d.chave || '')
    if (!ehChaveObra(chave)) throw new HttpsError('invalid-argument', 'Obra inválida.')
    // editor ligado e sem pressa: o intervalo vale antes de qualquer consulta
    const editor = await editorAtivoRequired(db, uid, { intervalo: 'ultimaTentativa' })
    const { obra, elenco } = await tmdbDaObra(chave)
    // o índice de quem é dividido em partes: a entrada vai para a parte certa (indiceDublador.js; o Admin SDK
    // não passa pelas regras, então a consulta é aqui — sem ninguém dividido, a gravação é a de sempre)
    const partesDe = await lerRegistroDePartes(db)

    const resultado = await db.runTransaction(async (t) => {
      const refObra = db.doc(`dublagens/${chave}`)
      const refEditor = db.doc(`editores/${uid}`)
      const [snapObra, snapEditor] = await Promise.all([t.get(refObra), t.get(refEditor)])
      if (snapEditor.data()?.ativo !== true) return { ok: false, motivo: 'invalido', erro: 'Você não é mais editor.' }
      const atual = snapObra.exists ? snapObra.data() : null
      const conferido = conferirPedido({ chave, entradas: d.entradas, ficha: d.ficha, fonte: d.fonte }, atual, elenco)
      if (!conferido.ok) return conferido
      // o que já existe (quem já tem nome não é renomeado) e os estúdios: tudo lido antes de gravar
      const apagar = FieldValue.delete()
      const previa = gravacoesDoEditor(chave, conferido, obra, atual, new Set(), apagar)
      const refsPessoas = previa.map(([c]) => c).filter((c) => c.startsWith('dubladores/') || c.startsWith('atoresDublados/')).map((c) => db.doc(c))
      const refsEstudios = conferido.estudiosNovos.map((n) => [n, db.doc(`estudios/${slugEstudio(n)}`)]).filter(([, r]) => r.id)
      const todas = [...refsPessoas, ...refsEstudios.map(([, r]) => r)]
      const snaps = todas.length ? await t.getAll(...todas) : []
      const existentes = new Set(snaps.filter((s) => s.exists).map((s) => s.ref.path))
      const pessoasCriadas = refsPessoas.filter((r) => r.path.startsWith('dubladores/') && !existentes.has(r.path)).map((r) => r.id)
      const estudiosCriados = refsEstudios.filter(([, r]) => !existentes.has(r.path))
      const conta = contarUso(snapEditor.data()?.uso, chave, Number(snapEditor.data()?.limiteDia) || LIMITE_PADRAO, Date.now(),
        { pessoas: pessoasCriadas.length, estudios: estudiosCriados.length })
      if (!conta.pode) return { ok: false, motivo: 'limite', erro: conta.erro }

      for (const [caminho, valor, opcoes] of rotearGravacoesDoDublador(gravacoesDoEditor(chave, conferido, obra, atual, existentes, apagar), partesDe)) {
        if (opcoes?.substituirFicha) {
          // a ficha troca a anterior inteira (o merge juntaria os campos das versões); os atores
          // vão por caminho ("atores.6384"), senão o update trocaria o mapa de atores todo
          const campos = { ficha: valor.ficha }
          for (const [id, entrada] of Object.entries(valor.atores || {})) campos[`atores.${id}`] = entrada
          if (valor.fonte) campos.fonte = valor.fonte
          t.update(db.doc(caminho), campos)
        } else {
          t.set(db.doc(caminho), valor, { merge: true })
        }
      }
      for (const [nome, ref] of estudiosCriados) t.set(ref, { nome, criadoEm: Date.now(), criadoPor: uid })
      t.set(refEditor, { uso: conta.uso }, { merge: true })

      const partes = { ficha: Boolean(conferido.ficha), fonte: Boolean(conferido.fonte) }
      const depois = {
        atores: Object.fromEntries(conferido.entradas.map((e) => [String(e.ator.id), { lista: e.lista }])),
        ficha: conferido.ficha, fonte: conferido.fonte,
      }
      t.set(db.collection('edicoes').doc(), {
        uid, nome: editor.nome || '', email: editor.email || '',
        chave, titulo: obra.titulo, obra, em: Date.now(),
        atores: Object.fromEntries(conferido.entradas.map((e) => [String(e.ator.id), { id: e.ator.id, nome: e.ator.nome, foto: e.ator.foto, personagem: e.ator.personagem }])),
        // o que esta edição criou (o admin vê no histórico)
        criados: { dubladores: pessoasCriadas, estudios: estudiosCriados.map(([nome]) => nome) },
        antes: fotoDaEdicao(atual, conferido.tocados, partes),
        depois: fotoDaEdicao(depois, conferido.tocados, partes),
        desfeita: false,
      })
      return { ok: true, restantes: conta.restantes, ficha: conferido.ficha || null, estudiosCriados: estudiosCriados.map(([nome, ref]) => ({ id: ref.id, nome })) }
    })
    if (!resultado.ok) {
      const codigo = resultado.motivo === 'invalido' ? 'invalid-argument' : 'failed-precondition'
      throw new HttpsError(codigo, resultado.erro, { motivo: resultado.motivo })
    }
    const { ficha, estudiosCriados, ...resposta } = resultado
    // estúdio novo: já entra na lista de estúdios (indices/estudios), sem esperar o domingo
    if (estudiosCriados?.length) {
      await atualizarIndiceEstudios(db, estudiosCriados)
        .catch((erro) => logger.warn(`Índice de estúdios fica para o domingo: ${erro.message}`))
    }
    // ficha nova: direção e tradução na página da pessoa já, sem esperar o domingo (falhar não desfaz nada)
    if (ficha) {
      await require('./creditosFicha').atualizarCreditosDaFicha(db, chave, ficha, obra)
        .catch((erro) => logger.warn(`Créditos da ficha de ${chave} ficam para o domingo: ${erro.message}`))
    }
    return resposta
  })

  /*
   * editor: pedido de exclusão (ou de mudança numa obra conferida) para o admin aprovar.
   * O "antes" é o do banco e os atores vêm do TMDB; do editor, só o que ele quer que fique.
   */
  exports.pedirExclusaoEditor = onCall({ ...REGION_OPTIONS, secrets: [TMDB_KEY] }, async (request) => {
    const uid = authRequired(request)
    const d = request.data || {}
    const tipo = ['atores', 'ficha', 'obra'].includes(d.tipo) ? d.tipo : null
    const chave = String(d.chave || '')
    if (!tipo || !ehChaveObra(chave)) throw new HttpsError('invalid-argument', 'Pedido inválido.')
    const editor = await editorAtivoRequired(db, uid, { intervalo: 'ultimoPedido' })
    const erroDados = conferirValor({ itens: d.itens, depois: d.depois, motivo: d.motivo })
    if (erroDados) throw new HttpsError('invalid-argument', `Pedido recusado: ${erroDados}.`)
    const abertos = await db.collection('pedidosExclusao').where('uid', '==', uid).where('status', '==', 'pendente').count().get()
    if (abertos.data().count >= MAX_PEDIDOS_ABERTOS) throw new HttpsError('failed-precondition', 'Você já tem pedidos demais esperando o admin.')

    const { obra, elenco } = await tmdbDaObra(chave)
    const atual = (await db.doc(`dublagens/${chave}`).get()).data() || null
    const pedido = { tipo, chave, titulo: obra.titulo, obra, motivo: texto(d.motivo, 300) || '', itens: null, antes: null, depois: null }
    if (tipo === 'atores') {
      if (!Array.isArray(d.itens) || !d.itens.length || d.itens.length > MAX_ATORES) throw new HttpsError('invalid-argument', 'Pedido vazio.')
      const vistos = new Set()
      pedido.itens = d.itens.map((i) => {
        const id = Number(i?.ator?.id)
        const doTmdb = elenco.get(id)
        if (!doTmdb) throw new HttpsError('invalid-argument', 'Esse ator não está no elenco desta obra.')
        if (vistos.has(id)) throw new HttpsError('invalid-argument', 'Ator repetido no pedido.')
        vistos.add(id)
        const depois = Array.isArray(i.depois) ? i.depois.filter((x) => ehObjeto(x) && texto(x.nome, 120)).slice(0, MAX_LISTA).map(limparDublador) : []
        return { ator: { id, nome: doTmdb.nome, foto: doTmdb.foto, personagem: texto(i.ator.personagem, 200) }, antes: listaDe(atual?.atores?.[String(id)]), depois }
      })
    } else if (tipo === 'ficha') {
      pedido.antes = { versoes: versoesDe(atual?.ficha) }
      pedido.depois = normalizarFicha(ehObjeto(d.depois) ? d.depois : { versoes: [] })
    }
    const ref = await db.collection('pedidosExclusao').add({
      ...pedido, uid, nome: editor.nome || '', email: editor.email || '', status: 'pendente', criadoEm: Date.now(),
    })
    return { id: ref.id }
  })
}

module.exports = {
  registrar, conferirPedido, conferirValor, contarUso, podeTentar, editorAtivoRequired, gravacoesDoEditor, fotoDaEdicao, obraNoTmdb, buscarObraNoTmdb, diaLocal, pessoaDe, limparDublador,
  LIMITE_PADRAO,
}
