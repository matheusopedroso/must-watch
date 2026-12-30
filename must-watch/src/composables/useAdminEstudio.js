/*
 * As ações de admin da EstudioView (o "⋮" ao lado do nome e o "Transferir" da aba Títulos):
 * editar, desativar e transferir dublagens para outro estúdio. As opções do menu e o aviso
 * são regra pura: utils/estudio.js. Quem grava é a store de estúdios.
 *
 *   const admin = useAdminEstudio(useEstudio(...))
 */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { useContaStore } from '@/stores/conta'
import { useEstudiosStore } from '@/stores/estudios'
import { avisoTransferencia, opcoesAdminEstudio } from '@/utils/estudio'

export function useAdminEstudio({ estudo, tirarTitulos }) {
  const router = useRouter()
  const ui = useUiStore()
  const conta = useContaStore()
  const estudiosStore = useEstudiosStore()

  const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
  const desativado = computed(() => estudo.value?.desativado === true)
  const irPara = (estudioId, trocar = false) => router[trocar ? 'replace' : 'push']({ name: 'estudio', params: { id: estudioId } })

  /* ── desativar (some do seletor e das listas de estúdios) ──────────────────── */

  const alternandoDesativado = ref(false)
  async function alternarDesativado() {
    if (!ehAdmin.value || alternandoDesativado.value || !estudo.value) return
    const agoraDesativado = !desativado.value
    if (agoraDesativado && !(await ui.confirmar({
      grupo: 'Estúdio',
      titulo: `Desativar ${estudo.value.nome}?`,
      mensagem: 'O estúdio deixa de aparecer no seletor e nas listas de estúdios. Os trabalhos já cadastrados continuam preservados e o estúdio pode ser reativado aqui.',
      confirmar: 'Desativar',
      perigo: true,
    }))) return
    alternandoDesativado.value = true
    try {
      const ok = await estudiosStore.definirDesativado(estudo.value.id, estudo.value.nome, agoraDesativado)
      if (ok) estudo.value = { ...estudo.value, desativado: agoraDesativado }
      ui.avisar(ok ? (agoraDesativado ? 'Estúdio desativado' : 'Estúdio reativado') : 'Não foi possível alterar agora')
    } finally {
      alternandoDesativado.value = false
    }
  }

  /* ── editar (renomear muda o id: a página troca de endereço) ───────────────── */

  const editando = ref(false)
  const salvandoEdicao = ref(false)
  async function salvarEdicao(dados) {
    if (!estudo.value || !dados?.nome || salvandoEdicao.value) return
    const anterior = estudo.value
    salvandoEdicao.value = true
    try {
      const novo = await estudiosStore.salvarEdicao(anterior.id, dados)
      if (!novo) {
        ui.avisar('Não foi possível editar o estúdio agora')
        return
      }
      editando.value = false
      estudo.value = { ...anterior, ...novo }
      ui.avisar('Estúdio atualizado')
      if (novo.id !== anterior.id) irPara(novo.id, true)
    } finally {
      salvandoEdicao.value = false
    }
  }

  /* ── transferir dublagens para outro estúdio (duplicado, nome errado) ──────── */

  const transferindo = ref(false)
  const salvandoTransferencia = ref(false)
  async function transferirDublagens({ destino, chaves, desativarOrigem, mudouDeNome = false }) {
    if (!estudo.value || salvandoTransferencia.value) return
    salvandoTransferencia.value = true
    try {
      const resultado = await estudiosStore.transferir(estudo.value, destino, { chaves, desativarOrigem, mudouDeNome })
      if (!resultado) {
        ui.avisar('Não foi possível transferir agora')
        return
      }
      transferindo.value = false
      // o resumo dos estúdios é refeito pelo servidor em alguns segundos
      ui.avisar(avisoTransferencia(resultado.obras.length, resultado.destino.nome))
      // transferiu tudo (ou desativou a origem): vai para o destino; parte: só tira da tela
      if (desativarOrigem || !chaves) irPara(resultado.destino.id)
      else tirarTitulos(resultado.obras)
    } finally {
      salvandoTransferencia.value = false
    }
  }

  /* ── o menu "⋮" ───────────────────────────────────────────────────────────── */

  const menuAdmin = ref(false)
  const opcoesAdmin = computed(() => opcoesAdminEstudio(desativado.value))
  const ACOES = {
    editar: () => { editando.value = true },
    desativar: alternarDesativado,
  }
  const escolherAdmin = (acao) => ACOES[acao]?.()

  return {
    ehAdmin, desativado, alternandoDesativado,
    menuAdmin, opcoesAdmin, escolherAdmin,
    editando, salvandoEdicao, salvarEdicao,
    transferindo, salvandoTransferencia, transferirDublagens,
  }
}
