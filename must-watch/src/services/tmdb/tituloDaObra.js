/*
 * O título de uma obra só pela chave ("filme:11541" → "Rocky: Um Lutador"), para as telas do admin que só
 * têm a chave (filas, registros, auditoria): o documento dublagens/{obra} não guarda o título da obra.
 * Uma consulta leve ao TMDB por obra e por sessão (a do pôster: services/tmdb/posterDoTitulo.js), sem tocar no banco.
 */
import { resumoSerie } from '@/services/tmdb/series'
import { tmdb } from '@/services/tmdb/cliente'

const cache = new Map()

export function tituloDaObra(chave) {
  const [tipo, id] = String(chave || '').split(':')
  if (!['filme', 'serie'].includes(tipo) || !Number(id)) return Promise.resolve(null)
  if (!cache.has(chave)) {
    const busca = (tipo === 'serie'
      ? resumoSerie(Number(id)).then((s) => s?.name || s?.original_name || null)
      : tmdb(`movie/${Number(id)}`).then((d) => d?.title || d?.original_title || null)
    ).catch(() => {
      cache.delete(chave) // falhou: deixa tentar de novo depois
      return null
    })
    cache.set(chave, busca)
  }
  return cache.get(chave)
}
