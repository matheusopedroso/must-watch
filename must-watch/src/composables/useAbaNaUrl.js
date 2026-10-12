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
 * - `parametro` troca o nome na URL (ex.: 'onde' → ?onde=vod), para ter mais de um filtro na mesma tela.
 * - `validas: null` aceita qualquer texto (filtro com valores que só se sabe depois, ex.: o nome de um streaming).
 */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

export function useAbaNaUrl({ validas = [], padrao = '', parametro = 'aba' } = {}) {
  const route = useRoute()
  const router = useRouter()
  const abaPadrao = () => (typeof padrao === 'function' ? padrao() : padrao)
  const valida = (valor) => (validas === null ? typeof valor === 'string' && valor !== '' : validas.includes(valor))

  return computed({
    get() {
      const daUrl = typeof route.query[parametro] === 'string' ? route.query[parametro] : ''
      return daUrl && valida(daUrl) ? daUrl : abaPadrao()
    },
    set(nova) {
      if (nova !== abaPadrao() && !valida(nova)) return
      const query = { ...route.query }
      if (nova === abaPadrao()) delete query[parametro]
      else query[parametro] = nova
      if ((query[parametro] || '') === (route.query[parametro] || '')) return
      router.replace({ query, hash: route.hash })
    },
  })
}
