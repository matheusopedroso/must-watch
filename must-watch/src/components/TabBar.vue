<script setup>
import { computed } from 'vue'
import { useWindowScroll } from '@vueuse/core'
import { RouterLink, useRoute } from 'vue-router'
import { useContaStore } from '@/stores/conta'
import AvatarConta from '@/components/AvatarConta.vue'
import MenuAvisos from '@/components/MenuAvisos.vue'
import MenuPerfil from '@/components/perfil/MenuPerfil.vue'
import { useAvisosStore } from '@/stores/avisos'
import { useConfigStore } from '@/stores/config'
import { abasEscolhidas } from '@/utils/aparencia'
import { usePlano } from '@/composables/usePlano'
import { voltarAoTopo } from '@/router/rolagem'
import { focarCampoBusca } from '@/utils/focarBusca'

const props = defineProps({
  navegacaoOculta: { type: Boolean, default: false },
  barraBaixoOculta: { type: Boolean, default: false }, // celular: some ao rolar para baixo
})

const route = useRoute()
const conta = useContaStore()

/* computador: com a página rolada, um fundo desfocado entra atrás do topo (o logo branco e o
   menu não se misturam com o conteúdo). A rolagem é lida no máximo a cada 100 ms. */
const { y: rolagem } = useWindowScroll({ throttle: 100 })
const rolado = computed(() => rolagem.value > 24)

// Avisos (episódio novo, estreia): no PC, o sininho com menu (MenuAvisos); no celular, bolinha no
// Perfil, que abre direto a aba Avisos dos Ajustes quando há aviso não visto.
const avisos = useAvisosStore()
avisos.iniciar()
const naoVistos = computed(() => avisos.naoVistos.length)
const contador = computed(() => (naoVistos.value > 9 ? '9+' : String(naoVistos.value)))
const destinoPerfil = computed(() => (naoVistos.value ? { path: '/ajustes', query: { aba: 'avisos' } } : '/ajustes'))
const rotuloAvisos = computed(() => (naoVistos.value
  ? `Avisos: ${naoVistos.value} ${naoVistos.value === 1 ? 'novidade' : 'novidades'}`
  : 'Avisos'))


// quais abas aparecem e em que ordem: Perfil → Aparência (utils/aparencia.js)
const config = useConfigStore()
// o `plano.versao` entra na conta para a barra acompanhar a matriz quando ela chegar
const plano = usePlano()
const abas = computed(() => (plano.versao.value, abasEscolhidas(config.aparencia, conta.plano)))

// Atalho do painel de administração: só para admin e só na barra do PC
// (a barra do celular fica com as abas principais; lá o painel continua em Ajustes)
const abasPc = computed(() => (conta.usuario?.admin
  ? [...abas.value, { id: 'admin', para: '/admin', rotulo: 'Admin', icone: 'admin' }]
  : abas.value))

const ativa = (para) => (para === '/' ? route.path === '/' : route.path.startsWith(para))
// tocar na aba da tela que já está aberta: volta ao topo (como nos apps) — o link segue normal
// (tira a ?aba/filtro), e sem isso a página ficava parada onde estava
/*
 * Tocar na aba em que já se está: volta ao topo; na Busca, sobe e foca o campo (o 1º toque só abre
 * a tela, sem teclado; o 2º é o "quero digitar").
 */
function tocarAba(para) {
  if (route.path !== para) return
  voltarAoTopo()
  if (route.name === 'busca') focarCampoBusca()
}
</script>

