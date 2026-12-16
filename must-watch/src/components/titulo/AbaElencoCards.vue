<script setup>
/*
 * Os destaques do elenco em CARDS, no topo da aba Elenco (15/12/2026; desde 16/12, a pedido do dono, com a lista de
 * sempre logo abaixo — AbaElenco.vue: os estúdios, as categorias, a busca, as ações do admin; DetalhesView monta as
 * duas): um carrossel com os 20 primeiros (titulo/CartaoElencoRetrato.vue: a foto em pé, a fotinha do dublador).
 * Sem leitura nova: o elenco e a dublagem que a página já carregou (só a foto do cadastro dos 20, como a aba fazia).
 */
import { computed, ref, watch } from 'vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import CabecalhoSecao from '@/components/CabecalhoSecao.vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import IconeApp from '@/components/IconeApp.vue'
import CartaoElencoRetrato from '@/components/titulo/CartaoElencoRetrato.vue'
import { useElencoDoTitulo } from '@/composables/useElencoDoTitulo'
import { usePessoasStore } from '@/stores/pessoas'
import { buscarNomesLatinos } from '@/services/nomesLatinos'
import { elencoDoCarrossel } from '@/utils/elencoDoCarrossel'
import { plural } from '@/utils/numeros'


const props = defineProps({
  midia: { type: Object, required: true },
  ehAdmin: { type: Boolean, default: false },
  podeEditar: { type: Boolean, default: false },
  podeSugerir: { type: Boolean, default: false },
})
const emit = defineEmits(['abrir-ator', 'ver-dubladores', 'editar-dubladores', 'sugerir', 'episodios'])

const pessoasStore = usePessoasStore()
const { todoPrincipal, todoSecundario, dubladoresDe, comFotoLocal } = useElencoDoTitulo(() => props.midia)

const total = computed(() => todoPrincipal.value.length + todoSecundario.value.length)
const carrossel = computed(() => elencoDoCarrossel(todoPrincipal.value, todoSecundario.value, (p) => dubladoresDe(p).length > 0))

/*
 * O "⋮" do card (admin, editor e quem pode sugerir): adicionar/editar o dublador à mão (ou sugerir), como o
 * microfone da lista; e os atalhos do card (as vozes, os episódios, a página do ator). Um menu só para a aba.
 */
const comAcoes = computed(() => props.podeEditar || props.podeSugerir)
const doMenu = ref(null) // o ator do menu aberto
const opcoesDoMenu = computed(() => {
  const p = doMenu.value
  if (!p) return []
  const vozes = dubladoresDe(p).length
  return [
    props.podeEditar && { id: 'editar', icone: 'microfone', rotulo: vozes ? 'Editar os dubladores' : 'Adicionar dublador', descricao: 'Escolher à mão quem dubla este personagem' },
    !props.podeEditar && props.podeSugerir && { id: 'sugerir', icone: 'microfone', rotulo: 'Sugerir dublador', descricao: 'Mandar para a equipe conferir' },
    vozes && { id: 'vozes', icone: 'ouvir', rotulo: vozes > 1 ? 'Ver as vozes' : 'Ver a voz', descricao: dubladoresDe(p).map((d) => d.nome).join(', ') },
    props.midia.tipo === 'serie' && Number(p.episodios) > 0 && { id: 'episodios', icone: 'tela', rotulo: 'Ver os episódios', descricao: plural(Number(p.episodios), 'episódio', 'episódios') },
    p.id && !p.soNoApp && { id: 'ator', icone: 'pessoa', rotulo: 'Abrir a página do ator' },
  ].filter(Boolean)
})
function escolherNoMenu(id) {
  const p = doMenu.value
  doMenu.value = null
  if (!p) return
  if (id === 'editar') emit('editar-dubladores', comFotoLocal(p))
  else if (id === 'sugerir') emit('sugerir', comFotoLocal(p))
  else if (id === 'vozes') emit('ver-dubladores', comFotoLocal(p))
  else if (id === 'episodios') emit('episodios', p)
  else if (id === 'ator') emit('abrir-ator', comFotoLocal(p))
}

// a foto do cadastro (quem não tem no TMDB) e o nome latino dos 20 que aparecem: como a aba fazia
watch(carrossel, (lista) => {
  const ids = lista.map((p) => p.id).filter(Boolean)
  if (ids.length) pessoasStore.carregarVarios(ids)
  buscarNomesLatinos(lista)
}, { immediate: true })
</script>

<template>
  <section class="painel d-grid gap-md m-b-md" aria-label="Destaques do elenco">
    <EstadoVazio v-if="!total" compacto texto="Elenco não disponível." />
    <template v-else>
      <div class="bloco-elenco">
        <CabecalhoSecao id="titulo-elenco" titulo="Destaques do elenco" :setas="false">
          <template #icone><span class="cabecalho-secao-icone" aria-hidden="true"><IconeApp nome="pessoa" /></span></template>
        </CabecalhoSecao>
        <TrilhoComSetas como-faixa rotulo="Elenco">
          <CartaoElencoRetrato
            v-for="p in carrossel"
            :key="p.id || `${p.nome}|${p.personagem}`"
            :pessoa="comFotoLocal(p)"
            :dubladores="dubladoresDe(p)"
            :episodios="midia.tipo === 'serie' ? Number(p.episodios) || 0 : 0"
            :com-acoes="comAcoes"
            @abrir="emit('abrir-ator', $event)"
            @ver-dubladores="emit('ver-dubladores', comFotoLocal(p))"
            @acoes="doMenu = p"
            @episodios="emit('episodios', p)"
          />
        </TrilhoComSetas>
      </div>

    </template>
  </section>
  <ModalAcoes
    :aberto="Boolean(doMenu)"
    :titulo="doMenu ? (doMenu.nomeLatino || doMenu.nome) : ''"
    :subtitulo="doMenu?.personagem || ''"
    :opcoes="opcoesDoMenu"
    @escolher="escolherNoMenu"
    @fechar="doMenu = null"
  />
</template>
