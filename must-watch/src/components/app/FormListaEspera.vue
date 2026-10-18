<script setup>
/*
 * "Entre na lista de espera" (tela de entrar): nome, e-mail e como conheceu o Must Watch. O
 * canal já vem marcado quando a pessoa chegou por um link com ?ref= (utils/listaEspera.js).
 * Quem já pediu (nesta sessão) vê o pedido em vez do formulário. Grava em pedidosConvite/{uid}.
 */
import { onMounted, ref } from 'vue'
import { CANAIS, canalDaOrigem, lerOrigem, validarPedido } from '@/utils/listaEspera'

const emit = defineEmits(['fechar'])

const origem = lerOrigem()
const nome = ref('')
const email = ref('')
const canal = ref(canalDaOrigem(origem))
const enviando = ref(false)
const erro = ref('')
const pedido = ref(null)
const verificando = ref(true)

onMounted(async () => {
  try {
    const { lerMeuPedidoFirebase } = await import('@/services/firebase/listaEspera')
    pedido.value = await lerMeuPedidoFirebase()
  } finally {
    verificando.value = false
  }
})

async function enviar() {
  if (enviando.value) return
  const { ok, erro: problema } = validarPedido({ nome: nome.value, email: email.value, canal: canal.value || 'outro' })
  if (!ok) { erro.value = problema; return }
  enviando.value = true
  erro.value = ''
  try {
    const { pedirConviteFirebase } = await import('@/services/firebase/listaEspera')
    pedido.value = await pedirConviteFirebase({ nome: nome.value, email: email.value, canal: canal.value || 'outro', origem })
  } catch (e) {
    erro.value = e?.message || 'Não foi possível enviar agora. Tente de novo em instantes.'
  } finally {
    enviando.value = false
  }
}
const quando = (ms) => (ms ? new Date(ms).toLocaleDateString('pt-BR') : '')
</script>

<template>
  <div class="lista-espera">
    <p v-if="verificando" class="texto-menor">Conferindo…</p>

    <div v-else-if="pedido" class="pronto radius-default p-default" role="status">
      <strong class="d-block">Você está na lista ✓</strong>
      <span class="texto-menor d-block m-t-sx">
        Pedido de {{ quando(pedido.criadoEm) }} para {{ pedido.email }}.
        {{ pedido.status === 'convidado' ? 'Seu convite já foi enviado: confira o e-mail.' : 'Quando chegar a sua vez, o convite vai por e-mail.' }}
      </span>
    </div>

    <form v-else class="d-grid gap-sx" novalidate @submit.prevent="enviar">
      <label class="d-grid gap-sx">
        <span class="rotulo">Seu nome</span>
        <input v-model="nome" type="text" autocomplete="name" maxlength="80" required />
      </label>
      <label class="d-grid gap-sx">
        <span class="rotulo">E-mail (é por ele que o convite chega)</span>
        <input v-model="email" type="email" autocomplete="email" inputmode="email" maxlength="200" required />
      </label>
      <label class="d-grid gap-sx">
        <span class="rotulo">Como conheceu o Must Watch?</span>
        <select v-model="canal">
          <option value="" disabled>Escolha uma opção</option>
          <option v-for="c in CANAIS" :key="c.id" :value="c.id">{{ c.rotulo }}</option>
        </select>
      </label>
      <p v-if="erro" class="msg-erro" role="alert">{{ erro }}</p>
      <button class="btn-principal m-t-sx" type="submit" :disabled="enviando">{{ enviando ? 'Enviando…' : 'Entrar na lista' }}</button>
    </form>

    <button class="voltar m-t-default" type="button" @click="emit('fechar')">Voltar</button>
  </div>
</template>

<style scoped>
.lista-espera { text-align: left; }
.rotulo { color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
input, select {
  min-height: 48px; padding: 0 16px; border-radius: 14px; border: 1px solid rgba(244, 237, 224, 0.16);
  background: rgba(244, 237, 224, 0.04); color: var(--cream); outline: none; font-family: var(--ui); font-size: 15px;
}
select option { background: var(--ink-2); }
input:focus, select:focus { border-color: rgba(var(--gold-rgb), 0.6); }
.btn-principal {
  width: 100%; min-height: 48px; padding: 0 24px; border: 0; border-radius: 999px; cursor: pointer;
  background: linear-gradient(180deg, var(--gold), #d9a63a); color: var(--sobre-destaque);
  font-family: var(--ui); font-weight: 700; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase;
}
.btn-principal:disabled { opacity: 0.5; cursor: default; }
.pronto { background: rgba(var(--gold-rgb), 0.08); border: 1px solid rgba(var(--gold-rgb), 0.3); }
.pronto strong { color: var(--gold); font-family: var(--ui); }
.texto-menor { margin: 0; color: var(--muted); font-size: 12px; line-height: 1.5; }
.voltar {
  display: block; width: 100%; padding: 8px; border: 0; background: none; cursor: pointer;
  color: var(--muted); font-family: var(--ui); font-size: 12px; text-decoration: underline; text-underline-offset: 3px;
}
.voltar:hover { color: var(--cream); }
</style>
