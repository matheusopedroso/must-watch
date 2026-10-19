/*
 * Quais títulos têm voz cadastrada no app (indices/obrasDubladas, utils/vozes.js), uma vez por
 * sessão e no máximo 1 leitura por aparelho por dia (o resto vem da cópia do dia).
 *   useObrasDubladas()   → { dubladas (Set | null), carregar(), tem(midia) }   (filtro do Descobrir)
 *   useSeloDublado(midia) → computed: mostra o selo "Dublado" no pôster?
 *   useMarcaDublagemAdmin(midia) → computed: mostra o "D" do admin no cartão?
 *   useDublagemParaAdmin() → (midia) => boolean, para faixas com vários itens
 *   anotarDublagens([[chave, temVoz]]) → a store de dublagens avisa o que leu/gravou/apagou na sessão
 * O selo só aparece (e o índice só é baixado) para quem escolheu o foco na dublagem (utils/foco.js);
 * a marca "D", só para o admin, que vê também o que entrou depois da rotina (temDublagemAgora).
 */
import { computed, shallowRef, toValue, watch } from 'vue'
import { useConfigStore } from '@/stores/config'
import { useContaStore } from '@/stores/conta'
import { focoValido } from '@/utils/foco'
import { CHAVE_CACHE_DUBLAGENS, chaveCurta, obrasComVozNoCache, temDublagem, temDublagemAgora } from '@/utils/vozes'

const dubladas = shallowRef(null)
let pedido = null

function carregar() {
  if (!pedido) {
    pedido = import('@/services/firebase/indices')
      .then(({ carregarObrasDubladasFirebase }) => carregarObrasDubladasFirebase())
      .then((conjunto) => { dubladas.value = conjunto })
      .catch(() => { pedido = null }) // sem rede: tenta de novo na próxima vez
  }
  return pedido
}

/* depois de regravar o índice (Admin → Auditoria → Atualizar índices): relê da cópia do dia, sem consulta */
export function recarregarObrasDubladas() {
  pedido = null
  return carregar()
}

export function useObrasDubladas() {
  return { dubladas, carregar, tem: (midia) => temDublagem(dubladas.value, midia) }
}

export function useSeloDublado(midia) {
  const config = useConfigStore()
  const ativo = computed(() => focoValido(config.foco) === 'dublagem')
  // a primeira vez que um cartão aparece com o foco na dublagem, baixa o índice (os outros esperam o mesmo pedido)
  watch(ativo, (sim) => { if (sim) carregar() }, { immediate: true })
  return computed(() => ativo.value && temDublagem(dubladas.value, toValue(midia)))
}

/* o que a sessão sabe a mais que o índice (só leitura/gravação/remoção da própria store, sem consulta) */
const daSessao = shallowRef({ comVoz: new Set(), semVoz: new Set() })
export function anotarDublagens(entradas = []) {
  const comVoz = new Set(daSessao.value.comVoz)
  const semVoz = new Set(daSessao.value.semVoz)
  let mudou = false
  for (const [chave, temVoz, apagada = false] of entradas) {
    const curta = chaveCurta(chave)
    if (!curta) continue
    if (temVoz && (!comVoz.has(curta) || semVoz.has(curta))) { comVoz.add(curta); semVoz.delete(curta); mudou = true }
    // só a remoção explícita esconde o que o índice diz (cache vazio pode ser só antigo)
    if (!temVoz && apagada && !semVoz.has(curta)) { semVoz.add(curta); comVoz.delete(curta); mudou = true }
  }
  if (mudou) daSessao.value = { comVoz, semVoz }
}

/* admin: (midia) → tem dublagem cadastrada? Para listas (uma chamada por item no template) */
let semeado = false
/* as obras com voz que este aparelho já abriu (a cópia local da store), sem esperar abrir um título */
function semearDoAparelho() {
  if (semeado) return
  semeado = true
  try { anotarDublagens(obrasComVozNoCache(JSON.parse(localStorage.getItem(CHAVE_CACHE_DUBLAGENS) || '{}')).map((c) => [c, true])) } catch { /* sem cópia: só o índice */ }
}

export function useDublagemParaAdmin() {
  const conta = useContaStore()
  const ativo = computed(() => Boolean(conta.usuario?.admin))
  watch(ativo, (sim) => { if (sim) { semearDoAparelho(); carregar() } }, { immediate: true })
  return (midia) => ativo.value && temDublagemAgora(dubladas.value, midia, daSessao.value)
}
export function useMarcaDublagemAdmin(midia) {
  const tem = useDublagemParaAdmin()
  return computed(() => tem(toValue(midia)))
}
