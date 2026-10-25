<script setup>
/*
 * Retrato em pé de uma pessoa nas faixas da página da pessoa ("Quem mais dublou", "Vozes no
 * Brasil"): a foto 3:4, com o número de vezes no canto de cima ("3 títulos") e, embaixo, o nome e
 * o primeiro título. O mesmo formato dos dubladores na página do título (DubladoresDestaque.vue).
 * É um botão: quem usa abre o modal com as obras (ModalVozObras).
 */
import IconeApp from '@/components/IconeApp.vue'
import { imagem } from '@/services/tmdb/imagens'
import { fotoOk, marcarFotoQuebrada } from '@/utils/fotosQuebradas'
import { plural } from '@/utils/midia'

defineProps({
  nome: { type: String, required: true },
  foto: { type: String, default: '' },
  total: { type: Number, default: 0 }, // em quantos títulos
  resumo: { type: String, default: '' }, // o primeiro título, na linha de baixo
})
</script>

<template>
  <button class="retrato-voz d-grid gap-sx p-0" type="button" :aria-label="`${nome}: ${plural(total, 'título', 'títulos')}`">
    <span class="foto radius-default">
      <img v-if="fotoOk(foto)" :src="imagem(foto, 'c')" alt="" loading="lazy" @error="marcarFotoQuebrada(foto)" />
      <IconeApp v-else nome="pessoa" />
      <span v-if="total" class="vezes radius-pilula">{{ plural(total, 'título', 'títulos') }}</span>
    </span>
    <strong class="nome">{{ nome }}</strong>
    <small v-if="resumo" class="resumo">{{ resumo }}</small>
  </button>
</template>

<style scoped>
.retrato-voz {
  align-content: start;
  width: 100%;
  border: 0;
  background: none;
  color: var(--cream);
  font-family: var(--ui);
  text-align: left;
  cursor: pointer;
}
.foto {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 3 / 4;
  overflow: hidden;
  border: 1px solid rgba(244, 237, 224, 0.12);
  background: var(--ink-2);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
  transition: border-color 0.2s, transform 0.2s;
}
.foto img { width: 100%; height: 100%; object-fit: cover; object-position: center 20%; }
.foto svg { width: 40%; height: 40%; fill: none; stroke: var(--muted); stroke-width: 1.4; }
.retrato-voz:hover .foto,
.retrato-voz:focus-visible .foto { border-color: var(--gold); transform: translateY(-2px); }
.retrato-voz:focus-visible { outline: none; }
/* quantas vezes, no canto de cima */
.vezes {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 4px 8px;
  background: rgba(10, 8, 5, 0.82);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  color: var(--gold);
  font-size: 11px;
  font-weight: 800;
  white-space: nowrap;
}
.nome, .resumo { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nome { font-size: 13px; line-height: 1.3; }
.resumo { margin-top: -4px; color: var(--muted); font-size: 12px; }
</style>
