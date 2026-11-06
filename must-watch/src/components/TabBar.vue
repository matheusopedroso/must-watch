<script setup>
import { computed, defineAsyncComponent, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useContaStore } from '@/stores/conta'
import AvatarConta from '@/components/AvatarConta.vue'
import IconeApp from '@/components/IconeApp.vue'
import TopoApp from '@/components/app/TopoApp.vue'
import MenuAvisos from '@/components/MenuAvisos.vue'
import MenuPerfil from '@/components/perfil/MenuPerfil.vue'
import BotaoMais from '@/components/app/BotaoMais.vue'
import { useMediaQuery } from '@vueuse/core'
import { ABAS_DO_CELULAR, abasDoCelular, ativoNoMenu, secoesDoMenu } from '@/utils/menuMais'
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
// no celular a barra fica com Início, Busca e Listas (+ Perfil); o resto vai para o "Mais" (MenuMais)
const abasCelular = computed(() => abasDoCelular(abas.value))

/*
 * O "Mais" (components/app/MenuMais.vue): no celular, pelo botão flutuante (BotaoMais); no PC, pelo
 * "Ver mais" no fim das abas do topo. O menu traz o que NÃO está na barra de cada um. Só baixa
 * quando abre.
 */
const MenuMais = defineAsyncComponent(() => import('@/components/app/MenuMais.vue'))
const celular = useMediaQuery('(max-width: 760px)')
const maisAberto = ref(false)
const maisJaAbriu = ref(false)
const naBarra = computed(() => (celular.value ? ABAS_DO_CELULAR : abas.value.map((a) => a.id)))
const maisAceso = computed(() => ativoNoMenu(route.path, secoesDoMenu(naBarra.value)))
function abrirMais() {
  maisJaAbriu.value = true
  maisAberto.value = !maisAberto.value
}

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
  <!-- computador: o topo (logo, abas no vidro, avisos e perfil) — o mesmo desenho do visitante -->
  <TopoApp :abas="abasPc" :oculto="props.navegacaoOculta" @tocar="tocarAba">
    <!-- PC: o "Ver mais" no fim das abas abre o mesmo menu do botão flutuante do celular -->
    <template #fim-abas>
      <button
        type="button"
        :class="['link-topo', 'd-flex', 'align-center', 'gap-sx', 'p-bl-sx', 'p-i-default', 'radius-pilula', { active: maisAceso }]"
        aria-haspopup="dialog"
        :aria-expanded="maisAberto"
        @click="abrirMais"
      >
        <IconeApp nome="mais" class="icon icon-default" />
        <span>Ver mais</span>
      </button>
    </template>
    <template #lado>
      <MenuAvisos :oculto="props.navegacaoOculta" />
      <!-- a foto continua sendo link para o Perfil; passar o mouse abre o menu (MenuPerfil) -->
      <MenuPerfil :oculto="props.navegacaoOculta" />
    </template>
  </TopoApp>

  <nav :class="{ oculta: props.barraBaixoOculta }" class="mobile-tabbar position-fixed z-index-55 d-none align-center justify-between gap-sx p-sx radius-md" aria-label="Navegação principal móvel">
    <RouterLink
      v-for="aba in abasCelular"
      :key="aba.id"
      :to="aba.para"
      :class="['p-t-sx', 'p-r-sx', 'p-b-sx', 'p-l-sx', 'radius-md', { active: ativa(aba.para) }]"
      @click="tocarAba(aba.para)"
    >
      <IconeApp :nome="aba.icone" class="icon icon-sm" />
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
  <!-- celular: o botão flutuante do "Mais" (as outras abas e páginas), que some junto com a barra -->
  <BotaoMais :oculto="props.barraBaixoOculta" :aceso="maisAceso" :aberto="maisAberto" @abrir="abrirMais" />
  <MenuMais v-if="maisJaAbriu" :aberto="maisAberto" :na-barra="naBarra" @fechar="maisAberto = false" />
</template>

<style scoped>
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
  font-size: 0.625rem;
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
  background: rgba(var(--cream-rgb), 0.08);
}
/* aba ativa (fundo dourado): a foto ganha fundo e aro escuros — dourado sobre dourado, a inicial
   dourada e o aro sumiam */
.perfil-movel.active .perfil-movel-foto { background: var(--ink); box-shadow: 0 0 0 2px var(--ink); }
/* a foto é um <span> filho do link, como o rótulo: sem isto, a regra que esconde o
   rótulo das abas inativas (max-width: 0) escondia a foto também */
.mobile-tabbar a > .perfil-movel-foto { flex: 0 0 auto; max-width: none; opacity: 1; }
.mobile-tabbar {
  left: 50%;
  bottom: calc(env(safe-area-inset-bottom) + 10px);
  transform: translateX(-50%);
  width: min(390px, calc(100% - 20px));
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  background: rgba(var(--vidro-rgb), 0.82);
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
  box-shadow:
    0 14px 42px rgba(0, 0, 0, 0.48),
    inset 0 1px 0 rgba(var(--cream-rgb), 0.07);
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
  font-size: 0.6875rem;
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
  color: var(--sobre-selecao);
  background: var(--selecao); /* a seleção (branca): a cor do tema fica para os destaques */
}
.mobile-tabbar a:not(.active):hover { color: var(--cream); }
.mobile-tabbar svg {
  flex: 0 0 auto;
  stroke-width: 1.8;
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
  background: rgba(var(--cream-rgb), 0.14);
  color: var(--cream);
  font-size: 0.5rem;
}
.mobile-tabbar a.active b {
  background: rgba(var(--ink-2-rgb), 0.2);
  color: var(--ink);
}

@media (max-width: 760px) {
  .mobile-tabbar { display: flex; }
}

@media (max-width: 430px) {
  .mobile-tabbar {
    width: calc(100% - 16px);
    bottom: calc(env(safe-area-inset-bottom) + 8px);
  }

  .mobile-tabbar a {
    padding: 8px;
    font-size: 0.6562rem;
  }

  .mobile-tabbar svg {
    width: 18px;
    height: 18px;
  }
}
</style>
