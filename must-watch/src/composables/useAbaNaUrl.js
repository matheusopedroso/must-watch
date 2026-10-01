/*
 * Aba da página guardada na URL (?aba=elenco), para que voltar para a página
 * (botão voltar do navegador/celular, ou um link compartilhado) reabra a mesma aba.
 *
 *   const aba = useAbaNaUrl({ validas: ['detalhes', 'elenco'], padrao: 'detalhes' })
 *   aba.value = 'elenco'   // troca a aba e atualiza a URL
 *
 * - Usa router.replace: trocar de aba não cria entrada no histórico (voltar
 *   continua indo para a página anterior, não para a aba anterior).
 * - A aba padrão não aparece na URL, para os links ficarem limpos.
 * - `padrao` pode ser uma função (ex.: depende da pessoa ser só dubladora).
 * - Valor desconhecido na URL vira a aba padrão.
 */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

export function useAbaNaUrl({ validas = [], padrao = '' } = {}) {
  const route = useRoute()
  const router = useRouter()
  const abaPadrao = () => (typeof padrao === 'function' ? padrao() : padrao)

  return computed({
    get() {
      const daUrl = typeof route.query.aba === 'string' ? route.query.aba : ''
      return daUrl && validas.includes(daUrl) ? daUrl : abaPadrao()
    },
    set(nova) {
      if (!validas.includes(nova)) return
      const query = { ...route.query }
      if (nova === abaPadrao()) delete query.aba
      else query.aba = nova
      if ((query.aba || '') === (route.query.aba || '')) return
      router.replace({ query, hash: route.hash })
    },
  })
}
