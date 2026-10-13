<script setup>
import IconeApp from '@/components/IconeApp.vue'
import { imagem } from '@/services/tmdb/imagens'
import FotoPessoa from '@/components/FotoPessoa.vue'

// Cartão das listas de dublagem: foto redonda (pessoa) ou pôster (título),
// nome, um detalhe à direita (ex.: "3 títulos") e um resumo numa linha.
// A raiz é um <button>: @click e title passam direto.
defineProps({
  nome: { type: String, required: true },
  detalhe: { type: String, default: '' },
  resumo: { type: String, default: '' },
  foto: { type: String, default: '' },
  poster: { type: String, default: '' },
  formato: { type: String, default: 'foto' }, // foto | poster
  selo: { type: String, default: '' }, // aviso curto ao lado do nome (ex.: Desativado)
})
</script>

<template>
  <button class="card-voz lista-longa-item" :style="{ '--altura-estimada': formato === 'poster' ? '110px' : '84px' }" type="button">
    <template v-if="formato === 'poster'">
      <img v-surgir v-if="poster" class="poster" :src="imagem(poster, 'm')" :alt="`Pôster de ${nome}`" loading="lazy" />
      <div v-else class="poster" aria-hidden="true"></div>
    </template>
    <FotoPessoa v-else :foto="foto" :alt="nome" />

    <div class="info">
      <div class="topo">
        <span class="nome">{{ nome }}</span>
        <span v-if="selo" class="selo">{{ selo }}</span>
        <span v-if="detalhe" class="detalhe">{{ detalhe }}</span>
      </div>
      <span v-if="resumo" class="resumo">{{ resumo }}</span>
    </div>
    <IconeApp nome="seta-direita" class="seta" />
  </button>
</template>

<style scoped>
.card-voz {
  --foto-tamanho: 48px;
  display: flex;
  align-items: center;
  gap: 16px;
  width: 100%;
  min-width: 0;
  padding: 8px;
  border: 1px solid rgba(244, 237, 224, 0.06);
  border-radius: 14px;
  background: rgba(244, 237, 224, 0.03);
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.card-voz:hover,
.card-voz:focus-visible {
  border-color: rgba(var(--gold-rgb), 0.46);
  background: rgba(var(--gold-rgb), 0.07);
  outline: none;
}
.poster {
  flex: 0 0 auto;
  width: 42px;
  aspect-ratio: 2 / 3;
  border-radius: 6px;
  object-fit: cover;
  background: var(--ink-2);
}
.info {
  flex: 1;
  min-width: 0;
}
.topo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-width: 0;
}
.nome {
  min-width: 0;
  max-width: 100%;
  font-family: var(--ui);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.2;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.selo {
  flex: 0 0 auto;
  padding: 4px 8px;
  border: 1px solid rgba(217, 138, 120, 0.5);
  border-radius: 999px;
  color: var(--erro);
  font-family: var(--ui);
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
.detalhe {
  flex: 0 0 auto;
  margin-left: auto;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
}
.resumo {
  display: block;
  margin-top: 4px;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 10.5px;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.seta {
  flex: 0 0 auto;
  width: 17px;
  height: 17px;
  fill: none;
  stroke: var(--muted);
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
@media (max-width: 760px) {
  .card-voz {
    --foto-tamanho: 44px;
    gap: 8px;
    padding: 8px 8px 8px 8px;
  }
  /* em coluna, "stretch" limita o nome à largura do cartão: assim ele corta em "…" */
  .topo {
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
  }
  .nome {
    font-size: 13.5px;
  }
  .detalhe {
    margin-left: 0;
    font-size: 10px;
    letter-spacing: 0.06em;
  }
  .selo {
    align-self: flex-start;
  }
  .seta {
    width: 14px;
    height: 14px;
  }
}
</style>
