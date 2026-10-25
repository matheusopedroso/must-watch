/*
 * Importar o histórico da Netflix (cartão em Perfil → Conta e nas boas-vindas): lê o CSV,
 * procura cada filme e cada série no TMDB e marca os episódios pelo nome.
 *   - filme novo: entra como "já tinha visto", com a data da Netflix
 *   - série: os episódios casados entram como vistos (com a data) e a série vai para o histórico
 *   - o que já estava no app fica como está (só ganha a data, se não tinha)
 *   - não achado: aparece numa lista no fim, para conferir
 * As regras (ler o CSV, separar filme de série, casar o episódio) ficam em utils/netflix.js.
 * Custo: só consultas ao TMDB (filmes, séries e as temporadas de cada série, com cache); no
 * Firestore, as gravações do que entrou, em lotes.
 *
 *   const { etapa, progresso, resultado, erro, ocupado, importar, cancelar } = useImportarNetflix()
 */
import { computed, ref } from 'vue'
import { episodiosDaTemporada, resumoSerie } from '@/services/tmdb/series'
import { tmdb } from '@/services/tmdb/cliente'
import { normalizar } from '@/services/tmdb/formato'
import { useHistoricoStore } from '@/stores/historico'
import { emParalelo } from '@/utils/paralelo'
import { chaveEpisodio } from '@/utils/historico'
import { completarExistente } from '@/utils/letterboxd'
import { TIPOS, entradaDe } from '@/utils/midia'
import { ORIGEM_NETFLIX, acharEpisodio, agruparNetflix, candidatosDoTitulo, nomesParaProcurar, pedacosDoNome } from '@/utils/netflix'

const AO_MESMO_TEMPO = 4
const MAX_TEMPORADAS = 40 // série sem a temporada no nome: procura em todas (One Piece tem ~25)
const MAX_CANDIDATAS = 3 // séries com o mesmo nome ("One Piece": a de 2023 e o anime) — fica a que casar mais episódios

const buscar = (tipo, nome, lingua) => tmdb(`search/${TIPOS[tipo]}`, { query: nome, include_adult: false }, lingua)
  .then((d) => (d.results || []).map((x) => normalizar(x, tipo)))
  .catch(() => [])

/* o filme: pelo nome inteiro e, com traço ou dois-pontos, pelo 1º pedaço ("The Birdcage - A gaiola das loucas") */
export async function acharFilme(nome) {
  const pedacos = pedacosDoNome(nome)
  for (const consulta of [nome, ...(pedacos.length > 1 ? [pedacos[0]] : [])]) {
    const [filme] = candidatosDoTitulo(await buscar('filme', consulta), nome)
    if (filme) return filme
  }
  return null
}

/*
 * As séries no TMDB com o nome da Netflix (e, sem achar, versões mais curtas dele: utils/netflix.js).
 * Sem nada em português, procura o nome em inglês ("Zom 100: Bucket List of the Dead"). A busca pelo
 * pedaço pode trazer a série com o nome inteiro (a do TMDB não acha "O Cristal Encantado: A Era da
 * Resistência", mas "O Cristal Encantado" traz ela): o nome inteiro vale primeiro.
 * cortado: só quando saiu um pedaço depois de ": " (a temporada/arco da Netflix deixa de valer).
 */
export async function acharSerie(nome) {
  const nomes = nomesParaProcurar(nome)
  const partes = (n) => n.split(': ').length
  for (const [i, n] of nomes.entries()) {
    for (const lingua of [undefined, 'en-US']) {
      const resultados = await buscar('serie', n, lingua)
      for (const alvo of nomes.slice(0, i + 1)) {
        const candidatas = candidatosDoTitulo(resultados, alvo)
        if (candidatas.length) return { candidatas: candidatas.slice(0, MAX_CANDIDATAS), cortado: partes(alvo) < partes(nome), emIngles: !!lingua }
      }
    }
  }
  return null
}

