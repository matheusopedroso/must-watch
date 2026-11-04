/*
 * "Me avise quando abrir" no Em breve de um especial agendado (EmBreveEspecial.vue): liga os avisos
 * no celular neste aparelho, se ainda não estiverem ligados (a mesma permissão do cartão "Avisos no
 * celular" dos Ajustes), e anota o endereço em avisosPush/{uid}.especiais — a rotina
 * functions/avisosEspeciais.js avisa quando a página abrir. Quem tem o beta e ligou por aqui também
 * manda a inscrição completa (séries, dubladores), como no cartão.
 * Os pedidos feitos neste aparelho ficam anotados (os 20 últimos) para o botão virar "Vamos avisar".
 *
 *   const aviso = useAvisarEspecial(() => props.pagina.slug)
 *   aviso.pode · aviso.pedido · aviso.enviando · aviso.pedir()
 */
import { computed, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { useContaStore } from '@/stores/conta'
import { useAvisosPush } from '@/composables/useAvisosPush'
import { avisarQuandoAbrirEspecial, ligarAvisosPush, suportaAvisosPush, tokenDesteAparelho } from '@/repositorios/notificacoes'
import { garantirUsuarioFirebase } from '@/services/firebase/base'

const CHAVE = 'mustwatch:avisar-especiais'
const ler = () => { try { const v = JSON.parse(localStorage.getItem(CHAVE) || '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
const anotar = (lista) => { try { localStorage.setItem(CHAVE, JSON.stringify(lista.slice(-20))) } catch { /* sem armazenamento */ } }

const MOTIVOS = {
  negada: 'Os avisos estão bloqueados neste navegador. Libere nas permissões do site e tente de novo.',
  'sem-token': 'O navegador não liberou o aviso agora. Tente de novo em instantes.',
  erro: 'Não deu para pedir o aviso agora. Tente de novo mais tarde.',
}

export function useAvisarEspecial(obterSlug) {
  const ui = useUiStore()
  const conta = useContaStore()
  const { sincronizar } = useAvisosPush()
  const pedidos = ref(ler())
  const pode = suportaAvisosPush()
  const pedido = computed(() => pedidos.value.includes(obterSlug()))
  const enviando = ref(false)

  async function pedir() {
    const slug = obterSlug()
    if (!slug || enviando.value || pedido.value) return
    enviando.value = true
    try {
      if (!tokenDesteAparelho()) {
        const { ok, motivo } = await ligarAvisosPush()
        if (!ok) { ui.avisar(MOTIVOS[motivo] || MOTIVOS.erro, { icone: 'aviso' }); return }
        if (conta.acesso) await sincronizar()
      }
      const usuario = await garantirUsuarioFirebase()
      if (!usuario?.uid) { ui.avisar(MOTIVOS.erro, { icone: 'aviso' }); return }
      await avisarQuandoAbrirEspecial(usuario.uid, slug)
      pedidos.value = [...pedidos.value.filter((s) => s !== slug), slug]
      anotar(pedidos.value)
      ui.avisar('Combinado: avisamos no celular quando abrir ✓')
    } catch (erro) {
      console.error('[Must Watch] Falha ao pedir o aviso do especial:', erro)
      ui.avisar(MOTIVOS.erro, { icone: 'aviso' })
    } finally {
      enviando.value = false
    }
  }

  return { pode, pedido, enviando, pedir }
}
