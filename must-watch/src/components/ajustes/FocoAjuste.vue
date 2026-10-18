<script setup>
/*
 * Perfil → Conteúdo → "O que vem primeiro": o foco (utils/foco.js). Trocar rearruma a Início e a
 * aba em que os títulos abrem (composables/useFoco.js); dá para ajustar a ordem à mão depois em
 * "Seções da Início".
 */
import IconeApp from '@/components/IconeApp.vue'
import EscolhaFoco from '@/components/EscolhaFoco.vue'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import { computed } from 'vue'
import { useFoco } from '@/composables/useFoco'
import { useUiStore } from '@/stores/ui'
import { focoPorId } from '@/utils/foco'

const ui = useUiStore()
const { foco, aviso } = useFoco()
const escolha = computed({
  get: () => foco.value,
  set: (novo) => {
    if (novo === foco.value) return
    foco.value = novo
    ui.avisar(aviso())
  },
})
</script>

<template>
  <CartaoAjuste
    id="foco"
    titulo="O que vem primeiro"
    :selo="foco ? focoPorId(foco).curto : 'Padrão'"
    :ligado="Boolean(foco) && foco !== 'ambos'"
    descricao="O app arruma a Início e a aba em que os títulos abrem para o que mais te interessa. Nada some."
  >
    <template #icone>
      <IconeApp nome="estrela" />
    </template>
    <EscolhaFoco v-model="escolha" rotulo="O que vem primeiro" />
  </CartaoAjuste>
</template>
