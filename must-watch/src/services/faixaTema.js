/*
 * O que entra na faixa do tema na Início (components/tema/FaixaTema.vue). As regras ficam em
 * utils/faixaTema.js; aqui só as consultas, todas em cache:
 *   Halloween  2 consultas ao TMDB (discover)
 *   Natal      2 consultas ao TMDB (filmes e séries da palavra-chave)
 *   Oscar      o JSON da edição (CDN, o mesmo da tela Indicados); sem a edição deste ano, o do
 *              ano anterior. O link do cabeçalho leva ao bolão do ano, quando há um
 * Nenhuma leitura no Firestore.
 *   carregarFaixaDoTema(tema, agora) → { titulo, rotulo, midias, link? }
 */
import { anoDoOscar } from '@/utils/temas'
import { situacaoDoBolao } from '@/utils/bolao'
import {
  FILMES_FORA_DO_NATAL, GENERO_TERROR, MAXIMO_DA_FAIXA, PALAVRA_HALLOWEEN, PALAVRA_NATAL, SERIES_DO_NATAL, SERIES_FORA_DO_NATAL,
  intercalar, obrasDoOscar, temVencedores, tituloDoOscar,
} from '@/utils/faixaTema'

async function halloween() {
  const { descobrir } = await import('@/services/tmdb/descoberta')
  const [doHalloween, terror] = await Promise.all([
    descobrir('filme', { with_keywords: PALAVRA_HALLOWEEN, sort_by: 'popularity.desc', 'vote_count.gte': 50 }),
    descobrir('filme', { with_genres: GENERO_TERROR, sort_by: 'popularity.desc', 'vote_count.gte': 1000, 'vote_average.gte': 6.5 }),
  ])
  return intercalar(doHalloween.midias, terror.midias).filter((m) => m.poster).slice(0, MAXIMO_DA_FAIXA)
}

async function natal() {
  const { descobrir } = await import('@/services/tmdb/descoberta')
  const comum = { with_keywords: PALAVRA_NATAL, sort_by: 'popularity.desc' }
  const [filmes, series] = await Promise.all([
    descobrir('filme', { ...comum, without_genres: FILMES_FORA_DO_NATAL, 'vote_count.gte': 300 }),
    descobrir('serie', { ...comum, with_genres: SERIES_DO_NATAL, without_genres: SERIES_FORA_DO_NATAL, 'vote_count.gte': 20 }),
  ])
  // dois filmes para cada série: os especiais de Natal são, na maioria, filmes
  const lista = []
  for (let i = 0; i < filmes.midias.length; i += 2) lista.push(...filmes.midias.slice(i, i + 2), series.midias[i / 2])
  return intercalar(lista.filter(Boolean), []).filter((m) => m.poster).slice(0, MAXIMO_DA_FAIXA)
}

/* a edição de um ano, ou null (ainda não saiu, sem rede) */
async function edicaoDoOscar(ano) {
  const { carregarEdicao } = await import('@/services/premios')
  return carregarEdicao('oscar', ano).catch(() => null)
}

async function oscar(agora) {
  let ano = anoDoOscar(agora)
  let edicao = await edicaoDoOscar(ano)
  // antes dos indicados saírem (o admin pode ligar o tema antes): os vencedores do ano anterior
  if (!obrasDoOscar(edicao).length) {
    ano -= 1
    edicao = await edicaoDoOscar(ano)
  }
  // com o bolão do ano valendo, o link do cabeçalho leva a ele (views/BolaoView.vue)
  const anoBolao = anoDoOscar(agora)
  const bolao = situacaoDoBolao(anoBolao, agora)
  return {
    titulo: tituloDoOscar(ano, temVencedores(edicao)),
    midias: obrasDoOscar(edicao),
    link: bolao
      ? { to: `/bolao/${anoBolao}`, texto: bolao === 'fechado' ? 'Placar do bolão' : 'Fazer o bolão' }
      : { to: `/premios/oscar/${ano}`, texto: 'Ver tudo' },
  }
}

export async function carregarFaixaDoTema(tema, agora = Date.now()) {
  if (!tema) return null
  const base = { titulo: tema.faixa?.titulo || tema.nome, rotulo: tema.faixa?.rotulo || '' }
  if (tema.id === 'halloween') return { ...base, midias: await halloween() }
  if (tema.id === 'natal') return { ...base, midias: await natal() }
  if (tema.id === 'oscar') return { ...base, ...(await oscar(agora)) }
  return null
}
