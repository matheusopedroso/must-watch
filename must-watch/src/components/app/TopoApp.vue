<script setup>
/*
 * O topo do app no computador: logo, as abas no vidro do meio e, à direita, o que o slot `lado`
 * trouxer. Um só desenho para os dois públicos — muda só o conteúdo:
 *   - quem tem conta (TabBar.vue): Início, Buscar, Descobrir, Listas… + avisos e perfil;
 *   - visitante (TopoVisitante.vue): as páginas abertas + Pedir convite e Entrar.
 * No celular (≤760px) fica só o logo solto no canto, sem barra, como o da Início (HomeView.vue): rola
 * junto com a página (e o `lado`, se `ladoNoCelular`: o "Entrar" do visitante, no vidro dele).
 *
 * Com a página rolada, a faixa desfocada entra atrás do topo (o logo branco e as abas não se
 * misturam com o conteúdo). A rolagem é lida no máximo a cada 100 ms.
 */
import { computed } from 'vue'
import { useWindowScroll } from '@vueuse/core'
import { RouterLink, useRoute } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import EnfeiteLogo from '@/components/tema/EnfeiteLogo.vue'

const props = defineProps({
  abas: { type: Array, default: () => [] }, // [{ id, para, rotulo, icone }]
  oculto: { type: Boolean, default: false }, // some ao rolar para baixo (App.vue)
  ladoNoCelular: { type: Boolean, default: false },
  // muitas abas + lado largo: abaixo de 1280px as abas inativas ficam só com o ícone
  compacto: { type: Boolean, default: false },
  rotulo: { type: String, default: 'Navegação principal' },
})
const emit = defineEmits(['tocar'])

const route = useRoute()
const { y } = useWindowScroll({ throttle: 100 })
const rolado = computed(() => y.value > 24)
const ativa = (para) => (para === '/' ? route.path === '/' : route.path.startsWith(para))
</script>

<template>
  <div class="fundo-topo" :class="{ visivel: rolado && !props.oculto }" aria-hidden="true" />
  <header
    class="topo-app position-fixed z-index-50 d-grid align-center gap-default radius-default"
    :class="{ oculto: props.oculto, compacto: props.compacto, 'lado-no-celular': props.ladoNoCelular }"
  >
    <RouterLink to="/" class="marca d-flex align-center" aria-label="Must Watch — início">
      <img src="/must-watch-logo-branca.svg" alt="Must Watch" width="112" height="48" />
      <EnfeiteLogo />
    </RouterLink>

    <nav v-if="abas.length" class="links vidro d-flex align-center gap-sx p-sx radius-pilula" :aria-label="rotulo">
      <RouterLink
        v-for="aba in abas"
        :key="aba.id"
        :to="aba.para"
        :title="props.compacto ? aba.rotulo : undefined"
        :class="['d-flex', 'align-center', 'gap-sx', 'p-bl-sx', 'p-i-default', 'radius-pilula', { active: ativa(aba.para) }]"
        @click="emit('tocar', aba.para)"
      >
        <IconeApp :nome="aba.icone" class="icon icon-default" />
        <span>{{ aba.rotulo }}</span>
      </RouterLink>
      <!-- o que vem depois das abas (o "Ver mais" da TabBar), com o mesmo desenho delas: .link-topo -->
      <slot name="fim-abas" />
    </nav>
    <span v-else aria-hidden="true" />

    <div class="lado d-flex align-center gap-sx">
      <slot name="lado" />
    </div>
  </header>
</template>

