<script setup>
/*
 * Bloco "Onde assistir": streamings do título + "Ver opções" (busca no JustWatch).
 * Quem tem acesso ao beta ganha os links diretos (OpcoesStreaming.vue, pela Streaming Availability):
 * cada streaming abre o título no app dele, com preço, dublagem e saída do catálogo. Enquanto não
 * chega (ou sem dados), ficam os logos do TMDB, como antes.
 * Usado na página do título e na do episódio (com os streamings da série).
 * Filme do acervo em domínio público (utils/dominioPublico.js): o "Assistir grátis aqui" vem
 * primeiro, tocado no player do App.
 */
import { computed, ref, watch } from 'vue'
import ProvedoresLista from '@/components/ProvedoresLista.vue'
import OpcoesStreaming from '@/components/OpcoesStreaming.vue'
import { useContaStore } from '@/stores/conta'
import { buscarLinksDeStreaming } from '@/repositorios/streamingLinks'
import { useClassicos } from '@/composables/useClassicos'
import { filmeDoAcervo } from '@/utils/dominioPublico'

const props = defineProps({
  provedores: { type: Object, default: null },
  titulo: { type: String, default: '' }, // nome do filme/série, para a busca do "Ver opções"
  chave: { type: String, default: '' }, // "filme:653": mostra o "Assistir grátis aqui" se for do acervo
  // filme ou série + id do TMDB: os links diretos (no episódio, os da série)
  tipo: { type: String, default: '' },
  id: { type: [Number, String], default: null },
})
const conta = useContaStore()
const opcoes = ref(null)
watch(() => [conta.acesso, props.tipo, props.id], async ([acesso, tipo, id]) => {
  opcoes.value = null
  if (!acesso || !['filme', 'serie'].includes(tipo) || !id) return
  try {
    const lista = await buscarLinksDeStreaming(tipo, id)
    if (props.tipo === tipo && String(props.id) === String(id)) opcoes.value = lista
  } catch { /* sem links: ficam os logos */ }
}, { immediate: true })
const { legendaDe, assistir: assistirClassico } = useClassicos()
const classico = computed(() => filmeDoAcervo(props.chave))
const legendado = computed(() => Boolean(classico.value?.video && legendaDe(classico.value)))
const assistir = () => assistirClassico({ chave: props.chave, titulo: props.titulo })

const linkJustWatch = computed(() => `https://www.justwatch.com/br/busca?q=${encodeURIComponent(props.titulo)}`)
</script>

<template>
  <aside class="onde-assistir">
    <div class="kicker">Onde assistir</div>
    <template v-if="classico">
      <button class="btn primary radius-md full-width" type="button" @click="assistir">Assistir grátis aqui</button>
      <p class="nota-classico m-t-sx m-b-default">Domínio público, sem anúncios, pelo Internet Archive · {{ legendado ? 'legendado em português' : 'áudio original' }}</p>
    </template>
    <OpcoesStreaming v-else-if="opcoes?.length" :opcoes="opcoes" />
    <ProvedoresLista v-else :provedores="provedores" />
    <a class="btn primary-line full-width" :href="linkJustWatch" target="_blank" rel="noopener">
      Ver opções
    </a>
  </aside>
</template>

<style scoped>
.onde-assistir {
  padding: 16px; border-radius: var(--raio);
  background: rgba(var(--cream-rgb), 0.035); border: 1px solid rgba(var(--cream-rgb), 0.08);
}
.kicker { margin-bottom: 16px; color: var(--muted); font-size: var(--texto-min); letter-spacing: 0.18em; text-transform: uppercase; }

.nota-classico { color: var(--muted); font-size: 12px; text-align: center; }
.largura-total { width: 100%; justify-content: center; margin-top: 4px; }
</style>
