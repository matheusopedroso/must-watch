/*
 * Listas de outras pessoas: as que você salvou (aba Salvas) e as mais salvas (aba Populares).
 * As suas listas públicas continuam no store `listas` (com o campo `publica`).
 * Custos em services/firebase/listasPublicas.js.
 */
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useContaStore } from './conta'
import { carregarListasSalvasFirebase, carregarListasPopularesFirebase, definirListaSalvaFirebase, esquecerListasSalvas } from '@/services/firebase/listasPublicas'

export const useListasPublicasStore = defineStore('listasPublicas', () => {
  const conta = useContaStore()
  const salvas = ref({}) // id -> { nome, dono, capas, total, salvoEm }
  const salvasCarregadas = ref(false)
  const populares = ref([])
  const carregandoPopulares = ref(false)

  const uid = computed(() => (conta.conectadoGoogle ? conta.usuario?.uid : null))
  // trocou de conta: esquece as salvas da anterior
  watch(uid, () => {
    salvas.value = {}
    salvasCarregadas.value = false
    esquecerListasSalvas()
  })

  async function carregarSalvas() {
    if (salvasCarregadas.value || !uid.value) return
    salvas.value = await carregarListasSalvasFirebase(uid.value)
    salvasCarregadas.value = true
  }
  const listaSalvas = computed(() => Object.entries(salvas.value)
    .map(([id, r]) => ({ id, ...r }))
    .sort((a, b) => Number(b.salvoEm || 0) - Number(a.salvoEm || 0)))
  const estaSalva = (id) => Boolean(salvas.value[id])

  /* salva ou tira; devolve o novo estado (null se não deu) */
  async function alternarSalva(pub, { existe = true } = {}) {
    if (!uid.value || !pub?.id) return null
    await carregarSalvas()
    const salvar = !estaSalva(pub.id)
    const ok = await definirListaSalvaFirebase(uid.value, pub, salvar, { existe })
    if (!ok) return null
    const novas = { ...salvas.value }
    if (salvar) novas[pub.id] = { nome: pub.nome, dono: pub.dono, capas: (pub.capas || []).slice(0, 4), total: pub.total, salvoEm: Date.now() }
    else delete novas[pub.id]
    salvas.value = novas
    // o número em Populares acompanha (sem reler)
    populares.value = populares.value.map((l) => (l.id === pub.id ? { ...l, salvos: Math.max(0, (l.salvos || 0) + (salvar ? 1 : -1)) } : l))
    return salvar
  }

  async function carregarPopulares({ forcar = false } = {}) {
    if (carregandoPopulares.value || (populares.value.length && !forcar)) return
    carregandoPopulares.value = true
    try { populares.value = await carregarListasPopularesFirebase({ forcar }) } finally { carregandoPopulares.value = false }
  }

  return { salvas, salvasCarregadas, listaSalvas, estaSalva, carregarSalvas, alternarSalva, populares, carregandoPopulares, carregarPopulares, uid }
})
