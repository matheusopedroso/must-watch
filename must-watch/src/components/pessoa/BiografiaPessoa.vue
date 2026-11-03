<script setup>
/*
 * A biografia no topo da página da pessoa (PessoaView), embaixo dos dados: recolhida em quatro
 * linhas, com "Mostrar mais" quando passa disso (~320 caracteres). Texto de fonte aberta (Wikipédia,
 * Dublagem Wiki: CC BY-SA) leva o crédito junto. O estilo do texto é o da sinopse dos banners
 * (assets/components/_hero-banner.scss), com os parágrafos preservados.
 */
import { computed, ref, watch } from 'vue'
import { WIKI_BASE, WIKI_NOME } from '@/utils/fontes'

const props = defineProps({
  pessoa: { type: Object, required: true }, // { nome, biografia, origemBiografia }
})
const LIMITE = 320

const aberta = ref(false)
watch(() => props.pessoa.biografia, () => { aberta.value = false })
const longa = computed(() => (props.pessoa.biografia?.length || 0) > LIMITE)
const credito = computed(() => {
  const nome = encodeURIComponent(props.pessoa.nome || '')
  if (props.pessoa.origemBiografia === 'wikipedia') return { nome: 'Wikipédia', url: `https://pt.wikipedia.org/w/index.php?search=${nome}` }
  if (props.pessoa.origemBiografia === 'wiki') return { nome: WIKI_NOME, url: `${WIKI_BASE}/wiki/Special:Search?query=${nome}` }
  return null
})
</script>

<template>
  <div v-if="pessoa.biografia" class="biografia-pessoa">
    <p id="biografia-pessoa" class="banner-sinopse biografia m-0" :class="{ aberta: aberta || !longa }">{{ pessoa.biografia }}</p>
    <div class="d-flex flex-wrap align-center gap-default m-t-sx">
      <button
        v-if="longa"
        class="banner-ler-mais m-0"
        type="button"
        aria-controls="biografia-pessoa"
        :aria-expanded="aberta"
        @click="aberta = !aberta"
      >{{ aberta ? 'Mostrar menos' : 'Mostrar mais' }}</button>
      <!-- texto de fonte aberta (CC BY-SA): o crédito vai junto -->
      <small v-if="credito" class="credito">
        Biografia: <a class="alvo-toque-texto" :href="credito.url" target="_blank" rel="noopener">{{ credito.nome }}</a> (CC BY-SA)
      </small>
    </div>
  </div>
</template>

<style scoped>
.biografia-pessoa { margin-bottom: 16px; }
/* quatro linhas (a sinopse dos banners tem três) e os parágrafos da biografia preservados */
.biografia { max-width: 760px; -webkit-line-clamp: 4; white-space: pre-line; }
.credito { color: var(--muted); font-size: var(--texto-min); }
/* o topo da pessoa é alinhado à esquerda também no celular (o dos banners de título é centralizado) */
@media (max-width: 560px) {
  .biografia { margin-inline: 0; text-align: left; }
  .biografia-pessoa .banner-ler-mais { display: inline; margin: 0; }
}
.credito a { color: var(--gold); }
</style>
