<script setup>
/*
 * Faixa de pôsteres da aba Detalhes da pessoa ("Conhecido por", "Lançamentos mais recentes"):
 * o mesmo trilho e cartão do "Mais deste elenco" da página do título, só que com obras que a
 * página já carregou — sem consulta. O cartão abre o título sozinho (CartaoMidia).
 */
import { useFaixaCartoes } from '@/composables/useFaixaCartoes'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import CartaoMidia from '@/components/CartaoMidia.vue'

const props = defineProps({
  titulo: { type: String, required: true },
  sub: { type: String, default: '' },
  obras: { type: Array, default: () => [] },
})

const { visiveis, formato, medidas } = useFaixaCartoes(() => props.obras)
</script>

<template>
  <section v-if="visiveis.length" class="bloco-pessoa">
    <h2 class="titulo-secao">{{ titulo }}</h2>
    <p v-if="sub" class="sub-secao">{{ sub }}</p>
    <TrilhoComSetas
      :largura="medidas.largura"
      :largura-media="medidas.larguraMedia"
      :largura-movel="medidas.larguraMovel"
      espaco="16px"
      :rotulo="titulo"
    >
      <CartaoMidia v-for="m in visiveis" :key="m.chave" :midia="m" :formato="formato" :sizes="medidas.sizes" so-poster />
    </TrilhoComSetas>
  </section>
</template>
