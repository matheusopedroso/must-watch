<script setup>
/*
 * Ajustes → "Meus streamings": quais serviços a pessoa assina (abre o ModalStreamings) e o filtro
 * "Só nos meus streamings" (o mesmo chip da Início e do Descobrir). Abre direto o modal com
 * /ajustes?abrir=streamings (o chip leva para cá quando ainda não há serviço marcado).
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CartaoAjuste from './CartaoAjuste.vue'
import ModalStreamings from './ModalStreamings.vue'
import { imagem, listaProvedores } from '@/services/tmdb'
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
    descricao="Os serviços que você assina aparecem primeiro em “onde assistir”. Com o filtro ligado, as sugestões da Início ficam só neles."
  >
    <template #icone>
      <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8M12 17v4" /></svg>
    </template>

    <div v-if="marcados.length" class="streamings-logos d-flex flex-wrap gap-sx m-b-default">
      <img v-for="p in marcados" :key="p.id" :src="imagem(p.logo, 'p')" :alt="p.nome" :title="p.nome" class="radius-sx" />
    </div>
    <div class="aj-acoes">
      <button class="btn secondary radius-md medium full-width" type="button" @click="aberto = true">
        {{ ids.length ? 'Mudar serviços' : 'Escolher serviços' }}
      </button>
      <button
        v-if="ids.length"
        class="btn radius-md medium full-width"
        :class="config.filtros.streamingAtivo ? 'primary' : 'secondary'"
        type="button"
        :aria-pressed="config.filtros.streamingAtivo"
        @click="config.filtros.streamingAtivo = !config.filtros.streamingAtivo"
      >
        {{ config.filtros.streamingAtivo ? 'Só nos meus streamings ✓' : 'Filtrar sugestões pelos meus streamings' }}
      </button>
    </div>
  </CartaoAjuste>
  <ModalStreamings :aberto="aberto" @fechar="aberto = false" />
</template>

<style scoped>
.streamings-logos img { width: 32px; height: 32px; object-fit: cover; box-shadow: 0 0 0 1px rgba(244, 237, 224, 0.1); }
</style>
