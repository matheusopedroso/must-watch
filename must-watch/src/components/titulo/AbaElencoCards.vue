<script setup>
/*
 * A aba Elenco do título em CARDS (15/12/2026, teste do dono: docs/superpowers/specs/2026-12-15-elenco-em-cards-design.md):
 * um carrossel com os 20 primeiros do elenco (titulo/CartaoElencoRetrato.vue: a foto em pé, a fotinha do dublador)
 * e, no fim, "Ver elenco completo" — a página /titulo/:tipo/:id/elenco, que é a aba de antes inteira (AbaElenco.vue:
 * busca, categorias, estúdio, ações do admin). Embaixo, "Por dublador" e "Vozes adicionais", como antes.
 * Sem leitura nova: o elenco e a dublagem que a página já carregou (só a foto do cadastro dos 20, como a aba fazia).
 */
import { computed, defineAsyncComponent, watch } from 'vue'
import { RouterLink } from 'vue-router'
import EstadoVazio from '@/components/EstadoVazio.vue'
import CabecalhoSecao from '@/components/CabecalhoSecao.vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import IconeApp from '@/components/IconeApp.vue'
import CartaoElencoRetrato from '@/components/titulo/CartaoElencoRetrato.vue'
import { useElencoDoTitulo } from '@/composables/useElencoDoTitulo'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { buscarNomesLatinos } from '@/services/nomesLatinos'
import { elencoDoCarrossel } from '@/utils/elencoDoCarrossel'
import { elencoPorDublador } from '@/utils/elencoPorDublador'
import { plural } from '@/utils/numeros'

const ElencoPorDublador = defineAsyncComponent(() => import('@/components/titulo/ElencoPorDublador.vue'))
const VozesAdicionais = defineAsyncComponent(() => import('@/components/titulo/VozesAdicionais.vue'))

const props = defineProps({
  midia: { type: Object, required: true },
  ehAdmin: { type: Boolean, default: false },
  podeEditar: { type: Boolean, default: false },
  podeSugerir: { type: Boolean, default: false },
})
const emit = defineEmits(['abrir-ator', 'ver-dubladores', 'editar-dubladores', 'sugerir', 'episodios'])

const dublagens = useDublagensStore()
const pessoasStore = usePessoasStore()
const { todoPrincipal, todoSecundario, dubladoresDe, comFotoLocal } = useElencoDoTitulo(() => props.midia)

const total = computed(() => todoPrincipal.value.length + todoSecundario.value.length)
const carrossel = computed(() => elencoDoCarrossel(todoPrincipal.value, todoSecundario.value, (p) => dubladoresDe(p).length > 0))
const porDublador = computed(() => elencoPorDublador([...todoPrincipal.value, ...todoSecundario.value], dubladoresDe))
const temVozes = computed(() => dublagens.vozesDe(props.midia.chave).length > 0)
const rotaCompleto = computed(() => ({ name: 'elenco', params: { tipo: props.midia.tipo, id: props.midia.id } }))

// a foto do cadastro (quem não tem no TMDB) e o nome latino dos 20 que aparecem: como a aba fazia
watch(carrossel, (lista) => {
  const ids = lista.map((p) => p.id).filter(Boolean)
  if (ids.length) pessoasStore.carregarVarios(ids)
  buscarNomesLatinos(lista)
}, { immediate: true })
</script>

<template>
  <section class="painel d-grid gap-md" aria-label="Elenco">
    <EstadoVazio v-if="!total" compacto texto="Elenco não disponível." />
    <template v-else>
      <div class="bloco-elenco">
        <CabecalhoSecao id="titulo-elenco" titulo="Elenco" :total="total" :setas="false">
          <template #icone><span class="cabecalho-secao-icone" aria-hidden="true"><IconeApp nome="pessoa" /></span></template>
          <template #acao>
            <RouterLink class="cabecalho-secao-link" :to="rotaCompleto">Ver elenco completo</RouterLink>
          </template>
        </CabecalhoSecao>
        <TrilhoComSetas como-faixa rotulo="Elenco">
          <CartaoElencoRetrato
            v-for="p in carrossel"
            :key="p.id || `${p.nome}|${p.personagem}`"
            :pessoa="comFotoLocal(p)"
            :dubladores="dubladoresDe(p)"
            :episodios="midia.tipo === 'serie' ? Number(p.episodios) || 0 : 0"
            :pode-editar="podeEditar"
            :pode-sugerir="podeSugerir"
            @abrir="emit('abrir-ator', $event)"
            @ver-dubladores="emit('ver-dubladores', comFotoLocal(p))"
            @editar-dubladores="emit('editar-dubladores', $event)"
            @sugerir="emit('sugerir', $event)"
            @episodios="emit('episodios', p)"
          />
          <!-- o último card: o elenco completo (a lista de antes, com busca e filtros) -->
          <RouterLink class="ver-completo d-grid gap-sx radius-default" :to="rotaCompleto">
            <span class="ver-completo-quadro flex-center radius-default"><IconeApp nome="pessoa" /></span>
            <strong>Ver elenco completo →</strong>
            <small class="txt-color-muted">{{ plural(total, 'pessoa', 'pessoas') }}</small>
          </RouterLink>
        </TrilhoComSetas>
      </div>

      <div v-if="porDublador.length > 1" class="bloco-elenco">
        <CabecalhoSecao id="titulo-por-dublador" titulo="Por dublador" :total="porDublador.length" :setas="false">
          <template #icone><span class="cabecalho-secao-icone" aria-hidden="true"><IconeApp nome="microfone" /></span></template>
        </CabecalhoSecao>
        <ElencoPorDublador :grupos="porDublador" :titulo="midia.titulo" />
      </div>

      <div v-if="temVozes" class="bloco-elenco">
        <CabecalhoSecao id="titulo-vozes-adicionais" titulo="Vozes adicionais" :total="dublagens.vozesDe(midia.chave).length" :setas="false">
          <template #icone><span class="cabecalho-secao-icone" aria-hidden="true"><IconeApp nome="microfone" /></span></template>
        </CabecalhoSecao>
        <VozesAdicionais :chave="midia.chave" :obra="midia" :eh-admin="ehAdmin" estudio="" />
      </div>
    </template>
  </section>
</template>

<style scoped>
.ver-completo { align-content: start; color: var(--cream); text-decoration: none; font-size: 0.875rem; }
.ver-completo-quadro {
  aspect-ratio: 3 / 4;
  border: 1px dashed rgba(var(--gold-rgb), 0.45);
  background: rgba(var(--cream-rgb), 0.03);
  color: var(--gold);
  transition: border-color 0.2s, background 0.2s;
}
.ver-completo-quadro :deep(svg) { width: 32px; height: 32px; }
.ver-completo:hover .ver-completo-quadro, .ver-completo:focus-visible .ver-completo-quadro { border-color: var(--gold); background: rgba(var(--gold-rgb), 0.08); }
.ver-completo small { font-size: 0.75rem; }
</style>
