<script setup>
/*
 * Bloco "Onde assistir": streamings do título + "Ver opções" (busca no JustWatch).
 * Usado na página do título e na do episódio (com os streamings da série).
 * Filme do acervo em domínio público (utils/dominioPublico.js): o "Assistir grátis aqui" vem
 * primeiro, tocado no player do App.
 */
import { computed } from 'vue'
import ProvedoresLista from '@/components/ProvedoresLista.vue'
import { useClassicos } from '@/composables/useClassicos'
import { filmeDoAcervo } from '@/utils/dominioPublico'

const props = defineProps({
  provedores: { type: Object, default: null },
  titulo: { type: String, default: '' }, // nome do filme/série, para a busca do "Ver opções"
  chave: { type: String, default: '' }, // "filme:653": mostra o "Assistir grátis aqui" se for do acervo
})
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
    <ProvedoresLista v-else :provedores="provedores" />
    <a class="btn primary-line full-width" :href="linkJustWatch" target="_blank" rel="noopener">
      Ver opções
    </a>
  </aside>
</template>

<style scoped>
.onde-assistir {
  padding: 16px; border-radius: 18px;
  background: rgba(244, 237, 224, 0.035); border: 1px solid rgba(244, 237, 224, 0.08);
}
.kicker { margin-bottom: 16px; color: var(--muted); font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase; }

.nota-classico { color: var(--muted); font-size: 12px; text-align: center; }
.largura-total { width: 100%; justify-content: center; margin-top: 4px; }
</style>
