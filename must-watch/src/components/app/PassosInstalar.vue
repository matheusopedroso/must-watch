<script setup>
/* Como instalar quando o navegador não tem o botão (Safari no iPhone; outros, pelo menu) */
defineProps({
  modo: { type: String, required: true }, // ios | menu
})
</script>

<template>
  <ol class="passos radius-sx">
    <template v-if="modo === 'ios'">
      <li>Abra este site no <b>Safari</b>.</li>
      <li>Toque em <b>Compartilhar</b> (o quadrado com a seta para cima).</li>
      <li>Escolha <b>Adicionar à Tela de Início</b>.</li>
    </template>
    <template v-else>
      <li>Abra o <b>menu do navegador</b> (os três pontinhos).</li>
      <li>Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li>
      <li>Se a opção não aparecer, abra o site no <b>Chrome</b>.</li>
    </template>
  </ol>
</template>

<style scoped>
.passos {
  margin: 0;
  padding: 8px 16px 8px 32px;
  background: rgba(244, 237, 224, 0.04);
  color: var(--muted);
  font-size: 12px;
  line-height: 1.8;
}
.passos b { color: var(--cream); }
</style>
