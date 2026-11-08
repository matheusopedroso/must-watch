<script setup>
/*
 * Aba "Por dublador" do Elenco (components/titulo/AbaElenco.vue): cada dublador do título uma vez,
 * com os personagens que fez ("Goku, Gohan e mais 2"). Leva para a página do dublador; "4 personagens"
 * abre o modal com cada personagem e o ator original (titulo/ModalPersonagensDoDublador.vue).
 * Usa a dublagem que a página já leu: nenhuma leitura a mais (as fotos do complemento, como no
 * resto do app, vêm do aparelho ou de 1 leitura por pessoa — stores/pessoas.js).
 * Regras em utils/elencoPorDublador.js.
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import CartaoPessoa from '@/components/CartaoPessoa.vue'
import IconeApp from '@/components/IconeApp.vue'
import { useJaAbriu } from '@/composables/useJaAbriu'
import { usePessoasStore } from '@/stores/pessoas'
import { textoDosPersonagens } from '@/utils/elencoPorDublador'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { plural } from '@/utils/midia'
import { rotaPessoa } from '@/utils/rotasPessoa'

const ModalPersonagensDoDublador = defineAsyncComponent(() => import('@/components/titulo/ModalPersonagensDoDublador.vue'))

const props = defineProps({
  grupos: { type: Array, default: () => [] }, // elencoPorDublador(…)
  titulo: { type: String, default: '' },     // a obra (no modal dos personagens)
})

const router = useRouter()
const pessoasStore = usePessoasStore()

const cartoes = computed(() => props.grupos.map((g) => ({
  ...g,
  cartao: {
    id: g.dublador.id || g.dublador.local,
    nome: g.dublador.nome,
    foto: pessoasStore.fotoFinal(idDaPessoa(g.dublador), g.dublador.foto),
    personagem: textoDosPersonagens(g.personagens),
  },
})))

watch(() => props.grupos.map((g) => idDaPessoa(g.dublador)).filter(Boolean), (ids) => { if (ids.length) pessoasStore.carregarVarios(ids) }, { immediate: true })

const abrir = (g) => {
  const destino = g.dublador.id ? rotaPessoa(g.dublador.id) : rotaPessoa(g.dublador.local, { nome: g.dublador.nome })
  if (destino) router.push(destino)
}

/* "4 personagens": o modal com cada personagem e o ator original */
const vendo = ref(null)
const aberto = ref(false)
const montar = useJaAbriu(aberto)
function verPersonagens(g) {
  vendo.value = g
  aberto.value = true
}
function abrirAtor(p) {
  const destino = p.atorId ? rotaPessoa(p.atorId) : null
  if (!destino) return
  aberto.value = false
  router.push(destino)
}
function abrirDublador() {
  aberto.value = false
  if (vendo.value) abrir(vendo.value)
}
</script>

<template>
  <div class="d-grid gap-sx">
    <CartaoPessoa v-for="g in cartoes" :key="g.chave" :pessoa="g.cartao" @abrir="abrir(g)">
      <template v-if="g.personagens.length > 1" #acoes>
        <button
          class="acao-contagem"
          type="button"
          :title="`Ver os ${plural(g.personagens.length, 'personagem', 'personagens')}`"
          :aria-label="`Ver os ${g.personagens.length} personagens de ${g.dublador.nome}`"
          @click.stop="verPersonagens(g)"
        >
          <IconeApp nome="pessoa" />
          <span class="acao-contagem-qtd" aria-hidden="true">{{ g.personagens.length }}</span>
        </button>
      </template>
    </CartaoPessoa>
  </div>
  <ModalPersonagensDoDublador
    v-if="montar"
    :aberto="aberto"
    :grupo="vendo"
    :titulo="titulo"
    @fechar="aberto = false"
    @abrir-ator="abrirAtor"
    @abrir-dublador="abrirDublador"
  />
</template>
