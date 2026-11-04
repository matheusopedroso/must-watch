/*
 * As artes das "Sugestões para você" (carrossel e banner): pôster limpo (sem o nome), cena
 * sem texto e classificação — uma consulta ao TMDB por título, em cache (extrasDoCarrossel).
 *
 *   const { extras, tentou, carregarExtras, garantirExtra, definirExtra } = useArtesDasEscolhas({ noAparelho })
 *   noAparelho  guarda as da semana no aparelho (lerArtesDaSemana/guardarArtesDaSemana): ao voltar
 *               à Início, a arte certa aparece direto — sem a imagem provisória antes, que também
 *               era baixada à toa (no banner, uma cena original de centenas de KB por título)
 *   tentou(m)   a consulta do título já voltou (com ou sem arte): dá para escolher a imagem
 *
 * Cada título entra assim que a consulta dele volta (o primeiro não espera o mais lento); no
 * aparelho, grava uma vez só, quando todas voltam. Título cuja consulta falhou não é guardado:
 * tenta de novo na próxima vez. A arte que o carrossel já mostrou (`exibido`) nunca é apagada por
 * uma resposta nova.
 */
import { ref } from 'vue'
import { extrasDoCarrossel, semanaAtual } from '@/services/tmdb/relacionados'

/* artes da semana no aparelho: { semana, itens: { chave: { poster, fundo, classificacao, exibido } } } (até 60)
   exibido = a imagem que o cartão do carrossel mostrou: depois de aparecer, ela não troca mais na semana */
const CHAVE_ARTES = 'mustwatch:carrossel-artes'
export function lerArtesDaSemana() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_ARTES) || 'null')
    return salvo?.semana === semanaAtual() ? salvo.itens || {} : {}
  } catch { return {} }
}
export function guardarArtesDaSemana(itens) {
  try {
    const recentes = Object.fromEntries(Object.entries(itens).slice(-60))
    localStorage.setItem(CHAVE_ARTES, JSON.stringify({ semana: semanaAtual(), itens: recentes }))
  } catch { /* sem espaço: só não guarda */ }
}

export function useArtesDasEscolhas({ noAparelho = false } = {}) {
  const extras = ref(noAparelho ? lerArtesDaSemana() : {}) // chave -> { poster, fundo, classificacao, exibido? }
  const voltaram = ref(new Set()) // as consultas que voltaram nesta sessão, mesmo as que falharam
  const guardar = () => { if (noAparelho) guardarArtesDaSemana(extras.value) }
  const tentou = (m) => Boolean(m?.chave) && (m.chave in extras.value || voltaram.value.has(m.chave))

  function definirExtra(chave, valor) {
    extras.value = { ...extras.value, [chave]: valor }
    guardar()
  }

  async function carregarExtras(midias) {
    const faltam = (midias || []).filter((m) => !(m.chave in extras.value))
    if (!faltam.length) return
    let chegou = false
    await Promise.all(faltam.map(async (m) => {
      const vindo = await extrasDoCarrossel(m.tipo, m.id).catch(() => null)
      voltaram.value = new Set([...voltaram.value, m.chave])
      if (!vindo) return
      const exibido = extras.value[m.chave]?.exibido
      extras.value = { ...extras.value, [m.chave]: exibido ? { ...vindo, exibido } : vindo }
      chegou = true
    }))
    if (chegou) guardar()
  }

  /* um título só (o "Já vi" prepara o cartão novo); falha → sem arte, o cartão usa a normal */
  const garantirExtra = (m) => (m.chave in extras.value
    ? Promise.resolve(extras.value[m.chave])
    : extrasDoCarrossel(m.tipo, m.id).catch(() => ({})))

  return { extras, tentou, carregarExtras, garantirExtra, definirExtra }
}
