<script setup>
/*
 * Entrar (beta fechado).
 * - Google: para o admin (e para quem já resgatou um convite e vinculou o Google).
 * - Código de convite: para os testadores. O código é validado pela Cloud Function
 *   resgatarConvite, que libera a conta atual (anônima ou Google).
 * Link de convite: /entrar?convite=MW-XXXX-XXXX já preenche o código.
 * Sem código (quem chega pela bio ou por um link): a lista de espera é o botão principal
 * (components/app/FormListaEspera.vue), pedida com a conta Google; "Tenho um código" e o Google
 * ficam embaixo. Quem volta logado sem acesso: o pedido dela é conferido
 * (composables/useMeuPedidoConvite.js) — aprovado, ela entra sozinha; pendente, vê que está na lista.
 * /entrar?lista=1 e /convite/<canal> já abrem no formulário (o "Pedir convite" do /sobre, os posts).
 */
import CaixaAviso from '@/components/CaixaAviso.vue'
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { emAlta } from '@/services/tmdb/descoberta'
import FundoPosteres from '@/components/app/FundoPosteres.vue'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'
import { boasVindasPendentes, cancelarBoasVindas, iniciarBoasVindas } from '@/utils/boasVindas'
import { useMeuPedidoConvite } from '@/composables/useMeuPedidoConvite'

const conta = useContaStore()

/*
 * Fundo: pôsteres em alta (1 consulta ao TMDB, em cache) rolando em colunas
 * (components/app/FundoPosteres.vue), com luzes coloridas por cima e um véu mais escuro
 * só no centro, atrás do cartão. Sem pôsteres, ficam as luzes no fundo liso.
 */
const posteres = ref([])
onMounted(async () => {
  try {
    posteres.value = (await emAlta('todos')).map((m) => m.poster).filter(Boolean)
  } catch {
    /* sem fundo: segue com o liso */
  }
})
const ui = useUiStore()
const route = useRoute()
const router = useRouter()

// só aceita volta para dentro do app
const destino = computed(() => {
  const volta = typeof route.query.volta === 'string' ? route.query.volta : ''
  return volta.startsWith('/') && !volta.startsWith('//') ? volta : '/'
})

// Já tem acesso (ou acabou de ganhar): segue para onde ia — quem acabou de resgatar o convite
// passa antes pelas boas-vindas (views/BoasVindasView.vue), que depois levam ao destino
watch(() => [conta.verificada, conta.acesso], ([verificada, acesso]) => {
  if (!verificada || !acesso) return
  router.replace(boasVindasPendentes() ? { name: 'boas-vindas' } : destino.value)
}, { immediate: true })
if (!conta.verificada) void conta.atualizar()

/* Código: aceita colado com espaços/minúsculas e formata como MW-XXXX-XXXX */
function formatarCodigo(valor) {
  const letras = String(valor || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^MW/, '').slice(0, 8)
  if (!letras) return ''
  return `MW-${letras.slice(0, 4)}${letras.length > 4 ? `-${letras.slice(4)}` : ''}`
}
const codigo = ref(formatarCodigo(route.query.convite))
const codigoCompleto = computed(() => /^MW-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(codigo.value))
const mostrarCodigo = ref(Boolean(route.query.convite))
// a lista de espera só é baixada por quem abre
const FormListaEspera = defineAsyncComponent(() => import('@/components/app/FormListaEspera.vue'))
const mostrarLista = ref(route.query.lista === '1' && !route.query.convite)

async function usarCodigo() {
  if (!codigoCompleto.value || conta.carregando) return
  // marcado antes de resgatar: o acesso chega no meio do resgate e o watch acima já redireciona
  const novo = iniciarBoasVindas(destino.value)
  const ok = await conta.resgatarConvite(codigo.value)
  if (!ok && novo) cancelarBoasVindas()
  // visitante: o 1º passo das boas-vindas já oferece o Google
  if (ok) ui.avisar('Acesso liberado! ✓')
}

// Google sem acesso: o pedido da lista de espera dela (aprovado → entra sozinha; pendente → "na lista")
const { pedido, conferindo, entrando, semAcessoGoogle } = useMeuPedidoConvite(() => destino.value)
watch(pedido, (p) => { if (p && !mostrarCodigo.value) mostrarLista.value = true })
async function entrarComGoogle() {
  if (conta.carregando) return
  await conta.entrarGoogle()
  // sem acesso e sem código na mão: o caminho é pedir na lista, já com a conta
  if (semAcessoGoogle.value && !mostrarCodigo.value) mostrarLista.value = true
}
</script>

