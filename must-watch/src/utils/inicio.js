/*
 * Regras das faixas da Início (funções puras, com testes em tests/inicio.test.mjs).
 *   seriesAcompanhadas   séries com episódio visto ou em Assistidos, da vista mais recente para a mais antiga
 *   episodiosDaSemana    "Esta semana nas suas séries": o que saiu nos últimos 7 dias (e não foi visto)
 *                        e o que estreia nos próximos 7
 *   baseDoPorqueViu      título visto recentemente que puxa a faixa "Porque você viu…" (muda a cada dia)
 *   parametrosDoMomento  filtros de momento do sorteio (Até 1h30, Leve, Para a família, Aclamados)
 *   destaqueDoDia        dublador do dia na faixa "Com a voz de…"
 */

const DIA_MS = 86_400_000

// data local "AAAA-MM-DD" → meia-noite local (ms)
function meiaNoite(iso) {
  const [a, m, d] = String(iso || '').split('-').map(Number)
  return a && m && d ? new Date(a, m - 1, d).getTime() : null
}
function hojeMeiaNoite(agora) {
  const d = new Date(agora)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}
// dias de hoje até a data (negativo = já passou)
export const diasDesde = (iso, agora = Date.now()) => {
  const alvo = meiaNoite(iso)
  return alvo === null ? null : Math.round((alvo - hojeMeiaNoite(agora)) / DIA_MS)
}

const carimbo = (i) => Math.max(Number(i?.ultimaAssistidaEm || 0), Number(i?.quando || 0), Number(i?.adicionado || 0))

/* séries acompanhadas: [id] (até `max`), da vista mais recentemente para a mais antiga */
export function seriesAcompanhadas(episodiosVistos = {}, itens = [], max = 20) {
  const ultimaVez = new Map()
  for (const [chave, valor] of Object.entries(episodiosVistos || {})) {
    const m = /^serie:(\d+):s\d+e\d+$/.exec(chave)
    if (!m) continue
    const quando = Number(typeof valor === 'number' ? valor : valor?.quando || 0)
    ultimaVez.set(m[1], Math.max(ultimaVez.get(m[1]) || 0, quando))
  }
  for (const item of itens || []) {
    if (item?.tipo !== 'serie' || !item.id) continue
    // série marcada à mão como "vi antes" já terminou: não há o que acompanhar
    if (item.visto === 'antes' && item.origem !== 'trakt' && !ultimaVez.has(String(item.id))) continue
    const id = String(item.id)
    ultimaVez.set(id, Math.max(ultimaVez.get(id) || 0, carimbo(item)))
  }
  return [...ultimaVez.entries()].sort((a, b) => b[1] - a[1]).slice(0, max).map(([id]) => Number(id))
}

/*
 * resumos: [{ id, name, poster_path, backdrop_path, ultimoEpisodio, proximoEpisodio }] (resumoSerie)
 * vistos: episodiosVistos ("serie:1:s2e3" → quando)
 * → [{ chave, id, titulo, temporada, episodio, nome, data, imagem, novo: bool, dias }]
 *   primeiro os que saíram (mais recentes antes), depois os que vêm (mais próximos antes)
 */
export function episodiosDaSemana(resumos = [], vistos = {}, agora = Date.now(), { janela = 7, max = 20 } = {}) {
  const novos = []
  const proximos = []
  for (const s of resumos || []) {
    if (!s?.id) continue
    const item = (ep, novo) => ({
      // de onde o card veio: aqui é série que a pessoa VÊ (não tem "acompanhar" para desligar;
      // a saída é pausar a série). Em estreiasAcompanhadas é 'acompanhado'.
      origem: 'semana',
      chave: `serie:${s.id}`,
      id: s.id,
      titulo: s.name,
      temporada: ep.temporada,
      episodio: ep.episodio,
      nome: ep.nome || null,
      data: ep.data,
      imagem: ep.imagem || s.backdrop_path || s.poster_path || null,
      novo,
      dias: diasDesde(ep.data, agora),
    })
    const ultimo = s.ultimoEpisodio
    const dUltimo = diasDesde(ultimo?.data, agora)
    if (ultimo && dUltimo !== null && dUltimo <= 0 && dUltimo >= -janela
      && !(`serie:${s.id}:s${ultimo.temporada}e${ultimo.episodio}` in (vistos || {}))) {
      novos.push(item(ultimo, true))
    }
    const prox = s.proximoEpisodio
    const dProx = diasDesde(prox?.data, agora)
    if (prox && dProx !== null && dProx >= 0 && dProx <= janela) proximos.push(item(prox, false))
  }
  novos.sort((a, b) => b.dias - a.dias)
  proximos.sort((a, b) => a.dias - b.dias)
  return [...novos, ...proximos].slice(0, max)
}

