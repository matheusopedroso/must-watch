/*
 * As artes das "Sugestões para você" (carrossel e banner): pôster limpo (sem o nome), cena
 * sem texto e classificação — uma consulta ao TMDB por título, em cache (extrasDoCarrossel).
 *
 *   const { extras, carregarExtras, garantirExtra, definirExtra } = useArtesDasEscolhas({ inicial, aoGuardar })
 *   inicial     o que já se tem (o carrossel guarda as da semana no aparelho)
 *   aoGuardar   chamado a cada mudança (o carrossel grava no aparelho)
 *
 * Título cuja consulta falhou não é guardado: tenta de novo na próxima vez. A arte que o
 * carrossel já mostrou (`exibido`) nunca é apagada por uma resposta nova.
 */
import { ref } from 'vue'
import { extrasDoCarrossel } from '@/services/tmdb/relacionados'

export function useArtesDasEscolhas({ inicial = {}, aoGuardar = () => {} } = {}) {
  const extras = ref(inicial) // chave -> { poster, fundo, classificacao, exibido? }

  function definirExtra(chave, valor) {
    extras.value = { ...extras.value, [chave]: valor }
    aoGuardar(extras.value)
  }

  async function carregarExtras(midias) {
    const faltam = (midias || []).filter((m) => !(m.chave in extras.value))
    if (!faltam.length) return
    const vindos = await Promise.all(faltam.map((m) => extrasDoCarrossel(m.tipo, m.id).catch(() => null)))
    const novos = {}
    faltam.forEach((m, i) => {
      if (!vindos[i]) return
      const exibido = extras.value[m.chave]?.exibido
      novos[m.chave] = exibido ? { ...vindos[i], exibido } : vindos[i]
    })
    if (!Object.keys(novos).length) return
    extras.value = { ...extras.value, ...novos }
    aoGuardar(extras.value)
  }

  /* um título só (o "Já vi" prepara o cartão novo); falha → sem arte, o cartão usa a normal */
  const garantirExtra = (m) => (m.chave in extras.value
    ? Promise.resolve(extras.value[m.chave])
    : extrasDoCarrossel(m.tipo, m.id).catch(() => ({})))

  return { extras, carregarExtras, garantirExtra, definirExtra }
}
