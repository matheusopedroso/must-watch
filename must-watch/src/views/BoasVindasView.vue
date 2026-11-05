<script setup>
/*
 * Primeiro acesso (/boas-vindas): quem acabou de resgatar o código de convite (EntrarView) passa
 * por até 5 passos curtos — conta, foco, streamings, histórico e vozes (na ordem do foco) — antes da Início. Cada um pode
 * ser pulado, e "Pular tudo" encerra. Os passos, o estado guardado no aparelho e as vozes
 * sugeridas: utils/boasVindas.js. Sem o menu do app (meta.semNavegacao), para não dispersar.
 */
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ContaGoogle from '@/components/ContaGoogle.vue'
import { useConfigStore } from '@/stores/config'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'
import {
  PASSOS_BOAS_VINDAS, concluirBoasVindas, gravarBoasVindas, lerBoasVindas,
  passoValido, passosDoPrimeiroAcesso, proximoPasso, voltaSegura,
} from '@/utils/boasVindas'

// cada passo só é baixado quando a pessoa chega nele
const COMPONENTES = {
  foco: defineAsyncComponent(() => import('@/components/boas-vindas/PassoFoco.vue')),
  streamings: defineAsyncComponent(() => import('@/components/boas-vindas/PassoStreamings.vue')),
  historico: defineAsyncComponent(() => import('@/components/boas-vindas/PassoHistorico.vue')),
  vozes: defineAsyncComponent(() => import('@/components/boas-vindas/PassoVozes.vue')),
}

const route = useRoute()
const router = useRouter()
const conta = useContaStore()
const config = useConfigStore()
const ui = useUiStore()

const salvo = lerBoasVindas()
const volta = voltaSegura(salvo?.volta || route.query.volta)

// a conta some da lista ao entrar com o Google (e a pessoa segue para o passo seguinte)
// e os passos depois do foco seguem a escolha (dublagem traz o histórico antes das vozes)
const passos = computed(() => passosDoPrimeiroAcesso({ google: conta.conectadoGoogle, foco: config.foco }))
const escolhido = ref(salvo?.estado === 'pendente' ? salvo.passo : null)
const atual = computed(() => passoValido(passos.value, escolhido.value))
const indice = computed(() => passos.value.indexOf(atual.value))
const info = computed(() => PASSOS_BOAS_VINDAS[atual.value])
const ultimo = computed(() => !proximoPasso(passos.value, atual.value))

/* o passo fica guardado: o Trakt e o login do Google recarregam a página e voltam para cá */
const titulo = ref(null)
watch(atual, async (passo, anterior) => {
  gravarBoasVindas({ estado: 'pendente', passo })
  if (!anterior) return
  window.scrollTo({ top: 0 })
  await nextTick()
  titulo.value?.focus({ preventScroll: true })
}, { immediate: true })

const componente = ref(null)
function avancar() {
  componente.value?.concluir?.()
  const proximo = proximoPasso(passos.value, atual.value)
  if (proximo) escolhido.value = proximo
  else terminar(true)
}
const pular = () => {
  const proximo = proximoPasso(passos.value, atual.value)
  if (proximo) escolhido.value = proximo
  else terminar(false)
}

function terminar(completo) {
  concluirBoasVindas()
  if (completo) ui.avisar('Tudo pronto! Bom filme 🍿')
  router.replace(volta)
}
</script>

<template>
  <div class="bv">
    <header class="topo d-flex align-center justify-between gap-default">
      <span class="marca d-flex align-center gap-sx txt-color-muted">
        <img src="/icon-192.png" alt="" width="32" height="32" class="radius-sx" />
        Boas-vindas ao Must Watch
      </span>
      <button class="link txt-color-muted" type="button" @click="terminar(false)">Pular tudo</button>
    </header>

    <div class="progresso d-flex gap-sx m-t-default" role="progressbar" :aria-valuenow="indice + 1" aria-valuemin="1" :aria-valuemax="passos.length" :aria-label="`Passo ${indice + 1} de ${passos.length}`">
      <span v-for="(p, i) in passos" :key="p" class="parte radius-pilula" :class="{ feita: i <= indice }" />
    </div>

    <section class="passo m-t-md" :aria-labelledby="`bv-${atual}`">
      <p class="contador txt-color-golden txt-weight-bold txt-transform-uppercase">Passo {{ indice + 1 }} de {{ passos.length }}</p>
      <h1 :id="`bv-${atual}`" ref="titulo" class="titulo" tabindex="-1">{{ info.titulo }}</h1>
      <p class="texto txt-color-muted m-b-md">{{ info.texto }}</p>

      <Transition name="bv-passo" mode="out-in">
        <ContaGoogle v-if="atual === 'conta'" key="conta" />
        <component :is="COMPONENTES[atual]" v-else :key="atual" ref="componente" />
      </Transition>
    </section>

    <footer class="rodape d-flex align-center justify-end gap-default">
      <button v-if="!ultimo && atual !== 'conta'" class="link txt-color-muted" type="button" @click="pular">Pular</button>
      <!-- na conta, a ação dourada é o "Entrar com Google" do cartão: aqui fica a saída discreta -->
      <button :class="atual === 'conta' ? 'btn-secundario' : 'btn-principal'" type="button" @click="avancar">
        {{ atual === 'conta' ? 'Continuar sem o Google' : ultimo ? 'Começar a usar' : 'Continuar' }}
      </button>
    </footer>
  </div>
</template>

<style scoped>
.bv { width: min(600px, calc(100% - 32px)); margin: 0 auto; }
/* sem o menu do topo: devolve o espaço que o layout reserva para ele (--topo-pagina) */
.topo { margin-top: calc(24px - var(--topo-pagina)); padding-top: env(safe-area-inset-top); }
.marca { font-family: var(--ui); font-size: 0.75rem; font-weight: 700; }
.link {
  padding: 8px 0; border: 0; background: none; cursor: pointer;
  font-family: var(--ui); font-size: 0.75rem; font-weight: 600;
  text-decoration: underline; text-underline-offset: 3px;
}
.link:hover { color: var(--cream); }
.parte { flex: 1; height: 4px; background: rgba(var(--cream-rgb), 0.12); transition: background 0.3s; }
.parte.feita { background: var(--gold); }
.contador { margin: 0 0 8px; font-family: var(--ui); font-size: 0.6875rem; letter-spacing: 0.12em; }
.titulo { margin: 0; font-family: var(--display); font-size: 2rem; line-height: 1.1; outline: none; }
.texto { margin-top: 8px; font-size: 0.8125rem; line-height: 1.6; max-width: 52ch; }
/* a ação fica sempre à mão no fim da tela */
.rodape {
  position: sticky; bottom: 0; z-index: 2;
  margin-top: 24px;
  padding: 24px 0 calc(16px + env(safe-area-inset-bottom));
  background: linear-gradient(180deg, rgba(var(--ink-rgb), 0), var(--ink) 40%);
}
.bv-passo-enter-active, .bv-passo-leave-active { transition: opacity 0.18s ease, transform 0.18s ease; }
.bv-passo-enter-from { opacity: 0; transform: translateX(16px); }
.bv-passo-leave-to { opacity: 0; transform: translateX(-16px); }
@media (prefers-reduced-motion: reduce) {
  .bv-passo-enter-active, .bv-passo-leave-active { transition: none; }
}
@media (max-width: 560px) {
  .titulo { font-size: 1.625rem; }
}
</style>