/* "Porque você viu…": um dos 3 títulos vistos mais recentemente, um por dia (muda sem sortear) */
export function baseDoPorqueViu(itens = [], agora = Date.now(), entre = 3) {
  const recentes = (itens || [])
    .filter((i) => i?.chave && i.id && (i.tipo === 'filme' || i.tipo === 'serie'))
    .sort((a, b) => carimbo(b) - carimbo(a))
    .slice(0, entre)
  if (!recentes.length) return null
  const dia = Math.floor(hojeMeiaNoite(agora) / DIA_MS)
  return recentes[dia % recentes.length]
}

/*
 * Filtros de momento (chips acima do carrossel). Um por vez; null = nenhum.
 *   curtos   filmes de até 1h30; séries com episódios de até 30 min
 *   leves    comédia, animação, família ou romance, sem terror/suspense/crime/guerra
 *            (com gêneros escolhidos nos Filtros, só tira os pesados)
 *   familia  classificação livre ou 10 anos
 *   notas    aclamados: nota alta e muitos votos
 * Devolve o que muda nos parâmetros do TMDB (discover).
 */
export const MOMENTOS = [
  { id: 'curtos', rotulo: 'Até 1h30', dica: 'Filmes de até 1h30 e séries com episódios de até 30 min' },
  { id: 'leves', rotulo: 'Leve', dica: 'Comédia, animação, família e romance' },
  { id: 'familia', rotulo: 'Para a família', dica: 'Classificação livre ou 10 anos' },
  { id: 'notas', rotulo: '★ Aclamados', dica: 'Nota alta e muitos votos' },
]
const LEVES = { filme: '35|16|10751|10749', serie: '35|16|10751' }
const PESADOS = { filme: '27|53|80|10752', serie: '80|10768' }
const FAMILIA = { filme: 'G|PG', serie: 'TV-Y|TV-Y7|TV-G|TV-PG' }

export function parametrosDoMomento(momento, tipo, { temGeneros = false } = {}) {
  const t = tipo === 'serie' ? 'serie' : 'filme'
  if (momento === 'curtos') return { 'with_runtime.lte': t === 'serie' ? 30 : 90, 'with_runtime.gte': t === 'serie' ? 10 : 40 }
  if (momento === 'leves') return temGeneros ? { without_genres: PESADOS[t] } : { with_genres: LEVES[t], without_genres: PESADOS[t] }
  if (momento === 'familia') return { certification_country: 'US', certification: FAMILIA[t] }
  if (momento === 'notas') return { 'vote_average.gte': 7.5, 'vote_count.gte': 600 }
  return {}
}

/* dublador do dia: a lista da semana tem até 7, um para cada dia */
export function destaqueDoDia(lista = [], agora = Date.now()) {
  if (!lista?.length) return null
  return lista[new Date(agora).getDay() % lista.length]
}

/*
 * "Suas estreias": títulos que a pessoa acompanha (botão Acompanhar), com a data de lançamento.
 *   acompanhados: [{ chave, tipo, id, titulo, poster }]
 *   dados: { chave → filme: { data, fundo, poster } | série: resumoSerie ({ proximoEpisodio,
 *            ultimoEpisodio, estreia, status, backdrop_path, poster_path }) }
 *   jaVisto(chave): filme já assistido sai da faixa
 * → itens no formato de episodiosDaSemana + { semData, filme }:
 *   filme: estreia futura (qualquer distância), estreou há até 7 dias ("novo") ou sem data ainda
 *   série: próximo episódio (qualquer distância), estreia da série, ou "em produção" sem data
 *   temporada (tipo 'temporada', campo `temporada`): enquanto não estreia, a data do 1º episódio
 *     (se confirmada; senão "Sem data"); no ar, o próximo episódio dela; terminada, sai
 * Itens de série e de temporada saem com a chave da SÉRIE ("serie:1"): juntarEstreias não repete.
 */
