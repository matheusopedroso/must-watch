<script setup>
/*
 * O topo das telas de conteúdo (Listas, Perfil → Filmes/Séries, Descobrir): título grande e
 * resumo à esquerda, o que o slot `direita` trouxer (as abas, quase sempre) à direita, na largura
 * do conteúdo. Embaixo dele costuma vir a BarraFiltros.
 *
 *   <TopoPagina titulo="Listas" :resumo="subtitulo">
 *     <template #voltar><BotaoVoltar … /></template>     ← opcional, acima do título
 *     <template #direita><Abas … direita /></template>
 *   </TopoPagina>
 *
 * `resumo`: a linha curta em maiúsculas ("26 séries · 20 concluídas").
 * `descricao`: uma frase normal, opcional, para explicar o que a tela mostra.
 * No celular as abas descem para baixo do título, começando à esquerda.
 * `arte` (ligada por padrão): o banner das telas que não têm imagem própria no topo
 * (components/ArteTopo.vue). `:arte="false"` desliga.
 */
import ArteTopo from '@/components/ArteTopo.vue'

defineProps({
  titulo: { type: String, required: true },
  resumo: { type: String, default: '' },
  descricao: { type: String, default: '' },
  arte: { type: Boolean, default: true },
})
</script>

<template>
  <header class="topo-pagina d-grid align-end gap-default" :class="{ 'com-arte': arte }">
    <ArteTopo v-if="arte" />
    <div class="textos d-grid gap-sx">
      <slot name="voltar" />
      <h1 class="titulo titulo-pagina m-0">{{ titulo }}</h1>
      <p v-if="resumo" class="resumo m-0">{{ resumo }}</p>
      <p v-if="descricao" class="descricao m-0 txt-color-muted">{{ descricao }}</p>
    </div>
    <div v-if="$slots.direita" class="direita">
      <slot name="direita" />
    </div>
  </header>
</template>

<style scoped>
.topo-pagina {
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 0 auto 24px;
  padding-top: 24px;
  grid-template-columns: auto minmax(0, 1fr);
}
/* cada linha do tamanho do próprio conteúdo: sem isto o "‹ Perfil" esticava até a largura do título */
.textos { justify-items: start; }
.titulo { font-family: var(--display); font-size: clamp(2rem, 5vw, 3.5rem); font-weight: 600; line-height: 1.05; }
.resumo { color: var(--muted); font-size: 0.75rem; letter-spacing: 0.14em; text-transform: uppercase; }
.descricao { max-width: 640px; font-size: 0.8125rem; line-height: 1.5; }
.direita { min-width: 0; }
/* com arte: o topo vira banner (mais alto, com respiro embaixo); a arte vai atrás (ArteTopo) */
.topo-pagina.com-arte { position: relative; isolation: isolate; padding: 56px 0 40px; margin-bottom: 32px; }
@media (max-width: 760px) {
  .topo-pagina { grid-template-columns: minmax(0, 1fr); padding-top: 16px; }
  /* celular: o banner encosta no conteúdo (com 32 + 32 embaixo sobrava um vão antes da busca/cartões) */
  .topo-pagina.com-arte { padding: 40px 0 16px; margin-bottom: 16px; }
  .direita :deep(.a-direita .abas-trilho) { justify-content: flex-start; }
}
</style>
