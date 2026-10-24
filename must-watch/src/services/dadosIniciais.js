/*
 * Os dados que vieram no HTML da página do título (functions/previaLink.js → utils/dadosIniciais.js):
 * a resposta do TMDB e a dublagem da obra, para a primeira abertura não pedir de novo.
 *   respostaInicialTmdb(chaveCache)  — services/tmdb/cliente.js, antes de ir ao TMDB
 *   dublagemInicial(chave)           — services/firebase/dublagens/obra.js, antes de ler o Firestore
 * Cada dado vale uma vez (depois o cache de sempre assume) e só enquanto for recente. A resposta
 * do TMDB, só com a região Brasil (a página do servidor é feita com ela); a dublagem, só para
 * quem não está no beta: o admin que acabou de editar não pode ver a cópia do CDN.
 */
import { ID_DADOS_INICIAIS, VALIDADE_DADOS_INICIAIS_MS } from '@/utils/dadosIniciais'
import { paisAtual } from '@/utils/regiao'

let dados

function ler() {
  if (dados !== undefined) return dados
  dados = null
  try {
    const el = typeof document !== 'undefined' ? document.getElementById(ID_DADOS_INICIAIS) : null
    if (!el) return dados
    const lido = JSON.parse(el.textContent || 'null')
    el.remove() // lido uma vez; o texto não precisa ficar na página
    if (lido && Date.now() - Number(lido.em || 0) < VALIDADE_DADOS_INICIAIS_MS) dados = lido
  } catch {
    dados = null
  }
  return dados
}

export function respostaInicialTmdb(chaveCache) {
  if (paisAtual() !== 'BR') return null
  const d = ler()
  const resposta = d?.tmdb?.[chaveCache]
  if (!resposta) return null
  delete d.tmdb[chaveCache]
  return resposta
}

/* → o documento, null (a obra não tem dublagem) ou undefined (não veio: lê do Firestore) */
export function dublagemInicial(chave) {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('com-acesso')) return undefined
  const d = ler()
  if (!d?.dublagens || !(chave in d.dublagens)) return undefined
  const doc = d.dublagens[chave]
  delete d.dublagens[chave]
  return doc
}