const EM_PRODUCAO = new Set(['In Production', 'Planned', 'Pilot'])
export function estreiasAcompanhadas(acompanhados = [], dados = {}, agora = Date.now(), { jaVisto = () => false, janela = 7 } = {}) {
  const itens = []
  for (const a of acompanhados || []) {
    const d = dados[a.chave]
    if (!d) continue
    /*
     * `chaveSeguida` é a chave do ACOMPANHAR ("filme:1", "serie:1" ou "serie:1:t2") e não
     * muda nunca. Ela existe porque o item de temporada é publicado com a chave da série
     * (para não duplicar o título na faixa), e aí a chave do card não serve para desligar o
     * acompanhar — desligaria a série inteira, ou pior, ligaria uma que não existia.
     */
    const base = {
      origem: 'acompanhado',
      chaveSeguida: a.chave,
      chave: a.chave,
      id: a.id,
      tipo: a.tipo,
      titulo: a.titulo || d.name || d.titulo,
      poster: a.poster || null,
      temporada: null,
      episodio: null,
      nome: null,
    }
    if (a.tipo === 'filme') {
      if (jaVisto(a.chave)) continue
      const imagem = d.fundo || d.poster || a.poster || null
      const dias = diasDesde(d.data, agora)
      if (dias === null) itens.push({ ...base, data: null, imagem, novo: false, dias: null, semData: true, filme: true })
      else if (dias >= -janela) itens.push({ ...base, data: d.data, imagem, novo: dias <= 0, dias, semData: false, filme: true })
      continue
    }
    const imagemSerie = d.backdrop_path || d.poster_path || a.poster || null
    const prox = d.proximoEpisodio
    const dProx = diasDesde(prox?.data, agora)
    if (a.tipo === 'temporada') {
      const n = Number(a.temporada)
      const daSerie = { ...base, chave: `serie:${a.id}`, tipo: 'serie' }
      const ultimaNoAr = Number(d.ultimoEpisodio?.temporada || 0)
      if (prox && prox.temporada === n && dProx !== null && dProx >= 0) {
        itens.push({ ...daSerie, temporada: n, episodio: prox.episodio, nome: prox.nome || null, data: prox.data, imagem: prox.imagem || imagemSerie, novo: false, dias: dProx, semData: false })
      } else if (n > ultimaNoAr) {
        const estreia = (d.seasons || []).find((t) => Number(t.season_number) === n)?.air_date || null
        const dias = diasDesde(estreia, agora)
        if (dias === null) itens.push({ ...daSerie, temporadaEstreia: n, data: null, imagem: imagemSerie, novo: false, dias: null, semData: true })
        else if (dias >= 0) itens.push({ ...daSerie, temporadaEstreia: n, data: estreia, imagem: imagemSerie, novo: false, dias, semData: false })
      }
      continue
    }
    const dEstreia = diasDesde(d.estreia, agora)
    if (prox && dProx !== null && dProx >= 0) {
      itens.push({ ...base, temporada: prox.temporada, episodio: prox.episodio, nome: prox.nome || null, data: prox.data, imagem: prox.imagem || imagemSerie, novo: false, dias: dProx, semData: false })
    } else if (dEstreia !== null && dEstreia >= 0) {
      itens.push({ ...base, data: d.estreia, imagem: imagemSerie, novo: false, dias: dEstreia, semData: false })
    } else if (!d.estreia && EM_PRODUCAO.has(d.status)) {
      itens.push({ ...base, data: null, imagem: imagemSerie, novo: false, dias: null, semData: true })
    }
  }
  return itens
}

/*
 * Junta os episódios da semana (séries que você vê) com as estreias acompanhadas, sem repetir
 * título (o episódio da semana vence): primeiro o que acabou de sair, depois o que vem
 * (mais perto antes), por último os sem data.
 */
export function juntarEstreias(episodios = [], acompanhadas = [], max = 20) {
  const vistos = new Set()
  const unicos = [...episodios, ...acompanhadas].filter((e) => !vistos.has(e.chave) && vistos.add(e.chave))
  const novos = unicos.filter((e) => e.novo).sort((a, b) => b.dias - a.dias)
  const proximos = unicos.filter((e) => !e.novo && !e.semData).sort((a, b) => a.dias - b.dias)
  const semData = unicos.filter((e) => e.semData)
  return [...novos, ...proximos, ...semData].slice(0, max)
}

/* chave de uma temporada acompanhada: "serie:1399:t5" */
export const chaveTemporada = (serieId, numero) => `serie:${serieId}:t${numero}`

/*
 * Temporadas que dá para acompanhar na página da série: as que ainda não estrearam (depois da
 * última no ar) e a que está no ar com episódio marcado. → [{ numero, nome, estreia, confirmada }]
 *   serie: detalhes do TMDB ({ temporadasDetalhes, ultimoEpisodio, proximoEpisodio })
 */
export function temporadasParaAcompanhar(serie, agora = Date.now()) {
  if (!serie || serie.tipo !== 'serie') return []
  const ultimaNoAr = Number(serie.ultimoEpisodio?.temporada || 0)
  const noAr = serie.proximoEpisodio?.temporada
  return (serie.temporadasDetalhes || [])
    .filter((t) => t.numero > ultimaNoAr || t.numero === noAr)
    .map((t) => {
      const futura = diasDesde(t.estreia, agora)
      return { numero: t.numero, nome: t.nome || `Temporada ${t.numero}`, estreia: t.estreia || null, confirmada: futura !== null && futura >= 0 }
    })
}
