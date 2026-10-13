<script setup>
/*
 * "Seguir" na página do dublador, no mesmo formato das ações da página do título (ícone
 * redondo + rótulo, AcaoIcone): título novo no app com a voz dele vira aviso (Perfil → Avisos
 * e, com os avisos no celular ligados, notificação — functions/notificacoes.js). Login, teto
 * do plano e aviso: composables/useSeguirDublador.js. A lista fica em Perfil → Vozes.
 */
import { computed } from 'vue'
import AcaoIcone from '@/components/AcaoIcone.vue'
import IconeApp from '@/components/IconeApp.vue'
import { useSeguirDublador } from '@/composables/useSeguirDublador'

const props = defineProps({
  pessoa: { type: Object, required: true }, // { id, nome, foto }
})
const seguir = useSeguirDublador()
const seguindo = computed(() => seguir.seguindo(props.pessoa.id))
</script>

<template>
  <AcaoIcone
    class="seguir"
    :rotulo="seguindo ? 'Seguindo' : 'Seguir'"
    :ativa="seguindo"
    :titulo="seguindo ? 'Seguindo — tocar para deixar de seguir' : 'Avisar quando entrar título novo com essa voz'"
    @click="seguir.alternar(pessoa)"
  ><IconeApp nome="sino" /></AcaoIcone>
</template>
