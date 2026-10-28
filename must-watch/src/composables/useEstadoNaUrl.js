/*
 * Filtros de uma lista guardados na URL (/dubladores?filtro=memoria&ordem=az&q=briggs): o link
 * abre a tela do jeito que estava (dá para mandar "Em memória" direto) e recarregar não perde nada.
 * É o useAbaNaUrl para vários valores ao mesmo tempo, com refs comuns na tela:
 *
 *   useEstadoNaUrl({
 *     filtro: { valor: filtro, padrao: 'todos', validos: ['todos', 'memoria'] },
 *     q: { valor: busca, padrao: '', validos: null, espera: 400 }, // texto: grava depois de parar de digitar
 *   })
 *
 * - router.replace: mexer no filtro não cria entrada no histórico; o padrão não aparece na URL.
 * - Telas em KeepAlive (Dubladores): só lê e grava enquanto a rota é a desta tela — ao abrir outra
 *   página, a query dela não pode zerar os filtros (nem a rolagem guardada) desta.
 * - `validos: null` aceita qualquer texto (a busca); valor desconhecido na URL vira o padrão.
 */
import { onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

export function useEstadoNaUrl(campos = {}) {
  const route = useRoute()
  const router = useRouter()
  const caminho = route.path
  const nomes = Object.keys(campos)
  const naTela = () => route.path === caminho
  const valido = (c, v) => typeof v === 'string' && v !== '' && (c.validos === null ? v.length <= 120 : (typeof c.validos === 'function' ? c.validos() : c.validos).includes(v))
  const daUrl = (nome) => {
    const c = campos[nome]
    const v = route.query[nome]
    return valido(c, v) ? v : c.padrao
  }

  // URL → tela (ao abrir e quando um link muda a query desta mesma tela). O que esta tela acabou
  // de gravar não volta: com a busca, apagaria o espaço do fim ou o que foi digitado depois.
  const gravados = new Map()
  const textoDe = (v) => (typeof v === 'string' ? v.trim() : '')
  function lerDaUrl() {
    for (const nome of nomes) {
      const naUrl = route.query[nome] ?? ''
      if (gravados.has(nome) && gravados.get(nome) === naUrl) continue
      gravados.delete(nome)
      const v = daUrl(nome)
      if (textoDe(campos[nome].valor.value) !== v) campos[nome].valor.value = v
    }
  }
  lerDaUrl()
  watch(() => (naTela() ? nomes.map((n) => route.query[n] ?? '').join('\u0001') : null), (chave) => { if (chave !== null) lerDaUrl() })

  // tela → URL (o texto espera parar de digitar)
  function gravar() {
    if (!naTela()) return
    const query = { ...route.query }
    for (const nome of nomes) {
      const { valor, padrao } = campos[nome]
      const v = textoDe(valor.value)
      if (!v || v === padrao) delete query[nome]
      else query[nome] = v
    }
    if (nomes.every((n) => (query[n] ?? '') === (route.query[n] ?? ''))) return
    for (const n of nomes) gravados.set(n, query[n] ?? '')
    router.replace({ query, hash: route.hash })
  }
  const esperas = new Map()
  for (const nome of nomes) {
    const { valor, espera = 0 } = campos[nome]
    watch(valor, () => {
      if (!espera) return gravar()
      clearTimeout(esperas.get(nome))
      esperas.set(nome, setTimeout(gravar, espera))
    })
  }
  onBeforeUnmount(() => esperas.forEach(clearTimeout))
  return { lerDaUrl }
}
