<script setup>
/*
 * Bloco "Onde assistir": streamings do título + "Ver opções" (busca no JustWatch).
 * Usado na página do título e na do episódio (com os streamings da série).
 */
import { computed } from 'vue'
import ProvedoresLista from '@/components/ProvedoresLista.vue'

const props = defineProps({
  provedores: { type: Object, default: null },
  titulo: { type: String, default: '' }, // nome do filme/série, para a busca do "Ver opções"
})

const linkJustWatch = computed(() => `https://www.justwatch.com/br/busca?q=${encodeURIComponent(props.titulo)}`)
</script>

<template>
  <aside class="onde-assistir">
    <div class="kicker">Onde assistir</div>
    <ProvedoresLista :provedores="provedores" />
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

.largura-total { width: 100%; justify-content: center; margin-top: 4px; }
</style>
