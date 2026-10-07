/*
 * Pluto TV: grade dos canais ao vivo do Brasil, para o app mostrar
 * "Ao vivo agora na Pluto TV" na página do título (e o que está passando).
 *
 *   pluto/grade → { versao: 2, atualizadoEm, de, ate, total, dados: texto JSON de
 *     { canais: { id: [número, nome, slug, logo] },
 *       programas: [[canalId, início(ms), fim(ms), título, série|null, 'f'|'s', pôster do filme|null]] } }
 *   (série: título = nome da série; episódios seguidos da mesma série viram um bloco)
 *
 * Fonte: API pública NÃO oficial do Pluto TV (api.pluto.tv/v2/channels), a mesma que o site usa.
 * A região vem do IP de quem pede: a função roda em São Paulo, então a grade é a brasileira.
 * Se a API mudar ou falhar, o documento antigo fica (o app esconde o que já acabou) e o log avisa.
 * Gravado como TEXTO (um campo só): nenhum índice e 1 gravação por atualização.
 */
const URL_GRADE = 'https://api.pluto.tv/v2/channels'
const ANTES_MS = 3 * 60 * 60 * 1000  // pega o que começou até 3 h atrás e ainda passa
const DEPOIS_MS = 9 * 60 * 60 * 1000 // e as próximas 9 h (a função roda a cada hora)
const NAVEGADOR = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'

const texto = (v, max = 160) => (v ? String(v).trim().slice(0, max) : null)
const numero = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null)
// sem os parâmetros de tamanho (?fit=…&w=…): o app pede o tamanho que precisa
const caminhoImagem = (img) => texto(String(img?.path || (typeof img === 'string' ? img : '')).split('?')[0], 300)

/*
 * Resposta da API → formato compacto (só filmes e séries; "ao vivo" de notícia fica de fora).
 * Programas seguidos do mesmo título no mesmo canal viram um bloco só: canais dedicados
 * (ex.: um canal só de Mr. Bean) ficam com 1 entrada em vez de dezenas de episódios.
 */
function montarGrade(canais, agora = Date.now()) {
  const saida = { canais: {}, programas: [] }
  for (const c of Array.isArray(canais) ? canais : []) {
    if (!c?._id || !Array.isArray(c.timelines)) continue
    const blocos = []
    const linhas = c.timelines
      .map((t) => ({ t, inicio: Date.parse(t?.start), fim: Date.parse(t?.stop) }))
      .filter((x) => Number.isFinite(x.inicio) && Number.isFinite(x.fim) && x.fim > agora)
      .sort((a, b) => a.inicio - b.inicio)
    for (const { t, inicio, fim } of linhas) {
      const ep = t.episode || {}
      const tipoSerie = String(ep.series?.type || '').toLowerCase()
      if (tipoSerie === 'live') continue
      const filme = tipoSerie === 'film' || tipoSerie === 'movie'
      const serie = filme ? null : texto(ep.series?.name)
      // série: o bloco leva o nome da série (os episódios não são mostrados)
      const titulo = filme ? texto(t.title || ep.name) : (serie || texto(t.title || ep.name))
      const anterior = blocos[blocos.length - 1]
      if (anterior && anterior[3] === titulo && anterior[4] === serie && inicio <= anterior[2] + 60_000) {
        anterior[2] = Math.max(anterior[2], fim)
        continue
      }
      // filme leva o pôster (a faixa "Agora na Pluto TV" da Início mostra); série não precisa
      blocos.push([c._id, inicio, fim, titulo, serie, filme ? 'f' : 's', filme ? (caminhoImagem(ep.poster) || null) : null])
    }
    if (!blocos.length) continue
    saida.programas.push(...blocos)
    saida.canais[c._id] = [numero(c.number), texto(c.name, 80), texto(c.slug, 120), caminhoImagem(c.colorLogoPNG) || caminhoImagem(c.logo)]
  }
  return saida
}

async function atualizarGrade(db, logger, agora = Date.now()) {
  const de = new Date(agora - ANTES_MS).toISOString()
  const ate = new Date(agora + DEPOIS_MS).toISOString()
  const resposta = await fetch(`${URL_GRADE}?start=${encodeURIComponent(de)}&stop=${encodeURIComponent(ate)}`, {
    headers: { accept: 'application/json', 'user-agent': NAVEGADOR },
  })
  if (!resposta.ok) throw new Error(`Pluto TV respondeu ${resposta.status}`)
  const canais = await resposta.json()
  const grade = montarGrade(canais, agora)
  if (!grade.programas.length) throw new Error('Pluto TV: grade vazia (a API pode ter mudado)')
  const dados = JSON.stringify(grade)
  await db.collection('pluto').doc('grade').set({
    versao: 2, atualizadoEm: agora, de: agora - ANTES_MS, ate: agora + DEPOIS_MS,
    total: grade.programas.length, dados,
  })
  logger?.info?.(`Pluto TV: ${Object.keys(grade.canais).length} canais, ${grade.programas.length} programas, ${Math.round(dados.length / 1024)} KB`)
  return { canais: Object.keys(grade.canais).length, programas: grade.programas.length, bytes: dados.length }
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onSchedule } = require('firebase-functions/v2/scheduler')
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { logger } = require('firebase-functions')

  // a cada hora (a grade cobre as próximas 9 h, então uma falha isolada não apaga nada)
  exports.plutoGrade = onSchedule({ ...REGION_OPTIONS, schedule: 'every 60 minutes', timeoutSeconds: 120, memory: '512MiB' }, async () => {
    try {
      await atualizarGrade(db, logger)
    } catch (erro) {
      logger.warn(`Pluto TV: não atualizou (${erro.message})`)
    }
  })

  // admin: atualiza na hora (botão no painel)
  exports.plutoAtualizar = onCall({ ...REGION_OPTIONS, timeoutSeconds: 120, memory: '512MiB' }, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin pode atualizar a grade.')
    try {
      return await atualizarGrade(db, logger)
    } catch (erro) {
      throw new HttpsError('unavailable', erro.message)
    }
  })
}

module.exports = { montarGrade, atualizarGrade, registrar }
