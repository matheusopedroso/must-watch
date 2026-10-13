/*
 * A frase da pessoa virando um pedido de verdade ao TMDB.
 *
 * O dicionário (utils/jargao.js) é puro e não sabe de rede. O que falta é uma coisa só: as
 * entradas guardam a palavra-chave pelo NOME em inglês ("spoof"), e o `discover` só aceita id.
 * Resolver aqui — e não chumbar o número no dicionário — é de propósito: id errado faz a busca
 * devolver lixo em silêncio, e ninguém descobre.
 *
 * ─── O que isto custa ─────────────────────────────────────────────────────────
 * Uma chamada ao `search/keyword` por palavra NOVA, uma vez por dia por aparelho
 * (utils/cacheDiario.js). "Besteirol" são duas palavras: no primeiro uso do dia são duas
 * chamadas de TMDB — que é de graça —, e depois nenhuma. Palavra que o TMDB não conhece fica
 * guardada como "não existe", senão toda busca tentaria de novo.
 */
import { buscarPalavrasChave } from '@/services/tmdb/busca'
import { cacheDiario } from '@/utils/cacheDiario'
import { interpretar, juntarParams, semAcentos } from '@/utils/jargao'

/* pequeno: é um punhado de pares palavra→id, não um índice */
const cache = cacheDiario('mustwatch:jargao-palavras', { maxBytes: 20_000 })

/* o piso de qualquer busca por frase: nada de título sem voto nenhum no topo */
export const BASE = { sort_by: 'popularity.desc', 'vote_count.gte': 40 }

/* palavra em inglês → id do TMDB (null quando o TMDB não conhece) */
async function idsDasPalavras(palavras) {
  if (!palavras?.length) return []
  const guardado = cache.ler() || {}
  const mapa = { ...guardado }
  let mudou = false

  for (const palavra of palavras) {
    if (palavra in mapa) continue
    try {
      const achados = await buscarPalavrasChave(palavra)
      // o nome exato primeiro: "spoof" não pode virar "spoof documentary"
      const exato = achados.find((k) => semAcentos(k.nome) === semAcentos(palavra))
      mapa[palavra] = (exato || achados[0])?.id ?? null
    } catch {
      mapa[palavra] = null   // sem rede agora: a busca segue sem esta palavra
    }
    mudou = true
  }

  if (mudou) cache.guardar(mapa)
  return palavras.map((p) => mapa[p]).filter((id) => Number.isInteger(id))
}

/*
 * A leitura da frase + os parâmetros prontos para `descobrir(tipo, params)`.
 * Devolve também `entendido` e `sobrou`, que é o que a tela mostra para a pessoa conferir.
 */
export async function buscarPorFrase(frase) {
  const leitura = interpretar(frase)
  const ids = await idsDasPalavras(leitura.palavras)
  let params = juntarParams(BASE, leitura.params)
  // várias palavras-chave com "|": qualquer uma serve. Com "," o TMDB exigiria todas, e
  // "spoof E parody" devolve quase nada.
  if (ids.length) params = juntarParams(params, { with_keywords: ids.join('|') })
  return { ...leitura, params }
}

/* o admin mexeu, ou a pessoa quer forçar: a próxima busca resolve as palavras de novo */
export const esquecerPalavras = () => cache.esquecer()
