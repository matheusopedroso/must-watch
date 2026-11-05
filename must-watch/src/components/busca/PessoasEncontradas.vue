<script setup>
/*
 * Pessoas na Busca (dubladores, atores ou diretores): uma faixa de cartões no formato dos
 * pôsteres — foto em retrato, nome e uma linha de detalhe —, com o mesmo "acender" dos cartões
 * de título (assets/components/_cartao-vivo.scss). Tocar abre a página da pessoa.
 * Os cartões vêm prontos de utils/busca.js:
 *   { chave, foto, icone, nome, detalhe, destino }   (destino: rota do vue-router ou null)
 */
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import AvatarVoz from '@/components/AvatarVoz.vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import { imagem } from '@/services/tmdb/imagens'
import { fotoOk, marcarFotoQuebrada } from '@/utils/fotosQuebradas'

defineProps({
  itens: { type: Array, required: true },
  rotulo: { type: String, default: 'Pessoas' },
})
</script>

<template>
  <div class="pessoas">
    <TrilhoComSetas largura="148px" largura-movel="120px" espaco="16px" espaco-movel="8px" :rotulo="rotulo">
      <component
        :is="item.destino ? RouterLink : 'div'"
        v-for="item in itens"
        :key="item.chave"
        :to="item.destino || undefined"
        class="pessoa cartao-vivo d-grid gap-sx"
      >
        <span class="retrato capa-viva radius-default">
          <img referrerpolicy="no-referrer" v-if="fotoOk(item.foto)" v-surgir :src="imagem(item.foto, 'm')" :alt="`Foto de ${item.nome}`" loading="lazy" @error="marcarFotoQuebrada(item.foto)" />
          <span v-else-if="item.icone" class="sem-foto flex-center" aria-hidden="true"><IconeApp :nome="item.icone" /></span>
          <AvatarVoz v-else :nome="item.nome" />
        </span>
        <span class="d-grid">
          <strong class="nome nome-vivo">{{ item.nome }}</strong>
          <small v-if="item.detalhe" class="detalhe txt-color-muted">{{ item.detalhe }}</small>
        </span>
      </component>
    </TrilhoComSetas>
  </div>
</template>

<style scoped>
/* a mesma largura da grade de títulos logo acima (GradeMidias) */
.pessoas { max-width: calc(var(--largura-conteudo) + 2 * var(--margem-lateral)); margin: 0 auto; padding: 0 var(--margem-lateral); }
.pessoa { min-width: 0; align-self: start; align-content: start; color: var(--cream); text-decoration: none; }
.retrato {
  position: relative; display: block; overflow: hidden; aspect-ratio: 2 / 3;
  background: var(--ink-2); box-shadow: 0 14px 34px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(var(--cream-rgb), 0.07);
}
.retrato img { display: block; width: 100%; height: 100%; object-fit: cover; }
.sem-foto { width: 100%; height: 100%; }
.sem-foto :deep(svg) {
  width: 36%; height: 36%; fill: none; stroke: var(--muted); stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round;
}
.nome {
  overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  font-family: var(--ui); font-size: 0.8125rem; font-weight: 700; line-height: 1.3;
}
.detalhe {
  overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  margin-top: 4px; font-size: var(--texto-min); line-height: 1.35;
}
@media (max-width: 560px) {
  .pessoas { padding: 0 8px; }
  .nome { font-size: 0.7812rem; }
}
</style>
