<script setup>
/*
 * "Seguir" na página do dublador, no mesmo formato das ações da página do título (ícone
 * redondo + rótulo, AcaoIcone): título novo no app com a voz dele vira aviso (Perfil → Avisos
 * e, com os avisos no celular ligados, notificação — functions/notificacoes.js). Fica na conta,
 * junto do que a pessoa acompanha (stores/acompanhamento.js). Precisa de conta Google, e o
 * plano tem um teto de dubladores seguidos (utils/planos.js). A lista fica em Perfil → Avisos.
 */
import { computed } from 'vue'
import AcaoIcone from '@/components/AcaoIcone.vue'
import IconeApp from '@/components/IconeApp.vue'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useUiStore } from '@/stores/ui'
import { usePlano } from '@/composables/usePlano'
import { avisoLimiteDubladores } from '@/utils/planos'

const props = defineProps({
  pessoa: { type: Object, required: true }, // { id, nome, foto }
})
const acompanhamento = useAcompanhamentoStore()
const ui = useUiStore()
const plano = usePlano()

const seguindo = computed(() => acompanhamento.estaSeguindoDublador(props.pessoa.id))

async function clicar() {
  if (!(await ui.exigirLogin('lista', () => clicar()))) return
  if (!seguindo.value && plano.atingiu('dubladores', acompanhamento.listaDubladoresSeguidos().length)) {
    ui.avisar(avisoLimiteDubladores(plano.plano.value))
    return
  }
  const agora = acompanhamento.alternarSeguirDublador(props.pessoa)
  ui.avisar(agora
    ? `Seguindo ${props.pessoa.nome} ✓ — título novo com essa voz aparece em Avisos`
    : `Deixou de seguir ${props.pessoa.nome}`)
}
</script>

<template>
  <AcaoIcone
    class="seguir"
    :rotulo="seguindo ? 'Seguindo' : 'Seguir'"
    :ativa="seguindo"
    :titulo="seguindo ? 'Seguindo — tocar para deixar de seguir' : 'Avisar quando entrar título novo com essa voz'"
    @click="clicar"
  ><IconeApp nome="sino" /></AcaoIcone>
</template>
