<script setup>
/*
 * "Dubladores" (quem deu voz a esta pessoa) e "Atores dublados" (quem ela dublou), na tela "Ver
 * tudo" da pessoa (TrabalhosPessoaView): uma grade de retratos em pé (RetratoVoz.vue, o mesmo das
 * faixas da página da pessoa), com quantos títulos no canto, busca e "Carregar mais" (de 48 em 48;
 * com `infinita`, sozinho). Tocar abre as obras (emite `abrir`). O cabeçalho aceita ações extras
 * pelo slot.
 */
import { computed } from 'vue'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import BuscaLista from '@/components/BuscaLista.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import CabecalhoPainel from '@/components/CabecalhoPainel.vue'
import RetratoVoz from './RetratoVoz.vue'

const props = defineProps({
  grupos: { type: Array, required: true },
  rotulo: { type: String, required: true },
  singular: { type: String, required: true },
  plural: { type: String, required: true },
  placeholder: { type: String, default: 'Buscar' },
  vazio: { type: String, default: 'Nada encontrado para essa busca.' },
  infinita: { type: Boolean, default: false }, // rolagem infinita (a tela "Ver tudo" da pessoa)
})
const emit = defineEmits(['abrir'])

const lista = useListaPesquisavel(computed(() => props.grupos), {
  textoDe: (v) => [v.nome, ...v.obras.flatMap((o) => [o.titulo, o.personagem])],
  porPagina: 48,
})
</script>

<template>
  <section class="painel filmografia-painel">
    <CabecalhoPainel :rotulo="rotulo" :total="lista.filtrados.value.length" :singular="singular" :plural="plural">
      <slot name="acoes" />
    </CabecalhoPainel>

    <BuscaLista v-model="lista.busca.value" :aproximado="lista.aproximado.value" :placeholder="placeholder" :rotulo="`Buscar em ${rotulo.toLowerCase()}`" />

    <div v-if="lista.visiveis.value.length" class="grade-retratos d-grid">
      <RetratoVoz
        v-for="v in lista.visiveis.value"
        :key="v.chave"
        :title="`Ver as dublagens de ${v.nome}`"
        :nome="v.nome"
        :foto="v.foto || ''"
        :total="v.obras.length"
        :resumo="v.obras[0]?.titulo || ''"
        @click="emit('abrir', v)"
      />
    </div>
    <p v-else class="vazio">{{ vazio }}</p>

    <BotaoCarregarMais v-if="lista.restantes.value > 0" :restantes="lista.restantes.value" :automatico="infinita" @carregar="lista.carregarMais()" />
  </section>
</template>

<style scoped>
/* quantos por linha conforme a tela: 6, 5, 4 ou 3 (com 8 os pôsteres ficavam pequenos demais) */
.grade-retratos { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 24px 16px; }
@media (max-width: 1599px) { .grade-retratos { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
@media (max-width: 1199px) { .grade-retratos { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
@media (max-width: 899px) { .grade-retratos { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 560px) { .grade-retratos { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px 8px; } }
</style>
