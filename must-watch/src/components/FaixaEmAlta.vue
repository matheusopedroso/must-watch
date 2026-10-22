<script setup>
/*
 * Início: "Em alta, com a voz de…" — os atores em alta na semana (TMDB) e quem dá voz a eles no
 * Brasil (functions/atoresEmAlta.js, todo dia). Tocar no ator abre a página dele, com as vozes.
 * Custo: 1 leitura por aparelho por dia (indices/atoresEmAlta). Sem o documento, não aparece.
 */
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { irPara, rotaPessoa } from '@/utils/rotasPessoa'
import FaixaTitulos from './FaixaTitulos.vue'
import { carregarAtoresEmAltaFirebase } from '@/services/firebase/indices'

const router = useRouter()
const atores = ref([])
const carregando = ref(true)
onMounted(async () => {
  try { atores.value = await carregarAtoresEmAltaFirebase() } catch { atores.value = [] } finally { carregando.value = false }
})

// "Voz de Fulano" (a que mais dublou) e "+1" quando há outra; a foto em h632 (retrato do TMDB)
const vozesEmTexto = (vozes) => `Voz de ${vozes[0]?.nome || ''}${vozes.length > 1 ? ` +${vozes.length - 1}` : ''}`
const itens = computed(() => atores.value.map((a) => ({
  chave: `ator:${a.id}`,
  id: a.id,
  titulo: a.nome,
  imagem: a.foto ? `https://image.tmdb.org/t/p/h632${a.foto}` : null,
  info: vozesEmTexto(a.vozes),
})))
const abrir = (item) => irPara(router, rotaPessoa(item?.id))
</script>

<template>
  <FaixaTitulos
    id="atores-em-alta"
    secao-inicio="emAlta"
    titulo="Em alta, com a voz de…"
    icone="★"
    :itens="itens"
    :carregando="carregando"
    rotulo="Atores em alta na semana e quem dá voz a eles no Brasil"
    @abrir="abrir"
  />
</template>
