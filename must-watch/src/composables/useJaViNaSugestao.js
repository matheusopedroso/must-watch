/*
 * "Já vi" num cartão das Sugestões: vai para Assistidos ("vi antes", sem nota) e o cartão dá
 * lugar a outro título do mesmo tipo, sem gastar sorteio. A arte do novo é baixada antes da
 * troca (`carrossel` é o CarrosselEscolhas/BannerEscolhas, que expõem prepararArte).
 * "Desfazer" no aviso tira de Assistidos e devolve o título ao lugar.
 */
import { ref } from 'vue'
import { useSessaoStore } from '@/stores/sessao'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { avisoJaVi } from '@/utils/sugestoes'

export function useJaViNaSugestao(carrossel) {
  const sessao = useSessaoStore()
  const historico = useHistoricoStore()
  const ui = useUiStore()
  const trocando = ref(null) // chave do cartão sendo trocado (um por vez)

  async function jaVi(m) {
    if (trocando.value) return
    if (!(await ui.exigirLogin('visto', () => jaVi(m)))) return
    trocando.value = m.chave
    const jaEstava = historico.jaAssistiu(m.chave)
    if (!jaEstava) historico.marcar(m, 'antes')
    try {
      const novo = await sessao.candidatoNoLugar(m.chave)
      if (novo) {
        await carrossel.value?.prepararArte(novo)
        sessao.substituir(m.chave, novo)
      }
      const desfazer = jaEstava ? null : () => {
        historico.desmarcar(m.chave)
        if (novo) sessao.substituir(novo.chave, m)
      }
      ui.avisar(avisoJaVi(m.titulo, Boolean(novo)), { desfazer })
    } catch {
      ui.avisar(avisoJaVi(m.titulo))
    } finally {
      trocando.value = null
    }
  }

  return { trocando, jaVi }
}