<template>
  <!-- computador: sem barra atrás — o logo branco solto, e o vidro só no menu do meio e nos botões
       redondos da direita (avisos e perfil). Celular (≤760px): a barra de vidro com o logo continua. -->
  <div class="fundo-topo" :class="{ visivel: rolado && !props.navegacaoOculta }" aria-hidden="true" />
  <header
    class="nav-flutuante position-fixed z-index-50 d-grid d-grid-3 align-center gap-default radius-default"
    :class="{ oculto: props.navegacaoOculta }"
  >
    <RouterLink to="/" class="marca d-flex align-center" aria-label="Must Watch — início">
      <img src="/must-watch-logo-branca.svg" alt="Must Watch" />
    </RouterLink>

    <nav class="links vidro d-flex align-center gap-sx p-sx radius-pilula" aria-label="Navegação principal">
      <RouterLink
        v-for="aba in abasPc"
        :key="aba.id"
        :to="aba.para"
        :class="['p-t-sx', 'p-r-default', 'p-b-sx', 'p-l-default', 'radius-pilula', { active: ativa(aba.para) }]"
        @click="tocarAba(aba.para)"
      >
        <svg class="icon icon-default" viewBox="0 0 24 24" aria-hidden="true">
          <template v-if="aba.icone === 'inicio'">
            <path d="m4 10 8-6 8 6v9H4z" />
            <path d="M9 19v-6h6v6" />
          </template>
          <template v-else-if="aba.icone === 'descobrir'">
            <circle cx="12" cy="12" r="9" />
            <path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" />
          </template>
          <template v-else-if="aba.icone === 'busca'">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </template>
          <template v-else-if="aba.icone === 'admin'">
            <path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6l-8-3Z" />
          </template>
          <template v-else>
            <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
          </template>
        </svg>
        <span>{{ aba.rotulo }}</span>
      </RouterLink>
    </nav>

    <div class="lado d-flex align-center gap-sx">
      <MenuAvisos :oculto="props.navegacaoOculta" />
      <!-- a foto continua sendo link para o Perfil; passar o mouse abre o menu (MenuPerfil) -->
      <MenuPerfil :oculto="props.navegacaoOculta" />
    </div>
  </header>

  <nav :class="{ oculta: props.barraBaixoOculta }" class="mobile-tabbar position-fixed z-index-55 d-none align-center justify-between gap-sx p-sx radius-md" aria-label="Navegação principal móvel">
    <RouterLink
      v-for="aba in abas"
      :key="aba.id"
      :to="aba.para"
      :class="['p-t-sx', 'p-r-sx', 'p-b-sx', 'p-l-sx', 'radius-md', { active: ativa(aba.para) }]"
      @click="tocarAba(aba.para)"
    >
      <svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true">
        <template v-if="aba.icone === 'inicio'">
          <path d="m4 10 8-6 8 6v9H4z" />
          <path d="M9 19v-6h6v6" />
        </template>
        <template v-else-if="aba.icone === 'descobrir'">
          <circle cx="12" cy="12" r="9" />
          <path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" />
        </template>
        <template v-else-if="aba.icone === 'busca'">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </template>
        <template v-else>
          <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
        </template>
      </svg>
      <span>{{ aba.rotulo }}</span>
    </RouterLink>
    <!-- celular: o perfil fica aqui (o menu do topo sai das telas com banner) -->
    <RouterLink
      :to="destinoPerfil"
      :class="['perfil-movel', 'p-t-sx', 'p-r-sx', 'p-b-sx', 'p-l-sx', 'radius-md', { active: ativa('/ajustes') || ativa('/perfil') }]"
      :aria-label="naoVistos ? `Abrir perfil — ${rotuloAvisos}` : 'Abrir ajustes e perfil'"
    >
      <span class="perfil-movel-foto"><AvatarConta /></span>
      <i v-if="naoVistos" class="contador-avisos" aria-hidden="true">{{ contador }}</i>
      <span>Perfil</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
/* sem barra: o topo tem a largura do conteúdo (o logo alinha com o texto do banner e as seções) */
.nav-flutuante {
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  min-height: 48px;
  transition: transform 220ms ease, opacity 180ms ease;
  will-change: transform;
}
/* fundo do topo com a página rolada: faixa escura desfocada de ponta a ponta, que some embaixo */
.fundo-topo {
  position: fixed;
  inset: 0 0 auto;
  z-index: 49; /* logo abaixo do topo (50) */
  height: calc(var(--topo-pagina) + 16px);
  background: linear-gradient(to bottom, rgba(20, 16, 10, 0.82), rgba(20, 16, 10, 0.5));
  backdrop-filter: blur(16px) saturate(140%);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
  -webkit-mask-image: linear-gradient(to bottom, #000 64%, transparent);
  mask-image: linear-gradient(to bottom, #000 64%, transparent);
  opacity: 0;
  pointer-events: none;
  transition: opacity 220ms ease;
}
.fundo-topo.visivel { opacity: 1; }
/* o vidro (o fundo da antiga barra): no menu do meio e nos botões redondos de avisos e perfil */
.vidro,
.lado :deep(.sino),
.lado :deep(.foto) {
  background: rgba(25, 19, 12, 0.72);
  backdrop-filter: blur(22px) saturate(150%);
  -webkit-backdrop-filter: blur(22px) saturate(150%);
  box-shadow: 0 14px 42px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(244, 237, 224, 0.07);
}
.vidro { border: 1px solid rgba(244, 237, 224, 0.12); }
/* do tamanho do menu do meio (8 + 32 + 8) */
.lado :deep(.sino),
.lado :deep(.foto) { width: 48px; height: 48px; }
.nav-flutuante.oculto {
  transform: translate(-50%, calc(-100% - 24px));
  opacity: 0;
  pointer-events: none;
}
.marca {
  justify-self: start;
  width: 112px;
  line-height: 0;
  text-decoration: none;
}
.marca img {
  display: block;
  width: 100%;
  height: auto;
  filter: drop-shadow(0 2px 12px rgba(0, 0, 0, 0.45)); /* lê sobre cena clara */
}
.links a {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--muted);
  text-decoration: none;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  white-space: nowrap;
}
.links a:hover { color: var(--cream); }
.links a.active {
  color: var(--ink);
  background: var(--gold);
}
.links svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.links b {
  min-width: 17px;
  height: 17px;
  display: grid;
  place-items: center;
  padding: 0 4px;
  border-radius: 999px;
  background: rgba(244, 237, 224, 0.14);
  font-size: 9px;
}
.lado { justify-self: end; }
/* bolinha com o número de avisos não vistos no Perfil do celular (a do PC fica no MenuAvisos) */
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
  font-size: 10px;
  font-style: normal;
  font-weight: 800;
  line-height: 1;
}
.perfil-movel { position: relative; }
.perfil-movel .contador-avisos { top: 0; right: auto; left: 22px; }
.perfil-movel.active .contador-avisos { display: none; } /* já está em Ajustes */
/* a foto do PC mora no MenuPerfil; aqui fica só a do celular */
.perfil-movel-foto {
  display: grid; place-items: center; width: 22px; height: 22px; overflow: hidden; border-radius: 50%;
  background: rgba(244, 237, 224, 0.08);
}
.perfil-movel.active .perfil-movel-foto { box-shadow: 0 0 0 2px var(--gold); }
/* a foto é um <span> filho do link, como o rótulo: sem isto, a regra que esconde o
   rótulo das abas inativas (max-width: 0) escondia a foto também */
