<script setup>
/*
 * O bloco de "nada aqui" / "deu errado" do app: emoji (opcional), título, texto e, se houver,
 * a ação (um botão ou link no slot padrão). Era a mesma marcação copiada em ~20 telas, com o
 * estilo do emoji repetido em três delas.
 *
 *   <EstadoVazio emoji="⏸️" titulo="Nenhuma série pausada" texto="…">
 *     <RouterLink to="/" class="btn-secundario">Ir para a Início</RouterLink>
 *   </EstadoVazio>
 *
 * Texto com marcação (<code>, <b>): slot #texto. Classes extras (ex.: `detalhe-erro`) caem no
 * bloco, então o estilo de cada tela continua valendo. O visual mora em _estado.scss.
 *
 * compacto: dentro de modal, aba ou lista ("Nenhum dublador cadastrado.", "Nada pendente ✓"):
 * uma caixa tracejada discreta, texto menor, ocupando a linha inteira numa grade.
 *   <EstadoVazio compacto texto="Nenhum dublador cadastrado." />
 */
defineProps({
  emoji: { type: String, default: '' },
  titulo: { type: String, default: '' },
  texto: { type: String, default: '' },
  compacto: { type: Boolean, default: false },
})
</script>

<template>
  <div class="estado" :class="{ 'estado-compacto': compacto }" :role="compacto ? 'status' : null">
    <div v-if="emoji" class="estado-emoji" aria-hidden="true">{{ emoji }}</div>
    <h2 v-if="titulo">{{ titulo }}</h2>
    <p v-if="texto || $slots.texto"><slot name="texto">{{ texto }}</slot></p>
    <slot />
  </div>
</template>
