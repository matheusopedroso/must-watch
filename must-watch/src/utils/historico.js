/*
 * Histórico de assistidos (stores/historico.js), na parte que é só REGRA: as chaves dos
 * episódios, juntar o que está no aparelho com o que veio do banco, o que precisa subir e as
 * estatísticas. Nada aqui grava nem consulta. Testes em tests/historico.test.mjs.
 *
 * Item:      entrada da mídia (utils/midia.js entradaDe) + { visto, quando, notaUsuario, origem, atualizadoEm, dataCorrigidaEm?, revisoes? }
 *              visto: 'hoje' (assistiu pelo app) | 'antes' (já tinha visto)
 * Episódios: { 'serie:1399:s1e3': quando }
 *
 * Data corrigida ("Visto em…", components/DataVisto.vue): normalmente vale a data mais nova de
 * cada lado (uma marcação feita offline não se perde). Mas quem corrige pode pôr a data para
 * TRÁS — aí a correção mais recente vale, senão outro aparelho, com a data antiga guardada,
 * desfaria a troca (e ainda subiria a antiga de volta). Itens: o campo dataCorrigidaEm; episódios:
 * a lista remoto.datasCorrigidas (o documento do episódio guarda dataCorrigidaEm).
 */
import { entradaDe } from '@/utils/midia'
import { carimboDeItem } from '@/utils/filaContinuar'
import { chaveDoDia } from '@/utils/datas'

/* a data que ordena o histórico: a maior entre o Trakt e o app (a mesma do Continuar assistindo) */
export const carimboHistorico = carimboDeItem

/* ─── episódios ────────────────────────────────────────────────────────────── */

export const chaveEpisodio = (serieChave, temporada, episodio) => `${serieChave}:s${temporada}e${episodio}`

/* o id da série no TMDB, a partir de "serie:1399" (o Trakt pede o número) */
export const idDaSerie = (serieChave) => Number(String(serieChave).split(':')[1])

export const episodiosDaSerieEm = (mapa, serieChave) =>
  Object.keys(mapa || {}).filter((chave) => chave.startsWith(`${serieChave}:s`))

/* os números de episódio, sem repetir e sem vazio (aceita números ou { numero }) */
export const numerosDosEpisodios = (episodios) => Array.from(new Set((episodios || [])
  .map((e) => Number(typeof e === 'object' ? e?.numero : e))
  .filter(Boolean)))

/* ─── marcar ───────────────────────────────────────────────────────────────── */

/* o item novo ao marcar um título: "hoje" leva a data; "antes" não (não sobe no histórico) */
export function itemMarcado(midia, visto, notaUsuario = null, origem = 'manual', agora = Date.now()) {
  return {
    ...entradaDe(midia),
    visto,
    quando: visto === 'hoje' ? agora : null,
    notaUsuario,
    origem,
    atualizadoEm: agora,
  }
}

/* ─── juntar aparelho e banco ─────────────────────────────────────────────── */

const maior = (a, b) => Math.max(Number(a || 0), Number(b || 0)) || null

/*
 * O banco (Firestore, onde o Trakt também grava) prevalece; do aparelho ficam só os dados que
 * o Trakt não conhece (a nota, como assistiu) e as datas mais novas. Imagens: a do banco, senão
 * a daqui. Volta ordenado do assistido mais recente para o mais antigo.
 */
export function mesclarHistorico(local, remoto) {
  const mapa = new Map()
  for (const item of remoto || []) if (item?.chave) mapa.set(item.chave, { ...item })
  for (const item of local || []) {
    if (!item?.chave) continue
    const r = mapa.get(item.chave)
    if (!r) { mapa.set(item.chave, { ...item }); continue }
    // a correção de data mais recente (de qualquer lado) decide o "quando" e o "como viu"
    const corrigida = Number(r.dataCorrigidaEm || 0) || Number(item.dataCorrigidaEm || 0)
      ? (Number(r.dataCorrigidaEm || 0) >= Number(item.dataCorrigidaEm || 0) ? r : item)
      : null
    mapa.set(item.chave, {
      ...item,
      ...r,
      notaUsuario: item.notaUsuario ?? r.notaUsuario ?? null,
      visto: item.visto ?? r.visto ?? null,
      poster: r.poster || item.poster || null,
      fundo: r.fundo || item.fundo || null,
      quando: corrigida ? corrigida.quando ?? null : maior(item.quando, r.quando),
      ...(corrigida ? { visto: corrigida.visto ?? item.visto ?? r.visto ?? null, dataCorrigidaEm: corrigida.dataCorrigidaEm } : {}),
      // as revisões ("Vi de novo"): as do lado mudado por último (uma desfeita não volta)
      ...(item.revisoes || r.revisoes ? { revisoes: (Number(item.atualizadoEm || 0) > Number(r.atualizadoEm || 0) ? item.revisoes : r.revisoes) || [] } : {}),
      ...(item.substituidas || r.substituidas ? { substituidas: (Number(item.atualizadoEm || 0) > Number(r.atualizadoEm || 0) ? item.substituidas : r.substituidas) || [] } : {}),
      // as reproduções do Trakt: só a função grava; junta as duas (uma cópia antiga daqui não apaga as novas)
      ...(item.reproducoesTrakt || r.reproducoesTrakt ? { reproducoesTrakt: [...new Set([...(item.reproducoesTrakt || []), ...(r.reproducoesTrakt || [])])].sort((x, y) => x - y) } : {}),
      ...(item.reproducoesLetterboxd || r.reproducoesLetterboxd ? { reproducoesLetterboxd: [...new Set([...(item.reproducoesLetterboxd || []), ...(r.reproducoesLetterboxd || [])])].sort((x, y) => x - y) } : {}),
      ultimaAssistidaEm: maior(item.ultimaAssistidaEm, r.ultimaAssistidaEm),
      atualizadoEm: maior(item.atualizadoEm, r.atualizadoEm),
    })
  }
  return [...mapa.values()].sort((a, b) => carimboHistorico(b) - carimboHistorico(a))
}