<style scoped>
/* sem barra: o topo tem a largura do conteúdo (o logo alinha com o texto do banner e as seções) */
.topo-app {
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  width: min(var(--largura-topo, var(--largura-conteudo)), calc(100% - 2 * var(--margem-lateral)));
  min-height: 48px;
  /* o meio na largura das abas, os lados dividem o resto: o vidro fica no centro sem invadir */
  grid-template-columns: 1fr auto 1fr;
  transition: transform 220ms ease, opacity 180ms ease;
  will-change: transform;
}
.topo-app.oculto {
  transform: translate(-50%, calc(-100% - 24px));
  opacity: 0;
  pointer-events: none;
}
/* fundo do topo com a página rolada: faixa escura desfocada de ponta a ponta, que some embaixo */
.fundo-topo {
  position: fixed;
  inset: 0 0 auto;
  z-index: 49; /* logo abaixo do topo (50) */
  height: calc(var(--topo-pagina) + 16px);
  background: linear-gradient(to bottom, rgba(var(--ink-rgb), 0.82), rgba(var(--ink-rgb), 0.5));
  backdrop-filter: blur(16px) saturate(140%);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
  -webkit-mask-image: linear-gradient(to bottom, #000 64%, transparent);
  mask-image: linear-gradient(to bottom, #000 64%, transparent);
  opacity: 0;
  pointer-events: none;
  transition: opacity 220ms ease;
}
.fundo-topo.visivel { opacity: 1; }
/* o vidro: no menu do meio e no que fica à direita (avisos e perfil; "Entrar" do visitante) */
.vidro,
.lado :deep(.vidro),
.lado :deep(.sino),
.lado :deep(.foto) {
  background: rgba(var(--vidro-rgb), 0.72);
  backdrop-filter: blur(22px) saturate(150%);
  -webkit-backdrop-filter: blur(22px) saturate(150%);
  box-shadow: 0 14px 42px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(var(--cream-rgb), 0.07);
}
.vidro,
.lado :deep(.vidro) { border: 1px solid rgba(var(--cream-rgb), 0.12); }
/* do tamanho do menu do meio (8 + 32 + 8) */
.lado :deep(.sino),
.lado :deep(.foto) { width: 48px; height: 48px; }
.lado :deep(:is(.btn-principal, .btn-secundario)) {
  min-height: 48px;
  padding-inline: 24px;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  text-decoration: none;
  white-space: nowrap;
}
.lado :deep(.btn-secundario.vidro) { color: var(--cream); }
.lado :deep(.btn-secundario.vidro:hover) { border-color: rgba(var(--gold-rgb), 0.5); }
.marca {
  position: relative; /* a figurinha do tema (EnfeiteLogo) */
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
.links { justify-self: center; }
.links a,
.links :slotted(.link-topo) {
  border: 0;
  background: none;
  font-family: inherit;
  cursor: pointer;
  color: var(--muted);
  text-decoration: none;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  white-space: nowrap;
}
.links a:hover,
.links :slotted(.link-topo:hover) { color: var(--cream); }
/* a tela aberta: a seleção (branca), não a cor do tema — essa é dos destaques */
.links a.active,
.links :slotted(.link-topo.active) {
  color: var(--sobre-selecao);
  background: var(--selecao);
}
.links svg {
  stroke-width: 1.8;
}
.lado { justify-self: end; }

@media (max-width: 1280px) {
  /* só o ícone nas abas inativas; o nome continua para o leitor de tela (e no tooltip) */
  .compacto .links a:not(.active),
  .compacto .links :slotted(.link-topo:not(.active)) { padding-inline: 8px; }
  .compacto .links a:not(.active) span,
  .compacto .links :slotted(.link-topo:not(.active) span) {
    position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;
  }
}

@media (max-width: 760px) {
  /* celular: o logo solto no canto, sem barra, no mesmo lugar e tamanho do da Início; rola com a
     página (absolute: não fica boiando sobre o conteúdo nem some e volta com a rolagem) */
  .topo-app {
    position: absolute;
    top: calc(env(safe-area-inset-top, 0px) + 16px);
    grid-template-columns: 1fr;
    width: calc(100% - 2 * var(--margem-lateral));
    min-height: 40px;
    gap: 8px;
  }
  .topo-app.lado-no-celular { grid-template-columns: 1fr auto; }
  .links,
  .topo-app > span { display: none; }
  .fundo-topo { display: none; }
  .marca { width: 88px; }
  .marca img { filter: drop-shadow(0 2px 12px rgba(0, 0, 0, 0.55)); }
  .lado { display: none; }
  .lado-no-celular .lado { display: flex; }
  .lado :deep(:is(.btn-principal, .btn-secundario)) { min-height: 40px; padding-inline: 16px; }
}
</style>
