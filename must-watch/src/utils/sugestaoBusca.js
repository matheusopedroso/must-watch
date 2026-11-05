/*
 * "Você quis dizer…?" da Busca: a busca do TMDB não perdoa erro de digitação nem de fala
 * ("interestellar", "brekin bad", "o poderozo chefao" voltam vazios). Quando não acha nada, o
 * aparelho compara o texto com a lista dos títulos mais populares no Brasil
 * (dist/dados/titulos-populares.json, montada na publicação: scripts/titulosPopulares.mjs) e sugere
 * o mais parecido. Nomes de dubladores já perdoam erro na própria busca (utils/buscaNomes.js).
 * MiniSearch (já usado nos nomes), carregado só quando a busca volta vazia. Testes em tests/sugestao-busca.test.mjs.
 */
import MiniSearch from 'minisearch'
import { semAcentoMinusculo } from '@/utils/texto'

const PALAVRAS_VAZIAS = new Set(['o', 'a', 'os', 'as', 'de', 'do', 'da', 'dos', 'das', 'e', 'the', 'of', 'and', 'um', 'uma'])

/* { titulos: [[tipo, id, nome, original?], …] } → índice (a posição na lista é a popularidade) */
export function criarIndiceSugestoes(doc) {
  const lista = Array.isArray(doc?.titulos) ? doc.titulos : []
  const busca = new MiniSearch({
    fields: ['nome', 'original'],
    storeFields: ['nome', 'tipo', 'tmdb', 'posicao'],
    tokenize: (texto) => String(texto || '').split(/[\s\-.:,;!?'’"()&/]+/),
    processTerm: (termo) => {
      const t = semAcentoMinusculo(termo)
      return t && !PALAVRAS_VAZIAS.has(t) ? t : null
    },
  })
  busca.addAll(lista.map(([tipo, id, nome, original], posicao) => ({
    id: `${tipo}:${id}`, tipo: tipo === 's' ? 'serie' : 'filme', tmdb: id, nome, original: original || '', posicao,
  })))
  return busca
}

/* "Interestellar" já é igual a "Interstellar" sem acento e maiúscula? então não é sugestão, é o mesmo */
const palavras = (t) => String(t).split(/[\s\-.:,;!?'’"()&/]+/).filter((p) => p && !PALAVRAS_VAZIAS.has(semAcentoMinusculo(p))).length
const mesmo = (a, b) => semAcentoMinusculo(a).replace(/[^a-z0-9]/g, '') === semAcentoMinusculo(b).replace(/[^a-z0-9]/g, '')

/*
 * → até `max` sugestões [{ nome, tipo, id }], a melhor primeiro. Todas as palavras têm de bater
 * (com erro de até ~1 letra a cada 3); o título mais popular ganha no empate.
 */
export function sugerirTitulos(indice, texto, max = 3) {
  const consulta = String(texto || '').trim()
  if (!indice || consulta.length < 3) return []
  const resultados = indice.search(consulta, {
    prefix: (termo) => termo.length >= 4,
    fuzzy: (termo) => (termo.length >= 4 ? 0.34 : termo.length === 3 ? 0.34 : false),
    combineWith: 'AND',
    boost: { nome: 1.2 },
  })
  if (!resultados.length) return []
  const melhor = resultados[0].score
  return resultados
    .filter((r) => r.score >= melhor * 0.5) // longe demais do melhor: não ajuda
    // a popularidade desempata o que ficou perto (o 1º da lista vale +30%), e o título com
    // palavras a mais do que foi digitado perde um pouco ("brekin bad": Breaking Bad antes de El Camino)
    .map((r) => ({ ...r, nota: r.score * (1 + 0.3 * (1 - r.posicao / 5000)) / (1 + 0.15 * Math.max(0, palavras(r.nome) - palavras(consulta))) }))
    .sort((a, b) => b.nota - a.nota)
    .filter((r, i, todos) => todos.findIndex((x) => x.nome === r.nome) === i)
    .filter((r) => !mesmo(r.nome, consulta))
    .slice(0, max)
    .map((r) => ({ nome: r.nome, tipo: r.tipo, id: r.tmdb }))
}
