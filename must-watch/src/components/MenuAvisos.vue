<script setup>
/*
 * Sininho do topo (PC): mostra quantos avisos não vistos e, ao clicar, abre um menu suspenso
 * com os mais recentes (até 5) e "Ver todos os avisos" (Ajustes → Avisos).
 * Abrir o menu marca os avisos como vistos; os novos ficam destacados enquanto ele está aberto.
 * Fecha ao clicar fora, com Esc, ao escolher um aviso, ao trocar de tela e quando o topo some.
 */
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { onClickOutside, onKeyStroke } from '@vueuse/core'
import ItemAviso from '@/components/ItemAviso.vue'
import { useAvisosStore } from '@/stores/avisos'
import { useAbrirAviso, useDestaqueAvisos } from '@/composables/useDestaqueAvisos'
import { quandoSaiu } from '@/utils/avisos'

const props = defineProps({
  oculto: { type: Boolean, default: false }, // o topo sumiu ao rolar
})

const LIMITE = 5
const avisos = useAvisosStore()
avisos.iniciar()
const aberto = ref(false)
const destacados = useDestaqueAvisos(() => aberto.value)
const abrirAviso = useAbrirAviso()

const naoVistos = computed(() => avisos.naoVistos.length)
const contador = computed(() => (naoVistos.value > 9 ? '9+' : String(naoVistos.value)))
const rotulo = computed(() => (naoVistos.value
  ? `Avisos: ${naoVistos.value} ${naoVistos.value === 1 ? 'novidade' : 'novidades'}`
  : 'Avisos'))
const lista = computed(() => avisos.avisos.slice(0, LIMITE))
const restantes = computed(() => Math.max(0, avisos.avisos.length - LIMITE))

const raiz = ref(null)
const fechar = () => { aberto.value = false }
onClickOutside(raiz, fechar)
onKeyStroke('Escape', () => { if (aberto.value) fechar() })
const route = useRoute()
watch(() => route.fullPath, fechar)
watch(() => props.oculto, (oculto) => { if (oculto) fechar() })

function escolher(a) {
  fechar()
  abrirAviso(a)
}
</script>

<template>
  <div ref="raiz" class="menu-avisos">
    <button
      type="button"
      class="sino d-grid grid-center radius-full"
      :class="{ ativo: naoVistos || aberto }"
      :aria-label="rotulo"
      :title="rotulo"
      aria-haspopup="dialog"
      :aria-expanded="aberto"
      @click="aberto = !aberto"
    >
      <svg class="icon icon-default" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4l2-2Z" />
        <path d="M10 20a2 2 0 0 0 4 0" />
      </svg>
      <i v-if="naoVistos" class="contador-avisos" aria-hidden="true">{{ contador }}</i>
    </button>

    <Transition name="menu">
      <div v-if="aberto" class="painel d-grid gap-sx p-sx radius-default" role="dialog" aria-label="Avisos">
        <div class="painel-topo d-flex align-center justify-between p-t-sx p-r-sx p-l-sx">
          <strong class="painel-titulo">Avisos</strong>
          <span class="painel-sub">últimos 7 dias</span>
        </div>

        <div v-if="lista.length" class="d-grid">
          <ItemAviso
            v-for="a in lista"
            :key="a.chave"
            compacto
            :titulo="a.titulo"
            :rotulo="a.rotulo"
            :quando="quandoSaiu(a.dias, a.tipo)"
            :capa="a.imagem"
            :estreia="a.tipo === 'estreia'"
            :novo="destacados.has(a.chave)"
            @click="escolher(a)"
          />
        </div>
        <p v-else-if="avisos.carregado" class="painel-vazio p-sx">
          Nada novo nos últimos 7 dias. Episódios das séries que você vê e estreias do que você
          acompanha aparecem aqui.
        </p>
        <div v-else class="painel-esqueleto radius-sx" />

        <RouterLink
          :to="{ path: '/ajustes', query: { aba: 'avisos' } }"
          class="btn contorno smaller radius-md full-width"
          @click="fechar"
        >
          {{ restantes ? `Ver todos os avisos (+${restantes})` : 'Ver todos os avisos' }}
        </RouterLink>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.menu-avisos { position: relative; }
/* mesmo botão redondo do perfil */
.sino {
  position: relative;
  width: 40px;
  height: 40px;
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  background: rgba(var(--cream-rgb), 0.05);
  color: var(--muted);
  cursor: pointer;
}
.sino svg { fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.sino:hover, .sino.ativo { color: var(--gold); border-color: rgba(var(--gold-rgb), 0.45); }
.contador-avisos {
  position: absolute;
  top: -4px;
  right: -4px;
  display: grid;
  place-items: center;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--gold);
  box-shadow: 0 0 0 2px var(--ink);
  color: var(--sobre-destaque);
  font-size: 11px;
  font-style: normal;
  font-weight: 800;
  line-height: 1;
}
/* o menu: preso à direita do sininho, abaixo do topo */
.painel {
  position: absolute;
  top: calc(100% + 16px);
  right: -56px; /* alinha com a borda direita do topo (sininho + espaço + perfil) */
  z-index: 60;
  width: min(380px, calc(100vw - 32px));
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  background: rgba(var(--vidro-rgb), 0.96);
  backdrop-filter: blur(22px) saturate(150%);
  -webkit-backdrop-filter: blur(22px) saturate(150%);
  box-shadow: 0 24px 56px rgba(0, 0, 0, 0.5);
}
.painel-titulo { font-family: var(--ui); font-size: 14px; font-weight: 700; }
.painel-sub {
  color: var(--muted);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.painel-vazio { margin: 0; color: var(--muted); font-size: 12px; line-height: 1.55; }
.painel-esqueleto { height: 56px; background: rgba(var(--cream-rgb), 0.05); }
.menu-enter-active, .menu-leave-active { transition: opacity 0.15s ease, transform 0.15s ease; }
.menu-enter-from, .menu-leave-to { opacity: 0; transform: translateY(-8px); }
@media (prefers-reduced-motion: reduce) {
  .menu-enter-active, .menu-leave-active { transition: opacity 0.15s ease; }
  .menu-enter-from, .menu-leave-to { transform: none; }
}
</style>
