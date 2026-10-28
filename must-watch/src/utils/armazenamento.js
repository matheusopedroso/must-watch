/*
 * Gravação segura no localStorage para os dados da pessoa (histórico, episódios,
 * listas). O limite é de ~5 MB por site, somando todas as chaves: se estourar,
 * esvazia o cache do TMDB (descartável, se refaz sozinho) e grava de novo.
 *
 *   const itens = useLocalStorage('mustwatch:historico', [], { onError: aoFaltarEspaco('mustwatch:historico', () => itens.value) })
 */
import { liberarEspacoCacheTmdb } from '@/services/tmdb/cliente'

const ehFaltaDeEspaco = (erro) =>
  erro?.name === 'QuotaExceededError' || erro?.name === 'NS_ERROR_DOM_QUOTA_REACHED' || erro?.code === 22 || erro?.code === 1014

export function aoFaltarEspaco(chave, valorAtual) {
  return (erro) => {
    if (!ehFaltaDeEspaco(erro)) {
      console.error(`[Must Watch] Não foi possível salvar "${chave}" no navegador:`, erro)
      return
    }
    const liberado = liberarEspacoCacheTmdb()
    try {
      localStorage.setItem(chave, JSON.stringify(valorAtual()))
      console.info(`[Must Watch] Espaço liberado (${Math.round(liberado / 1024)} KB do cache do TMDB) para salvar "${chave}".`)
    } catch (erroDeNovo) {
      // ainda sem espaço: os dados continuam na memória e na conta (Firestore)
      console.warn(`[Must Watch] Sem espaço no navegador para "${chave}"; os dados seguem salvos na conta.`, erroDeNovo)
    }
  }
}

/*
 * Ao abrir o app: se os caches descartáveis (dublagem, importação em lote, TMDB)
 * passarem de LIMITE_CACHES, são apagados — eles se refazem sozinhos. Isso garante
 * espaço para o que importa (login do Firebase, histórico, listas).
 */
const CACHES_DESCARTAVEIS = [
  'mustwatch:dublagens-cache', 'mustwatch:dublagens-cache-atualizado', 'mustwatch:dublagens-fontes',
  'mustwatch:dublagens-fichas', 'mustwatch:dublagens-auto',
  'mustwatch:importacao-lote-paginas', 'mustwatch:importacao-lote-registro', 'mustwatch:carrossel-artes', 'mustwatch:sorteio-dia', 'mustwatch:sorteio-dia-v2',
]
const LIMITE_CACHES = 1.5 * 1024 * 1024 // caracteres (~3 MB em UTF-16)
export function limparCachesGrandes() {
  try {
    const total = CACHES_DESCARTAVEIS.reduce((soma, chave) => soma + (localStorage.getItem(chave)?.length || 0), 0)
    if (total <= LIMITE_CACHES) return 0
    for (const chave of CACHES_DESCARTAVEIS) localStorage.removeItem(chave)
    const tmdb = liberarEspacoCacheTmdb()
    console.info(`[Must Watch] Caches do navegador limpos (${Math.round((total + tmdb) / 1024)} KB) para liberar espaço.`)
    return total + tmdb
  } catch {
    return 0
  }
}
