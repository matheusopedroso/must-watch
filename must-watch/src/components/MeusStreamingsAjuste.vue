<script setup>
/*
 * Ajustes → "Meus streamings": quais serviços a pessoa assina (abre o ModalStreamings) e o filtro
 * "Só nos meus streamings" (o mesmo chip da Início e do Descobrir). Abre direto o modal com
 * /ajustes?aba=conteudo&abrir=streamings (o chip leva para cá quando ainda não há serviço marcado).
 */
import IconeApp from '@/components/IconeApp.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CartaoAjuste from './CartaoAjuste.vue'
import Interruptor from './Interruptor.vue'
import ModalStreamings from './ModalStreamings.vue'
import { imagem } from '@/services/tmdb/imagens'
import { listaProvedores } from '@/services/tmdb/listas'
import { analisarProvedor } from '@/utils/provedores'
import { useConfigStore } from '@/stores/config'
import { plural } from '@/utils/midia'

const route = useRoute()
const router = useRouter()
const config = useConfigStore()
const aberto = ref(false)
const provedores = ref(new Map()) // id -> { nome, logo }

const ids = computed(() => config.filtros.streamingSelecionados || [])
const marcados = computed(() => ids.value.map((id) => ({ id, ...provedores.value.get(id) })).filter((p) => p.logo))

async function carregarNomes() {
  if (!ids.value.length || ids.value.every((id) => provedores.value.has(id))) return
  const [filmes, series] = await Promise.all([listaProvedores('filme'), listaProvedores('serie')])
  const mapa = new Map()
  for (const p of [...filmes, ...series]) if (!mapa.has(p.id)) mapa.set(p.id, { nome: analisarProvedor(p.nome).nome, logo: p.logo })
  provedores.value = mapa
}
watch(ids, carregarNomes, { immediate: true })

// /ajustes?abrir=streamings: abre o modal e limpa o endereço (voltar não reabre)
onMounted(() => {
  if (route.query.abrir === 'streamings') {
    aberto.value = true
    const { abrir, ...resto } = route.query
    router.replace({ query: resto })
  }
})
</script>

<template>
  <CartaoAjuste
    id="streamings"
    titulo="Meus streamings"
    :selo="ids.length ? plural(ids.length, 'serviço', 'serviços') : 'Nenhum'"
    :ligado="Boolean(ids.length)"
    descricao="Os serviços que você assina aparecem primeiro em “onde assistir”."
  >
    <template #icone>
      <IconeApp nome="tela" />
    </template>

    <template #acao>
      <button class="btn-secundario pequeno" type="button" @click="aberto = true">
        {{ ids.length ? 'Mudar' : 'Escolher' }}
      </button>
    </template>

    <div v-if="marcados.length" class="streamings-logos d-flex flex-wrap gap-sx">
      <img loading="lazy" v-for="p in marcados" :key="p.id" :src="imagem(p.logo, 'p')" :alt="p.nome" :title="p.nome" class="radius-sx" />
    </div>
    <!-- o filtro é preferência: chave liga/desliga (o mesmo chip da Início e do Descobrir) -->
    <div v-if="ids.length" class="aj-info">
      <span>Sugestões só nos meus streamings</span>
      <Interruptor v-model="config.filtros.streamingAtivo" rotulo="Sugestões só nos meus streamings" />
    </div>
  </CartaoAjuste>
  <ModalStreamings :aberto="aberto" @fechar="aberto = false" />
</template>

<style scoped>
.streamings-logos img { width: 32px; height: 32px; object-fit: cover; box-shadow: 0 0 0 1px rgba(var(--cream-rgb), 0.1); }
</style>
