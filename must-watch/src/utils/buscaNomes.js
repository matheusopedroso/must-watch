/*
 * Busca por nome que entende o que a pessoa quis dizer (MiniSearch, ~7 KB, roda no aparelho):
 *   - erro de digitação: "Wendel Bezera" acha Wendel Bezerra (a partir de 4 letras por palavra)
 *   - começo da palavra: "wen bez" já acha
 *   - sem acento e sem maiúscula: "marcio simoes" acha Márcio Simões
 *   - todas as palavras precisam bater; a ordem é a relevância, com um empurrão para quem tem
 *     mais títulos (o mais conhecido primeiro quando o nome empata)
 * Carregado só quando alguém busca (import dinâmico em stores/buscaDubladores.js e
 * services/firebase/pessoas.js). Testes em tests/busca-nomes.test.mjs.
 */
import MiniSearch from 'minisearch'
import { semAcentoMinusculo } from '@/utils/texto'

const semAcento = semAcentoMinusculo

const OPCOES_BUSCA = {
  prefix: true,
  fuzzy: (termo) => (termo.length >= 4 ? 0.2 : false),
  combineWith: 'AND',
}

/* lista: [{ id, nome, obras? }] → índice pronto para buscarNomes */
export function criarBuscaDeNomes(lista = []) {
  const busca = new MiniSearch({
    fields: ['nome', 'apelido'], // o apelido ("Carlinhos Silveira"): utils/indiceBusca.js
    idField: 'id',
    tokenize: (texto) => String(texto || '').split(/[\s\-.'’"()]+/),
    processTerm: (termo) => semAcento(termo) || null,
  })
  const porId = new Map()
  for (const item of lista) {
    const id = item?.id == null ? '' : String(item.id)
    if (!id || !item.nome || porId.has(id)) continue // id repetido derrubaria o MiniSearch
    porId.set(id, item)
  }
  busca.addAll([...porId.values()].map((item) => ({ id: String(item.id), nome: item.nome, apelido: item.apelido || '' })))
  return { busca, porId }
}

/* → os itens da lista, do mais relevante para o menos (até `max`) */
export function buscarNomes(indice, texto, max = 12) {
  const consulta = String(texto || '').trim()
  if (!indice || consulta.length < 2) return []
  return indice.busca.search(consulta, OPCOES_BUSCA)
    .map((r) => {
      const item = indice.porId.get(String(r.id))
      return { item, nota: r.score * (1 + Math.log10(1 + (Number(item?.obras) || 0)) / 2) }
    })
    .filter((r) => r.item)
    .sort((a, b) => b.nota - a.nota)
    .slice(0, max)
    .map((r) => r.item)
}
