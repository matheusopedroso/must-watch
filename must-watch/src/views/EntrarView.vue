<script setup>
/*
 * Entrar (beta fechado).
 * - Google: para o admin (e para quem já resgatou um convite e vinculou o Google).
 * - Código de convite: para os testadores. O código é validado pela Cloud Function
 *   resgatarConvite, que libera a conta atual (anônima ou Google).
 * Link de convite: /entrar?convite=MW-XXXX-XXXX já preenche o código.
 * Sem código (quem chega pela bio ou por um link): a lista de espera é o botão principal
 * (components/app/FormListaEspera.vue); "Tenho um código" e o Google ficam embaixo.
 * /entrar?lista=1 e /convite/<canal> já abrem no formulário (o "Pedir convite" do /sobre, os posts).
 */
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { emAlta } from '@/services/tmdb/descoberta'
import { imagem } from '@/services/tmdb/imagens'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'
import { boasVindasPendentes, cancelarBoasVindas, iniciarBoasVindas } from '@/utils/boasVindas'

const conta = useContaStore()

/*
 * Fundo: mosaico de pôsteres em alta (1 consulta ao TMDB, em cache), levemente
 * inclinado e escurecido para não competir com o cartão. Sem pôsteres, fica o fundo liso.
 */
const posteres = ref([])
onMounted(async () => {
  try {
    const lista = (await emAlta('todos')).filter((m) => m.poster).map((m) => m.poster)
    // repete até encher o mosaico (8 colunas × 5 linhas no desktop)
    posteres.value = Array.from({ length: 40 }, (_, i) => lista[i % lista.length]).filter(Boolean)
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

// Google sem acesso: explica em vez de só "não fazer nada"
const semAcessoGoogle = computed(() => conta.verificada && conta.conectadoGoogle && !conta.acesso)
async function entrarComGoogle() {
  if (conta.carregando) return
  await conta.entrarGoogle()
  if (semAcessoGoogle.value) mostrarCodigo.value = true
}
</script>

<template>
  <div class="entrar">
    <div v-if="posteres.length" class="mosaico" aria-hidden="true">
      <img v-for="(p, i) in posteres" :key="i" :src="imagem(p, 's')" alt="" loading="lazy" decoding="async" />
    </div>
    <div class="mosaico-veu" aria-hidden="true"></div>
    <section class="cartao">
      <img class="logo" src="/icon-192.png" alt="" width="72" height="72" />
      <h1>Must Watch</h1>
      <p class="selo">Beta fechado</p>
      <p class="texto">
        {{ mostrarLista
          ? 'O app está em testes com um grupo pequeno. Deixe seu e-mail: os convites saem por ordem de chegada.'
          : mostrarCodigo
            ? 'O app está em testes com um grupo pequeno. Digite o código que você recebeu.'
            : 'O app está em testes com um grupo pequeno. Entre na lista de espera: os convites saem por ordem de chegada.' }}
      </p>

      <div v-if="!conta.verificada" class="verificando">
        <span class="giro" aria-hidden="true"></span>
        Verificando sua conta…
      </div>

      <FormListaEspera v-else-if="mostrarLista" @fechar="mostrarLista = false" />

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
          <button class="btn-principal" type="submit" :disabled="!codigoCompleto || conta.carregando">
            {{ conta.carregando ? 'Validando…' : 'Entrar com o código' }}
          </button>
        </form>
        <template v-else>
          <button class="btn-principal" type="button" @click="mostrarLista = true">Entrar na lista de espera</button>
          <div class="ou"><span>já tem convite?</span></div>
          <button class="btn-google" type="button" @click="mostrarCodigo = true">Tenho um código de convite</button>
        </template>

        <div v-if="mostrarCodigo" class="ou"><span>ou</span></div>

        <button class="btn-google" :class="{ 'm-t-sx': !mostrarCodigo }" type="button" :disabled="conta.carregando" @click="entrarComGoogle">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
          </svg>
          {{ conta.conectadoGoogle ? `Conectado como ${conta.usuario?.email}` : 'Entrar com Google' }}
        </button>

        <p v-if="semAcessoGoogle" class="aviso">
          Esta conta Google ainda não tem acesso ao beta. Se você recebeu um código, digite acima:
          o acesso fica ligado a esta conta.
        </p>
        <p v-if="conta.erro" class="msg-erro" role="alert">{{ conta.erro }}</p>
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
  position: relative; z-index: 2;
  width: min(400px, 100%); padding: 32px 24px; border-radius: 24px; text-align: center;
  background: rgba(20, 16, 11, 0.78); border: 1px solid rgba(244, 237, 224, 0.1);
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.55);
}
/* mosaico de pôsteres ao fundo, inclinado e maior que a tela (as bordas ficam de fora) */
.mosaico {
  position: fixed; inset: -12% -18%; z-index: 0; display: grid;
  grid-template-columns: repeat(8, 1fr); gap: 16px; transform: rotate(-8deg);
  opacity: 0; animation: mosaico-entra 1.2s ease-out 0.1s forwards; pointer-events: none;
}
.mosaico img { width: 100%; aspect-ratio: 2 / 3; object-fit: cover; border-radius: 10px; filter: saturate(0.85); }
.mosaico-veu {
  position: fixed; inset: 0; z-index: 1; pointer-events: none;
  background:
    radial-gradient(ellipse at center, rgba(14, 11, 8, 0.55) 0%, rgba(14, 11, 8, 0.92) 70%),
    linear-gradient(180deg, rgba(14, 11, 8, 0.7), rgba(14, 11, 8, 0.85));
}
@keyframes mosaico-entra { to { opacity: 1; } }
@media (max-width: 760px) { .mosaico { grid-template-columns: repeat(5, 1fr); inset: -10% -30%; } }
@media (prefers-reduced-motion: reduce) { .mosaico { animation: none; opacity: 1; } }
.logo { display: block; margin: 0 auto 16px; border-radius: 18px; }
h1 { margin: 0; font-family: var(--display); font-size: 2rem; }
.selo {
  display: inline-block; margin: 8px 0 0; padding: 4px 8px; border-radius: 999px;
  border: 1px solid rgba(var(--gold-rgb), 0.5); color: var(--gold);
  font-family: var(--ui); font-size: 11px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase;
}
.texto { margin: 16px 0 24px; color: var(--muted); font-size: 13px; line-height: 1.6; }
.verificando { display: flex; align-items: center; justify-content: center; gap: 8px; color: var(--muted); font-size: 13px; }
.giro { --giro-tamanho: 14px; }
.codigo { display: grid; gap: 8px; text-align: left; }
.codigo label { color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.codigo input {
  min-height: 48px; padding: 0 16px; border-radius: 14px; border: 1px solid rgba(244, 237, 224, 0.16);
  background: rgba(244, 237, 224, 0.04); color: var(--cream); outline: none;
  font-family: var(--ui); font-size: 18px; font-weight: 700; letter-spacing: 0.12em; text-align: center;
}
.codigo input:focus { border-color: rgba(var(--gold-rgb), 0.6); }
.btn-principal, .btn-google {
  width: 100%; min-height: 48px; padding: 0 24px; border-radius: 999px; cursor: pointer;
  font-family: var(--ui); font-weight: 700; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase;
}
.btn-principal { border: 0; background: linear-gradient(180deg, var(--gold), #d9a63a); color: var(--sobre-destaque); }
.btn-google {
  display: flex; align-items: center; justify-content: center; gap: 8px;
  border: 1px solid rgba(244, 237, 224, 0.2); background: none; color: var(--cream);
  letter-spacing: 0.04em; text-transform: none; font-size: 13px;
}
.btn-google svg { width: 18px; height: 18px; flex: 0 0 auto; }
button:disabled { opacity: 0.5; cursor: default; }
.ou { display: flex; align-items: center; gap: 8px; margin: 16px 0; color: var(--muted); font-size: 11px; }
.ou::before, .ou::after { content: ''; flex: 1; height: 1px; background: rgba(244, 237, 224, 0.1); }
.aviso { margin: 16px 0 0; color: var(--muted); font-size: 12px; line-height: 1.5; }
.link-lista {
  display: block; width: 100%; margin-top: 16px; padding: 8px; border: 0; background: none; cursor: pointer;
  color: var(--gold); font-family: var(--ui); font-size: 13px; font-weight: 700;
}
.link-lista:hover { text-decoration: underline; text-underline-offset: 3px; }
.link-sobre {
  display: block; margin-top: 16px; color: var(--muted); font-size: 12px; text-align: center;
  text-decoration: underline; text-underline-offset: 3px;
}
.link-sobre:hover { color: var(--gold); }
</style>