.mobile-tabbar a > .perfil-movel-foto { flex: 0 0 auto; max-width: none; opacity: 1; }
.mobile-tabbar {
  left: 50%;
  bottom: calc(env(safe-area-inset-bottom) + 10px);
  transform: translateX(-50%);
  width: min(390px, calc(100% - 20px));
  border: 1px solid rgba(244, 237, 224, 0.12);
  background: rgba(25, 19, 12, 0.82);
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
  box-shadow:
    0 14px 42px rgba(0, 0, 0, 0.48),
    inset 0 1px 0 rgba(244, 237, 224, 0.07);
}
.mobile-tabbar { transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s ease; }
.mobile-tabbar.oculta { transform: translate(-50%, calc(100% + 24px)); opacity: 0; pointer-events: none; }
@media (prefers-reduced-motion: reduce) { .mobile-tabbar { transition: opacity 0.2s; } }
.mobile-tabbar a {
  min-width: 0;
  flex: 1 1 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0;
  color: var(--muted);
  text-decoration: none;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
  transition: color 0.18s, background 0.18s, flex 0.18s, gap 0.18s;
}
/* a aba ativa ocupa o que o nome precisa (nunca corta, ex.: "DESCOBRIR" em celular estreito);
   as outras, só com o ícone, dividem o resto */
.mobile-tabbar a.active {
  flex: 0 0 auto;
  gap: 8px;
  padding-inline: 16px;
  color: var(--ink);
  background: var(--gold);
}
.mobile-tabbar a:not(.active):hover { color: var(--cream); }
.mobile-tabbar svg {
  flex: 0 0 auto;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.mobile-tabbar a > span {
  max-width: 0;
  overflow: hidden;
  opacity: 0;
  transition: max-width 0.18s ease, opacity 0.15s ease;
}
.mobile-tabbar a.active > span {
  max-width: 120px; /* folga para o rótulo mais longo; o limite real é o texto */
  overflow: visible;
  opacity: 1;
}
.mobile-tabbar b {
  min-width: 16px;
  height: 16px;
  display: grid;
  place-items: center;
  padding: 0 4px;
  border-radius: 999px;
  background: rgba(244, 237, 224, 0.14);
  color: var(--cream);
  font-size: 8px;
}
.mobile-tabbar a.active b {
  background: rgba(26, 17, 8, 0.2);
  color: var(--ink);
}

@media (max-width: 760px) {
  /* celular: só o logo no topo, então a barra de vidro continua atrás dele */
  .nav-flutuante {
    grid-template-columns: 1fr 40px;
    width: calc(100% - 20px);
    min-height: 56px;
    padding: 8px 8px 8px 16px;
    gap: 8px;
    border: 1px solid rgba(244, 237, 224, 0.12);
    background: rgba(25, 19, 12, 0.72);
    backdrop-filter: blur(22px) saturate(150%);
    -webkit-backdrop-filter: blur(22px) saturate(150%);
    box-shadow: 0 14px 42px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(244, 237, 224, 0.07);
  }

  .links { display: none; }
  .fundo-topo { display: none; } /* no celular o topo já tem a barra de vidro */

  .marca { width: 96px; }

  .mobile-tabbar { display: flex; }
  .lado { display: none; }
  .nav-flutuante { grid-template-columns: 1fr; }
}

@media (max-width: 430px) {
  .nav-flutuante {
    top: 8px;
    min-height: 56px;
  }

  .marca { width: 96px; }

  .mobile-tabbar {
    width: calc(100% - 16px);
    bottom: calc(env(safe-area-inset-bottom) + 8px);
  }

  .mobile-tabbar a {
    padding: 8px;
    font-size: 10.5px;
  }

  .mobile-tabbar svg {
    width: 18px;
    height: 18px;
  }
}
</style>
