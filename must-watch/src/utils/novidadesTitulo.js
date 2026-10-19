/*
 * Aba "Novidades" da página do título: o que aconteceu (ou vai acontecer) com a obra, montado
 * com o que a página JÁ carrega — nenhuma consulta a mais:
 *   vídeos      trailers, teasers e clipes novos (TMDB, com a data de publicação)
 *   série       temporada que estreou ou vai estrear, o próximo episódio, o fim da série
 *   filme       a estreia nos cinemas e a chegada ao digital no Brasil
 *   dublagem    a ficha chegou ao app, ou ganhou vozes (as datas que o app grava em dublagens/{obra})
 * Passado: até 120 dias. Futuro: até 1 ano. O que vem primeiro: o que está para acontecer (do
 * mais perto ao mais longe) e depois o que aconteceu (do mais novo ao mais antigo).
 * Testes em tests/novidades-titulo.test.mjs.
 */
import { diasDesde } from '@/utils/inicio'

/* ── o que sai do TMDB (services/tmdb/detalhes.js chama na mesma resposta da ficha) ── */

/* os vídeos do YouTube com data (trailer, teaser, clipe), do mais novo para o mais antigo */
const TIPOS_VIDEO = { Trailer: 'trailer', Teaser: 'teaser', Clip: 'clipe' }
export function videosComData(videos = []) {
  return (videos || [])
    .filter((v) => v?.site === 'YouTube' && v.key && TIPOS_VIDEO[v.type] && v.published_at)
    .map((v) => ({
      chave: v.key,
      nome: v.name || '',
      tipo: TIPOS_VIDEO[v.type],
      idioma: v.iso_639_1 || null,
      oficial: Boolean(v.official),
      publicado: String(v.published_at).slice(0, 10),
    }))
    .sort((a, b) => b.publicado.localeCompare(a.publicado))
    .slice(0, 12)
}

/* cinema (tipos 2 e 3) e digital (4): a primeira data de cada, na região escolhida */
export function lancamentosNaRegiao(releaseDates, pais = 'BR') {
  const regiao = (releaseDates?.results || []).find((r) => r.iso_3166_1 === pais)
  const primeira = (tipos) => (regiao?.release_dates || [])
    .filter((x) => tipos.includes(x.type) && x.release_date)
    .map((x) => x.release_date.slice(0, 10))
    .sort()[0] || null
  return [
    { tipo: 'cinema', data: primeira([2, 3]) },
    { tipo: 'digital', data: primeira([4]) },
  ].filter((l) => l.data)
}

/* ── a lista da aba ── */

export const JANELA_PASSADO = 120
export const JANELA_FUTURO = 365
const DIA_MS = 86_400_000

const isoLocal = (ms) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const ROTULO_VIDEO = { trailer: 'Trailer', teaser: 'Teaser', clipe: 'Clipe' }
function versaoDoVideo(v) {
  if (v.idioma === 'pt') return /dublad/i.test(v.nome) ? 'dublado' : /legendad/i.test(v.nome) ? 'legendado' : 'em português'
  return 'original'
}

/* "18 de nov." */
export const dataCurta = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })

/* "há 3 dias", "hoje", "amanhã", "em 12 dias", "em 2 meses" */
export function quandoFoi(dias) {
  if (dias === 0) return 'hoje'
  if (dias === -1) return 'ontem'
  if (dias === 1) return 'amanhã'
  const n = Math.abs(dias)
  const texto = n < 30 ? `${n} dias` : n < 60 ? '1 mês' : n < 365 ? `${Math.floor(n / 30)} meses` : '1 ano'
  return dias < 0 ? `há ${texto}` : `em ${texto}`
}

/* a dublagem da obra (dublagens/{obra}.atores): quando chegou e quando mudou por último */
export function datasDaDublagem(atores = {}) {
  const datas = Object.values(atores || {})
    .filter((a) => a?.lista?.length && Number(a.atualizadoEm))
    .map((a) => Number(a.atualizadoEm))
  if (!datas.length) return null
  return { primeira: Math.min(...datas), ultima: Math.max(...datas), vozes: datas.length }
}

