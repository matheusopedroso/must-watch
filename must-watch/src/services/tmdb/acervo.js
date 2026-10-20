/*
 * Os filmes do acervo em domínio público (utils/dominioPublico.js) com título e pôster do TMDB.
 * Uma consulta por filme (movie/<id>), em cache no aparelho como os outros detalhes, e de 4 em 4
 * para não tomar a fila do app. Só roda quando a faixa da Início chega perto da tela.
 */
import { tmdb } from './cliente'
import { normalizar } from './formato'
import { emParalelo } from '@/utils/paralelo'

export async function filmesDoAcervo(filmes = []) {
  const achados = await emParalelo(filmes, 4, async (f) => ({ ...normalizar(await tmdb(`movie/${f.tmdb}`), 'filme'), acervo: f }))
  return achados.filter((m) => m?.poster)
}
