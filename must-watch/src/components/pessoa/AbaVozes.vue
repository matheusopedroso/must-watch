<script setup>
/*
 * Abas "Dubladores" (quem deu voz a esta pessoa) e "Atores dublados" (quem ela dublou):
 * lista de grupos { nome, foto, obras } com busca e "Carregar mais". O cabeçalho aceita
 * ações extras pelo slot (ex.: Transferir, só admin).
 */
import { computed } from 'vue'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import BuscaLista from '@/components/BuscaLista.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import CabecalhoPainel from '@/components/CabecalhoPainel.vue'
import CartaoVoz from '@/components/CartaoVoz.vue'

const props = defineProps({
  grupos: { type: Array, required: true },
  rotulo: { type: String, required: true },
  singular: { type: String, required: true },
  plural: { type: String, required: true },
  placeholder: { type: String, default: 'Buscar' },
  vazio: { type: String, default: 'Nada encontrado para essa busca.' },
})
const emit = defineEmits(['abrir'])

const lista = useListaPesquisavel(computed(() => props.grupos), {
  textoDe: (v) => [v.nome, ...v.obras.flatMap((o) => [o.titulo, o.personagem])],
})

// "O Retorno do Rei (Versão Estendida)": a observação explica por que a voz está ali
const resumoObras = (v, limite = 3) => {
  const titulos = v.obras.slice(0, limite).map((o) => (o.observacao ? `${o.titulo} (${o.observacao})` : o.titulo)).join(', ')
  const restantes = Math.max(0, v.obras.length - limite)
  return restantes ? `${titulos} +${restantes}` : titulos
}
</script>

<template>
  <section class="painel filmografia-painel">
    <CabecalhoPainel :rotulo="rotulo" :total="lista.filtrados.value.length" :singular="singular" :plural="plural">
      <slot name="acoes" />
    </CabecalhoPainel>

    <BuscaLista v-model="lista.busca.value" :placeholder="placeholder" :rotulo="`Buscar em ${rotulo.toLowerCase()}`" />

    <div v-if="lista.visiveis.value.length" class="lista-vozes">
      <CartaoVoz
        v-for="v in lista.visiveis.value"
        :key="v.chave"
        :title="`Ver as dublagens de ${v.nome}`"
        :nome="v.nome"
        :detalhe="`${v.obras.length} ${v.obras.length === 1 ? 'título' : 'títulos'}`"
        :resumo="resumoObras(v)"
        :foto="v.foto"
        @click="emit('abrir', v)"
      />
    </div>
    <p v-else class="vazio">{{ vazio }}</p>

    <BotaoCarregarMais v-if="lista.restantes.value > 0" :restantes="lista.restantes.value" @carregar="lista.carregarMais()" />
  </section>
</template>
