// os tópicos de mentira do DubLanet (composables/useTopicosDublanet.js)
import { ref } from 'vue'
export function useTopicosDublanet() {
  const topicos = ref([])
  return { topicos, procurando: ref(false), procurar: async () => { topicos.value = [{ tid: 1, titulo: 'Naruto (Clássico)' }, { tid: 2, titulo: 'Naruto (Redublagem)' }] } }
}
