<script setup>
/*
 * /compartilhado — destino do "Compartilhar → Must Watch" de outros apps (Web Share Target,
 * vite.config.js → share_target: ?titulo=&texto=&link=). Link do IMDb/TMDB abre o título; o resto
 * vira busca (utils/compartilhado.js). Sempre com replace: voltar não cai de novo aqui.
 */
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { lerCompartilhado } from '@/utils/compartilhado'

const route = useRoute()
const router = useRouter()
const nadaUtil = ref(false)

const texto = (v) => (typeof v === 'string' ? v : '')

onMounted(async () => {
  const lido = lerCompartilhado({ titulo: texto(route.query.titulo), texto: texto(route.query.texto), link: texto(route.query.link) })
  if (!lido) { nadaUtil.value = true; return }
  if (lido.codigo) {
    try {
      const { acharPorCodigo } = await import('@/services/tmdb/busca')
      const [midia] = await acharPorCodigo(lido.codigo)
      if (midia) return router.replace({ name: 'detalhes', params: { tipo: midia.tipo, id: midia.id } })
    } catch { /* cai na busca */ }
    return router.replace({ name: 'busca', query: { q: lido.codigo.codigo || String(lido.codigo.id) } })
  }
  return router.replace({ name: 'busca', query: { q: lido.busca } })
})
</script>

<template>
  <EstadoVazio
    v-if="nadaUtil"
    titulo="Não achei um título aqui"
    texto="Compartilhe o link de um filme ou série (IMDb, TMDB, Letterboxd, JustWatch) ou o nome dele."
  />
  <p v-else class="abrindo d-flex align-center justify-center gap-sx txt-color-muted" role="status">
    <span class="giro" aria-hidden="true" />Procurando o título…
  </p>
</template>

<style scoped>
.abrindo { min-height: 50vh; font-size: 0.8125rem; }
</style>
