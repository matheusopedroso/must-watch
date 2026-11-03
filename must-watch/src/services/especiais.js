/*
 * As seções automáticas das páginas especiais (utils/especiais.js → regra): o discover do TMDB,
 * uma consulta por tipo (filme e/ou série), em cache como toda consulta ao TMDB. Nenhuma leitura
 * no Firestore. → as mídias normalizadas, com pôster, até 20.
 */
import { MAXIMO_DA_FAIXA, juntarTipos, paramsDaRegra, tiposDaRegra } from '@/utils/especiais'

export const MAXIMO_DA_SECAO = MAXIMO_DA_FAIXA

export async function carregarSecaoDaRegra(regra) {
  const tipos = tiposDaRegra(regra)
  if (!tipos.length || !(regra?.palavras?.length || regra?.generos?.length)) return []
  const { descobrir } = await import('@/services/tmdb/descoberta')
  const listas = await Promise.all(tipos.map((t) => descobrir(t, paramsDaRegra(regra, t)).then((r) => r.midias).catch(() => [])))
  return juntarTipos(...listas).filter((m) => m.poster).slice(0, MAXIMO_DA_SECAO * 2)
}