<template>
  <div class="entrar">
    <FundoPosteres :posteres="posteres" />
    <section class="cartao radius-md p-bl-md p-i-sm txt-align-center">
      <img class="logo" src="/icon-192.png" alt="" width="72" height="72" />
      <h1>Must Watch</h1>
      <p class="selo">Beta fechado</p>
      <p class="texto">
        {{ mostrarLista
          ? 'O app está em testes com um grupo pequeno. Peça com a sua conta Google: os pedidos são aprovados por ordem de chegada.'
          : mostrarCodigo
            ? 'O app está em testes com um grupo pequeno. Digite o código que você recebeu.'
            : 'O app está em testes com um grupo pequeno. Entre na lista de espera: os convites saem por ordem de chegada.' }}
      </p>

      <div v-if="!conta.verificada" class="verificando">
        <span class="giro" aria-hidden="true"></span>
        Verificando sua conta…
      </div>

      <FormListaEspera
        v-else-if="mostrarLista"
        :pedido="pedido"
        :conferindo="conferindo"
        :entrando="entrando"
        @pedido="pedido = $event"
        @fechar="mostrarLista = false"
      />

      <template v-else>
        <form v-if="mostrarCodigo" class="codigo" @submit.prevent="usarCodigo">
          <label for="codigo-convite">Código de convite</label>
          <input
            id="codigo-convite"
            :value="codigo"
            type="text"
            inputmode="text"
            autocomplete="one-time-code"
            autocapitalize="characters"
            spellcheck="false"
            placeholder="MW-XXXX-XXXX"
            maxlength="12"
            @input="codigo = formatarCodigo($event.target.value)"
          />
          <button class="btn-principal w-full" type="submit" :disabled="!codigoCompleto || conta.carregando">
            {{ conta.carregando ? 'Validando…' : 'Entrar com o código' }}
          </button>
        </form>
        <template v-else>
          <button class="btn-principal w-full" type="button" @click="mostrarLista = true">Entrar na lista de espera</button>
          <div class="ou"><span>já tem convite?</span></div>
          <button class="btn-secundario btn-google w-full" type="button" @click="mostrarCodigo = true">Tenho um código de convite</button>
        </template>

        <div v-if="mostrarCodigo" class="ou"><span>ou</span></div>

        <button class="btn-secundario btn-google w-full" :class="{ 'm-t-sx': !mostrarCodigo }" type="button" :disabled="conta.carregando" @click="entrarComGoogle">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
          </svg>
          {{ conta.conectadoGoogle ? `Conectado como ${conta.usuario?.email}` : 'Entrar com Google' }}
        </button>

        <CaixaAviso v-if="semAcessoGoogle" class="m-t-default" tipo="atencao" titulo="Esta conta Google ainda não tem acesso ao beta">
          Se você recebeu um código, digite acima: o acesso fica ligado a esta conta. Sem código, peça na lista de espera com ela.
        </CaixaAviso>
        <CaixaAviso v-if="conta.erro" class="m-t-default" tipo="erro">{{ conta.erro }}</CaixaAviso>
        <button v-if="mostrarCodigo" class="link-lista" type="button" @click="mostrarLista = true">Não tem convite? Entre na lista de espera</button>
      </template>
      <RouterLink class="link-sobre" :to="{ name: 'sobre' }">Conheça o projeto e como ajudar com a dublagem</RouterLink>
    </section>
  </div>
</template>

<style scoped>
/* Ocupa a tela inteira por cima do layout (que reserva espaço para a barra de
   navegação); só rola se o cartão não couber, ex.: celular deitado */
.entrar {
  position: fixed; inset: 0; overflow-y: auto; display: grid; place-items: center;
  padding: max(24px, env(safe-area-inset-top)) 16px max(24px, env(safe-area-inset-bottom));
}
.cartao {
  position: relative; z-index: 2; width: min(400px, 100%);
  background: rgba(var(--ink-rgb), 0.72); border: 1px solid rgba(var(--gold-rgb), 0.22);
  backdrop-filter: blur(16px) saturate(1.2); -webkit-backdrop-filter: blur(16px) saturate(1.2);
  box-shadow: 0 32px 80px rgba(0, 0, 0, 0.5), 0 0 120px rgba(var(--gold-rgb), 0.14);
}
.logo { display: block; margin: 0 auto 16px; border-radius: 18px; filter: drop-shadow(0 8px 24px rgba(var(--gold-rgb), 0.4)); }
h1 {
  margin: 0; font-family: var(--display); font-size: 2rem;
  background: linear-gradient(100deg, var(--cream) 30%, var(--gold) 100%);
  -webkit-background-clip: text; background-clip: text; color: transparent;
}
.selo {
  display: inline-block; margin: 8px 0 0; padding: 4px 8px; border-radius: 999px;
  border: 1px solid rgba(var(--gold-rgb), 0.5); color: var(--gold);
  font-family: var(--ui); font-size: 0.6875rem; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase;
}
.texto { margin: 16px 0 24px; color: var(--muted); font-size: 0.8125rem; line-height: 1.6; }
.verificando { display: flex; align-items: center; justify-content: center; gap: 8px; color: var(--muted); font-size: 0.8125rem; }
.giro { --giro-tamanho: 14px; }
.codigo { display: grid; gap: 8px; text-align: left; }
.codigo label { color: var(--muted); font-family: var(--ui); font-size: 0.6875rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.codigo input {
  min-height: 48px; padding: 0 16px; border-radius: 14px; border: 1px solid rgba(var(--cream-rgb), 0.16);
  background: rgba(var(--cream-rgb), 0.04); color: var(--cream); outline: none;
  font-family: var(--ui); font-size: 1.125rem; font-weight: 700; letter-spacing: 0.12em; text-align: center;
}
.codigo input:focus { border-color: rgba(var(--gold-rgb), 0.6); }
/* botões em pílula: assets/components/_botao-pilula.scss; os de conta, sem caixa alta */
.btn-google { letter-spacing: 0.04em; text-transform: none; font-size: 0.8125rem; }
.btn-google svg { width: 18px; height: 18px; flex: 0 0 auto; }
button:disabled { opacity: 0.5; cursor: default; }
.ou { display: flex; align-items: center; gap: 8px; margin: 16px 0; color: var(--muted); font-size: 0.6875rem; }
.ou::before, .ou::after { content: ''; flex: 1; height: 1px; background: rgba(var(--cream-rgb), 0.1); }
.link-lista {
  display: block; width: 100%; margin-top: 16px; padding: 8px; border: 0; background: none; cursor: pointer;
  color: var(--gold); font-family: var(--ui); font-size: 0.8125rem; font-weight: 700;
}
.link-lista:hover { text-decoration: underline; text-underline-offset: 3px; }
.link-sobre {
  display: block; margin-top: 16px; color: var(--muted); font-size: 0.75rem; text-align: center;
  text-decoration: underline; text-underline-offset: 3px;
}
.link-sobre:hover { color: var(--gold); }
</style>
