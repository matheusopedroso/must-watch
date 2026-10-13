/*
 * Quem dublou o que a pessoa assistiu: o índice indices/vozesDasObras cruzado com o histórico
 * (utils/vozes.js). No aparelho fica só o cruzamento (dublador → chaves assistidas), pequeno,
 * por um dia; ele é refeito antes disso quando aparece título novo no histórico.
 * Nomes e fotos vêm da lista de dubladores (indices/dubladoresBusca, já em cache de 1 dia).
 *
 *   estado: 'carregando' | 'pronto' | 'indisponivel' (sem Firebase, índice ainda não gerado ou erro)
 */
import { computed, ref, watch } from 'vue'
import { carregarVozesDasObrasFirebase } from '@/services/firebase/indices'
import { useDubladoresStore } from '@/stores/dubladores'
import { cacheDiario } from '@/utils/cacheDiario'
import { vozesCobrem, vozesDasChaves } from '@/utils/vozes'

const guardado = cacheDiario('mustwatch:vozes-do-historico')

export function useVozesDoHistorico(chaves) {
  const dubladores = useDubladoresStore()
  const porDublador = ref({})
  const estado = ref('carregando')
  let versao = 0

  async function carregar() {
    const minha = ++versao
    const lista = [...new Set(chaves.value)].sort()
    try {
      const salvo = guardado.ler()
      let cruzamento = vozesCobrem(salvo, lista) ? salvo.porDublador : null
      if (!cruzamento) {
        estado.value = 'carregando'
        const indice = await carregarVozesDasObrasFirebase(lista)
        if (minha !== versao) return
        if (!indice) { estado.value = 'indisponivel'; return }
        cruzamento = vozesDasChaves(indice, lista)
        guardado.guardar({ chaves: lista, porDublador: cruzamento })
      }
      await dubladores.carregar()
      if (minha !== versao) return
      porDublador.value = cruzamento
      estado.value = 'pronto'
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível carregar as vozes do histórico:', erro)
      if (minha === versao) estado.value = 'indisponivel'
    }
  }
  // só refaz quando o conjunto muda de verdade (não a cada marcação do mesmo título)
  watch(() => [...new Set(chaves.value)].sort().join(','), carregar, { immediate: true })

  const porId = computed(() => new Map(dubladores.itens.map((d) => [String(d.id), d])))
  const dublador = (id) => porId.value.get(String(id)) || null

  return { porDublador, estado, dublador }
}
