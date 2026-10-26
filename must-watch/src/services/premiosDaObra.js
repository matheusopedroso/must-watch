/*
 * Os prêmios de uma obra pelo Wikidata (regras em utils/premiosDaObra.js). Só roda quando o
 * modal "Prêmios" abre: 3 consultas (achar a obra, as declarações, os nomes), direto do
 * navegador (origin=*), sem passar pelo Firebase. Cache na memória pela sessão.
 *   → { vitorias, indicacoes, wikidata } ou null (a obra não está no Wikidata)
 */
import { buscasDaObra, idsParaRotulo, listaDePremios, premiosDaEntidade, rotuloDe } from '@/utils/premiosDaObra'

const WIKIDATA = 'https://www.wikidata.org/w/api.php'
const cache = new Map()

async function json(params) {
  const url = new URL(WIKIDATA)
  Object.entries({ format: 'json', origin: '*', ...params }).forEach(([k, v]) => url.searchParams.set(k, v))
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Wikidata respondeu ${r.status}`)
  return r.json()
}

async function idDaObra(midia) {
  for (const busca of buscasDaObra(midia)) {
    const r = await json({ action: 'query', list: 'search', srsearch: busca, srnamespace: '0', srlimit: '1' })
    const id = r?.query?.search?.[0]?.title
    if (/^Q\d+$/.test(id || '')) return id
  }
  return null
}

async function nomes(ids) {
  const saida = {}
  for (let i = 0; i < ids.length; i += 50) {
    const r = await json({ action: 'wbgetentities', ids: ids.slice(i, i + 50).join('|'), props: 'labels', languages: 'pt-br|en' })
    for (const [id, ent] of Object.entries(r?.entities || {})) saida[id] = rotuloDe(ent)
  }
  return saida
}

export function buscarPremiosDaObra(midia) {
  const chave = midia?.chave || `${midia?.tipo}:${midia?.id}`
  if (!cache.has(chave)) {
    const pedido = (async () => {
      const wikidata = await idDaObra(midia)
      if (!wikidata) return null
      const r = await json({ action: 'wbgetentities', ids: wikidata, props: 'claims' })
      const itens = premiosDaEntidade(r?.entities?.[wikidata])
      const lista = itens.length ? listaDePremios(itens, await nomes(idsParaRotulo(itens))) : { vitorias: [], indicacoes: [] }
      return { ...lista, wikidata }
    })()
    // falhou (rede): não guarda o erro, para tentar de novo ao reabrir
    pedido.catch(() => cache.delete(chave))
    cache.set(chave, pedido)
  }
  return cache.get(chave)
}
