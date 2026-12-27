/*
 * Os filmes em cartaz no Brasil (TMDB movie/now_playing, region=BR), para o topo do banner da Início
 * (utils/lancamentos.js escolhe os maiores). 1 consulta por dia no aparelho (cacheDiario); falhou: sem lançamentos
 * (o banner fica só com as sugestões, como antes). → [mídia normalizada + lancamento (AAAA-MM-DD)]
 */
import { tmdb } from '@/services/tmdb/cliente'
import { normalizar } from '@/services/tmdb/formato'
import { cacheDiario } from '@/utils/cacheDiario'

const copia = cacheDiario('mustwatch:lancamentos-cinema')
let pedido = null

export function lancamentosNosCinemas() {
  const guardado = copia.ler()
  if (guardado) return Promise.resolve(guardado)
  pedido ||= tmdb('movie/now_playing', { region: 'BR', page: 1 })
    .then((d) => {
      const lista = (d?.results || []).map((x) => ({ ...normalizar(x, 'filme'), lancamento: x.release_date || null }))
      copia.guardar(lista)
      return lista
    })
    .catch(() => [])
    .finally(() => { pedido = null })
  return pedido
}
