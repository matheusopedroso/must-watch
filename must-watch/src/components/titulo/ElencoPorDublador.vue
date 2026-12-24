<script setup>
/*
 * A grade da aba Dubladores do título (titulo/AbaDubladores.vue; antes, a aba "Por dublador" do Elenco): cada
 * dublador do título uma vez, no cartão em pé com a fotinha do ator (titulo/CartaoDubladorRetrato.vue). Leva para a
 * página do dublador; "Goku, Gohan e mais 2 ›" abre o modal com cada personagem e o ator original
 * (titulo/ModalPersonagensDoDublador.vue).
 * Usa a dublagem que a página já leu: nenhuma leitura a mais (as fotos do complemento, como no
 * resto do app, vêm do aparelho ou de 1 leitura por pessoa — stores/pessoas.js).
 * Regras em utils/elencoPorDublador.js.
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import CartaoDubladorRetrato from '@/components/titulo/CartaoDubladorRetrato.vue'
import { useJaAbriu } from '@/composables/useJaAbriu'
import { usePessoasStore } from '@/stores/pessoas'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { rotaPessoa } from '@/utils/rotasPessoa'

const ModalPersonagensDoDublador = defineAsyncComponent(() => import('@/components/titulo/ModalPersonagensDoDublador.vue'))

const props = defineProps({
  grupos: { type: Array, default: () => [] }, // elencoPorDublador(…)
  titulo: { type: String, default: '' },     // a obra (no modal dos personagens)
})

const router = useRouter()
const pessoasStore = usePessoasStore()

const cartoes = computed(() => props.grupos.map((g) => ({ ...g, foto: pessoasStore.fotoFinal(idDaPessoa(g.dublador), g.dublador.foto) })))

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
  <div class="grade-dubladores d-grid gap-default">
    <CartaoDubladorRetrato v-for="g in cartoes" :key="g.chave" :grupo="g" :foto="g.foto" @abrir="abrir" @personagens="verPersonagens" />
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

<style scoped>
/* cartões em pé, quantos couberem (no celular, 2 ou 3 por linha) */
/* menos dubladores por linha (eram até 3 no celular): cada cartão tem foto, nome, personagem e o ator embaixo */
.grade-dubladores { grid-template-columns: repeat(auto-fill, minmax(176px, 1fr)); gap: 24px 16px; }
@media (max-width: 560px) { .grade-dubladores { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px 16px; } }
</style>
