/*
 * Admin: apagar a dublagem de um título (importação errada, dubladores inventados). Pede
 * confirmação, apaga pela store (que limpa fonte, índices e dubladores órfãos) e avisa.
 * A importação automática não roda de novo; dá para importar à mão depois.
 */
import { ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { useDublagensStore } from '@/stores/dublagens'

export function useApagarDublagem(midia) {
  const ui = useUiStore()
  const dublagens = useDublagensStore()
  const apagandoDublagem = ref(false)

  async function apagarDublagem() {
    const c = midia.value?.chave
    if (!c || apagandoDublagem.value) return
    if (!(await ui.confirmar({
      grupo: 'Dublagem',
      titulo: `Apagar a dublagem de ${midia.value.titulo}?`,
      mensagem: 'Remove todos os dubladores deste título, a fonte da importação e os índices. Dubladores que não aparecem em mais nada somem da busca. A importação automática não roda de novo; dá para importar à mão depois.',
      confirmar: 'Apagar',
      perigo: true,
    }))) return
    apagandoDublagem.value = true
    try {
      const resultado = await dublagens.apagarObra(c)
      if (!resultado) {
        ui.avisar('Não foi possível apagar agora')
        return
      }
      const orfaos = resultado.orfaos.length
      const extra = orfaos
        ? ` · ${orfaos} ${orfaos === 1 ? 'dublador sem outras obras removido' : 'dubladores sem outras obras removidos'}`
        : ''
      ui.avisar(`Dublagem apagada${extra}`)
    } finally {
      apagandoDublagem.value = false
    }
  }

  return { apagandoDublagem, apagarDublagem }
}
