/*
 * Onde assistir dos títulos das "Sugestões para você" (carrossel e banner): uma consulta ao
 * TMDB por título (em cache), e o resumo para o cartão com os de "Meus streamings" na frente.
 *
 *   const { onde, carregarOnde, garantirOnde, ondeDe, nomeProvedor } = useOndeDasEscolhas()
 *   carregarOnde(midias)   busca os que faltam (o banner passa só o atual e os vizinhos)
 *   garantirOnde(m)        um título só, antes de ele entrar ("Já vi")
 *   ondeDe(m)              { lista, rotulo, meu } (utils/provedores.js)
 */
import { computed, ref } from 'vue'
import { ondeAssistir } from '@/services/tmdb/descoberta'
import { useConfigStore } from '@/stores/config'
import { analisarProvedor, resumoOndeAssistir } from '@/utils/provedores'
import { OPCOES_ONDE } from '@/utils/escolhas'

export function useOndeDasEscolhas() {
  const config = useConfigStore()
  const onde = ref({}) // chave -> provedores (TMDB) | null

  const consultar = (m) => ondeAssistir(m.tipo, m.id).catch(() => null)

  async function carregarOnde(lista) {
    const faltam = (lista || []).filter((m) => m && !(m.chave in onde.value))
    if (!faltam.length) return
    const vindos = await Promise.all(faltam.map(consultar))
    onde.value = { ...onde.value, ...Object.fromEntries(faltam.map((m, i) => [m.chave, vindos[i]])) }
  }

  async function garantirOnde(m) {
    if (m.chave in onde.value) return onde.value[m.chave]
    const provedores = await consultar(m)
    onde.value = { ...onde.value, [m.chave]: provedores }
    return provedores
  }

  const meus = computed(() => new Set(config.filtros.streamingAtivo ? config.filtros.streamingSelecionados || [] : []))
  const ondeDe = (m) => resumoOndeAssistir(onde.value[m?.chave], meus.value, OPCOES_ONDE)
  const nomeProvedor = (p) => analisarProvedor(p.nome).nome

  return { onde, carregarOnde, garantirOnde, ondeDe, nomeProvedor }
}
