import { ref } from 'vue'
import { useDublagensStore } from '@/stores/dublagens'
import { useDubladoresStore } from '@/stores/dubladores'
import { usePessoasStore } from '@/stores/pessoas'
import { useUiStore } from '@/stores/ui'

/*
 * "Não é dublador" (admin): a importação ligou o nome de um dublador a um ator do TMDB
 * homônimo, que não dublou nem participou da obra. A ação:
 *   1. passa todas as dublagens desse ator para uma pessoa do app com o mesmo nome
 *      (o dublador de verdade, sem TMDB) — os créditos continuam certos;
 *   2. desativa o ator como dublador, para a importação nunca mais ligá-lo a uma dublagem.
 * O ator sai da lista de dubladores e fica só como ator.
 *
 *   const { marcando, marcarNaoDublador } = useNaoDublador()
 *   const r = await marcarNaoDublador({ id, nome }, totalTitulos)   // r | null
 */
export function useNaoDublador() {
  const dublagens = useDublagensStore()
  const dubladores = useDubladoresStore()
  const pessoas = usePessoasStore()
  const ui = useUiStore()
  const marcando = ref(null) // id em andamento

  async function marcarNaoDublador(pessoa, totalTitulos = 0) {
    const id = String(pessoa?.id || '')
    const nome = String(pessoa?.nome || '').trim()
    if (!id || !nome || marcando.value) return null
    const titulos = totalTitulos ? `${totalTitulos} ${totalTitulos === 1 ? 'título' : 'títulos'}` : 'as dublagens'
    if (!(await ui.confirmar({
      grupo: 'Dublador',
      titulo: `${nome} não é dublador?`,
      mensagem: `As dublagens (${titulos}) passam para "${nome}" como pessoa do app, sem TMDB — o dublador de verdade com esse nome. `
        + 'O ator sai da lista de dubladores e a importação não vai mais ligá-lo a dublagens.',
      confirmar: 'Não é dublador',
      perigo: true,
    }))) return null

    marcando.value = id
    try {
      const r = await dublagens.desligarDoTmdb(id, nome)
      if (!r) {
        ui.avisar('Não foi possível mover as dublagens agora')
        return null
      }
      const desativou = await pessoas.definirDesativada(id, nome, true)
      dubladores.trocarPorPessoaDoApp(id, r.destinoId, nome)
      ui.avisar(desativou
        ? `${nome} agora é só ator ✓ (${r.transferidas} ${r.transferidas === 1 ? 'dublagem movida' : 'dublagens movidas'})`
        : 'Dublagens movidas, mas não foi possível desativar o ator. Desative pela página dele.')
      return r
    } finally {
      marcando.value = null
    }
  }

  return { marcando, marcarNaoDublador }
}
