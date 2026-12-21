<script setup>
/*
 * Uma linha de título começado no Stremio/Nuvio: pôster, nome (abre a página do título), o detalhe
 * (ano ou T1E3) e quando foi aberto. Os botões vêm de quem usa (slot): a Início pergunta "Terminei /
 * Ainda não" (TerminouFora.vue); a página Começados oferece "Terminei / Tirar da lista" (ComecadosView.vue).
 */
import { RouterLink } from 'vue-router'
import { imagem } from '@/services/tmdb/imagens'
import { detalheDoComecado, nomeDoApp } from '@/utils/comecadosFora'
import { tempoRelativo } from '@/utils/midia'

defineProps({ item: { type: Object, required: true } })
</script>

<template>
  <article class="item-comecado d-flex align-center flex-wrap gap-default p-sx radius-default">
    <img v-if="item.poster" class="item-comecado-poster radius-sx" :src="imagem(item.poster, 'p')" :alt="`Pôster de ${item.titulo}`" width="40" height="60" loading="lazy" />
    <div class="item-comecado-textos">
      <RouterLink class="item-comecado-titulo d-block txt-size-smaller txt-weight-bold" :to="{ name: 'detalhes', params: { tipo: item.tipo, id: item.id } }">{{ item.titulo }}</RouterLink>
      <span class="txt-size-sx txt-color-muted">
        {{ detalheDoComecado(item) }} · aberto no {{ nomeDoApp(item.app) }} {{ tempoRelativo(item.quando) }}
      </span>
    </div>
    <div class="item-comecado-acoes d-flex align-center gap-sx"><slot /></div>
  </article>
</template>

<style scoped>
.item-comecado {
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.03);
}
.item-comecado-poster { flex: 0 0 40px; width: 40px; height: 60px; object-fit: cover; background: var(--ink-2); }
.item-comecado-textos { flex: 1 1 160px; min-width: 0; }
.item-comecado-titulo { overflow: hidden; color: var(--cream); text-decoration: none; text-overflow: ellipsis; white-space: nowrap; }
.item-comecado-titulo:hover { text-decoration: underline; }
/* celular: os botões descem e dividem a largura */
@media (max-width: 560px) {
  .item-comecado-acoes { flex: 1 1 100%; }
  .item-comecado-acoes :slotted(:is(.btn-principal, .btn-secundario)) { flex: 1 1 0; justify-content: center; }
}
</style>
