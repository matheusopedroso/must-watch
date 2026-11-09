<script setup>
/*
 * Texto longo num modal (a descrição do estúdio: "Mais detalhes" da ficha). No mesmo desenho do
 * Perfil profissional do dublador (pessoa/ModalPerfilDublagem.vue): ModalBase de 560px (Esc, voltar
 * do celular, clique fora e foco cuidados lá), título centralizado, o nome embaixo e a ficha técnica
 * (assets/components/_ficha-tecnica.scss). O slot vem antes do texto: a ficha que não coube no cartão.
 */
import '@/assets/components/_ficha-tecnica.scss' // só nas telas que usam (fora do CSS da primeira abertura)
import ModalBase from '@/components/ModalBase.vue'

defineProps({
  aberto: { type: Boolean, default: false },
  rotulo: { type: String, default: 'Biografia' }, // o título do modal ("Sobre o estúdio")
  titulo: { type: String, required: true }, // de quem é (o nome do estúdio)
  texto: { type: String, default: '' },
})
const emit = defineEmits(['fechar'])
</script>

<template>
  <ModalBase :aberto="aberto" :rotulo="rotulo" largura="560px" @fechar="emit('fechar')">
    <h2 class="titulo-modal">{{ rotulo }}</h2>
    <p class="descricao-modal"><b>{{ titulo }}</b></p>
    <slot />
    <p v-if="texto" class="texto-modal-longo">{{ texto }}</p>
  </ModalBase>
</template>

<style scoped>
/* a descrição: o mesmo corpo de texto dos modais de leitura */
.texto-modal-longo {
  margin: 24px 0 0;
  color: rgba(var(--cream-rgb), 0.84);
  font-size: 0.8125rem;
  line-height: 1.8;
  white-space: pre-line;
}
</style>
