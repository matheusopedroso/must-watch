<script setup>
/*
 * Os rostos dos personagens que a pessoa dublou na obra, encavalados no canto do pôster (página do
 * dublador: a faixa "Títulos dublados" e a grade do "Ver tudo"). Até 3, o primeiro por cima; o nome
 * de todos vai na dica. As imagens são as da tabela da Dublagem Wiki, copiadas para o nosso Storage
 * (scripts/copiarFotosWiki.cjs). Quem usa posiciona (position: absolute no canto).
 *   personagens: [{ nome, imagem }] (utils/detalhesPessoa.js → personagensDoTitulo)
 */
import { computed, ref } from 'vue'
import { imagem } from '@/services/tmdb/imagens'

const props = defineProps({
  personagens: { type: Array, default: () => [] },
})
// a imagem que não carregou sai da pilha (sem o círculo vazio)
const falharam = ref(new Set())
const visiveis = computed(() => props.personagens.filter((p) => p?.imagem && !falharam.value.has(p.imagem)).slice(0, 3))
// "Gonbe, Seto e Nami"
const juntar = new Intl.ListFormat('pt-BR', { style: 'long', type: 'conjunction' })
const dica = computed(() => juntar.format(visiveis.value.map((p) => p.nome).filter(Boolean)))
const falhou = (imagem) => { falharam.value = new Set([...falharam.value, imagem]) }
</script>

<template>
  <span v-if="visiveis.length" class="pilha-personagens d-flex" :title="dica || null" role="img" :aria-label="dica ? `Personagens: ${dica}` : 'Personagens'">
    <img
      v-for="(p, i) in visiveis"
      :key="p.imagem"
      class="radius-full"
      :style="{ zIndex: visiveis.length - i }"
      :src="imagem(p.imagem)"
      alt=""
      loading="lazy"
      draggable="false"
      @error="falhou(p.imagem)"
    />
  </span>
</template>

<style scoped>
.pilha-personagens { pointer-events: auto; }
.pilha-personagens img {
  position: relative;
  width: 30px;
  height: 30px;
  object-fit: cover;
  border: 2px solid var(--ink);
  background: var(--ink-2);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
}
/* do tamanho do "D" do admin (30px), na mesma linha; encavalados: cada um entra 12px por baixo do anterior */
.pilha-personagens img + img { margin-left: -12px; }
@media (max-width: 560px) {
  .pilha-personagens img { width: 24px; height: 24px; }
  .pilha-personagens img + img { margin-left: -8px; }
}
</style>
