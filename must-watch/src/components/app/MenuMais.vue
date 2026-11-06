<script setup>
/*
 * Celular: o botão redondo flutuante, à direita e acima da barra de baixo, que abre o "Mais" — as
 * abas que não ficam na barra (Novidades, O que ver) e as páginas sem aba (dublagem, prêmios,
 * retrospectiva…), em seções de atalhos, e as ações (sortear do Quero ver). Some junto com a
 * barra (ao rolar para baixo, e nas telas sem navegação). O que entra: utils/menuMais.js.
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import ModalBase from '@/components/ModalBase.vue'
import IconeApp from '@/components/IconeApp.vue'
import { useListasStore } from '@/stores/listas'
import { ativoNoMenu, secoesDoMenu } from '@/utils/menuMais'

// a Roleta só baixa quando alguém sorteia
const ModalRoleta = defineAsyncComponent(() => import('@/components/ModalRoleta.vue'))

defineProps({
  oculto: { type: Boolean, default: false },
})

const route = useRoute()
const listas = useListasStore()

const aberto = ref(false)
const roleta = ref(false)
const secoes = secoesDoMenu()
const aceso = computed(() => ativoNoMenu(route.path, secoes))
const ativo = (para) => route.path === para || route.path.startsWith(`${para}/`)

// trocou de tela (tocou num atalho): o menu fecha
watch(() => route.fullPath, () => { aberto.value = false })

const queroVer = computed(() => listas.queroVer || [])
function sortear() {
  aberto.value = false
  roleta.value = true
}
</script>

<template>
  <button
    type="button"
    class="botao-mais position-fixed z-index-55 d-none"
    :class="{ oculto, aceso, aberto }"
    :aria-expanded="aberto"
    aria-haspopup="dialog"
    aria-label="Mais: outras páginas e ações"
    @click="aberto = !aberto"
  >
    <IconeApp nome="mais" />
  </button>

  <ModalBase :aberto="aberto" rotulo="Mais" largura="520px" @fechar="aberto = false">
    <h2 class="titulo m-0">Mais</h2>

    <!-- ações -->
    <div v-if="queroVer.length > 1" class="m-t-default">
      <button type="button" class="acao-sortear d-flex align-center gap-default p-default radius-default" @click="sortear">
        <span class="acao-icone d-grid radius-full"><IconeApp nome="roleta" /></span>
        <span class="d-grid">
          <strong>Sortear do Quero ver</strong>
          <small>Não consegue escolher? A roleta escolhe entre os {{ queroVer.length }}.</small>
        </span>
      </button>
    </div>

    <nav aria-label="Outras páginas">
      <section v-for="s in secoes" :key="s.titulo" class="m-t-md">
        <h3 class="secao-titulo m-0">{{ s.titulo }}</h3>
        <ul class="atalhos d-grid gap-sx m-t-sx p-0" role="list">
          <li v-for="i in s.itens" :key="i.id">
            <RouterLink :to="i.para" class="atalho d-grid gap-sx p-sx radius-default" :class="{ ativo: ativo(i.para) }" :aria-current="ativo(i.para) ? 'page' : undefined">
              <IconeApp :nome="i.icone" />
              <span>{{ i.rotulo }}</span>
            </RouterLink>
          </li>
        </ul>
      </section>
    </nav>
  </ModalBase>

  <ModalRoleta v-if="roleta" :aberto="roleta" :itens="queroVer" nome="Quero ver" @fechar="roleta = false" />
</template>

<style scoped>
/* o botão: redondo, à direita, logo acima da barra (que tem ~64px e fica a 8–10px do fim da tela) */
.botao-mais {
  right: 16px;
  bottom: calc(env(safe-area-inset-bottom) + 88px);
  place-items: center;
  width: 56px;
  height: 56px;
  border: 1px solid rgba(var(--cream-rgb), 0.16);
  border-radius: 50%;
  background: rgba(var(--vidro-rgb), 0.88);
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.48);
  color: var(--cream);
  cursor: pointer;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s ease, background 0.15s, color 0.15s;
}
.botao-mais svg { width: 24px; height: 24px; transition: transform 0.2s; }
.botao-mais.aberto svg { transform: rotate(45deg); }
/* está numa tela do menu: aceso como a aba ativa da barra */
.botao-mais.aceso { background: var(--gold); border-color: var(--gold); color: var(--ink); }
.botao-mais:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
/* some junto com a barra (rolar para baixo) */
.botao-mais.oculto { transform: translateY(calc(100% + 96px)); opacity: 0; pointer-events: none; }
@media (max-width: 760px) { .botao-mais { display: grid; } }
@media (max-width: 430px) { .botao-mais { bottom: calc(env(safe-area-inset-bottom) + 80px); } }
@media (prefers-reduced-motion: reduce) { .botao-mais, .botao-mais svg { transition: opacity 0.2s; } }

.titulo { font-family: var(--display); font-size: 1.5rem; line-height: 1.1; }
.secao-titulo { color: var(--muted); text-align: left; font-family: var(--ui); font-size: 0.6875rem; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; }

.atalhos { grid-template-columns: repeat(3, minmax(0, 1fr)); list-style: none; }
.atalho {
  justify-items: center;
  min-height: 88px;
  align-content: center;
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: rgba(var(--cream-rgb), 0.04);
  color: var(--cream);
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  text-decoration: none;
  hyphens: auto; /* "Retrospectiva" com o texto Maior: quebra com hífen, não no meio da letra */
}
.atalho svg { width: 24px; height: 24px; color: var(--gold); }
.atalho:hover { background: rgba(var(--cream-rgb), 0.08); }
.atalho.ativo { border-color: var(--gold); background: rgba(var(--gold-rgb), 0.12); }
.atalho:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }

.acao-sortear {
  width: 100%;
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  background: rgba(var(--cream-rgb), 0.06);
  color: var(--cream);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.acao-sortear small { color: var(--muted); font-size: 0.75rem; }
.acao-icone { place-items: center; flex: 0 0 auto; width: 40px; height: 40px; background: var(--gold); color: var(--ink); }
.acao-icone svg { width: 20px; height: 20px; }
</style>