/* a série e os episódios: entre as candidatas, a que casar mais (para na que casar todos) */
export async function casarSerie(nome, linhas) {
  const achada = await acharSerie(nome)
  if (!achada) return null
  let melhor = null
  for (const serie of achada.candidatas) {
    const r = await casarEpisodios(serie, linhas, achada.cortado).catch(() => null)
    if (r && (!melhor || r.casados.length > melhor.casados.length)) melhor = { midia: serie, ...r }
    if (melhor && !melhor.faltaram.length) break
  }
  // achada pelo nome em inglês: o título em português para o histórico
  if (melhor && achada.emIngles) melhor.midia = await tmdb(`tv/${melhor.midia.id}`).then((d) => normalizar(d, 'serie')).catch(() => melhor.midia)
  return melhor
}

/*
 * Os episódios da série que a pessoa viu → { casados: [{ temporada, episodio, quando }], faltaram: [linha] }.
 * Busca só as temporadas que precisa (todas, quando a Netflix não disse qual); os nomes em
 * inglês só quando algum episódio não casou em português (The Office vem com os nomes em inglês).
 */
export async function casarEpisodios(serie, linhas, cortado) {
  // nome cortado ("One Piece: Alabasta" → "One Piece"): a temporada da Netflix não vale para o TMDB
  const doArquivo = cortado ? linhas.map((l) => ({ ...l, temporada: null })) : linhas
  const resumo = await resumoSerie(serie.id)
  const existentes = resumo.seasons.map((s) => s.season_number).filter((n) => n > 0)
  const pedidas = doArquivo.every((l) => l.temporada) ? [...new Set(doArquivo.map((l) => l.temporada))] : existentes
  const numeros = pedidas.filter((n) => existentes.includes(n)).slice(0, MAX_TEMPORADAS)
  const temporadas = await Promise.all(numeros.map(async (numero) => ({ numero, episodios: await episodiosDaTemporada(serie.id, numero).catch(() => []) })))

  const tentar = () => doArquivo.map((l) => ({ l, achado: acharEpisodio(l, temporadas) }))
  let casamentos = tentar()
  if (casamentos.some((c) => !c.achado && c.l.episodio)) {
    // a 2ª chance, com os nomes em inglês
    await Promise.all(temporadas.map(async (t) => {
      const d = await tmdb(`tv/${serie.id}/season/${t.numero}`, {}, 'en-US').catch(() => null)
      const porNumero = new Map((d?.episodes || []).map((e) => [e.episode_number, e.name]))
      t.episodios = t.episodios.map((e) => ({ ...e, nomeEn: porNumero.get(e.numero) || null }))
    }))
    casamentos = tentar()
  }
  return {
    casados: casamentos.filter((c) => c.achado).map((c) => ({ ...c.achado, quando: c.l.quando })),
    faltaram: casamentos.filter((c) => !c.achado).map((c) => c.l),
  }
}

const rotuloEpisodio = (serie, l) => [serie, l.temporada ? `T${l.temporada}` : '', l.episodio || (l.numero ? `Episódio ${l.numero}` : '')].filter(Boolean).join(' · ')

