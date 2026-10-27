<script setup>
/*
 * Aba "Por dublador" do Elenco (components/titulo/AbaElenco.vue): cada dublador do título uma vez,
 * com os personagens que fez ("Goku, Gohan e mais 2"). Leva para a página do dublador.
 * Usa a dublagem que a página já leu: nenhuma leitura a mais (as fotos do complemento, como no
 * resto do app, vêm do aparelho ou de 1 leitura por pessoa — stores/pessoas.js).
 * Regras em utils/elencoPorDublador.js.
 */
import { computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import CartaoPessoa from '@/components/CartaoPessoa.vue'
import { usePessoasStore } from '@/stores/pessoas'
import { textoDosPersonagens } from '@/utils/elencoPorDublador'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { plural } from '@/utils/midia'
import { rotaPessoa } from '@/utils/rotasPessoa'

const props = defineProps({
  grupos: { type: Array, default: () => [] }, // elencoPorDublador(…)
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
</script>

<template>
  <div class="d-grid gap-sx">
    <CartaoPessoa v-for="g in cartoes" :key="g.chave" :pessoa="g.cartao" @abrir="abrir(g)">
      <template v-if="g.personagens.length > 1" #extra>
        <span class="pessoa-extra">{{ plural(g.personagens.length, 'personagem', 'personagens') }}</span>
      </template>
    </CartaoPessoa>
  </div>
</template>