export function novidadesDoTitulo({ midia = null, atores = {}, agora = Date.now() } = {}) {
  if (!midia) return []
  const itens = []
  const hoje = isoLocal(agora)
  const add = (item) => {
    const dias = diasDesde(item.data, agora)
    if (dias === null || dias < -JANELA_PASSADO || dias > JANELA_FUTURO) return
    // o que vem daqui a mais de uma semana: a data exata ("18 de nov."), mais útil que "em 1 mês"
    itens.push({ ...item, dias, quando: dias > 7 ? dataCurta(item.data) : quandoFoi(dias) })
  }

  // vídeos: só os novos e um por tipo e versão (o mesmo trailer sobe em vários idiomas)
  const vistos = new Set()
  for (const v of midia.videos || []) {
    const versao = versaoDoVideo(v)
    const id = `${v.tipo}:${versao}`
    if (vistos.has(id)) continue
    vistos.add(id)
    add({
      id: `video:${v.chave}`, tipo: 'video', data: v.publicado,
      titulo: `${ROTULO_VIDEO[v.tipo]} ${versao}`, detalhe: v.nome,
      video: { chave: v.chave, nome: v.nome, rotulo: ROTULO_VIDEO[v.tipo] },
    })
  }

  if (midia.tipo === 'serie') {
    for (const t of midia.temporadasDetalhes || []) {
      if (!t.estreia) continue
      const futura = t.estreia > hoje
      add({
        id: `temporada:${t.numero}`, tipo: 'temporada', data: t.estreia, temporada: t.numero,
        titulo: futura ? `Temporada ${t.numero} estreia` : `Estreou a temporada ${t.numero}`,
        detalhe: t.episodios ? `${t.episodios} episódios` : '',
      })
    }
    const prox = midia.proximoEpisodio
    // o próximo episódio só quando não é a estreia da temporada (essa já aparece acima)
    if (prox?.data && Number(prox.episodio) > 1) {
      add({
        id: 'proximo', tipo: 'episodio', data: prox.data, temporada: prox.temporada, episodio: prox.episodio,
        titulo: `Próximo episódio: T${prox.temporada} · E${prox.episodio}`, detalhe: prox.nome || '',
      })
    }
    if (['Ended', 'Canceled'].includes(midia.status) && midia.ultimoEpisodio?.data) {
      add({
        id: 'fim', tipo: 'fim', data: midia.ultimoEpisodio.data,
        titulo: midia.status === 'Canceled' ? 'A série foi cancelada' : 'A série terminou',
        detalhe: `Último episódio: T${midia.ultimoEpisodio.temporada} · E${midia.ultimoEpisodio.episodio}`,
      })
    }
  } else {
    for (const l of midia.lancamentosBr || []) {
      const futuro = l.data > hoje
      add({
        id: `lancamento:${l.tipo}`, tipo: l.tipo, data: l.data,
        titulo: l.tipo === 'cinema'
          ? (futuro ? 'Estreia nos cinemas' : 'Estreou nos cinemas')
          : (futuro ? 'Chega ao digital' : 'Chegou ao digital'),
        detalhe: l.tipo === 'digital' ? 'Para alugar, comprar ou nos streamings' : '',
      })
    }
  }

  // dublagem: a ficha chegou ao app há pouco, ou ganhou vozes depois
  const dub = datasDaDublagem(atores)
  if (dub) {
    const chegou = agora - dub.primeira <= JANELA_PASSADO * DIA_MS
    add({
      id: 'dublagem', tipo: 'dublagem', data: isoLocal(chegou ? dub.primeira : dub.ultima),
      titulo: chegou ? 'A dublagem chegou ao Must Watch' : 'A ficha de dublagem foi atualizada',
      detalhe: `${dub.vozes} ${dub.vozes === 1 ? 'personagem com voz' : 'personagens com voz'}`,
    })
  }

  const futuras = itens.filter((i) => i.dias > 0).sort((a, b) => a.dias - b.dias)
  const passadas = itens.filter((i) => i.dias <= 0).sort((a, b) => b.dias - a.dias)
  return [...futuras, ...passadas]
}