export function useImportarNetflix() {
  const historico = useHistoricoStore()

  const etapa = ref('parado') // parado | lendo | procurando | gravando | pronto | erro
  const progresso = ref({ feitos: 0, total: 0 })
  const resultado = ref(null) // { filmes, series, episodios, jaTinha, naoAchados: [texto] }
  const erro = ref('')
  const ocupado = computed(() => ['lendo', 'procurando', 'gravando'].includes(etapa.value))
  let cancelado = false

  async function importar(arquivo) {
    if (ocupado.value || !arquivo) return
    cancelado = false
    erro.value = ''
    resultado.value = null
    etapa.value = 'lendo'
    try {
      if (!/\.csv$/i.test(arquivo.name)) throw new Error('Envie o arquivo .csv que a Netflix baixa ("Baixar todos").')
      const { filmes, series } = agruparNetflix(await arquivo.text())
      if (!filmes.length && !series.length) throw new Error('Não achei títulos nesse arquivo. Envie o NetflixViewingHistory.csv.')

      etapa.value = 'procurando'
      const total = filmes.length + series.length
      let feitos = 0
      const avancar = () => { progresso.value = { feitos: ++feitos, total } }
      progresso.value = { feitos: 0, total }

      // 1. filmes (o que não achar como filme e parecer episódio — "Série: Nome" — tenta como série)
      const achadosFilmes = await emParalelo(filmes, AO_MESMO_TEMPO, (f) => acharFilme(f.nome), { aoAvancar: avancar, parar: () => cancelado })
      if (cancelado) { etapa.value = 'parado'; return }
      const series2 = new Map(series.map((s) => [s.nome, { ...s, episodios: [...s.episodios] }]))
      const naoAchados = []
      filmes.forEach((f, i) => {
        if (achadosFilmes[i]) return
        if (!f.comoSerie) { naoAchados.push(f.nome); return }
        const s = series2.get(f.comoSerie.serie) || { nome: f.comoSerie.serie, episodios: [] }
        s.episodios.push({ ...f.comoSerie, quando: f.quando })
        series2.set(s.nome, s)
      })

      // 2. séries e os episódios
      const listaSeries = [...series2.values()]
      progresso.value = { feitos, total: feitos + listaSeries.length }
      const achadosSeries = await emParalelo(listaSeries, 2, (s) => casarSerie(s.nome, s.episodios), { aoAvancar: () => { progresso.value = { feitos: ++feitos, total: progresso.value.total } }, parar: () => cancelado })
      if (cancelado) { etapa.value = 'parado'; return }

      // 3. o que gravar
      etapa.value = 'gravando'
      const agora = Date.now()
      const existentes = new Map(historico.itens.map((i) => [i.chave, i]))
      const itens = new Map()
      const resumo = { filmes: 0, series: 0, episodios: 0, jaTinha: 0, naoAchados }
      const noHistorico = (midia, quando, origem) => {
        if (itens.has(midia.chave)) {
          const atual = itens.get(midia.chave)
          if ((quando || 0) > (atual.ultimaAssistidaEm || 0)) atual.ultimaAssistidaEm = quando
          return false
        }
        const existente = existentes.get(midia.chave)
        if (existente) {
          const completo = completarExistente(existente, { nota: null, quando }, agora)
          if (completo) itens.set(midia.chave, completo)
          else resumo.jaTinha += 1
          return false
        }
        itens.set(midia.chave, {
          ...entradaDe(midia), visto: 'antes', quando: null, notaUsuario: null, origem,
          ultimaAssistidaEm: quando || null, adicionado: quando || agora, atualizadoEm: agora,
        })
        return true
      }

      filmes.forEach((f, i) => { if (achadosFilmes[i] && noHistorico(achadosFilmes[i], f.quando, ORIGEM_NETFLIX)) resumo.filmes += 1 })

      const episodios = {}
      listaSeries.forEach((s, i) => {
        const achada = achadosSeries[i]
        if (!achada) { naoAchados.push(s.nome); return }
        for (const l of achada.faltaram) naoAchados.push(rotuloEpisodio(s.nome, l))
        if (!achada.casados.length) return
        for (const ep of achada.casados) {
          const chave = chaveEpisodio(achada.midia.chave, ep.temporada, ep.episodio)
          episodios[chave] = Math.max(episodios[chave] || 0, ep.quando || agora)
        }
        // a série no histórico como as marcadas por episódio (some se todos forem desmarcados)
        const ultima = Math.max(...achada.casados.map((e) => e.quando || 0)) || null
        if (noHistorico(achada.midia, ultima, 'episodio')) resumo.series += 1
      })

      await historico.importarItens([...itens.values()])
      resumo.episodios = await historico.importarEpisodios(episodios)
      resultado.value = resumo
      etapa.value = 'pronto'
    } catch (e) {
      erro.value = e?.message || 'Não foi possível importar agora.'
      etapa.value = 'erro'
    }
  }

  /* para de procurar (nada é gravado) */
  function cancelar() {
    cancelado = true
  }

  return { etapa, progresso, resultado, erro, ocupado, importar, cancelar }
}
