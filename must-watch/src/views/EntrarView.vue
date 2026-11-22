<script setup>
/*
 * Entrar: só com a conta Google. A dublagem é aberta a todos (títulos, dubladores, personagens,
 * estúdios…); a conta é para organizar o que se assiste — listas, histórico, avaliações, seguir
 * vozes e séries. O fim do beta fechado (nov/2026): não há mais código de convite nem lista de
 * espera; quem resgatou um convite antes continua entrando (claim `testador`, functions/acesso.js).
 * Links antigos (/entrar?convite=…, ?lista=1, /convite/<canal>) só caem aqui, no botão do Google.
 * Quem entra pela primeira vez neste aparelho passa pelas boas-vindas (views/BoasVindasView.vue).
 */
import CaixaAviso from '@/components/CaixaAviso.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { emAlta } from '@/services/tmdb/descoberta'
import FundoPosteres from '@/components/app/FundoPosteres.vue'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import { useContaStore } from '@/stores/conta'
import { boasVindasPendentes, cancelarBoasVindas, iniciarBoasVindas } from '@/utils/boasVindas'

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
const route = useRoute()
const router = useRouter()

// só aceita volta para dentro do app
const destino = computed(() => {
  const volta = typeof route.query.volta === 'string' ? route.query.volta : ''
  return volta.startsWith('/') && !volta.startsWith('//') ? volta : '/'
})

// Já tem conta (ou acabou de entrar): segue para onde ia — quem entrou agora pela primeira vez
// neste aparelho passa antes pelas boas-vindas, que depois levam ao destino
watch(() => [conta.verificada, conta.acesso], ([verificada, acesso]) => {
  if (!verificada || !acesso) return
  router.replace(boasVindasPendentes() ? { name: 'boas-vindas' } : destino.value)
}, { immediate: true })
if (!conta.verificada) void conta.atualizar()

async function entrarComGoogle() {
  if (conta.carregando) return
  // marcado antes: o acesso chega no meio do login e o watch acima já redireciona
  const novo = iniciarBoasVindas(destino.value)
  const ok = await conta.entrarGoogle()
  if (!ok && novo) cancelarBoasVindas()
}

const VANTAGENS = [
  'Marque o que você viu e saiba onde parou em cada série',
  'Monte listas, avalie a dublagem e acompanhe as estreias',
  'Siga as vozes que você gosta e saiba quando chegam títulos novos',
]
</script>

<template>
  <div class="entrar">
    <FundoPosteres :posteres="posteres" />
    <section class="cartao radius-md p-bl-md p-i-sm txt-align-center">
      <img class="logo" src="/icon-192.png" alt="" width="72" height="72" />
      <h1>Must Watch</h1>
      <p class="texto">
        A dublagem é aberta a todos. Com a conta, você organiza o que assiste:
      </p>
      <ul class="vantagens d-grid gap-sx p-0">
        <li v-for="v in VANTAGENS" :key="v" class="d-flex gap-sx">{{ v }}</li>
      </ul>

      <div v-if="!conta.verificada" class="verificando">
        <span class="giro" aria-hidden="true"></span>
        Verificando sua conta…
      </div>
      <template v-else>
        <button class="btn-principal btn-google w-full" type="button" :disabled="conta.carregando" :aria-busy="conta.carregando" @click="entrarComGoogle">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="currentColor" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
          </svg>
          {{ conta.carregando ? 'Entrando…' : 'Entrar com Google' }}
        </button>
        <CaixaAviso v-if="conta.erro" class="m-t-default" tipo="erro">{{ conta.erro }}</CaixaAviso>
      </template>
      <RouterLink class="link-sobre" :to="{ name: 'home' }">Ver a dublagem sem conta</RouterLink>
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
.texto { margin: 16px 0; color: var(--muted); font-size: 0.8125rem; line-height: 1.6; }
.verificando { display: flex; align-items: center; justify-content: center; gap: 8px; color: var(--muted); font-size: 0.8125rem; }
.giro { --giro-tamanho: 14px; }
/* botões em pílula: assets/components/_botao-pilula.scss; os de conta, sem caixa alta */
.btn-google { letter-spacing: 0.04em; text-transform: none; font-size: 0.8125rem; }
.btn-google svg { width: 18px; height: 18px; flex: 0 0 auto; }
button:disabled { opacity: 0.5; cursor: default; }
.vantagens { margin: 0 0 24px; list-style: none; text-align: left; color: var(--cream); font-size: 0.8125rem; line-height: 1.5; }
.vantagens li::before { content: '✓'; color: var(--gold); font-weight: 700; }
.link-sobre {
  display: block; margin-top: 16px; color: var(--muted); font-size: 0.75rem; text-align: center;
  text-decoration: underline; text-underline-offset: 3px;
}
.link-sobre:hover { color: var(--gold); }
</style>
