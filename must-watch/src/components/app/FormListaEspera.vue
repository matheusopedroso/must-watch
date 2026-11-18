<script setup>
/*
 * "Entre na lista de espera" (tela de entrar, views/EntrarView.vue), com a conta Google:
 *   sem Google   "Entrar com Google para pedir" — a conta identifica a pessoa (nome, e-mail e foto
 *                vêm dela) e é nela que o acesso é liberado quando o admin aprovar
 *   com Google   o nome (dá para ajustar), a conta e "Como conheceu?" → Entrar na lista
 *   já pediu     "Você está na lista ✓": quando for aprovada, é só abrir o app com esta conta
 * O pedido e a conferência dele vêm da tela (composables/useMeuPedidoConvite.js), que também faz a
 * pessoa aprovada entrar sozinha. Grava em pedidosConvite/{uid} com google: true. O canal já vem
 * marcado quando ela chegou por um link com ?ref= (utils/listaEspera.js).
 */
import Carregando from '@/components/Carregando.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useContaStore } from '@/stores/conta'
import { CANAIS, canalDaOrigem, lerOrigem, validarPedido } from '@/utils/listaEspera'
import { dataNumerica as quando } from '@/utils/datas'
import CampoSelect from '@/components/campos/CampoSelect.vue'

const props = defineProps({
  pedido: { type: Object, default: null },
  conferindo: { type: Boolean, default: false },
  entrando: { type: Boolean, default: false }, // aprovado: o acesso está chegando
})
const emit = defineEmits(['fechar', 'pedido'])

const conta = useContaStore()
const route = useRoute()
const router = useRouter()
const origem = lerOrigem()
const nome = ref('')
const canal = ref(canalDaOrigem(origem))
const enviando = ref(false)
const erro = ref('')

// o nome da conta Google, que a pessoa pode ajustar
watch(() => conta.usuario?.nome, (n) => { if (n && !nome.value) nome.value = n }, { immediate: true })

/* Google: no app instalado o login volta por redirect, e o ?lista=1 traz a pessoa de volta aqui */
async function entrarComGoogle() {
  if (conta.carregando) return
  if (route.query.lista !== '1') await router.replace({ query: { ...route.query, lista: '1' } })
  await conta.entrarGoogle()
}

async function enviar() {
  if (enviando.value) return
  const dados = { nome: nome.value, email: conta.usuario?.email, canal: canal.value || 'outro' }
  const { ok, erro: problema } = validarPedido(dados)
  if (!ok) { erro.value = problema; return }
  enviando.value = true
  erro.value = ''
  try {
    const { pedirConvite } = await import('@/repositorios/listaEspera')
    emit('pedido', await pedirConvite({ ...dados, origem, google: true, foto: conta.usuario?.foto || '' }))
  } catch (e) {
    erro.value = e?.message || 'Não foi possível enviar agora. Tente de novo em instantes.'
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="lista-espera">
    <Carregando v-if="conferindo" texto="Conferindo seu pedido…" />

    <!-- aprovado: o acesso está chegando (a tela segue sozinha) -->
    <div v-else-if="props.pedido?.status === 'aprovado'" class="pronto radius-default p-default" role="status">
      <strong class="d-block">Você foi aceito no beta! 🎉</strong>
      <span class="texto-menor d-block m-t-sx">{{ entrando ? 'Liberando o seu acesso…' : 'Seu acesso já está liberado.' }}</span>
    </div>

    <div v-else-if="props.pedido" class="pronto radius-default p-default" role="status">
      <strong class="d-block">Você está na lista ✓</strong>
      <span class="texto-menor d-block m-t-sx">
        Pedido de {{ quando(props.pedido.criadoEm) }} com {{ props.pedido.email }}.
        <template v-if="props.pedido.status === 'convidado'">Seu convite já foi enviado: use o código que você recebeu.</template>
        <template v-else-if="props.pedido.google">Quando for aprovado, é só abrir o Must Watch com esta conta Google: o acesso já vem liberado, sem código.</template>
        <template v-else>Quando chegar a sua vez, o convite vai por e-mail.</template>
      </span>
    </div>

    <!-- sem conta: o Google identifica a pessoa e é onde o acesso será liberado -->
    <div v-else-if="!conta.conectadoGoogle" class="d-grid gap-default">
      <p class="texto-menor txt-align-center">
        Quando você for aprovado, é só abrir o app com essa conta: o acesso já vem liberado, sem código.
      </p>
      <button class="btn-principal btn-google w-full" type="button" :disabled="conta.carregando" @click="entrarComGoogle">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
        </svg>
        {{ conta.carregando ? 'Abrindo o Google…' : 'Entrar com Google para pedir' }}
      </button>
      <CaixaAviso v-if="conta.erro" class="m-t-default" tipo="erro">{{ conta.erro }}</CaixaAviso>
    </div>

    <form v-else class="d-grid gap-sx" novalidate @submit.prevent="enviar">
      <div class="conta d-flex align-center gap-sx radius-default p-sx">
        <img v-if="conta.usuario?.foto" class="foto radius-full" :src="conta.usuario.foto" alt="" referrerpolicy="no-referrer" />
        <span class="texto-menor">Pedindo com <strong>{{ conta.usuario?.email }}</strong></span>
      </div>
      <label class="d-grid gap-sx">
        <span class="rotulo">Seu nome</span>
        <input v-model="nome" type="text" autocomplete="name" maxlength="80" required />
      </label>
      <label class="d-grid gap-sx">
        <span class="rotulo">Como conheceu o Must Watch?</span>
        <CampoSelect v-model="canal" rotulo="Como conheceu o Must Watch?" :opcoes="CANAIS" chave-valor="id" classe-campo="radius-default" />
      </label>
      <CaixaAviso v-if="erro" class="m-t-default" tipo="erro">{{ erro }}</CaixaAviso>
      <button class="btn-principal w-full m-t-sx" type="submit" :disabled="enviando">{{ enviando ? 'Enviando…' : 'Entrar na lista' }}</button>
    </form>

    <button class="voltar m-t-default" type="button" @click="emit('fechar')">Voltar</button>
  </div>
</template>

<style scoped>
.lista-espera { text-align: left; }
.rotulo { color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
input, select {
  min-height: 48px; padding: 0 16px; border-radius: var(--raio); border: 1px solid rgba(var(--cream-rgb), 0.16);
  background: rgba(var(--cream-rgb), 0.04); color: var(--cream); outline: none; font-family: var(--ui); font-size: 0.9375rem;
}
select option { background: var(--ink-2); }
input:focus, select:focus { border-color: rgba(var(--gold-rgb), 0.6); }
.conta { background: rgba(var(--cream-rgb), 0.04); }
.conta strong { color: var(--cream); overflow-wrap: anywhere; }
.foto { width: 32px; height: 32px; flex: 0 0 auto; object-fit: cover; }
.pronto { background: rgba(var(--gold-rgb), 0.08); border: 1px solid rgba(var(--gold-rgb), 0.3); }
.pronto strong { color: var(--gold); font-family: var(--ui); }
.texto-menor { margin: 0; color: var(--muted); font-size: 0.75rem; line-height: 1.5; }
.btn-google { gap: 8px; }
.btn-google svg { width: 18px; height: 18px; flex: 0 0 auto; }
button:disabled { opacity: 0.5; cursor: default; }
.voltar {
  display: block; width: 100%; padding: 8px; border: 0; background: none; cursor: pointer;
  color: var(--muted); font-family: var(--ui); font-size: 0.75rem; text-decoration: underline; text-underline-offset: 3px;
}
.voltar:hover { color: var(--cream); }
</style>
