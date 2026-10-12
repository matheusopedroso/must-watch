/*
 * A página do título (DetalhesView), na parte que é só regra: a linha de metadados, o link do
 * IMDb e a cor da nota do Metacritic. Testes em tests/titulo.test.mjs.
 */
import { formatarDuracao, plural } from '@/utils/midia'

/* "2021 · 3 temporadas · 30 episódios · 45 min por ep." — ou "2019 · 2h 10min" no filme */
export function metaDoTitulo(m) {
  if (!m) return []
  const itens = []
  if (m.ano) itens.push(m.ano)
  if (m.tipo === 'serie') {
    itens.push(m.temporadas ? plural(m.temporadas, 'temporada', 'temporadas') : 'Série')
    if (m.episodios) itens.push(plural(m.episodios, 'episódio', 'episódios'))
  }
  const dur = formatarDuracao(m.duracao)
  if (dur) itens.push(m.tipo === 'serie' ? `${dur} por ep.` : dur)
  return itens
}

/* o título no IMDb; sem o id, a busca pelo nome */
export const linkImdb = (m) => (m?.imdb
  ? `https://www.imdb.com/title/${m.imdb}/`
  : `https://www.imdb.com/find/?q=${encodeURIComponent(m?.titulo ?? '')}`)

/* cores do Metacritic: verde (61+), amarelo (40–60), vermelho (até 39) */
export const corMetacritic = (v) => (v >= 61 ? 'boa' : v >= 40 ? 'media' : 'ruim')

/* notas externas que não vieram (erro ao buscar): a linha some em vez de ficar carregando */
export const NOTAS_VAZIAS = { notaImdb: null, rottenTomatoes: null, metacritic: null, premios: null }
