/*
 * O tema do momento (utils/temas.js): o calendário + o ajuste do admin (indices/tema).
 *   doMomento  o tema que vale agora para o app, antes da escolha da pessoa (quem aplica, já com
 *              Perfil → Aparência → Temas do momento, é stores/config.js)
 * O ajuste fica no aparelho por 6 h (mustwatch:tema): 1 leitura a cada 6 h, e só depois que a
 * primeira tela já abriu (iniciar(), no App.vue). `agora` anda de hora em hora, para o tema virar
 * sozinho com o app aberto na virada do dia.
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { temaDoMomento } from '@/utils/temas'

const CHAVE = 'mustwatch:tema'
const VALIDADE_MS = 6 * 60 * 60 * 1000
const ESPERA_PARA_LER_MS = 5000

const lerCache = () => {
  try { return JSON.parse(localStorage.getItem(CHAVE) || 'null') } catch { return null }
}
const guardarCache = (ajuste) => {
  try { localStorage.setItem(CHAVE, JSON.stringify({ lidoEm: Date.now(), ajuste })) } catch { /* sem armazenamento */ }
}

export const useTemaStore = defineStore('tema', () => {
  const ajuste = ref(lerCache()?.ajuste ?? null)
  const agora = ref(Date.now())
  const doMomento = computed(() => temaDoMomento(agora.value, ajuste.value))

  async function carregar({ forcar = false } = {}) {
    const cache = lerCache()
    if (!forcar && cache && Date.now() - Number(cache.lidoEm || 0) < VALIDADE_MS) return
    try {
      const { lerAjusteTema } = await import('@/repositorios/tema')
      ajuste.value = await lerAjusteTema()
      guardarCache(ajuste.value)
    } catch { /* sem rede: segue o calendário (ou o último ajuste guardado) */ }
  }

  let iniciado = false
  function iniciar() {
    if (iniciado || typeof window === 'undefined') return
    iniciado = true
    window.setInterval(() => { agora.value = Date.now() }, 60 * 60 * 1000)
    window.setTimeout(() => carregar(), ESPERA_PARA_LER_MS)
  }

  /* admin (Admin → Tema e integrações → Tema do app) */
  async function salvar(novo) {
    const { salvarAjusteTema } = await import('@/repositorios/tema')
    ajuste.value = { ...(ajuste.value || {}), ...(await salvarAjusteTema(novo)) }
    guardarCache(ajuste.value)
  }

  /* admin (Admin → Especiais): o mapa tema → especial, o destaque da Início e os agendados já gravados, também neste aparelho */
  function definirEspeciais({ especiais = {}, destaque = null, agenda = null } = {}) {
    ajuste.value = { ...(ajuste.value || {}), especiais, destaque, agenda }
    guardarCache(ajuste.value)
  }

  return { ajuste, doMomento, carregar, iniciar, salvar, definirEspeciais }
})