/*
 * episódios: fica a data mais nova de cada um (o banco pode guardar { quando } ou o número) —
 * menos os de data corrigida (`corrigidas`, sem os pendentes daqui): esses ficam como no banco
 */
export function mesclarEpisodios(local, remoto, corrigidas = []) {
  const resultado = { ...(remoto || {}) }
  const doBanco = new Set(corrigidas)
  for (const [chave, valor] of Object.entries(local || {})) {
    if (doBanco.has(chave) && chave in resultado) continue
    const daqui = Number(valor?.quando || valor || 0)
    const deLa = Number(resultado[chave]?.quando || resultado[chave] || 0)
    if (daqui >= deLa) resultado[chave] = daqui
  }
  return resultado
}

/*
 * Na carga completa, sobe só o que o aparelho tem de diferente do banco — regravar o histórico
 * inteiro a cada abertura seria uma gravação por item à toa.
 */
export function precisaSubir(item, remotoItem) {
  if (!item?.chave) return false
  if (!remotoItem) return true
  // o banco tem uma correção de data mais nova: a data maior daqui é a antiga, não sobe
  const bancoCorrigiu = Number(remotoItem.dataCorrigidaEm || 0) > Number(item.dataCorrigidaEm || 0)
  return (
    Number(item.atualizadoEm || 0) > Number(remotoItem.atualizadoEm || 0)
    || (!bancoCorrigiu && Number(item.quando || 0) > Number(remotoItem.quando || 0))
    || Number(item.ultimaAssistidaEm || 0) > Number(remotoItem.ultimaAssistidaEm || 0)
    || (item.notaUsuario ?? null) !== (remotoItem.notaUsuario ?? null)
    || (item.poster || null) !== (remotoItem.poster || null)
    || (item.fundo || null) !== (remotoItem.fundo || null)
  )
}

/* os itens e os episódios do aparelho que precisam subir para o banco */
export function oQueSubir(localHistorico, localEpisodios, remoto) {
  const remotoPorChave = new Map((remoto?.historico || []).filter((i) => i?.chave).map((i) => [i.chave, i]))
  const corrigidas = new Set(remoto?.datasCorrigidas || [])
  return {
    historico: (localHistorico || []).filter((item) => precisaSubir(item, remotoPorChave.get(item?.chave))),
    episodios: Object.entries(localEpisodios || {})
      .filter(([chave, quando]) => !corrigidas.has(chave) && Number(quando || 0) > Number(remoto?.episodiosVistos?.[chave] || 0)),
  }
}

/* ─── estatísticas ─────────────────────────────────────────────────────────── */

export function generoFavoritoDe(itens) {
  const contagem = {}
  for (const i of itens || []) if (i.genero) contagem[i.genero] = (contagem[i.genero] || 0) + 1
  return Object.entries(contagem).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

/* média da nota do TMDB/IMDb dos assistidos, com uma casa ("7.4") */
export function notaMediaDe(itens) {
  const notas = (itens || []).map((i) => parseFloat(i.nota)).filter((n) => !isNaN(n))
  return notas.length ? (notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(1) : null
}

/* dias seguidos assistindo algo pelo app (vale se assistiu hoje ou ontem) */
export function sequenciaDeDias(itens, hoje = new Date()) {
  const dias = new Set((itens || []).filter((i) => i.visto === 'hoje' && i.quando).map((i) => chaveDoDia(new Date(i.quando))))
  if (!dias.size) return 0
  const cursor = new Date(hoje)
  if (!dias.has(chaveDoDia(cursor))) {
    cursor.setDate(cursor.getDate() - 1)
    if (!dias.has(chaveDoDia(cursor))) return 0
  }
  let seq = 0
  while (dias.has(chaveDoDia(cursor))) {
    seq++
    cursor.setDate(cursor.getDate() - 1)
  }
  return seq
}
